# Kiểm toán chỉ tiêu tài chính và 8 mã lệch vốn hóa

Ngày lập: 30/12/2026. Giá đến hết phiên 29/12/2026, báo cáo tài chính đến 30/09/2026.

**Kết luận:** số gốc của VNDirect phần lớn đúng, nhưng cách trang dùng một số chỉ tiêu tạo ra sai lệch thật. Nặng nhất là P/E và P/B: 112 mã sai vì doanh nghiệp đã đổi số cổ phiếu, gồm TCB, BID, HDB, GMD, MSB, TPB. Cả 8 mã lệch vốn hóa đã xác định được bên đúng và nguyên nhân. Vốn hóa lịch sử 51003 đúng thời điểm, dùng được cho M9-3 với danh sách ngoại lệ (mục 8).

**Lỗi 1 và lỗi 2 đã sửa trên trang** từ 10:43 ngày 30/12/2026, sau khi bạn duyệt bảng điểm (mục 7). Lỗi 3, 4, 5 chưa sửa. Số "trên trang" ở mục 2 đến mục 4 là số trước khi sửa.

| Trạng thái | Nội dung |
|---|---|
| Đã thực hiện | Từ điển 44 chỉ tiêu; đối chiếu 8 mã vốn hóa; xác minh 51003 từ 12/2023 đến 12/2026 |
| Đã kiểm chứng trên dữ liệu thật | 1.065 doanh nghiệp thường, 30 ngân hàng, 57 công ty chứng khoán và bảo hiểm |
| Đã chạy thử, chưa triển khai | Sửa lỗi 3 (tăng trưởng kép) |
| Đang chờ dữ liệu | Số cổ phiếu cuối cùng của MSB (sau 05/01/2027) và VBB (sau 15/01/2027) |
| Đã kiểm thử và triển khai | Bản sửa lỗi 1 và lỗi 2 (mục 7), commit `e4ecc16`, lần chạy `52672162439`. Dữ liệu trên trang khớp bản đã duyệt ở cả 1.514 mã |
| Chưa thực hiện | Sửa lỗi 3, 4, 5; đối chiếu số cổ phiếu của mã UPCoM với nguồn thứ hai |

Giả định: danh sách 7 báo cáo trong yêu cầu trước không có trong dự án, nên báo cáo này theo mô tả ở mục 4.1 và 4.4 của tin ngày 30/12.

## 1. Kết quả với 44 chỉ tiêu

| Trạng thái | Số chỉ tiêu |
|---|---|
| Đạt | 15 |
| Đạt, có lưu ý | 15 |
| Có lỗi | 13 |
| Chưa kiểm được | 1 |

- **Beta đã kiểm được:** là beta theo ngày trong 1 năm so với VN-Index. Tính lại trên 155 mã, sai lệch trung vị 0,01.
- **Thị phần doanh thu:** chia cho tổng doanh thu ngành cấp 4, khớp ở 1.121/1.427 mã. Trang không dùng chỉ tiêu này.
- **Còn lại chưa kiểm:** tăng trưởng vốn chủ bình quân 3 năm, vì chỉ có 8 quý báo cáo. Trang không dùng chỉ tiêu này.

Chi tiết từng chỉ tiêu nằm trong file `data-dictionary.xlsx`: tên, kỳ, công thức, kết quả đối chiếu, nơi dùng, vấn đề. Các số cộng dồn 4 quý (52015, 52016, 53006, 52021) khớp 100% khi tính lại từ báo cáo quý. Đúng như phát hiện trước, đó là số 4 quý chứ không phải số quý.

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
- Với quyền mua cổ phiếu (MSB, VBB), vốn chủ cũng tăng khi thu tiền. Bản sửa có cộng khoản này: P/B của MSB là 1,31, không phải 1,56 như bản tính đầu trong file Excel.
- 10 mã có số cổ phiếu hiện tại ít hơn trong EPS, gồm NVL, không cần sửa. NVL đã chốt quyền mua ngày 30/09, giá đã giảm theo và EPS đã tính cổ phiếu mới, nên P/E trên trang vẫn đúng.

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
| KKC | 39,5 tỷ | 32,8 tỷ | +21% | Cộng một đợt thưởng cổ phiếu quỹ ba lần |
| NAP | 295,1 tỷ | 243,1 tỷ | +21% | Cộng nhầm một giao dịch bán của cổ đông lớn |
| NAF | 3.371 tỷ | 4.126 tỷ | −18% | Chưa cộng 13,7 triệu cổ phiếu chào bán riêng lẻ |

