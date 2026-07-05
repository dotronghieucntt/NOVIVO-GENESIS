# Đặc tả kỹ thuật: Module Pooling Idea (Hồ Tổng Hợp / Master Brain)
> **Nguồn:** 44.txt | **Vị trí:** Hạ tầng — Lớp Điều phối trung tâm

---

## 1. Vấn đề Pooling Idea giải quyết

```
Không có Pooling:
  Module A chạy → output riêng
  Module B chạy → output riêng
  Module C chạy → output riêng
  → Agent tổng hợp thủ công → loạn, dễ bỏ sót

Có Pooling Idea:
  Mọi module đều đẩy vào 1 hồ chứa
  → Hồ tự nén và tổng hợp
  → Phòng Sáng tạo Ảo nhúng tay vào lấy ra
  → Sinh ý tưởng từ TOÀN BỘ tri thức hệ thống
  → Không bỏ sót bất kỳ tín hiệu nào
```

---

## 2. 6 Loại Tín hiệu Đầu vào

Mọi module đẩy vào pool theo chuẩn JSON:

| Loại | Nguồn module | Ý nghĩa |
|------|-------------|---------|
| **Cơ hội** | Hệ thống Mở, Sự kiện Thực tế | Có thể làm gì hay ở đây |
| **Cảnh báo** | Failure Library, Activity Trail | Có gì đó đang sai hoặc sắp sai |
| **Yêu cầu** | Cảm xúc, Ký ức cộng đồng, Khảo sát | Khán giả / hệ thống đang cần điều này |
| **Ghi nhận** | Canvas Intelligence, Feedback Loop | Điều này đang hoạt động tốt |
| **Mâu thuẫn** | Knowledge Graph, Quy tắc | Điều này xung đột với điều kia |
| **Tiềm năng** | Nghiên cứu Công nghệ, Xã hội học | Chưa ai làm nhưng có thể rất hay |

---

## 3. Schema Chuẩn của 1 Entry trong Pool

```json
{
  "pool_id": "POOL_2847",
  "timestamp": "2024-01-15T08:30:00",
  "universe": "U_003",
  "nguon_module": "he_thong_cam_xuc",
  "loai_tin_hieu": "yeu_cau",
  "do_khan_cap": "cao",
  "noi_dung": "Khan gia dang o dinh cam xuc 'lo lang' tu 3 tap.
               Chua co giai phong. Retention bat dau giam.",
  "de_xuat_hanh_dong": "Can tap tiep theo tao dinh diem cam xuc
                         giai phong tension nay",
  "du_lieu_ho_tro": {
    "retention_giam": "12%",
    "tap_bat_dau_lo_lang": 44,
    "tap_hien_tai": 47
  },
  "tag": ["cam_xuc", "retention", "gap_can_giai_quyet"],
  "da_duoc_xu_ly": false
}
```

---

## 4. Kiến trúc Động cơ Xử lý (4 Bước)

### Bước 1 — Thu thập (Chạy mỗi 15 phút)
```python
def collect_from_modules():
    new_signals = db.query("""
        SELECT * FROM pool
        WHERE da_duoc_xu_ly = false
        AND universe = current_universe
        ORDER BY do_khan_cap DESC, timestamp DESC
    """)
    return new_signals
```

### Bước 2 — Lọc & Nén (Haiku xử lý)
```
Haiku đọc toàn bộ signals mới
Nhiệm vụ:
  → Loại bỏ trùng lặp
  → Loại bỏ tín hiệu yếu / không liên quan
  → Nhóm các tín hiệu có liên quan
  → Đánh giá độ ưu tiên:
     Nhóm A: Cần xử lý ngay hôm nay
     Nhóm B: Quan trọng nhưng chưa khẩn
     Nhóm C: Lưu lại để tham khảo
```

### Bước 3 — Tổng hợp Master Prompt (Sonnet)

Đây là bước quan trọng nhất. Sonnet tạo ra **1 văn bản duy nhất** chứa TẤT CẢ context cần thiết:

