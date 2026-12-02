# -*- coding: utf-8 -*-
"""NOVIVO GENESIS Watchdog — quản lý riêng Backend, Frontend và Cloudflare Tunnel."""

from __future__ import annotations

import argparse
import ctypes
import logging
import os
import queue
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from datetime import datetime
from pathlib import Path
import tkinter as tk
from tkinter import messagebox, ttk

import pystray
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
PYTHON = BACKEND_DIR / "venv" / "Scripts" / "python.exe"
WATCHDOG_FILE = Path(__file__).resolve()
TRAY_ICON_FILE = FRONTEND_DIR / "public" / "icon.ico"
BOOT_TASK_NAME = "NOVIVO GENESIS Watchdog Boot"


def _find_cloudflared() -> Path:
    """cloudflared duoc cai o Program Files hoac Program Files (x86) tuy may."""
    candidates = [
        Path(r"C:\Program Files\cloudflared\cloudflared.exe"),
        Path(r"C:\Program Files (x86)\cloudflared\cloudflared.exe"),
        Path.home() / "cloudflared" / "cloudflared.exe",
    ]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    found = shutil.which("cloudflared")
    return Path(found) if found else candidates[0]


CLOUDFLARED = _find_cloudflared()
TUNNEL_CONFIG = ROOT / ".cloudflared" / "genesis.yml"
PUBLIC_URL = "https://genesis.novivo.net"
BACKEND_URL = "http://127.0.0.1:8001/health"
FRONTEND_URL = "http://127.0.0.1:5174/"
TUNNEL_URL = "http://127.0.0.1:20249/metrics"
# Global\\ chu KHONG phai Local\\: task chay luc boot dung tai khoan SYSTEM o
# session 0, con giao dien o session cua nguoi dung. Mutex Local\\ tach rieng
# theo session nen hai ben khong he thay nhau - ca hai cung giam sat mot cap
# 8001/5174 va tranh nhau khoi dong lai.
MUTEX_NAME = "Global\\NOVIVO_GENESIS_FULL_WATCHDOG_8001_5174_20249"
# Giao dien giu co nay suot thoi gian no giam sat. Ban headless thay co thi
# tu rut lui (dich vu con van chay), de nguoi dung mo dashboard len la dieu
# khien duoc ngay thay vi bi bao "watchdog da chay".
GUI_OWNER_MUTEX = "Global\\NOVIVO_GENESIS_WATCHDOG_GUI_OWNER"
# Vai giay dau sau khi tien trinh khoi dong, Windows co the bao cua so la
# "iconic" du nguoi dung khong bam gi. Trong khoang nay thi ep hien cua so lai
# thay vi thu nho xuong tray - nguoi dung phai nhin thay giao dien roi tu quyet
# dinh co thu nho hay khong.
STARTUP_SHOW_SECONDS = 8.0

# Nhan dien tren khay he thong: mau nen + ky tu rieng cua du an nay.
TRAY_BADGE_LETTER = "G"
TRAY_BADGE_COLOR = "#059669"  # xanh la

TRAY_NAME = "NOVIVO GENESIS Watchdog [8001/5174]"
HEADLESS_LOG = BACKEND_DIR / "logs" / "watchdog_boot.log"
CREATE_NO_WINDOW = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
CREATE_NEW_GROUP = subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0

COLORS = {
    "bg": "#0f172a", "panel": "#17233d", "log": "#061121", "text": "#f8fafc",
    "muted": "#9fb1cc", "blue": "#2563eb", "red": "#dc2626", "green": "#16a34a",
    "orange": "#f59e0b", "button": "#334155", "border": "#243553",
}


def is_admin() -> bool:
    if os.name != "nt":
        return os.geteuid() == 0
    try:
        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        return False


def validate_runtime() -> list[str]:
    missing = []
    for label, path in [
        ("Python venv", PYTHON),
        ("Frontend package.json", FRONTEND_DIR / "package.json"),
        ("cloudflared.exe", CLOUDFLARED),
        ("Tunnel config", TUNNEL_CONFIG),
    ]:
        if not path.is_file():
            missing.append(f"{label}: {path}")
    return missing


def http_ok(url: str, timeout: float = 2.0) -> tuple[bool, int | None]:
    try:
        with urllib.request.urlopen(url, timeout=timeout) as response:
            return 200 <= response.status < 400, response.status
    except Exception:
        return False, None


def port_pid(port: int) -> int | None:
    # 17/11: KHONG dung Get-NetTCPConnection. May hub co ~4.600 ket noi TCP; moi lan goi WMI (WmiPrvSE)
    # phai GetObject tung ket noi (~4.000 thao tac, ~8 s), vong 5 s x 3 cong lam WmiPrvSE an ~17 nhan -> ca may lag.
    # netstat doc thang bang ket noi cua he dieu hanh (~0,15 s), khong qua WMI.
    if os.name != "nt":
        return None
    try:
        out = subprocess.run(
            ["netstat", "-ano", "-p", "tcp"], capture_output=True, text=True, errors="replace",
            timeout=30, creationflags=CREATE_NO_WINDOW,
        ).stdout
    except Exception:
        return None
    for line in out.splitlines():
        parts = line.split()
        if len(parts) < 5 or parts[0] != "TCP" or parts[3] != "LISTENING":
            continue
        try:
            if int(parts[1].rsplit(":", 1)[1]) == port and int(parts[4]) > 0:
                return int(parts[4])
        except ValueError:
            continue
    return None


