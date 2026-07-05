# Đặc tả kỹ thuật: Module Lịch Vũ Trụ (Universe Calendar)
> **Nguồn:** 45.txt | **Vị trí:** Nhóm Nội dung — Hệ thống Điều phối Thời gian

---

## 1. Sứ mệnh: Biến sản xuất thành Hành trình

```
Không có Lịch Vũ Trụ:
  Mỗi ngày sản xuất 1 video
  Không biết đang đi về đâu — sản xuất vô định
  Khán giả không có lý do để chờ đợi

Có Lịch Vũ Trụ:
  Mỗi ngày biết chính xác:
  → Hôm nay là ngày thứ mấy của hành trình
  → Còn bao lâu đến sự kiện lớn tiếp theo
  → Đích đến là gì
  → Phải làm gì hôm nay để đến đó đúng kế hoạch
```

---

## 2. Kiến trúc 5 Tầng

### Tầng 1 — KHAI SINH (Điểm bắt đầu)

```json
{
  "universe_id": "U_003",
  "ten": "Vu tru Don nha bien thu hoang",
  "ngay_khai_sinh": "2024-02-01",
  "tap_dau_tien": 1,
  "trang_thai_ban_dau": {
    "the_gioi": "Bien thu bi bo hoang 30 nam",
    "can_bang_quyen_luc": "Khong co ai — chi co su hoang tan",
    "bi_an_chua_giai": "Tai sao chu nha bo di?",
    "cam_xuc_khan_gia_muc_tieu": "to_mo_va_kinh_ngac",
    "chan_ly_mo_dau": "Moi cai chet deu de lai dau vet"
  },
  "ly_do_khai_sinh": "Xu huong urbex dang tang manh,
                       chua co kenh Viet Nam lam tot"
}
```

### Tầng 2 — ĐÍCH ĐẾN (Điểm kết thúc)

```json
{
  "dich_den_id": "DST_003",
  "mo_ta": "Bien thu duoc phuc hoi hoan toan — bi mat 30 nam duoc giai dap",
  "cam_xuc_khan_gia_khi_den": "man_nguyen_va_truyen_cam_hung",
  "chan_ly_cuoi_cung": "Phuc hoi khong phai xoa di qua khu
                         ma la xay dung tuong lai tren nen mong cua qua khu",
  "tap_du_kien_den_dich": 200,
  "dieu_kien_den_dich": [
    "Bi an chu nha duoc giai dap",
    "Bien thu duoc phuc hoi hoan toan",
    "Nhan vat chinh hoan thanh hanh trinh",
    "Khan gia hieu duoc chan ly xuyen suot"
  ]
}
```

### Tầng 3 — CÁC MỐC QUAN TRỌNG (Milestones)

```
KHAI SINH ────────────────────────── ĐÍCH ĐẾN
Tập 1                                 Tập 200
  │
  ├── MỐC 1 (Tập 20): Bí mật đầu tiên ló dạng
  ├── MỐC 2 (Tập 45): Nhân vật chính xuất hiện
  ├── MỐC 3 (Tập 70): Biến cố lớn đầu tiên
  │   [Tất cả tưởng đã biết — nhưng sai hoàn toàn]
  ├── MỐC 4 (Tập 100): Giữa hành trình
  │   [Đỉnh cao và vực thẳm xuất hiện cùng lúc]
  ├── MỐC 5 (Tập 130): Bí mật lớn nhất bị phơi bày
  │   [Không ai nghĩ tới điều này]
  ├── MỐC 6 (Tập 160): Cuộc khủng hoảng cuối cùng
  │   [Tưởng rằng tất cả sẽ sụp đổ]
  └── MỐC 7 (Tập 185): Bắt đầu phục hồi [Hành trình đến đích]
```

### Tầng 4 — LỊCH CHI TIẾT (Weekly)

```json
{
  "thang": "02/2024",
  "tuan_1": {
    "chu_de": "Gioi thieu the gioi",
    "tap": [1, 2, 3],
    "muc_tieu_cam_xuc": "to_mo",
    "su_kien_chinh": "Lan dau tien kham pha bien thu",
    "hat_gieo": "Chi tiet nho o tap 2 se quan trong o tap 45",
    "chan_ly_tuan": "Moi noi bi bo roi deu co cau chuyen"
  },
  "tuan_2": {
    "chu_de": "Dau hieu dau tien",
    "tap": [4, 5, 6],
    "muc_tieu_cam_xuc": "hoi_hop",
    "su_kien_chinh": "Phat hien can phong bi khoa",
    "hat_gieo": "Ai khoa can phong nay va tai sao?",
    "chan_ly_tuan": "Bi mat khong bien mat — chi an nau"
  }
}
```

### Tầng 5 — SỰ KIỆN ĐẶC BIỆT (Spike Events)

