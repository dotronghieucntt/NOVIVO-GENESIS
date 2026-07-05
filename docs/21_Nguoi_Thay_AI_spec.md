# Đặc tả kỹ thuật: Module Người Thầy AI (Dựa trên 21.txt)

## 1. Triết lý Thiết kế
Hệ thống thay đổi mô hình vận hành từ "Nhân viên nhận việc và làm" sang "Nhân viên làm việc -> AI đánh giá -> AI đào tạo -> Nhân viên tiến bộ -> Hệ thống tốt lên". Con người và AI tiến hóa song song (Co-evolution).

## 2. 3 Vai trò của AI đối với Nhân viên
- **Người giao việc:** Đưa ra SOP (Quy trình chuẩn) cực kỳ chi tiết, kèm tiêu chuẩn đầu ra.
- **Người thầy (Giảng giải):** Phân tích khách quan (không phán xét) tại sao nhân viên làm đúng/sai dựa trên Data.
- **Huấn luyện viên (Giao bài tập):** Thiết kế bài tập ngắn hạn và dài hạn để rèn luyện kỹ năng cụ thể.

## 3. Hệ thống Bài tập 4 Cấp độ
1. **Cấp 1 - Quan sát:** Nhận diện các kỹ thuật (Ví dụ: "Tìm Hook trong 3 video này").
2. **Cấp 2 - Phân tích:** Hiểu nguyên nhân kết quả (Ví dụ: "Vì sao video A thắng video B?").
3. **Cấp 3 - Thực hành:** Áp dụng thực tế có giám sát (Ví dụ: "Lắp kỹ thuật X vào video hôm nay").
4. **Cấp 4 - Sáng tạo:** Đề xuất giải pháp và bảo vệ lập luận.

## 4. Quản trị Hồ sơ Năng lực (Profile Management)
Hệ thống tự động xây dựng và cập nhật "Sơ yếu lý lịch Kỹ năng" cho từng nhân sự:
- **Điểm mạnh:** Tỷ lệ đúng giờ, tỷ lệ chọn chuẩn thumbnail, độ chính xác QC.
- **Điểm yếu:** Các pattern lỗi thường xuyên lặp lại.
- **Tiến trình:** % Hoàn thành bài tập, mức độ cải thiện tốc độ và chất lượng so với tháng trước.

## 5. Logic Giao Bài tập Thông minh
Bài tập không được giao ngẫu nhiên, mà là sự giao thoa của 3 yếu tố:
1. **Điểm yếu cá nhân** (Trám lỗ hổng của nhân sự).
2. **Nhu cầu của Hệ thống** (Chuẩn bị kiến thức cho Universe sắp sản xuất).
3. **Báo động từ Failure Library** (Phòng ngừa các lỗi mang tính hệ thống toàn đội).

Đây là Module 12, giải quyết bài toán nhức nhối nhất của các Studio: Đào tạo và giữ chuẩn chất lượng nhân sự.
