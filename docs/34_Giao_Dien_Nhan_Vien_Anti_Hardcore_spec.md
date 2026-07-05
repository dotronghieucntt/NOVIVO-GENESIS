# Đặc tả kỹ thuật: Module Giao diện Nhân viên (Anti-Hardcore UI)
> **Nguồn:** 34.txt | **Vị trí:** Nhóm Giao tiếp — Module 24

---

## 1. Triết lý Thiết kế

```
Hệ thống phía sau: Cực kỳ phức tạp (16 module, Claude API, RAG, FFmpeg)
Giao diện phía trước: Cực kỳ đơn giản

Nhân viên không cần biết:
  → 16 module đang chạy
  → Claude API đang xử lý gì
  → RAG đang query cái gì

Nhân viên chỉ thấy:
  → Việc cần làm hôm nay
  → Làm từng bước một
  → Copy paste là xong
```

---

## 2. Ba Nguyên tắc UI/UX Cốt lõi

### Nguyên tắc 1 — MỘT MÀN HÌNH MỘT VIỆC
Không bao giờ hiện 2 việc cùng lúc. Không có menu phức tạp. Không có lựa chọn không cần thiết.

### Nguyên tắc 2 — CHỈ CÓ TIẾN, KHÔNG CÓ LÙI
Giao diện dẫn nhân viên đi theo 1 hướng như đường một chiều. Không cho phép bỏ qua bước, làm sai thứ tự, quay lại sửa những thứ không được phép sửa.

### Nguyên tắc 3 — NGÔN NGỮ CON NGƯỜI
- ❌ Không dùng: Thuật ngữ kỹ thuật, tiếng Anh không cần thiết
- ✅ Chỉ dùng: Câu ngắn, rõ ràng → "Copy cái này" → "Dán vào đây"

---

## 3. Luồng 7 Màn hình Thực tế

### Màn hình 1 — Chào buổi sáng
```
┌─────────────────────────────────┐
│  Chào Hà! Hôm nay mày có       │
│  1 nhiệm vụ cần hoàn thành      │
│                                 │
│  🎬 Video #47 — Universe X      │
│  ⏱ Dự kiến: 45 phút            │
│                                 │
│       [ BẮT ĐẦU THÔI ]         │
└─────────────────────────────────┘
```
*Chỉ có 1 nút. Không có gì khác.*

### Màn hình 2 — Copy/Paste Caption
```
┌─────────────────────────────────┐
│  BƯỚC 1 / 6                     │
│  Copy đoạn caption này          │
│  và dán vào ô mô tả YouTube:   │
│  ┌─────────────────────────┐   │
│  │ [Caption đã được viết   │   │
│  │  sẵn hoàn chỉnh]        │   │
│  │         [COPY]          │   │
│  └─────────────────────────┘   │
│  ✅ Đã copy xong chưa?          │
│  [ CHƯA — copy lại ]           │
│  [ XONG RỒI — bước tiếp ]     │
└─────────────────────────────────┘
```

### Màn hình 3 — Câu hỏi Trắc nghiệm
```
┌─────────────────────────────────┐
│  BƯỚC 3 / 6                     │
│  Mày vừa xem qua video          │
│  Cảm giác đầu tiên của mày là? │
│                                 │
│  😄 Hay — xem cuốn             │
│  😐 Bình thường                │
│  😕 Có gì đó chưa ổn           │
│  (Không có đáp án đúng sai)    │
└─────────────────────────────────┘
```
*Nhân viên chọn → Hệ thống học → Tiếp tục. Đây là thu thập data ngụy trang thành trắc nghiệm.*

### Màn hình 4 — Checklist Tự động
```
┌─────────────────────────────────┐
│  BƯỚC 4 / 6                     │
│  Hệ thống đang kiểm tra tự động│
│                                 │
│  ✅ Độ dài: 58 giây — OK       │
│  ✅ Hook 3 giây: Có âm thanh   │
│  ✅ Không có khung hình tĩnh    │
│  ⚠️  Chính tả: Phát hiện 1 lỗi │
│                                 │
│  [ XEM LỖI VÀ SỬA ]           │
└─────────────────────────────────┘
```
*Nhân viên không tự check — máy check → chỉ sửa chỗ được báo.*

