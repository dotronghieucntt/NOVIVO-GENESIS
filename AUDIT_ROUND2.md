# NOVIVO GENESIS — Vòng kiểm tra 2: chức năng nào chưa chạy

**Ngày:** 2026-08-24 (chạy tự động qua đêm)
**Phạm vi:** toàn bộ 558 endpoint backend + 51 trang frontend.
**Phương pháp:** khác hẳn vòng 1. Vòng 1 đọc code và đối chiếu. Vòng này **chạy thật**:
dựng backend riêng trên bản sao DB rồi bắn request vào từng endpoint một, đọc traceback
thật thay vì suy đoán.

---

## Cách kiểm tra

1. Dựng 2 backend độc lập trên bản sao `novivo_genesis.db` (không đụng dữ liệu thật).
2. **Quét 245 endpoint GET** — mọi lỗi 500 đều là lỗi thật.
3. **Quét 313 endpoint POST/PATCH/PUT/DELETE** — sinh body từ chính OpenAPI schema.
4. **Dò route bị che** — route khai báo sau route có `{param}` cùng dạng thì không bao giờ chạy được.
5. **Đối chiếu 552 lệnh gọi API của frontend** với route backend thật.
6. **Dò dữ liệu mồ côi** trong 66 bảng.
7. Chạy thật 4 bộ sinh ý tưởng + RAG bằng API key thật để xác nhận hoạt động.

Mỗi lần sửa xong lại chạy lại toàn bộ để chắc không vỡ chỗ khác.

**Kết quả cuối:** 245/245 GET sạch · 313 mutation không còn lỗi 500 thật · 0 route bị che ·
552/552 lệnh gọi frontend khớp · 0 dòng mồ côi · `npm run build` sạch · `import main` sạch.

---

## 1. Những thứ hỏng hoàn toàn — nay đã chạy

### 1.1. Đăng nhập nội bộ luôn trả lỗi 500
`POST /api/auth/token` **crash 100%**, không phải sai mật khẩu mà là lỗi hệ thống, vì hai
nguyên nhân chồng lên nhau:

- `verify_password` gọi thẳng `bcrypt.checkpw` trên chuỗi `__novivo_sso__` (dấu hiệu tài
  khoản chỉ đăng nhập qua SSO) → `ValueError: Invalid salt` thoát ra thành 500.
- Kể cả khi mật khẩu đúng, `UserOut` khai `permissions: dict` nhưng cột trong DB là NULL →
  ValidationError → 500.

Nghĩa là **đường đăng nhập nội bộ chưa từng hoạt động**. App chạy được vì đi qua SSO ngoài.
Đã sửa: sai mật khẩu trả 401 bình thường, tài khoản SSO bị từ chối đúng cách, `permissions`
NULL/JSON-string đều được chuẩn hóa.

### 1.2. Tạo nhanh Vũ Trụ (Quick-Start) — chết trước khi ghi được dòng nào
`POST /api/universe/universes/quick-start` truyền `is_active=True` vào `Universe(...)`, mà
model không có cột đó → `TypeError`. Endpoint dựng sẵn Vũ trụ + Macro Arc + Mùa 1 + 5 luật
máu + 3 công thức trong một phát — **chưa bao giờ chạy được, và cũng chưa có nút nào gọi tới**.
Đã sửa (dùng `status=UniverseStatus.active`) và thêm ô "Khởi tạo nhanh" trong modal tạo Vũ trụ.

### 1.3. Radar Thực Tế — tạo sự kiện luôn 500
`realworld_event_service` lọc `Universe.is_active == True` → `AttributeError`. `POST /api/events/create`
hỏng mọi lần gọi.

### 1.4. Control Center — 2 tab chết
- **Xem trước tác động** (`GET /api/control/preview`): cùng lỗi `Universe.is_active` → 500 mọi lần.
- **Dòng Thời Gian** (`GET /api/control/universe/{id}/arc`): đọc `SeasonArc.theme` và
  `target_end_episode` — hai cột không tồn tại → 500 với mọi Vũ trụ đã có Mùa. Frontend nuốt lỗi
  bằng `catch {}` nên người dùng chỉ thấy thẻ trống, không thấy báo lỗi.

