// Nội dung tiếng Việt cho trang Hướng Dẫn — key theo path (giống menuSchema).
// Mô tả trung thực theo header/docstring/code của từng page. Icon/label/nhóm lấy từ menuSchema.
// detail: mảng các section { title, body?, list? } — body có thể là string hoặc mảng string (nhiều đoạn).

export const GUIDE_CONTENT = {
  // ── Điều Hướng Chính ──
  '/': {
    tagline: 'Bức tranh toàn bộ hệ thống trong 1 chỗ',
    description: 'Trang chủ. Lời chào + ngày; các thẻ KPI, thanh pipeline, chip vũ trụ đang chạy, lưới truy cập nhanh tới mọi module. Mở app → xem đây để nắm tình trạng tổng quan + sức khoẻ backend.',
    detail: [
      { title: 'Mục đích', body: 'Đây là trang chủ (Dashboard) — lối vào chính của NOVIVO GENESIS. Khi mở app, bạn thấy lời chào, ngày hôm nay, và bức tranh toàn cảnh về tình trạng sản xuất nội dung đang diễn ra, từ ý tưởng đến tập đã đăng.' },
      { title: 'Cấu trúc', list: [
        'KPI cards: các thẻ số liệu nhanh (số tập đang sản xuất, kịch bản chờ, đã duyệt, đã đăng...) — bấm để nhảy thẳng tới module quản lý tương ứng.',
        'Pipeline bar: biểu đồ cột hiển thị số tập ở mỗi giai đoạn (Chờ xử lý → Đang tạo AI → Có kịch bản → Đang lắp ráp → Bản nháp → Đã duyệt → Đã đăng). Bấm vào một cột để lọc.',
        'Universe chips: dải thẻ các vũ trụ nội dung — giúp chọn bối cảnh làm việc.',
        'Quick-access grid: lưới phím tắt mở nhanh các module thường dùng (Workspace, Planning, Production...).',
        'Tooltip sức khoẻ backend: biểu tượng Wifi/WifiOff cho biết server online hay đang nghỉ.',
      ]},
      { title: 'Khi nào dùng', body: 'Mỗi ngày mở app, đây là điểm dừng đầu tiên để biết pipeline đang kẹt ở đâu và cần ưu tiên xử lý gì.' },
      { title: 'Lưu ý', body: 'Pipeline bar chỉ đếm tập có trạng thái hợp lệ; nếu số liệu trống, kiểm tra xem backend đã online chưa.' },
    ],
  },
  '/workspace': {
    tagline: 'Chat với AI + kéo thả Kanban kịch bản',
    description: 'Không gian làm việc hằng ngày. AI Agent chat tự nhiên để lên ý tưởng, viết kịch bản, tìm trend, quản lý Kanban — AI đọc & ghi dữ liệu thật. Tab Kanban kéo thả kịch bản theo trạng thái sản xuất.',
    concepts: ['2 tab: AI Agent (chat) · Kanban Board (kéo thả)', 'Kanban flow: Ý tưởng → Đang tạo AI → Hoàn thiện → Đã đăng'],
    detail: [
      { title: 'Mục đích', body: 'Workspace là không gian làm việc hàng ngày — nơi bạn vừa trò chuyện với AI Agent bằng ngôn ngữ tự nhiên, vừa nhìn Kanban Board để theo dõi kịch bản đang ở giai đoạn nào.' },
      { title: 'Cấu trúc', list: [
        'Tab AI Agent: khung chat trực tiếp với AI. Nhờ lên ý tưởng, viết kịch bản, tìm trend, hoặc yêu cầu tạo/sửa thẻ Kanban. AI có quyền đọc và ghi dữ liệu thật vào hệ thống (không phải chat giải trí).',
        'Tab Kanban Board: bảng kéo-thả 4 cột — Ý tưởng → Đang tạo AI → Hoàn thiện → Đã đăng. Mỗi thẻ là một kịch bản/ý tưởng với màu trạng thái riêng.',
        'Bộ chọn vũ trụ (góc phải): nếu chọn một vũ trụ, AI tập trung vào bối cảnh, nhân vật và luật lệ của vũ trụ đó; mặc định là toàn hệ thống.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi muốn làm việc nhanh bằng chat (không cần bấm nhiều form), hoặc khi cần cái nhìn tổng thể về kịch bản đang chảy qua các giai đoạn sản xuất.' },
      { title: 'Liên kết với module khác', body: 'Thẻ Đang tạo AI thường được đẩy từ /planning (sau khi AI sinh kịch bản), và tập đã hoàn thiện sẽ chuyển sang /production để lắp ráp.' },
    ],
  },
  '/planning': {
    tagline: 'AI gợi ý → tạo kịch bản → đẩy vào Kanban sản xuất',
    description: 'Biến ý tưởng rời rạc thành kịch bản sẵn sàng sản xuất. 3 luồng: Generate AI topics, Quản lý ý tưởng, Xem kịch bản.',
    detail: [
      { title: 'Mục đích', body: 'Planning là nơi lên kế hoạch nội dung trước khi sản xuất. Mô hình hoạt động: AI gợi ý → chọn → tạo kịch bản → lưu vào Kanban → sản xuất.' },
      { title: 'Cấu trúc (3 luồng)', list: [
        'Generate AI topics: nhập kênh (TikTok, YouTube Shorts, Facebook Reels...) và số lượng, AI đề xuất các chủ đề kèm góc khai thác, hook và tag.',
        'Quản lý ý tưởng: lưu ý tưởng vào Kanban với 4 trạng thái (Ý tưởng / Đang tạo AI / Hoàn thiện / Đã đăng).',
        'Xem kịch bản: mở kịch bản AI viết ra — hiển thị hook 3 giây đầu, các phân đoạn kèm lời thoại AI, text màn hình, visual prompt và chuyển cảnh, có tổng thời lượng.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi hết ý tưởng cần AI đề tài, hoặc khi muốn biến một ý tưởng mờ hồ thành kịch bản cụ thể trước khi đẩy vào sản xuất.' },
      { title: 'Lưu ý', body: 'Kịch bản có thể chỉnh sửa thủ công trước khi lưu. Chọn đúng kênh và vũ trụ để AI viết đúng tông giọng.' },
    ],
  },
  '/guide': {
    tagline: 'Trang này — tra cứu mọi module',
    description: 'Giải thích chi tiết từng module: là gì, để làm gì, khi nào dùng, cấu trúc cốt lõi. Mở khi mới vào hệ thống hoặc khi quên một module để làm gì. Có search + lọc theo nhóm.',
    detail: [
      { title: 'Mục đích', body: 'Đây chính là trang bạn đang đọc — Hướng Dẫn Sử Dụng. Trang tổng hợp giải thích từng module trong NOVIVO GENESIS để bạn tra cứu bất cứ khi nào quên.' },
      { title: 'Cách hoạt động', list: [
        'Cấu trúc (nhóm + icon + tên + đường dẫn) lấy tự động từ menu của hệ thống, nên luôn cập nhật khi có module mới.',
        'Có ô tìm kiếm (gõ tên hoặc từ khoá như «quyền lực», «audience», «review») và bộ lọc theo nhóm.',
        'Mỗi thẻ có nút «Mở module» để nhảy thẳng tới trang đó, và nút «Chi tiết» để mở giải thích dài (đây là nội dung bạn đang xem).',
      ]},
      { title: 'Khi nào dùng', body: 'Khi lần đầu dùng app, khi gặp một module lạ, hoặc khi cần nhớ nhanh một module làm gì trước khi mở.' },
    ],
  },

  // ── Hệ Thống AI ──
  '/orchestrator': {
    tagline: 'Sinh kịch bản & timeline.json — trái tim hệ thống',
    description: 'Orchestrator Agent lắp ráp prompt từ mọi tầng (Timeline, Society, RAG, Character, Formula, Technique) rồi gọi AI để sáng tác kịch bản + biên dịch ra timeline.json. Đây là nơi "viết" thực sự.',
    concepts: [
      '7 Biblical patterns: Sa Ngã · Phục Sinh · Tiên Tri · Mười Điều Răn · Cám Dỗ · Cộng Đồng ĐT · Ngày Tận Thế',
      '5 bước GEN: Đọc Bộ Luật Máu & Lore → RAG Sổ Sinh Tử → Tính Arc & mâu thuẫn → Sáng tác → Biên dịch timeline.json',
    ],
    detail: [
      { title: 'Bộ Não Điều Phối (Orchestrator Agent)', body: 'Đây là nơi AI đọc toàn bộ dữ liệu của một vũ trụ (Lore, Bộ Luật Máu, Arc, archetype, cảm xúc) rồi tự sinh kịch bản và biên dịch ra timeline.json để đưa vào production. Founder chọn vũ trụ, có thể kèm chỉ dẫn thêm và chọn một Biblical pattern để AI tập trung vào góc đó.' },
      { title: 'Cách hoạt động', body: 'Khi bấm «Chạy Orchestrator», Agent chạy tuần tự 5 bước:', list: [
        'Đọc Bộ Luật Máu & Lore của vũ trụ',
        'Truy vấn Sổ Sinh Tử qua RAG (ChromaDB) để lấy bối cảnh các tập trước',
        'Tính toán Arc hiện tại và mâu thuẫn (conflict_delta) cho tập mới',
        'Sáng tác kịch bản bằng AI (kèm narrative + scenes + prediction_hook + temptation choices + easter_egg)',
        'Biên dịch ra timeline.json để production pipeline dùng',
      ]},
      { title: '7 Giao Thoa Kinh Thánh', body: 'Có thể chọn focus 1 trong 7 góc: Sa Ngã (Cancel Culture), Phục Sinh (Comeback), Tiên Tri (Prediction), Mười Điều Răn (Community Rules), Cám Dỗ (Temptation Arc), Cộng Đồng Đầu Tiên (Founding Story), Ngày Tận Thế (FOMO). Knowledge Graph phải «ready» thì Orchestrator mới chạy được — nếu «blocked» phải bổ sung data ở /graph trước.' },
      { title: 'Vòng đời tập sinh ra', body: 'Có kịch bản → Cần sửa → Đã duyệt → Đã xuất bản. Drawer chi tiết có 5 tab: Kịch Bản, Phân Tích (archetype kích hoạt, luật bị vi phạm, lựa chọn cám dỗ, easter egg, callback), Script JSON, Timeline JSON, và Duyệt (ghi chú + chuyển trạng thái). Xuất bản tự động kích hoạt Learning Loop.' },
      { title: 'Khi nào dùng', body: 'Khi cần sinh tập tiếp theo cho vũ trụ đã có đủ Lore/Luật. Thường chạy sau khi đã huấn luyện (/training) và build xong Knowledge Graph (/graph).' },
      { title: 'Liên kết / Lưu ý', body: 'Đầu ra nuôi /production (render video), /canvas (cập nhật mảnh ghép cảm xúc), /learning (tạo lịch check-in). Xóa tập là vĩnh viễn, không thể khôi phục.' },
    ],
  },
  '/training': {
    tagline: 'Kể ý tưởng → AI khai thác → Bộ Luật Máu · Lore · Style Bank',
    description: 'Huấn luyện hệ thống về gu / lore / phong cách của mày qua hội thoại. Pipeline 3 pha: Thu thập → Trích xuất → Lưu DB + Style Bank + Rules Bank.',
    concepts: ['3 tab: Hội thoại · Style Bank · Luật Máu', '5 style cats: Visual · Audio · Narrative · Transition · Branding', '7 rule cats: Hook · Retention · Pacing · Visual · Audio · Structure · Engagement'],
    detail: [
      { title: 'Chatbot Huấn Luyện', body: 'Nơi bạn kể ý tưởng tự nhiên bằng văn nói, AI sẽ hỏi khai thác liên tục cho đến khi đủ thông tin, rồi tự động trích xuất thành Bộ Luật Máu, Style entries, nhân vật và (nếu cần) vũ trụ mới. Toàn bộ pipeline gồm 3 pha.' },
      { title: 'Pipeline 3 pha của một session', list: [
        'Pha 1 — Thu thập: AI hỏi, bạn trả lời tự nhiên (tên vũ trụ, concept, nhân vật, hook idea). Có thể đính kèm ảnh (screenshot video đối thủ, moodboard) để AI phân tích thêm.',
        'Pha 2 — Trích xuất: AI phân tích hội thoại và tự xuất ra JSON có cấu trúc: viral_rules (Bộ Luật Máu), styles, characters, và có thể tạo vũ trụ mới. Bạn duyệt lại ở 4 tab Tổng quan / Luật / Style / Nhân vật.',
        'Pha 3 — Lưu DB: Chọn lưu vào vũ trụ có sẵn hoặc tạo vũ trụ mới, bấm «Lưu vào DB» hoặc «Bỏ qua». AI áp dụng ngay từ lần tạo kịch bản tiếp theo.',
      ]},
      { title: 'Tab Style Bank — 5 danh mục', list: ['Visual (màu/font/layout/ánh sáng)', 'Audio (nhạc/giọng/BPM/tonality)', 'Narrative (POV/cấu trúc/cảm xúc chủ đạo)', 'Transition (J-cut/L-cut/tốc độ cắt)', 'Branding (logo/watermark/CTA/màu nhận diện)'], body: 'Mỗi style entry có độ tin cậy (confidence %) — AI bám theo mức đó.' },
      { title: 'Tab Luật Máu — 7 danh mục', list: ['Hook (3-5 giây đầu)', 'Retention (giữ người xem)', 'Pacing (nhịp điệu)', 'Visual', 'Audio', 'Structure (cấu trúc kịch bản)', 'Engagement (CTA/tương tác)'], body: 'Mỗi luật có độ ưu tiên 1-10, có thể đánh dấu «Bắt buộc» (AI luôn áp dụng, không ngoại lệ).' },
      { title: 'Khi nào dùng', body: 'Khi khởi đầu vũ trụ mới, bổ sung luật/style cho vũ trụ đang chạy, hoặc muốn AI học phong cách riêng của bạn.' },
    ],
  },
  '/observe': {
    tagline: 'Kính hiển vi — xem hệ thống có học đúng hướng không',
    description: '5 lớp quan sát sức khoẻ hệ thống + Founder Override Console để can thiệp khi AI chệch hướng.',
    concepts: ['5 layer: Health Dashboard · Evolution Tracker · DNA Diff · Proposals · Prompt Stats'],
    detail: [
      { title: 'Observability Layer', body: 'Kính hiển vi của toàn hệ thống — cho thấy hệ thống đang khoẻ không, đang học đúng hướng hay thoái hoá, chính xác cái gì đã thay đổi, và AI đang đề xuất nâng cấp gì. Kèm Override Console để Founder phủ quyết bất kỳ quyết định nào của AI bằng ngôn ngữ tự nhiên.' },
      { title: '5 tầng quan sát (mỗi tầng 1 tab)', list: [
        'Health Dashboard: trạng thái tổng thể + module counts + tình trạng vũ trụ (Ready/Warning/Blocked) + API Metrics 7 ngày + Pipeline FFmpeg.',
        'Evolution Tracker: so sánh kỳ này vs kỳ trước (7/14/30 ngày) — số rules/formula/technique/voice/failure/episodes mới, avg retention, avg views, số Founder Overrides.',
        'DNA Diff: changelog Git-style theo module — mỗi entry ghi change_type (THÊM/CẬP NHẬT/XÓA/OVERRIDE/BÃO HÒA), old_value → new_value, reason.',
        'Đề xuất (Proposals): AI tự phân tích data và đề xuất nâng cấp, có priority CRITICAL/HIGH/MEDIUM/LOW, trạng thái pending → approved → implemented.',
        'Prompt Stats: báo cáo tối ưu token theo module 30 ngày — tổng request, avg tokens, parse fail rate, cost ước tính.',
      ]},
      { title: 'Founder Override Console (admin)', body: 'Nhập lệnh tự nhiên (VD: «Kỹ xảo slow motion dùng quá nhiều, nghỉ 2 tuần») → AI parse thành {module, action, target, reason} → xác nhận → áp dụng ngay, ghi vào DNA Diff.' },
      { title: 'Khi nào dùng', body: 'Hàng ngày xem Health, hàng tuần xem Evolution, khi muốn can thiệp thì dùng Override Console.' },
    ],
  },
  '/canvas': {
    tagline: 'Bức tranh ghép tích lũy của mỗi Vũ trụ',
    description: 'Ghép các "mảnh" cảm xúc thành bức tranh tổng thể theo 10 chiều + Gap analysis. Xác nhận mảnh sau khi đăng hoặc thêm tay.',
    concepts: ['10 chiều: Buồn · Thắng · Căng · Hài · Xung đột · Bí · Tăng trưởng · Kết nối · Đa dạng thị giác · Đa dạng nhịp độ'],
    detail: [
      { title: 'Canvas Intelligence', body: 'Bức tranh ghép tích lũy của mỗi vũ trụ trên 10 chiều cảm xúc, cho thấy vũ trụ đang «đầy đủ» ở đâu và «thiếu» ở đâu. Founder/staff xác nhận sau khi đăng video, hoặc thêm mảnh ghép thủ công khi có insight ngoài hệ thống.' },
      { title: '10 chiều cảm xúc (mỗi chiều có target)', list: [
        'Nỗi buồn / Mất mát (60%)', 'Chiến thắng / Niềm vui (60%)', 'Căng thẳng / Lo âu (70%)', 'Hài hước / Nhẹ nhàng (40%)',
        'Xung đột / Drama (80%)', 'Bí ẩn / Tiết lộ (70%)', 'Tăng trưởng / Biến đổi (60%)', 'Kết nối / Đồng cảm (50%)',
        'Đa dạng thị giác (50%)', 'Đa dạng nhịp độ (50%)',
      ]},
      { title: 'Cấu trúc 3 tab bên trái + 2 tab bên phải', body: 'Bên trái:', list: [
        'Bức tranh: ring % hoàn thành tổng thể + thanh 10 chiều (xanh lá = đạt, vàng = thiếu), liệt kê «Hôm nay nên lấp đầy».',
        'Khoảng trống: Gap analysis chi tiết, mỗi gap có mức khẩn cấp, hiện tại vs target vs gap, kèm recommendation.',
        'Lịch sử: timeline các mảnh ghép gần nhất (kèm nguồn).',
      ]},
      { title: 'Tab bên phải', list: [
        'Xác nhận NV: form sau khi đăng — đúng giờ không, thumbnail nào được chọn, view 2h thực tế vs target, sentiment comment, vấn đề gặp phải.',
        'Founder Note (admin): thêm mảnh ghép thủ công (chiều + delta + nguồn + lý do).',
      ]},
      { title: 'Khi nào dùng', body: 'Sau mỗi lần đăng video, vào tab Xác nhận NV điền form để canvas tự cập nhật. Hàng ngày xem Khoảng trống để biết hôm nay ưu tiên tạo nội dung cho chiều nào.' },
      { title: 'Lưu ý', body: 'Canvas 100% = bức tranh hoàn chỉnh, có thể nhân bản vũ trụ (Cloning). Admin có nút Daily Pulse — ghi nhận «ngày trôi qua» cho tất cả vũ trụ, chỉ chạy 1 lần/ngày.' },
    ],
  },
  '/department': {
    tagline: 'Multi-persona · Trend radar · AI workflow',
    description: '6 persona AI đóng vai tuyến sản xuất: Trend Spotter → Research Analyst → Senior Writer → QC → Content Manager → Creative Director. 4 tabs: Sessions/Trend Alerts/Personas/Live Monitor.',
    concepts: ['4 tab: Sessions · Trend Alerts · Personas · Live Monitor', '6 persona (tuyến sản xuất AI)'],
    detail: [
      { title: 'Phòng Ban AI', body: 'Một đội 6 persona AI chạy pipeline tuần tự: Trend Spotter → Research Analyst → Senior Writer → QC → Content Manager → Creative Director (chỉ khi escalate). Mỗi persona có output riêng, sau phiên có thể tạo Episode mới.' },
      { title: 'Workflow 6 bước', list: [
        'Trend Spotter (bước 1): quét xu hướng → Trend Report.',
        'Research Analyst (bước 2): phân tích sâu → Research Report.',
        'Senior Writer (bước 3): viết bản nháp → Writer Draft.',
        'QC & Checklist (bước 4): kiểm tra chất lượng → QC Result. Nếu có vấn đề → escalate lên Director.',
        'Content Manager (bước 5): tạo creative brief cuối cùng → Creative Brief (Final).',
        'Creative Director (bước 6, chỉ khi cần): ghi chú chiến lược → Director Notes.',
      ]},
      { title: '4 tab chính', list: [
        'Sessions: danh sách phiên, filter theo universe/trạng thái (Đang chạy / Escalated / Hoàn thành / Thất bại). Bấm «Chạy AI Session» để chạy full workflow (2-5 phút).',
        'Trend Alerts: cảnh báo xu hướng từ Trend Spotter, có nút scan thủ công.',
        'Personas: hồ sơ 6 vai trò — tính cách, nhiệm vụ, khi nào dùng.',
        'Live Monitor: theo dõi phiên đang chạy real-time.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi cần một pipeline viết content có chiều sâu hơn so với chỉ chạy Orchestrator đơn lẻ. Phù hợp khi muốn research + QC đầy đủ trước khi xuất bản.' },
      { title: 'Lưu ý', body: 'Phiên hoàn thành có thể tự tạo Episode. Force Escalate tốn thêm tokens nhưng output có chiều sâu chiến lược cao hơn.' },
    ],
  },
  '/open': {
    module: 16,
    tagline: 'Tín hiệu bên ngoài · AI sinh ý tưởng · Founder duyệt',
    description: 'Thu tín hiệu thế giới bên ngoài → AI đề xuất ý tưởng sáng tạo → Founder duyệt (Chờ duyệt/Hay!/Không hay/Chưa phải lúc). 2 tabs: Ý Tưởng AI / Tín Hiệu.',
    concepts: ['2 tab: Ý Tưởng AI · Tín Hiệu', '4 verdict: Chờ duyệt · Hay! · Không hay · Chưa phải lúc'],
    detail: [
      { title: 'Hệ Thống Mở (Module 16)', body: 'Nơi thu nhận tín hiệu bên ngoài (trend, sự kiện, quan sát) và để AI đề xuất ý tưởng sáng tạo. Founder phê duyệt từng ý tưởng với 4 nhãn.' },
      { title: 'Cấu trúc 2 tab', list: [
        'Ý Tưởng AI: proposals do AI sinh từ các signal. Mỗi proposal có tiêu đề, mô tả, «cảm hứng từ» (source signal), verdict. Khi PENDING hiện 3 nút: Hay! / Không hay / Chưa phải lúc. Bấm «AI Sinh Ý Tưởng» để generate lại.',
        'Tín Hiệu: danh sách signal bên ngoài, mỗi signal có tiêu đề / nguồn / danh mục. Có form thêm tín hiệu thủ công, có thể xoá.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi phát hiện trend ngoài đời, tin tức, phản ứng khán giả ngoài hệ thống → thêm vào làm signal, rồi bấm «AI Sinh Ý Tưởng» để hệ thống đề xuất nội dung dựa trên đó.' },
      { title: 'Liên kết', body: 'Proposals mang nhãn «Hay!» có thể được link với một vũ trụ. Module này là tầng đầu vào cho /pool và /orchestrator.' },
    ],
  },
  '/pool': {
    tagline: 'Nơi mọi tín hiệu hội tụ trước khi thành sáng tạo',
    description: '"Siêu não" NOVIVO GENESIS — tập hợp tín hiệu từ mọi module, nén, tổng hợp Master Prompt, rồi multi-agent sinh ý tưởng.',
    concepts: ['4 bước: THU THẬP → LỌC & NÉN → TỔNG HỢP → SINH Ý TƯỞNG', '5 tab: Dashboard · Hồ Tín Hiệu · Đẩy Tín Hiệu · Master Prompts · Ý Tưởng'],
    detail: [
      { title: 'Pooling Idea — Hồ Tổng Hợp', body: '«Siêu não» của NOVIVO GENESIS — nơi mọi tín hiệu từ các module hội tụ trước khi thành sáng tạo. Engine 4 bước xử lý hàng loạt signal pending và sinh ý tưởng qua multi-agent.' },
      { title: 'Engine 4 bước (chạy qua nút «Chạy Engine Đầy Đủ»)', list: [
        'THU THẬP — mọi module đẩy tín hiệu vào Hồ.',
        'LỌC & NÉN — AI loại trùng lặp, xếp nhóm.',
        'TỔNG HỢP — AI tạo Master Prompt.',
        'SINH Ý TƯỞNG — multi-agent (3 agents song song) sinh ý tưởng dạng Final / Concept / Trend, mỗi idea có agent_role, body, QC notes.',
      ]},
      { title: '5 tab', list: [
        'Dashboard: thống kê Pool, vòng đời tín hiệu (Đang chờ → Đã tổng hợp → Đã dùng → Lưu trữ → Thất bại), nguồn module breakdown, Master Prompt cuối cùng + «Chạy Engine Đầy Đủ».',
        'Hồ Tín Hiệu: xem/quản lý tất cả tín hiệu, filter theo loại / mức khẩn cấp / nguồn module, có batch update.',
        'Đẩy Tín Hiệu: đẩy tín hiệu mới vào Pool từ bất kỳ module nào.',
        'Master Prompts: tổng hợp các Master Prompt được tạo ra (token count, ideas generated).',
        'Ý Tưởng: ý tưởng đã sinh — chọn (used) hoặc từ chối.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi muốn tập trung toàn bộ tín hiệu rải rác ở các module thành một Master Prompt và để multi-agent sinh ý tưởng có chiều sâu.' },
      { title: 'Lưu ý', body: 'Pool là tầng giữa giữa /open (signal bên ngoài) và /department (sản xuất content). Chỉ chạy Engine khi có tín hiệu pending, không chạy trên Pool rỗng.' },
    ],
  },

  // ── Thiết Kế Vũ Trụ ──
  '/universe': {
    tagline: 'Quản lý Vũ trụ nội dung · Bộ Luật Máu · Dòng thời gian',
    description: 'Tạo + quản lý Vũ trụ nội dung (wizard 2 bước: thông tin cơ bản + xã hội 7 tầng). Mọi module khác đều phụ thuộc 1 vũ trụ tạo ở đây. Nền tảng của toàn bộ hệ thống.',
    concepts: ['2 tab: Vũ Trụ · Bộ Luật Máu'],
    detail: [
      { title: 'Tàng Kinh Các — nền tảng của mọi vũ trụ', body: 'Tạo và quản lý Vũ Trụ nội dung. Mỗi vũ trụ là một thế giới độc lập với luật chơi, xã hội và hành trình riêng, đóng vai trò gốc cho toàn bộ module khác (Arc, Calendar, Society, Library... đều gắn vào một universe_id).' },
      { title: 'Cấu trúc / Cách hoạt động', list: [
        'Wizard tạo vũ trụ 2 bước: Bước 1 nhập thông tin cơ bản (tên, mô tả, thể loại, nền tảng mục tiêu) — Bước 2 thiết lập Xã Hội Vạn Vật 7 tầng. Có nút Train AI tự điền cả 2 bước, rồi chỉnh tay trước khi ấn Tạo.',
        '2 tab trong chi tiết vũ trụ: Vũ Trụ (xem/edit thông tin, đẩy giai đoạn arc, tạo Season mới) và Bộ Luật Máu (luật content theo 7 nhóm: Hook 3s, Giữ chân, Nhịp độ, Hình ảnh, Âm thanh, Cấu trúc, Tương tác).',
        'Trạng thái vũ trụ: active / paused / archived. Arc stages theo 5 giai đoạn Khai Sinh, Trỗi Dậy, Cực Thịnh, Biến Cố, Phục Sinh (chỉ Admin đẩy giai đoạn tiếp theo, không thể hoàn tác).',
      ]},
      { title: 'Khi nào dùng', body: 'Bắt đầu buộc phải ở đây: tạo ít nhất 1 vũ trụ trước khi dùng bất kỳ module thiết kế nào khác. Quay lại mỗi khi muốn thêm luật máu, chỉnh xã hội, hoặc đẩy vũ trụ sang giai đoạn arc mới.' },
      { title: 'Lưu ý', body: 'Đẩy giai đoạn arc là thao tác không thể đảo ngược và ảnh hưởng toàn bộ kịch bản về sau — chỉ Admin thực hiện. Wizard bắt buộc có Thượng Đế và Điều Cấm Kỵ ở Bước 2.' },
    ],
  },
  '/audience': {
    module: 18,
    tagline: '4 tầng phân tích khán giả',
    description: 'Khán giả là ai — để nội dung hay đúng người xem, không chỉ hay kỹ thuật. Train AI (mô tả tự do → AI điền đủ 4 tầng) hoặc tự sửa tay. Module 18.',
    concepts: [
      'T1 Nhân khẩu: tuổi / giới / nghề / vị trí / thu nhập / nền tảng / giờ cao điểm / thiết bị',
      'T2 Tâm lý: sợ / khao khát / self-image / shame / pride / motivation',
      'T3 Hành vi xem: context / environment / share / comment / post-watch / binge',
      'T4 Văn hoá: subculture / cultural refs / meme / idol / hated / aspiration',
    ],
    detail: [
      { title: 'Nhân Khẩu Học (Module 18)', body: 'Định nghĩa chính xác KHÁN GIẢ của vũ trụ trên 4 tầng từ dữ liệu cứng đến văn hoá, để nội dung không chỉ hay về kỹ thuật mà đúng với người sẽ xem.' },
      { title: 'Cấu trúc 4 tầng', list: [
        'T1 Nhân khẩu: tuổi (min/max), giới tính, nghề nghiệp, địa điểm, thu nhập, nền tảng, giờ cao điểm, thiết bị.',
        'T2 Tâm lý: nỗi sợ lớn nhất, khát vọng sâu nhất, hình ảnh tự nhận, hình ảnh mong ước, trigger xấu hổ, trigger tự hào, động lực xem.',
        'T3 Hành vi xem: ngữ cảnh xem, môi trường xem, trigger share, trigger comment, hành động sau khi xem, pattern binge.',
        'T4 Văn hoá: subculture, tham chiếu văn hoá, ngôn ngữ meme, thần tượng, thứ ghét nhất, khát vọng.',
      ]},
      { title: 'Train AI / Auto-sync', body: 'Có nút Train AI để AI điền đủ cả 4 tầng từ mô tả tự do của Founder, và Auto-sync kéo dữ liệu từ performance metrics thực tế. Mỗi tầng hiển thị % hoàn thành (filled/total) để biết tầng nào còn thiếu.' },
      { title: 'Khi nào dùng', body: 'Sau khi đã có vũ trụ, dùng trước khi lên kịch bản để AI viết đúng giọng và đúng trigger của khán giả mục tiêu. Quay lại định kỳ Auto-sync khi có metric mới.' },
    ],
  },
  '/power': {
    module: 19,
    tagline: 'Quyền lực không bao giờ đứng yên',
    description: 'Bản đồ quyền lực + triết lý chính trị — DNA không thể copy. Kỹ thuật & công thức có thể học, triết lý quyền lực thể hiện nhất quán thì không. Module 19.',
    concepts: [
      'T1 Vũ Trụ: Cấu trúc quyền lực · Hệ thống giai cấp · Xung đột hiện tại',
      'T2 Công Ty: 4 tầng tổ chức + 4 luật chính trị nội bộ',
      'T3 Giao Thoa: triết lý Founder → phản chiếu trong vũ trụ (quan trọng nhất — DNA)',
    ],
    detail: [
      { title: 'Power Map — Chính Trị / Quyền Lực (Module 19)', body: 'Bản đồ quyền lực 3 tầng. Theo docstring: kỹ thuật có thể copy, công thức có thể học, nhưng triết lý chính trị nhất quán là DNA không thể copy.' },
      { title: 'Cấu trúc 3 tầng', list: [
        'Tầng 1 — Vũ Trụ (3 sub-tab): Cấu trúc quyền lực (4 cấp) / Hệ thống giai cấp (kèm mobility: dễ, cực khó, bất khả thi) / Xung đột hiện tại (4 loại: dọc, ngang, nội tâm, đa tuyến).',
        'Tầng 2 — Công Ty: 4 tầng tổ chức nội bộ + 4 luật chính trị nội bộ công ty sáng tạo.',
        'Tầng 3 — Giao Thoa (DNA): Triết lý Founder → biểu hiện trong vũ trụ → góc nội dung. Đây là tầng quan trọng nhất, ánh xạ tư duy chính trị của người sáng lập vào biểu hiện vũ trụ.',
      ]},
      { title: 'Gắn với arc', body: 'Có 6 giai đoạn arc alias (Khai Sinh, Sa Ngã, Đồng Hoang, Phục Sinh, Vương Quốc, Khải Huyền) để gắn power map với thời điểm vũ trụ.' },
      { title: 'Khi nào dùng', body: 'Sau khi vũ trụ có xã hội 7 tầng (Society) và trước khi viết arc dài hạn. Tầng 3 Giao Thoa là thứ tạo sự khác biệt không thể bắt chước, nên ưu tiên hoàn thiện.' },
    ],
  },
  '/evolution': {
    module: 20,
    tagline: 'Cấp tiến hoá theo Biblical arc',
    description: 'Bản đồ tiến hoá của vũ trụ qua các giai đoạn + trạng thái luật (hiệu lực / bị thách thức / đã cải cách / đã xoá). Module 20.',
    concepts: ['Stages: Khai Sinh 🌱 · Sa Ngã 🐍 · Đồng Hoang 🏜️ · Cực Thịnh 🏛 · Phục Sinh 🌅 · Khải Huyền ✨'],
    detail: [
      { title: 'Cơ Cấu Tiến Hóa (Module 20)', body: 'Bản đồ tiến hoá của vũ trụ qua 6 giai đoạn Kinh Thánh, kèm trạng thái luật lệ thay đổi theo từng giai đoạn.' },
      { title: 'Cấu trúc / Cách hoạt động', list: [
        '6 giai đoạn (backend enum): Khai Sinh → Sa Ngã → Đồng Hoang → Cực Thịnh → Phục Sinh → Khải Huyền.',
        'Mỗi luật trong vũ trụ có 4 trạng thái: Đang hiệu lực / Bị thách thức / Đã cải cách / Đã xoá bỏ — cho biết luật nào đang sống, nào đang lung lay.',
        'Tín hiệu tiến hoá (signal) có 5 mức khẩn: low / medium / high / critical / strategic — giúp biết sự kiện nào nên ưu tiên biến vào nội dung.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi vũ trụ đã chạy được vài giai đoạn và cần theo dõi luật nào đang bị thách thức, nào đã cải cách. Nền tảng để quyết định luật máu nào sẽ «gãy» trong tập tiếp theo.' },
    ],
  },
  '/arc': {
    tagline: 'MacroArc 6 giai đoạn + SeasonArc — tầng 1 của Orchestrator',
    description: 'Xác định vũ trụ đang ở giai đoạn nào của dòng Biblical 6 giai đoạn; chia season 30-50 tập (1 boss conflict/mùa). Tầng đầu tiên Orchestrator đọc khi viết.',
    concepts: ['Tabs: Dòng Thời Gian · Seasons · Orchestrator Block (preview text inject)', '6 stage Biblical arc'],
    detail: [
      { title: 'Dòng Thời Gian (MacroArc + SeasonArc)', body: 'Tầng 1 của Orchestrator. Quản lý hành trình vĩ mô 6 giai đoạn Kinh Thánh và cấu trúc mùa 30–50 tập.' },
      { title: 'Cấu trúc / Cách hoạt động', list: [
        '3 inner tab: Dòng Thời Gian (MacroArc 6 giai đoạn, hiển thị tiến độ %) / Seasons (SeasonArc mỗi mùa 30–50 tập, mỗi mùa có 1 boss conflict rõ ràng) / Orchestrator Block (xem text thực tế inject vào User Message trước khi sinh kịch bản).',
        '6 giai đoạn: Khai Sinh, Sa Ngã, Đồng Hoang, Cực Thịnh, Phục Sinh, Khải Huyền.',
        'Tại giai đoạn Khải Huyền xuất hiện nút «Khởi Đầu Lại» (Rebirth): archive vũ trụ và khai sinh vũ trụ mới kế thừa toàn bộ DNA.',
      ]},
      { title: 'Khi nào dùng', body: 'Ngay sau khi tạo vũ trụ để định Khai Sinh và Đích. Quay lại mỗi khi kết thúc một mùa hoặc khi muốn đẩy arc sang giai đoạn kế tiếp.' },
      { title: 'Lưu ý', body: 'MacroArc là tầng 1 (đầu tiên) trong Orchestrator prompt, đọc trước Thư Viện và Xã Hội. Rebirth chỉ mở ở Khải Huyền và là thao tác lớn, không hoàn tác.' },
    ],
  },
  '/calendar': {
    tagline: 'Xương sống hành trình sáng tạo',
    description: 'Lịch 5 tầng cho hành trình sáng tạo của vũ trụ — từ điểm đầu/cuối tới kế hoạch tuần và sự kiện đặc biệt.',
    concepts: ['5 tầng: Tổng quan · Khai Sinh & Đích · Các Mốc · Lịch Tuần · Sự Kiện Đặc Biệt'],
    detail: [
      { title: 'Lịch Vũ Trụ', body: 'Xương sống của hành trình sáng tạo nội dung. 5 tab từ tổng quan đến sự kiện đặc biệt, có cả context block cho Agent AI.' },
      { title: 'Cấu trúc / Cách hoạt động', list: [
        'Tab 1 Tổng Quan: dashboard tiến độ, mốc tiếp theo, sự kiện sắp tới, và viewer 2 chế độ (Context JSON đầy đủ / Agent Block text inject vào Orchestrator).',
        'Tab 2 Khai Sinh & Đích (Tầng 1+2): điểm bắt đầu và điểm kết thúc lý tưởng của vũ trụ.',
        'Tab 3 Các Mốc (Tầng 3): timeline milestones với 4 trạng thái (sắp đến, gần đến, đã đạt, quá hạn) và nút «Đạt Mốc».',
        'Tab 4 Lịch Tuần (Tầng 4): kế hoạch tuần — chủ đề, sự kiện, hạt gieo từng tuần sản xuất.',
        'Tab 5 Sự Kiện Đặc Biệt (Tầng 5): 7 loại sự kiện (Khai Mạc, Kỷ Niệm, Biến Cố Lớn, Tiết Lộ Bí Mật, Kết & Tái Sinh, Viral Spike, Tuỳ Chỉnh).',
      ]},
      { title: 'Khi nào dùng', body: 'Hàng tuần khi lên kế hoạch sản xuất. Tổng Quan là nơi dừng đầu tiên mỗi sáng để xem vũ trụ đang ở đâu.' },
    ],
  },
  '/society': {
    tagline: 'Khuôn mẫu 7 tầng phổ quát — Layer 2 Orchestrator',
    description: 'Blueprint xã hội phổ quát áp dụng cho mọi vũ trụ. Layer 2 trong prompt của Orchestrator.',
    concepts: ['T1 Thượng Đế · T2 Thiên Thần · T3 Con Người · T4 Giai Cấp · T5 Luật Lệ · T6 Kẻ Thù · T7 Tiên Tri'],
    detail: [
      { title: 'Xã Hội Vạn Vật (Layer 2 trong Orchestrator)', body: 'Khuôn mẫu xã hội 7 tầng phổ quát áp vào bất kỳ vũ trụ nào. Là Layer 2 trong Orchestrator prompt (sau Dòng Thời Gian, trước Thư Viện).' },
      { title: 'Cấu trúc 7 tầng', list: [
        'Tầng 1 Thượng Đế: quyền lực tối thượng, ẩn mình, chỉ cảm nhận qua tác động.',
        'Tầng 2 Thiên Thần: tầng thừa hành trung thành, có cá tính riêng — nguồn drama chính khi mâu thuẫn lệnh trên vs lương tâm.',
        'Tầng 3 Con Người: nhân vật chính có ý chí tự do, lựa chọn tạo xung đột.',
        'Tầng 4 Giai Cấp: phân tầng xã hội — ai muốn lên, ai sợ xuống, ai kẹt giữa.',
        'Tầng 5 Luật Lệ: luật thành văn + bất thành văn + điều cấm kỵ tối thượng.',
        'Tầng 6 Kẻ Thù: 3 loại bắt buộc — ngoài / trong / vô hình.',
        'Tầng 7 Tiên Tri: nhân vật nhìn thấy tương lai, giữ tension dài hạn, không ai tin.',
      ]},
      { title: 'Khi nào dùng', body: 'Sau khi tạo vũ trụ (đã có sẵn từ wizard Bước 2), quay lại để bổ sung nhân vật và tinh chỉnh từng tầng trước khi chạy Orchestrator.' },
    ],
  },
  '/library': {
    tagline: 'KHO NỘI BỘ · KHO TƯ LIỆU THỰC TẾ',
    description: '2 kho tài liệu: tư liệu thực tế (RAG-able) + nội bộ vũ trụ (lore để AI tra cứu khi viết).',
    concepts: [
      'KHO TƯ LIỆU: Khoa Học · Đối Thủ · Hình Ảnh · Âm Thanh · Tâm Lý Học · Trend',
      'KHO NỘI BỘ: Biên Niên Sử · Nhân Vật · Địa Điểm · Vật Phẩm · Luật Lệ & Cấm Kỵ · Bí Ẩn · Ký Ức Cộng Đồng',
    ],
    detail: [
      { title: 'Thư Viện 2 Kho', body: 'Kho tri thức cho vũ trụ: 1 kho tư liệu thực tế bên ngoài, 1 kho nội bộ vũ trụ.' },
      { title: 'Cấu trúc / Cách hoạt động', list: [
        'KHO TƯ LIỆU (6 loại, ngoài): Khoa Học / Đối Thủ / Hình Ảnh / Âm Thanh / Tâm Lý Học / Trend. Mỗi tài liệu có trạng thái: Thô → Đã xử lý → Đã nhúng / Bị từ chối.',
        'KHO NỘI BỘ (7 ngăn): Biên Niên Sử (sửa được) / Nhân Vật (chỉ đọc, thêm qua Xã Hội) / Địa Điểm (sửa được) / Vật Phẩm (sửa được) / Luật Lệ & Cấm Kỵ (chỉ đọc) / Bí Ẩn Chưa Giải (sửa được) / Ký Ức Cộng Đồng (chỉ đọc).',
      ]},
      { title: 'Khi nào dùng', body: 'Liên tục — thêm tư liệu thực tế khi nghiên cứu, thêm nội bộ khi vũ trụ phát triển. Các ngăn chỉ đọc phải đi qua module nguồn (Universe/Society) để sửa.' },
    ],
  },
  '/drama': {
    module: 13,
    tagline: 'Cortisol mechanic — biến nội dung thành gây nghiện',
    description: 'Thiết lập cơ chế cortisol (độ căng thẳng) để tạo drama / ý kiến trái chiều có chủ đích. Module 13.',
    concepts: ['7 tab: Tổng Quan · Cấu Hình · Công Thức · Catalog · Hướng Dẫn · Đánh Giá AI · Kiểm Tra'],
    detail: [
      { title: 'Drama & Ý Kiến Trái Chiều (Module 13)', body: 'Cơ chế Cortisol tạo drama và ý kiến trái chiều có chủ đích.' },
      { title: 'Cấu trúc / Cách hoạt động', list: [
        '7 tab: Tổng Quan / Cấu Hình (form upsert pain_points, controversy, formula...) / Công Thức / Catalog / Hướng Dẫn / Đánh Giá AI (gửi {episode_num, script_text}) / Kiểm Tra (validate-text).',
        'Generate controversy ghi đè data cũ nên có ConfirmModal cảnh báo trước khi chạy.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi viết kịch bản cần drama có chủ đích. Đọc tab Hướng Dẫn trước, Cấu Hình set pain points, rồi Generate, cuối cùng Đánh Giá AI để đo lường.' },
    ],
  },
  '/sociology': {
    module: 15,
    tagline: '7 vấn đề xã hội bất biến → nội dung thành "tôn giáo số"',
    description: '7 vấn đề xã hội học phổ quát áp vào vũ trụ để chạm sâu tâm lý khán giả. Module 15.',
    concepts: ['4 tab: Cấu Hình · 7 Vấn Đề · Đánh Giá AI · Lịch Sử'],
    detail: [
      { title: 'Xã Hội Học (Module 15)', body: '7 vấn đề xã hội bất biến áp vào vũ trụ để nội dung chạm tâm lý sâu («tôn giáo số»).' },
      { title: 'Cấu trúc / Cách hoạt động', list: [
        '4 tab: Cấu Hình (chọn primary issue, bật/tắt từng vấn đề với intensity và universe mapping) / 7 Vấn Đề (catalog sự thật cốt lõi, biểu hiện hiện đại, cách áp vào vũ trụ) / Đánh Giá (AI đánh giá chiều sâu xã hội học của 1 tập kịch bản) / Lịch Sử (theo dõi AI có cải thiện không).',
        'Mỗi vấn đề có 2 thông số: intensity (1–10) và audience_recognition (1–10), kèm universe_mapping.',
        'Có Block Preview xem block text inject vào Orchestrator.',
      ]},
      { title: 'Khi nào dùng', body: 'Sau khi vũ trụ có xã hội 7 tầng, chọn primary issue và ánh xạ từng vấn đề vào vũ trụ trước khi viết kịch bản. Tab Đánh Giá dùng sau khi có kịch bản nháp.' },
    ],
  },
  '/timeline': {
    tagline: 'Cây quyết định · Hạt giống · Phân nhánh · Cán cân quyền lực',
    description: 'Cây node quyết định + Chekhov\'s seeds + AI branching + power balance. Quản lý các nhánh rẽ narratives của vũ trụ.',
    concepts: ['Node types: Gốc 🔴 · Chính 🟡 · Phụ 🔵 · Tiềm năng ⚪ · Nhánh 🟢', '4 tab: Tổng Quan · Cây Nodes · Hạt Giống · Prompt Block'],
    detail: [
      { title: 'Mạng Lưới Sống (Living Timeline)', body: 'Cây node quyết định, hạt giống Chekhov, AI branching, power balance.' },
      { title: 'Cấu trúc / Cách hoạt động', list: [
        '4 tab: Tổng Quan (thống kê nodes, power balance bar, hạt giống chưa thu hoạch) / Cây Nodes / Hạt Giống (Chekhov\'s seeds, đếm unresolved) / Prompt Block.',
        'Node types 5 loại: Gốc (🔴, chỉ 1) / Chính (🟡) / Phụ (🔵) / Tiềm năng (⚪) / Nhánh (🟢).',
        'Node status 3 loại: Đã Xảy Ra / Tiềm Năng / Bỏ Qua.',
        'Mỗi node lưu power_balance_before và power_balance_after, kèm seeds_planted (hạt giống Chekhov gieo tại node đó).',
        '5 phases: Khai Sinh, Trỗi Dậy, Cực Thịnh, Biến Cố, Phục Sinh.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi cần lên kế hoạch nhánh cốt truyện và gieo/hồi thu hạt giống. Tab Hạt Giống cho biết đang nợ khán giả bao nhiêu câu hỏi chưa trả lời.' },
    ],
  },
  '/truth': {
    tagline: 'Tầng lương tâm — nội dung không có giá trị thực bị từ chối',
    description: '7 giao thoa Kinh Thánh = 7 cơ chế thần kinh cơ bản. "Không viết nội dung — kích hoạt não bộ." Tầng lương tâm chặn nội dung rỗng.',
    concepts: [
      '7 pattern: Sa Ngã (Cancel) · Phục Sinh (Comeback) · Tiên Tri (Prediction) · Mười Điều Răn (Community Rules) · Cám Dỗ (Temptation) · +2',
      '6 tab: 7 Giao Thoa · Kho Chân Lý · Giá Trị Vũ Trụ · Ma Trận · Kiểm Tra · Phân Tích',
    ],
    detail: [
      { title: 'Chân Lý — 7 Giao Thoa Kinh Thánh', body: '7 mẫu Kinh Thánh ánh xạ vào 7 cơ chế thần kinh (cortisol/dopamine). Tầng lương tâm chặn nội dung rỗng.' },
      { title: '7 giao thoa = 7 cơ chế thần kinh', list: [
        'Sa Ngã (Cancel Culture) — cortisol xung đột+bất công.',
        'Phục Sinh (Comeback) — dopamine transformation.',
        'Tiên Tri (Prediction) — curiosity gap.',
        'Mười Điều Răn (Community Rules) — belonging.',
        'Cám Dỗ (Temptation Arc) — moral ambiguity.',
        'Cộng Đồng Đầu Tiên (Founding Story) — identity.',
        'Ngày Tận Thế (FOMO Mechanic) — incompleteness.',
      ]},
      { title: 'Cấu trúc', list: [
        'Mỗi pattern có: scripture gốc, mechanism, cortisol/dopamine explanation, use_when, ví dụ, arc_stage tương ứng, expected_metrics.',
        '6 tab: 7 Giao Thoa Kinh Thánh / Kho Chân Lý / Giá Trị Vũ Trụ / Ma Trận / Kiểm Tra Kịch Bản / Phân Tích Hiệu Quả.',
        'Tầng lương tâm (tab values): nội dung không có giá trị thực sẽ bị từ chối — block này inject vào Orchestrator khi generate kịch bản.',
      ]},
      { title: 'Khi nào dùng', body: 'Trước khi chạy Orchestrator để set giá trị và chân lý vũ trụ. Tab Kiểm Tra và Phân Tích dùng sau khi có kịch bản nháp để đo chiều sâu giá trị.' },
    ],
  },

  // ── Sản Xuất ──
  '/production': {
    tagline: 'Kiểm soát đầu ra 5 lớp — máy tự kiểm, người chỉ duyệt sai biệt',
    description: 'Tầng 3. Pipeline 5 lớp QC: máy tự kiểm kỹ thuật → so tập mẫu → phân quyền cứng → ghi người duyệt → báo cáo pattern lỗi. Staff không phá được cấu trúc.',
    concepts: ['5 layer: L1 Tự kiểm QC · L2 So tập mẫu · L3 Phân quyền cứng · L4 Ghi duyệt · L5 Báo cáo', '3 tab: Hàng Chờ & Kiểm Duyệt · Giám Sát Jobs · Báo Cáo Nhân Viên'],
    detail: [
      { title: 'Nhà Máy Lắp Ráp (Tầng 3)', body: 'Nơi tập phim thực sự được dựng và kiểm duyệt trước khi đăng. Đây là tầng kiểm soát chất lượng cứng, đảm bảo không có tập lỗi lọt ra ngoài.' },
      { title: 'Pipeline 5 lớp QC', list: [
        'L1 Máy tự kiểm: chạy QC checklist kỹ thuật tự động, block nếu có lỗi critical.',
        'L2 So tập mẫu: dashboard so sánh tập đang làm với tập best performer để nhân viên học theo.',
        'L3 Phân quyền cứng: nhân viên chỉ được thêm transition, sửa lỗi chính tả text overlay, điều chỉnh màu nhẹ — không thể phá cấu trúc video; chỉ admin có quyền force.',
        'L4 Ghi ai duyệt: hệ thống ghi lại reviewer và kết quả QC cho mỗi lần xuất xưởng.',
        'L5 Báo cáo tự động: data tự tổng hợp ai làm tốt, ai có pattern lỗi lặp lại (chỉ admin xem).',
      ]},
      { title: '3 tab giao diện', list: [
        'Hàng Chờ & Kiểm Duyệt: danh sách tập chờ, PipelineStepper hiện giai đoạn, nút chạy QC, nút Xuất xưởng.',
        'Giám Sát Jobs: theo dõi job chạy nền.',
        'Báo Cáo Nhân Viên (chỉ admin): bảng hiệu suất từng nhân viên.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi kịch bản đã sẵn sàng và cần biến thành tập đăng, hoặc khi cần kiểm duyệt tập rough_cut trước khi publish.' },
    ],
  },
  '/formula': {
    module: 5,
    tagline: 'Kho công thức viral — tự tiến hoá theo data thực',
    description: 'Thư viện công thức viral + lifecycle tự phát hiện bão hoà (fresh → warning → saturated). Layer 5 trong Orchestrator. Module 5.',
    concepts: ['3 tab nhập: AI Nhập · Query Test · Tạo Thủ Công', 'Lifecycle: fresh → warning → saturated (auto từ data)'],
    detail: [
      { title: 'Công Nghệ Lõi (Module 5)', body: 'Thư viện các công thức viral đã được chứng minh. Orchestrator dùng thư viện này để chọn công thức phù hợp khi viết kịch bản mới.' },
      { title: 'Cấu trúc', body: 'Bên trái là Formula Library (danh sách + tìm kiếm + lọc + trạng thái bão hoà). Bên phải là panel 3 tab:', list: [
        'AI Nhập (Bot): mô tả công thức bằng văn bản tự do → AI parse thành JSON draft → xem lại → lưu.',
        'Query Test (Flask): mô phỏng xem Agent sẽ chọn công thức nào cho một tình huống.',
        'Tạo Thủ Công (Plus): form đầy đủ dành cho admin.',
      ]},
      { title: 'Vòng đời công thức', body: 'Tự động phân loại theo dữ liệu hiệu suất: fresh (còn tốt) → warning (bắt đầu yếu) → saturated (bão hoà, nên nghỉ).' },
      { title: 'Khi nào dùng', body: 'Khi muốn bổ sung công thức mới từ video reference, hoặc kiểm tra vì sao AI chọn công thức này mà không phải công thức khác.' },
      { title: 'Lưu ý', body: 'Có nút reindex để xây lại ChromaDB khi thêm/sửa nhiều — query chỉ chính xác sau khi reindex.' },
    ],
  },
  '/technique': {
    module: 6,
    tagline: 'Thư viện kỹ xảo điện ảnh — kể chuyện + hậu kỳ',
    description: 'Layer 6/6 trong Orchestrator. 2 tầng: kể chuyện (dùng khi viết scene) + hậu kỳ (FFmpeg commands + hướng dẫn staff). Module 6.',
    concepts: ['Tầng A Kể chuyện · Tầng B Hậu kỳ (FFmpeg)', '3 tab: AI Nhập · Layer 6 Test · Tạo Thủ Công'],
    detail: [
      { title: 'Kỹ Xảo (Module 6)', body: 'Thư viện kỹ thuật điện ảnh hai tầng: Kể chuyện (AI dùng khi viết cảnh) và Hậu kỳ (lệnh FFmpeg + hướng dẫn editor). Đây là layer 6/6 của Orchestrator.' },
      { title: 'Cấu trúc 2 tầng', list: [
        'Tầng A (ke_chuyen): Kỹ thuật kể chuyện — slow reveal, false ending, POV shift, time compression, contrast cut, callback, cliffhanger. AI tham khảo khi viết scene.',
        'Tầng B (hau_ky): Kỹ thuật hậu kỳ — mỗi mục có ffmpeg_command và ffmpeg_notes để editor chạy trực tiếp.',
      ]},
      { title: '3 tab bên phải', list: [
        'AI Nhập: mô tả kỹ thuật tự do → AI parse → draft → xác nhận → lưu.',
        'Layer 6 Test: xem trước block Layer 6 mà Orchestrator sẽ dựng cho một tình huống.',
        'Tạo Thủ Công: form đầy đủ cho admin.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi muốn bổ sung kỹ thuật mới (kể chuyện hoặc hậu kỳ), hoặc khi editor cần xem lệnh FFmpeg cụ thể cho một hiệu ứng.' },
    ],
  },
  '/thumbnail': {
    tagline: 'AI sinh A/B variants tâm lý học → theo CTR thực',
    description: 'Sinh 2 variant A/B mỗi tập (concept thumbnail + tiêu đề theo trigger tâm lý). Chọn A/B → ghi CTR thực tế → mini analytics. 2 tabs: theo Tập / Tất cả.',
    concepts: ['5 trigger: curiosity · fear · transform · social · identity', '2 tab: theo Tập · Tất cả'],
    detail: [
      { title: 'Thumbnail & Tiêu Đề', body: 'Module sinh A/B test cho hình thu nhỏ và tiêu đề của mỗi tập — quyết định người xem có bấm vào hay không.' },
      { title: 'Cách hoạt động', list: [
        'AI sinh 2 variant (A và B) cho mỗi Episode: mỗi variant gồm concept thumbnail (mô tả visual, màu sắc) và tiêu đề tâm lý theo 1 trong 5 trigger: curiosity, fear, transform, social, identity.',
        'Bạn chọn A hoặc B làm variant chính.',
        'Sau khi đăng, nhập CTR thực tế (0–100%) cho variant đã chọn → hệ thống ghi nhận.',
        'Mini analytics so sánh hiệu suất A vs B.',
      ]},
      { title: 'Khi nào dùng', body: 'Trước khi đăng tập, và sau khi có số liệu để đo trigger nào hoạt động tốt nhất với kênh của bạn.' },
      { title: 'Lưu ý', body: 'Sinh variant mới sẽ xoá variant cũ — chỉ chạy khi đã chốt nội dung tập. Nhập CTR chính xác để analytics có ý nghĩa.' },
    ],
  },

  // ── Dữ Liệu & Phân Phối ──
  '/distribution': {
    tagline: 'Lên lịch đa nền tảng — AI sinh caption/hashtag',
    description: 'Lifecycle 5 bước: AI sinh kế hoạch → lên lịch → đánh dấu đã đăng/thất bại/huỷ/thử lại → chỉnh sửa → gói nhiệm vụ nhân viên. 4 nền tảng.',
    concepts: ['4 nền tảng: YouTube Shorts · FB Reels · TikTok · Instagram', '4 status: Chờ đăng · Đã đăng · Thất bại · Đã huỷ'],
    detail: [
      { title: 'Phân Phối & Lịch Đăng', body: 'Quản lý toàn bộ vòng đời phân phối video lên đa nền tảng. 4 nền tảng: YouTube Shorts, Facebook Reels, TikTok, Instagram.' },
      { title: 'Vòng đời 5 bước', list: [
        'Bước 1 — AI sinh kế hoạch: AI tạo 3 tiêu đề, caption, hashtag, giờ vàng cho từng platform dựa trên nội dung tập.',
        'Bước 2 — Lên lịch: 1-click từ kế hoạch AI hoặc dùng tab Tạo Thủ Công. Hệ thống đề xuất giờ vàng qua API optimal-times.',
        'Bước 3 — Đánh dấu trạng thái: 4 trạng thái — Chờ đăng, Đã đăng (kèm URL), Thất bại, Đã huỷ. Quá hạn hiện cảnh báo đỏ.',
        'Bước 4 — Chỉnh sửa: lịch «Chờ đăng» có thể sửa tiêu đề, caption, hashtag, giờ đăng, thumbnail variant.',
        'Bước 5 — Gói nhiệm vụ nhân viên: xuất gói đầy đủ (tiêu đề, caption, hashtag, giờ đăng, checklist sau đăng, checklist pháp lý).',
      ]},
      { title: 'Khi nào dùng', body: 'Khi cần lên lịch đăng bài trên nhiều nền tảng cùng lúc, muốn AI gợi ý caption/hashtag theo từng platform, và theo dõi trạng thái đăng bài của team.' },
      { title: 'Lưu ý', body: 'Panel bên phải có 3 tab: AI Kế Hoạch, Tạo Thủ Công, Gói NV. Lịch quá hạn được đếm và hiển thị badge đỏ trên header.' },
    ],
  },
  '/analytics': {
    tagline: 'Analytics & Self-Correction — Tầng 4',
    description: 'Phân tích hiệu suất + tự kiểm điểm hệ thống. Nơi hệ thống tự sửa sai theo data thực.',
    concepts: ['3 tab: Hiệu Suất · Tự Kiểm Điểm · Bộ Nhớ AI (admin)'],
    detail: [
      { title: 'Vòng Lặp Tiến Hóa — Tầng 4', body: 'Theo dõi hiệu suất tập phim sau khi đăng và hệ thống tự kiểm điểm, đề xuất thay đổi quy tắc sáng tạo dựa trên data thật.' },
      { title: 'Cấu trúc 3 tab', list: [
        'Tab Hiệu Suất: tổng quan toàn hệ thống. Khi chọn vũ trụ, hiện chi tiết views/likes/comments/shares, biểu đồ retention 3s và 30s, tập tốt nhất và tập yếu nhất. Có form nạp metrics thủ công.',
        'Tab Tự Kiểm Điểm: Admin chọn tập rồi «Chạy Self-Correction». AI phân tích metrics so với ngưỡng KPI (retention 3s <70%, retention 30s <40%, dislikes >5%, comment tiêu cực). Nếu dưới ngưỡng, flag và đề xuất thay đổi quy tắc.',
        'Tab Bộ Nhớ AI (chỉ admin): thống kê ChromaDB, nút reindex từng vũ trụ, ô truy vấn ngữ nghĩa (semantic query) để debug.',
      ]},
      { title: 'Khi nào dùng', body: 'Sau khi đăng tập phim và có số liệu thật (views, retention, likes), vào đây để xem tập nào yếu và để AI tự đề xuất sửa quy tắc sáng tạo cho các tập sau.' },
      { title: 'Lưu ý', body: 'Tab Bộ Nhớ AI chỉ hiển thị cho role admin/manager/superadmin. Nạp metrics có thể tick «Tự động chạy Self-Correction» để kích hoạt phân tích ngay.' },
    ],
  },
  '/graph': {
    module: 7,
    tagline: 'Bản đồ tự vẽ — phát hiện lỗ hổng — chặn Orchestrator khi thiếu điều kiện',
    description: 'Đọc tất cả module → vẽ đồ thị quan hệ → phát hiện thiếu → readiness gate chặn Orchestrator nếu chưa đủ điều kiện. Module 7.',
    concepts: ['2 tab: Sức Khỏe Hệ Thống · Bản Đồ Module', 'Edge: CÓ · DÙNG · TRIGGER · YÊU CẦU · RÀNG BUỘC'],
    detail: [
      { title: 'Knowledge Graph (Module 7)', body: 'Bản đồ hệ thống tự vẽ: đọc tất cả module, phát hiện lỗ hổng, và chặn Orchestrator khi thiếu điều kiện bắt buộc.' },
      { title: 'Cấu trúc 2 tab', list: [
        'Tab Sức Khỏe Hệ Thống: thống kê toàn hệ thống (số vũ trụ bị chặn / cảnh báo / sẵn sàng). Mỗi card vũ trụ hiện tiến độ % hoàn thiện, danh sách module đạt/cảnh báo/blocker, và kế hoạch sửa có nút đi thẳng đến trang tương ứng. Modal chi tiết có nút «Kiểm Tra Orchestrator».',
        'Tab Bản Đồ Module: vẽ đồ thị các module theo 3 hàng — GLOBAL, PER-UNIVERSE, SẢN XUẤT. Mỗi node hiện trạng thái OK/Cảnh báo/Blocker và số vũ trụ đạt.',
      ]},
      { title: '5 loại quan hệ (edge)', body: 'CÓ (Universe đến Giai đoạn/Xã hội) · DÙNG (Công thức đến Kỹ xảo) · TRIGGER (Kỹ xảo đến FFmpeg) · YÊU CẦU (Stage đến Công thức cần có) · RÀNG BUỘC (Quy tắc đến Universe/Nhân vật).' },
      { title: 'Khi nào dùng', body: 'Trước khi chạy Orchestrator để sinh tập mới, kiểm tra xem vũ trụ đã đủ điều kiện chưa. Nếu có blocker, hệ thống sẽ từ chối sinh kịch bản.' },
      { title: 'Lưu ý', body: 'Có nút Auto-refresh 30 giây để theo dõi realtime. Số vũ trụ bị chặn hiện badge đỏ trên tab Sức Khỏe.' },
    ],
  },
  '/platform': {
    module: 8,
    tagline: 'Đăng thế nào để platform đẩy',
    description: '2 nguồn rule: Default best-practices + Trained Founder data. Left = thư viện rule, Right = PlatformBot chatbot. Module 8.',
    concepts: ['4 nền tảng × 7 rule: thời gian đăng · retention · caption · hashtag · engagement · tín hiệu thuật toán · insight trained'],
    detail: [
      { title: 'Thuật Toán Nền Tảng (Module 8)', body: 'Trả lời câu hỏi: đăng nội dung THẾ NÀO để platform đẩy lên. Khác với công thức viral (làm nội dung thế nào), module này quản lý quy tắc phân phối.' },
      { title: 'Cấu trúc 2 panel', list: [
        'Panel trái — Thư viện rule: chọn 1 trong 4 platform. Rule nhóm theo 7 loại: Thời gian đăng, Retention, Caption, Hashtag, Engagement, Tín hiệu thuật toán, Insight kênh. Mỗi rule có tiêu đề, nội dung, lý do, data point, priority.',
        'Panel phải — PlatformBot: chatbot nhận insight từ Founder. Founder mô tả phát hiện (VD: «đăng thứ 3 và thứ 5 view cao hơn»), AI parse thành draft rule. Founder xác nhận trước khi lưu thành rule nguồn «trained».',
      ]},
      { title: 'Hai nguồn dữ liệu', body: 'Default (mặc định): best practices seed khi khởi động app. Trained (FOUNDER): Founder tự phát hiện từ data kênh riêng qua PlatformBot, hiển thị badge «FOUNDER».' },
      { title: 'Khi nào dùng', body: 'Khi muốn hệ thống biết cách đăng trên từng platform để tối ưu reach. Founder tích lũy insight thực tế và biến thành quy tắc cho AI dùng khi sinh kế hoạch phân phối.' },
      { title: 'Lưu ý', body: 'Chỉ rule nguồn «trained» mới có nút xoá. Rule «default» không thể xoá.' },
    ],
  },
  '/events': {
    module: 17,
    tagline: 'Không chạy theo trend — lồng trend vào Vũ trụ đang có',
    description: 'Theo dõi sự kiện thực tế (định kỳ / trend MXH / xã hội / ngành nội dung) và lồng vào vũ trụ sẵn có thay vì chạy theo. Module 17.',
    concepts: ['3 mức: MỨC 1 Tích hợp tự nhiên · MỨC 2 Cần xem xét · MỨC 3 Rủi ro cao', '3 tab: Đang hoạt động · Sắp diễn ra · Tất cả'],
    detail: [
      { title: 'Radar Thực Tế (Module 17)', body: 'Phát hiện sự kiện thật ngoài đời (trend MXH, sự kiện xã hội, sự kiện ngành, sự kiện định kỳ) và lồng ghép vào Vũ trụ đang có. Triết lý: không chạy theo trend mà tích hợp tự nhiên.' },
      { title: 'Cấu trúc 3 tab', list: [
        'Tab Đang hoạt động: danh sách sự kiện trong cửa sổ thời gian. Mỗi sự kiện có thanh đếm ngược (urgency bar), loại, mức phản hồi, Universe match (kèm điểm số và angle gợi ý).',
        'Tab Sắp diễn ra: lịch sự kiện định kỳ trong 60 ngày tới.',
        'Tab Tất cả: toàn bộ lịch sử sự kiện với bộ lọc theo loại, trạng thái, tìm kiếm.',
      ]},
      { title: 'Ba mức phản ứng', list: [
        'MỨC 1 (Tích hợp tự nhiên): khớp tự nhiên với Universe, Agent tự sinh kịch bản trong 24h không cần hỏi Founder.',
        'MỨC 2 (Cần xem xét): có yếu tố phù hợp nhưng cần thận trọng, Founder duyệt trong 2h.',
        'MỨC 3 (Rủi ro cao): nhạy cảm chính trị/tôn giáo/thảm hoạ, hệ thống BLOCK hoàn toàn, chỉ báo cáo tình báo cho Founder.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi muốn nắm bắt trend hoặc sự kiện thật để lồng vào nội dung. Nhấn «Quét Radar» để AI scan Google Trends, TikTok Trends và tin tức, hoặc «Ghi nhận thủ công» để tự thêm sự kiện.' },
      { title: 'Lưu ý', body: 'Quét Radar yêu cầu quyền Admin và cần Tavily API key trong Settings. Mức 3 không bao giờ tự sinh kịch bản.' },
    ],
  },
  '/community': {
    tagline: 'Comment → AI phân tích pattern & archetype → Queue Orchestrator',
    description: '4 bước: Import comments → AI phân tích → Founder duyệt → Orchestrator đọc Queue. Biến phản hồi khán giả thành tín hiệu viết.',
    concepts: ['7 archetype: Sa Ngã · Phục Sinh · Tiên Tri · Luật Vũ Trụ · Cám Dỗ · Cộng Đồng Gốc · FOMO', '4 status: Thô · Đã phân tích · Trong hàng · Từ chối'],
    detail: [
      { title: 'Tín Hiệu Cộng Đồng', body: 'Thu thập comment từ khán giả, AI phân tích để hiểu khán giả đang muốn gì, rồi đưa ý tưởng vào hàng chờ cho Orchestrator ưu tiên khi sinh kịch bản.' },
      { title: 'Flow 4 bước', list: [
        'Bước 1 — Import comments: dán hàng loạt comment (mỗi dòng 1 comment) hoặc nhập chi tiết 1 comment với author, likes, cluster. Trạng thái ban đầu: «Thô».',
        'Bước 2 — AI phân tích: AI nhận diện pattern, sentiment, archetype, và sinh ý tưởng kịch bản (idea_summary). Tính priority_score từ likes, mức tò mò và cường độ cảm xúc.',
        'Bước 3 — Founder duyệt: tín hiệu đã phân tích có thể «Queue» (đưa vào hàng chờ) hoặc «Bỏ qua» (từ chối). Có thể khôi phục.',
        'Bước 4 — Orchestrator đọc Queue: tab «Trong hàng» hiển thị archetype đang resonating và Orchestrator Block (đoạn text inject khi sinh kịch bản).',
      ]},
      { title: 'Bảy archetype', body: 'Sa Ngã, Phục Sinh, Tiên Tri, Luật Vũ Trụ, Cám Dỗ, Cộng Đồng Gốc, FOMO — mỗi archetype gợi ý hướng kịch bản riêng.' },
      { title: 'Khi nào dùng', body: 'Khi muốn lắng nghe khán giả và biến feedback thành ý tưởng kịch bản tiếp theo. Đặc biệt hữu ích khi nhiều comment cùng hỏi một chủ đề — AI gộp thành cluster và đề xuất episode phản hồi.' },
    ],
  },

  // ── Học Tập & Vận Hành ──
  '/learning': {
    module: 12,
    tagline: 'Không hỏi = không học = chỉ là công cụ tự động',
    description: 'Check-in Queue (T+0/T+24h/T+7d) + Thư Viện Bài Học (hypothesis → emerging → rule → law). Module 12.',
    concepts: ['4 confidence tiers: Giả thuyết (1–2) · Đang hình thành (3–4) · Thành Rule (5–9) · Luật Bất Biến (≥10 lần)'],
    detail: [
      { title: 'Vòng Lặp Học Tập Chủ Động (Module 12)', body: 'Trang này bắt buộc hệ thống phải HỎI nhân viên thay vì chờ AI tự đoán. Bên trái là hàng đợi check-in (Queue), bên phải là Thư Viện Bài Học tích lũy theo thời gian.' },
      { title: 'Cấu trúc', list: [
        'Check-in Queue có 3 mốc: T+0 (ngay sau đăng — thu thập vấn đề vận hành), T+24h (dữ liệu hiệu suất sớm), T+7d (độ trung thành khán giả). Mỗi tập mới đăng, hệ thống tự tạo 3 check-in.',
        'AI tạo câu hỏi context-aware (không cố định) dựa trên khoảng trống dữ liệu trong Failure Library và công thức đang thử nghiệm. Nhân viên trả lời → AI rút ra bài học có cấu trúc.',
        'Thư Viện Bài Học có 4 thang độ tin cậy: Giả thuyết (1-2 lần) / Đang hình thành (3-4) / Thành Rule (5-9) / Luật Bất Biến (≥10 — tích hợp Bộ Luật Máu, AI áp dụng cứng).',
        'Loop Health dashboard theo dõi tỷ lệ trả lời check-in: Khoẻ mạnh / Cảnh báo / Nguy hiểm. Mục tiêu ≥70%.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi có tập mới đăng, nhân viên cần trả lời check-in. Founder xem Thư Viện Bài Học để biết AI đã học được gì, thăng cấp bài học đủ độ tin cậy lên Rule/Luật.' },
      { title: 'Lưu ý', body: 'Bài học Luật Bất Biến (≥10 lần) tự động áp dụng cứng cho mọi kịch bản. Nút Thăng cấp chạy quét toàn bộ, chuyển bài học đủ ≥5 lên ViralRule draft.' },
    ],
  },
  '/academy': {
    module: 13,
    tagline: '3 vai trò: Người Giao Việc + Người Thầy + Huấn Luyện Viên',
    description: 'Đào tạo nhân sự. Module 13 (alt numbering).',
    concepts: ['4 tab: Hồ Sơ Của Tôi (skill radar) · Bài Tập · Quy Trình Chuẩn (SOP) · Bảng Xếp Hạng (admin)'],
    detail: [
      { title: 'Học Viện Đào Tạo', body: 'Hệ thống đào tạo nhân sự với 3 vai trò: Người Giao Việc (admin giao bài), Người Thầy (AI chấm điểm), Huấn Luyện Viên (nhân viên đủ điểm dạy người mới).' },
      { title: 'Cách hoạt động / Cấu trúc', list: [
        '4 tab: Hồ Sơ Của Tôi (skill radar 10 kỹ năng, điểm mạnh/yếu, overall score) / Bài Tập (AI tạo bài theo điểm yếu — 4 cấp Quán Sát/Phân Tích/Thực Hành/Sáng Tạo — nộp bài rồi AI tự chấm /10) / Quy Trình Chuẩn (SOP assignments) / Bảng Xếp Hạng (admin only).',
        'Admin có thêm tab Quản Lý Đội: giao bài tập nhóm, ghi nhận tín hiệu kỹ năng thủ công, expire bài quá hạn.',
        '10 skill domains: Đăng đúng giờ, Chọn thumbnail, QC chính xác, Nhận biết Hook, Phân tích Retention, v.v.',
      ]},
      { title: 'Khi nào dùng', body: 'Nhân viên vào mỗi ngày để xem bài tập và SOP được giao. Admin dùng để theo dõi trình độ toàn đội và promote người đủ giỏi lên mentor (overall ≥82).' },
      { title: 'Lưu ý', body: 'Bài tập quá hạn bị expire sẽ ghi nhận tín hiệu tiêu cực vào profile. Nhân viên overall ≥82 được đánh dấu «Có thể dạy người mới».' },
    ],
  },
  '/trail': {
    module: 22,
    tagline: 'Dấu vết hoạt động — timeline kiểu GitHub',
    description: 'Log mọi hoạt động: timeline group theo ngày, actor + role badge, Override accuracy warning, weekly report. Module 22.',
    detail: [
      { title: 'Activity Trail — Dấu Vết Hoạt Động (Module 22)', body: 'Timeline kiểu GitHub ghi lại mọi hành động trong hệ thống: ai làm gì, khi nào, kết quả ra sao.' },
      { title: 'Cách hoạt động / Cấu trúc', list: [
        'Timeline group theo ngày, mỗi event card hiển thị actor name + role badge (Founder/Trainer/Nhân viên/Hệ thống) + loại hành động + kết quả (Tốt/Trung bình/Xấu/Chờ KQ).',
        'Override accuracy warning: nếu nhân viên override AI quá nhiều và tỷ lệ kết quả xấu >50%, hiện cảnh báo đỏ trên profile.',
        'Báo cáo tuần: per-actor outcome bar, breakdown hành động, accuracy %.',
        'Admin có thể ghi sự kiện thủ công, liên kết kết quả (link outcome) cho event đang chờ.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi cần xem ai đang làm gì trong hệ thống, kiểm tra quyết định override AI có đúng không, và đánh giá hiệu suất theo thời gian thực.' },
      { title: 'Lưu ý', body: 'Nút Đối chiếu KQ chạy tự động quét dữ liệu view từ TikTok/YouTube và liên kết với sự kiện xác nhận đăng tập đang chờ.' },
    ],
  },
  '/voice': {
    module: 15,
    tagline: 'Hồn của mày trong hệ thống',
    description: 'Cách mày cảm nhận cái đẹp / dở / cần tránh — RAG-indexed + inject vào Orchestrator để Agent "nghe tiếng nói" mày trước khi viết. Module 15.',
    concepts: ['7 category: Thẩm mỹ · Giọng điệu · Nhịp độ · Cảm xúc mục tiêu · Giá trị cốt lõi · Thị giác · Triết lý kể chuyện'],
    detail: [
      { title: 'Tiếng Nói Founder — Triết Lý Thẩm Mỹ (Module 15)', body: 'Không phải rule, không phải công thức. Đây là cách Founder cảm nhận cái đẹp, cái dở, cái cần tránh — được RAG-indexed và inject vào Orchestrator trước khi Agent viết kịch bản.' },
      { title: 'Cấu trúc — 7 category', list: [
        'Thẩm mỹ (màu sắc, hình ảnh, phong cách trực quan).',
        'Giọng điệu (tone — nghiêm túc, hài hước, bí ẩn).',
        'Nhịp độ (nhanh chậm, căng thẳng, thư thái).',
        'Cảm xúc mục tiêu (rùng mình, xúc động, phấn khích).',
        'Giá trị cốt lõi (kim chỉ nam sáng tạo).',
        'Thị giác (cinematography, ánh sáng, màu sắc).',
        'Triết lý kể chuyện (arc nhân vật, cấu trúc, hook, reveal).',
      ]},
      { title: 'Nhập liệu', body: 'Mỗi entry có: tiêu đề, nội dung, lý do, ví dụ tốt, điều cần tránh (anti-example), trọng số 1-10 (8-10 = luôn inject). VoiceBot chat parse entry; Quick Add form trực tiếp. RAG Semantic Search tìm triết lý phù hợp bằng vector similarity.' },
      { title: 'Khi nào dùng', body: 'Khi Founder muốn ghi lại cảm nhận thẩm mỹ, để Agent «nghe thấy tiếng nói» trước khi viết. Càng nhiều entry, kịch bản càng giống phong cách Founder.' },
      { title: 'Lưu ý', body: 'Nút Reindex chạy lại toàn bộ entry vào ChromaDB — dùng khi RAG search trả kết quả không chính xác. Entry có thể gắn toàn cầu hoặc riêng từng vũ trụ.' },
    ],
  },
  '/failure': {
    module: 16,
    tagline: 'Tao đốt tiền để mày không phải đốt nữa',
    description: 'Post-mortem mỗi thất bại → RAG-indexed → Orchestrator BIẾT TRÁNH pattern trước khi viết tập mới. Càng nhiều entries, AI càng khó tạo nội dung tệ. Module 16.',
    concepts: ['10 loại: Hook thất bại · Drop retention · Không viral · Sai thời điểm · Sai audience · Bão hoà · Lỗi kỹ thuật · Narrative vỡ · Bị phạt · Khác'],
    detail: [
      { title: 'Thư Viện Thất Bại — Post-Mortem (Module 16)', body: '«Tao đốt tiền để mày không phải đốt nữa.» Mỗi thất bại được RAG-indexed → Orchestrator biết TRÁNH pattern nào trước khi viết tập mới.' },
      { title: 'Cấu trúc — 10 loại thất bại', list: [
        'Hook thất bại (không thu hút giây đầu) · Drop retention (thoát giữa chừng) · Không viral · Sai thời điểm · Sai audience · Công thức bão hoà · Lỗi kỹ thuật · Narrative vỡ · Bị phạt platform · Khác.',
      ]},
      { title: 'Mỗi entry có', body: 'chuyện gì xảy ra, nguyên nhân gốc rễ, bài học rút ra, never again (cam kết không làm lại), retention rate, views, shares, genre, platform. FailureBot mô tả video chết bằng ngôn ngữ tự nhiên → AI tạo post-mortem có cấu trúc. Entry tự đánh dấu [AUTO] khi hệ thống tạo từ metric xấu.' },
      { title: 'Khi nào dùng', body: 'Sau khi một video không đạt kỳ vọng, ghi lại ngay để Agent không lặp lại. Càng nhiều entries, AI càng khó tạo nội dung tệ.' },
      { title: 'Lưu ý', body: 'Entry toàn cầu áp dụng cho mọi vũ trụ. Entry riêng chỉ inject khi sinh kịch bản trong vũ trụ đó.' },
    ],
  },
  '/compliance': {
    tagline: 'Bản quyền · AI asset · rủi ro style · chính sách nền tảng',
    description: 'Quản lý rủi ro pháp lý & compliance cho kênh nội dung.',
    concepts: ['Category: Bản quyền · AI Asset · Rủi ro Style · Chính sách nền tảng · An toàn kênh · Tùy chỉnh', 'Severity: Nghiêm trọng · Cao · Trung bình · Thấp'],
    detail: [
      { title: 'Legal & Compliance', body: 'Kiểm soát bản quyền, AI asset, rủi ro style, chính sách nền tảng, an toàn kênh. Ngăn nội dung vi phạm trước khi đăng.' },
      { title: 'Cấu trúc 3 tab', list: [
        'Kho Luật: CRUD luật compliance — 6 danh mục (Bản quyền, AI Asset, Rủi ro Style, Chính sách nền tảng, An toàn kênh, Tùy chỉnh).',
        'Checklist Pháp Lý: AI tạo checklist cụ thể cho từng tập dựa trên luật + nội dung.',
        'Quét Nội Dung: AI quét script/tiêu đề/mô tả/caption, trả về điểm rủi ro + danh sách vi phạm + gợi ý khắc phục.',
      ]},
      { title: 'Severity & platform', body: '4 mức severity: Nghiêm trọng / Cao / Trung bình / Thấp. 5 platform: YouTube Shorts, Facebook Reels, TikTok, Instagram, và luật áp dụng tất cả. Checklist có progress bar, đạt 100% mới nên đăng, có thể tải xuống .txt.' },
      { title: 'Khi nào dùng', body: 'Trước khi đăng bất kỳ tập nào — chạy checklist + quét nội dung. Khi phát hiện luật mới, thêm vào Kho Luật ngay.' },
      { title: 'Lưu ý', body: 'Chỉ admin mới thêm/sửa/xoá luật. Nhân viên xem ở chế độ đọc. Backend tự seed luật mặc định khi khởi động.' },
    ],
  },
  '/budget': {
    tagline: 'Chi phí · doanh thu ước tính · ROI per Universe',
    description: 'Theo dõi chi phí, ước tính doanh thu (views × CPM), tính ROI per Universe. Tự cảnh báo ROI âm, đề xuất tái phân bổ, AI phân tích. 5 tabs.',
    concepts: ['5 tab: Tổng Quan · Chi Phí · Xu Hướng · AI Phân Tích · Toàn Cục'],
    detail: [
      { title: 'Ngân Sách & ROI', body: 'Theo dõi chi phí, ước tính doanh thu (views × CPM), tính ROI per Universe. Tự động cảnh báo ROI âm và đề xuất tái phân bổ.' },
      { title: 'Cách hoạt động / Cấu trúc — 5 tab', list: [
        'Tổng Quan: ROI per Universe, tổng chi, tổng doanh thu ước tính, cảnh báo ROI âm.',
        'Chi Phí: log chi phí theo 7 danh mục (Sản xuất, AI Tools, Marketing, Phân phối, Nhân sự, Thiết bị, Khác).',
        'Xu Hướng: biểu đồ chi tiêu theo thời gian.',
        'AI Phân Tích: phân tích tự động + đề xuất tối ưu.',
        'Toàn Cục: xem aggregated tất cả Universe.',
      ]},
      { title: 'ROI color-coded', body: '≥100% (xanh lá), ≥50% (xanh), ≥0 (vàng), ≥-30% (cam), <-30% (đỏ). Doanh thu ước tính = views × CPM. Cảnh báo tự động khi ROI âm.' },
      { title: 'Khi nào dùng', body: 'Khi cần quyết định có nên tiếp tục đầu tư vào một Universe hay không, hoặc khi muốn biết chi phí đang đi đâu.' },
    ],
  },
  '/tech': {
    module: 14,
    tagline: 'Quét thế giới → phát hiện công nghệ mới → test → tích hợp',
    description: 'R&D pipeline công nghệ mới để tích hợp vào pipeline nội dung. Module 14.',
    concepts: ['5 tab: Danh Sách · Thêm Nhanh (chatbot parse) · Scan URL (crawl) · Thống Kê · Lịch Sử'],
    detail: [
      { title: 'R&D — Nghiên Cứu Công Nghệ (Module 14)', body: 'Quét thế giới bên ngoài → phát hiện công nghệ mới → đánh giá → test → tích hợp vào pipeline.' },
      { title: 'Cách hoạt động / Cấu trúc — 5 tab', list: [
        'Danh Sách: pipeline board với filter, entry detail, AI actions, test results.',
        'Thêm Nhanh: chatbot parse mô tả tự nhiên + form thủ công.',
        'Scan URL: crawl URL → AI extract discoveries → review & confirm.',
        'Thống Kê: domain breakdown + status pipeline chart.',
        'Lịch Sử: scan history log.',
      ]},
      { title: '6 trạng thái pipeline', body: 'Vừa phát hiện → Đang đánh giá → Theo dõi → Đang test → Đã tích hợp / Đã loại. Có transition graph quy định chuyển trạng thái hợp lệ.' },
      { title: 'Khi nào dùng', body: 'Khi nghe nói có công nghệ AI mới có thể áp dụng cho pipeline sản xuất nội dung. Thêm vào để theo dõi, đánh giá, test trước khi tích hợp.' },
    ],
  },
  '/sop': {
    tagline: 'Quy trình làm việc chuẩn — admin tạo, staff thực hiện',
    description: 'Admin tạo/sửa/xoá SOP + phân công; staff xem/bắt đầu/hoàn thành + tự đánh giá.',
    concepts: ['Category: Sản xuất video · QC · Đăng tải · Phân tích · Lên kế hoạch · Đào tạo · Khác', 'Status: Chờ · Đang làm · Hoàn thành · Quá hạn'],
    detail: [
      { title: 'Quy Trình Làm Việc Chuẩn (SOP)', body: 'Admin tạo SOP phân công cho nhân viên. Staff xem, bắt đầu, hoàn thành + tự đánh giá.' },
      { title: 'Cách hoạt động / Cấu trúc', list: [
        'Admin tạo SOP với các bước chi tiết (mỗi bước: what, how, standard, duration, tips), phân công cho nhân viên cụ thể, đặt deadline.',
        '7 danh mục: Sản xuất video, Kiểm tra chất lượng, Đăng tải nội dung, Phân tích số liệu, Lên kế hoạch, Đào tạo & Học tập, Khác.',
        '4 trạng thái: Chờ thực hiện → Đang thực hiện → Hoàn thành. Quá hạn nếu qua deadline.',
        'Nhân viên bắt đầu → xem từng bước → tự đánh giá sao 1-5 + ghi chú → xác nhận hoàn thành (không thể hoàn tác).',
      ]},
      { title: 'Khi nào dùng', body: 'Khi cần chuẩn hoá quy trình lặp đi lặp lại (đăng video, QC, phân tích) để nhân viên mới làm đúng ngay không cần hỏi.' },
      { title: 'Lưu ý', body: 'SOP cũng xuất hiện trong tab Quy Trình Chuẩn của AcademyPage — staff có thể thực hiện từ cả hai nơi.' },
    ],
  },
  '/employee': {
    module: 24,
    tagline: 'Hệ thống phức tạp → giao diện cực đơn giản',
    description: 'Staff: chào buổi sáng + nhiệm vụ hôm nay + từng bước + streak + huy hiệu. Admin: templates/giao việc/team overview/behavior insights. Module 24.',
    detail: [
      { title: 'Workflow Nhân Viên (Anti-Hardcore UI) (Module 24)', body: 'Triết lý: hệ thống phức tạp → giao diện cực kỳ đơn giản. Staff thấy chào buổi sáng, nhiệm vụ hôm nay, streak, huy hiệu. Admin có templates, giao việc, team overview.' },
      { title: 'Cách hoạt động / Cấu trúc', list: [
        'Staff: giao diện đơn giản với chào theo buổi (sáng/chiều/tối), nhiệm vụ hôm nay từng bước, streak liên tục, huy hiệu. Mỗi step có type-specific UI (copy text, chọn option, upload, link).',
        'Admin: tạo task templates (tái sử dụng), giao việc cho nhân viên cụ thể hoặc team, xem team overview (ai đang làm gì, progress, overdue), behavior insights.',
        '4 trạng thái: Chờ thực hiện, Đang làm, Hoàn thành, Trễ hạn.',
      ]},
      { title: 'Khi nào dùng', body: 'Nhân viên dùng mỗi ngày thay vì vào nhiều trang phức tạp. Admin dùng để giao việc nhanh và theo dõi tiến độ team.' },
      { title: 'Lưu ý', body: 'Khác với Academy (đào tạo kỹ năng) — Employee Workflow tập trung vào thực thi nhiệm vụ hàng ngày, không chấm điểm kỹ năng.' },
    ],
  },
  '/control': {
    tagline: 'Trung tâm điều khiển Anti-Hardcore (Founder/Tier 1-2)',
    description: 'Mọi nút có tooltip, mọi action là API thật (không demo). Admin-only. Nơi Founder kiểm tra/chỉnh rules, công thức, dòng thời gian, quyền nhân viên.',
    concepts: ['6 tab: Tổng Quan · Quy Tắc · Công Thức · Dòng TG · Nhân Viên · Lịch Sử (undo + value diff)'],
    detail: [
      { title: 'Trung Tâm Điều Khiển Anti-Hardcore', body: 'Chỉ Founder và Tier 1-2. Nơi điều chỉnh quy tắc, công thức, dòng thời gian, phân quyền nhân viên — mọi thay đổi có preview tác động + undo.' },
      { title: 'Cấu trúc — 6 tab', list: [
        'Tổng Quan: overview dashboard + quick actions.',
        'Quy Tắc: toggle/add/edit/search rules (7 category: general, pacing, quality, wellness, safety, content, production).',
        'Công Thức: status lifecycle (Đang dùng → Bão hoà → Khai tử/Tạm nghỉ) + saturation tracking.',
        'Dòng TG: arc stage + progress + conflict per universe.',
        'Nhân Viên: tier + per-permission toggles (4 tier: Founder/Chủ chốt/Cao cấp/Phổ thông).',
        'Lịch Sử: filterable changelog with undo + value diff.',
      ]},
      { title: 'Khi nào dùng', body: 'Khi Founder muốn thay đổi luật chơi — bật/tắt quy tắc, khai tử công thức bão hoà, thay đổi arc stage, chỉnh quyền nhân viên. Dùng preview để xem hậu quả trước khi lưu.' },
      { title: 'Lưu ý', body: 'Chỉ admin (Founder/Tier 1-2) mới truy cập được. Mỗi action gọi API thật, không có demo data. Undo mỗi thay đổi kèm diff giá trị cũ vs mới.' },
    ],
  },
  '/review': {
    module: 40,
    tagline: 'Worker → Aggregator → Judge (3-tier LLM pipeline)',
    description: 'Pipeline review 3 tầng LLM kiểm duyệt nội dung tự động trước khi xuất. Module 40.',
    concepts: ['3-tier: Worker · Aggregator · Judge'],
    detail: [
      { title: 'Review Tự Động — 3-Tier LLM Pipeline (Module 40)', body: 'Pipeline Worker → Aggregator → Judge kiểm duyệt hệ thống tự động. Worker quét code/log/metrics, Aggregator tổng hợp, Judge (LLM) ra phán quyết.' },
      { title: 'Cách hoạt động / Cấu trúc', list: [
        'Status dashboard: enabled/disabled, tổng chu trình, critical/warning count, model đang dùng, chu kỳ tự động (mỗi X giờ), Telegram alert.',
        'Cycle list: mỗi chu trình có status (Đang chạy → Tổng hợp → Phán xét → Hoàn tất / Lỗi), critical_count, warning_count, files_scanned.',
        'Cycle detail 3 tab: Kết Luận (Judge verdict — overall health score /100, recommendations), Tổng Hợp (Aggregator summary), Chi Tiết (Worker findings — từng file, severity, message, suggestion).',
      ]},
      { title: 'Severity & Learn', body: '4 mức: CRITICAL, WARNING, INFO, OK. Admin đánh dấu proposal «đã sửa» hoặc «false positive» để hệ thống học.' },
      { title: 'Khi nào dùng', body: 'Khi cần kiểm tra sức khoẻ hệ thống định kỳ hoặc sau deploy mới. Chạy review thủ công hoặc để tự động chạy theo chu kỳ.' },
      { title: 'Lưu ý', body: 'Judge verdict có overall health score — dưới 50 là đỏ cần xử lý gấp. Telegram alert tự động gửi khi có critical (nếu đã cấu hình).' },
    ],
  },
}