def _process_start(pid: int) -> int | None:
    """Gio tao tien trinh (FILETIME) - de cache dong lenh khong lay nham khi PID bi cap lai."""
    kernel = ctypes.windll.kernel32
    kernel.OpenProcess.restype = ctypes.c_void_p
    handle = kernel.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
    if not handle:
        return None
    try:
        created, exited, k_time, u_time = (ctypes.c_ulonglong() for _ in range(4))
        ok = kernel.GetProcessTimes(ctypes.c_void_p(handle), ctypes.byref(created), ctypes.byref(exited),
                                    ctypes.byref(k_time), ctypes.byref(u_time))
        return created.value if ok else None
    finally:
        kernel.CloseHandle(ctypes.c_void_p(handle))


_CMDLINE_CACHE: dict[tuple[int, int], str] = {}


def command_line(pid: int) -> str:
    # Dong lenh khong doi suot doi tien trinh -> nho theo (PID, gio tao); vong refresh 5 s khong con
    # moi lan bat powershell + hoi WMI chi de doc lai dong lenh cua tunnel.
    if os.name != "nt":
        return ""
    start = _process_start(pid)
    if start is not None and (pid, start) in _CMDLINE_CACHE:
        return _CMDLINE_CACHE[(pid, start)]
    script = (
        f"Get-CimInstance Win32_Process -Filter 'ProcessId={pid}' "
        "| Select-Object -ExpandProperty CommandLine"
    )
    result = subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
        capture_output=True, text=True, creationflags=CREATE_NO_WINDOW,
    )
    value = result.stdout.strip()
    if start is not None and value:
        if len(_CMDLINE_CACHE) > 64:
            _CMDLINE_CACHE.clear()
        _CMDLINE_CACHE[(pid, start)] = value
    return value


def kill_tree(pid: int) -> None:
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/PID", str(pid), "/T", "/F"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            creationflags=CREATE_NO_WINDOW,
        )


def owns_port(pid: int, kind: str) -> bool:
    cmd = command_line(pid).lower()
    root = str(ROOT).lower()
    if kind == "backend":
        return root in cmd and ("uvicorn" in cmd or "main:app" in cmd)
    if kind == "frontend":
        return root in cmd and ("vite" in cmd or "npm" in cmd or "node" in cmd)
    return False


def _powershell(script: str, timeout: int = 90) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
        timeout=timeout, creationflags=CREATE_NO_WINDOW,
    )


def boot_task_installed() -> bool:
    """Task chay luc boot (truoc man hinh dang nhap) da dang ky chua."""
    script = (
        f"if (Get-ScheduledTask -TaskName '{BOOT_TASK_NAME}' "
        "-ErrorAction SilentlyContinue) { 'YES' } else { 'NO' }"
    )
    try:
        return _powershell(script, timeout=30).stdout.strip() == "YES"
    except Exception:
        return False


def install_boot_task() -> tuple[bool, str]:
    """Dang ky Scheduled Task: trigger AtStartup, chay bang SYSTEM, quyen Highest.

    Chay bang SYSTEM + AtStartup nghia la dich vu len ngay khi Windows khoi dong,
    khong can doi bat ky ai dang nhap.
    """
    if not is_admin():
        return False, "Can quyen Administrator de bat khoi dong cung Windows."
    script = f"""
$ErrorActionPreference = 'Stop'
$action = New-ScheduledTaskAction -Execute '{PYTHON}' -Argument '"{WATCHDOG_FILE}" --headless' -WorkingDirectory '{ROOT}'
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -StartWhenAvailable `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName '{BOOT_TASK_NAME}' -Action $action -Trigger $trigger `
    -Principal $principal -Settings $settings `
    -Description 'Runs NOVIVO GENESIS before Windows sign-in.' -Force | Out-Null
'OK'
"""
    try:
        result = _powershell(script)
    except Exception as exc:
        return False, f"Khong bat duoc khoi dong cung Windows: {exc}"
    if result.stdout.strip().endswith("OK"):
        return True, f"Da bat khoi dong cung Windows (task '{BOOT_TASK_NAME}', chay truoc man hinh dang nhap)."
    return False, (result.stderr.strip() or result.stdout.strip() or "Register-ScheduledTask that bai")[:400]


def remove_boot_task() -> tuple[bool, str]:
    if not is_admin():
        return False, "Can quyen Administrator de tat khoi dong cung Windows."
    script = f"""
$ErrorActionPreference = 'Stop'
if (Get-ScheduledTask -TaskName '{BOOT_TASK_NAME}' -ErrorAction SilentlyContinue) {{
    Unregister-ScheduledTask -TaskName '{BOOT_TASK_NAME}' -Confirm:$false
}}
'OK'
"""
    try:
        result = _powershell(script)
    except Exception as exc:
        return False, f"Khong tat duoc khoi dong cung Windows: {exc}"
    if result.stdout.strip().endswith("OK"):
        return True, "Da tat khoi dong cung Windows."
    return False, (result.stderr.strip() or result.stdout.strip() or "Unregister-ScheduledTask that bai")[:400]