```
┌─────────────────────────────────────────┐
│  MASTER PROMPT — UNIVERSE X — TẬP 47   │
├─────────────────────────────────────────┤
│  TRẠNG THÁI VŨ TRỤ:                    │
│  Giai đoạn Trỗi Dậy 60%               │
│  Cân bằng quyền lực: 60-40 Phe A      │
│                                         │
│  TÍN HIỆU TỪ MODULE:                   │
│  [Cảm xúc] Khán giả cần giải phóng    │
│  tension — 3 tập chưa có đỉnh điểm    │
│                                         │
│  [Dòng TG] Chuẩn giai đoạn này:       │
│  hồi hộp + ngạc nhiên + hy vọng       │
│                                         │
│  [Thư viện] NV_008 chưa xuất hiện     │
│  18 tập — khán giả đang hỏi           │
│                                         │
│  [Trend] Format reveal chậm đang      │
│  viral trên TikTok — chưa ai làm      │
│  trong ngách này                       │
│                                         │
│  [Failure Lib] Tránh: nhịp thoại      │
│  chậm ở đoạn giữa                     │
│                                         │
│  CƠ HỘI NHẬN THẤY:                    │
│  Tập này có thể lồng NV_008 quay lại  │
│  + tạo đỉnh điểm cảm xúc             │
│  + ăn theo format reveal chậm         │
│  = 3 vấn đề giải quyết 1 lúc          │
│                                         │
│  NHIỆM VỤ CHO PHÒNG SÁNG TẠO:        │
│  Sinh ý tưởng cho tập 47              │
│  Đáp ứng tất cả tín hiệu trên         │
└─────────────────────────────────────────┘
```

### Bước 4 — Sinh Ý tưởng (Phòng Sáng tạo nhận Master Prompt)
```
Master Prompt gửi đồng thời:
  Gemini Pro   → Viết 3 concept kịch bản khác nhau
  Flash Res.   → Nghiên cứu 5 video tương tự đang viral
  Flash Trend  → Phân tích cơ hội trend hiện tại

        ↓ (gộp về Sonnet)

Sonnet tổng hợp → chọn concept tốt nhất → sinh kịch bản
Haiku QC       → Pass/Fail
Opus           → Review nếu tập quan trọng

        ↓

Ý tưởng hoàn chỉnh → Compile timeline.json → FFmpeg
```

---

## 5. Quản trị Bộ nhớ Pool (Pool Memory)

Không bao giờ xóa tín hiệu. Gắn trạng thái vòng đời:

| Trạng thái | Ý nghĩa |
|---|---|
| `PENDING` | Chưa xử lý |
| `PROCESSED` | Đã đưa vào Master Prompt |
| `USED` | Đã được dùng để sinh ý tưởng |
| `ARCHIVED` | Đã xử lý, lưu để tham khảo |
| `FAILED` | Đã thử nhưng không hiệu quả |

> Pool trở thành **ký ức dài hạn đầy đủ nhất** của hệ thống — có thể query: *"Lần cuối tao dùng tín hiệu kiểu này là khi nào và kết quả ra sao?"*

---

## 6. Dashboard Pooling Idea

```
┌─────────────────────────────────────┐
│  POOLING IDEA — UNIVERSE X          │
├─────────────────────────────────────┤
│  Pool hiện tại: 47 signals          │
│  Cần xử lý ngay: 🔴 3              │
│  Quan trọng: 🟡 12                 │
│  Tham khảo: 🟢 32                  │
│                                     │
│  Master Prompt cuối:               │
│  08:30 sáng nay — 847 tokens       │
│                                     │
│  Ý tưởng được sinh: 3 concept      │
│  Đã chọn: Concept B               │
│  Lý do: Giải quyết 3 tín hiệu      │
│         cùng lúc                   │
│                                     │
│  [ XEM POOL ] [ XEM MASTER PROMPT ]│
└─────────────────────────────────────┘
```

---

## 7. Liên kết Module

```
Pooling Idea (Master Brain)
  ← nhận từ   16 module (tất cả đẩy signal vào)
  → xuất ra   Master Prompt cho Phòng Sáng tạo Ảo
  → lưu trữ   Pool Memory (ký ức dài hạn)
  → hiển thị  Dashboard Founder
```