### 1.5. Lịch sử Check-in của Learning Loop — không bao giờ mở được
`/api/learning/checkins/history` khai báo **sau** `/api/learning/checkins/{checkin_id}`.
FastAPI khớp theo thứ tự khai báo nên chữ "history" bị nuốt làm `checkin_id` → luôn trả 422.
Frontend có gọi endpoint này. Đã chuyển lên trước và thêm bộ dò tự động — hiện 0 route bị che.

### 1.6. Toàn bộ tìm kiếm ngữ nghĩa (RAG) đã chết
Đợt đổi tên dự án đã đổi tên các collection ChromaDB `novivo_*` → `novivo_genesis_*`.
Lớp tương thích không đọc được collection cũ (lỗi phiên bản chromadb), nên **mọi collection mới
đều rỗng — 0 vector**. Các dòng trong SQL vẫn giữ `chroma_id` nên nhìn bề ngoài không ai biết.

Thực tế: Tiếng nói Founder (5 dòng / 0 vector), Công thức (4/0), Kỹ xảo (24/0), Bộ nhớ Vũ trụ (1/0).
Mọi tìm kiếm ngữ nghĩa ở các trang đó **luôn trả về rỗng** — đúng kiểu hỏng mà nhìn giao diện
không thể phát hiện.

Đã thêm `services/rag_status_service.py` + mục **"Tìm kiếm ngữ nghĩa (RAG)"** trong Quản trị:
so sánh số dòng DB với số vector, và một nút **"Index lại tất cả"** dựng lại toàn bộ.
Đã chạy thử trên bản sao: 5 + 4 + 24 + 16 vector được dựng lại, truy vấn
"cách kể chuyện gây tò mò" trả đúng "Kết video bằng câu hỏi, không phải câu khẳng định".

> **Việc bạn cần làm:** mở Quản trị → Kiểm tra → **Index lại tất cả**. Mất vài phút (mỗi dòng
> là một lần gọi embedding). Tôi không tự chạy trên DB thật vì backend của bạn đang giữ file.

### 1.7. Dựng video: FFmpeg chưa cài mà pipeline vẫn báo "xong"
Máy chưa có FFmpeg. Khi thiếu FFmpeg, khâu lắp ráp **đánh dấu asset là `ready`, đẩy tập sang
`rough_cut`, job `done` progress 100%** — trong khi không có file video nào được tạo. Người dùng
thấy "hoàn thành", rồi bấm xem video thì nhận 404 không kèm lý do.

