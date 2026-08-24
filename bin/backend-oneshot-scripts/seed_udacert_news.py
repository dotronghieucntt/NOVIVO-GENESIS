"""
Seed script -- nhập các bài tin tức từ https://www.udacert.vn/col.jsp?id=104
vào thư viện kiến thức (trực tiếp vào DB, không qua HTTP API).

Chạy: python seed_udacert_news.py
Không cần backend đang chạy.
"""
import sys
import os
sys.path.insert(0, os.path.dirname(__file__))

# ─── Nội dung các bài tin tức UDACERT ──────────────────────────────────────
NEWS = [
    {
        "title": "[Tin tức] An ninh thông tin ISO 27001 - Tránh hậu quả vi phạm an ninh mạng",
        "category": "tin_tuc",
        "date": "2026-02-16",
        "url": "https://www.udacert.vn/nd.jsp?id=93",
        "content": """Tránh những hậu quả của việc vi phạm an ninh thông tin và các cuộc tấn công mạng
Ngày đăng: 2026-02-16 | Nguồn: udacert.vn/nd.jsp?id=93

Các vụ vi phạm an ninh thông tin và tấn công mạng đang gia tăng. 72% các tổ chức lớn của Vương quốc Anh báo cáo về sự gia tăng các vụ vi phạm (68% vào năm 2018 so với năm trước). Tầm quan trọng của thông tin doanh nghiệp, thông tin khách hàng và các bên liên quan ngày càng tăng.

Phản ứng quốc tế đối với những mối đe dọa này đang dẫn đến việc ban hành các luật mới, chẳng hạn như Quy định chung về bảo vệ dữ liệu (GDPR) năm 2018. Các quy định này yêu cầu các công ty phải xác định và thực hiện các biện pháp bảo mật thích hợp để bảo vệ thông tin của người dân và tài sản trí tuệ.

Một trong những phương pháp phổ biến nhất để giải quyết các vấn đề an ninh thông tin là phát triển và triển khai hệ thống quản lý an ninh thông tin (ISMS) dựa trên các yêu cầu của tiêu chuẩn ISO 27001:2013. Một ISMS sẽ thiết lập các quy trình giúp bảo toàn tính bí mật, tính toàn vẹn và tính khả dụng của thông tin và dữ liệu của doanh nghiệp.

ISO 27001 là gì?
ISO 27001 là một tiêu chuẩn kỹ thuật về quản lý an ninh thông tin. Tiêu chuẩn này áp dụng cho tất cả các lĩnh vực công nghiệp và không chỉ giới hạn ở thông tin được lưu trữ trên máy tính. Thông tin có thể được in hoặc viết trên giấy, lưu trữ điện tử, truyền qua bưu điện hoặc email, hiển thị trên phim hoặc được nói trong cuộc hội thoại.

Bảo mật thông tin bao gồm:
- Tính bí mật: đảm bảo việc truy cập thông tin được ủy quyền hợp lệ
- Tính toàn vẹn: bảo vệ tính chính xác và đầy đủ của thông tin và phương pháp xử lý
- Tính khả dụng: đảm bảo người dùng được ủy quyền có thể truy cập thông tin khi cần

Tại sao nên đăng ký chứng nhận ISO 27001?
Mục tiêu của chứng nhận ISO 27001 là đảm bảo có các biện pháp kiểm soát đầy đủ về tính bảo mật, tính toàn vẹn và tính khả dụng để bảo vệ thông tin của các bên liên quan. Điều này bao gồm khách hàng, nhân viên, đối tác kinh doanh và người tiêu dùng.

Các hệ thống không được bảo vệ dễ bị tổn thương trước nhiều mối đe dọa, bao gồm gian lận có sự hỗ trợ của máy tính, phá hoại và virus. Những mối đe dọa này có thể đến từ bên trong hoặc bên ngoài, do vô tình hoặc cố ý. Vi phạm an ninh thông tin có thể cho phép truy cập, đánh cắp, làm hỏng hoặc mất mát thông tin quan trọng.

Chứng nhận ISO 27001 mang lại những lợi ích gì?
- Chứng minh với khách hàng và nhà cung cấp rằng bạn coi trọng vấn đề an ninh thông tin
- Đạt được lợi thế cạnh tranh; ngày càng nhiều công ty yêu cầu chứng nhận ISO 27001
- Đưa ra tuyên bố công khai về năng lực mà không cần tiết lộ các quy trình bảo mật
- Giảm thiểu rủi ro về các mối đe dọa an ninh và ngăn chặn hệ thống bị khai thác
- Tiêu chuẩn hỗ trợ phương pháp có hệ thống để tổ chức luôn bảo vệ thông tin một cách thích hợp
""",
    },
    {
        "title": "[Tin tức] 10 lợi ích của ISO 45001 đối với doanh nghiệp",
        "category": "tin_tuc",
        "date": "2025-12-06",
        "url": "https://www.udacert.vn/nd.jsp?id=86",
        "content": """10 lợi ích của ISO 45001 đối với doanh nghiệp của bạn
Ngày đăng: 2025-12-06 | Nguồn: udacert.vn/nd.jsp?id=86

ISO 45001 là tiêu chuẩn được công nhận quốc tế về sức khỏe và an toàn nghề nghiệp. Khoản đầu tư vào chứng nhận ISO 45001 sẽ tinh chỉnh cách làm việc, giúp nơi làm việc trở nên lành mạnh và an toàn hơn, đồng thời giúp doanh nghiệp hấp dẫn hơn trong mắt khách hàng và nhân viên.

10 lợi ích cốt lõi của chứng nhận ISO 45001:

1. Định vị doanh nghiệp là người dẫn đầu ngành
Bằng cách áp dụng tiêu chuẩn an toàn và sức khỏe nghề nghiệp mới nhất, tổ chức sẽ được coi là doanh nghiệp ưu tú và được công nhận trên toàn thế giới, tạo sự khác biệt so với các đối thủ cạnh tranh.

2. Tăng cường sự tin tưởng
Bằng cách chứng minh tích cực thúc đẩy cải thiện liên tục tinh thần, an toàn và hiệu suất làm việc của nhân viên, doanh nghiệp tạo dựng niềm tin và trách nhiệm xã hội đối với phúc lợi nhân viên, tác động đến nhận thức của công chúng, nhân viên tương lai và khách hàng tiềm năng.

3. Sự nhất quán có nghĩa là hiệu quả
ISO 45001 tạo ra tổ chức được xây dựng dựa trên thực hành tốt nhất, áp dụng trên toàn công ty và đặt ra tiêu chuẩn để quản lý rủi ro, giúp tổ chức hoạt động hiệu quả hơn.

4. Giảm phí bảo hiểm
Triển khai ISO 45001 chứng tỏ tổ chức đang thực hiện thẩm định chặt chẽ trong việc quản lý và bảo vệ nhân viên, tạo nền tảng để thu hút mức phí bảo hiểm thấp hơn.

5. Cải thiện sự an toàn của cá nhân cũng như của tổ chức
ISO 45001 đề cập đến các rủi ro về sức khỏe và an toàn cá nhân đối với mỗi cá nhân trong bất kỳ quy trình hoặc việc sử dụng máy móc nào trong một tổ chức, bao gồm cả sức khỏe tinh thần và an toàn thể chất.

6. Cải thiện sự giám sát của ban quản lý
ISO 45001 đảm bảo trách nhiệm và quyền sở hữu thuộc về đội ngũ quản lý an toàn hoặc ban lãnh đạo cấp cao. Sức khỏe và an toàn nghề nghiệp của người lao động liên tục được cải thiện theo thời gian.

7. Đánh giá rủi ro và nguy cơ phòng ngừa
Triển khai ISO 45001 giúp tổ chức ngăn ngừa rủi ro thay vì chỉ phản ứng. Hệ thống kiểm toán nội bộ cung cấp "hệ thống cảnh báo sớm" giúp phát hiện các mối đe dọa tiềm ẩn đối với sức khỏe và an toàn.

8. Tăng lợi tức đầu tư (ROI)
ISO 45001 mang lại ROI theo nhiều cách: cải thiện hiệu suất làm việc của nhân viên, giảm thiểu tai nạn lao động, cải thiện năng suất lao động, giảm yêu cầu bồi thường bảo hiểm liên quan đến công việc.

9. Tập trung nghề nghiệp
Trọng tâm chính là sức khỏe thể chất và tinh thần của nhân viên tại nơi làm việc, cải thiện tinh thần làm việc của nhân viên, tác động đáng kể đến tỷ lệ luân chuyển và giữ chân nhân viên.

10. Xử lý rủi ro và cơ hội
ISO 45001 đề cập đến cả rủi ro và cơ hội (trong khi OHSAS 18001 và các tiêu chuẩn trước đó chủ yếu đề cập đến những rủi ro). Đây là hệ thống quản lý tuyệt vời nhằm giảm thiểu rủi ro về sức khỏe và an toàn tại nơi làm việc.
""",
    },
    {
        "title": "[Tin tức] Phát thải khí nhà kính GHG - Lời kêu gọi hành động vì tương lai bền vững",
        "category": "tin_tuc",
        "date": "2025-10-10",
        "url": "https://www.udacert.vn/nd.jsp?id=83",
        "content": """Phát thải khí nhà kính GHG: Lời kêu gọi hành động vì một tương lai bền vững
Ngày đăng: 2025-10-10 | Nguồn: udacert.vn/nd.jsp?id=83

Phát thải GHG là gì?
Phát thải khí nhà kính (GHG) là việc giải phóng các loại khí vào khí quyển Trái Đất, góp phần gây ra hiệu ứng nhà kính, giữ nhiệt và dẫn đến hiện tượng nóng lên toàn cầu. Các loại khí này bao gồm carbon dioxide (CO2), methane (CH4), nitrous oxide (N2O) và các khí flo.

Tại sao lượng khí thải GHG tăng lên từng ngày?
Sự gia tăng phát thải khí nhà kính chủ yếu do các hoạt động của con người. Việc đốt nhiên liệu hóa thạch để sản xuất năng lượng, vận tải và các quy trình công nghiệp là nguồn phát thải CO2 chính. Nạn phá rừng và thay đổi mục đích sử dụng đất cũng thải CO2 vào khí quyển, trong khi các hoạt động nông nghiệp như chăn nuôi và trồng lúa tạo ra khí thải mê-tan và nitơ oxit.

Các ngành công nghiệp có trách nhiệm tăng lượng khí thải GHG
Các ngành công nghiệp, bao gồm cả ngành may mặc, là những tác nhân chính gây ra khí thải nhà kính. Từ sản xuất điện đến vận tải và sản xuất, nhiều hoạt động thải ra lượng lớn các loại khí này. Trong ngành may mặc, sản xuất hàng dệt may bao gồm các quy trình tiêu tốn năng lượng như kéo sợi, dệt, nhuộm và hoàn thiện.

Tác động của phát thải khí nhà kính
Tác động vô cùng sâu rộng và nghiêm trọng: các đợt nắng nóng, bão, hạn hán và cháy rừng thường xuyên và dữ dội hơn, gây ra rủi ro cho sức khỏe con người, an ninh lương thực, tài nguyên nước và đa dạng sinh học. Mực nước biển dâng cao đe dọa các cộng đồng ven biển.

Các bước giảm thiểu chi phí thấp:
- Cải thiện hiệu quả năng lượng trong quy trình sản xuất thông qua nâng cấp, bảo trì và tối ưu hóa thiết bị
- Thực hiện các hoạt động tìm nguồn cung ứng bền vững và sử dụng vật liệu thân thiện với môi trường
- Áp dụng các công nghệ sạch hơn và các nguồn năng lượng thay thế (năng lượng mặt trời, gió)
- Thực hiện các chương trình giảm thiểu chất thải và tái chế
- Thúc đẩy các nguyên tắc kinh tế tuần hoàn (sửa chữa, tái sử dụng và tái chế)
- Khuyến khích các hoạt động vận tải bền vững, gom hàng và sử dụng xe ít phát thải

Tầm quan trọng của đánh giá kiểm kê GHG của bên thứ ba hàng năm:
- Độ chính xác và độ tin cậy: Đánh giá độc lập, khách quan, đảm bảo tính chính xác của dữ liệu phát thải
- Minh bạch và Trách nhiệm giải trình: Các bên liên quan (nhà đầu tư, khách hàng, cơ quan quản lý) tiếp cận thông tin đã xác minh về carbon
- Cải tiến Liên tục: Theo dõi xu hướng phát thải, xác định lĩnh vực cần cải thiện
- Tuân thủ và Báo cáo: Đảm bảo tuân thủ các yêu cầu báo cáo, quy định và tiêu chuẩn
- Quản lý Rủi ro: Xác định và giảm thiểu rủi ro liên quan đến biến đổi khí hậu
- Sự tham gia của các bên liên quan: Dữ liệu giá trị để thảo luận về tính bền vững
""",
    },
    {
        "title": "[Tin tức] Đào tạo Kiểm kê và Báo cáo Khí nhà kính GHG cho tổ chức",
        "category": "tin_tuc",
        "date": "2024-11-19",
        "url": "https://www.udacert.vn/nd.jsp?id=71",
        "content": """Đào tạo về Kiểm kê và Báo cáo Khí nhà kính (GHG) cho các Tổ chức
Ngày đăng: 2024-11-19 | Nguồn: udacert.vn/nd.jsp?id=71

GIỚI THIỆU KHÓA HỌC
Khóa đào tạo về Kiểm kê và Báo cáo Khí nhà kính (GHG) Nền tảng dành cho Tổ chức được thiết kế để trang bị cho người tham gia kiến thức và kỹ năng cần thiết để quản lý và báo cáo hiệu quả về dấu chân carbon của tổ chức ở Phạm vi 1 và 2. Khi biến đổi khí hậu tiếp tục là vấn đề toàn cầu cấp bách, việc hiểu và định lượng chính xác lượng khí thải GHG đã trở nên rất quan trọng đối với các hoạt động kinh doanh bền vững.

LỢI ÍCH:
- Tuân thủ các chính sách và quy định của địa phương về báo cáo dấu chân carbon của tổ chức
- Có được chuyên môn về quản lý kiểm kê GHG phù hợp với các tiêu chuẩn quốc tế (ISO 14064-1, Giao thức GHG)
- Hiểu các nguyên tắc chính về kiểm kê và báo cáo phát thải GHG
- Phát triển các kỹ năng để xác định chính xác ranh giới kiểm kê GHG
- Học cách xác định và phân loại các nguồn phát thải GHG Phạm vi 1 và 2
- Nắm vững định lượng và thu thập dữ liệu GHG Phạm vi 1 và 2
- Có được khả năng lập báo cáo GHG toàn diện ở cấp độ tổ chức
- Cải thiện việc ra quyết định cho các chiến lược giảm phát thải carbon

KHÓA HỌC NÀY DÀNH CHO AI?
- Quản lý và chuyên gia về phát triển bền vững/ESG/HSE/Hoạt động
- Cố vấn về quản lý môi trường và phát triển bền vững
- Kiểm toán viên tham gia kiểm toán môi trường hoặc phát triển bền vững
- Chuyên gia muốn mở rộng kiến thức về quản lý GHG

TỔNG QUAN KHÓA HỌC:
1. Giới thiệu về Quản lý và Báo cáo GHG
   - Tổng quan về biến đổi khí hậu và tầm quan trọng của quản lý GHG
   - Bối cảnh pháp lý toàn cầu và địa phương

2. Hiểu về ISO 14064-1:2018 và các Tiêu chuẩn liên quan
   - Các nguyên tắc và yêu cầu chính của ISO 14064-1:2018
   - So sánh với các Tiêu chuẩn liên quan khác (Giao thức GHG)
   - Ứng dụng thực tế trong bối cảnh tổ chức

3. Xác định ranh giới kiểm kê GHG
   - Các phương pháp tiếp cận hợp nhất
   - Thiết lập ranh giới tổ chức và hoạt động
   - Hiểu về phát thải Phạm vi 1, 2 và 3
   - Các bài tập thực hành về xác định ranh giới

4. Định lượng phát thải và loại bỏ GHG cho Phạm vi 1 và 2
   - Xác định các nguồn phát thải GHG và các yếu tố phát thải, tiềm năng nóng lên toàn cầu
   - Thu thập và quản lý dữ liệu hoạt động
   - Phương pháp tính toán

5. Các hoạt động giảm GHG và các nghiên cứu điển hình

6. Đo lường, báo cáo và xác minh kiểm kê và giảm phát thải GHG

THỜI LƯỢNG: Khóa học 1 ngày có kỳ thi trực tuyến + chứng nhận
HOTLINE: 091 777 9001
""",
    },
    {
        "title": "[Tin tức] UDA Certification được IAF và BOA công nhận - Số phê duyệt VICAS-088",
        "category": "tin_tuc",
        "date": "2024-10-04",
        "url": "https://www.udacert.vn/nd.jsp?id=67",
        "content": """UDA được IAF công nhận: Một thành tựu quan trọng
Ngày đăng: 2024-10-04 | Nguồn: udacert.vn/nd.jsp?id=67

UDA Certification đã thành công nhận được văn bản phê duyệt từ cơ quan chứng nhận của Cục Kiểm định Quốc gia (BOA) Bộ Khoa học và Công nghệ Việt Nam. Số phê duyệt là VICAS-088, cho phép thực hiện các hoạt động liên quan một cách hợp pháp và có uy tín.

Đây là một bước tiến quan trọng cho UDA Certification. Điều này chứng tỏ sự nỗ lực và chuyên môn của họ trong lĩnh vực này đã được công nhận và đánh giá cao. Với sự phê duyệt này, UDA Certification có thể tiếp tục phát triển và mở rộng phạm vi hoạt động, đồng thời mang đến các dịch vụ chất lượng cao hơn cho khách hàng.

Sự công nhận này cũng có ý nghĩa quan trọng đối với ngành khoa học và công nghệ của Việt Nam. Nó thể hiện sự tiến bộ và phát triển của ngành trong việc đảm bảo chất lượng và tính hợp chuẩn của các sản phẩm, dịch vụ. Đây là minh chứng cho thấy Việt Nam đang từng bước xây dựng và hoàn thiện hệ thống kiểm định chất lượng, đồng thời nâng cao vị thế của mình trong khu vực và thế giới.

Khách hàng và đối tác của UDA Certification có thể yên tâm hơn khi hợp tác, biết rằng các sản phẩm và dịch vụ được cung cấp đều đáp ứng các tiêu chuẩn và quy định chặt chẽ. Điều này không chỉ tạo ra lợi thế cạnh tranh cho UDA Certification mà còn góp phần thúc đẩy sự phát triển bền vững của ngành công nghiệp liên quan.

Trong thời đại ngày nay, khi chất lượng và tính hợp chuẩn là những yếu tố quan trọng quyết định sự thành công của một doanh nghiệp, sự công nhận của UDA Certification là một dấu hiệu tích cực. UDA Certification sẽ tiếp tục duy trì và nâng cao chất lượng dịch vụ, đóng góp vào sự phát triển của ngành khoa học và công nghệ Việt Nam trong tương lai.

Thông tin liên hệ:
- Tháp Đông - Chung cư Học viện Quốc Phòng, P. Xuân La, Q. Tây Hồ, Hà Nội
- 02 G6, Đường N4, Khu thương mại Dịch vụ Phú Mỹ, Phường Bình Dương, TP. HCM
- Hotline: +84 (0) 28 2228 9001
- Đường dây kiểm tra IAF: https://www.iafcertsearch.org/certification-body/e0ec93f7-e7da-5dd1-a9f0-2011e3dd9de6
- BOA Việt Nam: https://www.boa.gov.vn/en/uda-certification-company-limited
""",
    },
    {
        "title": "[Tin tức] Chương trình đào tạo hệ thống Quản Lý Chất Lượng ISO 9001:2015",
        "category": "tin_tuc",
        "date": "2024-05-08",
        "url": "https://www.udacert.vn/nd.jsp?id=63",
        "content": """Chương trình đào tạo hệ thống Quản Lý Chất Lượng ISO 9001
Ngày đăng: 2024-05-08 | Nguồn: udacert.vn/nd.jsp?id=63

ISO 9001:2015 cung cấp kiến thức cần thiết đối với tất cả cán bộ quản lý, dù ở bất kỳ vị trí nào trong doanh nghiệp. Hệ thống quản lý tiêu chuẩn ISO 9001 cốt lõi là làm đúng, làm nhanh theo quy trình được thiết sẵn, tạo tiền đề cho vận hành tư duy đột phá, từ đó tạo nên sự thay đổi khác biệt. Cách tiếp cận hệ thống Chất lượng, giảm thiểu rủi ro là cách tiếp cận tối ưu trong điều hành.

MỤC TIÊU KHÓA HỌC:
- Cung cấp kiến thức thực tế để xây dựng hệ thống quản lý tích hợp các Tiêu chuẩn ISO 9001:2015
- Thiết lập, vận hành tích hợp các quy trình tác nghiệp theo tiêu chuẩn Chất lượng
- Đây là năng lực nhất thiết phải có của một CBQL cấp trung và là căn cứ để bổ nhiệm Trưởng – Phó phòng ban trong công ty
- Có lợi thế trong tìm kiếm việc làm khi tốt nghiệp ra trường
- Nhằm điều hành kết nối các nguồn lực theo Tiêu chuẩn Chất lượng – Môi trường – An toàn với Chi phí thấp nhất
- Hiểu được các thay đổi cập nhật của tiêu chuẩn phiên bản mới so với phiên bản cũ và phương pháp xây dựng
- Nắm vững cách thức xây dựng / vận hành / kiểm soát / cải tiến Hệ Thống Quản Lý tích hợp theo ISO 9001:2015
- Tăng cường kiến thức đánh giá nội bộ theo tiêu chuẩn ISO 9001:2015

LỢI ÍCH CỦA KHÓA HỌC:
- Học xong áp dụng vào thực tế làm việc ngay
- Điều hành theo nguyên tắc LÀM ĐÚNG NGAY TỪ ĐẦU
- Tạo kỹ năng quản lý một cách chuyên nghiệp
- Học viên đủ năng lực thiết lập xây dựng tích hợp hệ thống các chuẩn để điều hành
- Được chuyên gia tư vấn miễn phí sau khi kết thúc khóa học

ĐỐI TƯỢNG HỌC:
- Các Trưởng/Phó phòng, Các cấp quản lý
- Nhân viên Ban ISO
- Đánh giá viên nội bộ hệ thống quản lý
- Tất cả các thành viên tham gia thiết lập và duy trì hệ thống quản lý tại Công ty
- Sinh viên các năm cuối, tân cử nhân

NỘI DUNG KHÓA HỌC ISO 9001:2015 gồm 3 chuyên đề:

Chuyên đề 1: KHÁI QUÁT CHUNG VỀ ISO 9001:2015
- Giới thiệu về ISO 9001 là gì? Phạm vi
- Lịch sử hình thành ISO 9001
- Mô hình cơ cấu quản lý
- Các nguyên tắc quản lý chất lượng
- Một số từ vựng liên quan đến ISO 9001
- Tiếp cận một số vấn đề rủi ro về hệ thống quản lý chất lượng
- Các nguyên tắc trong đánh giá nội bộ hệ thống quản lý

Chuyên đề 2: TÌM HIỂU VÀ PHÂN TÍCH CÁC YÊU CẦU CỦA HTQLCL THEO ISO 9001:2015
- Bối cảnh của tổ chức
- Sự lãnh đạo: Cam kết, chất lượng, khách hàng được lên hàng đầu
- Hỗ trợ
- Hoạch định hệ thống quản lý: Xác định rõ mục tiêu; phân tích những rủi ro trong quản lý hệ thống
- Điều hành: Quản lý kiểm soát quá trình

Chuyên đề 3: TRIỂN KHAI ĐÁNH GIÁ NỘI BỘ ISO 9001:2015
- Năng lực và đánh giá năng lực của chuyên gia đánh giá
- Quản lý chương trình đánh giá: Mục tiêu; thiết lập chương trình; lựa chọn đoàn đánh giá
- Kiểm tra và giải đáp thắc mắc

Lịch học: Online (tối 2-4-6 hàng tuần, 19h30-20h30, 06 buổi) | Offline (Chủ nhật, 09h30-10h30, 03 buổi)
""",
    },
    {
        "title": "[FAQ] Chứng nhận ISO có giá trị trong bao lâu? Hàng năm có cần xét duyệt không?",
        "category": "faq",
        "date": "2022-07-29",
        "url": "https://www.udacert.vn/nd.jsp?id=13",
        "content": """Câu hỏi thường gặp: Sau khi nhận được giấy chứng nhận ISO, giấy chứng nhận có giá trị trong bao lâu? Mỗi năm có cần xét duyệt không?
Ngày đăng: 2022-07-29 | Nguồn: udacert.vn/nd.jsp?id=13

Trả lời: Sau khi có được chứng chỉ ISO, chứng chỉ có giá trị trong 3 năm và cần thực hiện ít nhất một lần đánh giá tại chỗ mỗi năm để duy trì chứng chỉ có giá trị.

Tóm tắt:
- Thời hạn chứng nhận: 3 năm
- Yêu cầu duy trì: ít nhất 1 lần đánh giá giám sát tại chỗ mỗi năm
- Sau 3 năm: cần thực hiện đánh giá tái chứng nhận
""",
    },
    {
        "title": "[FAQ] Cách kiểm tra tính xác thực và hợp lệ của chứng chỉ ISO",
        "category": "faq",
        "date": "2022-07-29",
        "url": "https://www.udacert.vn/nd.jsp?id=12",
        "content": """Câu hỏi thường gặp: Sau khi nhận được chứng chỉ ISO, làm thế nào để kiểm tra tính xác thực và tính hợp lệ của chứng chỉ?
Ngày đăng: 2022-07-29 | Nguồn: udacert.vn/nd.jsp?id=12

Trả lời: Có thể kiểm tra chứng nhận theo các cách sau:
1. Truy cập website UDACERT (udacert.vn hoặc udacert.com), chọn "truy vấn chứng nhận" để truy vấn
2. Đăng nhập vào mặt bằng dịch vụ công thông tin công nhận chứng nhận toàn quốc để tiến hành truy vấn
3. Tra cứu trên hệ thống IAF: https://www.iafcertsearch.org/
4. Xác minh qua trang BoA Việt Nam: https://www.boa.gov.vn/

Tóm tắt cách tra cứu:
- Website UDACERT: udacert.vn → Tra cứu chứng chỉ
- IAFcertsearch.org: hệ thống tra cứu chứng nhận quốc tế IAF
- BOA (Cục Kiểm định Quốc gia): boa.gov.vn
""",
    },
    {
        "title": "[FAQ] Hệ thống ISO cần hoạt động bao lâu trước khi xin chứng nhận?",
        "category": "faq",
        "date": "2022-07-29",
        "url": "https://www.udacert.vn/nd.jsp?id=11",
        "content": """Câu hỏi thường gặp: Hệ thống ISO cần hoạt động bao lâu trước khi xin chứng nhận?
Ngày đăng: 2022-07-29 | Nguồn: udacert.vn/nd.jsp?id=11

Trả lời: Trước khi xin chứng nhận, hệ thống cần vận hành ít nhất ba tháng trở lên.

Giải thích:
- Yêu cầu tối thiểu: 3 tháng vận hành hệ thống quản lý
- Lý do: Cần có đủ bằng chứng (hồ sơ, biên bản) về việc hệ thống đã được triển khai và vận hành thực tế
- Trong 3 tháng đó cần có: chính sách chất lượng, mục tiêu, quy trình, đánh giá nội bộ và ít nhất 1 lần xem xét của lãnh đạo
""",
    },
]


