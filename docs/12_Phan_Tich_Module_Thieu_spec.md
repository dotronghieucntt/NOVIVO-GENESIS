# Đặc tả kỹ thuật: Phân tích Thiếu sót & Các Module Mở rộng (Dựa trên 12.txt)

## 1. Hiện trạng Kiến trúc
Hệ thống hiện tại (NOVIVO GENESIS) đã có cấu trúc Sản xuất (Agent, FFmpeg, Dashboard), Nội dung (6 Module lõi) và Hạ tầng kỹ thuật (RAG, Graph, Feedback loop). Tuy nhiên, kiến trúc này chủ yếu phục vụ quy trình *Sản xuất (Production)* và thiếu hụt quy trình *Phân phối & Kinh doanh*.

## 2. Các Module Cần Bổ Sung (Theo Mức độ Ưu tiên)

### 2.1. Ưu tiên Cao nhất (Mức Đỏ - Critical)
1. **Module Phân phối (Distribution Layer):** 
   - Quản lý việc đẩy video lên đa nền tảng (YouTube, Facebook, TikTok).
   - Xác định khung giờ đăng tối ưu.
   - Quản lý Metadata: Sinh Caption tự động, hashtag tối ưu.
2. **Module Thumbnail & Tiêu đề (Click Trigger):**
   - Đóng vai trò quyết định CTR (Click-Through Rate).
   - Tự động sinh nhiều concept thumbnail và tiêu đề.
   - Hỗ trợ cơ chế A/B Testing để tìm ra thiết kế tối ưu nhất.

### 2.2. Ưu tiên Trung bình (Mức Vàng - Important)
3. **Module Nhân bản Vũ trụ (Universe Cloning):**
   - Khi một mô hình thành công, cho phép copy "DNA" (cấu trúc lõi, công thức viral, cách chia giai đoạn).
   - Thay "Vỏ ngoài" (Nhân vật, bối cảnh) để mở rộng sang ngách mới nhanh chóng.
4. **Module Cộng đồng (Community Signal):**
   - Lắng nghe tín hiệu: Cào và phân tích comment của người xem.
   - Xử lý ngôn ngữ tự nhiên để gom nhóm ý tưởng, đưa vào danh sách chờ (Backlog) để Agent ưu tiên sinh kịch bản phục vụ nhu cầu thực tế.
5. **Module Ngân sách & ROI:**
   - Tracking chi phí đầu vào (API, Server) và doanh thu đầu ra theo từng Vũ trụ.
   - Tự động xuất báo cáo ROI và đề xuất cắt giảm hoặc bơm thêm ngân sách.

### 2.3. Ưu tiên Dài hạn (Mức Xanh - Nice-to-have)
6. **Module Trend Hijacking (Kịch bản Sự kiện):**
   - Giám sát các sự kiện nóng trên mạng xã hội (Real-time trend monitor).
   - Đánh giá độ phù hợp của trend với các Universe đang có.
   - Kích hoạt luồng sản xuất "Nóng" (Fast-track) để sinh kịch bản đu trend trong vài giờ.

## 3. Bổ sung chi tiết theo từng module

### 3.1. 8 module lõi

| Module | Tình trạng hiện tại | Còn thiếu cần chốt rõ |
|---|---|---|
| 1. Quy tắc | Đã có luật nền tảng | Cần versioning, cơ chế override của founder, và policy khi luật mâu thuẫn nhau |
| 2. Thư viện | Đã có RAG/lore | Thiếu công thức xếp hạng, recency boost, founder-priority weight, và ontology tag chuẩn |
| 3. Dòng thời gian | Đã có arc/stage | Thiếu mapping chính thức sang emotion arc, platform timing, và trạng thái chuyển stage |
| 4. Xã hội Vạn vật | Đã có cấu trúc xã hội | Thiếu schema quan hệ nhân vật, antagonism graph, và quy tắc map sang audience resonance |
| 5. Công thức Viral | Đã có framework viral | Thiếu precedence giữa công thức, ngưỡng saturation, và rule khi nhiều công thức cùng khớp |
| 6. Kỹ Xảo | Đã có story + hậu kỳ | Thiếu decision tree chọn kỹ thuật theo mục tiêu, template FFmpeg chuẩn hóa, và fallback khi không có asset |
| 7. Knowledge Graph | Đã có check blocker/warning | Thiếu ngưỡng cụ thể giữa BLOCKER/WARNING, rule partial-complete, và SLA quét lại sau sửa |
| 8. Thuật toán Nền tảng | Đã có rule platform | Thiếu logic xử lý xung đột với trend/distribution, chuẩn metadata từng platform, và rule tối ưu theo format |

### 3.2. Các module vận hành / hỗ trợ đã có code nhưng còn thiếu đặc tả sâu

