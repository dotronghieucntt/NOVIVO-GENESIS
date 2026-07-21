# Đặc tả kỹ thuật: Học từ Dữ liệu Xấu (Negative Learning)
> **Nguồn:** 17.txt | **Vị trí:** Hạ tầng — Lớp Phản hồi Tiêu cực

---

## 1. Bối cảnh

File này là phần bổ sung và mở rộng cho `16_Failure_Library_spec.md`. Nếu file 16 định nghĩa **cấu trúc** của Failure Library, file này định nghĩa **triết lý** và **cơ chế học** từ dữ liệu xấu — phân biệt rõ với cơ chế học thông thường (Positive reinforcement).

---

## 2. Triết lý Phân biệt

```
Hầu hết hệ thống AI học từ:
  ✅ Cái gì tốt → làm nhiều hơn (Positive reinforcement)

Hệ thống NOVIVO GENESIS học từ CẢ HAI:
  ✅ Cái gì tốt  → làm nhiều hơn
  ❌ Cái gì xấu → ghi nhớ để tránh vĩnh viễn (Negative constraints)
```

Cái thứ 2 mới là thứ khiến hệ thống **không lặp lại sai lầm** — và đây là thứ hầu hết hệ thống AI không có.

---

## 3. Hai Luồng Học từ Dữ liệu Xấu

### Luồng 1 — Passive Learning (Tự động)

```
View thấp bất thường    → hệ thống tự flag
Retention drop đột ngột → flag + ghi nhận tại giây nào
Comment tiêu cực nhiều  → flag + phân loại sentiment
Dislike rate cao        → flag

→ Hệ thống tự phân tích pattern
→ Không cần Founder can thiệp
```

### Luồng 2 — Active Teaching (Founder chủ động dạy)

```
Founder xem xong nói với Chatbot:
  "Cái này sai vì nó cảm giác rẻ tiền"
  "Cái này nhịp quá chậm dù đúng rule"
  "Cái này hook ổn nhưng giữa bị loãng"

Bot hỏi lại:
  → Cụ thể ở đoạn nào?
  → Tại sao cảm thấy rẻ tiền?
  → Bắt đầu từ giây mấy?

→ Lưu vào Failure Library với tag rõ ràng
→ Cả 2 luồng đều kết thúc ở cùng 1 nơi: Failure Library
```

---

## 4. Cơ chế Áp dụng khi Sinh Kịch bản

```
Agent chuẩn bị sinh kịch bản
  ↓
Query Failure Library:
  "Những pattern nào tương tự đã từng thất bại?"
  ↓
Đọc lý do cụ thể + từ khóa cần tránh
  ↓
Tự loại bỏ những pattern đó khỏi draft
  ↓
Mới bắt đầu sinh kịch bản chính thức
```

> **Không phải tránh né chung chung** — Agent biết chính xác **tại sao** cái đó chết và **tránh đúng điểm đó** trong kịch bản mới.

---

## 5. Kết quả Dài hạn (Compound Effect)

```
Tháng 1:  Failure Library có 10 entries
Tháng 3:  50 entries
Tháng 6:  200 entries

→ Agent càng ngày càng khó tạo ra nội dung tệ
→ Vì nó đã "trải qua" 200 thất bại mà không tốn 1 đồng để học
→ Đây là "trí tuệ tổ chức" (Organizational Intelligence) tích lũy tự động
```

Nếu một ngày mày thuê nhân viên mới hay nhân viên cũ nghỉ — hệ thống vẫn **không mất đi bài học** vì tất cả được lưu trong Failure Library, không nằm trong đầu con người.

---

## 6. Phân biệt Failure Library vs Quy tắc

| | Failure Library | Quy tắc (Module 1) |
|---|---|---|
| **Bản chất** | Học từ kinh nghiệm thực tế | Luật được thiết kế từ trước |
| **Cập nhật** | Tự động + Founder dạy | Chỉ Founder mới sửa |
| **Tính linh hoạt** | Cao — phụ thuộc ngữ cảnh | Thấp — áp dụng mọi nơi |
| **Ví dụ** | "Tập 15 voice 1.0x → drop" | "Hook 3 giây phải có âm thanh" |

---

## 7. Liên kết Module

```
Negative Learning (Failure Library — bổ sung)
  ← nhận từ  Feedback Loop (passive signals)
  ← nhận từ  Chatbot (active teaching từ Founder)
  → cung cấp Negative constraints cho Agent
  → báo cáo  Observability Layer (thống kê loại lỗi phổ biến)
  → cung cấp Input cho Người Thầy AI (giao bài tập từ lỗi thực tế)
```
