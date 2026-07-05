# Đặc tả kỹ thuật: Lộ trình Triển khai (Deployment Roadmap) (Dựa trên 37.txt)

## 1. Đánh giá Tổng thể Kiến trúc
Dự án mang tầm vóc của một hệ thống doanh nghiệp (Enterprise scale) với 24 module, yêu cầu 4 tầng kiến trúc:
- Tầng Hạ tầng (Vector DB, LLM API, Video Automation).
- Tầng Nội dung (16+ Modules, RAG, Hệ tư tưởng).
- Tầng Vận hành (Tracking, Self-correction).
- Tầng Giao diện (Anti-hardcore UI, Gamification).

## 2. Sai lầm Cần tránh
Cố gắng code và thiết lập TẤT CẢ 24 module cùng một lúc sẽ dẫn đến kiệt sức, hết vốn và dự án chết yểu trước khi ra mắt. Phải chia nhỏ thành các chặng mang tính sống còn (MVP).

## 3. Lộ trình Triển khai 3 Giai đoạn

### Giai đoạn 1: Đủ để chạy (MVP - 4 đến 6 tuần)
*Mục tiêu: Ra được video tự động và có data test.*
- **Chỉ làm:** 
  - Tích hợp Claude API sinh kịch bản.
  - Setup Qdrant DB. Nạp 3 module cốt lõi (Quy tắc, Lore Universe 1, Công thức Viral nền tảng).
  - Tích hợp FFmpeg render video thô.
  - Vận hành: Founder hoặc 1 nhân viên chạy script thủ công.
- **Bỏ qua:** UI Dashboard, Gamification, 13 module còn lại, tracking phức tạp.

### Giai đoạn 2: Đủ để nhân bản (2 đến 3 tháng)
*Mục tiêu: Tự động hóa con người, ổn định nguồn thu.*
- **Nâng cấp:**
  - Triển khai Feedback Loop và Failure Library (bắt đầu học từ lỗi).
  - Build UI Web/App đơn giản cho nhân viên (Copy/paste workflow).
  - Khởi chạy 2-3 Universe song song.

### Giai đoạn 3: Đủ để thống trị (6 đến 12 tháng)
*Mục tiêu: Hoàn thiện 24 Module, Hệ thống tự vận hành 95%.*
- **Hoàn thiện:**
  - Tích hợp toàn bộ module Xã hội học, Hệ tư tưởng, Sự kiện thực tế.
  - Hoàn thiện Anti-hardcore UI cho Founder.
  - Kích hoạt cơ chế Self-optimization (Hệ thống tự nén prompt, tự học nâng cao).

## 4. Quản trị Nguồn lực
Yêu cầu bắt buộc:
- Kỷ luật thực thi khắt khe: Không thêm Feature mới khi MVP chưa ra mắt.
- Cần tối thiểu 1 Senior Backend/AI Developer để ráp nối Pipeline trong Giai đoạn 1. 
- Founder tập trung vào xây dựng Data (Luật, Lore) thay vì sa đà vào viết code.
