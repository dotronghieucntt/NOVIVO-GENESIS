# Đặc tả kỹ thuật: Module Knowledge Graph
> **Nguồn:** 10.txt | **Vị trí:** Nhóm Vận hành — Module 7

---

## 1. Định nghĩa

Knowledge Graph không phải công cụ cho người dùng xem — đó là **bộ não hệ thống tự hiểu chính mình**. Trong thế giới kỹ thuật, nó còn được gọi là "System Ontology".

---

## 2. Cơ chế Tự đăng ký

Mỗi khi một thành phần trong hệ thống tồn tại, nó **tự đăng ký** vào Graph:

```
Module Kỹ Xảo KX001 tồn tại
  → Ghi node: "KX001"
  → Ghi quan hệ: "KX001 phục vụ Công thức F003"
  → Ghi quan hệ: "KX001 được dùng bởi Universe VK, VT"
  → Ghi quan hệ: "KX001 trigger FFmpeg command X"
```

Graph này **liên tục tự cập nhật** — không phải người vẽ tay.

---

## 3. Các Loại Node và Quan hệ

```
NODE (Thực thể):
  Universe      → Vũ trụ đang tồn tại
  Module        → 6 module nội dung đang có
  Formula       → Công thức viral
  KyXao         → Kỹ xảo
  Character     → Nhân vật trong Xã hội Vạn vật
  Stage         → Giai đoạn Dòng Thời Gian
  Rule          → Quy tắc sản xuất

QUAN HỆ (Edges):
  Universe → CÓ → Stage
  Universe → CÓ → XãHội
  Formula  → DÙNG → KyXao
  KyXao    → TRIGGER → FFmpegCommand
  Stage    → YÊU CẦU → Formula
  Rule     → RÀNG BUỘC → Universe
```

---

## 4. Giá trị Cốt lõi — Tự phát hiện Lỗ hổng (Flagging)

Đây là chức năng trọng tâm. Graph tự hỏi định kỳ:

```
"Universe Dọn nhà có Dòng Thời Gian chưa?"     → Chưa → FLAG 🔴
"Công thức F005 có Kỹ Xảo tương ứng chưa?"     → Chưa → FLAG 🔴
"Xã hội Vạn vật của Universe mới có Kẻ thù chưa?" → Chưa → FLAG 🔴
"Module nào chưa có data gì cả?"                → FLAG 🔴
```

Agent nhìn vào Graph → **tự biết hôm nay cần bổ sung gì** trước khi sinh kịch bản.

---

## 5. Luồng Thực tế khi Agent gặp Universe mới

```
1. Agent truy vấn Graph: "Universe này đã có gì?"
   → Có: Thư viện, Quy tắc
   → Thiếu: Dòng Thời Gian, Xã hội Vạn vật

2. Agent TỰ ĐỘNG dừng lại — KHÔNG sinh kịch bản
   → Báo lên Dashboard:
     "Universe X chưa đủ điều kiện —
      cần bổ sung Dòng Thời Gian và Xã hội Vạn vật"

3. Chatbot Huấn luyện mở ra
   → Founder điền thông tin còn thiếu
   → Graph cập nhật
   → Agent tiếp tục sinh kịch bản
```

---

## 6. Định vị trong Kiến trúc 7 Module

```
1. QUY TẮC          → Luật sản xuất
2. THƯ VIỆN         → Ký ức Vũ trụ
3. DÒNG THỜI GIAN   → Hành trình
4. XÃ HỘI VẠN VẬT  → Cấu trúc xã hội
5. CÔNG NGHỆ LÕI   → Công thức viral
6. KỸ XẢO          → Cách thực thi
7. KNOWLEDGE GRAPH  → Bản đồ hệ thống tự vẽ
                       tự phát hiện lỗ hổng
                       tự báo cáo còn thiếu gì
```

> **Module 7 không sinh nội dung** — nó đảm bảo 6 module kia **không bao giờ chạy trong trạng thái thiếu dữ liệu**.

---

## 7. Tech Stack Đề xuất

- **Neo4j** (graph DB) hoặc **NetworkX** (Python library) để lưu graph
- Cron job Python chạy định kỳ để quét và flag lỗ hổng
- Tích hợp với Dashboard để hiển thị cảnh báo đỏ cho Founder

---

## 8. Liên kết Module

```
Knowledge Graph (Module 7)
  ← đọc từ     Tất cả 6 module nội dung
  ← đọc từ     Feedback Loop (sau mỗi lần sinh kịch bản)
  → báo cáo    Dashboard Founder
  → chặn       Agent nếu dữ liệu chưa đủ
  → trigger    Chatbot Huấn luyện để bổ sung
```
