# Kiểm toán chỉ tiêu tài chính và 8 mã lệch vốn hóa

Ngày lập: 30/12/2026. Giá đến hết phiên 29/12/2026, báo cáo tài chính đến 30/09/2026.

**Kết luận:** số gốc của VNDirect phần lớn đúng, nhưng cách trang dùng một số chỉ tiêu tạo ra sai lệch thật. Nặng nhất là P/E và P/B: 112 mã sai vì doanh nghiệp đã đổi số cổ phiếu, gồm TCB, BID, HDB, GMD, MSB, TPB. Cả 8 mã lệch vốn hóa đã xác định được bên nào đúng.

**Chưa sửa gì trên trang.** Mọi cách sửa đều làm đổi điểm, mà nguyên tắc hiện tại là không đổi điểm và xếp hạng.

| Trạng thái | Nội dung |
|---|---|
| Đã thực hiện | Từ điển 44 chỉ tiêu; đối chiếu 8 mã vốn hóa |
| Đã kiểm chứng trên dữ liệu thật | 1.065 doanh nghiệp thường, 30 ngân hàng, 57 công ty chứng khoán và bảo hiểm |
| Đã chạy thử, chưa triển khai | Ảnh hưởng của ba cách sửa lên điểm |
| Đang chờ dữ liệu | Số cổ phiếu cuối cùng của MSB (sau 05/01/2027) và VBB (sau 15/01/2027) |
| Chưa thực hiện | Sửa trên trang; đối chiếu số cổ phiếu của mã UPCoM với nguồn thứ hai |

Giả định: danh sách 7 báo cáo trong yêu cầu trước không có trong dự án, nên báo cáo này theo mô tả ở mục 4.1 và 4.4 của tin ngày 30/12.

## 1. Kết quả với 44 chỉ tiêu

| Trạng thái | Số chỉ tiêu |
|---|---|
| Đạt | 14 |
| Đạt, có lưu ý | 14 |
| Có lỗi | 13 |
| Chưa kiểm được | 3 |

Chi tiết từng chỉ tiêu nằm trong file `data-dictionary.csv` (bản Excel nằm trong thư mục báo cáo): tên, kỳ, công thức, kết quả đối chiếu, nơi dùng, vấn đề. Các số cộng dồn 4 quý (52015, 52016, 53006, 52021) khớp 100% khi tính lại từ báo cáo quý. Đúng như phát hiện trước, đó là số 4 quý chứ không phải số quý.

## 2. Năm lỗi cần sửa

### Lỗi 1. P/E và P/B dùng số cổ phiếu cũ (112 mã)

**Vì sao:** trang lấy giá hôm nay chia cho EPS cuối quý 3. Khi doanh nghiệp chia cổ phiếu thưởng sau ngày 30/09, giá đã giảm theo tỷ lệ chia, còn EPS vẫn tính trên số cổ phiếu cũ. P/E vì vậy thấp giả.

**Ví dụ TCB:** trả cổ tức cổ phiếu 50% ngày 29/10/2026.

- Trang đang tính: 18.150 / 4.041,6 = **4,49**
- Tính đúng: vốn hóa 192.920 tỷ / lợi nhuận 28.640 tỷ = **6,74**

| Mã | P/E trên trang | P/E đúng | Giá hợp lý trên trang | Giá hợp lý khi tính đúng |
|---|---|---|---|---|
| TCB | 4,49 | 6,74 | 33,1 | 23,5 |
| BID | 5,18 | 6,11 | 40,4 | 35,2 |
| HDB | 5,25 | 6,83 | 31,6 | 25,2 |
| GMD | 7,45 | 11,18 | 58,5 | 42,8 |
| DPR | 3,43 | 6,86 | 33,2 | 21,9 |

- Giá hợp lý tính bằng nghìn đồng.
- P/E của cả HOSE đang là 9,51, tính đúng là 9,92.
- Lỗi tự hết khi có EPS quý mới, nhưng sẽ lặp lại: trong năm 2026 có 252 lượt chia thưởng hoặc trả cổ tức bằng cổ phiếu.
- Với quyền mua cổ phiếu (MSB, VBB, NVL), vốn chủ cũng tăng khi thu tiền, nên P/B tính lại chỉ là gần đúng.

### Lỗi 2. Số cũ được dùng như số mới

**Vì sao:** khi cùng kỳ năm trước lỗ, VNDirect để trống mức tăng trưởng. Trang hỏi "số mới nhất" nên nhận về số của một quý cũ, và không kiểm ngày.

