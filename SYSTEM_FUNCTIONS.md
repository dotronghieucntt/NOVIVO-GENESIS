# Mô tả chức năng hệ thống NOVIVO GENESIS

## 1. Tổng quan

NOVIVO GENESIS là một nền tảng desktop/web nội bộ hỗ trợ xây dựng, vận hành và tối ưu hệ thống sản xuất nội dung ngắn như TikTok, Reels, Shorts. Hệ thống kết hợp giao diện React/Electron, backend FastAPI, cơ sở dữ liệu SQLite, các dịch vụ AI và nhiều module nghiệp vụ để quản lý toàn bộ vòng đời nội dung: từ nghiên cứu xu hướng, thiết kế vũ trụ nội dung, lập kế hoạch, viết kịch bản, sản xuất, phân phối, đo lường, học tập và tự cải tiến.

Mục tiêu chính của hệ thống là biến quy trình sáng tạo nội dung thành một “nhà máy AI” có thể lưu tri thức, điều phối nhiều tác vụ, theo dõi hiệu quả, kiểm soát rủi ro và liên tục học từ dữ liệu thực tế.

## 2. Kiến trúc tổng quát

- **Frontend:** React, Vite, Tailwind CSS và Electron để chạy như ứng dụng desktop.
- **Backend:** Python FastAPI cung cấp API cho frontend và các tiến trình nền.
- **Database:** SQLite thông qua SQLAlchemy để lưu người dùng, nội dung, vũ trụ, thư viện, kế hoạch, trạng thái sản xuất và dữ liệu vận hành.
- **AI Services:** Tích hợp các dịch vụ AI như Gemini, Claude và các service nội bộ để tạo ý tưởng, phân tích, viết kịch bản, đánh giá, điều phối và nghiên cứu.
- **Background jobs:** Có các tác vụ nền theo lịch như learning maintenance, tech scan, open-system pulse, review scheduler, trend monitor, crawler thư viện ngoài và link tracker.

## 3. Nhóm chức năng điều hướng chính

### 3.1 Tổng quan

Màn hình tổng quan dùng để xem trạng thái chung của hệ thống, các chỉ số vận hành, hoạt động gần đây và tình hình của những module chính.

### 3.2 Workspace

Workspace là khu vực làm việc trung tâm cho người dùng, bao gồm chat, brainstorming, thao tác với ý tưởng, nội dung và các quy trình hỗ trợ sáng tạo.

### 3.3 Lên kế hoạch

Module lập kế hoạch hỗ trợ tạo kế hoạch nội dung, quản lý ý tưởng, lịch sản xuất và luồng chuyển đổi từ ý tưởng sang kịch bản hoặc thẻ công việc.

### 3.4 Hướng dẫn

Khu vực hướng dẫn giúp người dùng hiểu cách sử dụng hệ thống, cách vận hành các module và cách phối hợp quy trình sản xuất nội dung.

## 4. Hệ thống AI

### 4.1 Workflow hệ thống

Quản lý các workflow vận hành của hệ thống, mô tả luồng công việc từ khâu nghiên cứu, tạo ý tưởng, sản xuất, đánh giá đến phân phối. Đây là lớp giúp chuẩn hóa quy trình và phối hợp giữa các module.

### 4.2 Bộ não điều phối

Module Orchestrator đóng vai trò điều phối AI, lựa chọn tác vụ, gọi service phù hợp, xử lý ngữ cảnh và hỗ trợ tự động hóa các bước trong quy trình sản xuất nội dung.

### 4.3 Chatbot huấn luyện

Khu vực huấn luyện và tương tác với chatbot để tinh chỉnh cách hệ thống phản hồi, hỗ trợ người dùng brainstorm, giải thích, phân tích và tạo nội dung theo phong cách mong muốn.

### 4.4 Observability

Theo dõi hoạt động của hệ thống, log, trạng thái dịch vụ, health check, lỗi và các tín hiệu vận hành để phát hiện vấn đề trong quá trình chạy.

### 4.5 Chỉ báo hoạt động

Hiển thị các indicator giúp nhận biết hệ thống đang hoạt động như thế nào, module nào đang chạy, trạng thái nền và các tín hiệu cần chú ý.

### 4.6 Canvas Intelligence

Không gian phân tích và tổng hợp thông tin dạng canvas, hỗ trợ kết nối ý tưởng, tri thức, định hướng sáng tạo và dữ liệu vận hành.

### 4.7 Phòng ban AI

Quản lý các “phòng ban” hoặc vai trò AI chuyên trách, ví dụ nghiên cứu, sản xuất, phân phối, đánh giá, compliance hoặc tối ưu hiệu suất.

### 4.8 Hệ thống mở

Module Open System hỗ trợ cơ chế mở rộng, pulse định kỳ và khả năng tiếp nhận tín hiệu mới từ môi trường bên ngoài.

### 4.9 Hồ tổng hợp

Pool là nơi tổng hợp ý tưởng, nội dung, dữ liệu đầu vào hoặc các tài nguyên có thể được chọn lọc để đưa vào Planner, Orchestrator hoặc Kanban.

