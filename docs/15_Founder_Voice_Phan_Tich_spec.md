# Đặc tả kỹ thuật: Các Component Bảo vệ & Bổ sung (Dựa trên 15.txt)

## 1. Vấn đề Hiện trạng
Hệ thống hiện tại thiếu các cơ chế lưu giữ triết lý cá nhân, học từ thất bại, theo dõi ngoại cảnh và bảo vệ dữ liệu nền tảng.

## 2. Các Component Cần Bổ Sung (Theo Mức độ Ưu tiên)

### 2.1. Mức độ Đỏ (Nghiêm trọng - Cần ngay)
1. **Founder Voice (Bộ nhớ Triết lý sáng lập):**
   - Lưu trữ không chỉ "luật" mà là "lý do" và "gu thẩm mỹ" của Founder.
   - Giải quyết tình trạng Agent sinh kịch bản đúng quy trình nhưng thiếu "hồn" của người sáng tạo gốc.
2. **Failure Library (Thư viện Thất bại):**
   - Thu thập và hệ thống hóa các video/kịch bản thất bại.
   - Ép buộc Agent phải đối chiếu với thư viện này trước khi sinh kịch bản để tránh lặp lại sai lầm.

### 2.2. Mức độ Vàng (Quan trọng - Cần thiết)
3. **Competitor Intelligence (Trinh sát Đối thủ):**
   - Module chuyên trách theo dõi (Crawl/Monitor) thị trường bên ngoài.
   - Phân tích các format viral mới của đối thủ cạnh tranh để cập nhật ngược vào hệ thống.
4. **Universe Lifecycle Management (Quản lý Vòng đời Vũ trụ):**
   - Xác định quy trình "Sinh -> Lớn -> Đỉnh -> Thoái trào -> Chết" cho mọi Vũ trụ.
   - Tự động cảnh báo khai tử Vũ trụ khi ROI giảm sút, tái phân bổ nguồn lực sang ngách khác.

### 2.3. Mức độ Xanh (Dài hạn - Bền vững)
5. **Data Protection Layer (Lớp Bảo vệ Dữ liệu):**
   - Cơ chế bảo mật và sao lưu (Backup) toàn bộ tri thức của hệ thống (Training data, Formula, Script).
   - Ngăn chặn rủi ro nội bộ (nhân viên đánh cắp) hoặc rủi ro hạ tầng (Server down, DB hỏng).
