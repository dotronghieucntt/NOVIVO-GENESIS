"""
Cấu hình toàn diện cho Vũ trụ iOS (ID=4) — UDA ISO Certification
Chủ đề: Nội dung B2B giáo dục về chứng nhận ISO cho doanh nghiệp Việt Nam
Platform: TikTok | Genre: Educational / B2B
"""
import sqlite3
import json
from datetime import datetime, date

DB_PATH = "content_planner.db"
UNIVERSE_ID = 4
NOW = datetime.utcnow().isoformat()

conn = sqlite3.connect(DB_PATH)
cur = conn.cursor()

print("=== CẤU HÌNH VŨ TRỤ iOS — UDA CERTIFICATION ===\n")

# ─────────────────────────────────────────────────────────────────────────────
# 1. CẬP NHẬT BẢNG UNIVERSES — voice_profile, visual_style, unspoken_laws, lore_summary
# ─────────────────────────────────────────────────────────────────────────────
print("1. Cập nhật Universe core config...")

voice_profile = json.dumps({
    "tone": "authoritative_yet_approachable",
    "style": "educational_storytelling",
    "language": "vi",
    "pace": "medium_deliberate",
    "personality_traits": [
        "chuyên nghiệp nhưng không lạnh lùng",
        "tự tin như chuyên gia 15 năm kinh nghiệm",
        "dùng ví dụ thực tế, không lý thuyết suông",
        "thừa nhận nỗi đau của khán giả trước khi đưa ra giải pháp"
    ],
    "forbidden_phrases": [
        "đơn giản thôi",
        "ai cũng biết",
        "như mọi người đều biết",
        "rõ ràng là"
    ],
    "signature_opening_types": [
        "câu hỏi gây sốc: 'Bạn biết tại sao 70% doanh nghiệp trượt audit lần đầu không?'",
        "thống kê bất ngờ: 'Mỗi năm có hơn 2.000 doanh nghiệp Việt mất hợp đồng vì thiếu ISO...'",
        "kịch bản pain: 'Hôm qua có một chủ doanh nghiệp nhắn tôi: em cần ISO trong 2 tuần...'"
    ]
}, ensure_ascii=False)

visual_style = json.dumps({
    "color_palette": {
        "primary": "#0A2463",
        "secondary": "#3E92CC",
        "accent": "#D8315B",
        "neutral": "#F4F7F9",
        "text": "#1B1B2F"
    },
    "mood": "professional_trustworthy",
    "thumbnail_style": "split_screen_problem_solution",
    "text_overlay_font": "bold_sans_serif",
    "motion_style": "smooth_deliberate_transitions",
    "forbidden_elements": [
        "quá nhiều hiệu ứng chuyển cảnh lòe loẹt",
        "nhạc nền quá ồn át lời thoại",
        "stock photo vô hồn"
    ],
    "preferred_b_roll": [
        "phòng họp doanh nghiệp",
        "nhà máy sản xuất sạch sẽ",
        "người cầm chứng chỉ ISO",
        "màn hình máy tính với dashboard quality",
        "cuộc họp audit"
    ]
}, ensure_ascii=False)

unspoken_laws = json.dumps([
    "Không bao giờ hứa 'đỗ ISO 100%' — chỉ hứa quy trình chuẩn và đồng hành",
    "Mọi video phải có ít nhất 1 case study thực tế hoặc số liệu cụ thể",
    "Khán giả là chủ doanh nghiệp — không bao giờ 'dạy đời' họ, chỉ 'chia sẻ bí quyết'",
    "Đối thủ không bao giờ được nhắc tên — chỉ đề cập 'một số đơn vị kém uy tín'",
    "Mỗi tập phải trả lời được câu hỏi: 'Xem xong tôi làm được gì ngay hôm nay?'",
    "Tone luôn lạc quan, giải pháp, không than thở hay gây hoảng loạn",
    "Logo và thương hiệu xuất hiện subtle — không quảng cáo trắng trợn",
    "Kết thúc video phải có 1 call-to-action cụ thể, không chung chung"
], ensure_ascii=False)

lore_summary = (
    "Vũ trụ nội dung tập trung vào hành trình của các doanh nghiệp Việt Nam chinh phục "
    "chuẩn chứng nhận ISO quốc tế. Nhân vật trung tâm là những chủ doanh nghiệp SME đang "
    "chịu áp lực từ khách hàng lớn, đối tác nước ngoài và quy định pháp luật. Xung đột "
    "cốt lõi: giữa 'biết mình cần ISO' và 'không biết bắt đầu từ đâu'. UDA đóng vai người "
    "dẫn đường, biến quá trình tưởng chừng phức tạp thành lộ trình rõ ràng, khả thi. "
    "Series xây dựng từ awareness → education → trust → conversion theo từng tập, "
    "mỗi tập là một 'bài học thực chiến' có thể áp dụng ngay."
)

cur.execute("""
    UPDATE universes SET
        voice_profile=?, visual_style=?, unspoken_laws=?, lore_summary=?,
        description=?, genre=?, platform=?, conflict_level=?, updated_at=?
    WHERE id=?
""", (
    voice_profile, visual_style, unspoken_laws, lore_summary,
    "Vũ trụ nội dung UDA — đồng hành doanh nghiệp Việt chinh phục chứng nhận ISO quốc tế",
    "Educational / B2B / Storytelling",
    "UDA Certification",
    4,
    NOW,
    UNIVERSE_ID
))
print(f"   ✓ Universe updated (rows: {cur.rowcount})")

# ─────────────────────────────────────────────────────────────────────────────
# 2. AUDIENCE PROFILE — Chân dung khán giả mục tiêu
# ─────────────────────────────────────────────────────────────────────────────
print("2. Tạo Audience Profile...")

cur.execute("SELECT id FROM audience_profiles WHERE universe_id=?", (UNIVERSE_ID,))
if cur.fetchone():
    cur.execute("DELETE FROM audience_profiles WHERE universe_id=?", (UNIVERSE_ID,))
    print("   (Xóa audience profile cũ)")