```json
{
  "su_kien": [
    {
      "ten": "Tập 1 — Ngày Khai Sinh",
      "tap": 1,
      "loai": "le_khai_mac",
      "mo_ta": "Ra mat Vu tru — tao an tuong dau tien manh nhat",
      "muc_tieu": "1M view trong 48h dau"
    },
    {
      "ten": "Tập 50 — Đầu Mốc Vàng",
      "tap": 50,
      "loai": "ky_niem",
      "mo_ta": "Tiet lo bi mat lon dau tien — phan thuong cho khan gia trung thanh",
      "muc_tieu": "Spike view + bao bung comment"
    },
    {
      "ten": "Tập 100 — Giữa Hành Trình",
      "tap": 100,
      "loai": "bien_co_lon",
      "mo_ta": "Tat ca nhung gi khan gia nghi ho biet deu sai — reset toan bo nhan thuc",
      "muc_tieu": "Video viral nhat trong toan bo Universe"
    },
    {
      "ten": "Tập 200 — Đến Đích",
      "tap": 200,
      "loai": "ket_thuc_va_tai_sinh",
      "mo_ta": "Giai dap moi bi an — trao chan ly cuoi cung — gieo hat cho Universe the he moi",
      "muc_tieu": "Man nguyen hoan toan + khat khao Universe moi"
    }
  ]
}
```

---

## 3. Tích hợp với Agent

Mỗi sáng Agent bắt buộc gọi hàm `doc_lich_vu_tru()` trước khi sinh kịch bản:

```python
def doc_lich_vu_tru(universe_id):
    lich = query_calendar(universe_id)
    return {
        "hom_nay_la_ngay": lich.ngay_hien_tai,
        "tap_hien_tai": lich.tap_hien_tai,
        "phan_tram_hanh_trinh": f"{lich.tap_hien_tai / lich.tap_den_dich * 100:.1f}%",
        "moc_tiep_theo": lich.moc_tiep_theo,
        "con_bao_nhieu_tap": lich.moc_tiep_theo.tap - lich.tap_hien_tai,
        "su_kien_dac_biet_sap_den": lich.check_special_events(trong_vong=10),
        "chu_de_tuan_nay": lich.tuan_hien_tai.chu_de,
        "hat_gieo_can_trong_tap_nay": lich.tuan_hien_tai.hat_gieo,
        "chan_ly_tuan_nay": lich.tuan_hien_tai.chan_ly
    }

# Output mẫu:
# {
#   "tap_hien_tai": 47,
#   "phan_tram_hanh_trinh": "23.5%",
#   "moc_tiep_theo": "Moc 2 - Tap 50 - Tiet lo bi mat lon",
#   "con_bao_nhieu_tap": 3,
#   "su_kien_dac_biet_sap_den": "Tap 50 - Dau Moc Vang - 3 tap nua",
#   "hat_gieo_can_trong_tap_nay": "Goi y nhe ve can phong bi khoa",
#   "chan_ly_tuan_nay": "Bi mat khong bien mat — chi an nau"
# }
```

---

## 4. Dashboard Lịch Vũ Trụ

```
┌─────────────────────────────────────────────┐
│  LỊCH VŨ TRỤ — UNIVERSE X                  │
├─────────────────────────────────────────────┤
│  📅 Ngày khai sinh: 01/02/2024             │
│  🎯 Đích đến: Tập 200 — 31/12/2024         │
│                                             │
│  HÀNH TRÌNH:                               │
│  ████████████░░░░░░░░░░░░░░  Tập 47/200    │
│  23.5% hoàn thành                          │
│                                             │
│  MỐC TIẾP THEO:                            │
│  ⭐ Tập 50 — Đầu Mốc Vàng — Còn 3 tập    │
│  "Tiết lộ bí mật lớn đầu tiên"            │
│                                             │
│  TUẦN NÀY:                                 │
│  Chủ đề: "Dấu hiệu thứ hai"              │
│  Hạt gieo: Gợi ý về căn phòng bị khóa   │
│  Chân lý: Bí mật không biến mất          │
│                                             │
│  SỰ KIỆN ĐẶC BIỆT SẮP TỚI:             │
│  🔴 Tập 50: Spike view dự kiến            │
│  🟡 Tập 70: Biến cố lớn — chuẩn bị trước │
│  🟢 Tập 100: Giữa hành trình             │
│                                             │
│  [ XEM LỊCH ĐẦY ĐỦ ] [ CHỈNH SỬA MỐC ] │
└─────────────────────────────────────────────┘
```

---

## 5. Bốn Quy tắc Vàng

1. **Đích đến xứng đáng:** Khán giả đi cùng 200 tập — cái kết phải khiến họ nói *"Tao biết sẽ thế này từ lâu"* dù trước đó không ai biết.
2. **Mốc phải có sự kiện:** Không mốc nào được chỉ là "tập bình thường" — mỗi mốc phải có điều gì đó thay đổi không thể đảo ngược.
3. **Hạt gieo phải được thu hoạch:** Mọi foreshadowing đều có ngày thu hoạch được lưu trong lịch — nếu quá hạn, hệ thống tự cảnh báo.
4. **Linh hoạt cục bộ, kiên định toàn cục:** Có thể xê dịch mốc ±10 tập tuỳ phản ứng khán giả — nhưng đích đến cuối cùng không thay đổi, chỉ thay đổi đường đi.

---

## 6. Liên kết Module

```
Lịch Vũ Trụ
  ← Founder thiết lập   khi tạo Universe mới
  → Agent query mỗi sáng trước khi sinh kịch bản
  → Pooling Idea         đẩy tín hiệu "Con 3 tap den moc vang"
  → Hệ thống Cảm xúc    biết cảm xúc nào phù hợp vị trí hiện tại
  → Sự kiện Thực tế      check sự kiện ngoài đời trùng milestone
```
