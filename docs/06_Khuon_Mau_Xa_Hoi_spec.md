# Đặc tả kỹ thuật: Module Khuôn mẫu Xã hội Phổ quát
> **Nguồn:** 6.txt | **Vị trí:** Nhóm Nội dung — Mở rộng Module 4 (Xã hội Vạn vật)

---

## 1. Bản chất: Khuôn mẫu Phổ quát

Module Xã hội Vạn vật (5.txt) định nghĩa chi tiết cho một Vũ trụ cụ thể (Vũ trụ Kiến). Module này định nghĩa **khuôn mẫu tái sử dụng** — áp dụng được cho bất kỳ Vũ trụ nào mày tạo ra, dù là côn trùng, con người, đồ vật, thiên nhiên, hay bất cứ thứ gì.

---

## 2. Khuôn 7 Tầng Phổ quát

Cấu trúc 7 tầng giữ nguyên — **chỉ thay nội dung bên trong** cho từng Vũ trụ:

```
TẦNG 1 — Thượng đế   → Quyền lực tối cao của Vũ trụ đó là gì?
TẦNG 2 — Thiên thần  → Ai thừa hành trực tiếp?
TẦNG 3 — Con người   → Nhân vật chính, có ý chí tự do
TẦNG 4 — Giai cấp    → Phân tầng xã hội — nguồn xung đột
TẦNG 5 — Luật lệ     → Được gì, cấm gì, điều cấm kỵ tối thượng
TẦNG 6 — Kẻ thù      → Ngoài / Trong / Vô hình
TẦNG 7 — Tiên tri    → Kẻ biết trước nhưng không ai tin
```

---

## 3. Ví dụ Áp dụng Đa Vũ trụ

| Tầng | Vũ trụ Kiến | Vũ trụ Đồ Vật Bỏ hoang | Vũ trụ Timelapse Phân hủy |
|---|---|---|---|
| Thượng đế | Nữ hoàng kiến | Thời gian | Entropy (quy luật vũ trụ) |
| Thiên thần | 5 tướng lĩnh | Những đồ vật đầu tiên được để lại | Nấm mốc, vi khuẩn đầu tiên |
| Con người | Kiến thợ | Đồ vật bình thường | Cấu trúc đang phân hủy |
| Giai cấp | NQ → Hội đồng → Tướng → Lính → Thợ | Vật quý → Vật thường → Vật rác | Còn nguyên → Hư hỏng → Phân rã |
| Cấm kỵ | Nhìn thẳng Nữ hoàng | Bị chạm tay lần cuối | Không gì được phép giữ nguyên |
| Kẻ thù | Kiến lửa / Phe phản bội / Bệnh dịch | Chủ nhân cũ / Thời tiết / Lửa | Con người can thiệp |
| Tiên tri | Kiến già dị thường | Chiếc gương cổ vẫn phản chiếu mọi thứ | Hạt giống trong đất |

---

## 4. Schema Template (Áp dụng cho Universe mới)

```json
{
  "universe_id": "U_XXX",
  "ten": "...",
  "xa_hoi": {
    "thuong_de": {
      "la_gi": "...",
      "mo_ta": "...",
      "khong_ai_duoc": "..."
    },
    "thien_than": [
      {"ten": "...", "vai_tro": "...", "tinh_cach": "..."}
    ],
    "giai_cap": ["...", "...", "...", "..."],
    "luat_le": {
      "binh_thuong": ["...", "..."],
      "cam_ky_toi_thuong": "..."
    },
    "ke_thu": {
      "ngoai": "...",
      "trong": "...",
      "vo_hinh": "..."
    },
    "tien_tri": {
      "la_ai": "...",
      "dac_diem": "...",
      "ly_do_khong_ai_tin": "..."
    }
  }
}
```

---

## 5. Quy trình Khai sinh Universe mới

Khi Founder muốn tạo Universe mới, Chatbot Huấn luyện sẽ dẫn dắt điền vào khuôn 7 tầng này câu hỏi một. Sau khi hoàn thành, Knowledge Graph tự động cập nhật rằng Universe mới đã có đủ "Xã hội Vạn vật" → Agent được phép bắt đầu sinh kịch bản.

---

## 6. Liên kết Module

```
Khuôn Mẫu Xã hội (Module 6 — Extension)
  → Được áp dụng cho   mọi Universe mới (Template)
  → Lưu vào            Module 4 (Xã hội Vạn vật DB)
  → Cập nhật           Knowledge Graph (module đã đủ điều kiện)
  → Cung cấp cho       Agent: Ai là ai, luật chơi là gì khi viết kịch bản
```
