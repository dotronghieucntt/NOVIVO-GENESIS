import os
import queue
import subprocess
import threading
import time
import urllib.request
import webbrowser
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
import tkinter as tk
from tkinter import messagebox, scrolledtext, ttk

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
BACKEND_PYTHON = BACKEND_DIR / "venv" / "Scripts" / "python.exe"
if not BACKEND_PYTHON.exists():
    BACKEND_PYTHON = Path(os.sys.executable)

PUBLIC_URL = "https://genesis.novivo.net"
BACKEND_URL = "http://127.0.0.1:8001/health"
FRONTEND_URL = "http://127.0.0.1:5174/"
TUNNEL_METRICS_URLS = ["http://127.0.0.1:20249/metrics"]
CLOUDFLARED_SERVICE = "cloudflared"
CLOUDFLARED_EXE = Path(r"C:\Program Files (x86)\cloudflared\cloudflared.exe")
CLOUDFLARED_USER_CONFIG = Path.home() / ".cloudflared" / "config.yml"
GENESIS_HOSTNAME = "genesis.novivo.net"
GENESIS_SERVICE = "http://localhost:5174"
CHECK_INTERVAL_MS = 4000
LOCK_FILE = ROOT / ".watchdog.pid"

THEME = {
    "bg": "#0f172a", "panel": "#111c33", "panel2": "#17233c", "text": "#e5edf8",
    "muted": "#96a3b8", "green": "#22c55e", "red": "#ef4444", "amber": "#f59e0b",
    "button": "#2563eb", "button2": "#334155",
}

@dataclass
class ManagedProcess:
    name: str
    command: list[str]
    cwd: Path
    health_url: str
    public_url: str
    process: subprocess.Popen | None = None
    started_at: float | None = None
    state: str = "Stopped"
    detail: str = "Not started"
    last_check: str = "-"


def now_text() -> str:
    return datetime.now().strftime("%H:%M:%S")


def hidden_startup_kwargs() -> dict:
    if os.name != "nt":
        return {}
    startupinfo = subprocess.STARTUPINFO()
    startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    startupinfo.wShowWindow = 0
    return {"startupinfo": startupinfo, "creationflags": subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP}


def run_hidden(command: list[str], timeout: int = 10) -> subprocess.CompletedProcess:
    return subprocess.run(command, capture_output=True, text=True, timeout=timeout, encoding="utf-8", errors="replace", **hidden_startup_kwargs())


def http_ok(url: str, timeout: int = 4) -> tuple[bool, str]:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "NOVIVO GENESIS-Watchdog/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as response:
            return 200 <= response.status < 400, f"HTTP {response.status}"
    except Exception as exc:
        return False, str(exc).splitlines()[0][:120]