cur.execute("""
    INSERT INTO audience_profiles (
        universe_id, age_range_min, age_range_max, gender, locations,
        income_level, occupations, education, devices, peak_hours, platforms,
        biggest_fears, deepest_desires, self_image, desired_image,
        shame_triggers, pride_triggers, watch_motivation, watch_context,
        watch_environment, share_triggers, comment_triggers, post_watch_action,
        avg_watch_session, binge_pattern, subcultures, cultural_refs,
        meme_language, hated_things, idols, aspiration, founder_summary,
        auto_insights, confidence_score, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
""", (
    UNIVERSE_ID,
    28, 52,
    "mixed_male_dominant",
    json.dumps(["Hà Nội", "TP.HCM", "Bình Dương", "Đồng Nai", "Hải Phòng"], ensure_ascii=False),
    "Doanh thu 5-200 tỷ/năm (SME)",
    json.dumps([
        "Giám đốc / Chủ doanh nghiệp SME",
        "Quản lý chất lượng (QC/QA Manager)",
        "Trưởng phòng sản xuất / vận hành",
        "Giám đốc điều hành (COO)",
        "Trưởng nhóm EHS"
    ], ensure_ascii=False),
    "Đại học trở lên (kỹ thuật / kinh tế / quản trị)",
    json.dumps(["mobile_android_ios", "desktop_windows", "laptop"], ensure_ascii=False),
    json.dumps({"weekday": ["07:00-09:00", "12:00-13:30", "21:00-23:00"], "weekend": ["08:00-11:00"]}, ensure_ascii=False),
    json.dumps(["tiktok", "youtube", "facebook", "linkedin"], ensure_ascii=False),
    json.dumps([
        "Trượt audit ISO → mất hợp đồng với đối tác lớn",
        "Bị phạt vì vi phạm quy định chất lượng / môi trường",
        "Đối thủ cạnh tranh có ISO còn mình không có → mất khách",
        "Tốn tiền, tốn thời gian nhưng không đạt được chứng chỉ",
        "Nhân viên không hiểu quy trình → hệ thống sụp đổ sau khi chứng nhận"
    ], ensure_ascii=False),
    json.dumps([
        "Được đối tác nước ngoài / tập đoàn lớn công nhận và ký hợp đồng",
        "Xây dựng hệ thống vận hành bài bản, không phụ thuộc vào cá nhân",
        "Trở thành doanh nghiệp được niêm yết / uy tín trong ngành",
        "Bảo vệ thương hiệu và giảm thiểu rủi ro pháp lý",
        "Nhân viên tự giác tuân thủ quy trình, không cần nhắc liên tục"
    ], ensure_ascii=False),
    "Người làm việc chăm chỉ, trách nhiệm, nhưng thiếu phương pháp hệ thống",
    "Lãnh đạo bài bản, có tầm nhìn, đưa doanh nghiệp lên tầm quốc tế",
    json.dumps([
        "Bị đối tác hỏi 'doanh nghiệp bạn có ISO không?' mà không có để trả lời",
        "Tập hồ sơ ISO bừa bộn, không ai hiểu, audit viên lắc đầu",
        "Đã bỏ tiền cho công ty tư vấn 'dởm' không hiệu quả"
    ], ensure_ascii=False),
    json.dumps([
        "Khoe huy hiệu ISO mới đạt được trên LinkedIn / Facebook",
        "Ký được hợp đồng lớn vì có ISO",
        "Hệ thống chạy trơn tru, audit pass không vấn đề gì"
    ], ensure_ascii=False),
    "Học kiến thức thực tế, tiết kiệm thời gian, tránh sai lầm tốn kém",
    json.dumps(["trong giờ nghỉ trưa", "buổi tối trước khi ngủ", "trên xe đi công tác"], ensure_ascii=False),
    json.dumps(["điện thoại cá nhân", "không cần tai nghe (xem không âm thanh)"], ensure_ascii=False),
    json.dumps([
        "Thông tin 'không phải ai cũng biết' — exclusive insight",
        "Nội dung giải quyết đúng vấn đề mình đang gặp",
        "Số liệu / case study thực tế đáng tin cậy",
        "Ngắn gọn, có thể áp dụng ngay"
    ], ensure_ascii=False),
    json.dumps([
        "Khi video chạm đúng pain point → 'Đúng tình huống của tôi quá!'",
        "Khi có thông tin sai → comment đính chính (engagement cao)",
        "Khi muốn hỏi thêm chi tiết về trường hợp cụ thể của mình"
    ], ensure_ascii=False),
    "Lưu video, share cho đồng nghiệp, hoặc nhắn tin hỏi tư vấn",
    "2-4 phút mỗi video, binge 3-5 video liên tiếp nếu đúng chủ đề",
    "Xem theo chủ đề: xem tất cả video về 'ISO 9001' hoặc 'chuẩn bị audit'",
    json.dumps(["B2B professionals", "doanh nhân Việt thế hệ mới", "quality management community"], ensure_ascii=False),
    json.dumps(["tiêu chuẩn quốc tế", "lean manufacturing", "business growth mindset"], ensure_ascii=False),
    json.dumps(["'tốn tiền như đốt tiền'", "'làm cho có'", "'qua được là thôi'"], ensure_ascii=False),
    json.dumps([
        "Công ty tư vấn nói một đằng làm một nẻo",
        "ISO 'ảo' — có chứng chỉ nhưng hệ thống không chạy thực",
        "Audit viên cứng nhắc không hiểu thực tế doanh nghiệp",
        "Quy trình quá phức tạp, xa rời thực tế"
    ], ensure_ascii=False),
    json.dumps(["Founders đã xây dựng hệ thống bài bản", "Các CEO có ISO thành công"], ensure_ascii=False),
    "Xây dựng doanh nghiệp đạt chuẩn quốc tế, mở rộng ra thị trường nước ngoài",
    "Chủ doanh nghiệp SME 28-52 tuổi, áp lực từ đối tác và thị trường, cần giải pháp thực tế không lý thuyết",
    json.dumps({
        "scroll_stop_triggers": ["số liệu bất ngờ", "câu hỏi chạm đúng pain", "thumbnail problem/solution"],
        "drop_off_risk": "giây 8-15 nếu không thấy relevance ngay",
        "content_preference": "storytelling > list > tutorial"
    }, ensure_ascii=False),
    85,
    NOW, NOW
))
print(f"   ✓ Audience Profile created")

# ─────────────────────────────────────────────────────────────────────────────
# 3. DRAMA CONFIG — Công thức drama
# ─────────────────────────────────────────────────────────────────────────────
print("3. Tạo Drama Config...")

cur.execute("DELETE FROM drama_configs WHERE universe_id=?", (UNIVERSE_ID,))

cur.execute("""
    INSERT INTO drama_configs (
        universe_id, pain_points, drama_formula, controversy_questions,
        active_topics, red_line_log, evaluation_log, confidence_score,
        created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?)
""", (
    UNIVERSE_ID,
    json.dumps([
        {"id": "pp1", "pain": "Không biết ISO nào phù hợp với ngành mình", "intensity": 9, "frequency": "very_high"},
        {"id": "pp2", "pain": "Đã bỏ tiền tư vấn nhưng trượt audit lần 1", "intensity": 10, "frequency": "high"},
        {"id": "pp3", "pain": "Nhân viên không chịu làm theo quy trình mới", "intensity": 8, "frequency": "high"},
        {"id": "pp4", "pain": "Không biết chuẩn bị gì trước ngày audit", "intensity": 9, "frequency": "very_high"},
        {"id": "pp5", "pain": "Chi phí duy trì ISO hàng năm quá cao", "intensity": 7, "frequency": "medium"},
        {"id": "pp6", "pain": "Hồ sơ giấy tờ quá nhiều, không ai quản lý được", "intensity": 8, "frequency": "high"},
        {"id": "pp7", "pain": "Sếp không thấy ROI rõ ràng nên không muốn đầu tư", "intensity": 8, "frequency": "medium"}
    ], ensure_ascii=False),
    json.dumps({
        "hook_formula": "Pain → Số liệu chứng minh → Hứa hẹn giải pháp",
        "body_formula": "Case study thực tế → Nguyên nhân gốc rễ → Giải pháp từng bước",
        "climax_formula": "Kết quả cụ thể (con số) → Transformation moment",
        "tail_formula": "Bài học rút ra → CTA cụ thể → Tease tập tiếp theo",
        "emotion_arc": ["lo lắng/đồng cảm", "tò mò", "thấu hiểu", "hy vọng", "hành động"],
        "conflict_types": [
            "Doanh nghiệp vs Hệ thống (audit, quy định)",
            "Ban lãnh đạo vs Nhân viên (thay đổi thói quen)",
            "Chi phí ngắn hạn vs Lợi ích dài hạn",
            "Cách làm cũ vs Tiêu chuẩn quốc tế"
        ]
    }, ensure_ascii=False),
    json.dumps([
        "ISO có thực sự cần thiết hay chỉ là 'tờ giấy đẹp'?",
        "Tại sao nhiều công ty tư vấn ISO 'ăn tiền' nhưng không giúp được gì?",
        "Doanh nghiệp nhỏ có nên làm ISO không khi chi phí cao?",
        "Audit viên có thực sự khách quan hay bị ảnh hưởng bởi 'mối quan hệ'?",
        "Có công ty mua chứng chỉ ISO giả — làm thế nào để phân biệt?"
    ], ensure_ascii=False),
    json.dumps([
        "ISO 9001:2015 cho SME sản xuất",
        "Chuẩn bị Internal Audit lần đầu",
        "5 sai lầm phổ biến khi xây dựng hệ thống ISO",
        "So sánh ISO 9001 vs ISO 14001 vs ISO 45001",
        "ROI thực sự của chứng nhận ISO",
        "Xây dựng team ISO nội bộ hay thuê tư vấn?",
        "Audit checklist — những gì audit viên sẽ hỏi"
    ], ensure_ascii=False),
    json.dumps([], ensure_ascii=False),
    json.dumps([], ensure_ascii=False),
    82,
    NOW, NOW
))
print(f"   ✓ Drama Config created")

