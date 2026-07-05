# Đặc tả kỹ thuật: Module Kỹ Xảo (Kể chuyện & Hậu kỳ)
> **Nguồn:** 9.txt | **Vị trí:** Nhóm Nội dung — Module 6

---

## 1. Định vị Module

```
Công thức Viral (Module 5) → trả lời "LÀM GÌ"
Kỹ Xảo (Module 6)          → trả lời "LÀM NHƯ THẾ NÀO"
```

Cùng 1 kịch bản — dùng kỹ xảo khác nhau → cảm xúc khán giả hoàn toàn khác nhau.

---

## 2. Kiến trúc 2 Tầng

### Tầng A — Kỹ Xảo Kể Chuyện (Ảnh hưởng Agent sinh kịch bản)

Kỹ thuật điện ảnh cốt lõi Agent phải biết khi viết cảnh:

| Kỹ xảo | Cơ chế | Khi nào dùng |
|--------|--------|--------------|
| **Slow reveal** | Giấu thông tin, hé lộ từng phần | Khi muốn giữ tension |
| **False ending** | Tưởng xong nhưng chưa | Tăng thời gian xem |
| **POV shift** | Đổi góc nhìn đột ngột | Tạo empathy với nhân vật |
| **Time compression** | Nhảy thời gian nhanh | Timelapse, biến đổi lớn |
| **Contrast cut** | Cắt sang cảnh đối lập | Tạo shock, hài hước |
| **Callback** | Nhắc lại chi tiết tập trước | Giữ khán giả xem series |
| **Cliffhanger nội tập** | Ngắt giữa chừng khi căng nhất | Ép xem tiếp |

### Tầng B — Kỹ Xảo Hậu Kỳ (Ảnh hưởng FFmpeg & nhân viên biên tập)

**Nhóm Chuyển cảnh:**
```
Cut thẳng       → Hành động nhanh, căng thẳng
Fade to black   → Kết thúc giai đoạn, cái chết
Whip pan        → Năng lượng cao, hài hước
Zoom punch      → Nhấn mạnh điểm quan trọng
Match cut       → 2 cảnh khác nhau nhưng hình dạng giống nhau
```

**Nhóm Âm thanh:**
```
Whoosh          → Chuyển cảnh nhanh
Heartbeat       → Tăng tension dần dần
Silence đột ngột → Shock mạnh hơn tiếng ồn
Echo giảm dần   → Kết thúc, xa dần, hồi tưởng
```

**Nhóm Màu sắc:**
```
Desaturate      → Buồn, nghèo, quá khứ
Warm tone       → Thành công, hiện tại tốt đẹp
Cool blue       → Nguy hiểm, lạnh lẽo, tương lai bất định
High contrast   → Kịch tính, đối lập giai cấp
```

**Nhóm Chữ & Đồ họa:**
```
Typewriter text → Bí ẩn, tiết lộ dần
Shake text      → Nguy hiểm, cấp bách
Counter đếm     → Tiến trình, dopamine
Highlight đỏ   → Cảnh báo, điều quan trọng
```

---

## 3. Cơ chế Liên kết Tầng A → Tầng B

```
Agent đọc kịch bản: "Cảnh nhân vật phát hiện kẻ phản bội"

→ Query Tầng A (kể chuyện):
   Gợi ý: POV shift + Silence đột ngột

→ Tầng A tự động trigger Tầng B (hậu kỳ):
   POV shift       → dùng Whip pan transition
   Silence đột ngột → cut âm nhạc tại frame X

→ Ghi vào timeline.json:
{
  "frame": 847,
  "transition": "whip_pan",
  "audio": "cut_to_silence",
  "text_effect": "none",
  "color": "desaturate_10percent"
}
```

FFmpeg đọc JSON này → **tự động dựng đúng kỹ xảo**, nhân viên không cần biết gì.

---

## 4. Schema Lưu trữ Kỹ Xảo

```json
{
  "ky_xao_id": "KX001",
  "ten": "Silence dot ngot",
  "tang": "hau_ky",
  "nhom": "am_thanh",
  "cam_xuc_tao_ra": "shock, trong vang",
  "ket_hop_tot_voi": ["POV_shift", "zoom_punch"],
  "khong_dung_voi": ["canh_hai_huoc", "tien_trinh_vui"],
  "ffmpeg_command": "afade=t=out:st={frame}:d=0.1",
  "da_dung": 23,
  "hieu_qua": {
    "tang_retention": "+12%",
    "comment_phan_ung": "cao"
  }
}
```

---

## 5. Chatbot Nhập Kỹ Xảo

```
Founder: "Tao vừa xem video nó đang nhạc vui bỗng dưng cut im lặng
          rồi zoom vào mặt nhân vật, cảm giác rất sốc"

Bot hỏi:
  → Cảnh đó đang ở đoạn nào của video?
  → Trước đó mood là gì?
  → Kết quả cảm xúc khán giả ra sao?
  → Retention ở điểm đó thế nào?

Bot parse → Founder duyệt → Lưu vào kho
```

---

## 6. Mối quan hệ Module 5 & 6

```
Công thức Viral nói: "Dùng vòng lặp mở"

Kỹ Xảo trả lời:     "Vòng lặp mở thực hiện bằng:
                       Slow reveal
                       + Whip pan transition
                       + Typewriter text
                       + Heartbeat audio"
```

---

## 7. Kiến trúc 6 Module Nhóm Nội dung

```
1. QUY TẮC        → Luật sản xuất     → System Prompt
2. THƯ VIỆN       → Ký ức Vũ trụ     → RAG Vector DB
3. DÒNG THỜI GIAN → Hành trình       → State Machine
4. XÃ HỘI VẠN VẬT → Cấu trúc xã hội → Knowledge Graph
5. CÔNG NGHỆ LÕI  → Công thức viral  → Formula DB
6. KỸ XẢO        → Cách thực thi    → Technique DB
                    (kể chuyện + hậu kỳ)
```