## 5. Thiết kế vũ trụ nội dung

### 5.1 Tàng Kinh Các

Quản lý vũ trụ nội dung, bao gồm bối cảnh, luật lệ, nhân vật, chủ đề, hệ thống tri thức và các nguyên tắc sáng tạo cốt lõi.

### 5.2 Nhân khẩu học

Phân tích và quản lý chân dung khán giả, phân khúc người xem, nhu cầu, nỗi đau, động lực, hành vi và insight phục vụ sáng tạo nội dung.

### 5.3 Quyền lực & giai cấp

Mô hình hóa quan hệ quyền lực, tầng lớp, xung đột, địa vị và cấu trúc xã hội trong vũ trụ nội dung.

### 5.4 Cơ cấu tiến hóa

Theo dõi sự phát triển, biến đổi và tiến hóa của thế giới, nhân vật, xã hội hoặc hệ thống nội dung qua thời gian.

### 5.5 Dòng thời gian

Quản lý timeline, các mốc sự kiện, tuyến truyện, arc nội dung và trình tự phát triển của vũ trụ.

### 5.6 Lịch vũ trụ

Tổ chức sự kiện theo lịch, hỗ trợ lên kế hoạch phát hành, sự kiện trong thế giới nội dung và các mốc vận hành.

### 5.7 Xã hội vạn vật

Thiết kế xã hội, cộng đồng, hệ sinh thái nhân vật, nhóm quyền lợi và các quan hệ xã hội bên trong vũ trụ.

### 5.8 Thư viện 2 kho

Quản lý thư viện nội bộ và thư viện bên ngoài, bao gồm tài nguyên tham khảo, tri thức, tư liệu nghiên cứu và nguồn cảm hứng.

### 5.9 Bản đồ ký ức

Lưu và liên kết ký ức, sự kiện, tri thức hoặc dấu vết quan trọng để hệ thống có thể sử dụng lại trong quá trình sáng tạo.

### 5.10 Drama & âu

Quản lý yếu tố kịch tính, xung đột, căng thẳng cảm xúc và động lực drama để tăng sức hút nội dung.

### 5.11 Xã hội học

Phân tích khía cạnh xã hội học của nội dung: hành vi đám đông, nhóm xã hội, xu hướng văn hóa và tác động xã hội.

### 5.12 Mạng lưới sống

Theo dõi mạng lưới thực thể, mối quan hệ và các kết nối động giữa nhân vật, sự kiện, tổ chức hoặc ý tưởng.

### 5.13 Giá trị & chân lý

Quản lý hệ giá trị, niềm tin, chân lý cốt lõi, thông điệp và nguyên tắc đạo đức định hình vũ trụ nội dung.

## 6. Sản xuất nội dung

### 6.1 Nhà máy lắp ráp

Module Production hỗ trợ chuyển ý tưởng/kịch bản thành quy trình sản xuất cụ thể, quản lý các bước lắp ráp video, cảnh quay, asset, âm thanh và đầu ra.

### 6.2 Công nghệ lõi

Quản lý công thức, viral DNA, luật nội dung, cấu trúc hook, retention, pacing, cliffhanger, engagement, audio và format video.

### 6.3 Kỹ xảo

Quản lý kỹ thuật sản xuất, hiệu ứng hình ảnh, kỹ xảo, cách dựng, chuyển cảnh và các phương pháp tăng chất lượng video.

### 6.4 Thumbnail & tiêu đề

Tạo, quản lý và đánh giá thumbnail, tiêu đề, góc nhìn nội dung, mức độ hấp dẫn và độ phù hợp với platform.

## 7. Dữ liệu & phân phối

### 7.1 Phân phối & lịch đăng

Lập lịch đăng nội dung, quản lý kênh phân phối, trạng thái phát hành và kế hoạch xuất bản theo từng nền tảng.

### 7.2 Vòng lặp tiến hóa

Analytics ghi nhận kết quả nội dung, phân tích hiệu suất và tạo vòng lặp học tập để cải thiện ý tưởng, kịch bản, format và chiến lược.

### 7.3 Knowledge Graph

Biểu diễn tri thức dưới dạng đồ thị, kết nối thực thể, chủ đề, tài nguyên, nhân vật, luật lệ và dữ liệu liên quan.

### 7.4 Thuật toán nền tảng

Theo dõi đặc điểm thuật toán của các nền tảng như TikTok, YouTube Shorts, Reels để điều chỉnh cách sản xuất và phân phối nội dung.

### 7.5 Radar thực tế

Theo dõi sự kiện thực tế, xu hướng xã hội, tin tức hoặc tín hiệu thị trường để đưa vào quá trình sáng tạo nội dung.

### 7.6 Tín hiệu cộng đồng

Thu thập và phân tích phản hồi cộng đồng, bình luận, xu hướng tương tác và tín hiệu khán giả.

## 8. Học tập & vận hành

### 8.1 Vòng lặp học tập

Learning Loop giúp hệ thống tự cập nhật từ kết quả thực tế, dữ liệu vận hành, lỗi, phản hồi và hiệu suất nội dung.

