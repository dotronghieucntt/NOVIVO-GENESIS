# Đặc tả kỹ thuật: Phòng Sáng Tạo Ảo (Multi-Agent System)
> **Nguồn:** 41.txt | **Vị trí:** Hạ tầng — Tầng LLM Orchestration

---

## 1. Triết lý Thiết kế

```
KHÔNG: Gọi 1 AI làm tất cả
  → Bottleneck
  → Single point of failure
  → Không khai thác điểm mạnh riêng của từng model

CÓ: Xây cả phòng ban thật sự
  → Song song hóa — nhiều việc cùng lúc
  → Chuyên môn hóa — đúng việc đúng người
  → Kiểm tra chéo — không ai tự review mình
  → Escalation rõ ràng — biết khi nào cần ai
```

---

## 2. Sơ đồ Tổ chức

```
Founder (Mày)
    ↓
CLAUDE OPUS — Giám đốc Sáng tạo
    ↓
CLAUDE SONNET — Trưởng phòng Nội dung
    ↓
┌──────────┬──────────┬──────────┬──────────┐
│          │          │          │          │
Gemini     Gemini     Gemini     Claude
Pro        Flash      Flash      Haiku
Biên kịch  Nghiên     Xu hướng   QC
cao cấp    cứu        & Trend    & Checklist
```

---

## 3. Chi tiết Từng Vai trò

### 🔵 CLAUDE OPUS — Giám đốc Sáng tạo
**Tính cách được thiết kế:**
```
"Tao không chấp nhận kịch bản chỉ đúng về mặt kỹ thuật
 mà thiếu linh hồn. Nếu mày không thể giải thích
 tại sao khán giả phải cảm thấy X ở giây thứ 15 — làm lại."
```
- **Khi nào dùng:** Tập đặc biệt, giai đoạn mới, quyết định khai tử/hồi sinh Universe, review hàng tuần
- **Chi phí:** ~$0.50/ngày — dùng ít, đúng chỗ

### 🟦 CLAUDE SONNET — Trưởng phòng Nội dung
**Tính cách được thiết kế:**
```
"Tao cần kết quả đúng deadline. Sáng tạo tốt nhưng phải chạy được.
 Nếu Gemini Pro đang stuck, tao sẽ tự viết luôn."
```
- **Nhiệm vụ:** Nhận brief mỗi sáng, phân công team, tổng hợp output, sinh kịch bản chính thức, compile `timeline.json`
- **Chi phí:** ~$0.30/ngày — chạy cả ngày

### 🟢 GEMINI PRO — Biên kịch Cao cấp
**Tính cách được thiết kế:**
```
"Cho tao thêm context về tập trước. Tao muốn đảm bảo
 callback này có ý nghĩa thật sự chứ không phải để đó cho có."
```
- **Sức mạnh:** Context window cực lớn, giỏi phân tích dài, nhúng callback hiệu quả
- **Nhiệm vụ:** Viết draft kịch bản, phát triển lore nhân vật, so sánh nhiều hướng
- **Chi phí:** ~$0.15/ngày

### ⚡ GEMINI FLASH — Nhân viên Nghiên cứu (Instance 1)
**Tính cách được thiết kế:**
```
"Xong rồi. Tao tìm được 5 video triệu view dùng format tương tự.
 Cần phân tích sâu hơn không?"
```
- **Nhiệm vụ:** Tìm kiếm video đối thủ, phân tích comment, tổng hợp dữ liệu nhanh
- **Chi phí:** Cực rẻ, dùng thoải mái

### ⚡ GEMINI FLASH — Trend Spotter (Instance 2)
- **Nhiệm vụ:** Chạy ngầm 24/7, phát hiện trend, match với Universe phù hợp, gửi alert

### 🔷 CLAUDE HAIKU — QC & Checklist
**Tính cách được thiết kế:**
```
"Fail ở điểm 3: Hook giây đầu không có yếu tố âm thanh đột ngột.
 Fail ở điểm 7: Dead air 0.3 giây ở cảnh chuyển thứ 4."
```
- **Không được phép:** Sửa nội dung sáng tạo
- **Chỉ được phép:** Pass / Fail / Báo lỗi cụ thể
- **Chi phí:** ~$0.05/ngày

---

## 4. Quy trình Vận hành Hàng ngày (SOP)

```
06:00 — GEMINI FLASH (Trend) quét thị trường
  → Gửi báo cáo sáng cho Sonnet

07:00 — CLAUDE SONNET khởi động phiên
  → Đọc báo cáo Flash + truy vấn 16 module (RAG)
  → Xác định hôm nay làm Universe nào / tập bao nhiêu

08:00 — PHÂN CÔNG SONG SONG
  → Sonnet → Gemini Pro: "Viết draft kịch bản tập 47"
  → Sonnet → Flash Research: "Tìm 3 video tương tự đang viral"
  → Sonnet → Flash Trend: "Universe này có thể lồng trend X không?"

09:00-10:00 — TEAM LÀM VIỆC SONG SONG
  → Gemini Pro: Draft kịch bản
  → Flash Research: Báo cáo video đối thủ
  → Flash Trend: Phân tích cơ hội trend

10:00 — SONNET TỔNG HỢP
  → Nhận output từ cả team
  → Tạo kịch bản hoàn chỉnh
  → Gửi Haiku QC

10:30 — HAIKU KIỂM TRA
  → Chạy checklist đầy đủ
  → Pass → Gửi lại Sonnet
  → Fail → Báo lỗi cụ thể → Sonnet sửa

11:00 — SONNET QUYẾT ĐỊNH
  → Kịch bản thường → Compile timeline.json → Xong
  → Kịch bản quan trọng → Escalate lên Opus

11:30 — OPUS (nếu cần)
  → Review chiến lược, phê duyệt hoặc yêu cầu chỉnh sửa

Chiều — ASSEMBLY LINE chạy
  → FFmpeg dựng video
  → Nhân viên thật nhận Gói nhiệm vụ → Upload
```

---

## 5. Chi phí Vận hành Ước tính

| Nhân sự ảo | Model | Chi phí/ngày |
|---|---|---|
| Giám đốc (Opus) | Claude Opus | ~$0.50 |
| Trưởng phòng (Sonnet) | Claude Sonnet | ~$0.30 |
| Biên kịch (Gemini Pro) | Gemini Pro | ~$0.15 |
| Research + Trend (Flash x2) | Gemini Flash | ~$0.10 |
| QC (Haiku) | Claude Haiku | ~$0.05 |
| **Tổng** | | **~$1.10/ngày** |

> Tương đương ~$33/tháng cho cả phòng sáng tạo ảo vận hành 10 videos/ngày.
