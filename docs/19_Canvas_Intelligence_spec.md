# Đặc tả kỹ thuật: Canvas Intelligence (Bức Tranh Tích Lũy)
> **Nguồn:** 19.txt | **Vị trí:** Nhóm Vận hành — Module Học tập Tích lũy

---

## 1. Triết lý Cốt lõi: "Bức Tranh Ghép"

```
Mỗi Vũ trụ = 1 bức tranh chưa hoàn thành
Mỗi ngày   = 1 mảnh ghép được đặt vào
Mỗi video  = 1 nét vẽ tiến gần đến bức tranh hoàn chỉnh

Không có ngày nào là vô nghĩa
Không có video nào là độc lập
Tất cả đều tích lũy về 1 đích
```

---

## 2. Ba Loại Mảnh Ghép (Nguồn Dữ liệu)

### Mảnh 1 — Từ kết quả video
```
Video hôm nay đạt 1.2M view
→ Mảnh ghép màu sáng
→ Hệ thống ghi: "Ngày 47 - Universe X tiến thêm 1 bước"
→ Bức tranh sáng lên 1 phần
```

### Mảnh 2 — Từ xác nhận của nhân viên
Nhân viên cấp thấp tưởng chỉ đang bấm nút — nhưng mỗi lần xác nhận là **1 data point quý giá**:

```
Nhân viên xác nhận "thumbnail A được chọn hơn B"
→ Hệ thống học: "Concept A hiệu quả hơn với Universe này"

Nhân viên báo "comment đang hỏi về nhân vật X"
→ Hệ thống học: "Khán giả muốn thấy thêm nhân vật X"

Nhân viên báo "video đăng trễ 2 tiếng do lỗi"
→ Hệ thống học: "Lần sau buffer thêm thời gian"

Xác nhận → Data point → Hệ thống hiểu thêm về thực tế
```

### Mảnh 3 — Từ thời gian
```
Mỗi ngày trôi qua dù không có gì
→ Hệ thống vẫn ghi nhận
→ "Ngày 3 không có video → Universe này đang chậm"
→ Tự điều chỉnh lịch sản xuất
```

---

## 3. Bức Tranh Tích Lũy — Hình dung theo thời gian

```
UNIVERSE X — NGÀY 1:
  ░░░░░░░░░░░░░░░░░░░░  (trống — bắt đầu xây)

UNIVERSE X — NGÀY 30:
  ████░░░░░░░░░░░░░░░░  (15% hoàn thành)
  Đã có: 30 video, 847K view trung bình
  Đã học: 12 điều nên làm, 5 điều tránh

UNIVERSE X — NGÀY 90:
  ████████████░░░░░░░░  (60% hoàn thành)
  Giai đoạn: Trỗi Dậy → chuẩn bị Cực Thịnh
  Hệ thống đã tự điều chỉnh 34 lần

UNIVERSE X — NGÀY 180:
  ████████████████████  (bức tranh hoàn chỉnh)
  Vũ trụ đạt đỉnh → chuẩn bị nhân bản (Cloning)
```

---

## 4. Cách Agent Dùng Bức Tranh để Ra Quyết định

Mỗi sáng khi sinh kịch bản, Agent nhìn vào bức tranh tích lũy và hỏi:

```
"Hôm nay mảnh ghép còn thiếu là gì?"

Nếu bức tranh đang thiếu mảng cảm xúc buồn
→ Hôm nay sinh kịch bản có chiều sâu cảm xúc

Nếu bức tranh đang thiếu mảng xung đột
→ Hôm nay sinh kịch bản có drama

Nếu bức tranh đang thiếu mảng hài hước
→ Hôm nay thêm yếu tố nhẹ nhàng

→ Không bao giờ random
→ Mỗi ngày lấp đúng chỗ còn thiếu trong bức tranh tổng thể
```

---

## 5. Kết quả Thực tế

```
Nhân viên cấp thấp tưởng chỉ đang đăng video
Nhưng thực ra họ đang:
  → Đóng góp mảnh ghép vào bức tranh
  → Dạy hệ thống hiểu thực tế thị trường
  → Giúp AI ra quyết định tốt hơn ngày hôm sau

Founder tưởng chỉ đang xây channel nội dung
Nhưng thực ra đang:
  → Xây 1 sinh vật học tập (Learning Organism)
  → Hệ thống càng ngày càng hiểu thị trường
  → Và làm việc thay Founder 24/7
```

---

## 6. Schema Lưu trữ

```json
{
  "universe_id": "U_003",
  "canvas": {
    "ngay_hien_tai": 47,
    "phan_tram_hoan_thanh": 23.5,
    "tong_video": 47,
    "view_trung_binh": 980000,
    "bai_hoc_da_hoc": 18,
    "cham_diem_tu_dong": {
      "cam_xuc_buon": 0.3,
      "drama": 0.7,
      "hai_huoc": 0.1,
      "hanh_dong": 0.6
    },
    "missing_element": ["cam_xuc_buon", "hai_huoc"],
    "lan_tu_dieu_chinh": 12
  }
}
```

---

## 7. Liên kết Module

```
Canvas Intelligence
  ← nhận tín hiệu từ   Feedback Loop (view, retention metrics)
  ← nhận tín hiệu từ   Activity Trail (xác nhận của nhân viên)
  ← nhận tín hiệu từ   Temporal signals (thời gian trôi qua)
  → cung cấp cho       Agent (context "bức tranh thiếu gì hôm nay")
  → đẩy vào            Pooling Idea (tín hiệu cần bổ sung element nào)
```