Đã sửa: job **thất bại thật** kèm câu chỉ dẫn cụ thể ("cài FFmpeg rồi thêm vào PATH, hoặc đặt
biến `FFMPEG_BIN`"), và trang Observability hiện cảnh báo ngay.

### 1.8. 5 tác vụ "hàng ngày" chỉ chạy đúng một lần
`_daily_canvas_pulse`, `_daily_learning_loop`, `_async_learning_maintenance`, `_async_tech_scan`,
`_async_open_system_pulse` đều khóa theo ngày bằng file — nhưng chỉ được gọi **một lần lúc khởi động**,
không có vòng lặp. Watchdog giữ backend chạy liên tục nhiều ngày, nên **từ ngày thứ hai trở đi
không có tác vụ nào chạy nữa**: không ghi nhịp Canvas, không hết hạn check-in, không quét công nghệ,
và "sáng ra Founder có ý tưởng mới chờ duyệt" không bao giờ xảy ra.

Đã thêm `_daily_job_supervisor()` chạy mỗi giờ, để chính khóa-theo-ngày của từng tác vụ quyết định
có việc hay không.

---

## 2. Lỗi dữ liệu — một request sai làm chết trang vĩnh viễn

### 2.1. Giá trị enum rác ghi thẳng vào DB
SQLAlchemy `Enum` mặc định `validate_strings=False`: một chuỗi không thuộc enum được **ghi
nguyên xi** vào DB. Nhưng khi *đọc* lại thì nổ `LookupError`. Nghĩa là **một request sai duy nhất
làm mọi lần đọc bảng đó trả 500 vĩnh viễn**, chỉ sửa được bằng cách vào DB tay.

Đã tái hiện thật: `POST /api/budget/entries` với category rác → từ đó `GET /api/budget/entries`
500 mãi mãi. Tương tự với Failure, Founder Voice, Platform Rules, Compliance.

Sửa: `core/enum_guard.py` chặn ngay lúc ghi (ORM `before_insert`/`before_update`), chấp nhận cả
tên lẫn giá trị của enum, từ chối phần còn lại bằng lỗi 422 rõ ràng. Không dùng `validate_strings=True`
vì cùng đường code đó cũng dùng cho điều kiện lọc SELECT — bật lên sẽ làm hỏng các bộ lọc.

Đã quét DB thật: **0 dòng enum hỏng** — chưa ai vấp phải, nhưng lỗ hổng đã bịt.

Phát hiện kèm theo: `routers/orchestrator.py:295` ghi `status="Đã đăng"` (dạng *giá trị*, trong khi
DB lưu dạng *tên*) — đây chính là loại ghi sẽ làm hỏng bảng. Guard mới tự chuyển thành `published`.

### 2.2. Cột JSON không kiểm kiểu — cùng hậu quả
`PUT /api/sociology/{id}` khai `active_issues: Optional[list]` (không kiểu). Gửi `["abc"]` vào là
lưu được, rồi **mọi lần đọc trang Xã Hội Học sau đó đều 500** (`'str' object has no attribute 'get'`).
Y hệt với `seeds_planted` / `seeds_harvested` của Timeline.

Đã sửa: khai kiểu thật (`list[IssueConfig]`, `list[Seed]`, có `extra="allow"` để không mất field
UI gửi kèm), và các hàm đọc bỏ qua phần tử sai kiểu để dòng cũ không giết trang. Đã quét toàn bộ
router tìm cùng loại lỗi — chỉ còn `controversy_questions` của Drama, cũng đã vá.

### 2.3. 655 dòng dữ liệu mồ côi trong DB thật
Xóa một Vũ trụ chỉ dọn 4 module, trong khi có **49 bảng mang `universe_id`** cộng 17 bảng con.
DB thật đang giữ **655 dòng của 4 Vũ trụ đã xóa** (2, 3, 4, 5) trên 17 bảng — riêng `trend_alerts`
573 dòng. Không hiện ở bất kỳ trang nào, chỉ chiếm chỗ và làm sai các con số thống kê.

Đã thay bằng `services/universe_purge_service.py`: đi theo metadata của SQLAlchemy thay vì danh
sách viết tay, nên module thêm sau này tự động được bao phủ. Đã kiểm chứng: tạo Vũ trụ + nhân vật
+ bí ẩn rồi xóa → còn lại 0 dòng.

Thêm **"Dữ liệu mồ côi"** trong Quản trị: nút Quét (chỉ đọc) và nút Dọn.

> **Việc bạn cần làm:** Quản trị → Sao lưu hệ thống → Quét → Dọn 655 dòng.
> Tôi không tự xóa dữ liệu thật của bạn.

### 2.4. Tạo lore cho Vũ trụ không tồn tại
4 endpoint tạo của Kho Nội Bộ nhận thẳng `universe_id` từ URL mà không kiểm tra. Gõ nhầm id là
sinh ra lore không thuộc về đâu cả. Đã thêm kiểm tra → 404.

---

## 3. Bảo mật

### 3.1. Bất kỳ nhân viên nào cũng tự thăng mình lên Tầng 1
`POST /api/power/company/promote/{user_id}` chỉ yêu cầu đăng nhập, trong khi nó **hạ `company_tier`** —
đúng thứ mà `require_tier()` dùng để phân quyền. Nhân viên bất kỳ gọi endpoint này lên chính mình
là mở khóa toàn bộ tính năng giới hạn theo tầng. Giao diện không bao giờ gọi nên lỗ hổng vô hình.
Đã gắn `require_tier(1)` (chỉ Founder/Admin) + chặn `user_id` không tồn tại.

### 3.2. Lỗi hệ thống rò nội dung ra client
Handler `Exception` trả nguyên `f"Internal server error: {type(exc).__name__}: {exc}"` cho mọi môi
trường — kèm cả câu SQL, đường dẫn file và nội dung dòng dữ liệu. Nay chỉ hiện khi `DEBUG=true`.

### 3.3. Key Anthropic đang bị từ chối mà không ai biết
Provider đang đặt là `claude` / `claude-opus-4-8` qua proxy genz, nhưng **key trả về 401 Invalid API key**.
Code âm thầm rơi về Gemini. Hệ quả: bạn tưởng đang chạy Opus 4.8, thực tế mọi lệnh chạy bằng Gemini —
và mỗi lệnh AI đều tốn thêm một vòng gọi mạng chỉ để bị từ chối.

Không sửa được key hộ bạn, nhưng đã:
- Thêm **circuit breaker**: gặp 401/403 thì ngưng gọi Claude 15 phút. Đo được: mỗi lệnh AI nhanh
  hơn ~1.8 giây. Tự bỏ chặn ngay khi bạn đổi key hoặc bấm "Test Claude" thành công.
- Trang **Observability** hiện banner: "đã chọn claude — đang thực chạy bằng gemini" kèm lý do.

> **Việc bạn cần làm:** Cài đặt → AI → Test Claude. Key hiện tại đang sai.

---

## 4. Lỗi 500 thay vì báo lỗi tử tế

Trước đây khi AI hỏng, người dùng nhận "Internal server error" kèm nguyên khối JSON của Google.
Đã gom về `core/ai_errors.py` — một chỗ duy nhất dịch lỗi nhà cung cấp thành câu tiếng Việt +
mã HTTP đúng (503 chưa có key / 429 hết quota / 504 quá chậm / 503 chặn khu vực), áp cho 16 endpoint.

Cùng đợt: thêm handler cho `IntegrityError` (409 trùng khóa / 422 thiếu trường) và `ValueError`
(404 "không tìm thấy" / 400 còn lại) — trước đó 16 chỗ trong service raise `ValueError` mà router
không bắt, đều rơi ra thành 500.

Các chỗ khác đã vá: tải file backup không tồn tại (500 → 404), `generate-questions` khi tập đã bị
xóa (`AttributeError` → 404), `self-correct` gộp 3 kiểu hỏng khác nhau thành một câu "check logs"
(nay tách 404 / 422 / 503).

---

## 5. Chức năng đã xây xong nhưng không có nút bấm — nay đã có

Dò được **23 endpoint backend mà frontend chưa từng gọi**. Đã làm giao diện cho những cái có giá trị,
nay còn 8 và tất cả đều hợp lý (login đi qua SSO, chat dùng fetch riêng, endpoint gộp mà trang đã tự ghép…).

| Chức năng | Trạng thái trước | Nay |
|---|---|---|
| **5 Nguồn Sáng Tạo** (Hệ Thống Mở) | 4 bộ sinh ý tưởng + 2 danh mục, code đủ, không nút nào gọi | Tab mới "5 Nguồn Sáng Tạo": Kết Hợp Không Tưởng · Nghịch Lý · Tương Lai Ngược · Vùng Ngoại Vi. **Đã chạy thật cả 4 với AI thật** — ví dụ "logistics + tình yêu tuổi teen" ra "HẬU CẦN TÌNH YÊU: Chuỗi cung ứng cảm xúc" |
| **Manh mối & lời giải Bí Ẩn** (Kho Nội Bộ) | chỉ liệt kê được tên bí ẩn | Hàng mở rộng: xem manh mối, thêm manh mối theo tập, đánh dấu đã giải |
| **Khởi tạo nhanh Vũ Trụ** | endpoint hỏng + không có nút | Ô "Khởi tạo nhanh" trong modal tạo Vũ trụ |
| **Tầng 3 — Giao Thoa** (Bản đồ quyền lực) | tab tên "Giao Thoa" nhưng chỉ hiện form nhập | Bảng điểm giao thoa thật + liệt kê luật công ty chưa được phản chiếu vào Vũ trụ |
| **Tầng 2 — Xếp hạng theo kết quả** | 4 tầng tĩnh gõ tay | Bảng xếp hạng thật từ Activity Trail + nút "Kiểm tra tầng" từng người + Founder xác nhận thăng cấp |
| **Danh sách & tải bản sao lưu** | chỉ thấy file vừa tạo trong phiên | Liệt kê toàn bộ backup + nút tải về |
| **Dọn dữ liệu mồ côi** | không có | mục mới trong Quản trị |
| **Trạng thái RAG + index lại** | không có | mục mới trong Quản trị |

---

## 6. Việc audit vòng 1 để lại — đã quyết và làm

| Mục vòng 1 | Quyết định |
|---|---|
| Gemini bị chặn khu vực | **Không còn đúng.** Gemini chạy tốt (đã test thật). Vấn đề thật nằm ở key Claude sai — xem 3.3 |
| Evolution Map mâu thuẫn thứ tự giai đoạn | Enum khai `phuc_sinh` trước `cuc_thinh`, nhưng runtime (`STAGE_ORDER`), frontend và toàn bộ nội dung mô tả giai đoạn đều dùng `cuc_thinh` trước `phuc_sinh`. **Runtime là đúng** ("Phục Sinh mang ký ức của 4 giai đoạn trước"). Đã sửa thứ tự khai báo enum cho khớp — 0 dòng dữ liệu bị ảnh hưởng vì tất cả đang ở `khai_sinh`. Macro Arc là hệ độc lập, thứ tự riêng, không đụng tới |
| Drama & Sociology thiếu phân quyền ghi | **Kết luận vòng 1 sai.** Đã kiểm tra: Memory Map, Int Library, Truth, Society đều chỉ dùng `get_current_user` cho thao tác ghi. Drama/Sociology **đang nhất quán** với anh em cùng nhóm. Không đổi |
| Không có khóa chống ghi đè khi 2 người sửa cùng lúc | Không làm — là thay đổi kiến trúc cho toàn bộ app, cần bạn quyết trước |
| `promote/{user_id}` thiếu gate | **Đã vá** — xem 3.1 |
| Vài tính năng backend chưa có UI | **Đã làm** — xem mục 5 |

---

## 7. Phát sinh thêm khi kiểm tra

- **Bug ngầm**: 9 model chỉ được import lười nên vắng mặt trong `Base.metadata` lúc import.
  `init_db()` có import đủ nên bảng vẫn được tạo — không phải lỗi, nhưng khiến công cụ dọn dẹp
  ban đầu bỏ sót 4 bảng. Đã xử lý.
- **File rác trong git**: 4 file cờ trạng thái chạy (`.canvas_pulse_date`…) đang được git theo dõi
  nên mỗi lần chạy app là một diff. Đã đưa vào `.gitignore` và gỡ khỏi index.
- **Script chết**: `seed_udacert_docs.py` và `seed_udacert_news.py` import `KnowledgeDocument` từ
  `models.content` — class đó đã bị xóa. Hai script này thuộc dự án cũ, không nằm trong app, để nguyên.
- `POST /api/academy/exercises/{id}/submit` chấm điểm nền bằng session DB của request (đã đóng).
  Mọi tác vụ nền khác trong codebase đều tự mở session riêng. Đã sửa cho nhất quán.

---

## 8. Ba việc chỉ bạn làm được

1. **Cài đặt → AI → Test Claude** — key Anthropic hiện tại đang bị từ chối (401).
2. **Quản trị → Sao lưu → Quét → Dọn** 655 dòng dữ liệu mồ côi.
3. **Quản trị → RAG → Index lại tất cả** — dựng lại toàn bộ tìm kiếm ngữ nghĩa.

Cài thêm FFmpeg nếu muốn dùng khâu dựng video (mọi khâu khác không cần).

---

**Toàn bộ thay đổi đang nằm trong working tree, chưa commit** — 49 file sửa, 4 file mới
(`core/ai_errors.py`, `core/enum_guard.py`, `services/rag_status_service.py`,
`services/universe_purge_service.py`).

---

# Vòng 2B — rà soát sâu (cùng đêm, sau khi vòng 2 đã xong)

Vòng 2 kiểm tra bằng cách gọi API. Vòng này kiểm tra những thứ **API không nhìn thấy**:
chạy thật 50 trang trong trình duyệt, bấm ~700 nút, và đối chiếu tự động 5 lớp dữ liệu
giữa frontend và backend.

## 1. Hai component trong trang Cài Đặt crash khi render — cả tab AI chết

`backend`... không, đây là frontend: `src/components/settings/shared.jsx` chỉ có

```js
export { INPUT, LABEL, CARD, BTN_PRIMARY } from '@/lib/uiTokens'
```

`export ... from` **tái xuất cho module khác import, nhưng KHÔNG tạo biến trong scope của
chính file đó**. Hai component ngay bên dưới — `NumberField` và `SaveBar` — dùng `LABEL`,
`INPUT`, `BTN_PRIMARY` nên **ném ReferenceError ngay khi render**:

```
ReferenceError: LABEL is not defined
ReferenceError: BTN_PRIMARY is not defined
```

Hậu quả: tab **AI** và tab **Tự Động Hoá** của trang Cài đặt hỏng — kể cả **nút Lưu**
(`SaveBar`). Nghĩa là chính chỗ để sửa API key Claude mà vòng 2 chỉ ra thì lại không dùng được.

`npm run build` không bao giờ bắt được vì cú pháp hoàn toàn hợp lệ. Chỉ lộ ra khi render thật.

Đã sửa (thêm `import` thật bên cạnh dòng re-export) và quét toàn frontend tìm cùng mẫu lỗi:
0 chỗ còn lại. Chạy thêm ESLint `no-undef` trên toàn bộ `src/`: sạch.

Xác nhận sau khi sửa: bấm 42 nút trong trang Cài đặt, 0 lỗi; tab AI hiện đầy đủ
Temperature / Thinking Budget / Claude Max Tokens / Trùng lặp tối đa / Chủ đề mỗi ngày.

## 2. Bộ lọc "chân lý theo giai đoạn" không hề lọc

`GET /api/truth/universe/{id}` có docstring và giao diện đều nói là trả về các chân lý
**khớp với giai đoạn arc hiện tại**. Code thật thì append **mọi** chân lý có
`strongest_in_phases` khác rỗng — tức là trả về nguyên danh mục, nhãn "matched" vô nghĩa.

Đã sửa để lọc thật. Kèm theo một vấn đề vốn có: nội dung module Truth viết theo bộ 5 giai
đoạn cũ, còn MacroArc chạy bộ 6 giai đoạn mới — nên 3 giai đoạn mới không khớp gì cả.
Thêm bảng ánh xạ theo đúng ghi chú trong `models/universe.py`. Kết quả sau khi sửa:

| Giai đoạn | Chân lý khớp (trước: luôn 12) |
|---|---|
| khai_sinh | 3 |
| sa_nga / dong_hoang | 10 |
| cuc_thinh | 5 |
| phuc_sinh / khai_huyen | 6 |

## 3. Danh sách tuỳ chọn của frontend lệch enum backend

Tự động đối chiếu mọi danh sách hằng trong frontend với enum thật. 15 chỗ lệch, trong đó
4 là lỗi thật có dữ liệu thật đang bị ảnh hưởng:

- **Tiếng Nói Founder** — `belief`, `style`, `value` thiếu trong danh sách UI. Cả **5/5 entry
  đang có trong DB** đều thuộc 3 loại này, nên tất cả rơi vào nhánh fallback và bị hiển thị
  nhầm thành **"Thẩm mỹ"**. Khối prompt gửi cho AI cũng in ra slug trần `BELIEF` / `STYLE`.
  Đã bổ sung ở cả frontend lẫn backend, và đổi fallback để không còn đội lốt danh mục khác.
- **Thuật toán nền tảng** — thiếu `content_format`, trong khi **có 3 luật thật** thuộc loại đó
  nên không lọc được và hiện sai nhãn.
- **Bộ Não Điều Phối** — thanh tiến trình tra thẳng vào danh sách 4 mốc, nên tập đang ở
  `queued` / `generating` / `assembling` cho ra index −1 và hiện như **"chưa bắt đầu"** ngay
  giữa lúc đang sản xuất. Ba trạng thái đó cũng không có bộ lọc nào chạm tới.
- **Mạng Lưới Sống** — dải giai đoạn dùng bộ 5 giai đoạn đã bỏ, và tô sáng cứng ô đầu tiên
  (`i === 0`) chứ không đọc giai đoạn thật, nên **luôn báo "Khai Sinh"** với mọi Vũ trụ.
  Đã cho `power-balance` trả kèm `arc_stage` và dùng nó.

## 4. Mọi lỗi giá trị sai đều bị báo là "không tìm thấy"

37 chỗ trong router viết `except ValueError as e: raise HTTPException(404, str(e))`. Nhưng
tầng service ném `ValueError` cho hai chuyện khác hẳn nhau: bản ghi không tồn tại, và giá trị
gửi lên không hợp lệ. Kết quả thật:

```
PATCH /api/technique/1  {"tang": "sai"}
→ 404: 'sai' is not a valid TechniqueTang
```

Người dùng sửa kỹ xảo bằng một giá trị sai thì được báo **"không tìm thấy kỹ xảo"**.

Đã thay cả 37 chỗ bằng `core/http_errors.from_value_error()` — phân loại theo nội dung thông
báo mà service đã viết sẵn. Kiểm chứng: giá trị sai → **422**, id không tồn tại → **404**.

## 5. Lỗi React ở trang Xã Hội Vạn Vật

`CharacterCard` nằm trong `<AnimatePresence mode="popLayout">` nhưng là function component
thường, nên React báo *"Function components cannot be given refs"*, ref bị bỏ qua và
popLayout không đo được kích thước — hiệu ứng khi xoá nhân vật chạy sai. Đã bọc `forwardRef`.

## 6. Những lớp đã kiểm tra và KHÔNG có lỗi

Ghi lại để lần sau khỏi làm lại:

| Lớp kiểm tra | Cách làm | Kết quả |
|---|---|---|
| 50 trang load | chạy thật trong Chromium, bắt console + request | **0 lỗi** |
| ~700 lượt bấm nút / tab / mở rộng | tự động trên từng trang | chỉ 2 lỗi (mục 1 và 5), đã sửa |
| Frontend đọc field backend không trả | đối chiếu với response thật đã ghi lại | 0 (2 cảnh báo đều là dương tính giả) |
| Nuốt lỗi khi bấm nút ghi | quét mọi `catch {}` rỗng | **0** — 34 chỗ đều là đọc, chấp nhận được |
| Biến dùng nhưng chưa khai báo | ESLint `no-undef` toàn `src/` | sạch sau khi sửa mục 1 |
| Tham số `limit` / `top_k` | gọi thật, đếm số dòng trả về | **20/20 đúng** |
| Bộ lọc tuỳ chọn | lọc theo giá trị có thật, kiểm tra từng dòng | **24/24 đúng** |
| Sửa rồi lưu có thật sự lưu | PATCH → đọc lại → so từng field | **16/16 đúng** |
| Phân quyền menu FE vs BE | so 48 mục menu với 47 khoá quyền | khớp (`/control` là admin-only nên không cần khoá) |
| 13 tầng prompt gửi cho AI | dựng thật từng tầng, đo độ dài | 12 tầng có nội dung; tầng Hệ Thống Mở rỗng **đúng thiết kế** (chờ Founder duyệt ý tưởng) |

## Kết quả kiểm tra cuối (sau toàn bộ thay đổi vòng 2 + 2B)

```
backend import                      OK
route bị che                        0
552/552 lệnh gọi frontend khớp      0 thiếu
245 endpoint GET                    0 lỗi 500
313 endpoint mutation               0 lỗi thật (16 cái còn lại là 503 đúng do test cố tình bỏ trống API key)
dữ liệu mồ côi                      0
npm run build                       sạch
50 trang chạy trong trình duyệt     0 lỗi console
```
