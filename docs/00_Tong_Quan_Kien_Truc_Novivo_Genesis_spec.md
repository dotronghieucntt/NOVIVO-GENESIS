# Đặc tả kỹ thuật: Tổng quan Kiến trúc Cỗ Máy NOVIVO GENESIS (Dựa trên KIÊN TRÚC .txt)

## 1. Triết lý Thiết kế Tối cao
Mô hình "Nhà máy AI tự vận hành" xóa bỏ hoàn toàn phụ thuộc vào tư duy con người ở khâu thực thi. 
- **Founder (Chúa trời):** Cấp vốn, định hướng tầm nhìn, viết luật lệ. Không nhúng tay vào việc vặt.
- **Hệ thống AI (Đạo diễn/Master Agent):** Lập kế hoạch, đẻ kịch bản, ra lệnh.
- **Nhân sự con người (Băng chuyền vô tri):** Thao tác chân tay cơ bản, bấm nút, kiểm tra lỗi trên UI anti-hardcore. Không cần sáng tạo.

## 2. Bản đồ Kiến trúc 4 Tầng

### TẦNG 1: TÀNG KINH CÁC (Brain Storage / Data & Rules)
Lưu trữ toàn bộ kiến thức dưới dạng dữ liệu có cấu trúc (Database/JSON).
- **Bộ Luật Máu:** Chứa các System Rules định hình viral (Hook 3s, Retention, Dead air = 0).
- **Sổ Sinh Tử Vũ Trụ (Lore/State Machine):** Lưu vết toàn bộ cốt truyện, nhân vật, biến cố của từng ngách nội dung. Đảm bảo tính liên tục của thời gian.

### TẦNG 2: BỘ NÃO ĐIỀU PHỐI (The Orchestrator Agent)
Nhân sự điều hành (VD: Claude Sonnet/Opus).
- Đọc Luật và Sổ Sinh Tử mỗi sáng.
- **Sinh kịch bản:** Lồng ghép cảm xúc, drama, chân lý.
- **JSON Compiler:** Dịch kịch bản văn xuôi thành File JSON mang tính mệnh lệnh kỹ thuật (Voice AI gì, Prompt hình ảnh sao, Timecode nhạc thế nào).

### TẦNG 3: NHÀ MÁY LẮP RÁP TỰ ĐỘNG (The Assembly Line)
Hạ tầng mã nguồn (Python, Node.js, FFmpeg, MJ/SD, API giọng nói).
- Đọc File JSON của Tầng 2 để generate ảnh, voice, nhạc theo quy chuẩn Naming Convention khắt khe.
- **FFmpeg Sequence:** Lắp ráp nháp rough-cut với độ chính xác mili-giây.
- **Giao diện Con người:** Nhân viên kiểm tra rough-cut, tinh chỉnh nhẹ, thêm text/transition và bấm "Xuất xưởng".

### TẦNG 4: VÒNG LẶP TIẾN HÓA (Data Feedback Loop)
- Data Scraper quét YouTube/TikTok/Facebook lấy metrics (View, Retention, Drop rate).
- Đưa về cho Hệ thống Tự Đánh Giá (Self-Correction).
- AI tự phân tích lý do thất bại -> Cập nhật ngược lại "Bộ Luật Máu" ở Tầng 1 (VD: Sửa tốc độ đọc từ 1.0x thành 1.15x).

## 3. Lộ trình Hành động Ngắn hạn (Roadmap Tái cơ cấu)
1. Đóng băng các thử nghiệm mới, cắt giảm nhân sự yếu kém.
2. Giam mình setup kiến trúc Tầng 1 và ép Agent đẻ ra `timeline.json` chuẩn cho 1 Universe.
3. Test Automation ghép rough-cut bằng FFmpeg (Trọng tâm: nhịp độ 3s đầu hoàn hảo).
4. Đẩy sang Dashboard cho lính thiện chiến thực thi. Chạy ra dòng tiền trước khi Scale ra nhiều Universe.
