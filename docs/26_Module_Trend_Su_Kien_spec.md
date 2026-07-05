# Đặc tả kỹ thuật: Module Sự kiện Thực tế (Trend Integration) (Dựa trên 26.txt)

## 1. Khái niệm & Định vị
Đây là Module Lõi thứ 9. Trong khi 8 module trước đó lấy dữ liệu từ bên trong (Internal), module này đóng vai trò radar ngoại cảnh (External) - quét thế giới thực và mang những sự kiện phù hợp ghép vào Vũ trụ Nội dung một cách tự nhiên.

## 2. 4 Loại Dữ liệu Sự kiện
Hệ thống giám sát và phân loại dữ liệu đầu vào thành 4 nhóm:
1. **Sự kiện Định kỳ (Predictable):** Lễ, Tết, Giáng sinh, Ngày tựu trường. (Lên kế hoạch trước 3 tháng).
2. **Trend Mạng xã hội (Viral Spikes):** Âm thanh TikTok, Meme, Hashtag. (Xử lý trong vòng 6 - 24 giờ).
3. **Sự kiện Xã hội Lớn (Socio-political):** Thiên tai, dịch bệnh, biến động kinh tế. (Yêu cầu xử lý nhạy cảm, tránh khủng hoảng truyền thông).
4. **Sự kiện Ngành (Industry Shifts):** Thuật toán đổi, đối thủ ra format mới. (Mục đích tình báo).

## 3. Cơ chế Vận hành Radar & Lọc
- **Thu thập tự động (Web Scraping/API):** Liên tục theo dõi Google Trends, TikTok Sounds, X Trends, News Feeds.
- **Đánh giá phù hợp (AI Evaluation):** Agent tự hỏi 4 câu:
  1. Có liên quan tới Universe nào không?
  2. Việc ăn theo có gượng ép không?
  3. Mức độ rủi ro thương hiệu (Brand safety)?
  4. Cửa sổ thời gian (Time window) còn bao lâu?

## 4. 3 Cấp độ Phản ứng Hệ thống
- **Mức 1 (Tích hợp tự nhiên - Low Risk):** Hoàn toàn khớp với bối cảnh. Agent tự động sinh kịch bản lồng ghép trend và đẩy đi sản xuất trong 24h.
- **Mức 2 (Cần tinh chỉnh - Medium Risk):** Có yếu tố phù hợp nhưng cần cẩn thận. Agent phác thảo ý tưởng và **yêu cầu Founder duyệt** (Tối đa 2h).
- **Mức 3 (Rủi ro cao - High Risk):** Nhạy cảm chính trị, tôn giáo, thảm họa. Hệ thống **Block (Chặn) hoàn toàn việc ăn theo**, chỉ gửi thông báo tình báo cho Founder.

## 5. Giá trị Cốt lõi
Sự khác biệt của hệ thống này là **không chạy theo trend một cách mù quáng**. Nó bắt trend và bẻ cong trend đó để phục vụ cho sự phát triển của Vũ trụ đang có. Khán giả thấy trend trong video, nhưng cảm thấy đó là sự phát triển tự nhiên của câu chuyện chứ không phải content cơ hội chủ nghĩa.
