# bin/ — những thứ không còn dùng

Mọi thứ trong đây đã được kiểm chứng là **không có gì trong app gọi tới** trước khi chuyển vào.
Không xoá gì cả — chỉ dời ra khỏi đường đi. Muốn lấy lại thì `git mv` (hoặc `mv`) ngược về chỗ cũ.

Sau khi dời, đã kiểm lại: `import main` sạch · backend khởi động sạch · `npm run build` sạch.

Tổng: **671 MB**, trong đó 631 MB là build output cũ.

---

## `stale-build-output/` — 631 MB

`dist-backend/`, `build-backend/`, `build-tmp/`, `__pycache__/`

Đây là **bản build của tên dự án cũ**. Mọi thư mục trong đó tên là `novivo_backend`, trong khi
build hiện tại sinh ra và mong đợi `novivo_genesis_backend`:

- `backend/novivo_genesis_backend.spec` → `name="novivo_genesis_backend"`
- `frontend/package.json` → `extraResources.from: "../dist-backend/novivo_genesis_backend"`
- `scripts/build_all.bat` → tìm `dist-backend\novivo_genesis_backend`

Nên bản build này **không dùng được nữa** kể cả khi muốn đóng gói. Chạy `build.bat` sẽ sinh
lại đúng tên.

## `codegen-scripts/` — 564 KB

`write_*.py` (12 file), `fix_*.py` (9 file), `audit_iso.py`

Script sinh code / vá code **chạy một lần** hồi tháng 4. Mỗi file chứa nguyên nội dung một
trang `.jsx` dưới dạng chuỗi rồi ghi đè ra `frontend/src/pages/`.

> **Đừng chạy lại.** Ví dụ `write_tech.py` sẽ ghi đè `TechResearchPage.jsx` bằng bản tháng 4,
> xoá sạch mọi thay đổi từ đó tới nay. Đây là lý do chính chúng được đưa ra khỏi thư mục gốc.

## `backend-oneshot-scripts/` — 186 KB

Hai nhóm:

- **Công cụ xem/sửa DB chạy một lần**: `inspect_db.py`, `inspect_universe.py`, `list_tables.py`,
  `show_schema.py`, `rename_universe.py`, `migrate_library_source.py`, `fix_character_roles.py`,
  `fix_enum_values.py`, `fix_review_setting.py`, `_syntax_check.py`,
  `setup_ios_universe.py`, `create_universe_ios.py`
- **Seed của dự án cũ "udacert"**: `seed_rag_udacert.py`, `seed_udacert_docs.py`,
  `seed_udacert_news.py`, `seed_via_api.py` — hai file giữa còn **hỏng sẵn**: chúng
  `import KnowledgeDocument from models.content`, mà class đó đã bị xoá khỏi model từ lâu.

`services/review_worker_service.py` có nhắc tên 5 file trong danh sách `_SKIP_FILES` (để AI
code-review bỏ qua chúng) — đó chỉ là danh sách loại trừ, không phải phụ thuộc.

## `old-databases/` — 13 MB

`content_planner.db` (ở gốc và trong `backend/`). Tên DB cũ. `backend/config.py` đang dùng
`novivo_genesis.db`; không chỗ nào còn trỏ tới `content_planner.db`.

## `logs/` + `logs-old/` — 12 MB

Log chạy cũ (`server.log`, `chroma.log`, `backend_*.log`, `uvicorn_*.txt`, `build*.log`,
`crash_log.txt`, `_gui_run_*.txt`, `schema_out.txt`) và thư mục `logs/` cũ — trong đó có một
bản backup DB 12 MB từ tháng 7.

## `old-docs/` — 1.1 MB

`API_AUDIT_COMPLETE.md`, `API_ERROR_FIXES.md`, `IMPLEMENTATION_COMPLETE.md`,
`RESPONSIVE_DESIGN_SUMMARY.md` (đều tháng 4, đã bị các bản audit sau thay thế),
`docs_full.txt` / `docs_part2.txt` (bản dump thô), `tmp_lines.txt`,
và `Hướng Dẫn Cấu Hình Claude Code.docx` (tài liệu về Claude Code, không liên quan tới app).

Giữ lại ở gốc: `README.md`, `SYSTEM_FUNCTIONS.md`, `AUDIT_PLAN.md`, `AUDIT_FINAL_REPORT.md`,
`AUDIT_ROUND2.md` — vì vẫn là tài liệu hiện hành và tham chiếu lẫn nhau.

## `screenshots/` — 4 MB

`LOGO KO CHU.png`, `NEN DEN.png`, `ss3.png`, và thư mục `output/` (ảnh chụp màn hình).
Frontend có bộ logo riêng ở `frontend/public/` (`icon.ico`, `logo-full.png`, `logo-icon.png`) —
đó mới là bộ được `package.json` dùng để đóng gói.

## `backend-test-data/` — 9.3 MB

`chroma_test2/`, `chroma_test_tmp/` (kho vector thử nghiệm), `backups/` (file backup sinh ra
lúc kiểm thử). Thư mục `backups/` sẽ tự tạo lại khi bấm "Sao lưu hệ thống" trong trang Quản trị.

## `stray/` — 72 KB

- `OrchestratorPage.jsx` — bản sao lạc chỗ ở thư mục gốc, bản thật nằm ở
  `frontend/src/pages/OrchestratorPage.jsx`
- `watchdog.py.bak` — bản lưu cũ của `watchdog.py`

---

## Cố ý GIỮ LẠI, không đưa vào đây

| File | Lý do |
|---|---|
| `version.json` | `scripts/build_all.bat`, `bump_version.py`, `upload_release.py` đều đọc |
| `docs/` (46 file spec) | tài liệu đặc tả sản phẩm, đang được git theo dõi |
| `backend/test_genz_models.py` | comment trong `routers/settings.py` và `services/claude_service.py` chỉ người đọc sang file này |
| `backend/default_knowledge.json` | được `novivo_genesis_backend.spec` đóng gói vào bản build |
| `backend/media/` | thư mục rỗng, là nơi pipeline sản xuất ghi asset ra |
| `.watchdog.pid` | **trạng thái đang chạy** — watchdog dùng làm khoá chống chạy hai bản. Dời đi lúc watchdog đang chạy có thể làm mở được bản thứ hai. Đã bỏ khỏi git và cho vào `.gitignore` thay vì dời. |
