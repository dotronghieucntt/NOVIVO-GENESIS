# Đặc tả kỹ thuật: Module Dòng Thời Gian (Dựa trên 4.txt)

## 1. Tổng quan & Triết lý cốt lõi
Hệ thống quản lý nội dung dựa trên triết lý "tiến hóa có kiểm soát". Mọi diễn biến trong Vũ trụ (Universe) phải tuân theo một trạng thái có hướng, không ngẫu nhiên, không lặp lại.

## 2. Kiến trúc Dòng thời gian (3 Tầng)
Hệ thống dòng thời gian được phân rã thành 3 tầng:
1. **Macro Arc (Vòng đời Vũ trụ):** Hành trình lớn bao trùm toàn bộ một kênh/vũ trụ.
2. **Season Arc (Từng mùa):** Hành trình nhỏ, kéo dài 30-50 tập, có điểm bắt đầu và kết thúc rõ ràng (VD: Đánh bại 1 boss, vượt qua 1 biến cố).
3. **Episode Arc (Từng tập):** Mỗi tập là một bước tiến nhỏ đóng góp vào tiến trình của Season Arc. Không có tập nào đứng yên về mặt cốt truyện.

## 3. Các Giai đoạn Phổ quát (5 Giai đoạn)
Mọi vũ trụ đều đi qua 5 trạng thái phát triển, nhằm tạo ra sự đồng cảm và tò mò cho khán giả:
1. **Khai Sinh:** Hoang sơ, nghèo nàn, hỗn loạn.
2. **Trỗi Dậy:** Bắt đầu có trật tự, manh nha sức mạnh.
3. **Cực Thịnh:** Đỉnh cao, giàu có, sang trọng.
4. **Biến Cố:** Khủng hoảng, mất mát, đối mặt thử thách lớn.
5. **Phục Sinh:** Vượt qua khó khăn, đạt đến một tầm vóc mới.

## 4. Tích hợp Hệ thống NOVIVO GENESIS (Database Schema & Agent Logic)

### 4.1. Cập nhật Database
Thêm cấu trúc lưu trữ trạng thái hiện tại vào Database:
```json
{
  "universe": "ten_vu_tru",
  "macro_arc": {
    "current_stage": 2, // Giai đoạn 1-5
    "stage_progress": 0.4, // Tiến độ 0.0 - 1.0
    "total_episodes": 47,
    "stage_started_at": 12
  }
}
```

### 4.2. Logic truy vấn của Agent
Khi Agent sinh kịch bản, việc **bắt buộc đầu tiên** là truy vấn trạng thái Dòng Thời Gian. 
- Input: Trạng thái hiện tại của Vũ trụ (VD: Giai đoạn 2, 40%).
- Constraint (Ràng buộc): Kịch bản sinh ra phải phản ánh đúng trạng thái này, nghiêm cấm sinh nội dung thụt lùi (quay lại giai đoạn 1) hoặc nhảy cóc (tiến thẳng lên giai đoạn 3).

## 5. Kết luận Định vị Module
**Module Dòng Thời Gian** là module cốt lõi thứ 3 của hệ thống, đóng vai trò cung cấp *State query* (Truy vấn trạng thái hiện tại). Cùng với Module Quy tắc (System Prompt) và Module Thư viện (RAG), chúng đảm bảo Agent không bao giờ tạo ra kịch bản ngẫu nhiên hay phi logic.