class SingleInstance:
    def __init__(self, name: str = MUTEX_NAME):
        self.name = name
        self.handle = None

    def acquire(self) -> bool:
        if os.name != "nt":
            return True
        kernel = ctypes.windll.kernel32
        kernel.CreateMutexW.restype = ctypes.c_void_p
        self.handle = kernel.CreateMutexW(None, False, self.name)
        if not self.handle:
            return False
        if kernel.GetLastError() == 183:  # ERROR_ALREADY_EXISTS
            kernel.CloseHandle(ctypes.c_void_p(self.handle))
            self.handle = None
            return False
        return True

    def acquire_within(self, seconds: float) -> bool:
        """Cho ban dang giu mutex nha ra, toi da ``seconds`` giay.

        Dung khi giao dien khoi dong sau mot lan boot: ban headless can vai
        giay de thay co GUI_OWNER roi moi thoat.
        """
        deadline = time.time() + seconds
        while True:
            if self.acquire():
                return True
            if time.time() >= deadline:
                return False
            time.sleep(0.25)

    def close(self) -> None:
        if self.handle and os.name == "nt":
            ctypes.windll.kernel32.CloseHandle(ctypes.c_void_p(self.handle))
        self.handle = None


def gui_owner_active() -> bool:
    """True khi mot giao dien dang giu quyen giam sat tren may nay."""
    if os.name != "nt":
        return False
    kernel = ctypes.windll.kernel32
    kernel.OpenMutexW.restype = ctypes.c_void_p
    # Chi THAM DO. Khong duoc CreateMutexW o day, lam vay chinh tien trinh nay
    # se tao ra co khi no chua ton tai.
    handle = kernel.OpenMutexW(0x00100000, False, GUI_OWNER_MUTEX)  # SYNCHRONIZE
    if handle:
        kernel.CloseHandle(ctypes.c_void_p(handle))
        return True
    return False


class Service:
    def __init__(self, name: str, command: list[str], cwd: Path, health_url: str, port: int):
        self.name = name
        self.command = command
        self.cwd = cwd
        self.health_url = health_url
        self.port = port
        self.process: subprocess.Popen | None = None
        self.started_at: float | None = None
        self.log_queue: queue.Queue[str] = queue.Queue()
        self.lock = threading.Lock()

    def log(self, text: str) -> None:
        self.log_queue.put(text.rstrip())

    def start(self) -> None:
        with self.lock:
            if self.process and self.process.poll() is None:
                self.log("Đã chạy; bỏ qua lệnh Start.")
                return
            pid = port_pid(self.port)
            if pid:
                self.log(f"Port {self.port} đã được PID {pid} sử dụng; không tạo bản trùng.")
                return
            self.log("Đang khởi động...")
            self.process = subprocess.Popen(
                self.command, cwd=self.cwd, stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                text=True, encoding="utf-8", errors="replace", bufsize=1,
                creationflags=CREATE_NO_WINDOW | CREATE_NEW_GROUP,
            )
            self.started_at = time.time()
            threading.Thread(target=self._read, args=(self.process,), daemon=True).start()

    def _read(self, process: subprocess.Popen) -> None:
        if process.stdout:
            for line in process.stdout:
                self.log(line)

    def stop(self) -> None:
        with self.lock:
            pid = self.process.pid if self.process and self.process.poll() is None else port_pid(self.port)
            if not pid:
                self.log("Đã dừng.")
                self.process = None
                return
            if self.process is None and not owns_port(pid, self.name.lower()):
                self.log(f"Không dừng PID {pid}: không xác minh được thuộc NOVIVO GENESIS.")
                return
            self.log(f"Đang dừng PID {pid}...")
            kill_tree(pid)
            self.process = None
            self.started_at = None

    def restart(self) -> None:
        self.stop()
        time.sleep(1)
        self.start()

    def snapshot(self) -> dict:
        ok, code = http_ok(self.health_url)
        pid = port_pid(self.port)
        uptime = "-"
        if self.started_at and pid:
            seconds = int(time.time() - self.started_at)
            uptime = f"{seconds // 3600:02d}:{seconds % 3600 // 60:02d}:{seconds % 60:02d}"
        return {"ok": ok, "code": code, "pid": pid, "uptime": uptime}