def main():
    from database import SessionLocal
    from models.content import KnowledgeDocument
    from services.rag_service import add_document

    db = SessionLocal()
    ok = 0
    skip = 0
    fail = 0

    print(f"\n{'='*60}")
    print(f" SEED TIN TỨC UDACERT ({len(NEWS)} bài viết)")
    print(f"{'='*60}")

    try:
        for article in NEWS:
            print(f"\n→ {article['title'][:60]}...")

            # Check if already exists
            existing = db.query(KnowledgeDocument).filter(
                KnowledgeDocument.title == article["title"]
            ).first()
            if existing:
                print(f"  ⏭ Đã tồn tại (ID {existing.id}), bỏ qua")
                skip += 1
                continue

            try:
                text = article["content"].strip()
                print(f"  ✓ {len(text)} ký tự", end=" ", flush=True)

                # Cap to 8000 chars
                if len(text) > 8000:
                    text = text[:8000] + "\n...[nội dung bị cắt bớt]"

                # Save to DB
                doc = KnowledgeDocument(
                    title=article["title"],
                    category=article["category"],
                    content=text,
                    source_id=1,
                    is_embedded=0,
                )
                db.add(doc)
                db.flush()

                # Embed to ChromaDB (best-effort)
                try:
                    add_document(
                        doc_id=str(doc.id),
                        content=text,
                        metadata={
                            "title": article["title"],
                            "category": article["category"],
                            "source": article["url"],
                            "date": article["date"],
                        },
                    )
                    doc.is_embedded = 1
                    print("→ embedded ✓")
                except Exception as e:
                    print(f"→ embed warning: {e}")

                db.commit()
                db.refresh(doc)
                print(f"  ✅ Đã lưu ID={doc.id}")
                ok += 1

            except Exception as e:
                db.rollback()
                print(f"\n  ❌ Lỗi: {e}")
                fail += 1

    finally:
        db.close()

    print(f"\n{'='*60}")
    print(f" KẾT QUẢ: ✅ {ok} thành công | ⏭ {skip} bỏ qua | ❌ {fail} lỗi")
    print(f"{'='*60}\n")


if __name__ == "__main__":
    main()
