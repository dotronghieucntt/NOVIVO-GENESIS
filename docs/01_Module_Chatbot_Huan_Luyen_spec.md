# Đặc tả kỹ thuật: Module Chatbot Huấn luyện
> **Nguồn:** 1.txt | **Vị trí:** Hạ tầng — Lớp Nhập liệu tri thức

---

## 1. Vấn đề Cốt lõi

Hệ thống AI cần được "nạp" định hướng, luật lệ, lore và phong cách từ Founder. Nhưng Founder không phải kỹ sư — không thể gõ JSON tay hay viết config. Chatbot Huấn luyện là giao diện tự nhiên giữa ngôn ngữ con người và cơ sở dữ liệu có cấu trúc của hệ thống.

---

## 2. 3 Pha Hoạt động

### Pha 1 — Nhập liệu Đa phương tiện (Free-form Input)
Founder tương tác tự do với bot:
- Nói chuyện miệng / gõ text thông thường
- Paste đoạn caption video đối thủ
- Upload ảnh screenshot
- Kể câu chuyện: *"Tao muốn vũ trụ tiếp theo về đề tài X, cảm giác tối, bí ẩn..."*

Bot đặt câu hỏi khai thác thêm liên tục đến khi thu đủ dữ liệu:
- *"Hook 3 giây của vũ trụ này mày muốn là âm thanh hay hình ảnh?"*
- *"Nhân vật phản diện trong vũ trụ này có tên chưa?"*
- *"Tập 1 mày muốn cảm xúc chủ đạo là gì?"*

### Pha 2 — Trích xuất Có Cấu trúc (Parse & Classify)
Bot **không lưu nguyên cục chat**. Sau khi hiểu đủ, nó tự parse ra JSON tương ứng và đưa đúng dữ liệu vào đúng Module:

| Loại thông tin | Đích lưu |
|---|---|
| Luật sản xuất, hook rule | Module 1 — Quy tắc (Bộ Luật Máu) |
| Nhân vật, địa điểm, sự kiện Vũ trụ | Module 2 — Thư viện (Lore DB) |
| Phong cách âm thanh, màu sắc, nhịp | Style Bank |
| Công thức viral phát hiện được | Module 5 — Công nghệ Lõi |

Bot hiển thị bản tóm tắt để Founder xem lại trước khi lưu.

### Pha 3 — Founder Duyệt (Human-in-the-loop Confirmation)
Bot hỏi: *"Lưu cái này không?"*

- ✅ **Confirm** → Write vào DB thật
- ✏️ **Sửa** → Bot tiếp nhận chỉnh sửa, parse lại
- ❌ **Bỏ qua** → Không lưu, không ghi vết

> **Nguyên tắc cốt lõi:** Dữ liệu chỉ được ghi vào hệ thống SAU KHI Founder bấm xác nhận. Đảm bảo không có dữ liệu rác lọt vào DB.

---

## 3. Luồng Kỹ thuật

```
Founder nói chuyện tự do
        ↓
Bot gửi message → LLM (Claude/Gemma local)
        ↓
LLM phân tích ngữ cảnh, đặt câu hỏi khai thác
        ↓
Thu đủ data → LLM parse thành JSON có cấu trúc
        ↓
Hiển thị tóm tắt cho Founder duyệt
        ↓
[Confirm] → Write API → Qdrant / PostgreSQL
```

---

## 4. Lựa chọn Backend

| Option | Ưu điểm | Nhược điểm |
|---|---|---|
| **Gemma local** (trên Workstation 96GB) | Không tốn API cost, data không ra ngoài | Cần setup Ollama, chậm hơn |
| **Claude API** | Nhanh, thông minh hơn | Tốn token cost mỗi lần huấn luyện |
| **Hybrid** (Gemma local cho training, Claude cho generation) | Cân bằng cost và chất lượng | Phức tạp hơn để duy trì |

---

## 5. Liên kết Module

```
Chatbot Huấn luyện
    │
    ├── Ghi vào → Module 1: Quy tắc (System Prompt rules)
    ├── Ghi vào → Module 2: Thư viện (Lore, nhân vật, bí ẩn)
    ├── Ghi vào → Module 5: Công thức Viral (Formula DB)
    └── Ghi vào → Style Bank (phong cách thẩm mỹ)
```
