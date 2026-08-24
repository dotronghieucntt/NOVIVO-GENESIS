"""
Seed script — nhập toàn bộ thông tin từ https://www.udacert.vn/ vào ChromaDB.
Chạy: python seed_rag_udacert.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))

from services.rag_service import add_document

# ─────────────────────────────────────────────────────────────────────────────
# Dữ liệu được thu thập từ https://www.udacert.vn/
# ─────────────────────────────────────────────────────────────────────────────

documents = [

    # ── 1. Giới thiệu tổng quan ──────────────────────────────────────────────
    {
        "id": "udacert_gioi_thieu",
        "content": """UDA CERTIFICATION — GIỚI THIỆU CÔNG TY

Chứng nhận UDA là cơ quan chứng nhận bên thứ ba toàn diện, độc lập, khách quan và chuyên nghiệp.
Công ty cung cấp nhiều dịch vụ chứng nhận hàng đầu trên thế giới.

UDA là một trong những tổ chức dịch vụ bên thứ ba đầu tiên tiến hành kiểm tra, phát hiện và chứng nhận tại Việt Nam.
UDA được chứng nhận có bốn công ty con, năm bộ phận kinh doanh toàn diện, một phòng thí nghiệm trung tâm độc lập,
tám chi nhánh và hơn 100 nhân viên.

UDA đã được BOA — Cục Chứng nhận Quốc gia của Bộ Khoa học và Công nghệ Việt Nam phê duyệt
(Số phê duyệt: VICAS-088), đồng thời được Liên minh Công nhận Quốc tế và Cơ quan Chứng nhận
Đánh giá Sự phù hợp của Hoa Kỳ (BOA và NCA) công nhận.
Công ty có trụ sở tại Châu Á và phục vụ trên toàn thế giới.

Thành lập: 2018
Diện tích: 4.000 m²
Khách hàng: 8.000+
Kỹ thuật viên: 280+

Số phê duyệt:
- VICAS 088-QMS (ISO 9001)
- VICAS 088-EMS (ISO 14001)
- VICAS 088-OHSMS (ISO 45001)
- VICAS 088-GHG (Khí nhà kính)

