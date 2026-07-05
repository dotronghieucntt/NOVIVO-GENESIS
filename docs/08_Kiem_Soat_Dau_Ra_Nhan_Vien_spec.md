# Đặc tả kỹ thuật: Kiến trúc Kiểm soát Đầu ra & Dashboard (Dựa trên 8.txt)

## 1. Vấn đề cốt lõi
Nhân viên biên tập gặp 2 vấn đề lớn gây ra lỗi:
- Thiếu định nghĩa rõ ràng về trạng thái "đúng" (Chuẩn mẫu).
- Thiếu công cụ so sánh đối chiếu trực quan.
Triết lý thiết kế: Không dựa vào phán đoán chủ quan của con người, mọi thứ phải dựa vào checklist và so sánh tự động bằng máy.

## 2. Kiến trúc Kiểm soát Đầu ra (3 Lớp)

### 2.1. Lớp 1: Checklist Kỹ thuật Tự động (Pre-check)
Hệ thống máy tính thực hiện kiểm tra tự động trước khi giao việc cho nhân viên:
- Các tiêu chí quét: Âm thanh hook, giới hạn thời gian khung hình tĩnh, dead air, độ dài video, định dạng tên file, độ khớp giữa JSON timeline và video thực tế.
- **Quy tắc:** Bất kỳ lỗi nào xảy ra -> Chặn luồng (Block), trả ngược lại hệ thống sinh kịch bản/Agent. Nhân viên không bao giờ được nhận sản phẩm lỗi kỹ thuật cơ bản.

### 2.2. Lớp 2: Dashboard So sánh Trực quan (Visual Diff)
Giao diện làm việc của nhân viên được thiết kế theo dạng chia đôi màn hình:
- **Trái:** Video mẫu chuẩn mực (Video có hiệu suất tốt nhất).
- **Phải:** Video mới đang biên tập.
- **Tính năng lõi:** Hệ thống tự động highlight (làm nổi bật) các điểm khác biệt về nhịp độ, hiệu ứng, transition. Nhân viên chỉ cần nhìn vào highlight và thực hiện sửa lỗi.

### 2.3. Lớp 3: Phân quyền Cứng (Hard Constraints)
Giới hạn vật lý các thao tác có thể thực hiện trên UI để tránh phá vỡ cấu trúc tổng thể:
- **Được phép:** Thêm transition, sửa text, chỉnh màu, xuất xưởng.
- **Vô hiệu hóa (Không có nút bấm):** Thay đổi thời lượng, xóa cảnh, đổi audio gốc, sửa timeline.

## 3. Hệ thống Tracking & Thưởng/Phạt Tự động (Telemetry Layer)
Hệ thống có cơ chế theo dõi hành vi và hiệu suất sau khi xuất xưởng:
- Ghi nhận liên kết giữa nhân viên xử lý và thành tích video (Views/Retention sau N ngày).
- Tự động nhận diện pattern (hành vi lỗi lặp lại, ví dụ: hay bỏ quên lỗi âm thanh).
- Tự động cảnh báo và báo cáo lên cấp quản lý mà không cần giám sát thủ công.

## 4. Quy trình tổng thể
Máy tự kiểm -> Pass -> Giao diện so sánh Diff -> Nhân viên sửa trong giới hạn quyền -> Xuất xưởng -> Hệ thống theo dõi Metrics -> Cập nhật hồ sơ hiệu suất nhân viên.