def public_genesis_ok(timeout: int = 5) -> tuple[bool, str]:
    try:
        req = urllib.request.Request(PUBLIC_URL, headers={"User-Agent": "NOVIVO GENESIS-Watchdog/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as response:
            body = response.read(200_000).decode("utf-8", errors="replace")
            if "/_next/" in body or "Next.js" in body:
                return False, f"HTTP {response.status}, wrong Next.js app"
            if "/@vite/client" in body or "<title>NOVIVO GENESIS</title>" in body:
                return 200 <= response.status < 400, f"HTTP {response.status}, NOVIVO GENESIS Vite app"
            return False, f"HTTP {response.status}, unknown app content"
    except Exception as exc:
        return False, str(exc).splitlines()[0][:120]


def process_exists(pid: int) -> bool:
    try:
        result = run_hidden(["powershell", "-NoProfile", "-NonInteractive", "-Command", f"Get-Process -Id {pid} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id"], timeout=5)
        return str(pid) in result.stdout.split()
    except Exception:
        return False


def acquire_single_instance_lock() -> None:
    try:
        if LOCK_FILE.exists():
            old = LOCK_FILE.read_text(encoding="utf-8").strip()
            if old.isdigit() and int(old) != os.getpid() and process_exists(int(old)):
                messagebox.showerror("NOVIVO GENESIS Watchdog", f"Watchdog already running with PID {old}.")
                raise SystemExit(0)
        LOCK_FILE.write_text(str(os.getpid()), encoding="utf-8")
    except SystemExit:
        raise
    except Exception:
        pass


def cleanup_single_instance_lock() -> None:
    try:
        if LOCK_FILE.exists() and LOCK_FILE.read_text(encoding="utf-8").strip() == str(os.getpid()):
            LOCK_FILE.unlink()
    except Exception:
        pass


def port_listener_pid(port: int) -> int | None:
    try:
        result = run_hidden(["netstat", "-aon"], timeout=10)
        for line in result.stdout.splitlines():
            if f":{port}" in line and "LISTENING" in line:
                parts = line.split()
                if parts and parts[-1].isdigit():
                    return int(parts[-1])
    except Exception:
        pass
    return None


def stop_process_tree(pid: int) -> None:
    if os.name == "nt":
        run_hidden(["taskkill", "/PID", str(pid), "/T", "/F"], timeout=12)
        return
    try:
        os.kill(pid, 15)
    except OSError:
        pass


def service_status(name: str) -> tuple[str, str]:
    try:
        ps = f"$s=Get-Service -Name '{name}' -ErrorAction Stop; $s.Status.ToString()"
        result = run_hidden(["powershell", "-NoProfile", "-NonInteractive", "-Command", ps], timeout=8)
        status = result.stdout.strip()
        return status or "Unknown", result.stderr.strip() or status
    except Exception as exc:
        return "Unknown", str(exc)


def restart_cloudflared_service() -> tuple[bool, str]:
    result = run_hidden(["powershell", "-NoProfile", "-NonInteractive", "-Command", "Restart-Service -Name cloudflared -Force -ErrorAction Stop"], timeout=25)
    if result.returncode == 0:
        return True, "Cloudflared service restarted."
    return False, result.stderr.strip() or result.stdout.strip() or "Restart-Service failed"


def ensure_genesis_ingress() -> tuple[bool, str]:
    if not CLOUDFLARED_USER_CONFIG.exists():
        return False, "Missing Cloudflared user config."
    text = CLOUDFLARED_USER_CONFIG.read_text(encoding="utf-8")
    lines = text.splitlines()
    changed = False
    for index, line in enumerate(lines[:-1]):
        if line.strip() == f"- hostname: {GENESIS_HOSTNAME}":
            service_line = lines[index + 1]
            indent = service_line[: len(service_line) - len(service_line.lstrip())]
            desired = f"{indent}service: {GENESIS_SERVICE}"
            if service_line.strip().startswith("service:") and service_line != desired:
                lines[index + 1] = desired
                changed = True
            break
    else:
        return False, f"Missing ingress for {GENESIS_HOSTNAME}."
    if changed:
        CLOUDFLARED_USER_CONFIG.write_text("\n".join(lines) + "\n", encoding="utf-8")
        return True, f"Updated {GENESIS_HOSTNAME} ingress to {GENESIS_SERVICE}."
    return True, f"{GENESIS_HOSTNAME} ingress already points to {GENESIS_SERVICE}."


class LogPane:
    def __init__(self, notebook: ttk.Notebook, title: str):
        frame = ttk.Frame(notebook, style="Panel.TFrame")
        self.text = scrolledtext.ScrolledText(frame, height=14, bg="#08111f", fg=THEME["text"], insertbackground=THEME["text"], relief="flat", font=("Consolas", 10), wrap="word")
        self.text.pack(fill="both", expand=True, padx=10, pady=10)
        self.text.configure(state="disabled")
        notebook.add(frame, text=title)

    def write(self, message: str) -> None:
        self.text.configure(state="normal")
        self.text.insert("end", f"[{now_text()}] {message}\n")
        self.text.see("end")
        self.text.configure(state="disabled")


class ServiceCard(ttk.Frame):
    def __init__(self, parent, title: str, subtitle: str):
        super().__init__(parent, style="Card.TFrame", padding=14)
        self.status_var = tk.StringVar(value="Stopped")
        self.detail_var = tk.StringVar(value="Not started")
        self.pid_var = tk.StringVar(value="PID: -")
        self.uptime_var = tk.StringVar(value="Uptime: -")
        self.check_var = tk.StringVar(value="Last check: -")
        self.columnconfigure(0, weight=1)
        ttk.Label(self, text=title, style="CardTitle.TLabel").grid(row=0, column=0, sticky="w")
        self.badge = tk.Label(self, textvariable=self.status_var, bg=THEME["red"], fg="white", padx=10, pady=3, font=("Segoe UI", 9, "bold"))
        self.badge.grid(row=0, column=1, sticky="e")
        ttk.Label(self, text=subtitle, style="Muted.TLabel").grid(row=1, column=0, columnspan=2, sticky="w", pady=(5, 12))
        ttk.Label(self, textvariable=self.detail_var, style="Body.TLabel", wraplength=360).grid(row=2, column=0, columnspan=2, sticky="w")
        ttk.Label(self, textvariable=self.pid_var, style="Muted.TLabel").grid(row=3, column=0, columnspan=2, sticky="w", pady=(10, 0))
        ttk.Label(self, textvariable=self.uptime_var, style="Muted.TLabel").grid(row=4, column=0, columnspan=2, sticky="w", pady=(4, 0))
        ttk.Label(self, textvariable=self.check_var, style="Muted.TLabel").grid(row=5, column=0, columnspan=2, sticky="w", pady=(4, 0))
        self.button_row = ttk.Frame(self, style="Card.TFrame")
        self.button_row.grid(row=6, column=0, columnspan=2, sticky="ew", pady=(14, 0))

    def update_card(self, state: str, detail: str, pid: str, uptime: str, last_check: str) -> None:
        self.status_var.set(state)
        self.detail_var.set(detail)
        self.pid_var.set(pid)
        self.uptime_var.set(uptime)
        self.check_var.set(last_check)
        color = THEME["green"] if state == "Running" else THEME["amber"] if state in {"Starting", "Degraded"} else THEME["red"]
        self.badge.configure(bg=color)


class WatchdogApp(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("NOVIVO GENESIS Watchdog")
        self.geometry("1180x760")
        self.minsize(1040, 680)
        self.configure(bg=THEME["bg"])
        self.protocol("WM_DELETE_WINDOW", self.on_close)
        self.log_queue: queue.Queue[tuple[str, str]] = queue.Queue()
        self.health_lock = threading.Lock()
        npm_command = "npm.cmd" if os.name == "nt" else "npm"
        self.backend = ManagedProcess("Backend", [str(BACKEND_PYTHON), "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8001"], BACKEND_DIR, BACKEND_URL, BACKEND_URL)
        # bao-mat-20261104: production serves the built dist/ via `vite preview` (run `npm run build` after frontend changes).
        self.frontend = ManagedProcess("Frontend", [npm_command, "run", "preview", "--", "--host", "127.0.0.1", "--port", "5174", "--strictPort"], FRONTEND_DIR, FRONTEND_URL, FRONTEND_URL)
        self.user_tunnel: subprocess.Popen | None = None
        self.configure_styles()
        self.build_ui()
        self.after(200, self.drain_logs)
        self.after(700, self.health_loop)
        self.after(3000, self.bootstrap_services)
        self.after(3200, self.auto_start_if_needed)

    def configure_styles(self) -> None:
        style = ttk.Style(self)
        style.theme_use("clam")
        style.configure("Root.TFrame", background=THEME["bg"])
        style.configure("Panel.TFrame", background=THEME["panel"])
        style.configure("Card.TFrame", background=THEME["panel2"], relief="flat")
        style.configure("Header.TLabel", background=THEME["bg"], foreground=THEME["text"], font=("Segoe UI", 22, "bold"))
        style.configure("SubHeader.TLabel", background=THEME["bg"], foreground=THEME["muted"], font=("Segoe UI", 10))
        style.configure("CardTitle.TLabel", background=THEME["panel2"], foreground=THEME["text"], font=("Segoe UI", 14, "bold"))
        style.configure("Body.TLabel", background=THEME["panel2"], foreground=THEME["text"], font=("Segoe UI", 10))
        style.configure("Muted.TLabel", background=THEME["panel2"], foreground=THEME["muted"], font=("Segoe UI", 9))
        style.configure("TButton", padding=(12, 7), font=("Segoe UI", 9, "bold"), background=THEME["button"], foreground="white", borderwidth=0)
        style.map("TButton", background=[("active", "#1d4ed8")])
        style.configure("Secondary.TButton", background=THEME["button2"], foreground="white")
        style.configure("Danger.TButton", background="#b91c1c", foreground="white")
        style.configure("TNotebook", background=THEME["panel"], borderwidth=0)
        style.configure("TNotebook.Tab", padding=(14, 8), font=("Segoe UI", 9, "bold"))

    def build_ui(self) -> None:
        root = ttk.Frame(self, style="Root.TFrame", padding=18)
        root.pack(fill="both", expand=True)
        root.columnconfigure(0, weight=1)
        root.rowconfigure(2, weight=1)
        header = ttk.Frame(root, style="Root.TFrame")
        header.grid(row=0, column=0, sticky="ew")
        header.columnconfigure(0, weight=1)
        ttk.Label(header, text="NOVIVO GENESIS Watchdog", style="Header.TLabel").grid(row=0, column=0, sticky="w")
        ttk.Label(header, text=f"Local supervisor for Backend, Frontend and Cloudflare Tunnel - {PUBLIC_URL}", style="SubHeader.TLabel").grid(row=1, column=0, sticky="w", pady=(4, 0))
        self.overall = tk.Label(header, text="Checking", bg=THEME["amber"], fg="white", padx=14, pady=6, font=("Segoe UI", 10, "bold"))
        self.overall.grid(row=0, column=1, rowspan=2, sticky="e")
        controls = ttk.Frame(root, style="Root.TFrame")
        controls.grid(row=1, column=0, sticky="ew", pady=(18, 14))
        ttk.Button(controls, text="Start All", command=self.start_all).pack(side="left", padx=(0, 8))
        ttk.Button(controls, text="Restart App", command=self.restart_app, style="Secondary.TButton").pack(side="left", padx=8)
        ttk.Button(controls, text="Stop App", command=self.stop_app, style="Danger.TButton").pack(side="left", padx=8)
        ttk.Button(controls, text="Refresh", command=self.refresh_all_statuses, style="Secondary.TButton").pack(side="left", padx=8)
        ttk.Button(controls, text="Open Genesis", command=lambda: webbrowser.open(PUBLIC_URL)).pack(side="right", padx=(8, 0))
        body = ttk.Frame(root, style="Root.TFrame")
        body.grid(row=2, column=0, sticky="nsew")
        body.columnconfigure((0, 1, 2), weight=1, uniform="cards")
        body.rowconfigure(1, weight=1)
        self.backend_card = ServiceCard(body, "Backend", "FastAPI - 127.0.0.1:8001")
        self.frontend_card = ServiceCard(body, "Frontend", "Vite - 127.0.0.1:5174")
        self.tunnel_card = ServiceCard(body, "Cloudflare Tunnel", "genesis.novivo.net")
        self.backend_card.grid(row=0, column=0, sticky="nsew", padx=(0, 8))
        self.frontend_card.grid(row=0, column=1, sticky="nsew", padx=8)
        self.tunnel_card.grid(row=0, column=2, sticky="nsew", padx=(8, 0))
        self.add_process_buttons(self.backend_card, self.backend)
        self.add_process_buttons(self.frontend_card, self.frontend)
        ttk.Button(self.tunnel_card.button_row, text="Refresh", command=self.refresh_tunnel).pack(side="left", padx=(0, 6))
        ttk.Button(self.tunnel_card.button_row, text="Run User Tunnel", command=self.start_user_tunnel, style="Secondary.TButton").pack(side="left", padx=6)
        ttk.Button(self.tunnel_card.button_row, text="Restart Service", command=self.restart_tunnel, style="Secondary.TButton").pack(side="left", padx=6)
        ttk.Button(self.tunnel_card.button_row, text="Open", command=lambda: webbrowser.open(PUBLIC_URL)).pack(side="left", padx=6)
        notebook = ttk.Notebook(body)
        notebook.grid(row=1, column=0, columnspan=3, sticky="nsew", pady=(16, 0))
        self.logs = {"system": LogPane(notebook, "System"), "backend": LogPane(notebook, "Backend"), "frontend": LogPane(notebook, "Frontend"), "tunnel": LogPane(notebook, "Tunnel")}
        self.log("system", "Watchdog ready.")

    def add_process_buttons(self, card: ServiceCard, service: ManagedProcess) -> None:
        ttk.Button(card.button_row, text="Start", command=lambda: self.start_service(service)).pack(side="left", padx=(0, 6))
        ttk.Button(card.button_row, text="Stop", command=lambda: self.stop_service(service), style="Danger.TButton").pack(side="left", padx=6)
        ttk.Button(card.button_row, text="Restart", command=lambda: self.restart_service(service), style="Secondary.TButton").pack(side="left", padx=6)
        ttk.Button(card.button_row, text="Open", command=lambda: webbrowser.open(service.public_url)).pack(side="left", padx=6)

    def log(self, channel: str, message: str) -> None:
        self.log_queue.put((channel, message))

    def drain_logs(self) -> None:
        while True:
            try:
                channel, message = self.log_queue.get_nowait()
            except queue.Empty:
                break
            (self.logs.get(channel) or self.logs["system"]).write(message)
        self.after(150, self.drain_logs)

    def stream_output(self, service: ManagedProcess, channel: str) -> None:
        if not service.process or not service.process.stdout:
            return
        for line in iter(service.process.stdout.readline, ""):
            if line.rstrip():
                self.log(channel, line.rstrip())
        self.log(channel, "Process output stream ended.")

    def start_service(self, service: ManagedProcess) -> None:
        if service.process and service.process.poll() is None:
            self.log("system", f"{service.name} is already running.")
            return
        ok, detail = http_ok(service.health_url, timeout=2)
        if ok:
            service.state = "Running"
            service.detail = f"Already healthy ({detail}); skipped duplicate start."
            self.log("system", f"{service.name} is already healthy; skipped duplicate start.")
            self.refresh_all_statuses()
            return
        if not service.cwd.exists():
            self.log("system", f"Missing directory for {service.name}: {service.cwd}")
            return
        service.state = "Starting"
        self.log("system", f"Starting {service.name}...")
        try:
            service.process = subprocess.Popen(service.command, cwd=str(service.cwd), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, text=True, encoding="utf-8", errors="replace", bufsize=1, **hidden_startup_kwargs())
            service.started_at = time.time()
            threading.Thread(target=self.stream_output, args=(service, service.name.lower()), daemon=True).start()
            self.log("system", f"{service.name} started with PID {service.process.pid}.")
        except Exception as exc:
            service.state = "Stopped"
            service.detail = str(exc)
            self.log("system", f"Cannot start {service.name}: {exc}")
        self.refresh_all_statuses()

    def stop_service(self, service: ManagedProcess) -> None:
        if service.process and service.process.poll() is None:
            stop_process_tree(service.process.pid)
            self.log("system", f"Stopped {service.name} PID {service.process.pid}.")
        else:
            self.log("system", f"{service.name} has no watchdog-owned process to stop.")
        service.process = None
        service.started_at = None
        service.state = "Stopped"
        service.detail = "Stopped by watchdog"
        self.refresh_all_statuses()

    def restart_service(self, service: ManagedProcess) -> None:
        self.stop_service(service)
        self.after(900, lambda: self.start_service(service))

    def start_all(self) -> None:
        self.start_service(self.backend)
        self.after(1200, lambda: self.start_service(self.frontend))
        self.after(2000, self.ensure_tunnel_running)
        self.after(2600, self.refresh_tunnel)

    def bootstrap_services(self) -> None:
        self.log("system", "Auto-start check after 3 seconds...")
        self.refresh_all_statuses()

    def auto_start_if_needed(self) -> None:
        backend_ok, _ = http_ok(BACKEND_URL, timeout=2)
        frontend_ok, _ = http_ok(FRONTEND_URL, timeout=2)
        public_ok, _ = public_genesis_ok(timeout=4)
        if not backend_ok:
            self.start_service(self.backend)
        if not frontend_ok:
            self.after(1200, lambda: self.start_service(self.frontend))
        if not public_ok:
            self.after(2200, self.ensure_tunnel_running)
        if backend_ok and frontend_ok and public_ok:
            self.log("system", "Auto-start skipped: Backend, Frontend and Tunnel are already healthy.")

    def ensure_tunnel_running(self) -> None:
        ok, message = ensure_genesis_ingress()
        self.log("tunnel", message)
        public_ok, _ = public_genesis_ok(timeout=4)
        if public_ok and ok:
            self.refresh_tunnel()
            return
        status, _ = service_status(CLOUDFLARED_SERVICE)
        if status != "Running":
            self.start_user_tunnel()
        else:
            self.refresh_tunnel()

    def stop_app(self) -> None:
        self.stop_service(self.frontend)
        self.stop_service(self.backend)

    def restart_app(self) -> None:
        self.stop_app()
        self.after(1200, self.start_all)

    def service_uptime(self, service: ManagedProcess) -> str:
        if not service.started_at:
            return "Uptime: -"
        seconds = int(time.time() - service.started_at)
        minutes, sec = divmod(seconds, 60)
        hours, minutes = divmod(minutes, 60)
        return f"Uptime: {hours:02d}:{minutes:02d}:{sec:02d}"

    def probe_process(self, service: ManagedProcess) -> dict:
        """Blocking health probe. Runs on a worker thread; must not touch widgets."""
        pid = "PID: -"
        process = service.process
        if process and process.poll() is None:
            pid = f"PID: {process.pid}"
            ok, detail = http_ok(service.health_url)
            state = "Running" if ok else "Degraded"
            detail = detail if ok else f"Process running, health failed: {detail}"
            clear_process = False
        else:
            clear_process = True
            port = 8001 if service.health_url == BACKEND_URL else 5174
            attached_pid = port_listener_pid(port)
            ok, detail = http_ok(service.health_url, timeout=2)
            if ok:
                state = "Running"
                detail = "Already healthy; no duplicate start needed."
                if attached_pid:
                    pid = f"PID: {attached_pid}"
            else:
                state = "Stopped"
        return {"state": state, "detail": detail, "pid": pid, "clear_process": clear_process}

    def apply_process(self, service: ManagedProcess, card: ServiceCard, data: dict) -> None:
        """Widget update only. Runs on the Tk main thread."""
        if data["clear_process"]:
            service.process = None
        service.state = data["state"]
        service.detail = data["detail"]
        service.last_check = now_text()
        card.update_card(service.state, service.detail, data["pid"], self.service_uptime(service), f"Last check: {service.last_check}")

    def tunnel_metrics_status(self) -> tuple[bool, str]:
        details = []
        for url in TUNNEL_METRICS_URLS:
            ok, detail = http_ok(url, timeout=2)
            port = url.split(':')[-1].split('/')[0]
            details.append(f"{port}: {detail}")
            if ok:
                return True, f"metrics {port} OK"
        return False, "; ".join(details)

    def probe_tunnel(self) -> dict:
        """Blocking tunnel probe. Runs on a worker thread; must not touch widgets."""
        status, detail = service_status(CLOUDFLARED_SERVICE)
        metrics_ok, metrics_detail = self.tunnel_metrics_status()
        public_ok, public_detail = public_genesis_ok(timeout=5)
        user_tunnel = self.user_tunnel
        user_running = user_tunnel is not None and user_tunnel.poll() is None
        if public_ok:
            state = "Running"
            source = "service" if status == "Running" else "user connector" if user_running or metrics_ok else "public route"
            text = f"Tunnel OK via {source} - {metrics_detail} - public OK ({public_detail})"
        elif status == "Running" or user_running or metrics_ok:
            state = "Degraded"
            text = f"Connector active - {metrics_detail} - public: {public_detail}"
        else:
            state = "Stopped"
            text = detail or "No Cloudflared connector is running"
        service_text = f"Service: {status}"
        if user_running:
            service_text += f" - User PID: {user_tunnel.pid}"
        return {"state": state, "text": text, "service_text": service_text}

    def apply_tunnel(self, data: dict) -> None:
        """Widget update only. Runs on the Tk main thread."""
        self.tunnel_card.update_card(data["state"], data["text"], data["service_text"], "Metrics: 20249", f"Last check: {now_text()}")
        self.log("tunnel", data["text"])

    def refresh_tunnel(self) -> None:
        def worker() -> None:
            data = self.probe_tunnel()
            self.after(0, lambda: self.apply_tunnel(data))
        threading.Thread(target=worker, daemon=True).start()

    def start_user_tunnel(self) -> None:
        if self.user_tunnel and self.user_tunnel.poll() is None:
            self.log("tunnel", f"User tunnel already running with PID {self.user_tunnel.pid}.")
            return
        if not CLOUDFLARED_EXE.exists() or not CLOUDFLARED_USER_CONFIG.exists():
            self.log("tunnel", "Missing cloudflared.exe or user config.")
            return
        ok, message = ensure_genesis_ingress()
        self.log("tunnel", message)
        if not ok:
            return
        self.log("tunnel", "Starting user Cloudflared connector on metrics 20249...")
        try:
            self.user_tunnel = subprocess.Popen([str(CLOUDFLARED_EXE), "tunnel", "--config", str(CLOUDFLARED_USER_CONFIG), "--metrics", "127.0.0.1:20249", "run"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, text=True, encoding="utf-8", errors="replace", bufsize=1, **hidden_startup_kwargs())
            threading.Thread(target=self.stream_tunnel_output, daemon=True).start()
            self.log("tunnel", f"User tunnel started with PID {self.user_tunnel.pid}.")
        except Exception as exc:
            self.log("tunnel", f"Cannot start user tunnel: {exc}")
        self.after(2500, self.refresh_tunnel)

    def stream_tunnel_output(self) -> None:
        if not self.user_tunnel or not self.user_tunnel.stdout:
            return
        for line in iter(self.user_tunnel.stdout.readline, ""):
            if line.rstrip():
                self.log("tunnel", line.rstrip())
        self.log("tunnel", "User tunnel output stream ended.")

    def restart_tunnel(self) -> None:
        self.log("tunnel", "Restarting Cloudflared service...")
        threading.Thread(target=self._restart_tunnel_thread, daemon=True).start()

    def _restart_tunnel_thread(self) -> None:
        ok, message = restart_cloudflared_service()
        self.log("tunnel", message)
        if not ok:
            self.log("tunnel", "If permission is denied, run this watchdog as Administrator.")
        self.after(1500, self.refresh_tunnel)

    def health_loop(self) -> None:
        """The single periodic timer chain. Started once from __init__."""
        self.refresh_all_statuses()
        self.after(CHECK_INTERVAL_MS, self.health_loop)

    def refresh_all_statuses(self) -> None:
        # The probes below block for seconds (netstat, powershell, dead tunnel ports).
        # They must never run on the Tk main thread or the GUI stops accepting clicks.
        # One-shot and non-blocking: if a probe is already in flight, skip this round
        # rather than queueing another timer chain.
        if not self.health_lock.acquire(blocking=False):
            return
        threading.Thread(target=self._health_worker, daemon=True).start()

    def _health_worker(self) -> None:
        backend_data = frontend_data = tunnel_data = None
        try:
            backend_data = self.probe_process(self.backend)
            frontend_data = self.probe_process(self.frontend)
            tunnel_data = self.probe_tunnel()
        except Exception as exc:
            self.log("system", f"Health check failed: {exc}")
        finally:
            # Always hand back to the main thread; otherwise the lock is never
            # released and the refresh loop stops for good.
            try:
                self.after(0, lambda: self._apply_health(backend_data, frontend_data, tunnel_data))
            except Exception:
                self.health_lock.release()

    def _apply_health(self, backend_data, frontend_data, tunnel_data) -> None:
        try:
            if backend_data:
                self.apply_process(self.backend, self.backend_card, backend_data)
            if frontend_data:
                self.apply_process(self.frontend, self.frontend_card, frontend_data)
            if tunnel_data:
                self.apply_tunnel(tunnel_data)
            states = {self.backend.state, self.frontend.state, self.tunnel_card.status_var.get()}
            if states == {"Running"}:
                self.overall.configure(text="All Systems Running", bg=THEME["green"])
            elif "Stopped" in states:
                self.overall.configure(text="Attention Needed", bg=THEME["red"])
            else:
                self.overall.configure(text="Starting / Degraded", bg=THEME["amber"])
        finally:
            self.health_lock.release()

    def on_close(self) -> None:
        if messagebox.askyesno("Close Watchdog", "Dong watchdog? Backend/Frontend do watchdog mo se tiep tuc chay neu khong dung."):
            if messagebox.askyesno("Stop Services", "Ban co muon dung Backend va Frontend do watchdog mo khong?"):
                self.stop_app()
            self.destroy()

if __name__ == "__main__":
    acquire_single_instance_lock()
    app = WatchdogApp()
    try:
        app.mainloop()
    finally:
        cleanup_single_instance_lock()
        try:
            app.destroy()
        except Exception:
            pass