# ─────────────────────────────────────────────────────────────────────────────
# 4. UNIVERSE VALUES — Giá trị cốt lõi
# ─────────────────────────────────────────────────────────────────────────────
print("4. Tạo Universe Values...")

cur.execute("DELETE FROM universe_values WHERE universe_id=?", (UNIVERSE_ID,))

cur.execute("""
    INSERT INTO universe_values (
        universe_id, core_values, central_truth, lesson_per_episode,
        forbidden, value_matrix, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?)
""", (
    UNIVERSE_ID,
    json.dumps([
        {"value": "Minh bạch", "description": "Chia sẻ cả khó khăn, không chỉ thành công. Nhận sai và học từ thất bại."},
        {"value": "Thực chiến", "description": "Mọi nội dung đều có thể áp dụng ngay — không lý thuyết suông."},
        {"value": "Đồng hành", "description": "UDA không phải người bán chứng chỉ, mà là người cùng vượt qua audit."},
        {"value": "Tôn trọng", "description": "Khán giả là chuyên gia trong ngành của họ — ta chỉ bổ sung kiến thức ISO."},
        {"value": "Hệ thống", "description": "ISO là tư duy hệ thống, không phải thủ tục. Xây dựng để tồn tại lâu dài."}
    ], ensure_ascii=False),
    "Doanh nghiệp không thất bại vì thiếu chứng nhận — họ thất bại vì thiếu HỆ THỐNG. ISO là cái cớ để xây dựng hệ thống đó.",
    "Mỗi tập phải trả lời: 'Làm thế nào để doanh nghiệp của tôi vượt qua được bước này?'",
    "Phóng đại khó khăn để gây sợ hãi; hứa hẹn kết quả không thực tế; so sánh trực tiếp đối thủ; content 'biết rồi khổ lắm nói mãi'",
    json.dumps({
        "educational_value": 9,
        "entertainment_value": 6,
        "inspirational_value": 8,
        "practical_value": 10,
        "brand_value": 8,
        "notes": "Practical value phải luôn 10/10 — đây là USP cốt lõi"
    }, ensure_ascii=False),
    NOW, NOW
))
print(f"   ✓ Universe Values created")

# ─────────────────────────────────────────────────────────────────────────────
# 5. UNIVERSE CHARACTERS — Nhân vật
# ─────────────────────────────────────────────────────────────────────────────
print("5. Tạo Universe Characters...")

cur.execute("DELETE FROM universe_characters WHERE universe_id=?", (UNIVERSE_ID,))

characters = [
    {
        "role": "protagonist",
        "name": "Anh Tuấn — Chủ doanh nghiệp cơ khí",
        "description": (
            "Chủ một công ty cơ khí chính xác 50 nhân viên tại Bình Dương. "
            "Vừa mất hợp đồng với Samsung vì thiếu ISO 9001. "
            "Quyết tâm thay đổi nhưng không biết bắt đầu từ đâu. "
            "Đại diện cho 80% doanh nghiệp SME Việt đang trong hành trình này."
        ),
        "first_ep": 1,
        "last_status": "Đang trong hành trình chuẩn bị ISO",
        "is_alive": True,
        "metadata": {
            "archetype": "the_struggling_entrepreneur",
            "pain_level": 9,
            "motivation": "giữ hợp đồng với đối tác lớn",
            "transformation_arc": "từ 'làm cho có' → 'xây hệ thống thực sự'"
        }
    },
    {
        "role": "mentor",
        "name": "Chuyên gia UDA",
        "description": (
            "Chuyên gia tư vấn ISO với 15 năm kinh nghiệm, đã đồng hành hơn 500 doanh nghiệp. "
            "Không phán xét, không phức tạp hóa vấn đề. "
            "Phong cách: đặt câu hỏi đúng thay vì đưa ra câu trả lời ngay. "
            "Thường xuất hiện để giải thích 'lý do tại sao' đằng sau mỗi quy trình ISO."
        ),
        "first_ep": 1,
        "last_status": "Dẫn dắt hành trình",
        "is_alive": True,
        "metadata": {
            "archetype": "the_wise_guide",
            "credibility_signals": ["số liệu thực tế", "case study cụ thể", "thừa nhận giới hạn"],
            "speaking_style": "storytelling + practical tips"
        }
    },
    {
        "role": "antagonist",
        "name": "Hệ thống audit / Tư vấn không chuyên",
        "description": (
            "Không phải villain cụ thể mà là 'hệ thống' gây khó khăn: "
            "audit viên quá cứng nhắc, tư vấn ISO không hiểu thực tế ngành, "
            "hồ sơ thủ tục nhiêu khê. Đây là 'kẻ thù vô hình' mà doanh nghiệp phải đối mặt."
        ),
        "first_ep": 2,
        "last_status": "Ongoing obstacle",
        "is_alive": True,
        "metadata": {
            "archetype": "the_system_obstacle",
            "conflict_type": "institutional_vs_practical",
            "narrative_purpose": "tạo tension và justify nhu cầu của UDA"
        }
    },
    {
        "role": "supporter",
        "name": "Chị Lan — QC Manager",
        "description": (
            "Quản lý QC nội bộ của doanh nghiệp, người phải thực thi hệ thống ISO hàng ngày. "
            "Đại diện cho những người 'gánh' ISO trong tổ chức. "
            "Thường xuất hiện trong nội dung về document control, internal audit, CAPA."
        ),
        "first_ep": 3,
        "last_status": "Supporting protagonist",
        "is_alive": True,
        "metadata": {
            "archetype": "the_implementer",
            "key_struggles": ["nhân viên không hợp tác", "giấy tờ quá nhiều", "sếp không hiểu"],
            "target_audience_segment": "QC/QA professionals"
        }
    }
]

for char in characters:
    cur.execute("""
        INSERT INTO universe_characters (
            universe_id, role, name, description, first_ep, last_status,
            is_alive, metadata, created_at
        ) VALUES (?,?,?,?,?,?,?,?,?)
    """, (
        UNIVERSE_ID, char["role"], char["name"], char["description"],
        char["first_ep"], char["last_status"], 1 if char["is_alive"] else 0,
        json.dumps(char["metadata"], ensure_ascii=False), NOW
    ))
print(f"   ✓ {len(characters)} characters created")

# ─────────────────────────────────────────────────────────────────────────────
# 6. UNIVERSE SOCIETIES — Cấu trúc xã hội thị trường
# ─────────────────────────────────────────────────────────────────────────────
print("6. Tạo Universe Societies...")

cur.execute("DELETE FROM universe_societies WHERE universe_id=?", (UNIVERSE_ID,))