### 8.2 Học viện đào tạo

Academy quản lý tài liệu đào tạo, bài học, năng lực, kỹ năng và quy trình học cho người dùng hoặc nhân sự vận hành.

### 8.3 Activity Trail

Ghi nhận lịch sử hoạt động, thao tác, thay đổi trạng thái và dấu vết vận hành để truy vết khi cần.

### 8.4 Tiếng nói Founder

Lưu giữ giọng điệu, quan điểm, nguyên tắc và phong cách của founder để nội dung nhất quán với định hướng thương hiệu.

### 8.5 Thư viện thất bại

Lưu các lỗi, thất bại, bài học và case study để tránh lặp lại sai lầm trong sản xuất hoặc chiến lược nội dung.

### 8.6 Pháp lý & Compliance

Quản lý các quy tắc pháp lý, bản quyền, chính sách nền tảng, AI disclosure, channel safety và rủi ro clickbait.

### 8.7 Ngân sách & ROI

Theo dõi ngân sách, chi phí sản xuất, hiệu quả đầu tư và khả năng sinh lợi của nội dung hoặc chiến dịch.

### 8.8 Nghiên cứu công nghệ

Theo dõi công nghệ mới, công cụ AI, xu hướng kỹ thuật và khả năng áp dụng vào quy trình sản xuất.

### 8.9 Quy trình chuẩn

SOP lưu trữ quy trình vận hành chuẩn, checklist, hướng dẫn thực thi và tiêu chuẩn hóa công việc.

### 8.10 Workflow nhân viên

Quản lý luồng công việc cho nhân sự, nhiệm vụ, badge, tiến độ và trách nhiệm trong hệ thống.

### 8.11 Control Center

Trung tâm điều khiển dành cho quản trị hoặc vai trò có quyền cao, dùng để cấu hình, giám sát và điều phối các thành phần quan trọng.

### 8.12 Review tự động

Tự động đánh giá nội dung, quy trình hoặc kết quả theo lịch, hỗ trợ phát hiện lỗi, rủi ro và cơ hội cải thiện.

## 9. Các chức năng nền tảng khác

### 9.1 Xác thực và phân quyền

Hệ thống có người dùng, vai trò và phân quyền menu/module. Tài khoản admin mặc định có thể được seed khi khởi động nếu chưa có admin trong cơ sở dữ liệu.

### 9.2 Settings

Khu vực cấu hình hệ thống, API keys, quyền truy cập, tùy chọn vận hành và các thiết lập liên quan đến frontend/backend.

### 9.3 Chat AI

Cung cấp giao diện chat để trao đổi với AI, brainstorming, hỏi đáp, tạo nội dung, phân tích và hỗ trợ công việc trong nhiều module.

### 9.4 Kanban nội dung

Quản lý trạng thái nội dung theo luồng công việc, ví dụ từ ý tưởng, đang tạo, đang sản xuất, hoàn thiện đến đã đăng.

### 9.5 Link Tracker

Theo dõi liên kết, nguồn tham khảo, trạng thái crawl hoặc dữ liệu được lấy từ bên ngoài.

## 10. Luồng vận hành điển hình

1. **Thu thập tín hiệu:** Radar thực tế, trend monitor, cộng đồng, thư viện ngoài và nghiên cứu công nghệ thu thập dữ liệu mới.
2. **Tổng hợp đầu vào:** Pool, thư viện và knowledge graph gom ý tưởng, tài nguyên và insight.
3. **Thiết kế nội dung:** Universe, audience, society, timeline, drama và truth định hình thế giới, thông điệp và đối tượng xem.
4. **Lập kế hoạch:** Planner chuyển insight thành kế hoạch nội dung và lịch sản xuất.
5. **Tạo kịch bản:** AI services hỗ trợ viết hook, kịch bản, CTA, cảnh quay và đề xuất sản xuất.
6. **Sản xuất:** Production, technique, thumbnail và formula hỗ trợ lắp ráp nội dung hoàn chỉnh.
7. **Phân phối:** Distribution lên lịch đăng và quản lý kênh phát hành.
8. **Đo lường:** Analytics, observability và community signals ghi nhận hiệu quả.
9. **Học lại:** Learning loop, failure library và review tự động rút kinh nghiệm để cải thiện vòng sau.

## 11. Giá trị chính của hệ thống

- Tập trung hóa toàn bộ quy trình sản xuất nội dung trong một ứng dụng.
- Giúp AI không chỉ tạo nội dung rời rạc mà còn vận hành theo hệ thống, có bối cảnh và có bộ nhớ.
- Cho phép thiết kế vũ trụ nội dung sâu, nhất quán và có khả năng mở rộng.
- Hỗ trợ quản trị rủi ro pháp lý, bản quyền, chính sách nền tảng và chất lượng nội dung.
- Tạo vòng lặp cải tiến liên tục dựa trên dữ liệu thực tế, phản hồi cộng đồng và kết quả phân phối.
- Kết nối chiến lược, sáng tạo, sản xuất, phân phối và học tập vào một pipeline thống nhất.