Các công nhận quốc tế:
- CASCALE (FEM)
- ASI (FSC)
- IATF 16949
- APSCA (BSCI)
- IAF (xem tại: https://www.iafcertsearch.org/certification-body/e0ec93f7-e7da-5dd1-a9f0-2011e3dd9de6)
- BOA Việt Nam (https://www.boa.gov.vn/en/uda-certification-company-limited)
""",
        "metadata": {"source": "udacert.vn", "category": "gioi_thieu", "url": "https://www.udacert.vn/col.jsp?id=101"}
    },

    # ── 2. Tầm nhìn & Giá trị cốt lõi ──────────────────────────────────────
    {
        "id": "udacert_tam_nhin",
        "content": """UDA CERTIFICATION — TẦM NHÌN, SỨ MỆNH & GIÁ TRỊ CỐT LÕI

Chính sách chất lượng:
"Thông số kỹ thuật công bằng, kỹ thuật tinh tế, tính toàn vẹn và hiệu quả, đổi mới xuất sắc"

Tinh thần doanh nghiệp:
"Tiêu chuẩn tiêu chuẩn cho các doanh nghiệp hạng nhất là linh hồn của quản lý."

Tầm nhìn doanh nghiệp:
"Lấy trách nhiệm thắng lòng tin, lấy lòng tin thắng thị trường, lấy thị trường thắng phát triển."

Sứ mệnh:
Thúc đẩy sản xuất Việt Nam chuyển sang sáng tạo Việt Nam, tốc độ Việt Nam chuyển sang chất lượng Việt Nam,
sản phẩm Việt Nam chuyển sang thương hiệu Việt Nam.

Mục tiêu:
UDA cam kết thúc đẩy nền kinh tế đạt được sự phát triển chất lượng cao. Cung cấp dịch vụ kỹ thuật tổng hợp
chứng nhận một cửa cho các doanh nghiệp, hình thành cơ chế lâu dài để quảng bá và sao chép tiêu chuẩn.
""",
        "metadata": {"source": "udacert.vn", "category": "tam_nhin", "url": "https://www.udacert.vn/col.jsp?id=101"}
    },

    # ── 3. Lịch sử phát triển ───────────────────────────────────────────────
    {
        "id": "udacert_lich_su",
        "content": """UDA CERTIFICATION — LỊCH SỬ PHÁT TRIỂN

Tháng 3/2018: Đăng ký thành lập Công ty UDA China với số vốn đăng ký 50 triệu nhân dân tệ.

Tháng 9/2022: Được CNCA chấp thuận (Số phê duyệt: CNCA-R-2023-1253) — đủ điều kiện cho:
  - Hệ thống quản lý chất lượng QMS
  - Hệ thống quản lý môi trường EMS
  - Hệ thống quản lý an toàn và sức khỏe nghề nghiệp OHSMS

Tháng 2/2024: Đầu tư 20 tỷ VND xây dựng Công ty UDA Việt Nam.

Tháng 9/2024: Được BOA (Cơ quan Chứng nhận Quốc gia Việt Nam) chấp thuận:
  - VICAS 088-QMS, VICAS 088-EMS, VICAS 088-OHSMS, VICAS 088-GHG

Tháng 12/2024: Được CASCALE công nhận — Đạt trình độ FEM.

Tháng 2/2025: Được ASI công nhận — Đạt trình độ FSC.

Tháng 6/2025: Được IATF công nhận — Đạt trình độ IATF 16949.

Tháng 12/2025: Được APSCA công nhận — Đạt trình độ BSCI.
""",
        "metadata": {"source": "udacert.vn", "category": "lich_su", "url": "https://www.udacert.vn/col.jsp?id=101"}
    },

    # ── 4. ISO 9001:2015 — Hệ thống quản lý chất lượng ─────────────────────
    {
        "id": "udacert_iso9001",
        "content": """DỊCH VỤ CHỨNG NHẬN — ISO 9001:2015 HỆ THỐNG QUẢN LÝ CHẤT LƯỢNG

ISO 9001 là tiêu chuẩn quốc tế về hệ thống quản lý chất lượng do Tổ chức Tiêu chuẩn hóa Quốc tế (ISO/TC176)
ban hành, kết hợp 8 nguyên tắc quản lý chất lượng:
1. Lấy khách hàng làm trung tâm
2. Vai trò lãnh đạo
3. Sự tham gia của toàn dân
4. Phương pháp quá trình
5. Phương pháp tiếp cận hệ thống quản lý
6. Cải tiến liên tục
7. Phương pháp ra quyết định dựa trên thực tế
8. Quan hệ nhà cung cấp cùng có lợi

ISO 9001:2015 áp dụng phương pháp PDCA (Plan → Do → Check → Act), giới thiệu tư duy rủi ro,
tập trung vào hiệu suất hoạt động của tổ chức.

Cơ sở chứng nhận:
- GB/T 19001-2016 Yêu cầu hệ thống quản lý chất lượng
- GB/T 19004 Phương pháp quản lý chất lượng thành công liên tục
- GB/T 19010 Quy tắc ứng xử về quản lý chất lượng và sự hài lòng khách hàng
- GB/T 19012 Hướng dẫn tổ chức xử lý khiếu nại
- GB/T 19015 Hướng dẫn chương trình chất lượng

Lợi ích chứng nhận ISO 9001:
- Kết nối với thông lệ quản lý tiên tiến quốc tế, hội nhập kinh tế và thương mại quốc tế
- Tăng cường sự ổn định của quản lý chất lượng và đảm bảo tính nhất quán của chất lượng sản phẩm
- Tối ưu hóa chi phí chất lượng, giảm tổn thất chất lượng, nâng cao hiệu quả kinh tế
- Tăng cường năng lực cạnh tranh, nâng cao thị phần
- Tăng cường sự hài lòng của khách hàng
- Quy phạm quản lý nội bộ, nâng cao ý thức chất lượng toàn nhân viên
- Nâng cao tố chất tổng hợp và trình độ tổng thể của doanh nghiệp

Quy trình chứng nhận UDA:
Nộp đơn → Xem xét hồ sơ → Lập kế hoạch đánh giá → Đánh giá giai đoạn 1 → Đánh giá giai đoạn 2
→ Khắc phục không phù hợp → Cấp chứng chỉ → Giám sát hàng năm → Tái chứng nhận (3 năm/lần)
""",
        "metadata": {"source": "udacert.vn", "category": "dich_vu", "iso_standard": "ISO 9001", "url": "https://www.udacert.vn/col.jsp?id=107"}
    },

    # ── 5. ISO 14001:2015 — Hệ thống quản lý môi trường ────────────────────
    {
        "id": "udacert_iso14001",
        "content": """DỊCH VỤ CHỨNG NHẬN — ISO 14001:2015 HỆ THỐNG QUẢN LÝ MÔI TRƯỜNG

ISO 14001 là tiêu chuẩn quốc tế về hệ thống quản lý môi trường do Tổ chức Tiêu chuẩn hóa Quốc tế (ISO) ban hành.
Đây là công cụ hiệu quả để tạo ra các doanh nghiệp xanh, giúp doanh nghiệp cải thiện nỗ lực quản lý môi trường
liên tục và phát triển bền vững.

ISO 14001 áp dụng cho bất kỳ tổ chức nào muốn thiết lập hệ thống quản lý môi trường, không giới hạn quy mô hay ngành.

Cơ sở chứng nhận:
- GB/T 24001-2016 Yêu cầu hệ thống quản lý môi trường
- GB/T 24004 Hướng dẫn chung về nguyên tắc và kỹ thuật hệ thống quản lý môi trường
- ISO 14006 Hướng dẫn kết hợp thiết kế sinh thái
- GB/T 24031 Hướng dẫn đánh giá quản lý môi trường
- GB/T 24044 Yêu cầu và hướng dẫn đánh giá vòng đời
- GB/T 19011 Hướng dẫn đánh giá hệ thống quản lý
- ISO 31000 Quản lý rủi ro
- GB/T 23331 Yêu cầu hệ thống quản lý năng lượng

Lợi ích chứng nhận ISO 14001:
- Tăng cường quản lý, giảm chi phí, phòng chống ô nhiễm, tiết kiệm năng lượng và tài nguyên
- Giảm tai nạn trách nhiệm môi trường và chi phí liên quan
- Nâng cao nhận thức về môi trường của toàn nhân viên
- Cải thiện hình ảnh doanh nghiệp, tăng thị phần
- Vượt qua rào cản thương mại quốc tế về môi trường
- Thiết lập lợi thế cạnh tranh trong xuất khẩu quốc tế
""",
        "metadata": {"source": "udacert.vn", "category": "dich_vu", "iso_standard": "ISO 14001", "url": "https://www.udacert.vn/col.jsp?id=108"}
    },

    # ── 6. ISO 45001:2018 — Hệ thống quản lý an toàn sức khỏe nghề nghiệp ──
    {
        "id": "udacert_iso45001",
        "content": """DỊCH VỤ CHỨNG NHẬN — ISO 45001:2018 HỆ THỐNG QUẢN LÝ AN TOÀN VÀ SỨC KHỎE NGHỀ NGHIỆP (OH&S)

ISO 45001 là tiêu chuẩn quốc tế thay thế OHSAS 18001, được Tổ chức Tiêu chuẩn hóa Quốc tế (ISO) ban hành
để giúp các tổ chức đảm bảo sức khỏe và an toàn cho người lao động.

ISO 45001 sử dụng khung cấp cao nhất SL (High Level Structure), tương thích tích hợp với:
- ISO 9001:2015 (Quản lý chất lượng)
- ISO 14001:2015 (Quản lý môi trường)

Các khía cạnh chính của ISO 45001:
1. Môi trường tổ chức — xác định bên liên quan và yêu cầu OHS của họ
2. Lãnh đạo OHS — cam kết của quản lý cấp cao trong OHSMS
3. Tham gia và tư vấn — nhân viên tham gia vào quyết định OHS
4. Phương pháp tiếp cận dựa trên rủi ro — xác định và kiểm soát rủi ro OHSMS
5. Quản lý thuê ngoài — kiểm soát rủi ro nhà cung cấp và nhà thầu

Cơ sở chứng nhận:
- GB/T 45001-2020 Yêu cầu và hướng dẫn sử dụng hệ thống quản lý OH&S
- GB/T 19011 Hướng dẫn đánh giá hệ thống quản lý

Lợi ích chứng nhận ISO 45001:
- Nâng cao khả năng tồn tại của tổ chức thông qua phòng ngừa rủi ro chủ động
- Tăng cường tuân thủ pháp luật và các quy định
- Giảm tổn thương mại, tai nạn lao động và bệnh nghề nghiệp
- Thể hiện trách nhiệm thương hiệu về an toàn và sức khỏe
- Cải tiến liên tục văn hóa an toàn trong tổ chức
- Giảm chi phí bảo hiểm và bồi thường lao động
""",
        "metadata": {"source": "udacert.vn", "category": "dich_vu", "iso_standard": "ISO 45001", "url": "https://www.udacert.vn/col.jsp?id=109"}
    },

    # ── 7. ISO 27001 — Hệ thống quản lý an ninh thông tin ───────────────────
    {
        "id": "udacert_iso27001",
        "content": """DỊCH VỤ CHỨNG NHẬN — ISO 27001 HỆ THỐNG QUẢN LÝ AN NINH THÔNG TIN

ISO 27001 là tiêu chuẩn quốc tế về hệ thống quản lý an ninh thông tin (ISMS), được chấp nhận và công nhận
rộng rãi trên toàn cầu. Đây là giải pháp tổng thể về an ninh thông tin quốc tế hiện nay.

ISO 27001 giúp các tổ chức xác định, quản lý và giảm thiểu các rủi ro thông tin bao gồm:
hệ thống bị tê liệt, hack, nhiễm virus, viết lại trang web, mất dữ liệu khách hàng, rò rỉ dữ liệu nội bộ.

Tiêu chuẩn lấy đánh giá rủi ro tổ chức làm nền tảng, áp dụng:
- Phương pháp tiếp cận quy trình PDCA
- Các biện pháp kiểm soát an ninh thông tin trong SOA

ISO 27001 có thể áp dụng cho mọi doanh nghiệp, không giới hạn địa lý, loại hình ngành hay quy mô công ty.

Ứng dụng phổ biến: công ty công nghệ, ngân hàng, bảo hiểm, y tế, chính phủ, thương mại điện tử,
bất kỳ tổ chức nào xử lý dữ liệu nhạy cảm.
""",
        "metadata": {"source": "udacert.vn", "category": "dich_vu", "iso_standard": "ISO 27001", "url": "https://www.udacert.vn/col.jsp?id=110"}
    },

    # ── 8. ISO 22000 & HACCP — An toàn thực phẩm ────────────────────────────
    {
        "id": "udacert_iso22000_haccp",
        "content": """DỊCH VỤ CHỨNG NHẬN — ISO 22000:2018 VÀ HACCP HỆ THỐNG QUẢN LÝ AN TOÀN THỰC PHẨM

ISO 22000:2018 — Hệ thống quản lý an toàn thực phẩm:
ISO 22000:2018 áp dụng các nguyên tắc HACCP, áp dụng cho tất cả các tổ chức trong chuỗi thực phẩm.
Tiêu chuẩn này kết hợp sự năng động của kế hoạch HACCP và các điều kiện tiên quyết của nó.
Giúp tổ chức cung cấp ổn định sản phẩm và dịch vụ an toàn thực phẩm, đáp ứng yêu cầu pháp lý.

HACCP — Phân tích mối nguy và điểm kiểm soát quan trọng:
HACCP (Hazard Analysis Critical Control Point) xuất phát từ chương trình NASA thập niên 60,
được FAO, WHO và FDA quảng bá, là hệ thống an toàn thực phẩm được quốc tế công nhận.

7 Nguyên tắc cơ bản của HACCP:
1. Phân tích nguy cơ
2. Xác định các điểm kiểm soát quan trọng (CCP)
3. Xây dựng giới hạn then chốt
4. Thiết lập hệ thống giám sát tại các CCP
5. Xác định hành động khắc phục khi CCP vượt kiểm soát
6. Thiết lập thủ tục chứng nhận hiệu quả HACCP
7. Xây dựng hồ sơ và tài liệu đầy đủ

Đối tượng áp dụng: nhà sản xuất thực phẩm, nông sản, nhà hàng, chuỗi cung ứng thực phẩm,
bất kỳ tổ chức nào muốn đảm bảo an toàn thực phẩm từ sản xuất đến tiêu thụ.
""",
        "metadata": {"source": "udacert.vn", "category": "dich_vu", "iso_standard": "ISO 22000 / HACCP", "url": "https://www.udacert.vn/col.jsp?id=110"}
    },

    # ── 9. FAQ — Câu hỏi thường gặp ─────────────────────────────────────────
    {
        "id": "udacert_faq",
        "content": """UDA CERTIFICATION — CÂU HỎI THƯỜNG GẶP (FAQ)

Câu hỏi 1: Sau khi nhận được giấy chứng nhận, giấy chứng nhận có giá trị trong bao lâu?
Trả lời: Chứng chỉ có giá trị trong 3 năm. Mỗi năm cần thực hiện ít nhất một lần đánh giá
tại chỗ (đánh giá giám sát) để duy trì chứng chỉ có giá trị.

Câu hỏi 2: Sau khi nhận chứng chỉ, làm thế nào để kiểm tra tính xác thực và hợp lệ?
Trả lời: Truy cập trang web UDA (http://udacert.com) → Chọn "Truy vấn chứng nhận" để tra cứu.
Ngoài ra có thể đăng nhập vào mặt bằng dịch vụ công thông tin công nhận chứng nhận.

Câu hỏi 3: Hệ thống cần hoạt động bao lâu trước khi xin chứng nhận?
Trả lời: Trước khi xin chứng nhận, hệ thống cần vận hành ít nhất 3 tháng trở lên.

Câu hỏi 4: Quy trình chứng nhận diễn ra như thế nào?
Trả lời: Nộp đơn → Xem xét hồ sơ → Lập kế hoạch đánh giá → Đánh giá giai đoạn 1 (xem xét tài liệu)
→ Đánh giá giai đoạn 2 (đánh giá tại chỗ) → Khắc phục không phù hợp → Cấp chứng chỉ
→ Đánh giá giám sát hàng năm → Tái chứng nhận sau 3 năm.
""",
        "metadata": {"source": "udacert.vn", "category": "faq", "url": "https://www.udacert.vn/col.jsp?id=106"}
    },

    # ── 10. Thông tin liên hệ & địa chỉ ─────────────────────────────────────
    {
        "id": "udacert_lien_he",
        "content": """UDA CERTIFICATION — THÔNG TIN LIÊN HỆ VÀ ĐỊA CHỈ

Tên công ty: UDA Certification Company Limited (United Developed Assured)
Website: https://www.udacert.vn
Website tiếng Anh: https://www.udacert.com
Facebook: https://www.facebook.com/udacert
YouTube: http://www.youtube.com/@Udacert
TikTok: https://www.tiktok.com/@uda_cert
LinkedIn: https://www.linkedin.com/company/udacert
Zalo: http://zalo.me/991595793033536121

Văn phòng Việt Nam:
1. Tháp Đông, Chung cư Học viện Quốc Phòng, P. Xuân La, Q. Tây Hồ, Hà Nội
2. 02 G6, Đường N4, Khu thương mại Dịch vụ Phú Mỹ, Phường Bình Dương, TP. Hồ Chí Minh
   Hotline TP.HCM: +84 (0) 28 2228 9001

Văn phòng Trung Quốc:
1. Số 9-1-1102, Jundi New World, Số 3 Đường Weihua, Khu công nghiệp Tô Châu, Tô Châu, Giang Tô
2. Phòng 1816, Tòa nhà 4, Qidi Xiexin, Số 333 Đại lộ Longfei, Phố Long Thành, Quận Longgang, Thâm Quyến

Văn phòng Đông Nam Á:
- Thái Lan: Số 246/3-18, Làng 3, Đường Bowen, Huyện Banbang, Tỉnh Chonburi
- Campuchia: Số 63, Đường A4, Đường Trapaing Snao, Quận Prek Pnov, Phnom Penh
""",
        "metadata": {"source": "udacert.vn", "category": "lien_he", "url": "https://www.udacert.vn/"}
    },

    # ── 11. Tin tức nổi bật ──────────────────────────────────────────────────
    {
        "id": "udacert_tin_tuc",
        "content": """UDA CERTIFICATION — TIN TỨC & BÀI VIẾT NỔI BẬT

1. An ninh thông tin (2026-02-16):
Tránh những hậu quả của việc vi phạm an ninh thông tin và các cuộc tấn công mạng.
72% các tổ chức lớn của Vương quốc Anh báo cáo về sự gia tăng các vụ vi phạm, tăng 68% so với 2018.
ISO 27001 là giải pháp phòng ngừa hiệu quả nhất.

2. ISO 45001 (2025-12-06):
10 lợi ích của ISO 45001 đối với doanh nghiệp. ISO 45001 là tiêu chuẩn quốc tế về sức khỏe
và an toàn nghề nghiệp, giúp doanh nghiệp đánh giá xem có nên đầu tư hay không.

3. Khí nhà kính GHG (2025-10-10):
Phát thải khí nhà kính GHG — Lời kêu gọi hành động vì tương lai bền vững.
GHG là việc giải phóng các khí vào khí quyển góp phần gây hiệu ứng nhà kính và nóng lên toàn cầu.

4. Thông báo (2026-01-19):
UDA đạt chứng nhận năng lực thẩm định & kiểm tra khí nhà kính (GHG).

5. ISO 13485 (2025-07-15):
Cải thiện năng suất, giảm sai lỗi và tăng độ tin cậy của sản phẩm với tiêu chuẩn ISO 13485
(tiêu chuẩn hệ thống quản lý thiết bị y tế).

6. BOA (2025-07-02):
Văn phòng Công nhận chất lượng quốc gia chính thức trực thuộc Ủy ban Tiêu chuẩn Đo lường
Chất lượng Quốc gia — bước tiến mới cho hạ tầng chất lượng quốc gia.
""",
        "metadata": {"source": "udacert.vn", "category": "tin_tuc", "url": "https://www.udacert.vn/col.jsp?id=104"}
    },

    # ── 12. Lợi ích hệ thống quản lý tổng quát ─────────────────────────────
    {
        "id": "udacert_loi_ich_chung",
        "content": """UDA CERTIFICATION — LỢI ÍCH TỔNG QUÁT CỦA HỆ THỐNG QUẢN LÝ

Hệ thống quản lý được thiết kế để giúp tổ chức đạt được:
- Hiệu quả hoạt động cao hơn
- Giảm chi phí vận hành
- Giảm chất thải và loại bỏ các hoạt động không hiệu quả
- Cải thiện quản lý và kiểm soát rủi ro bên trong và bên ngoài
- Cải tiến liên tục và nâng cao sự hài lòng của khách hàng
- Tăng hiệu quả và lợi nhuận tổng thể

Lợi ích với chuỗi cung ứng và thị trường:
- Minh chứng cho sức mạnh của tổ chức với khách hàng, nhà cung cấp, nhà đầu tư, nhân viên và công chúng
- Điều kiện thiết yếu để phá vỡ các rào cản xanh (green barriers) quốc tế
- Điều kiện cần thiết cho hoạt động sản xuất, kinh doanh và trao đổi thương mại quốc tế
- Tăng khả năng tham gia đấu thầu quốc tế

UDA cung cấp dịch vụ chứng nhận một cửa tích hợp (ISO 9001 + ISO 14001 + ISO 45001)
giúp doanh nghiệp tiết kiệm thời gian, chi phí và nguồn lực đánh giá.
""",
        "metadata": {"source": "udacert.vn", "category": "loi_ich", "url": "https://www.udacert.vn/"}
    },

]


def main():
    print(f"⏳ Đang nhập {len(documents)} tài liệu vào ChromaDB...")
    for doc in documents:
        add_document(
            doc_id=doc["id"],
            content=doc["content"],
            metadata=doc["metadata"],
        )
        print(f"  ✅ {doc['id']}")
    print(f"\n🎉 Hoàn tất! Đã nhập {len(documents)} tài liệu từ udacert.vn vào thư viện RAG.")


if __name__ == "__main__":
    main()