class HeadlessSupervisor:
    def __init__(self):
        self.stop_event = threading.Event()
        self.backend = Service(
            "Backend",
            [str(PYTHON), "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8001"],
            BACKEND_DIR, BACKEND_URL, 8001,
        )
        self.frontend = Service(
            # bao-mat-20261104: serve the BUILT app (frontend/dist) with `vite preview`
            # instead of the dev server (dev exposed /src, /@fs, /__open-in-editor).
            # After changing frontend code run `npm run build` in frontend/.
            "Frontend", ["npm.cmd", "run", "preview", "--", "--host", "127.0.0.1", "--port", "5174", "--strictPort"],
            FRONTEND_DIR, FRONTEND_URL, 5174,
        )
        self.tunnel_process: subprocess.Popen | None = None
        self.failures = {"backend": 0, "frontend": 0, "tunnel": 0}

    def _drain_service_logs(self) -> None:
        for service in (self.backend, self.frontend):
            while True:
                try:
                    logging.info("[%s] %s", service.name.upper(), service.log_queue.get_nowait())
                except queue.Empty:
                    break

    def _tunnel_pid(self) -> int | None:
        if self.tunnel_process and self.tunnel_process.poll() is None:
            return self.tunnel_process.pid
        pid = port_pid(20249)
        if pid and "genesis.yml" in command_line(pid).lower():
            return pid
        return None

    def _start_tunnel(self) -> None:
        if self._tunnel_pid():
            return
        logging.info("[TUNNEL] Khởi động cloudflared.")
        self.tunnel_process = subprocess.Popen(
            [str(CLOUDFLARED), "tunnel", "--config", str(TUNNEL_CONFIG), "run", "novivo"],
            cwd=ROOT, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            creationflags=CREATE_NO_WINDOW | CREATE_NEW_GROUP,
        )

    def _ensure(self, key: str, ok: bool, starter) -> None:
        if ok:
            self.failures[key] = 0
            return
        self.failures[key] += 1
        if self.failures[key] < 2:
            return
        delay = min(60, 5 * (2 ** min(self.failures[key] - 2, 3)))
        logging.warning("[%s] Mất health %s lần; thử khởi động, backoff %ss.", key.upper(), self.failures[key], delay)
        starter()
        self.stop_event.wait(delay)

    def start_all(self) -> None:
        self.backend.start()
        for _ in range(60):
            if self.stop_event.is_set() or http_ok(BACKEND_URL)[0]:
                break
            self.stop_event.wait(0.5)
        self.frontend.start()
        for _ in range(60):
            if self.stop_event.is_set() or http_ok(FRONTEND_URL)[0]:
                break
            self.stop_event.wait(0.5)
        self._start_tunnel()

    def run(self) -> int:
        logging.info("Headless supervisor khởi động PID=%s user=%s.", os.getpid(), os.environ.get("USERNAME", "?"))
        self.start_all()
        while not self.stop_event.wait(5):
            if gui_owner_active():
                logging.info("Giao dien da gianh quyen giam sat; ban headless rut lui.")
                break
            self._drain_service_logs()
            self._ensure("backend", http_ok(BACKEND_URL)[0], self.backend.start)
            self._ensure("frontend", http_ok(FRONTEND_URL)[0], self.frontend.start)
            self._ensure("tunnel", http_ok(TUNNEL_URL)[0], self._start_tunnel)
        self._drain_service_logs()
        logging.info("Headless supervisor dừng; giữ nguyên các dịch vụ con.")
        return 0

    def stop(self, *_args) -> None:
        self.stop_event.set()


def configure_logging() -> None:
    HEADLESS_LOG.parent.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        handlers=[logging.FileHandler(HEADLESS_LOG, encoding="utf-8")],
        force=True,
    )