cur.execute("""
    INSERT INTO universe_societies (
        universe_id, supreme_name, supreme_description,
        angel_tier_notes, protagonist_tier_notes, social_hierarchy,
        laws_normal, laws_supreme_taboo, enemy_external, enemy_internal,
        enemy_invisible, prophet_description, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
""", (
    UNIVERSE_ID,
    "Doanh nghiệp đạt chuẩn quốc tế — Tier 1 Global Supplier",
    (
        "Tầng cao nhất: doanh nghiệp Việt đã có đủ ISO 9001/14001/45001, "
        "được Apple/Samsung/Toyota chọn làm nhà cung cấp, xuất khẩu 100+ quốc gia. "
        "Họ có hệ thống quản lý tự vận hành, không phụ thuộc vào cá nhân."
    ),
    (
        "Tier 2 — Doanh nghiệp đang tăng trưởng: đã có ISO cơ bản, "
        "đang mở rộng và nâng cấp lên các tiêu chuẩn cao hơn (IATF 16949, AS9100). "
        "Họ là 'angel tier' — đã vượt qua được giai đoạn khó khăn nhất."
    ),
    (
        "Tier 3 — SME đang trong hành trình: có khát vọng lớn, đang gặp khó khăn, "
        "chưa có ISO hoặc đang trong quá trình chuẩn bị. Đây là core audience."
    ),
    json.dumps([
        {"tier": 1, "name": "Global Standard Leaders", "description": "Đã đạt ≥3 chứng nhận, xuất khẩu trực tiếp", "count_estimate": "~5%"},
        {"tier": 2, "name": "Certified & Growing", "description": "Có ISO 9001, đang phát triển", "count_estimate": "~15%"},
        {"tier": 3, "name": "ISO Seekers", "description": "Biết cần ISO nhưng chưa bắt đầu", "count_estimate": "~40%"},
        {"tier": 4, "name": "Unaware", "description": "Chưa biết đến ISO hoặc nghĩ không cần", "count_estimate": "~40%"}
    ], ensure_ascii=False),
    json.dumps([
        "Chứng nhận phải từ tổ chức được IAF/DAkkS/UKAS công nhận",
        "Hệ thống phải được duy trì liên tục, không chỉ cho ngày audit",
        "Mọi thay đổi quy trình phải được document"
    ], ensure_ascii=False),
    "Mua chứng chỉ ISO giả mạo hoặc qua 'mối quan hệ' không qua quy trình",
    "Đối thủ cạnh tranh từ Trung Quốc/Thái Lan đã có full ISO suite, giá rẻ hơn",
    "Tư duy 'làm cho có, qua audit là thôi' — kẻ thù lớn nhất trong nội bộ",
    "Sức ì của tổ chức — thói quen cũ, nhân viên ngại thay đổi quy trình",
    (
        "Chuyên gia UDA — người đã đồng hành với 500+ doanh nghiệp, "
        "biết rõ 'mọi ngách tối' của quá trình chứng nhận ISO tại Việt Nam."
    ),
    NOW, NOW
))
print(f"   ✓ Universe Societies created")

# ─────────────────────────────────────────────────────────────────────────────
# 7. VIRAL FORMULAS — Công thức viral
# ─────────────────────────────────────────────────────────────────────────────
print("7. Tạo Viral Formulas...")

cur.execute("DELETE FROM viral_formulas WHERE universe_id=?", (UNIVERSE_ID,))

formulas = [
    {
        "name": "PAIN → PROOF → PATH",
        "formula_type": "educational",
        "psychology_mechanism": "Problem-agitation-solution. Khai thác nỗi lo sợ sẵn có, chứng minh bằng số liệu, đưa ra lộ trình rõ ràng. Khán giả cảm thấy 'cuối cùng có người hiểu vấn đề của mình'.",
        "hook_structure": "Câu hỏi pain point trực tiếp + con số bất ngờ. VD: 'Bạn biết 70% doanh nghiệp trượt audit ISO lần đầu vì lý do này không?'",
        "body_structure": "1. Mô tả scenario cụ thể (30s) → 2. Nguyên nhân gốc rễ (45s) → 3. Giải pháp từng bước (60s)",
        "climax_structure": "Case study thực tế: 'Công ty X đã áp dụng và đạt được Y trong Z tháng'",
        "tail_structure": "1 hành động cụ thể có thể làm ngay hôm nay + tease 'tập sau sẽ nói về...'",
        "best_for": json.dumps(["awareness", "education", "trust_building"], ensure_ascii=False),
        "not_for": json.dumps(["product_launch", "celebration"], ensure_ascii=False),
        "arc_stages": json.dumps(["hook_3s", "pain_agitation_15s", "proof_30s", "solution_60s", "cta_10s"], ensure_ascii=False),
        "saturation": "low",
        "saturation_detail": "Ít đối thủ dùng format này cho B2B ISO content"
    },
    {
        "name": "CHECKLIST REVEAL",
        "formula_type": "viral",
        "psychology_mechanism": "Zeigarnik Effect — liệt kê danh sách làm người xem muốn xem đến cuối. FOMO về việc 'bỏ lỡ điều quan trọng' trong checklist.",
        "hook_structure": "'5 điều audit viên SẼ kiểm tra đầu tiên khi bước vào doanh nghiệp bạn' — số cụ thể trong hook.",
        "body_structure": "Reveal từng item có sequence rõ ràng. Mỗi item = 1 sub-problem + 1 quick tip. Chèn dramatic pause trước item quan trọng nhất.",
        "climax_structure": "Item cuối cùng là 'cái mà 90% doanh nghiệp bỏ qua' — unexpected twist.",
        "tail_structure": "Offer checklist đầy đủ qua DM/link. CTA: 'Comment số 1 nếu bạn đang chuẩn bị audit'",
        "best_for": json.dumps(["high_engagement", "lead_generation", "education"], ensure_ascii=False),
        "not_for": json.dumps(["deep_narrative", "emotional_storytelling"], ensure_ascii=False),
        "arc_stages": json.dumps(["promise_3s", "list_reveal_progressive", "twist_item", "cta_offer"], ensure_ascii=False),
        "saturation": "medium",
        "saturation_detail": "Format phổ biến nhưng ít dùng cho ISO B2B — vẫn hiệu quả với audience này"
    },
    {
        "name": "CASE STUDY BREAKDOWN",
        "formula_type": "storytelling",
        "psychology_mechanism": "Social proof + narrative transportation. Khán giả đồng nhất với nhân vật case study, sống trải nghiệm của họ. 'Nếu họ làm được thì mình cũng làm được.'",
        "hook_structure": "Bắt đầu từ điểm thất bại/khủng hoảng: 'Tháng 3/2024, một công ty cơ khí Bình Dương mất 2 tỷ đồng hợp đồng vì lý do này...'",
        "body_structure": "1. Situation (context 20s) → 2. Complication (crisis 25s) → 3. Action (what they did 40s) → 4. Result (outcome 25s)",
        "climax_structure": "Moment of transformation với con số cụ thể và quote từ người trong cuộc",
        "tail_structure": "Universal lesson rút ra + 'Doanh nghiệp bạn đang ở giai đoạn nào? Comment bên dưới'",
        "best_for": json.dumps(["trust_building", "conversion", "deep_education"], ensure_ascii=False),
        "not_for": json.dumps(["quick_tips", "awareness_top_funnel"], ensure_ascii=False),
        "arc_stages": json.dumps(["crisis_open", "context", "complication", "action", "result", "lesson"], ensure_ascii=False),
        "saturation": "low",
        "saturation_detail": "Đòi hỏi nghiên cứu case study thực tế — ít đối thủ đầu tư làm"
    },
    {
        "name": "MYTH BUSTING",
        "formula_type": "controversy",
        "psychology_mechanism": "Pattern interrupt + cognitive dissonance. Phá vỡ niềm tin sai lầm phổ biến. Khán giả chia sẻ để 'cải chính' hoặc vì 'ừ đúng thật'.",
        "hook_structure": "'Nhiều người nghĩ ISO là [misconception]. Sai hoàn toàn. Đây là sự thật...'",
        "body_structure": "1. State the myth (10s) → 2. Prove it's wrong với evidence (40s) → 3. Đưa ra sự thật thực sự (30s) → 4. Tại sao myth này nguy hiểm (20s)",
        "climax_structure": "Statistical proof + expert opinion + real consequence của việc tin vào myth",
        "tail_structure": "Kêu gọi share 'nếu bạn cũng từng tin điều này' + link tài liệu đầy đủ",
        "best_for": json.dumps(["viral_sharing", "awareness", "positioning"], ensure_ascii=False),
        "not_for": json.dumps(["conversion", "bottom_funnel"], ensure_ascii=False),
        "arc_stages": json.dumps(["myth_state", "pattern_break", "evidence", "truth_reveal", "consequence", "cta_share"], ensure_ascii=False),
        "saturation": "low",
        "saturation_detail": "Ít ai làm myth-busting về ISO — high differentiation potential"
    }
]

