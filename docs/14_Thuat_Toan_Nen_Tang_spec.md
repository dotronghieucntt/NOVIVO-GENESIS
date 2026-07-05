# Đặc tả kỹ thuật: Module Thuật toán Nền tảng
> **Nguồn:** 14.txt | **Vị trí:** Nhóm Vận hành — Module 8

---

## 1. Định vị Module

```
Công thức Viral (M5) → "Làm nội dung THẾ NÀO"
Thuật toán Nền tảng  → "Đăng nội dung THẾ NÀO để platform đẩy"
```

Video hay mà đăng sai kỹ thuật thì thuật toán không đẩy. Hai module này **bổ sung cho nhau, không thay thế nhau**.

---

## 2. Cấu trúc Module

### Tầng A — Kiến thức Nền tảng Mặc định (Default Knowledge)

Các quy luật platform đã được nghiên cứu, áp dụng được ngay:

**YouTube Shorts:**
```
→ Upload giờ vàng: 7-9h sáng hoặc 7-10h tối
→ 3 ngày đầu quyết định video sống hay chết
→ Retention 70%+ mới được đẩy mạnh
→ Caption phải có keyword trong 100 ký tự đầu
→ Hashtag tối đa 3-5 cái, không spam
```

**Facebook Reels:**
```
→ Share rate quan trọng hơn view
→ Caption ngắn + câu hỏi cuối để kéo comment
→ Upload native — không repost từ TikTok (watermark bị phạt)
```

**TikTok:**
```
→ Completion rate là chỉ số vua
→ 2 giờ đầu sau đăng quyết định tất cả
→ Sound trending tăng reach tự nhiên đáng kể
```

### Tầng B — Huấn luyện Đặc thù (Custom Knowledge)

Founder tự phát hiện điều hoạt động trên channel của mình:

```
Founder: "Tao thấy đăng thứ 3 và thứ 5 view cao hơn hẳn"

Bot hỏi:
  → Platform nào?
  → Universe nào?
  → Giờ đăng cụ thể?
  → Chênh lệch view bao nhiêu %?

Bot parse → lưu riêng vào DB platform của Founder
```

---

## 3. Đầu ra — Gói Nhiệm vụ Hoàn chỉnh cho Nhân viên

Agent tổng hợp dữ liệu từ 8 Module và xuất ra **1 gói Work Order hoàn chỉnh**. Nhân viên không cần quyết định bất kỳ thứ gì, chỉ thực thi:

```
┌─────────────────────────────────────┐
│         GÓI NHIỆM VỤ #047           │
├─────────────────────────────────────┤
│ PHIM:                               │
│  → File video dựng thô              │
│  → Checklist QC cần làm             │
│  → Thumbnail concept A + B          │
│                                     │
│ ĐĂNG BÀI:                          │
│  → Platform: YouTube Shorts         │
│  → Đăng lúc: Thứ 3, 8h tối        │
│  → Tiêu đề: [3 lựa chọn]          │
│  → Caption: [copy paste nguyên]     │
│  → Hashtag: [copy paste nguyên]     │
│  → Thumbnail: dùng bản A           │
│  → Sau 2h: check retention          │
│    nếu <50% báo lại ngay           │
└─────────────────────────────────────┘
```

---

## 4. Luồng Hoàn chỉnh từ Ý tưởng đến Tay Nhân viên

```
Founder nạp định hướng
        ↓
Agent query 8 module
        ↓
Sinh kịch bản + timeline.json
        ↓
FFmpeg dựng video thô
        ↓
Máy tự kiểm checklist kỹ thuật
        ↓
Agent sinh luôn:
  → Thumbnail concept
  → Tiêu đề + caption + hashtag
  → Lịch đăng tối ưu theo platform
        ↓
Nhân viên nhận GÓI HOÀN CHỈNH
  → Làm phim → đăng đúng hướng dẫn → xong
```

---

## 5. Kiến trúc Toàn hệ thống 8 Module

```
NHÓM NỘI DUNG:
  1. Quy tắc              → Luật sản xuất bất biến
  2. Thư viện             → Ký ức Vũ trụ
  3. Dòng Thời Gian       → Hành trình tiến hóa
  4. Xã hội Vạn vật       → Cấu trúc nhân vật & xã hội
  5. Công nghệ Lõi        → Công thức viral
  6. Kỹ Xảo              → Kể chuyện + hậu kỳ

NHÓM VẬN HÀNH:
  7. Knowledge Graph      → Bản đồ tự phát hiện lỗ hổng
  8. Thuật toán NTảng     → Kỹ thuật đăng bài theo platform

HẠ TẦNG:
  → Claude API            → Não sinh kịch bản
  → RAG + Qdrant          → Truy vấn thông minh
  → Feedback Loop         → Tự tiến hóa
  → Chatbot huấn luyện    → Nạp kiến thức từ Founder
  → Assembly Line         → FFmpeg dựng video
  → Dashboard nhân viên   → Kiểm soát đầu ra + Gói nhiệm vụ
```

---

## 6. Liên kết Module

```
Thuật toán Nền tảng (Module 8)
  ← nhận từ  Feedback Loop (view, retention theo giờ/ngày)
  ← nhận từ  Chatbot (huấn luyện đặc thù của channel)
  → xuất ra  Gói Nhiệm vụ cho Dashboard Nhân viên
```
