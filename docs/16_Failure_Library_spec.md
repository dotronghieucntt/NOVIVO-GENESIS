# Đặc tả kỹ thuật: Module Failure Library
> **Nguồn:** 16.txt | **Vị trí:** Nhóm Vận hành

---

## 1. Bản chất khác biệt

```
Hầu hết hệ thống AI học từ:
  ✅ Cái gì tốt → làm nhiều hơn

Hệ thống NOVIVO GENESIS học từ CẢ HAI:
  ✅ Cái gì tốt  → làm nhiều hơn
  ❌ Cái gì xấu → ghi nhớ để tránh vĩnh viễn
```

Cái thứ 2 mới là thứ khiến hệ thống **không lặp lại sai lầm** — và đây là thứ hầu hết hệ thống AI không có.

---

## 2. Hai nguồn Feedback Xấu

### Nguồn 1 — Data tự động (Passive)
```
View thấp bất thường    → tự động flag
Retention drop đột ngột → flag + ghi nhận tại giây nào
Comment tiêu cực nhiều  → flag
Dislike rate cao        → flag
```

### Nguồn 2 — Founder chủ động dạy (Active)
```
Founder xem xong nói với Chatbot:
  "Cái này sai vì nó cảm giác rẻ tiền"
  "Cái này nhịp quá chậm dù đúng rule"
  "Cái này hook ổn nhưng giữa bị loãng"

→ Bot hỏi lại: cụ thể ở đâu, tại sao
→ Lưu vào Failure Library với tag rõ ràng
```

---

## 3. Schema Lưu trữ Entry

```json
{
  "failure_id": "FL_042",
  "universe": "U_001",
  "tap_so": 18,
  "loai_loi": "nhip_cham",
  "mo_ta": "Doan giua tap bi loang, khan gia drop o giay 28-35",
  "nguon": "retention_data",
  "chi_tiet": {
    "giai_doan_loi": "than_video",
    "gia_tri_do": "retention_28s = 52%",
    "ket_luan": "Thoai qua dai, khong co visual change"
  },
  "giai_phap_da_thu": "Tang toc thoai 1.15x + them cut canh o giay 30",
  "hieu_qua_giai_phap": "Retention tang 18% o tap tiep theo",
  "tu_khoa_tranh": ["thoai_dai", "khong_co_cut_canh", "doan_giua_static"]
}
```

---

## 4. Luồng Hoạt động khi Agent Sinh Kịch bản

```
Agent chuẩn bị sinh kịch bản
  ↓
Query Failure Library trước
  "Những gì tương tự đã từng thất bại?"
  ↓
Đọc lý do cụ thể + từ khóa cần tránh
  ↓
Tự loại bỏ những pattern đó khỏi draft
  ↓
Mới bắt đầu sinh kịch bản chính thức
```

> **Không phải tránh né chung chung** — Agent biết chính xác **tại sao** cái đó chết và **tránh đúng điểm đó**.

---

## 5. Kết quả Dài hạn

```
Tháng 1:  Failure Library có 10 entries
Tháng 3:  50 entries
Tháng 6:  200 entries

→ Agent càng ngày càng khó tạo ra nội dung tệ
→ Vì nó đã "trải qua" 200 thất bại mà không tốn 1 đồng để học
→ Đây là "trí tuệ tổ chức" được tích lũy tự động
```

---

## 6. Liên kết Module

```
Failure Library
  ← nhận từ   Feedback Loop (view, retention data tự động)
  ← nhận từ   Chatbot (Founder chủ động dạy)
  → cung cấp  Negative constraints cho Agent trước khi sinh
  → cung cấp  Dữ liệu cho Module Khảo sát & Bài học
  → cung cấp  Input cho Người Thầy AI (giao bài tập từ lỗi thực tế)
```