for f in formulas:
    cur.execute("""
        INSERT INTO viral_formulas (
            name, formula_type, psychology_mechanism, hook_structure,
            body_structure, climax_structure, tail_structure, best_for,
            not_for, arc_stages, saturation, saturation_detail,
            episodes_used, use_count, is_active, universe_id,
            created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    """, (
        f["name"], f["formula_type"], f["psychology_mechanism"],
        f["hook_structure"], f["body_structure"], f["climax_structure"],
        f["tail_structure"], f["best_for"], f["not_for"], f["arc_stages"],
        f["saturation"], f["saturation_detail"],
        json.dumps([]), 0, 1, UNIVERSE_ID, NOW, NOW
    ))
print(f"   ✓ {len(formulas)} Viral Formulas created")

# ─────────────────────────────────────────────────────────────────────────────
# 8. VIRAL RULES — Quy tắc nội dung
# ─────────────────────────────────────────────────────────────────────────────
print("8. Tạo Viral Rules...")

cur.execute("DELETE FROM viral_rules WHERE universe_id=?", (UNIVERSE_ID,))

rules = [
    {"category": "hook", "title": "3s hook phải chứa con số hoặc câu hỏi", "description": "Hook đầu tiên phải có số liệu cụ thể (70%, 2 tỷ, 3 tuần) hoặc câu hỏi trực tiếp. Tránh opener chung chung như 'Xin chào các bạn'.", "constraint": json.dumps({"max_generic_openers": 0, "must_have_number_or_question": True}), "priority": 10},
    {"category": "content", "title": "Mỗi video phải có 1 action step cụ thể", "description": "Cuối mỗi video, khán giả phải biết ngay 1 việc có thể làm hôm nay. Không kết thúc bằng 'hãy tìm hiểu thêm' chung chung.", "constraint": json.dumps({"must_have_cta": True, "cta_type": "specific_action"}), "priority": 9},
    {"category": "content", "title": "Không dùng jargon ISO không giải thích", "description": "Mỗi thuật ngữ ISO lần đầu xuất hiện phải được giải thích bằng ngôn ngữ thông thường trong cùng câu.", "constraint": json.dumps({"explain_first_use": True, "forbidden_unexplained": ["CAPA", "corrective action", "nonconformity", "management review", "PDCA"]}), "priority": 8},
    {"category": "format", "title": "Video tối đa 3 phút cho nội dung education", "description": "B2B audience có ít thời gian. Video education nên dưới 3 phút. Case study có thể lên đến 5 phút. Không video nào quá 7 phút.", "constraint": json.dumps({"max_duration_education": 180, "max_duration_case_study": 300, "absolute_max": 420}), "priority": 8},
    {"category": "engagement", "title": "Chèn engagement hook ở giây 30-45", "description": "Sau hook đầu, ở giây 30-45 phải có một câu hỏi nhỏ hoặc 'plot twist' để giữ người xem không skip.", "constraint": json.dumps({"retention_hook_window": "30-45s", "types": ["question", "plot_twist", "stat_reveal"]}), "priority": 9},
    {"category": "brand", "title": "Mention UDA subtle, không quảng cáo trực tiếp", "description": "UDA được nhắc tên tối đa 2 lần/video và chỉ trong ngữ cảnh 'chúng tôi đã đồng hành' hoặc 'khách hàng UDA'. Không có câu 'liên hệ UDA ngay'.", "constraint": json.dumps({"max_brand_mentions": 2, "allowed_contexts": ["case_study_reference", "expertise_attribution"]}), "priority": 7},
    {"category": "content", "title": "Bắt buộc có social proof trong mỗi tập", "description": "Mỗi video phải có ít nhất 1 trong: con số cụ thể từ case study, quote từ doanh nghiệp đã trải qua, hoặc dữ liệu thống kê có nguồn.", "constraint": json.dumps({"required_proof_types": ["case_study_stat", "client_quote", "official_statistic"]}), "priority": 9},
    {"category": "format", "title": "Caption tối đa 3 hashtag chuyên ngành", "description": "Tránh nhồi nhét hashtag. Dùng 3-5 hashtag: 1 branded (#UDAISO), 1 category (#ISO9001), 1 audience (#chất_lượng_sản_xuất).", "constraint": json.dumps({"max_hashtags": 5, "min_hashtags": 3, "required_hashtag_types": ["branded", "category", "audience"]}), "priority": 6}
]

for r in rules:
    cur.execute("""
        INSERT INTO viral_rules (
            category, title, description, `constraint`, priority,
            is_active, created_at, updated_at, universe_id
        ) VALUES (?,?,?,?,?,?,?,?,?)
    """, (r["category"], r["title"], r["description"], r["constraint"], r["priority"], 1, NOW, NOW, UNIVERSE_ID))
print(f"   ✓ {len(rules)} Viral Rules created")

# ─────────────────────────────────────────────────────────────────────────────
# 9. PLATFORM RULES — Quy tắc TikTok B2B
# ─────────────────────────────────────────────────────────────────────────────
print("9. Tạo Platform Rules...")

cur.execute("DELETE FROM platform_rules WHERE universe_id=?", (UNIVERSE_ID,))

platform_rules = [
    {"platform": "tiktok", "rule_type": "algorithm", "title": "Tỷ lệ xem đến 3s phải đạt >80%", "content": "TikTok đánh giá video trong 3 giây đầu tiên. Nếu <80% khán giả xem qua 3s, video sẽ bị hạn chế phân phối.", "why": "Algorithm ranking signal — ảnh hưởng trực tiếp đến organic reach", "data_point": "80%+ 3s view rate = high distribution priority", "priority": 10},
    {"platform": "tiktok", "rule_type": "content_format", "title": "Aspect ratio 9:16, text safe zone 15% top/bottom", "content": "Video phải 9:16. Text quan trọng không được đặt ở 15% trên cùng (có UI TikTok) và 15% dưới cùng (có caption/buttons).", "why": "UI overlap gây mất thông tin quan trọng", "data_point": "70% users watch on mobile portrait", "priority": 9},
    {"platform": "tiktok", "rule_type": "algorithm", "title": "Post giờ vàng: 7-9h sáng, 12-13h, 20-22h", "content": "B2B audience TikTok active nhất trong giờ đi làm sớm và tối sau công việc. Weekend thêm 8-11h sáng.", "why": "Giờ vàng = initial engagement spike → algorithm boost", "data_point": "Peak engagement B2B TikTok VN: 20:00-22:00 weekday", "priority": 8},
    {"platform": "tiktok", "rule_type": "content_format", "title": "Subtitle tự động TikTok — giữ ngôn ngữ thuần Việt", "content": "TikTok tự tạo subtitle. Tránh mix Việt-Anh quá nhiều vì subtitle AI nhận dạng sai thuật ngữ kỹ thuật.", "why": "Bad subtitles giảm accessibility và tăng drop-off", "data_point": "60% TikTok users watch without sound", "priority": 7},
    {"platform": "tiktok", "rule_type": "engagement", "title": "Comment bait: đặt câu hỏi mở ở giây 45-50", "content": "Đặt câu hỏi dễ trả lời ở 2/3 video. VD: 'Doanh nghiệp bạn đang ở giai đoạn nào trong 3 giai đoạn này?' Comments tăng → algorithm boost.", "why": "Comments là engagement signal mạnh nhất trên TikTok vs likes", "data_point": "Videos with direct questions get 3x more comments", "priority": 8},
    {"platform": "tiktok", "rule_type": "content_format", "title": "Tránh nhắc đến đối thủ/tên cụ thể có thể gây kiện tụng", "content": "TikTok policy nghiêm với nội dung có thể defamation. Với B2B ISO: không nhắc tên tổ chức chứng nhận 'dởm' cụ thể.", "why": "Account risk + legal risk", "data_point": "TikTok community guidelines 2024 — defamation policy", "priority": 9}
]

