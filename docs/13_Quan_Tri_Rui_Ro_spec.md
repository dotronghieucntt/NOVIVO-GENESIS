# Đặc tả kỹ thuật: Tầng Chiến lược và Quản trị Rủi ro (Dựa trên 13.txt)

## 1. Vấn đề Hiện tại
Hệ thống hiện tại có rủi ro lớn do chỉ tập trung vào "Kỹ thuật sản xuất" mà bỏ qua các yếu tố về Chiến lược nền tảng và Rủi ro vận hành.

## 2. Ba Rủi ro Lớn nhất Cần Giải quyết

### 2.1. Chiến lược Nền tảng (Platform Strategy)
Thuật toán phân phối của các nền tảng có sự khác biệt rõ rệt:
- **YouTube Shorts:** Tối ưu Tỷ lệ giữ chân (Retention rate, yêu cầu > 70%).
- **Facebook Reels:** Tối ưu Tỷ lệ chia sẻ (Share/Viral coefficient).
- **TikTok:** Tối ưu Tỷ lệ xem hết (Completion rate).
**Giải pháp:** Hệ thống sinh kịch bản cần được bổ sung **Ngữ cảnh Nền tảng (Platform Context)**. Agent phải biết đích đến của video để lựa chọn cấu trúc và nhịp độ (pacing) phù hợp.

### 2.2. Rủi ro Tập trung (Single Points of Failure)
Hệ thống có quá nhiều điểm gây chết toàn bộ quy trình nếu xảy ra lỗi:
- API của LLM (Claude/GPT) thay đổi giá hoặc bị ngắt kết nối.
- Thuật toán của nền tảng đích thay đổi đột ngột.
- Database (Qdrant) hỏng mất dữ liệu huấn luyện.
- Pipeline FFmpeg gặp lỗi render.
**Giải pháp:** Cần xây dựng **Kiến trúc Dự phòng (Fallback mechanisms)** cho các core services.

### 2.3. Bản quyền & Pháp lý (Copyright & Legal Risks)
Quá trình tự động hóa sinh AI Asset (Voice, Image, Video) tiềm ẩn rủi ro:
- Tranh chấp bản quyền âm thanh AI.
- Vi phạm chính sách thương mại của công cụ sinh ảnh (Midjourney, Stable Diffusion).
- Vi phạm chính sách nền tảng (Spam kênh, Clone content).
**Giải pháp:** Cần tích hợp cơ chế kiểm tra an toàn bản quyền, sử dụng model local hoặc commercial-licensed models.

## 3. Kiến trúc Hoàn thiện (3 Tầng Cốt lõi)
Hệ thống hoàn chỉnh phải được quy hoạch thành 3 Tầng:
1. **Tầng Kỹ thuật (Technical Layer):** Gồm 7 Module, Pipeline FFmpeg, Agent, RAG. (Phần này đã hoàn thiện ~90%).
2. **Tầng Chiến lược (Strategic Layer):** Quản lý chiến lược Platform, Quản lý danh mục Vũ trụ (Portfolio), Timing phát hành.
3. **Tầng Rủi ro (Risk Management Layer):** Kế hoạch backup kỹ thuật, quy trình pháp lý bản quyền, kịch bản xử lý khủng hoảng khi một Universe bị gậy bản quyền (strike).