| Module | Còn thiếu cần chốt rõ |
|---|---|
| 01. Chatbot Huấn luyện | Schema JSON chuẩn, xác nhận của founder trước khi ghi DB, và rule xử lý input rác / input thiếu |
| 02. RAG & Bộ nhớ | Công thức trộn hot/warm/cold memory, rerank, recency decay, và quyền ưu tiên giữa memory vs rules |
| 08. Kiểm soát Đầu ra | Bộ ngưỡng pass/fail kỹ thuật, chuẩn benchmark video mẫu, và audit trail khi nhân viên override |
| 13. Quản trị Rủi ro | Playbook backup/restore, kịch bản mất API/DB, và ma trận quyết định khi có rủi ro pháp lý |
| 15. Founder Voice | Phiên bản hóa triết lý founder, policy xung đột giữa founder voice và số liệu performance |
| 16. Failure Library | Taxonomy tag chuẩn, cách gom lỗi trùng, và vòng đời lưu trữ/retire failure case |
| 17. Học từ Dữ liệu Xấu | Rule chuyển dữ liệu xấu thành constraint, decay theo thời gian, và phạm vi per-universe/global |
| 18. Observability Layer | Health score chuẩn, ngưỡng cảnh báo, và action list khi module tụt trạng thái |
| 19. Canvas Intelligence | Rule hợp nhất tín hiệu, dedupe, confidence, và cách đẩy ngược về module khác |
| 20. Khảo sát Chủ động | Cửa sổ hỏi sau upload, chu kỳ 24h/7d, và quy tắc biến feedback thành hard rule |
| 21. Người Thầy AI | Rubric chấm bài, cấp độ bài tập, và rule phân công dựa trên điểm yếu của từng staff |
| 22. Activity Trail | Schema event, retention policy, và cách map hành vi -> hệ quả sau 24h |
| 23. Hệ Tư Tưởng Kinh Thánh | Mapping stage sang timeline/emotion arc, và rule dùng khi ideology xung đột với platform rule |
| 24. Giao thoa Xã hội Hiện đại | Persona nào ăn với pillar nào, và mức độ “fandom theology” nên mở tới đâu |
| 25. Hệ thống Cảm xúc | Calibration theo tuổi/nhóm persona, intensity map theo 0-3s/3-45s/45-60s, và quyền override của psychographics |
| 26. Sự kiện Thực tế / Trend | Nguồn trend, mức độ tin cậy, high-risk block policy, và rule khi trend xung đột lịch đăng |
| 27. Nhân khẩu học Tâm lý | Schema persona chuẩn, chu kỳ cập nhật, và cách các module khác consume persona này |
| 31. Nghiên cứu Công nghệ R&D | Tiêu chí nhận một công nghệ là đủ chín để đưa vào formula/technique |
| 32. Xã Hội Học | Cấu trúc đầu ra đủ để agent dùng ngay, thay vì chỉ mô tả khái niệm |
| 33. Hệ Thống Mở | Nguồn input mới từ đâu vào, bộ lọc an toàn, và cách merge mà không phá core rules |
| 34. Giao diện Nhân viên | Màn hình nào có quyền gì, state machine thao tác, và lối tắt cho nhân viên không hardcore |
| 35. Đơn giản hóa API & Prompt | Thứ tự ưu tiên 3 slot prompt, rule khi slot bị cạnh tranh, và fallback khi context quá dày |
| 36. Tuỳ chỉnh Founder | Schema cài đặt từng module, lưu version thay đổi, và cơ chế apply realtime không restart |
| 37. Lộ trình Triển khai | Exit criteria cho từng phase, điều kiện chuyển phase, và thứ tự mở rộng module |
| 38. Node Thời gian | Trigger event chuẩn, quan hệ với emotion/timeline, và rule tạo node mới |
| 39. Tự Đánh Giá | Tiêu chí sinh đề xuất tối ưu, cách chọn proposal tốt nhất, và ngưỡng auto-apply |
| 40. Review Tự động | Điều kiện escalte worker -> aggregator -> judge, và cách giảm false positive |
| 41. Phòng Sáng tạo Ảo | Heuristic chọn model (Haiku/Sonnet/Opus) theo độ quan trọng, chi phí, và độ tự tin |
| 42. Thư Viện Kép Crawl Data | Chuẩn ingest, dedupe, filter bản quyền, và mức độ trust từng nguồn |
| 43. Giá Trị & Chân Lý | Cách biến giá trị/chân lý thành constraint đầu vào cho các module sinh nội dung |
| 44. Pooling Idea | Schema pool, signal priorities, và rule tổng hợp ý tưởng từ nhiều module |

### 3.3. Các module hiện là lỗ hổng lớn nhất

1. Phân phối / xuất bản đa nền tảng.
2. Thumbnail + tiêu đề + CTR loop.
3. Nhân bản vũ trụ và template hóa DNA.
4. Cộng đồng / comment mining / backlog ý tưởng.
5. Ngân sách, ROI, và quyết định cắt / bơm vốn.

## 4. Kết luận thực dụng

8 module lõi đã có khung tốt, và backend hiện có nhiều router/service hỗ trợ. Phần còn thiếu lớn nhất không phải là "không có code" mà là **chưa chốt thành đặc tả vận hành rõ ràng** ở các lớp Distribution, Growth, ROI, và một số quy tắc liên kết giữa các module.

Nếu cần làm tiếp, thứ tự ưu tiên đúng là:
1. Chốt spec Distribution.
2. Chốt spec Thumbnail/CTR.
3. Chốt spec Universe Cloning.
4. Chốt spec Community Signal.
5. Chốt spec ROI/Budget.