for pr in platform_rules:
    cur.execute("""
        INSERT INTO platform_rules (
            platform, rule_type, source, title, content, why, data_point,
            universe_id, priority, is_active, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    """, (pr["platform"], pr["rule_type"], "manual", pr["title"], pr["content"], pr["why"], pr["data_point"], UNIVERSE_ID, pr["priority"], 1, NOW, NOW))
print(f"   ✓ {len(platform_rules)} Platform Rules created")

# ─────────────────────────────────────────────────────────────────────────────
# 10. FOUNDER VOICE ENTRIES — Giọng nói thương hiệu
# ─────────────────────────────────────────────────────────────────────────────
print("10. Tạo Founder Voice Entries...")

cur.execute("DELETE FROM founder_voice_entries WHERE universe_id=?", (UNIVERSE_ID,))

founder_entries = [
    {
        "category": "belief",
        "title": "ISO không phải tờ giấy — đó là tư duy",
        "content": "Hầu hết doanh nghiệp tiếp cận ISO như một thủ tục hành chính cần hoàn thành. Nhưng những doanh nghiệp thực sự thành công với ISO hiểu rằng đó là một cách TƯ DUY về vận hành — đặt câu hỏi 'tại sao' trước mỗi quy trình.",
        "reasoning": "Định vị UDA là người thay đổi mindset, không chỉ là người lấy chứng chỉ",
        "example": "Một xưởng sản xuất nhựa tại Đồng Nai: sau khi có ISO 9001, giảm 40% phế phẩm không phải vì 'có chứng chỉ' mà vì lần đầu tiên họ hỏi 'quy trình này để làm gì?'",
        "anti_example": "'Chúng tôi cần ISO để ký hợp đồng' — đây là lý do đúng nhưng kết quả thường kém vì không có commitment thực sự"
    },
    {
        "category": "style",
        "title": "Luôn đứng phía doanh nghiệp, không phía tiêu chuẩn",
        "content": "Khi giải thích ISO, bắt đầu từ VẤN ĐỀ thực tế của doanh nghiệp, sau đó mới giải thích tiêu chuẩn giải quyết vấn đề đó như thế nào. Không bao giờ bắt đầu bằng 'theo điều khoản 7.4 của ISO 9001...'",
        "reasoning": "Khán giả không quan tâm đến điều khoản — họ quan tâm đến vấn đề của mình",
        "example": "Thay vì: 'Điều khoản 8.5.6 yêu cầu kiểm soát thay đổi' → Dùng: 'Bạn bao giờ sản xuất ra một lô hàng rồi mới phát hiện ra ai đó đã thay đổi nguyên liệu mà không báo cáo?'",
        "anti_example": "Video mở đầu bằng 'Hôm nay chúng ta sẽ tìm hiểu về Điều khoản X của ISO Y'"
    },
    {
        "category": "value",
        "title": "Thừa nhận khi khó — không bao giờ nói ISO dễ",
        "content": "Nhiều đơn vị tư vấn nói 'ISO không khó' để thuyết phục. UDA nói thật: 'Khó. Đặc biệt 6 tháng đầu. Nhưng chúng tôi đã có 500 doanh nghiệp vượt qua — và đây là cách họ làm.'",
        "reasoning": "Credibility thông qua honesty. Khán giả B2B cực kỳ nhạy với bullshit.",
        "example": "Case study: một công ty thực phẩm mất 8 tháng chuẩn bị ISO 22000 — video kể lại đúng những khó khăn họ gặp và cách vượt qua",
        "anti_example": "'Chỉ cần 3 bước đơn giản là có ISO' — loại content này phá vỡ trust ngay lập tức"
    },
    {
        "category": "belief",
        "title": "Hệ thống tốt bảo vệ doanh nghiệp khi sếp vắng mặt",
        "content": "Một trong những ROI thực nhất của ISO: khi giám đốc đi công tác 1 tuần, mọi thứ vẫn chạy đúng. Không có ISO, mọi quyết định đều cần người có kinh nghiệm — đó là rủi ro cực kỳ cao.",
        "reasoning": "Kết nối ISO với nỗi lo sâu xa hơn của chủ doanh nghiệp: sợ doanh nghiệp phụ thuộc vào con người cụ thể",
        "example": "Doanh nghiệp logistics: CEO nhập viện 2 tuần, hệ thống vẫn hoạt động bình thường vì tất cả quy trình đã được document và train",
        "anti_example": "Chỉ nói về hợp đồng và doanh thu — bỏ qua động lực sâu xa hơn"
    },
    {
        "category": "style",
        "title": "Kết video bằng câu hỏi, không phải câu khẳng định",
        "content": "Thay vì kết video bằng 'Đây là cách đúng đắn', kết bằng 'Doanh nghiệp bạn đang gặp khó khăn ở bước nào? Comment bên dưới — tôi sẽ trả lời từng trường hợp.'",
        "reasoning": "Tạo dialogue thay vì monologue. B2B audience muốn được tư vấn cá nhân hóa.",
        "example": "'Bạn đang chuẩn bị audit tháng tới? Comment tên ngành và số nhân viên — tôi tặng bạn checklist phù hợp.'",
        "anti_example": "Kết bằng 'Like và subscribe để không bỏ lỡ video tiếp theo' — quá generic cho B2B audience"
    }
]

for fe in founder_entries:
    cur.execute("""
        INSERT INTO founder_voice_entries (
            category, title, content, reasoning, example, anti_example,
            universe_id, applies_to_genre, weight, is_active,
            created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    """, (
        fe["category"], fe["title"], fe["content"], fe["reasoning"],
        fe["example"], fe["anti_example"], UNIVERSE_ID,
        "Educational / B2B / Storytelling", 8, 1, NOW, NOW
    ))
print(f"   ✓ {len(founder_entries)} Founder Voice entries created")

# ─────────────────────────────────────────────────────────────────────────────
# 11. POWER MAP — Bản đồ quyền lực thị trường
# ─────────────────────────────────────────────────────────────────────────────
print("11. Tạo Power Map...")

cur.execute("DELETE FROM power_maps WHERE universe_id=?", (UNIVERSE_ID,))