### Màn hình 5 — Hướng dẫn Đăng bài
```
┌─────────────────────────────────┐
│  BƯỚC 5 / 6                     │
│  1. Mở YouTube Studio           │
│     [ Mở ngay ]                │
│  2. Upload: 📁 Video_47_Final.mp4│
│     [ Mở thư mục ]             │
│  3. Chọn: 📸 Thumbnail_B.jpg   │
│     [ Xem thumbnail ]          │
│  4. Đăng lúc: 20:30 tối nay   │
│     [ Đặt lịch ngay ]         │
│  Làm xong hết rồi?             │
│  [ XONG RỒI ]                 │
└─────────────────────────────────┘
```

### Màn hình 6 — Câu hỏi sau đăng (30 phút)
```
┌─────────────────────────────────┐
│  Comment đầu tiên nói gì?      │
│  💬 Tích cực — người ta thích  │
│  😐 Chưa có comment nào        │
│  ❓ Có câu hỏi lạ              │
│  😤 Có comment tiêu cực        │
└─────────────────────────────────┘
```

### Màn hình 7 — Hoàn thành (Gamification)
```
┌─────────────────────────────────┐
│  🎉 Xong rồi Hà!               │
│  ✅ Hoàn thành video #47        │
│  ✅ Đăng đúng giờ              │
│  ✅ Không có lỗi nào lọt qua   │
│  Streak hiện tại: 12 ngày 🔥   │
│  Hẹn gặp ngày mai!             │
└─────────────────────────────────┘
```

---

## 4. Hệ thống Câu hỏi Động (Context-aware)

Câu hỏi thay đổi theo ngữ cảnh — không phải cố định:

```
Nếu video dùng kỹ xảo mới lần đầu → Hỏi về cảm nhận kỹ xảo đó
Nếu Universe đang ở giai đoạn Biến Cố → Hỏi về cảm xúc nhân viên khi xem
Nếu hôm qua có video thấp view → Hỏi so sánh video hôm nay vs hôm qua
Nếu nhân viên mới tuần đầu → Câu hỏi cơ bản hơn / giải thích nhiều hơn
Nếu nhân viên đã làm 3 tháng → Câu hỏi sâu hơn / ít giải thích hơn
```

---

## 5. Hệ thống Học từ Hành vi Nhân viên (Adaptive UI)

```
Hà hay dừng lại ở bước 3
→ Phát hiện: bước 3 khó hiểu
→ Tự động thêm hướng dẫn chi tiết hơn cho Hà

Long hay bấm "copy lại" ở bước 1
→ Phát hiện: Long chưa hiểu cần copy gì
→ Thêm video hướng dẫn 30 giây

Khanh làm xong nhanh hơn mọi người
→ Phát hiện: Khanh sẵn sàng nhiệm vụ phức tạp hơn
→ Tự nâng cấp nhiệm vụ của Khanh
```

---

## 6. Gamification — Nhân viên muốn làm tốt hơn

```
STREAK:
  7 ngày  → Badge "Ổn định"
  30 ngày → Badge "Đáng tin cậy"
  90 ngày → Badge "Trụ cột"

ACCURACY:
  Tỷ lệ không có lỗi lọt qua → hiện công khai trong team

LEVEL UP:
  Đủ điểm → giao nhiệm vụ cao hơn → lương cao hơn
  Hệ thống tự đề xuất dựa trên data — Founder không cần quyết định
```

---

## 7. Phân quyền Hiển thị theo Vai trò

| Vai trò | Quyền xem |
|---|---|
| Nhân viên cấp thấp | Chỉ thấy nhiệm vụ hôm nay + copy/paste |
| Nhân sự chủ chốt | Tiến độ team + alerts + phê duyệt một số quyết định |
| Founder | Dashboard tổng quan toàn hệ thống (Observability) — chỉ nhận alert quan trọng, không cần vào hàng ngày |

---

## 8. Vị trí trong Kiến trúc 24 Module

Module 24 — Giao diện Nhân viên là module cuối cùng, kết nối con người với toàn bộ hệ thống tự động phía sau. Là "lớp cuối" của chuỗi: **AI sinh → FFmpeg dựng → Nhân viên đăng**.
