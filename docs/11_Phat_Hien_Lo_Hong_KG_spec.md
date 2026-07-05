# Đặc tả kỹ thuật: Knowledge Graph — Phát hiện Lỗ hổng
> **Nguồn:** 11.txt | **Vị trí:** Nhóm Vận hành — Module 7 (bổ sung 10.txt)

---

## 1. Bối cảnh

File này là phần tiếp nối và bổ sung cho `10_Knowledge_Graph_spec.md`. Nội dung tập trung vào **cơ chế tự phát hiện lỗ hổng (Flagging System)** của Knowledge Graph — thứ biến nó từ "bản đồ tĩnh" thành "hệ thống cảnh báo sống".

---

## 2. Lặp lại Kiến trúc Node/Edge (Để tham chiếu)

```
NODE (Thực thể):
  Universe, Module, Formula, KyXao, Character, Stage, Rule

QUAN HỆ (Edges):
  Universe → CÓ → Stage
  Universe → CÓ → XãHội
  Formula  → DÙNG → KyXao
  KyXao    → TRIGGER → FFmpegCommand
  Stage    → YÊU CẦU → Formula
  Rule     → RÀNG BUỘC → Universe
```

---

## 3. Cơ chế Tự đăng ký (Auto-registration)

```
Module Kỹ Xảo KX001 tồn tại
  → Ghi node: "KX001"
  → Ghi quan hệ: "KX001 phục vụ Công thức F003"
  → Ghi quan hệ: "KX001 được dùng bởi Universe VK, VT"
  → Ghi quan hệ: "KX001 trigger FFmpeg command X"
```

Graph liên tục tự cập nhật — không phải người vẽ tay.

---

## 4. Cơ chế Flagging — Phát hiện Lỗ hổng Chủ động

Graph chạy định kỳ một loạt câu hỏi tự kiểm tra:

```python
def check_completeness():
    flags = []

    for universe in all_universes:
        if not universe.has("Dong_Thoi_Gian"):
            flags.append({
                "universe": universe.id,
                "thieu": "Dong_Thoi_Gian",
                "muc_do": "CRITICAL",
                "ly_do": "Agent se khong biet dan chuyen o giai doan nao"
            })

        if not universe.has("Xa_Hoi_Van_Vat"):
            flags.append({
                "universe": universe.id,
                "thieu": "Xa_Hoi_Van_Vat",
                "muc_do": "CRITICAL",
                "ly_do": "Agent se khong biet nhan vat nao la ai"
            })

    for formula in all_formulas:
        if not formula.has_matching("KyXao"):
            flags.append({
                "formula": formula.id,
                "thieu": "Ky_Xao_tuong_ung",
                "muc_do": "WARNING"
            })

    return flags
```

---

## 5. Luồng Xử lý khi Phát hiện Flag

```
Graph phát hiện Universe X thiếu Dòng Thời Gian
    ↓
Đẩy Flag vào Pooling Idea
  → loai_tin_hieu: "canh_bao"
  → do_khan_cap: "cao"
    ↓
Dashboard hiển thị cảnh báo 🔴
  "Universe X chưa đủ điều kiện — cần Dòng Thời Gian"
    ↓
Agent bị chặn — KHÔNG sinh kịch bản cho Universe X
    ↓
Chatbot mở ra → Founder điền thông tin
    ↓
Graph cập nhật → Flag được xóa → Agent được phép tiếp tục
```

---

## 6. Báo cáo Dashboard (Mẫu)

```
┌─────────────────────────────────────────┐
│  KNOWLEDGE GRAPH — STATUS REPORT        │
├─────────────────────────────────────────┤
│  Tổng Universe: 5                       │
│  Đủ điều kiện: 3 ✅                     │
│  Thiếu dữ liệu: 2 ⚠️                   │
│                                         │
│  CẢNH BÁO:                             │
│  🔴 Universe "Don nha" — thiếu Dòng TG │
│  🟡 Công thức F005 — chưa có Kỹ Xảo   │
│  🟡 Module Kỹ Xảo — 3 entry chưa test  │
│                                         │
│  Tổng nodes: 247                        │
│  Tổng edges: 891                        │
│  Lần cập nhật: 2 phút trước            │
└─────────────────────────────────────────┘
```

---

## 7. Nguyên tắc Cốt lõi

> **Module 7 (Knowledge Graph) không sinh nội dung** — nó đảm bảo 6 module kia **không bao giờ chạy trong trạng thái thiếu dữ liệu**. Đây là "người gác cổng" của toàn bộ hệ thống nội dung.
