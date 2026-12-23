# Kế hoạch Giai đoạn 2D: Market Intelligence

Lập ngày 23/12/2026. Đây là kế hoạch, chưa triển khai. Bắt đầu viết mã sau khi có báo cáo nghiệm thu 2C, hoặc khi được duyệt sớm hơn cho từng phần.

Giới hạn giữ nguyên: không đổi trọng số chấm điểm, không dùng API trả phí, không xóa dữ liệu lịch sử.

## 1. Mục tiêu

Trả lời ba câu hỏi bằng số đo được, có nguồn và thời điểm:

1. Tiền đang vào hay ra ở đâu, sau khi loại phần thay đổi do đổi thành phần sàn?
2. Nhóm nhà đầu tư nào mua bán, và mã nào kéo chỉ số?
3. Sau một loại sự kiện, giá thường phản ứng thế nào, trong bao lâu, và mẫu có đủ lớn để tin không?

## 2. Nguồn đã khảo sát (23/12/2026)

| Dữ liệu | Nguồn miễn phí | Tình trạng |
|---|---|---|
| Khớp lệnh theo mã, ngày | VNDirect `stock_prices` (`nmVolume`, `nmValue`) | Có đủ bản ghi mọi mã, kể cả mã không giao dịch |
| Thỏa thuận theo mã, ngày | VNDirect `stock_prices` (`ptVolume`, `ptValue`) | Có, nhưng về muộn: chiều 23/12, cả 299 mã HNX vẫn ghi 0. Kho tự đọc lại 5 phiên gần nhất nên số được bù ở lần chạy sau |
| Khối ngoại theo mã, ngày | VNDirect `foreigns` (mua, bán, room còn lại) | Có |
| Tự doanh theo mã, ngày | VNDirect `proprietary_trading` (mua, bán) | Có số phiên 22/12. Chưa đo độ trễ và độ đủ |
| Khối lượng lưu hành, free-float | VNDirect `ratios` | Có giá trị hiện tại. Chưa rõ có lịch sử hay không |
| Trần tỷ trọng, hệ số chia VN-Index | Quy tắc HOSE-Index | Chưa có văn bản nêu cách điều chỉnh VN-Index cho 299 mã chuyển sàn |

## 3. Các phần việc

| # | Phần việc | Kết quả | Tiêu chí đạt |
|---|---|---|---|
| 2D.1 | Kho dòng tiền theo ngày | `a/flow/<năm>.json`: khớp lệnh, thỏa thuận, khối ngoại, tự doanh theo mã; có thời điểm tiếp nhận từng phiên | Tổng khớp lệnh từng sàn lệch dưới 0,5% so với nguồn thứ hai; thỏa thuận có đủ cho ít nhất 95% phiên sau 2 ngày |
| 2D.2 | Thanh khoản và độ rộng trên tập mã nhất quán | Mỗi so sánh trước và sau dùng cùng một tập mã | Đổi nhãn sàn không làm đổi kết quả (đã có kiểm thử mẫu) |
| 2D.3 | Dòng tiền theo ngành và nhóm nhà đầu tư | Khối ngoại, tự doanh, phần còn lại, theo ngành và theo phiên | Tổng theo ngành bằng tổng thị trường; ngày thiếu số thì để trống |
| 2D.4 | Đóng góp điểm VN-Index | Bảng mã kéo tăng, kéo giảm, có ghi phương pháp | Tổng đóng góp khớp thay đổi chỉ số trong ±0,3 điểm ở ít nhất 95% phiên. Phiên 28/12 tách riêng vì đổi thành phần chỉ số |
| 2D.5 | Event–Price Reaction Engine | Bảng phản ứng giá theo loại sự kiện | Mục 4 |
| 2D.6 | Hiển thị trên trang | Thêm vào mục Thanh khoản, Khối ngoại và Phân tích mã | Kiểm tra trên máy tính và điện thoại; không cộng vào điểm tổng hợp |

## 4. Event–Price Reaction Engine

**Đầu vào**

- Sự kiện: sổ sự kiện 2C (loại, mức, giờ công bố, giai đoạn trong nhóm chuyển sàn) và kho công bố từ 01/2024.
- Giá, khối lượng: kho `a/p`, đã điều chỉnh quyền.
- Đợt chuyển sàn: `a/xfer/hnx-hose-2026.json` (từng mã) và `a/xfer/hnx-hose-2026-liq.json` (thanh khoản tách nhóm).

**Cách đo**

1. Phiên 0 là phiên đầu tiên có thể phản ứng: tin ra sau 14:45 hoặc ngày nghỉ thì tính từ phiên sau.
2. Cửa sổ trước 5, 20, 60 phiên và sau 1, 5, 20, 60 phiên, tính theo phiên của chính mã đó. Ngày tạm ngừng không phải phiên.
3. Hiệu suất tương đối so với hai chuẩn: VN-Index, và trung vị ngành không gồm mã có cùng sự kiện.
4. Kết quả gồm số mẫu, trung vị, khoảng tứ phân vị, tỷ lệ tăng và khoảng tin cậy 95%.
5. Chỉ dùng thông tin đã công bố tại thời điểm đó.

**Quy tắc chống kết luận sai**

- Dưới 30 mẫu thì ghi "chưa đủ dữ liệu", không nêu xu hướng.
- Hai sự kiện của một mã chồng cửa sổ thì đánh dấu và tính cả hai cách: có và không có mẫu đó.
- 299 mã chuyển sàn cùng một ngày là một sự kiện chung, không phải 299 mẫu độc lập. Kết quả so nhóm chuyển sàn với HOSE cũ và UPCoM, và chỉ mô tả riêng đợt này.
- Phiên 28/12 có cờ hạn chế phương thức. Thanh khoản phiên này chỉ so phần khớp lệnh.
- Tin riêng của mã trong giai đoạn chuyển sàn được lọc bằng nhãn giai đoạn của nhóm sự kiện.

## 5. Thứ tự và phụ thuộc

| Bước | Nội dung | Phụ thuộc |
|---|---|---|
| 1 | Đo độ trễ và độ đủ của thỏa thuận, khối ngoại, tự doanh trong 5 phiên | Không |
| 2 | 2D.1 kho dòng tiền | Bước 1 |
| 3 | 2D.2 và 2D.3 | 2D.1 |
| 4 | 2D.5 trên sự kiện lịch sử từ 01/2024 | Kho giá và công bố đã có |
| 5 | 2D.4 | Cần cách điều chỉnh VN-Index ngày 28/12 |
| 6 | 2D.6 và nghiệm thu | Các bước trên |

Dữ liệu chuyển sàn đủ 5 phiên sau vào đầu tháng 1/2027. Mốc 60 phiên rơi vào khoảng cuối tháng 3 đến đầu tháng 4/2027, tùy lịch nghỉ Tết. Engine chạy được trước đó với các cửa sổ đã đủ phiên.

## 6. Rủi ro

- Phần lớn dữ liệu phụ thuộc VNDirect. Cần nguồn thứ hai để đối chiếu tổng sàn; HOSE là ứng viên, HNX chưa đọc được từ Cloudflare do lỗi chứng chỉ.
- Tự doanh và free-float có thể thiếu lịch sử. Khi đó chỉ tính từ ngày bắt đầu lưu, không điền lùi.
- Dung lượng kho tăng. Cần đo trước khi chọn định dạng để giữ trong gói miễn phí.

## 7. Cần duyệt

- Có được làm bước 1 (chỉ đo, chỉ đọc) trước khi nghiệm thu 2C hay không.
- Ngưỡng tối thiểu 30 mẫu cho bảng phản ứng giá.
