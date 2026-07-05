# Đặc tả kỹ thuật: Thư Viện Kép (Dual Library System)
> **Nguồn:** 42.txt | **Vị trí:** Nhóm Nội dung — Mở rộng Module Thư viện

---

## 1. Kiến trúc Kép

```
THƯ VIỆN TỪNG VŨ TRỤ
│
├── KHO NỘI BỘ (Internal — do hệ thống tự sinh)
│   ├── 01. Biên niên sử (Lore timeline)
│   ├── 02. Hồ sơ nhân vật
│   ├── 03. Bản đồ thế giới
│   ├── 04. Kho vật phẩm
│   ├── 05. Luật lệ & cấm kỵ
│   ├── 06. Bí ẩn chưa giải
│   └── 07. Ký ức cộng đồng
│
└── KHO TƯ LIỆU THỰC TẾ (External — crawl từ thế giới thực)
    ├── 01. Tài liệu khoa học / kiến thức nền
    ├── 02. Phân tích đối thủ
    ├── 03. Hình ảnh & video tham khảo
    ├── 04. Âm thanh & nhạc
    ├── 05. Dữ liệu xã hội học & tâm lý học
    └── 06. Tài liệu trend & văn hóa
```

---

## 2. Chi tiết 6 Loại Tư liệu Thực tế

### Loại 1 — Tài liệu Khoa học / Kiến thức Nền
- **Mục đích:** Agent hiểu thật sự về chủ đề — không bịa, không sai thực tế
- **Crawl từ:** Wikipedia, Google Scholar, YouTube transcripts, National Geographic, BBC

```json
{
  "research_id": "RSC_012",
  "tieu_de": "Tai sao con nguoi khong the bo qua video chua hoan thanh",
  "nguon": "Journal of Consumer Psychology 2023",
  "ket_luan_chinh": "Nao nguoi tiet ra cortisol khi thay vong lap mo,
                      buoc phai biet ket qua truoc khi bo di",
  "ap_dung_vao": "Cong_thuc_viral",
  "da_ap_dung_o_universe": ["U_001", "U_003"],
  "hieu_qua_thuc_te": "Tang watch time trung binh 23%"
}
```

### Loại 2 — Phân tích Đối thủ

```json
{
  "competitor_id": "CP_003",
  "platform": "youtube",
  "channel": "...",
  "video_id": "...",
  "title": "...",
  "view": 2300000,
  "hook_type": "am_thanh_giat_minh",
  "format": "timelapse_60s",
  "cong_thuc_phat_hien": "So sanh truoc sau + reveal cuoi",
  "co_the_hoc": true,
  "da_ap_dung": false,
  "universe_phu_hop": ["U_002", "U_005"]
}
```

### Loại 3 — Hình ảnh & Video Tham khảo

```json
{
  "ref_id": "IMG_089",
  "url": "...",
  "style_tags": ["dark", "moody", "high_contrast"],
  "mau_chinh": ["#1A1A1A", "#8B4513", "#D4AF37"],
  "cam_xuc": "bi_an_sang_trong",
  "dung_cho_giai_doan": "cuc_thinh",
  "midjourney_prompt": "dark atmospheric underground chamber,
                         dramatic lighting, high contrast,
                         cinematic --ar 9:16 --v 6",
  "universe": "U_003"
}
```

### Loại 4 — Âm thanh & Nhạc

```json
{
  "sound_id": "SND_034",
  "ten": "Tension_Build_Dark_Orchestra",
  "url": "...",
  "bpm": 120,
  "cam_xuc": "cang_thang_tang_dan",
  "phu_hop_canh": ["xung_dot", "lo_bi_mat", "nguy_hiem"],
  "khong_dung_canh": ["vui_ve", "binh_yen"],
  "da_dung_o_tap": [15, 23, 31],
  "hieu_qua_do_duoc": "tang_retention_8_percent"
}
```

### Loại 5 — Dữ liệu Xã hội học & Tâm lý học
- **Crawl từ:** Psychology Today, Harvard Business Review, Reddit communities

