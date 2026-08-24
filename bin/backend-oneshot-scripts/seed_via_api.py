"""
Seed script qua HTTP API — không cần torch/sentence_transformers trực tiếp.
Backend phải đang chạy trên http://127.0.0.1:8001

Chạy: python seed_via_api.py
"""
import urllib.request
import urllib.parse
import json

BASE = "http://127.0.0.1:8001"

# ─── Bước 1: Đăng nhập lấy token ─────────────────────────────────────────────
def get_token():
    data = urllib.parse.urlencode({"username": "admin", "password": "Admin@123"}).encode()
    req = urllib.request.Request(
        f"{BASE}/api/auth/token",
        data=data,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())["access_token"]


def add_doc(token: str, title: str, category: str, content: str):
    payload = json.dumps({"title": title, "category": category, "content": content}).encode()
    req = urllib.request.Request(
        f"{BASE}/api/admin/knowledge",
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read())
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        # Có thể bị 400 nếu đã tồn tại — bỏ qua
        if e.code == 400:
            return {"skipped": True, "reason": body}
        raise


# ─── Dữ liệu thu thập từ https://www.udacert.vn/ ──────────────────────────────
DOCUMENTS = [
    {
        "title": "UDA Certification — Giới thiệu công ty",
        "category": "brand_voice",
        "content": """UDA CERTIFICATION — GIỚI THIỆU CÔNG TY

Chứng nhận UDA là cơ quan chứng nhận bên thứ ba toàn diện, độc lập, khách quan và chuyên nghiệp.
Công ty cung cấp nhiều dịch vụ chứng nhận hàng đầu trên thế giới.

UDA là một trong những tổ chức dịch vụ bên thứ ba đầu tiên tiến hành kiểm tra, phát hiện và chứng nhận tại Việt Nam.
UDA được chứng nhận có bốn công ty con, năm bộ phận kinh doanh toàn diện, một phòng thí nghiệm trung tâm độc lập,
tám chi nhánh và hơn 100 nhân viên.

UDA đã được BOA — Cục Chứng nhận Quốc gia của Bộ Khoa học và Công nghệ Việt Nam phê duyệt
(Số phê duyệt: VICAS-088). Được Liên minh Công nhận Quốc tế và Cơ quan Chứng nhận Đánh giá Sự phù hợp
của Hoa Kỳ (BOA và NCA) công nhận. Công ty có trụ sở tại Châu Á và phục vụ trên toàn thế giới.

Thống kê:
- Thành lập: 2018
- Diện tích: 4.000 m²
- Khách hàng phục vụ: 8.000+
- Kỹ thuật viên: 280+

Số phê duyệt BOA Việt Nam:
- VICAS 088-QMS (ISO 9001 — Hệ thống quản lý chất lượng)
- VICAS 088-EMS (ISO 14001 — Hệ thống quản lý môi trường)
- VICAS 088-OHSMS (ISO 45001 — An toàn sức khỏe nghề nghiệp)
- VICAS 088-GHG (Khí nhà kính)

Các công nhận quốc tế:
- CASCALE — Đạt trình độ FEM (Tháng 12/2024)
- ASI — Đạt trình độ FSC (Tháng 2/2025)
- IATF — Đạt trình độ IATF 16949 (Tháng 6/2025)
- APSCA — Đạt trình độ BSCI (Tháng 12/2025)
- IAF: https://www.iafcertsearch.org/certification-body/e0ec93f7-e7da-5dd1-a9f0-2011e3dd9de6
- BOA: https://www.boa.gov.vn/en/uda-certification-company-limited"""
    },
    {
        "title": "UDA Certification — Tầm nhìn, sứ mệnh & giá trị cốt lõi",
        "category": "brand_voice",
        "content": """UDA CERTIFICATION — TẦM NHÌN, SỨ MỆNH & GIÁ TRỊ CỐT LÕI

Chính sách chất lượng:
"Thông số kỹ thuật công bằng, kỹ thuật tinh tế, tính toàn vẹn và hiệu quả, đổi mới xuất sắc"

Tinh thần doanh nghiệp:
"Tiêu chuẩn cho các doanh nghiệp hạng nhất là linh hồn của quản lý."

Tầm nhìn doanh nghiệp:
"Lấy trách nhiệm thắng lòng tin, lấy lòng tin thắng thị trường, lấy thị trường thắng phát triển."

Sứ mệnh:
Thúc đẩy sản xuất Việt Nam chuyển sang sáng tạo Việt Nam, tốc độ Việt Nam chuyển sang chất lượng Việt Nam,
sản phẩm Việt Nam chuyển sang thương hiệu Việt Nam.

Cam kết:
UDA cam kết thúc đẩy nền kinh tế đạt được sự phát triển chất lượng cao. Cung cấp dịch vụ kỹ thuật tổng hợp
chứng nhận một cửa cho các doanh nghiệp, hình thành cơ chế lâu dài để quảng bá và sao chép tiêu chuẩn.

Website: https://www.udacert.vn"""
    },
    {
        "title": "UDA Certification — Lịch sử phát triển",
        "category": "brand_voice",
        "content": """UDA CERTIFICATION — LỊCH SỬ PHÁT TRIỂN

Tháng 3/2018: Đăng ký thành lập Công ty UDA China với vốn 50 triệu nhân dân tệ.

Tháng 9/2022: Được CNCA chấp thuận (Số: CNCA-R-2023-1253) cho QMS, EMS, OHSMS.

Tháng 2/2024: Đầu tư 20 tỷ VND xây dựng Công ty UDA Việt Nam.

Tháng 9/2024: Được BOA Việt Nam công nhận — VICAS 088 (QMS, EMS, OHSMS, GHG).

Tháng 12/2024: Được CASCALE công nhận — Đạt FEM.

Tháng 2/2025: Được ASI công nhận — Đạt FSC.

Tháng 6/2025: Được IATF công nhận — Đạt IATF 16949.

Tháng 12/2025: Được APSCA công nhận — Đạt BSCI."""
    },
    {
        "title": "Dịch vụ chứng nhận ISO 9001:2015 — Hệ thống quản lý chất lượng",
        "category": "product",
        "content": """DỊCH VỤ CHỨNG NHẬN — ISO 9001:2015 HỆ THỐNG QUẢN LÝ CHẤT LƯỢNG (QMS)

ISO 9001 là tiêu chuẩn quốc tế về hệ thống quản lý chất lượng do ISO/TC176 ban hành.

8 Nguyên tắc quản lý chất lượng:
1. Lấy khách hàng làm trung tâm
2. Vai trò lãnh đạo
3. Sự tham gia của toàn dân
4. Phương pháp quá trình
5. Phương pháp tiếp cận hệ thống quản lý
6. Cải tiến liên tục
7. Ra quyết định dựa trên thực tế
8. Quan hệ nhà cung cấp cùng có lợi

Phương pháp PDCA: Plan (Lập kế hoạch) → Do (Thực hiện) → Check (Kiểm tra) → Act (Hành động)

ISO 9001:2015 tập trung vào tư duy rủi ro, hiệu suất hoạt động và vai trò lãnh đạo.

Cơ sở chứng nhận tại UDA:
- GB/T 19001-2016 Yêu cầu hệ thống quản lý chất lượng
- GB/T 19004 Phương pháp quản lý chất lượng thành công liên tục
- GB/T 19010 Quy tắc ứng xử về sự hài lòng khách hàng
- GB/T 19012 Hướng dẫn xử lý khiếu nại
- GB/T 19015 Hướng dẫn chương trình chất lượng

Lợi ích khi đạt chứng nhận ISO 9001:
- Kết nối với thông lệ quản lý tiên tiến quốc tế, hội nhập kinh tế và thương mại
- Đảm bảo tính ổn định và nhất quán của chất lượng sản phẩm/dịch vụ
- Tối ưu hóa chi phí chất lượng, giảm tổn thất, nâng cao hiệu quả kinh tế
- Tăng năng lực cạnh tranh và thị phần
- Nâng cao sự hài lòng của khách hàng
- Quy phạm quản lý nội bộ, nâng cao ý thức chất lượng toàn nhân viên
- Vượt qua các rào cản thương mại quốc tế

Quy trình chứng nhận UDA:
Nộp đơn → Xem xét hồ sơ → Lập kế hoạch đánh giá → Đánh giá giai đoạn 1 (xem xét tài liệu)
→ Đánh giá giai đoạn 2 (đánh giá tại chỗ) → Khắc phục không phù hợp → Cấp chứng chỉ
→ Đánh giá giám sát hàng năm → Tái chứng nhận sau 3 năm

URL tham khảo: https://www.udacert.vn/col.jsp?id=107"""
    },
    {
        "title": "Dịch vụ chứng nhận ISO 14001:2015 — Hệ thống quản lý môi trường",
        "category": "product",
        "content": """DỊCH VỤ CHỨNG NHẬN — ISO 14001:2015 HỆ THỐNG QUẢN LÝ MÔI TRƯỜNG (EMS)

ISO 14001 là tiêu chuẩn quốc tế về hệ thống quản lý môi trường, là công cụ hiệu quả tạo ra doanh nghiệp xanh.
Giúp doanh nghiệp cải thiện nỗ lực quản lý môi trường liên tục và phát triển bền vững.

Áp dụng cho bất kỳ tổ chức nào muốn thiết lập hệ thống quản lý môi trường, không giới hạn quy mô hay ngành.

ISO 14001 yêu cầu tổ chức đạt được các mục tiêu:
- Bảo vệ môi trường
- Ngăn ngừa ô nhiễm
- Cải tiến liên tục và phát triển bền vững
- Chứng minh sự phù hợp với thế giới bên ngoài

Cơ sở chứng nhận:
- GB/T 24001-2016 Yêu cầu hệ thống quản lý môi trường
- GB/T 24004 Hướng dẫn nguyên tắc và kỹ thuật môi trường
- ISO 14006 Hướng dẫn kết hợp thiết kế sinh thái
- GB/T 24031 Hướng dẫn đánh giá quản lý môi trường
- ISO 31000 Quản lý rủi ro

Lợi ích:
- Tăng cường quản lý, giảm chi phí, phòng chống ô nhiễm, tiết kiệm năng lượng và tài nguyên
- Giảm tai nạn trách nhiệm môi trường và chi phí liên quan
- Nâng cao nhận thức về môi trường của toàn nhân viên
- Cải thiện hình ảnh doanh nghiệp, mở rộng thị phần
- Vượt rào cản xanh (green barriers) trong thương mại quốc tế
- Thiết lập lợi thế cạnh tranh trong xuất khẩu quốc tế

URL tham khảo: https://www.udacert.vn/col.jsp?id=108"""
    },
    {
        "title": "Dịch vụ chứng nhận ISO 45001:2018 — Hệ thống quản lý an toàn và sức khỏe nghề nghiệp",
        "category": "product",
        "content": """DỊCH VỤ CHỨNG NHẬN — ISO 45001:2018 HỆ THỐNG QUẢN LÝ AN TOÀN VÀ SỨC KHỎE NGHỀ NGHIỆP (OH&SMS)

ISO 45001 thay thế OHSAS 18001, được ISO ban hành để đảm bảo sức khỏe và an toàn cho người lao động.
Sử dụng khung cấp cao nhất SL (High Level Structure), dễ tích hợp với ISO 9001 và ISO 14001.

5 Khía cạnh chính của ISO 45001:
1. Môi trường tổ chức — xác định bên liên quan và yêu cầu OHS
2. Lãnh đạo OHS — quản lý cấp cao tham gia trực tiếp OHSMS, kết hợp OHS vào kế hoạch chiến lược
3. Tham gia và tư vấn — nhân viên tham gia và đề xuất cải tiến không sợ trả thù
4. Phương pháp tiếp cận dựa trên rủi ro — xác định, đánh giá và kiểm soát rủi ro OHSMS
5. Quản lý thuê ngoài — kiểm soát rủi ro nhà cung cấp và nhà thầu

Cơ sở chứng nhận:
- GB/T 45001-2020 Yêu cầu và hướng dẫn OH&S
- GB/T 19011 Hướng dẫn đánh giá hệ thống quản lý

Lợi ích ISO 45001:
- Giảm thương tích và bệnh tật tại nơi làm việc
- Nâng cao khả năng tồn tại qua phòng ngừa rủi ro chủ động
- Tăng tuân thủ pháp luật, giảm bồi thường lao động
- Thể hiện trách nhiệm thương hiệu về an toàn và sức khỏe
- Cải tiến liên tục văn hóa an toàn lao động
- Phù hợp với yêu cầu chuỗi cung ứng toàn cầu

URL tham khảo: https://www.udacert.vn/col.jsp?id=109"""
    },
    {
        "title": "Dịch vụ chứng nhận ISO 27001 — Hệ thống quản lý an ninh thông tin",
        "category": "product",
        "content": """DỊCH VỤ CHỨNG NHẬN — ISO 27001 HỆ THỐNG QUẢN LÝ AN NINH THÔNG TIN (ISMS)

ISO 27001 là tiêu chuẩn quốc tế về an ninh thông tin, được chấp nhận và công nhận rộng rãi toàn cầu.
Giải pháp tổng thể giúp tổ chức xác định, quản lý và giảm thiểu rủi ro thông tin.

Áp dụng cho các rủi ro: hệ thống bị tê liệt, hack, nhiễm virus, viết lại trang web,
mất dữ liệu khách hàng, rò rỉ dữ liệu nội bộ.

Phương pháp tiếp cận:
- Đánh giá rủi ro tổ chức làm nền tảng
- Phương pháp PDCA
- Biện pháp kiểm soát an ninh thông tin trong SOA (Statement of Applicability)

Đặc điểm: quản lý an ninh thông tin động, có hệ thống, có sự tham gia toàn nhân viên,
thể chế hóa và chủ yếu là phòng ngừa.

Áp dụng rộng rãi: công ty công nghệ, ngân hàng, bảo hiểm, y tế, chính phủ, thương mại điện tử,
bất kỳ tổ chức nào xử lý dữ liệu nhạy cảm — không giới hạn địa lý, loại hình và quy mô.

URL tham khảo: https://www.udacert.vn/col.jsp?id=110"""
    },
    {
        "title": "Dịch vụ chứng nhận ISO 22000:2018 và HACCP — An toàn thực phẩm",
        "category": "product",
        "content": """DỊCH VỤ CHỨNG NHẬN — ISO 22000:2018 VÀ HACCP HỆ THỐNG QUẢN LÝ AN TOÀN THỰC PHẨM

ISO 22000:2018:
Tiêu chuẩn quốc tế về hệ thống quản lý an toàn thực phẩm, áp dụng nguyên tắc HACCP.
Áp dụng cho tất cả tổ chức trong chuỗi thực phẩm muốn đảm bảo an toàn thực phẩm.
Áp dụng cho mọi quy mô, loại và sản phẩm mà tổ chức cung cấp trong ngành thực phẩm.

HACCP (Hazard Analysis Critical Control Point):
Xuất phát từ chương trình NASA thập niên 60, được FAO, WHO và FDA quảng bá.
Hệ thống an toàn thực phẩm được quốc tế công nhận, nhiều quốc gia bắt buộc áp dụng.

7 Nguyên tắc HACCP:
1. Phân tích nguy cơ (Hazard Analysis)
2. Xác định các điểm kiểm soát quan trọng (CCP — Critical Control Points)
3. Xây dựng giới hạn then chốt (Critical Limits)
4. Thiết lập hệ thống giám sát tại CCP
5. Xác định hành động khắc phục khi CCP vượt kiểm soát
6. Thiết lập thủ tục xác nhận HACCP hoạt động hiệu quả
7. Xây dựng hồ sơ và tài liệu đầy đủ

Đối tượng áp dụng: nhà sản xuất thực phẩm, nông sản, nhà hàng, chuỗi cung ứng thực phẩm,
bất kỳ tổ chức nào trong chuỗi sản xuất từ nguyên liệu đến bàn ăn.

URL tham khảo: https://www.udacert.vn/col.jsp?id=110"""
    },
    {
        "title": "UDA Certification — Câu hỏi thường gặp (FAQ) về chứng nhận",
        "category": "regulation",
        "content": """UDA CERTIFICATION — CÂU HỎI THƯỜNG GẶP (FAQ) VỀ DỊCH VỤ CHỨNG NHẬN

Q: Sau khi nhận được giấy chứng nhận, chứng chỉ có giá trị bao lâu?
A: Chứng chỉ ISO có giá trị 3 năm. Mỗi năm phải thực hiện ít nhất 1 lần đánh giá tại chỗ (đánh giá giám sát)
để duy trì chứng chỉ có hiệu lực.

Q: Làm thế nào để kiểm tra tính xác thực và hợp lệ của chứng chỉ?
A: Truy cập http://udacert.com → Chọn "Truy vấn chứng nhận" để tra cứu. Ngoài ra có thể tra cứu tại
mặt bằng dịch vụ công thông tin công nhận chứng nhận.

Q: Hệ thống cần hoạt động bao lâu trước khi xin chứng nhận?
A: Tối thiểu 3 tháng vận hành trước khi nộp đơn xin chứng nhận.

Q: Quy trình chứng nhận ISO tại UDA diễn ra như thế nào?
A: Nộp đơn đăng ký → Xem xét hồ sơ → Lập kế hoạch đánh giá → Đánh giá giai đoạn 1 (tài liệu)
→ Đánh giá giai đoạn 2 (tại chỗ) → Khắc phục không phù hợp → Cấp chứng chỉ
→ Đánh giá giám sát hàng năm → Tái chứng nhận sau 3 năm.

Q: UDA có thể chứng nhận tích hợp ISO 9001 + ISO 14001 + ISO 45001 cùng một lúc không?
A: Có. UDA cung cấp dịch vụ chứng nhận tích hợp một cửa, giúp tiết kiệm thời gian và chi phí đánh giá."""
    },
    {
        "title": "UDA Certification — Thông tin liên hệ và địa chỉ văn phòng",
        "category": "brand_voice",
        "content": """UDA CERTIFICATION — THÔNG TIN LIÊN HỆ VÀ ĐỊA CHỈ

Tên công ty: UDA Certification Company Limited (United Developed Assured)
Website VN: https://www.udacert.vn
Website EN: https://www.udacert.com

Mạng xã hội:
- Facebook: https://www.facebook.com/udacert
- YouTube: http://www.youtube.com/@Udacert
- TikTok: https://www.tiktok.com/@uda_cert
- LinkedIn: https://www.linkedin.com/company/udacert
- Zalo: http://zalo.me/991595793033536121

VĂN PHÒNG VIỆT NAM:
1. Hà Nội: Tháp Đông, Chung cư Học viện Quốc Phòng, P. Xuân La, Q. Tây Hồ, TP. Hà Nội
2. TP. Hồ Chí Minh: 02 G6, Đường N4, Khu thương mại Dịch vụ Phú Mỹ, P. Bình Dương, TP. HCM
   Hotline: +84 (0) 28 2228 9001

VĂN PHÒNG TRUNG QUỐC:
1. Số 9-1-1102, Jundi New World, Số 3 Đường Weihua, Khu CN Tô Châu, Tô Châu, Giang Tô
2. Phòng 1816, Tòa nhà 4, Qidi Xiexin, Số 333 Đại lộ Longfei, Quận Longgang, Thâm Quyến

VĂN PHÒNG ĐÔNG NAM Á:
- Thái Lan: Số 246/3-18, Làng 3, Đường Bowen, Huyện Banbang, Tỉnh Chonburi
- Campuchia: Số 63, Đường A4, Trapaing Snao, Quận Prek Pnov, Phnom Penh"""
    },
    {
        "title": "UDA Certification — Lợi ích tổng quát của hệ thống quản lý ISO",
        "category": "product",
        "content": """UDA CERTIFICATION — LỢI ÍCH TỔNG QUÁT CỦA HỆ THỐNG QUẢN LÝ ISO

Hệ thống quản lý ISO giúp tổ chức đạt được:
- Hiệu quả hoạt động cao hơn toàn diện
- Giảm chi phí vận hành và loại bỏ lãng phí
- Kiểm soát rủi ro bên trong và bên ngoài tổ chức
- Cải tiến liên tục và nâng cao sự hài lòng khách hàng
- Tăng hiệu quả và lợi nhuận tổng thể

Lợi thế thị trường:
- Minh chứng cho khách hàng, nhà cung cấp, nhà đầu tư, nhân viên và xã hội về sức mạnh tổ chức
- Điều kiện thiết yếu phá vỡ rào cản xanh (green barriers) quốc tế
- Điều kiện cần thiết cho hoạt động sản xuất, kinh doanh và thương mại quốc tế
- Tăng khả năng tham gia đấu thầu và xuất khẩu quốc tế

Dịch vụ tích hợp UDA:
UDA cung cấp chứng nhận tích hợp một cửa: ISO 9001 + ISO 14001 + ISO 45001
Giúp doanh nghiệp tiết kiệm thời gian, chi phí và nguồn lực khi đánh giá đồng thời nhiều tiêu chuẩn."""
    },
    {
        "title": "Tin tức: An ninh thông tin & ISO 27001 — Phòng ngừa vi phạm mạng",
        "category": "regulation",
        "content": """TIN TỨC — AN NINH THÔNG TIN & PHÒNG NGỪA TẤN CÔNG MẠNG (2026)

Tình hình an ninh thông tin hiện tại:
- 72% các tổ chức lớn của Vương quốc Anh báo cáo sự gia tăng các vụ vi phạm bảo mật
- Tăng 68% so với năm 2018
- Các vụ vi phạm an ninh thông tin và tấn công mạng đang gia tăng toàn cầu

ISO 27001 — Giải pháp phòng ngừa:
- Giúp tổ chức xây dựng hệ thống quản lý an ninh thông tin toàn diện
- Phát hiện và giảm thiểu rủi ro trước khi xảy ra vi phạm
- Đảm bảo tính bảo mật, toàn vẹn và sẵn sàng của thông tin
- Bảo vệ dữ liệu khách hàng và dữ liệu nội bộ doanh nghiệp

Các mối nguy phổ biến: hệ thống bị tê liệt, hack, nhiễm virus, viết lại trang web,
mất dữ liệu khách hàng, rò rỉ bí mật kinh doanh."""
    },
    {
        "title": "Tin tức: ISO 45001 — 10 lợi ích cho doanh nghiệp",
        "category": "product",
        "content": """TIN TỨC — 10 LỢI ÍCH CỦA ISO 45001 ĐỐI VỚI DOANH NGHIỆP (2025-12-06)

ISO 45001 là tiêu chuẩn được công nhận quốc tế về sức khỏe và an toàn nghề nghiệp.

10 lợi ích chính của ISO 45001:
1. Giảm tai nạn lao động và bệnh nghề nghiệp
2. Tuân thủ các yêu cầu pháp lý về an toàn lao động
3. Giảm chi phí bảo hiểm và bồi thường lao động
4. Nâng cao uy tín và hình ảnh doanh nghiệp
5. Tăng năng suất lao động do môi trường làm việc an toàn hơn
6. Cải thiện tinh thần và sự gắn kết của nhân viên
7. Đáp ứng yêu cầu của khách hàng và chuỗi cung ứng quốc tế
8. Giảm thiểu gián đoạn hoạt động do tai nạn
9. Hỗ trợ tích hợp với ISO 9001 và ISO 14001 (hệ thống tích hợp IMS)
10. Xây dựng văn hóa an toàn bền vững trong tổ chức

ISO 45001 phù hợp với mọi quy mô doanh nghiệp, mọi ngành công nghiệp."""
    },
    {
        "title": "Tin tức: GHG — Phát thải khí nhà kính và chứng nhận GHG",
        "category": "regulation",
        "content": """TIN TỨC — PHÁT THẢI KHÍ NHÀ KÍNH (GHG) VÀ CHỨNG NHẬN (2025-2026)

Phát thải khí nhà kính (GHG) là gì:
Phát thải GHG là việc giải phóng các khí vào khí quyển Trái Đất, góp phần gây ra hiệu ứng nhà kính,
giữ nhiệt và dẫn đến nóng lên toàn cầu. Các khí nhà kính chính: CO2, CH4, N2O, HFCs, PFCs, SF6.

Tầm quan trọng:
- Các doanh nghiệp cần kiểm soát và báo cáo lượng phát thải GHG
- Là yêu cầu bắt buộc ngày càng tăng của các thị trường quốc tế
- Liên quan đến mục tiêu Net Zero và phát triển bền vững

UDA đạt chứng nhận GHG (01/2026):
UDA đã đạt chứng nhận năng lực thẩm định & kiểm tra khí nhà kính (GHG).
Số phê duyệt: VICAS 088-GHG

Dịch vụ UDA về GHG:
- Thẩm định và kiểm tra báo cáo phát thải khí nhà kính
- Hỗ trợ doanh nghiệp tuân thủ các quy định về GHG
- Cung cấp chứng nhận giảm phát thải theo chuẩn quốc tế"""
    },
]


def main():
    print("⏳ Đăng nhập lấy token admin...")
    try:
        token = get_token()
        print("  ✅ Đăng nhập thành công")
    except Exception as e:
        print(f"  ❌ Lỗi đăng nhập: {e}")
        print("  ⚠️  Đảm bảo backend đang chạy trên http://127.0.0.1:8001")
        return

    print(f"\n⏳ Đang nhập {len(DOCUMENTS)} tài liệu vào RAG library...")
    ok = 0
    skip = 0
    for doc in DOCUMENTS:
        result = add_doc(token, doc["title"], doc["category"], doc["content"])
        if result.get("skipped"):
            print(f"  ⚠️  BỎ QUA: {doc['title'][:60]}")
            skip += 1
        else:
            print(f"  ✅ [ID={result.get('id', '?')}] {doc['title'][:60]}")
            ok += 1

    print(f"\n🎉 Hoàn tất! Đã nhập {ok} tài liệu" + (f", bỏ qua {skip}" if skip else "") + ".")


if __name__ == "__main__":
    main()
