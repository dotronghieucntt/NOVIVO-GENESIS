# Đặc tả kỹ thuật: Cơ chế Tuỳ chỉnh Founder (Anti-Hardcore Control)
> **Nguồn:** 36.txt | **Vị trí:** Hạ tầng — Lớp Quản trị Founder

---

## 1. Vấn đề Cốt lõi

```
Hệ thống hiện tại (KHÔNG có module này):
  Muốn thay đổi bất cứ thứ gì
  → Phải vào code
  → Phải hiểu kỹ thuật
  → Phải nhờ developer

Hậu quả thực tế:
  Founder có ý tưởng lúc 11 giờ đêm
  → Không thể thay đổi ngay
  → Sáng hôm sau quên mất
  → Hệ thống không bao giờ được cập nhật
  → Dần dần lỗi thời → Chết
```

---

## 2. Nguyên tắc Anti-Hardcore

```
MỌI THỨ trong hệ thống
đều phải chỉnh được
bằng tay
không cần code
không cần developer
không cần giải thích kỹ thuật
```

---

## 3. Ba Cấp độ Tuỳ chỉnh

### Cấp 1 — FOUNDER (Toàn quyền)

```
┌─────────────────────────────────────┐
│  NOVIVO GENESIS CONTROL CENTER              │
├─────────────────────────────────────┤
│                                     │
│  📚 Nội dung          ⚙️ Vận hành  │
│  🎭 Vũ trụ            👥 Nhân viên  │
│  📊 Analytics         🔧 Hệ thống   │
│                                     │
└─────────────────────────────────────┘
```

### Cấp 2 — Nhân sự Chủ chốt

```
Chỉnh được:              Không chỉnh được:
→ Lịch đăng bài          → Quy tắc hệ thống
→ Caption / Hashtag       → Cấu trúc Universe
→ Phân công nhân viên     → Thuật toán nền tảng
```

### Cấp 3 — Nhân viên cấp thấp

```
Chỉ được: Báo lỗi, Trả lời câu hỏi, Xác nhận hoàn thành
```

---

## 4. Giao diện Tuỳ chỉnh Từng Module

### Module Quy tắc — Toggle + Slider

```
┌─────────────────────────────────────┐
│  QUY TẮC HỆ THỐNG                  │
├─────────────────────────────────────┤
│  Hook 3 giây đầu:                  │
│  [Bắt buộc có âm thanh giật mình] │
│  [ BẬT ✅ ]  [ Tắt ]               │
│                                     │
│  Dead air tối đa:                  │
│  [ 0 ] milliseconds                │
│  ←————●——————→                     │
│                                     │
│  Tốc độ giọng đọc:                │
│  [ 1.15x ]                         │
│  ←——————●————→                     │
│                                     │
│  [ LƯU THAY ĐỔI ]                 │
└─────────────────────────────────────┘
```

### Module Công thức Viral — Quản lý danh sách

```
┌─────────────────────────────────────┐
│  QUẢN LÝ CÔNG THỨC                 │
├──────────────┬──────────────────────┤
│ F001         │ Giấu kết đến phút cuối│
│ Trạng thái   │ ✅ Đang dùng         │
│ Hiệu quả     │ ████████░ 78%       │
│              │ [ Pause ] [ Delete ]  │
├──────────────┼──────────────────────┤
│ F002         │ Tương phản cực đại   │
│ Trạng thái   │ ⚠️ Bão hòa           │
│              │ [ Nghỉ 2 tuần ]      │
└──────────────┴──────────────────────┘
```

### Module Universe — Chỉnh lịch trình

```
┌─────────────────────────────────────┐
│  UNIVERSE X — CÀI ĐẶT              │
├─────────────────────────────────────┤
│  Tốc độ sản xuất:                  │
│  [ 1 video/ngày  ▼ ]               │
│                                     │
│  Tạm dừng sản xuất:               │
│  [ TỪ ] ──── [ ĐẾN ] [ Áp dụng ] │
│                                     │
│  Thông báo khi:                    │
│  ☑️ View tụt 30%                   │
│  ☑️ Đến mốc quan trọng             │
│  ☐ Mỗi video mới                  │
└─────────────────────────────────────┘
```

---

## 5. Cơ chế Hoàn tác (Undo/Rollback)

```
Mỗi thay đổi đều được lưu lịch sử:

Ngày 15/01: Founder tắt quy tắc Hook 3s
  → Hệ thống ghi log + snapshot
  → 3 ngày sau view tụt 40%
  → Founder nhấn [Hoàn tác về 14/01]
  → Hệ thống restore nguyên xi
```

---

## 6. Lịch sử Thay đổi & Kiểm toán

```
┌─────────────────────────────────────┐
│  LỊCH SỬ THAY ĐỔI                  │
├─────────────────────────────────────┤
│  15/01 23:47 — Founder             │
│  Tắt "Hook 3s bắt buộc"            │
│  → View -40% trong 3 ngày          │
│  → Đã hoàn tác 18/01              │
│  [ BÀI HỌC: Không tắt rule Hook ] │
├─────────────────────────────────────┤
│  12/01 08:30 — Hệ thống tự động   │
│  Pause F003 (bão hòa)              │
│  → Đang chờ 2 tuần                 │
└─────────────────────────────────────┘
```

---

## 7. Liên kết Module

```
Cơ chế Tuỳ chỉnh Founder
  ← lắng nghe  Mọi thay đổi từ Founder (real-time)
  → cập nhật   Tất cả module liên quan ngay lập tức
  → ghi vào    Lịch sử kiểm toán (Activity Trail)
  → thông báo  Observability Layer khi có thay đổi quan trọng
  → đo lường   Hiệu quả trước/sau thay đổi (KPI tracking)
```