cur.execute("""
    INSERT INTO power_maps (
        universe_id, power_absolute, power_indirect, power_executive,
        power_commons, class_count, class_mobility, class_symbols,
        class_definitions, conflict_type, conflict_faction_a, conflict_faction_b,
        conflict_balance, conflict_stakes, conflict_trigger,
        power_laws, company_tiers, company_laws, founder_beliefs,
        philosophy_summary, philosophy_brand, confidence_score,
        created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
""", (
    UNIVERSE_ID,
    json.dumps(["IAF (International Accreditation Forum)", "DAkkS / UKAS (Accreditation bodies)", "ISO Geneva (Standards body)"], ensure_ascii=False),
    json.dumps(["Tổ chức chứng nhận (CB) được công nhận", "Đại học/Học viện đào tạo ISO", "Hiệp hội ngành nghề"], ensure_ascii=False),
    json.dumps(["Audit lead của CB được công nhận", "Chuyên gia tư vấn cấp cao có LAB", "CEO doanh nghiệp đã đạt nhiều chứng nhận"], ensure_ascii=False),
    json.dumps(["QC/QA Manager trong doanh nghiệp", "Nhân viên thực thi quy trình ISO hàng ngày", "Chủ doanh nghiệp SME đang tìm hiểu"], ensure_ascii=False),
    4,
    "Có thể leo lên — bằng kiến thức, kinh nghiệm và track record",
    json.dumps({
        "tier1": "Chứng chỉ ISO suite đầy đủ + xuất khẩu trực tiếp",
        "tier2": "ISO 9001 + đang mở rộng",
        "tier3": "Đang trong quá trình chứng nhận",
        "tier4": "Chưa có ISO"
    }, ensure_ascii=False),
    json.dumps([
        {"tier": 1, "name": "Global Standard Leaders", "size_pct": 5, "characteristics": "Đa chứng nhận, xuất khẩu, ROI đã chứng minh"},
        {"tier": 2, "name": "Certified SMEs", "size_pct": 15, "characteristics": "ISO 9001, đang tăng trưởng, muốn nâng cấp"},
        {"tier": 3, "name": "ISO Seekers", "size_pct": 40, "characteristics": "Biết cần, chưa bắt đầu hoặc đang chuẩn bị"},
        {"tier": 4, "name": "Uninitiated", "size_pct": 40, "characteristics": "Chưa thấy nhu cầu hoặc cho rằng quá phức tạp/tốn kém"}
    ], ensure_ascii=False),
    "adversarial_collaborative",
    "Doanh nghiệp SME: cần chứng nhận nhưng thiếu nguồn lực và kiến thức",
    "Hệ thống chứng nhận: quy trình nghiêm ngặt, không linh hoạt với SME",
    "Hơi lệch về phía hệ thống — SME thường ở thế yếu hơn trong quá trình audit",
    "Hợp đồng, uy tín thương hiệu, khả năng tồn tại lâu dài trong chuỗi cung ứng toàn cầu",
    "Áp lực từ khách hàng lớn yêu cầu ISO như điều kiện ký hợp đồng",
    json.dumps([
        "Chứng nhận phải từ CB được IAF công nhận — không negotiable",
        "Không có shortcut nào thực sự — chỉ có 'lộ trình hiệu quả' và 'lộ trình kém hiệu quả'",
        "ROI của ISO thường xuất hiện sau 18-24 tháng từ ngày chứng nhận"
    ], ensure_ascii=False),
    json.dumps([
        {"tier_name": "Global Supplier", "revenue_min_b": 200, "required_certs": ["ISO 9001", "ISO 14001", "IATF 16949 hoặc AS9100"]},
        {"tier_name": "Regional SME Leader", "revenue_range_b": "20-200", "required_certs": ["ISO 9001"]},
        {"tier_name": "Local SME", "revenue_range_b": "5-20", "aspiring_certs": ["ISO 9001"]}
    ], ensure_ascii=False),
    json.dumps([
        "Duy trì hệ thống thực tế, không chỉ trên giấy",
        "Đào tạo nhân viên thực sự hiểu WHY, không chỉ HOW",
        "Internal audit là learning tool, không phải surveillance"
    ], ensure_ascii=False),
    json.dumps([
        "ISO không phải gánh nặng — đó là lợi thế cạnh tranh nếu làm đúng",
        "Doanh nghiệp Việt Nam hoàn toàn có thể đạt chuẩn quốc tế",
        "Minh bạch trong quy trình tạo ra trust — với cả khách hàng lẫn nhân viên"
    ], ensure_ascii=False),
    "ISO là cầu nối giữa cách doanh nghiệp Việt đang vận hành và cách doanh nghiệp thế giới đặt ra tiêu chuẩn.",
    "UDA — Đồng hành chuẩn quốc tế",
    80,
    NOW, NOW
))
print(f"   ✓ Power Map created")

# ─────────────────────────────────────────────────────────────────────────────
# 12. MACRO ARC — Arc tổng thể của series
# ─────────────────────────────────────────────────────────────────────────────
print("12. Tạo Macro Arc...")

cur.execute("DELETE FROM macro_arcs WHERE universe_id=?", (UNIVERSE_ID,))

cur.execute("""
    INSERT INTO macro_arcs (
        universe_id, current_stage, stage_progress, stage_started_ep,
        stage_notes, stage_history, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?)
""", (
    UNIVERSE_ID,
    "rising",
    0.1,
    1,
    "Series đang ở giai đoạn đầu — tập trung vào awareness và education. Mục tiêu: xây dựng audience tin tưởng trước khi push conversion.",
    json.dumps([
        {"stage": "setup", "episodes": "1-10", "goal": "Giới thiệu vũ trụ, xác lập vấn đề, build credibility"},
        {"stage": "rising", "episodes": "11-40", "goal": "Deep dives, case studies, build community, address objections"},
        {"stage": "climax", "episodes": "41-60", "goal": "Advanced topics, expert interviews, measurable transformations"},
        {"stage": "resolution", "episodes": "61+", "goal": "Sustained value delivery, alumni stories, industry authority"}
    ], ensure_ascii=False),
    NOW, NOW
))
print(f"   ✓ Macro Arc created")

# ─────────────────────────────────────────────────────────────────────────────
# 13. SEASON ARC — Season 1
# ─────────────────────────────────────────────────────────────────────────────
print("13. Tạo Season Arc...")

cur.execute("DELETE FROM season_arcs WHERE universe_id=?", (UNIVERSE_ID,))

cur.execute("""
    INSERT INTO season_arcs (
        universe_id, season_number, title, premise, boss_conflict,
        resolution, start_episode, end_episode, target_episodes,
        arc_progress, tone_start, tone_end, is_complete,
        created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
""", (
    UNIVERSE_ID,
    1,
    "Từ Zero đến Chứng nhận — Hành trình ISO đầu tiên",
    (
        "Season 1 theo dõi hành trình của một doanh nghiệp SME điển hình từ lúc "
        "chưa biết gì về ISO đến khi nhận chứng chỉ ISO 9001 đầu tiên. "
        "Mỗi tập là một bước thực tế: từ Gap Analysis → Document Control → "
        "Internal Audit → Management Review → Certification Audit."
    ),
    (
        "Conflict chính: Ban lãnh đạo muốn ISO nhanh để ký hợp đồng, "
        "nhưng nhân viên chưa hiểu và chưa commit. Tension giữa timeline pressure "
        "và việc xây dựng hệ thống thực sự có giá trị."
    ),
    (
        "Doanh nghiệp đạt chứng nhận ISO 9001 — nhưng quan trọng hơn: "
        "toàn bộ team đã hiểu TẠI SAO mỗi quy trình tồn tại. "
        "Họ không chỉ pass audit, họ thực sự vận hành theo chuẩn quốc tế."
    ),
    1, 30, 30,
    0.0,
    "lo lắng và tò mò — 'không biết bắt đầu từ đâu'",
    "tự tin và có hệ thống — 'chúng tôi đã sẵn sàng cho bất kỳ audit nào'",
    0,
    NOW, NOW
))
print(f"   ✓ Season Arc created")

# ─────────────────────────────────────────────────────────────────────────────
# 14. EVOLUTION MAP — Lộ trình phát triển
# ─────────────────────────────────────────────────────────────────────────────
print("14. Tạo Evolution Map...")

cur.execute("DELETE FROM evolution_maps WHERE universe_id=?", (UNIVERSE_ID,))