class GenesisWatchdog:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.root.title("NOVIVO GENESIS Watchdog")
        self.root.geometry("1180x790")
        self.root.minsize(980, 650)
        self.root.configure(bg=COLORS["bg"])
        self.closing = False
        self.tray_icon: pystray.Icon | None = None
        self.system_logs: queue.Queue[str] = queue.Queue()
        self.tunnel_logs: queue.Queue[str] = queue.Queue()
        self.last_check = "-"

        self.backend = Service(
            "Backend",
            [str(PYTHON), "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8001"],
            BACKEND_DIR, BACKEND_URL, 8001,
        )
        self.frontend = Service(
            # bao-mat-20261104: serve the BUILT app (frontend/dist) with `vite preview`
            # instead of the dev server (dev exposed /src, /@fs, /__open-in-editor).
            # After changing frontend code run `npm run build` in frontend/.
            "Frontend", ["npm.cmd", "run", "preview", "--", "--host", "127.0.0.1", "--port", "5174", "--strictPort"],
            FRONTEND_DIR, FRONTEND_URL, 5174,
        )
        self.tunnel_process: subprocess.Popen | None = None
        self.tunnel_started_at: float | None = None

        self.cards = {}
        self.log_widgets = {}
        self._style()
        self._build()
        self._start_tray()
        self.root.protocol("WM_DELETE_WINDOW", self.close)
        self.root.bind("<Unmap>", self._on_minimize)
        self.log_system("Watchdog ready. Cấu hình riêng: backend 8001, frontend 5174, tunnel metrics 20249.")
        try:
            self.root.iconbitmap(str(TRAY_ICON_FILE))
        except Exception:
            pass
        self._startup_show_until = time.monotonic() + STARTUP_SHOW_SECONDS
        self.root.after(300, self._force_visible)
        self.root.after(250, self._drain_logs)
        self.root.after(500, self.refresh_async)
        self.root.after(700, self._sync_autostart_checkbox)
        # Mo Watchdog la tu dung day du Backend -> Frontend -> Tunnel.
        self.root.after(900, self.start_all)

    def _style(self) -> None:
        style = ttk.Style()
        style.theme_use("clam")
        style.configure("TNotebook", background=COLORS["panel"], borderwidth=0)
        style.configure("TNotebook.Tab", padding=(16, 7), font=("Segoe UI", 9, "bold"))
        style.map("TNotebook.Tab", background=[("selected", "#e5e7eb")], foreground=[("selected", "#111827")])

    def _button(self, parent, text, command, color=None, width=13):
        return tk.Button(
            parent, text=text, command=command, width=width, bg=color or COLORS["button"],
            fg="white", activebackground=color or COLORS["button"], activeforeground="white",
            relief="flat", bd=0, padx=8, pady=8, font=("Segoe UI", 9, "bold"), cursor="hand2",
        )

    def _build(self) -> None:
        header = tk.Frame(self.root, bg=COLORS["bg"])
        header.pack(fill="x", padx=12, pady=(18, 10))
        tk.Label(header, text="NOVIVO GENESIS Watchdog", bg=COLORS["bg"], fg=COLORS["text"],
                 font=("Segoe UI", 21, "bold")).pack(anchor="w")
        tk.Label(header, text=f"Local supervisor for Backend, Frontend and Cloudflare Tunnel - {PUBLIC_URL}",
                 bg=COLORS["bg"], fg=COLORS["muted"], font=("Segoe UI", 9)).pack(anchor="w", pady=(5, 0))
        self.overall = tk.Label(header, text="Checking", bg=COLORS["orange"], fg="white",
                                font=("Segoe UI", 9, "bold"), padx=16, pady=9)
        self.overall.place(relx=1.0, x=-6, y=3, anchor="ne")

        actions = tk.Frame(self.root, bg=COLORS["bg"])
        actions.pack(fill="x", padx=10, pady=(6, 14))
        self._button(actions, "Start All", self.start_all, COLORS["blue"]).pack(side="left", padx=(0, 16))
        self._button(actions, "Restart App", self.restart_all).pack(side="left", padx=(0, 16))
        self._button(actions, "Stop App", self.stop_all, COLORS["red"]).pack(side="left", padx=(0, 16))
        self._button(actions, "Refresh", self.refresh_async).pack(side="left")
        self._button(actions, "Open Genesis", lambda: webbrowser.open(PUBLIC_URL), COLORS["blue"]).pack(side="right")
        self.autostart_var = tk.BooleanVar(value=False)
        self.autostart_check = tk.Checkbutton(
            actions, text="Khởi động cùng Windows (trước màn hình đăng nhập)",
            variable=self.autostart_var, command=self._toggle_autostart,
            bg=COLORS["bg"], fg=COLORS["text"], activebackground=COLORS["bg"],
            activeforeground=COLORS["text"], selectcolor=COLORS["panel"],
            font=("Segoe UI", 9), bd=0, highlightthickness=0, cursor="hand2",
        )
        self.autostart_check.pack(side="right", padx=(0, 20))

        cards = tk.Frame(self.root, bg=COLORS["bg"])
        cards.pack(fill="x", padx=10)
        for index, (key, title, subtitle) in enumerate([
            ("backend", "Backend", "FastAPI - 127.0.0.1:8001"),
            ("frontend", "Frontend", "Vite - 127.0.0.1:5174"),
            ("tunnel", "Cloudflare Tunnel", "genesis.novivo.net · metrics 20249"),
        ]):
            cards.grid_columnconfigure(index, weight=1, uniform="card")
            card = tk.Frame(cards, bg=COLORS["panel"], highlightbackground=COLORS["border"], highlightthickness=1)
            card.grid(row=0, column=index, sticky="nsew", padx=(0 if index == 0 else 8, 0))
            self.cards[key] = self._build_card(card, key, title, subtitle)

        notebook = ttk.Notebook(self.root)
        notebook.pack(fill="both", expand=True, padx=10, pady=(16, 18))
        for key, title in [("system", "System"), ("backend", "Backend"), ("frontend", "Frontend"), ("tunnel", "Tunnel")]:
            frame = tk.Frame(notebook, bg=COLORS["panel"])
            notebook.add(frame, text=title)
            text = tk.Text(frame, bg=COLORS["log"], fg="#e2e8f0", insertbackground="white",
                           font=("Consolas", 9), relief="flat", wrap="word", state="disabled")
            scroll = ttk.Scrollbar(frame, command=text.yview)
            text.configure(yscrollcommand=scroll.set)
            text.pack(side="left", fill="both", expand=True, padx=(10, 0), pady=10)
            scroll.pack(side="right", fill="y", padx=(0, 10), pady=10)
            self.log_widgets[key] = text

    def _build_card(self, parent, key, title, subtitle):
        top = tk.Frame(parent, bg=COLORS["panel"])
        top.pack(fill="x", padx=15, pady=(14, 4))
        tk.Label(top, text=title, bg=COLORS["panel"], fg=COLORS["text"],
                 font=("Segoe UI", 14, "bold")).pack(side="left")
        badge = tk.Label(top, text="Stopped", bg="#ef4444", fg="white",
                         font=("Segoe UI", 8, "bold"), padx=12, pady=6)
        badge.pack(side="right")
        tk.Label(parent, text=subtitle, bg=COLORS["panel"], fg=COLORS["muted"],
                 font=("Segoe UI", 8)).pack(anchor="w", padx=15, pady=(2, 13))
        detail = tk.Label(parent, text="Not started\nPID: -\nUptime: -\nLast check: -", justify="left",
                          bg=COLORS["panel"], fg=COLORS["text"], font=("Segoe UI", 9),
                          anchor="nw", height=5)
        detail.pack(fill="x", padx=15)
        buttons = tk.Frame(parent, bg=COLORS["panel"])
        buttons.pack(fill="x", padx=14, pady=(12, 14))
        if key == "backend":
            actions = [("Start", self.start_backend, COLORS["blue"]), ("Stop", self.stop_backend, COLORS["red"]), ("Restart", self.restart_backend, None)]
        elif key == "frontend":
            actions = [("Start", self.start_frontend, COLORS["blue"]), ("Stop", self.stop_frontend, COLORS["red"]), ("Restart", self.restart_frontend, None)]
        else:
            actions = [("Refresh", self.refresh_async, COLORS["blue"]), ("Run User Tunnel", self.start_tunnel, None), ("Restart Service", self.restart_tunnel, None)]
        for label, command, color in actions:
            self._button(buttons, label, command, color, width=14 if key == "tunnel" else 11).pack(side="left", padx=(0, 8))
        return {"badge": badge, "detail": detail}

    def log_system(self, text: str) -> None:
        self.system_logs.put(text)

    def _write_log(self, key: str, line: str) -> None:
        widget = self.log_widgets[key]
        widget.configure(state="normal")
        widget.insert("end", f"[{datetime.now():%H:%M:%S}] {line.rstrip()}\n")
        widget.see("end")
        widget.configure(state="disabled")

    def _drain_logs(self) -> None:
        for key, source in [("system", self.system_logs), ("backend", self.backend.log_queue),
                            ("frontend", self.frontend.log_queue), ("tunnel", self.tunnel_logs)]:
            while True:
                try:
                    self._write_log(key, source.get_nowait())
                except queue.Empty:
                    break
        if not self.closing:
            self.root.after(250, self._drain_logs)

    def _background(self, function) -> None:
        threading.Thread(target=function, daemon=True).start()

    def start_backend(self): self._background(self.backend.start)
    def stop_backend(self): self._background(self.backend.stop)
    def restart_backend(self): self._background(self.backend.restart)
    def start_frontend(self): self._background(self.frontend.start)
    def stop_frontend(self): self._background(self.frontend.stop)
    def restart_frontend(self): self._background(self.frontend.restart)

    def _sync_autostart_checkbox(self) -> None:
        """Doc trang thai that tu Task Scheduler, khong dat cung gia tri."""
        def work():
            installed = boot_task_installed()
            self.root.after(0, lambda: self._apply_autostart_state(installed))
        self._background(work)

    def _apply_autostart_state(self, installed: bool) -> None:
        self.autostart_var.set(installed)
        self.log_system(
            f"Khởi động cùng Windows: {'ĐANG BẬT' if installed else 'đang tắt'} "
            f"(task '{BOOT_TASK_NAME}')."
        )

    def _toggle_autostart(self) -> None:
        wanted = self.autostart_var.get()

        def work():
            ok, message = install_boot_task() if wanted else remove_boot_task()
            self.log_system(message)
            if not ok:
                # Tra checkbox ve dung trang thai thuc te khi thao tac that bai.
                self.root.after(0, lambda: self.autostart_var.set(not wanted))
                self.root.after(0, lambda: messagebox.showerror("NOVIVO GENESIS Watchdog", message))
        self._background(work)

    def _find_tunnel_pid(self) -> int | None:
        if self.tunnel_process and self.tunnel_process.poll() is None:
            return self.tunnel_process.pid
        pid = port_pid(20249)
        if pid and "genesis.yml" in command_line(pid).lower():
            return pid
        return None

    def start_tunnel(self) -> None:
        def work():
            if self._find_tunnel_pid():
                self.tunnel_logs.put("Tunnel GENESIS đã chạy; không tạo connector trùng.")
                return
            if not CLOUDFLARED.is_file() or not TUNNEL_CONFIG.is_file():
                self.tunnel_logs.put("Thiếu cloudflared.exe hoặc .cloudflared/genesis.yml.")
                return
            self.tunnel_logs.put(f"Khởi động tunnel với config riêng: {TUNNEL_CONFIG}")
            self.tunnel_process = subprocess.Popen(
                [str(CLOUDFLARED), "tunnel", "--config", str(TUNNEL_CONFIG), "run", "novivo"],
                cwd=ROOT, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                text=True, encoding="utf-8", errors="replace", bufsize=1,
                creationflags=CREATE_NO_WINDOW | CREATE_NEW_GROUP,
            )
            self.tunnel_started_at = time.time()
            if self.tunnel_process.stdout:
                for line in self.tunnel_process.stdout:
                    self.tunnel_logs.put(line.rstrip())
        self._background(work)

    def stop_tunnel(self) -> None:
        pid = self._find_tunnel_pid()
        if not pid:
            self.tunnel_logs.put("Tunnel đã dừng.")
            return
        self.tunnel_logs.put(f"Dừng tunnel GENESIS PID {pid}.")
        kill_tree(pid)
        self.tunnel_process = None
        self.tunnel_started_at = None

    def restart_tunnel(self) -> None:
        def work():
            self.stop_tunnel()
            time.sleep(1)
            self.start_tunnel()
        self._background(work)

    def start_all(self) -> None:
        def work():
            self.log_system("Start All: backend → frontend → tunnel.")
            self.backend.start()
            for _ in range(30):
                if http_ok(BACKEND_URL)[0]: break
                time.sleep(0.5)
            self.frontend.start()
            for _ in range(40):
                if http_ok(FRONTEND_URL)[0]: break
                time.sleep(0.5)
            self.start_tunnel()
        self._background(work)

    def stop_all(self) -> None:
        def work():
            self.log_system("Stop App: chỉ dừng process đã xác minh thuộc NOVIVO GENESIS.")
            self.stop_tunnel()
            self.frontend.stop()
            self.backend.stop()
        self._background(work)

    def restart_all(self) -> None:
        def work():
            self.log_system("Restart App.")
            self.stop_tunnel(); self.frontend.stop(); self.backend.stop(); time.sleep(1)
            self.backend.start()
            for _ in range(30):
                if http_ok(BACKEND_URL)[0]: break
                time.sleep(0.5)
            self.frontend.start()
            for _ in range(40):
                if http_ok(FRONTEND_URL)[0]: break
                time.sleep(0.5)
            self.start_tunnel()
        self._background(work)

    def refresh_async(self) -> None:
        self._background(self._refresh)

    def _refresh(self) -> None:
        backend = self.backend.snapshot()
        frontend = self.frontend.snapshot()
        tunnel_ok, tunnel_code = http_ok(TUNNEL_URL)
        tunnel_pid = self._find_tunnel_pid()
        public_ok, public_code = http_ok(PUBLIC_URL, 5)
        stamp = datetime.now().strftime("%H:%M:%S")
        self.last_check = stamp
        tunnel_uptime = "-"
        if tunnel_pid and self.tunnel_started_at:
            seconds = int(time.time() - self.tunnel_started_at)
            tunnel_uptime = f"{seconds // 3600:02d}:{seconds % 3600 // 60:02d}:{seconds % 60:02d}"
        self.root.after(0, lambda: self._apply_status(backend, frontend, {
            "ok": tunnel_ok, "code": tunnel_code, "pid": tunnel_pid, "uptime": tunnel_uptime,
        }, public_ok, public_code, stamp))

    def _apply_status(self, backend, frontend, tunnel, public_ok, public_code, stamp):
        for key, data in [("backend", backend), ("frontend", frontend), ("tunnel", tunnel)]:
            running = bool(data["ok"])
            self.cards[key]["badge"].configure(text="Running" if running else "Stopped",
                                                 bg=COLORS["green"] if running else "#ef4444")
            state = f"Healthy (HTTP {data['code']})" if running else "Not started"
            self.cards[key]["detail"].configure(
                text=f"{state}\nPID: {data['pid'] or '-'}\nUptime: {data['uptime']}\nLast check: {stamp}"
            )
        all_ok = backend["ok"] and frontend["ok"] and tunnel["ok"] and public_ok
        self.overall.configure(text="Healthy" if all_ok else "Attention",
                               bg=COLORS["green"] if all_ok else COLORS["orange"])
        if not self.closing:
            self.root.after(5000, self.refresh_async)

    @staticmethod
    def _tray_image() -> Image.Image:
        """Icon tray: nen xanh la + chu "G" cua GENESIS.

        Khong dung logo NOVIVO nua: may nay chay nam watchdog, ba trong so do
        deu ve logo rieng va o 16px tren taskbar thi trong nhu nhau. Moi
        watchdog gio mang mot mau nen co dinh va mot ky tu: A cho ADSEND, C cho
        CPM Network, L cho Clone Site, G day, P cho PoolDesk.
        """
        image = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
        draw = ImageDraw.Draw(image)
        draw.rounded_rectangle((2, 2, 62, 62), radius=14, fill=TRAY_BADGE_COLOR)
        font = None
        for name in ("segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"):
            try:
                font = ImageFont.truetype(name, 40)
                break
            except Exception:
                continue
        if font is None:
            font = ImageFont.load_default()
        draw.text((32, 31), TRAY_BADGE_LETTER, fill="white", font=font, anchor="mm")
        return image

    def _start_tray(self) -> None:
        menu = pystray.Menu(
            pystray.MenuItem("Mở NOVIVO GENESIS Watchdog", self._tray_show, default=True),
            pystray.MenuItem("Start All", lambda icon, item: self.root.after(0, self.start_all)),
            pystray.MenuItem("Restart App", lambda icon, item: self.root.after(0, self.restart_all)),
            pystray.MenuItem("Thoát Watchdog", self._tray_exit),
        )
        self.tray_icon = pystray.Icon("novivo_genesis_watchdog", self._tray_image(), TRAY_NAME, menu)
        self.tray_icon.run_detached()

    def _force_visible(self) -> None:
        """Keo cua so len khi Windows tu thu nho no luc vua khoi dong.

        Tu goi lai chinh no cho het khoang an han: Task Scheduler thu nho cua
        so sau khi tien trinh da chay, nen kiem tra dung mot lan la truot.
        """
        if self.closing:
            return
        if time.monotonic() >= getattr(self, "_startup_show_until", 0.0):
            return
        try:
            if self.root.state() == "iconic":
                self.root.deiconify()
                self.root.state("normal")
                self.root.lift()
        except tk.TclError:
            return
        self.root.after(400, self._force_visible)

    def _on_minimize(self, _event=None) -> None:
        if self.closing or self.root.state() != "iconic":
            return
        if time.monotonic() < getattr(self, "_startup_show_until", 0.0):
            self.root.after(50, self._force_visible)
            return
        self.root.after(50, self.hide_to_tray)

    def hide_to_tray(self) -> None:
        if not self.closing:
            self.root.withdraw()
            self.log_system(f"Đã thu nhỏ xuống tray: {TRAY_NAME}")

    def _tray_show(self, _icon=None, _item=None) -> None:
        self.root.after(0, self.show_window)

    def show_window(self) -> None:
        self.root.deiconify()
        self.root.state("normal")
        self.root.lift()
        self.root.focus_force()

    def _tray_exit(self, _icon=None, _item=None) -> None:
        self.root.after(0, self.exit_watchdog)

    def exit_watchdog(self) -> None:
        self.closing = True
        if self.tray_icon:
            self.tray_icon.stop()
            self.tray_icon = None
        self.root.destroy()

    def close(self) -> None:
        if messagebox.askyesno(
            "NOVIVO GENESIS Watchdog",
            "Thoát Watchdog? Các dịch vụ đang chạy sẽ được giữ nguyên.\n\n"
            "Nếu chỉ muốn ẩn cửa sổ, hãy bấm nút Thu nhỏ (-).",
        ):
            self.exit_watchdog()


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="NOVIVO GENESIS Watchdog")
    parser.add_argument("--headless", action="store_true", help="Chạy supervisor nền cho Task Scheduler")
    parser.add_argument("--validate", action="store_true", help="Chỉ kiểm tra cấu hình runtime")
    return parser.parse_args(argv)