- **TCR, TYA:** vốn góp trên báo cáo quý 3 khớp số của VNDirect. Giả định trước đây về phần vốn không niêm yết đã được xác nhận.
- **MSB, VBB:** cổ phiếu mới chưa phát hành xong. Hạn nộp tiền của MSB là [05/01/2027](https://nguoiquansat.vn/msb-chot-ngay-chao-ban-936-trieu-co-phieu-330619.html), của VBB được gia hạn đến [15/01/2027](https://doanhnhan.baophapluat.vn/vietbank-vbb-xin-gia-han-dot-chao-ban-hon-296-trieu-co-phieu-va-giam-muc-tieu-loi-nhuan-nam-2026-ve-1-700-ty-dong.md). Nếu bán hết, số của VNDirect sẽ thành đúng.
- **KKC:** năm 2022 công ty [dùng 507.700 cổ phiếu quỹ để thưởng](https://www.tinnhanhchungkhoan.vn/tap-doan-thanh-thai-kkc-dung-co-phieu-quy-chia-thuong-ty-le-gan-11-post291355.html), tỷ lệ 10,82%. Số đúng đi từ 4,69 lên 5,20 triệu. VNDirect cộng đợt này ba lần: 11/02 (5,20), 23/02 (5,76), 25/03/2022 (6,27 triệu), rồi giữ nguyên đến nay.
- **NAP:** ngày 24/02/2022 cổ đông lớn Tuấn Lộc [bán thỏa thuận 4.594.156 cổ phiếu](https://cafef.vn/cong-ty-tuan-loc-ban-xong-gan-46-trieu-co-phieu-nap-khong-con-la-co-dong-lon-cua-cang-nghe-tinh-20220304175350541.chn). Ngay hôm sau VNDirect tăng số cổ phiếu từ 21,517 lên 26,111 triệu, đúng bằng lượng bán. Đây là chuyển nhượng, không phải phát hành. Kết luận dựa trên số lượng và ngày trùng khớp, VNDirect không công bố lý do.
- **Hệ quả ở KKC, NAP:** vì chia cho quá nhiều cổ phiếu, EPS và BVPS cũng sai: P/B của NAP trên trang là 1,17, đúng là 0,97; của KKC là 0,71, đúng là 0,59.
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
- **Chưa kiểm được bằng nguồn khác:** CAR, tỷ lệ nợ xấu, sở hữu nước ngoài, tự do chuyển nhượng. Mẫu số của NIM chưa xác định được.

## 7. Bản sửa lỗi 1 và lỗi 2 (đã triển khai)

Nhánh `sua-pe-pb-so-cu` đã nhập vào main. Bước mới `fund-fix.js` chạy sau khi tải dữ liệu. Trọng số và công thức chấm điểm giữ nguyên.

**Cách sửa số cổ phiếu:**

1. Số cổ phiếu hiện tại = vốn hóa / giá cùng ngày.
2. Nếu nhiều hơn số trong EPS quá 2%, EPS = lợi nhuận 4 quý / số cổ phiếu hiện tại.
3. Giá trị sổ sách chỉ quy đổi khi có sự kiện chứng minh (thưởng, cổ tức cổ phiếu, quyền mua). Với quyền mua, cộng thêm tiền thu về.
4. Phát hành riêng lẻ hoặc ESOP: chỉ sửa P/E, giữ P/B, vì không biết số tiền thu được.

**Cách bỏ số cũ:** 12 chỉ tiêu có kỳ cũ hơn EPS mới nhất thì để trống. Trang ghi rõ chỉ tiêu nào bị trống.

| Kết quả chạy thử | Số mã |
|---|---|
| Được quy đổi số cổ phiếu | 92 |
| Được bỏ ít nhất một số cũ | 582 |
| Đổi nhãn, trong 210 mã thanh khoản có thay đổi | 16 (8 lên, 8 xuống) |
| Chưa sửa, cần kiểm tay | 7: ALV, CNA, DLR, GTD, LMC, ONW, VES |

- Bảy mã cần kiểm tay đều ở UPCoM, thanh khoản dưới 1 tỷ đồng mỗi phiên. Số cổ phiếu tăng quá 2 lần mà không thấy sự kiện.
- FOX có cổ phiếu thưởng 15% mà VNDirect chưa ghi, đã bổ sung tay theo [tin phát hành 110,8 triệu cổ phiếu](https://doanhnhan.baophapluat.vn/fpt-telecom-fox-sap-phat-hanh-hon-110-8-trieu-co-phieu-thuong-tang-von-len-gan-8-496-ty-dong.html). Ngày không hưởng quyền là ước lượng theo giá.
- KKC, NAP, TPC, NAF chưa được sửa ở bước này, vì số cổ phiếu trong cả EPS lẫn vốn hóa của VNDirect đều sai.
- Bảng từng mã: `bang-diem-truoc-sau-sua-pe-pb.xlsx`. Kết quả này thay số liệu cách sửa A và B ở mục 4.

## 8. Vốn hóa lịch sử 51003 có đúng thời điểm không

**Trả lời: đúng, dùng được cho M9-3.** Số cổ phiếu trong 51003 đổi vào đúng ngày không hưởng quyền, không dùng trước thông tin tương lai. Có một danh sách nhỏ phải xử lý riêng.

**Cách kiểm:** lấy 51003 của mọi mã ở cả 765 phiên từ 01/12/2023 đến 29/12/2026, chia cho giá gốc cùng ngày để ra số cổ phiếu, rồi so với ba nguồn.

| Phép kiểm | Kết quả |
|---|---|
| Ngày đổi số cổ phiếu, 701 lần chốt quyền từ 2% trở lên | 638 lần (91%) đổi đúng ngày không hưởng quyền; 3 lần đổi sớm hơn; 48 lần không khớp tỷ lệ công bố |
| Vốn góp trên báo cáo tài chính, 8.346 lượt mã và quý | 93,1% khớp trong 2%; 1,1% lệch do cổ phiếu mới chưa đăng ký xong; phần còn lại chủ yếu là cổ phiếu quỹ, cổ phiếu ưu đãi |
| Số lưu hành của HOSE ngày 29/12/2026, 711 mã | 690 mã (97%) khớp trong 2% |
| Độ phủ ở mã giao dịch từ 1 tỷ đồng mỗi phiên | 100% năm 2023, 2025, 2026; 97,7% năm 2024 |

**Ví dụ MSB:** 51003 cho 3.120 triệu cổ phiếu đến 27/08/2026, 3.744 triệu từ 28/08 (thưởng 20%), 4.680 triệu từ 08/12 (quyền mua 25%). Giá cũng được điều chỉnh đúng các ngày đó, nên vốn hóa không bị nhảy sai.

**Vì sao tốt hơn cách của M9-2:** số cổ phiếu tính bằng lợi nhuận chia EPS chỉ đổi khi có báo cáo quý mới. Ở mã thanh khoản, 5,2% số phiên có chênh trên 20% giữa hai cách, phần lớn vì cách cũ bị trễ.

### Ngoại lệ phải xử lý

- **Sáu phiên thiếu dữ liệu:** 25/03 đến 01/04/2024, chỉ có 57–58 mã. Dùng số cổ phiếu của phiên 22/03/2024 nhân giá gốc từng ngày.
- **Sai tạm thời:** ACV cộng cổ tức cổ phiếu sớm gần một tháng; SSI cộng quyền mua hai lần (khoảng 15%); MBS, BAF, NVL bị rút cổ phiếu quyền mua ra rồi cộng lại.
- **MSB, VBB:** với M9-3 nên giữ 51003. Giá đã điều chỉnh từ ngày chốt quyền, nên số cổ phiếu cũng phải tính từ ngày đó. Trên trang, vốn hóa thực tế vẫn là số của HOSE cho đến khi phát hành xong.
- **Sai kéo dài:** KKC và NAP từ 02/2022, TPC từ 09/2026, NAF từ 12/2026.
- **TCR, TYA:** 51003 đúng, không cần sửa.
- Khoảng ngày và số cổ phiếu nên dùng nằm trong `ngoai-le-von-hoa-51003.csv`.

### Quy tắc đề xuất cho M9-3

1. Dùng 51003 của phiên liền trước ngày tin.
2. Mã và ngày nằm trong danh sách ngoại lệ thì dùng số cổ phiếu trong danh sách nhân giá gốc.
3. Nếu số cổ phiếu lệch trên 20% so với lợi nhuận chia EPS mà giữa hai mốc không có sự kiện cổ phiếu, đánh dấu và chạy thêm một lần không có các mã đó.
4. Khóa danh sách ngoại lệ trước khi xem kết quả, để không chọn mã theo kết quả.

**Mức ảnh hưởng nhỏ:** sai 25% vốn hóa chỉ cộng khoảng 0,006 vào khoảng cách ghép `d`. Con số này tính từ công thức trong bản thiết kế, chưa chạy lại phép ghép.

### Giới hạn

- VNDirect không ghi ngày sửa của 51003, nên không loại trừ hoàn toàn việc sửa ngược về sau. Các lần ghi sai ở NVL, ACV vẫn còn nguyên trong lịch sử, cho thấy nguồn thường không sửa lại số cũ.
- Mã UPCoM dùng giá bình quân, số cổ phiếu suy ra có nhiễu vài phần trăm.
- Bảy mã UPCoM cần kiểm tay: DLR, GTD, LMC, ONW, VES tăng một lần 3 đến 24 lần trong năm 2026 mà không có sự kiện nào được ghi. ALV do quyền mua và cổ tức cổ phiếu tháng 10/2026, CNA do hai lần niêm yết thêm. Cả bảy mã gần như không giao dịch.

**Bằng chứng:** workflow `kiem-toan-chi-tieu.yml` phần `von-lich-su`, nhánh `kiem-toan-chi-tieu`, 0 yêu cầu lỗi.

## Lịch sử thay đổi

- 30/12/2026, lần 4: thêm mục 8 (vốn hóa lịch sử); tìm ra nguyên nhân KKC, NAP, thay câu "chưa rõ"; kiểm được beta.
- 30/12/2026, lần 3: ghi nhận bản sửa lỗi 1, 2 đã lên trang.
- 30/12/2026, lần 2: thêm mục 7; đính chính P/B của MSB và trường hợp NVL.
- 30/12/2026: bản đầu. Thay phần "chưa xác định" về 8 mã ở mục 2.3 của báo cáo chuyển sàn ngày 29/12.