### Loại 6 — Trend & Văn hóa

```json
{
  "trend_id": "TRD_045",
  "ten": "Dark academia aesthetic",
  "mo_ta": "Phong trao yeu thich khong gian co dien bi an",
  "nhan_khau_hoc": "Nu, 18-28, thich doc sach",
  "platform_manh": ["TikTok", "Pinterest", "Tumblr"],
  "reference_chinh": ["Harry Potter", "Dead Poets Society"],
  "ngon_ngu_dac_trung": ["moody", "atmospheric", "vintage"],
  "con_hieu_qua_den": "2025-Q2",
  "universe_phu_hop": ["U_003", "U_007"]
}
```

---

## 3. Hệ thống Crawl Tự động

Mỗi Universe có config crawl riêng:

```python
universe_config = {
  "universe_id": "U_003",
  "ten": "Vu tru Don nha bien thu hoang",
  "craw_sources": {
    "kien_thuc_nen": [
      "site:wikipedia.org abandoned mansion",
      "site:nationalgeographic.com urbex",
      "youtube: urban exploration documentary"
    ],
    "doi_thu": [
      "youtube_channel: @channel_abc",
      "facebook_page: page_xyz",
    ],
    "hinh_anh_ref": [
      "pinterest: dark abandoned aesthetic",
      "unsplash: abandoned mansion interior"
    ],
    "xu_huong": [
      "reddit: r/urbex",
      "twitter: #abandonedplaces"
    ]
  },
  "lich_craw": {
    "kien_thuc_nen": "monthly",
    "doi_thu": "weekly",
    "hinh_anh": "weekly",
    "xu_huong": "daily"
  }
}
```

---

## 4. Luồng Xử lý sau khi Crawl

```
RAW DATA vào
    ↓
Haiku đọc và tóm tắt
  → Lọc bỏ thứ không liên quan
  → Trích xuất thông tin cốt lõi
  → Gắn tag theo loại
    ↓
Lưu vào Vector DB (Qdrant)
  → Embed nội dung
  → Gắn metadata đầy đủ
  → Index để query nhanh
    ↓
Sonnet đánh giá
  → Thứ này có giá trị không?
  → Áp dụng vào Universe nào?
  → Ưu tiên cao / thấp?
    ↓
Lưu chính thức vào Thư viện
```

---

## 5. Cách 2 Kho Kết hợp khi Sinh Kịch bản

```
Agent cần sinh cảnh: "Nhân vật A khám phá căn phòng bị khóa"

Query KHO NỘI BỘ:
  → LOC_005: Hầm ngầm trung tâm — có 1 buồng khóa
  → ART_002: Cuốn sổ đen đang ở trong đó
  → MYS_004: Bí ẩn NV_008 liên quan đến nơi này

Query KHO TƯ LIỆU THỰC TẾ:
  → IMG_089: Ref hình ảnh hầm tối, dramatic lighting
  → SND_034: Âm thanh tension build dark orchestra
  → RSC_012: Khoa học về vòng lặp mở → giữ người xem
  → TRD_045: Dark academia aesthetic → phù hợp khán giả

Kết hợp 2 kho:
  → Cốt truyện đúng với lore đã xây dựng
  → Hình ảnh chính xác theo style đã chọn
  → Âm thanh đúng theo cảm xúc cần tạo
  → Dựa trên khoa học hành vi thực sự

Output:
  → Kịch bản có chiều sâu thật
  → Prompt hình ảnh cụ thể (MJ-ready)
  → Chỉ định âm thanh chính xác
  → Không bao giờ bịa / sai thực tế
```

---

## 6. Liên kết Module

```
Thư Viện Kép
  ← Kho Nội bộ   nhận từ Agent sau mỗi tập
  ← Kho Thực tế  nhận từ Crawler tự động (Python cron)
  → Agent query   cả 2 kho trước khi sinh kịch bản
  → Pooling Idea  nhận signal "kho hình ảnh đang thiếu cho giai đoạn X"
```