| Chỉ tiêu | Số mã đang dùng số cũ |
|---|---|
| Tăng trưởng lợi nhuận 3 năm | 394 |
| Tỷ lệ chi trả cổ tức | 258 |
| Tăng trưởng lợi nhuận 4 quý | 226 |
| Tăng trưởng lợi nhuận quý | 219 |

**Ví dụ MSR:** lợi nhuận 4 quý đi từ lỗ 427 tỷ lên lãi 4.573 tỷ, nhưng trang đang dùng mức tăng trưởng −2.383% của cuối năm 2023. HVN đang dùng tăng trưởng 3 năm của năm 2020.

Có 570 mã dính ít nhất một trong bốn chỉ tiêu này, trong đó 58 mã có giao dịch từ 1 tỷ đồng mỗi phiên.

### Lỗi 3. "Tăng bình quân 3 năm" là bình quân cộng, không phải tăng trưởng kép

**Vì sao đáng lo:** bình quân cộng phóng đại mạnh khi lợi nhuận lên xuống thất thường.

- **HPG:** trang ghi lợi nhuận tăng 220% mỗi năm. Lợi nhuận đi từ 1.871 lên 27.450 tỷ, tức tăng kép 145% mỗi năm.
- **NLG:** trang ghi tăng 28% mỗi năm, thực tế lợi nhuận 3 năm giảm 9% mỗi năm.
- Có 37 mã được ghi tăng trên 15% mỗi năm dù lợi nhuận không tăng.

Quan trọng hơn: **kiểm định quá khứ (`scorebt.js`) dùng tăng trưởng kép, còn trang dùng bình quân cộng.** Vì vậy kết quả kiểm định không mô tả đúng hoàn toàn mô hình đang chạy.

### Lỗi 4. Chỉ tiêu quản trị gần như không có thông tin

| Chỉ tiêu | Thực tế |
|---|---|
| Tăng vốn năm gần nhất | 247/249 mã có phát hành cổ phiếu nhưng nguồn ghi 0% |
| ESOP | Chỉ 4/1.513 mã khác 0 |
| Báo cáo thường niên, IR xuất sắc | Toàn bộ là số cũ; có mã từ năm 2017 |
| Tỷ suất cổ tức | 24 mã trên 25%, cao nhất 2.277% (VNX) |

Hệ quả: cảnh báo "pha loãng" gần như không bao giờ hiện, và gần như mọi mã được trọn điểm ở hai mục ESOP, tăng vốn.

### Lỗi 5. Báo cáo tài chính chi tiết không hiện với nhóm tài chính

Trang hỏi mẫu báo cáo của doanh nghiệp thường cho mọi mã. Ngân hàng, chứng khoán và bảo hiểm có mẫu riêng, nên mở VCB, SSI hay BVH sẽ thấy "chưa có báo cáo" dù VNDirect có. Lỗi này chỉ ảnh hưởng hiển thị, không ảnh hưởng điểm.

## 3. Tám mã lệch vốn hóa

| Mã | Vốn hóa trên trang | Vốn hóa nên dùng | Lệch | Nguyên nhân |
|---|---|---|---|---|
| TCR | 81,3 tỷ | 81,3 tỷ | 0% | **Trang đúng.** HOSE chỉ tính phần niêm yết |
| TYA | 501,6 tỷ | 501,6 tỷ | 0% | **Trang đúng.** HOSE chỉ tính phần niêm yết |
| MSB | 73.242 tỷ | 58.594 tỷ | +25% | Cộng trước 936 triệu cổ phiếu quyền mua |
| VBB | 17.473 tỷ | 13.978 tỷ | +25% | Cộng trước 296 triệu cổ phiếu quyền mua |
| TPC | 225,4 tỷ | 171,7 tỷ | +31% | Chưa trừ 4,0 triệu cổ phiếu quỹ đã hủy |
| KKC | 39,5 tỷ | 32,8 tỷ | +21% | Số cổ phiếu của VNDirect sai |
| NAP | 295,1 tỷ | 243,1 tỷ | +21% | Số cổ phiếu của VNDirect sai |
| NAF | 3.371 tỷ | 4.126 tỷ | −18% | Chưa cộng 13,7 triệu cổ phiếu chào bán riêng lẻ |