cur.execute("""
    INSERT INTO evolution_maps (
        universe_id, current_stage, stage_progress, stage_history,
        stage_definitions, social_tensions, episode_rules, episode_history,
        character_arcs, universe_laws, current_generation, generation_dna,
        generation_history, generation_theme, evolution_memory,
        signal_thresholds, active_signals, confidence_score,
        created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
""", (
    UNIVERSE_ID,
    "seed",
    15.0,
    json.dumps([], ensure_ascii=False),
    json.dumps({
        "seed": {"episodes": "1-10", "focus": "Awareness + Credibility building", "kpi": "1000 followers, 5% engagement rate"},
        "growth": {"episodes": "11-30", "focus": "Deep education + Community", "kpi": "10K followers, established thought leader"},
        "bloom": {"episodes": "31-60", "focus": "Authority + Conversion", "kpi": "50K followers, 100+ qualified leads/month"},
        "harvest": {"episodes": "61-100", "focus": "Scale + Ecosystem", "kpi": "Industry authority, speaking invitations, partnerships"}
    }, ensure_ascii=False),
    json.dumps([
        "Chi phí ISO vs ngân sách SME eo hẹp",
        "Thời gian chuẩn bị vs áp lực deadline ký hợp đồng",
        "Tiêu chuẩn quốc tế vs thực tế vận hành Việt Nam",
        "Tư vấn chuyên nghiệp vs tư vấn 'cò'"
    ], ensure_ascii=False),
    json.dumps({
        "min_episodes_per_week": 2,
        "max_episodes_per_week": 5,
        "content_mix": {
            "education": 40,
            "case_study": 30,
            "myth_busting": 15,
            "behind_scenes": 10,
            "testimonial": 5
        }
    }, ensure_ascii=False),
    json.dumps([], ensure_ascii=False),
    json.dumps({
        "protagonist_arc": "Từ overwhelmed → informed → confident → certified",
        "mentor_arc": "Build credibility dần dần qua consistency và accuracy",
        "antagonist_arc": "Hệ thống audit ngày càng được hiểu rõ → bớt đáng sợ"
    }, ensure_ascii=False),
    json.dumps([
        "Content phải luôn prioritize audience value trước brand value",
        "Consistency > Viral — 3 video/tuần đều đặn > 1 video viral/tháng",
        "Comments/DM là data — phản hồi mọi câu hỏi trong 24h"
    ], ensure_ascii=False),
    1,
    json.dumps({"theme": "education_first", "tone": "authoritative_approachable", "platform": "tiktok_b2b"}, ensure_ascii=False),
    json.dumps([], ensure_ascii=False),
    "Xây dựng authority trong ngành ISO/chứng nhận chất lượng tại Việt Nam",
    json.dumps({
        "key_learnings": [],
        "tested_formats": [],
        "failed_approaches": []
    }, ensure_ascii=False),
    json.dumps({
        "engagement_rate_alert": 2.0,
        "view_drop_alert": 30,
        "follower_growth_min_weekly": 50
    }, ensure_ascii=False),
    json.dumps([], ensure_ascii=False),
    75,
    NOW, NOW
))
print(f"   ✓ Evolution Map created")

# ─────────────────────────────────────────────────────────────────────────────
# 15. SOCIOLOGY CONFIG — Cấu hình xã hội học
# ─────────────────────────────────────────────────────────────────────────────
print("15. Tạo Sociology Config...")

cur.execute("DELETE FROM sociology_configs WHERE universe_id=?", (UNIVERSE_ID,))

cur.execute("""
    INSERT INTO sociology_configs (
        universe_id, active_issues, primary_issue, cross_connections,
        reflection_questions, last_ai_evaluation, depth_score,
        evaluation_log, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?)
""", (
    UNIVERSE_ID,
    json.dumps([
        {
            "issue": "Khoảng cách tiêu chuẩn quốc tế vs thực tế SME Việt Nam",
            "description": "ISO được thiết kế cho doanh nghiệp lớn, có resource đầy đủ. SME VN thường thiếu người, thiếu tiền, thiếu thời gian.",
            "tension_level": 9,
            "content_opportunities": ["Case study SME thành công", "Cách áp dụng lean ISO", "Ưu tiên điều khoản nào trước"]
        },
        {
            "issue": "Trust deficit với tư vấn ISO",
            "description": "Nhiều doanh nghiệp đã bị lừa bởi tư vấn thiếu kinh nghiệm. 'Tư vấn ISO' trở thành từ khóa mất uy tín.",
            "tension_level": 8,
            "content_opportunities": ["Cách chọn tư vấn uy tín", "Red flags cần tránh", "So sánh tự làm vs thuê tư vấn"]
        },
        {
            "issue": "ISO như 'quota' vs ISO như hệ thống thực sự",
            "description": "Nhiều doanh nghiệp xem ISO là thủ tục để ký hợp đồng, không phải công cụ quản lý. Điều này dẫn đến hệ thống 'ảo'.",
            "tension_level": 8,
            "content_opportunities": ["Tại sao ISO 'ảo' còn nguy hiểm hơn không có ISO", "Dấu hiệu nhận biết hệ thống ISO thực sự hoạt động"]
        }
    ], ensure_ascii=False),
    "Khoảng cách tiêu chuẩn quốc tế vs thực tế SME Việt Nam",
    json.dumps({
        "economic_social_link": "Áp lực FDI và chuỗi cung ứng toàn cầu → demand cho ISO từ B2B buyers",
        "cultural_link": "Văn hóa 'làm cho có, đối phó kiểm tra' cần được thay đổi",
        "regulatory_link": "Chính sách xuất khẩu và FTA đang tăng yêu cầu chứng nhận quốc tế"
    }, ensure_ascii=False),
    json.dumps([
        "Tại sao doanh nghiệp Việt thường chuẩn bị ISO 'lúc nước đến chân'?",
        "Ai thực sự quyết định doanh nghiệp đầu tư vào ISO: CEO hay khách hàng?",
        "Khi nào thì một doanh nghiệp 'sẵn sàng' cho ISO?",
        "Làm thế nào để tạo buy-in nội bộ khi nhân viên không muốn thay đổi quy trình?"
    ], ensure_ascii=False),
    json.dumps({}, ensure_ascii=False),
    78,
    json.dumps([], ensure_ascii=False),
    NOW, NOW
))
print(f"   ✓ Sociology Config created")

# ─────────────────────────────────────────────────────────────────────────────
# COMMIT & VERIFY
# ─────────────────────────────────────────────────────────────────────────────
conn.commit()
print("\n" + "="*60)
print("✅ TẤT CẢ CẤU HÌNH ĐÃ ĐƯỢC TẠO THÀNH CÔNG!")
print("="*60)

# Verification
print("\n📊 KIỂM TRA DỮ LIỆU:")
checks = [
    ("universes", "name='iOS'"),
    ("audience_profiles", f"universe_id={UNIVERSE_ID}"),
    ("drama_configs", f"universe_id={UNIVERSE_ID}"),
    ("universe_values", f"universe_id={UNIVERSE_ID}"),
    ("universe_characters", f"universe_id={UNIVERSE_ID}"),
    ("universe_societies", f"universe_id={UNIVERSE_ID}"),
    ("viral_formulas", f"universe_id={UNIVERSE_ID}"),
    ("viral_rules", f"universe_id={UNIVERSE_ID}"),
    ("platform_rules", f"universe_id={UNIVERSE_ID}"),
    ("founder_voice_entries", f"universe_id={UNIVERSE_ID}"),
    ("power_maps", f"universe_id={UNIVERSE_ID}"),
    ("macro_arcs", f"universe_id={UNIVERSE_ID}"),
    ("season_arcs", f"universe_id={UNIVERSE_ID}"),
    ("evolution_maps", f"universe_id={UNIVERSE_ID}"),
    ("sociology_configs", f"universe_id={UNIVERSE_ID}"),
]
for table, cond in checks:
    cur.execute(f"SELECT COUNT(*) FROM {table} WHERE {cond}")
    count = cur.fetchone()[0]
    status = "✓" if count > 0 else "✗"
    print(f"   {status} {table}: {count} row(s)")

conn.close()
print("\n🚀 Vũ trụ iOS đã sẵn sàng hoạt động!")
