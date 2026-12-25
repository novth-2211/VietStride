# Phương pháp M9, phiên bản m9-2

Chốt ngày 2026-12-25, **trước** khi tính kết quả của bất kỳ loại tin nào bằng phương pháp này. Bằng chứng: commit chứa tài liệu này có trước lần chạy đầu tiên; bước tính kết quả trong `.github/workflows/thu-2d.yml` chỉ chạy khi tài liệu này đã có trong kho.

Giới hạn cần nói rõ: kết quả của phương pháp cũ (m9-1) trên cùng dữ liệu đã được xem trước đó. Vì vậy mọi kết quả từ 01/2024 tới ngày chốt là **trong mẫu**. Chỉ sự kiện công bố **sau 2026-12-25** mới là kiểm định ngoài mẫu.

## 1. Chuẩn so sánh

| Mã | Chuẩn | Vai trò |
|---|---|---|
| `mt` | Nhóm đối chứng tương đồng | **Chuẩn chính.** Ý nghĩa thống kê chỉ xét ở đây |
| `tt` | Cổ phiếu thông thường: trung vị mọi mã đủ thanh khoản | Kiểm tra chéo: phải cùng chiều với chuẩn chính |
| `sec` | Trung vị ngành | Tham khảo |
| `ix` | VN-Index | Tham khảo; chuẩn thụ động của phần mô phỏng |

**Nhóm đối chứng tương đồng:** cùng ngành, không có cùng loại tin trong cùng phiên, gần nhất về ba đại lượng đo **tới phiên liền trước tin**:

- vốn hóa (giá chưa điều chỉnh × số cổ phiếu; số cổ phiếu = lợi nhuận 4 quý / EPS của quý gần nhất đã công bố);
- giá trị giao dịch bình quân 60 phiên;
- biến động 60 phiên.

Khoảng cách chia cho thang cố định (1,5 / 1,5 / 0,4 theo logarit), bình quân bình phương không quá 1. Lấy 5 mã gần nhất; chỉ có 3 hoặc 4 mã thì lấy 3; ít hơn thì không so. Số mã luôn lẻ, vì trung vị của số mã chẵn bị đẩy lên khi lợi nhuận phân bố lệch phải.

## 2. Hai phép đo

**A. Phản ứng thị trường:** từ giá đóng cửa ngay trước tin tới giá đóng cửa phiên thứ 1, 5, 20, 60. Không phải lợi nhuận có thể đạt được.

**B. Giao dịch mô phỏng.** Luôn báo riêng bốn số: tuyệt đối và vượt trội, mỗi loại trước và sau chi phí.

- Đối chứng cũng là giao dịch mô phỏng, dùng cùng giờ nhận tin và cùng quy tắc vào lệnh, thời gian giữ, thanh khoản, giá trần, giá sàn, phí, thuế, trượt giá.
- Trước chi phí chỉ so với trước chi phí. Sau chi phí chỉ so với sau chi phí.
- Chuẩn thụ động để riêng: mua và giữ VN-Index cùng khoảng thời gian, trước và sau chi phí. Chỉ số không gồm cổ tức và không mua trực tiếp được.
- Độ trễ 35 phút là **giả định**, không phải hiệu suất thực tế của VietStride.
- Độ nhạy: nhận tin ngay; trễ 120 phút; mua giá đóng cửa cùng phiên nếu nhận tin trước 14:30; trễ thêm 1 phiên; trễ thêm 3 phiên. Kho chỉ có giá ngày, nên độ trễ tính bằng phút chỉ có tác dụng khi làm đổi phiên vào lệnh.

## 3. Thống kê

- Giá trị nêu ra: trung vị các **sự kiện**.
- Cụm độc lập: cùng loại tin và (cùng phiên và cùng ngành, hoặc cùng mã với cửa sổ chồng nhau). Dưới 30 cụm: không nêu kết quả.
- Khoảng tin cậy 95%: lấy mẫu lại 1.000 lần theo cụm và theo khối thời gian, dùng khoảng rộng hơn.
- Nhiều phép so: Benjamini–Hochberg 10%, chỉ trên chuẩn chính.
- Mã rời sàn trong cửa sổ được giữ lại, tính tới giá cuối cùng, đếm riêng.

Chỉ ghi **"khác biệt rõ"** khi đủ cả sáu điều kiện: có ý nghĩa sau hiệu chỉnh ở chuẩn chính; cùng chiều với cổ phiếu thông thường; từ 20 khối thời gian; từ 70% sự kiện có đối chứng; không đổi chiều khi bỏ tin chồng nhau; cửa sổ đã qua kiểm định ngày ngẫu nhiên.

## 4. Kiểm định ngày ngẫu nhiên (giả dược)

Mỗi lần xuất bản đầy đủ: 20 hạt giống, mỗi hạt 4.000 cặp (mã, phiên) chọn đều trong mọi cặp đủ thanh khoản. Một cửa sổ **đạt** khi ở cả chuẩn chính và cổ phiếu thông thường:

- độ lệch bình quân không quá 0,15% (bằng 1/4 chi phí thấp nhất của một vòng mua bán);
- không quá 10% số hạt giống có khoảng tin cậy không chứa 0.

Không bao giờ trừ độ lệch này vào kết quả. Các hạt giống dùng chung một giai đoạn lịch sử, nên "đạt" chỉ nói phép đo không tự lệch, không nói kết quả sẽ lặp lại.

**Cửa sổ 60 phiên không dùng cho chấm điểm và tín hiệu**, kể cả khi đạt kiểm định trên, vì chưa đủ 20 khối thời gian không chồng nhau.

## 5. Vì sao đổi cách tính so với m9-1

Chẩn đoán bằng 40 hạt giống, chỉ dùng ngày ngẫu nhiên ([lần chạy 51765386326](https://github.com/novth-2211/VietStride/actions/runs/51765386326), `tools/m9-diag.js`). Độ lệch bình quân ở 60 phiên so với cổ phiếu thông thường:

| Cách lấy mẫu | Trung vị theo cụm (m9-1) | Trung vị theo sự kiện (m9-2) |
|---|---|---|
| Chọn mã rồi chọn ngày (m9-1) | +0,286% (từ −0,30% đến +1,03%) | −0,104% |
| Chọn đều cặp mã, phiên (m9-2) | +0,196% | **−0,021%** (từ −0,55% đến +0,64%) |

- Trên toàn bộ các cặp, không lấy mẫu, trung vị là 0,000%: chuẩn so sánh không tự lệch.
- Cách tính theo cụm lệch vì hai lý do: cụm có số tin chẵn lấy trung bình hai giá trị giữa, bị đẩy lên khi lợi nhuận lệch phải; và cụm nhỏ được tính nặng bằng cụm lớn.
- Con số +0,78% trước đây là của **một** hạt giống. Phần lớn là may rủi của lần chọn đó, phần còn lại là độ lệch do cách tính.

## 6. Quy tắc đổi phiên bản

Đổi bất kỳ mục nào ở trên phải đổi mã phiên bản và ngày chốt trong `event-study.js`, ghi lý do vào đây, giữ lại kết quả phiên bản cũ. `a/mi/react.json` ghi mã phiên bản, toàn bộ tham số và số sự kiện sau ngày chốt.

Kết quả của m9-1 được giữ ở `docs/m9/react-m9-1.json`.
