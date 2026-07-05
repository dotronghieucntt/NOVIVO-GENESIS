# Đặc tả kỹ thuật: Module Công nghệ Lõi (Công thức Viral)
> **Nguồn:** 7.txt | **Vị trí:** Nhóm Nội dung — Module 5

---

## 1. Sự khác biệt với Module Quy tắc

```
Quy tắc (Module 1):  "Hook 3 giây phải có âm thanh giật mình"
                      → Luật vận hành sản xuất — KHÔNG được vi phạm

Công nghệ Lõi (M5):  "Tại sao âm thanh giật mình hiệu quả
                       và khi nào KHÔNG hiệu quả?"
                      → Công thức tâm lý học — cần nghiên cứu,
                        thử nghiệm, cập nhật liên tục
```

---

## 2. Nguồn gốc Công thức Viral (3 Nguồn)

### Nguồn 1 — Tâm lý học Khán giả (Bất biến)

| Công thức | Cơ chế tâm lý | Ví dụ ứng dụng |
|-----------|---------------|----------------|
| Vòng lặp mở | Não người ghét bỏ dở | "Chuyện gì xảy ra tiếp theo..." |
| Tương phản cực đại | Mắt chỉ nhìn sự khác biệt | Bẩn → Sạch, Nghèo → Giàu |
| Tiến trình có thể đo | Dopamine khi thấy tiến độ | Thanh progress, đếm ngược |
| Mối đe dọa + Giải pháp | Bản năng sinh tồn | "Sai lầm này giết chết..." |
| Nhân vật bất công | Phản xạ công bằng nguyên thủy | Kẻ yếu bị bắt nạt |

### Nguồn 2 — Phân tích Đối thủ
Cào video triệu view trong ngách → Reverse engineer → Lưu vào kho có cấu trúc.

### Nguồn 3 — Data từ chính Hệ thống
Feedback loop tự phát hiện công thức mới từ video của mình → Tự nạp vào kho.

---

## 3. Chatbot Nhập liệu Công thức

```
Founder: "Tao vừa xem video 50 triệu view, nó dùng kỹ thuật
          so sánh trước/sau nhưng giấu cái 'sau' đến tận giây 45"

Bot hỏi lại:
  → Ngách nội dung nào?
  → Hook đầu dùng gì?
  → Kỹ thuật giữ chân ở đoạn nào?
  → Cú twist ở giây bao nhiêu?

Bot parse ra JSON → Founder duyệt → Lưu vào kho
```

---

## 4. Schema Lưu trữ Công thức

```json
{
  "formula_id": "F001",
  "ten": "Giau cai ket den phut cuoi",
  "loai": "retention",
  "co_che_tam_ly": "Vong lap mo - nao khong chiu bo do",
  "cau_truc": {
    "hook": "He lo 10% ket qua o giay 1",
    "than": "Day dan tension, goi y but khong lo",
    "dinh_diem": "Lo ket qua o giay 45-50",
    "duoi": "Tease cau hoi moi cho tap sau"
  },
  "hieu_qua_nhat_voi": ["timelapse", "don_dep", "bien_doi"],
  "khong_dung_cho": ["giao_duc_thuan_tuy"],
  "trang_thai": "dang_dung",
  "evidence": {
    "video_tham_khao": "url...",
    "view": 50000000,
    "ty_le_xem_het": "72%"
  },
  "da_dung_tap": ["V02_E05", "V03_E12"],
  "ket_qua_thuc_te": {
    "trung_binh_view": 2300000,
    "ty_le_xem_het": "68%"
  }
}
```

---

## 5. Vòng đời Công thức — Tự phát hiện Bão hòa

```
Công thức F001 dùng nhiều lần:
  Lần 1: 2.3M view
  Lần 2: 1.8M view
  Lần 3: 900K view  ← ngưỡng cảnh báo
  Lần 4: 600K view
  → Hệ thống tự gắn tag: "DA_BAO_HOA"
  → Agent tự tránh, chuyển sang công thức khác
```

---

## 6. Logic Query của Agent

```python
formulas = query(
  loai_noi_dung = "timelapse",
  giai_doan = "tro_day",       # khớp với Dòng Thời Gian hiện tại
  chua_dung_gan_day = True,    # tránh lặp công thức
  trang_thai = "dang_dung",    # loại bỏ công thức bão hòa
  top_k = 2
)
```

---

## 7. Liên kết Module

```
Công nghệ Lõi (Module 5)
  ← nhận filter từ   Module 3: Dòng Thời Gian (giai đoạn nào)
  ← nhận filter từ   Module 4: Xã hội Vạn vật (loại xung đột)
  ← nhận data từ     Feedback Loop (view, retention thực tế)
  → cung cấp cho     Module 6: Kỹ Xảo (chiến lược → kỹ thuật thực thi)
```