def main(argv=None) -> int:
    args = parse_args(argv)
    missing = validate_runtime()
    if args.validate:
        if missing:
            print("\n".join(missing), file=sys.stderr)
            return 3
        print("NOVIVO GENESIS runtime: OK")
        return 0
    if not is_admin():
        text = "NOVIVO GENESIS Watchdog bắt buộc phải Run as administrator."
        if os.name == "nt":
            ctypes.windll.user32.MessageBoxW(None, text, "NOVIVO GENESIS", 0x10)
        else:
            print(text, file=sys.stderr)
        return 5
    if missing:
        text = "Thiếu thành phần runtime:\n" + "\n".join(missing)
        if args.headless:
            configure_logging()
            logging.error(text)
        elif os.name == "nt":
            ctypes.windll.user32.MessageBoxW(None, text, "NOVIVO GENESIS", 0x10)
        return 3

    gui_owner = None
    if not args.headless:
        # Giành cờ TRƯỚC khi đụng tới mutex chính: bản headless chỉ rút lui khi
        # nó thấy cờ này, nên đợi mutex mà chưa cắm cờ thì đợi mãi không xong.
        gui_owner = SingleInstance(GUI_OWNER_MUTEX)
        if not gui_owner.acquire():
            if os.name == "nt":
                ctypes.windll.user32.MessageBoxW(None, "NOVIVO GENESIS Watchdog đã chạy.", "NOVIVO GENESIS", 0x40)
            return 2

    instance = SingleInstance()
    acquired = instance.acquire_within(20.0) if gui_owner else instance.acquire()
    if not acquired:
        if gui_owner:
            gui_owner.close()
        if not args.headless and os.name == "nt":
            ctypes.windll.user32.MessageBoxW(None, "NOVIVO GENESIS Watchdog đã chạy.", "NOVIVO GENESIS", 0x40)
        return 2
    try:
        if args.headless:
            configure_logging()
            supervisor = HeadlessSupervisor()
            signal.signal(signal.SIGINT, supervisor.stop)
            signal.signal(signal.SIGTERM, supervisor.stop)
            return supervisor.run()
        root = tk.Tk()
        GenesisWatchdog(root)
        root.mainloop()
        return 0
    finally:
        instance.close()
        if gui_owner:
            gui_owner.close()


if __name__ == "__main__":
    raise SystemExit(main())