- **TCR, TYA:** vốn góp trên báo cáo quý 3 khớp số của VNDirect. Giả định trước đây về phần vốn không niêm yết đã được xác nhận.
- **MSB, VBB:** cổ phiếu mới chưa phát hành xong. Hạn nộp tiền của MSB là [05/01/2027](https://nguoiquansat.vn/msb-chot-ngay-chao-ban-936-trieu-co-phieu-330619.html), của VBB được gia hạn đến [15/01/2027](https://doanhnhan.baophapluat.vn/vietbank-vbb-xin-gia-han-dot-chao-ban-hon-296-trieu-co-phieu-va-giam-muc-tieu-loi-nhuan-nam-2026-ve-1-700-ty-dong.md). Nếu bán hết, số của VNDirect sẽ thành đúng.
- **KKC, NAP:** vốn góp không đổi ít nhất từ cuối 2024 và khớp HOSE. Chưa rõ vì sao VNDirect ghi thừa. Vì chia cho quá nhiều cổ phiếu, EPS và BVPS cũng sai: P/B của NAP trên trang là 1,17, đúng là 0,97; của KKC là 0,71, đúng là 0,59.
- **TPC:** báo cáo giảm vốn ngày 04/12, đổi niêm yết ngày 25/12/2026.
- **NAF:** báo cáo kết quả chào bán ngày 08/12/2026.

Không mã nào trong 8 mã vượt qua mốc 1.000 tỷ do sai lệch, nên việc gửi cảnh báo không bị ảnh hưởng.

## 4. Nếu sửa thì điểm đổi thế nào

Chạy thử bằng chính mã nguồn của trang, trên 256 mã có giao dịch từ 1 tỷ đồng mỗi phiên:

| Cách sửa | Đổi trên 0,5 điểm | Đổi nhãn khuyến nghị | Ví dụ |
|---|---|---|---|
| A. Số cổ phiếu cho P/E, P/B | 40 | 7 | MSB: Tích lũy thành Trung lập; TMB: Tích lũy thành Giảm tỷ trọng |
| B. Bỏ số cũ | 66 | 11 | HPA: Mua thành Tích lũy; NVL: Trung lập thành Tích lũy |
| C. Tăng trưởng kép | 52 | 13 | DBC: Tích lũy thành Trung lập |
| Cả ba | 108 | 20 | Lên 8, xuống 12 |

Đây là số của một ngày, và chỉ cho biết điểm đổi bao nhiêu, không chứng minh điểm mới dự báo tốt hơn.

## 5. Đề xuất

| Bước | Việc | Đổi điểm? |
|---|---|---|
| 1 | Sửa A và B: lỗi dữ liệu, không đổi trọng số hay công thức chấm | Có |
| 2 | Sửa hiển thị báo cáo tài chính của ngân hàng, chứng khoán, bảo hiểm | Không |
| 3 | Thêm phép kiểm hằng ngày: số cổ phiếu VNDirect so với HOSE, lệch trên 3% thì báo | Không |
| 4 | Sửa C cùng với việc chạy lại kiểm định quá khứ | Có |
| 5 | Bỏ hoặc thay các chỉ tiêu quản trị ở lỗi 4 | Có |

A và B nên làm trước vì đó là số sai. C là đổi định nghĩa, nên cần kiểm định cùng lúc.

## 6. Cách kiểm và hạn chế

- **Nguồn:** số gốc lấy qua GitHub Actions vì VNDirect chặn máy chủ đám mây. Công cụ chỉ đọc, không dùng khóa.
- **Bằng chứng:** các lần chạy `52666465862`, `52666747471`, `52667468517`; nhánh `kiem-toan-chi-tieu`, file `tools/kiem-toan-lay-mau.js`.
- **Cùng một nguồn:** báo cáo tài chính dùng để tính lại cũng của VNDirect. Phép kiểm phát hiện sai công thức, sai kỳ và số cũ, không phát hiện được lỗi nhập liệu của chính VNDirect.
- **Độ phủ:** báo cáo quý 3 chỉ có ở 1.065 doanh nghiệp thường. Các mã còn lại chưa tính lại được.
- **Mã UPCoM:** không có số cổ phiếu từ HOSE để so. Vài mã lệch rất lớn (GTD, VES, LSG) cần kiểm riêng.
- **Chưa kiểm được bằng nguồn khác:** beta, CAR, tỷ lệ nợ xấu, sở hữu nước ngoài, tự do chuyển nhượng. Mẫu số của NIM chưa xác định được.

## Lịch sử thay đổi

- 30/12/2026: bản đầu. Thay phần "chưa xác định" về 8 mã ở mục 2.3 của báo cáo chuyển sàn ngày 29/12.
