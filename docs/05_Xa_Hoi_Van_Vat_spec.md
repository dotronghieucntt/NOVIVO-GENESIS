# Đặc tả kỹ thuật: Module Xã hội Vạn vật
> **Nguồn:** 5.txt | **Vị trí:** Nhóm Nội dung — Module 4

---

## 1. Triết lý: Kinh Thánh là bản thiết kế xã hội

Kinh Thánh không phải sách đạo đức — đó là **bản thiết kế vận hành một xã hội** hoàn chỉnh gồm 7 tầng. Các studio lớn như Disney, Marvel đều áp dụng cấu trúc này để tạo ra các vũ trụ nội dung tồn tại hàng thập kỷ.

---

## 2. Kiến trúc 7 Tầng Xã hội Vũ trụ

### Tầng 1 — THƯỢNG ĐẾ: Nguồn gốc quyền lực tối cao
Mọi xã hội cần **1 thứ cao hơn tất cả** — không ai được chạm tới, chỉ được thờ hoặc sợ.

| Tham chiếu | Ví dụ |
|---|---|
| Kinh Thánh | Chúa Trời |
| Game of Thrones | Ngai Sắt |
| Vũ trụ Kiến | Nữ hoàng — không ai thấy mặt, chỉ nghe lệnh |

### Tầng 2 — THIÊN THẦN: Tầng thừa hành trung thành
Không đặt câu hỏi. Chỉ thực thi. **Nhưng có cá tính riêng** — đây là nơi drama phát sinh.

| Kinh Thánh | Vũ trụ Kiến |
|---|---|
| Gabriel, Michael, Lucifer | Đội cận vệ Nữ hoàng, 5 vị Tướng lĩnh |

### Tầng 3 — CON NGƯỜI: Đại chúng có ý chí tự do
Đây là nhân vật chính của mọi câu chuyện. Họ có thể **lựa chọn** — và sự lựa chọn đó tạo ra xung đột.

| Kinh Thánh | Vũ trụ Kiến |
|---|---|
| Adam, Eve, Cain, Abel | Kiến thợ, kiến lính bình thường |

### Tầng 4 — GIAI CẤP: Phân tầng xã hội (nguồn xung đột vô tận)

```
Kinh Thánh:   Vua → Thầy tế lễ → Chiến binh → Dân thường → Nô lệ
Vũ trụ Kiến:  Nữ hoàng → Hội đồng già → Tướng lĩnh → Lính → Thợ → Mới nở
```

Ai muốn lên, ai sợ xuống, ai bị kẹt giữa — đây là **nhiên liệu drama không bao giờ cạn**.

### Tầng 5 — LUẬT LỆ: Điều được phép và Điều cấm kỵ

Quan trọng nhất: phải có **điều cấm kỵ tối thượng** — nếu ai vi phạm sẽ kéo theo drama cực lớn.

*Ví dụ Vũ trụ Kiến:*
- Cấm đào hầm sang lãnh thổ tộc khác
- Cấm tiếp xúc với Con Người
- **Điều cấm kỵ tối thượng:** Không được nhìn thẳng vào Nữ hoàng

### Tầng 6 — KẺ THÙ: Thế lực đối lập (bắt buộc có đủ 3 loại)

| Loại | Kinh Thánh | Vũ trụ Kiến |
|------|-----------|-------------|
| Kẻ thù ngoài | Philistines | Đàn kiến lửa láng giềng |
| Kẻ thù trong | Judas | Phe kiến muốn liên minh với Con Người |
| Kẻ thù vô hình | Satan | Mùa đông, mầm bệnh, Con Người |

### Tầng 7 — TIÊN TRI: Kẻ nhìn thấy tương lai
**Nhân vật giữ tension dài hạn** — họ biết điều sắp xảy ra nhưng không ai tin.

| Kinh Thánh | Vũ trụ Kiến |
|---|---|
| Isaiah, Moses | 1 con kiến già dị thường, hành động lạ, luôn đúng nhưng không ai nghe |

---

## 3. Schema JSON Lưu trữ

```json
{
  "universe": "kien",
  "xa_hoi": {
    "thuong_de": "Nu hoang - an minh, chi xuat lenh",
    "thien_than": ["Doi can ve", "5 vi tuong linh"],
    "giai_cap": ["Nu hoang", "Hoi dong", "Tuong", "Linh", "Tho", "Moi no"],
    "luat_le": {
      "binh_thuong": ["Cam dao sang lanh tho", "Cam tiep xuc Con Nguoi"],
      "cam_ky_toi_thuong": "Khong nhin thang Nu hoang"
    },
    "ke_thu": {
      "ngoai": "Dan kien lua",
      "trong": "Phe muon lien minh voi Con Nguoi",
      "vo_hinh": "Mua dong va mam benh"
    },
    "tien_tri": "Kien gia mu - da song 3 the he, hay noi nhung dieu kho hieu"
  }
}
```

---

## 4. Kết luận — Vị trí Module 4

```
Module 1 — QUY TẮC        → Luật sinh nội dung (bất biến)
Module 2 — THƯ VIỆN       → Lịch sử đã xảy ra (RAG)
Module 3 — DÒNG THỜI GIAN → Mày đang ở đâu trong hành trình
Module 4 — XÃ HỘI VẠN VẬT → Ai là ai, luật chơi là gì, kẻ thù là gì
```

4 module này cộng lại → Agent sinh kịch bản **không bao giờ mâu thuẫn nhau, không bao giờ nhàm, không bao giờ random.**

---

## 5. Liên kết Module

```
Xã hội Vạn vật (Module 4)
  ← Founder nạp qua    Chatbot Huấn luyện
  → Agent query khi    sinh xung đột nhân vật
  → Knowledge Graph    lưu quan hệ giữa các nhân vật
  → Module 5           lọc công thức viral phù hợp loại xung đột
```
