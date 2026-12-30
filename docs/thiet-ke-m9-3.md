# Thiết kế M9-3 (bản nháp để duyệt)

Ngày lập: 30/12/2026. **Trạng thái: thiết kế. Chưa khóa, chưa lập trình vào `event-study.js`, chưa chạy kết quả của bất kỳ loại tin nào.** m9-2 giữ nguyên trên trang.

## 1. Tóm tắt

| | m9-2 | M9-3 đề xuất | Vì sao |
|---|---|---|---|
| Nhãn sự kiện | Từ khóa trong tiêu đề, 16 nhóm | Tách theo nội dung kinh tế, chỉ tính tin **mới** | 41% nhóm rủi ro nặng chỉ là "duy trì" tình trạng cũ |
| Ghép đối chứng | Ngành, vốn hóa, thanh khoản, biến động | Thêm **đà giá 20 phiên**, siết biến động, cho lấy ngoài ngành khi cần | Nhóm rủi ro đã giảm 3,3 điểm % trước tin |
| Vốn hóa | Lợi nhuận chia EPS | **Vốn hóa hằng ngày** của VNDirect (51003) | Hết trễ khi đổi số cổ phiếu |
| Giả thuyết | 91 phép so ngang hàng | **5 phép so chính**, còn lại là thăm dò | Ít phép so thì kết luận chắc hơn |
| Kiểm định phương pháp | Ngày ngẫu nhiên rải đều | Thêm **giả dược dời lịch** | Tin thật dồn cụm, ngày rải đều thì không |
| Cửa sổ 60 phiên | Tính, ghi "theo dõi" | **Bỏ khỏi mọi kết luận** | Chỉ có 13 khối thời gian |

**Điều cần biết trước khi duyệt:** M9-3 cho phép đo sạch hơn nhưng không cho kết luận nhanh hơn. Kiểm định ngoài mẫu cần khoảng 20 tháng với cổ tức tiền mặt và 3–4 năm với rủi ro mới (mục 7).

## 2. Nhãn sự kiện

### 2.1 Số đo hiện trạng

Tách thử 42.793 sự kiện bằng quy tắc nháp, chỉ đếm, không xem giá sau tin. "Cụm" là số tin độc lập của mã đủ thanh khoản, cửa sổ 5 phiên, trong 35,7 tháng, trước khi xét có ghép được đối chứng hay không.

| Nhóm m9-2 | Nhãn nháp | Sự kiện | Cụm | Dùng trong M9-3 |
|---|---|---|---|---|
| Rủi ro nặng | Mới bị đưa vào diện | 604 | 121 | **R1, chính** |
| | Bị chuyển lên mức nặng hơn | 71 | 23 | **R1, chính** |
| | Khởi tố, cưỡng chế, phá sản | 33 | 11 | R1, chính |
| | Vừa duy trì vừa bị thêm diện mới | 36 | 4 | R1, chính |
| | Duy trì tình trạng cũ | 948 | 52 | Không phải tin mới, để riêng |
| | Giải trình, lộ trình khắc phục | 420 | 88 | Để riêng |
| | Giải thể đơn vị con, chi nhánh và tương tự | 111 | 64 | **Loại khỏi rủi ro** |
| | Chuyển xuống mức nhẹ hơn | 24 | 8 | **Đang bị gắn ngược chiều**, chuyển sang "gỡ cảnh báo" |
| Pha loãng | Phát hành thu tiền, kế hoạch | 558 | 336 | **D1, chính** |
| | Kết quả phát hành, sử dụng vốn | 540 | 323 | Để riêng |
| | **Cổ phiếu thưởng từ vốn chủ sở hữu** | 523 | 335 | **Không thu tiền, chuyển sang nhóm cổ phiếu thưởng** |
| | ESOP | 326 | 250 | Để riêng |
| | Trái phiếu thường | 319 | 272 | **Loại**, không pha loãng |
| Cổ tức | Tiền mặt | 3.138 | 661 | **C1, chính** |
| | Cổ phiếu, kế hoạch | 880 | 492 | C2, chính (gộp cổ phiếu thưởng từ vốn chủ) |
| | Kết quả phát hành | 457 | 260 | Để riêng |
| | Tiêu đề không nói rõ | 820 | 209 | Cần đọc PDF |
| Lãnh đạo chủ chốt | Chủ tịch, tổng giám đốc | 248 | 61 | Thăm dò |
| | Cấp phó | 147 | 69 | Chuyển sang "nhân sự khác" |

*Bảng bỏ các nhóm rất nhỏ hoặc chưa rõ. Tách trước rồi mới lọc trùng, nên tổng lớn hơn một chút so với m9-2.*

Hai lỗi mới so với báo cáo trước: **23% nhóm pha loãng thực ra là cổ phiếu thưởng**, và 24 tin giảm nhẹ mức xử lý đang nằm trong nhóm rủi ro.

### 2.2 Quy tắc

1. **Một sự kiện chỉ tính ở lần công bố đầu tiên.** Chuỗi "nghị quyết, thông báo ngày chốt, kết quả" của cùng một đợt là một sự kiện. Các bước sau ghi vào chuỗi, không thành sự kiện mới.
2. **Mức xử lý có thứ bậc:** cảnh báo, kiểm soát, hạn chế giao dịch, đình chỉ, hủy niêm yết. Chỉ khi lên mức mới là rủi ro mới.
3. **Tin nhiều nội dung** lấy nhãn chính theo mức quan trọng, giữ nhãn phụ. Tin có nhãn phụ là báo cáo tài chính được đánh dấu để kiểm tra riêng.
4. **"Không rõ" là câu trả lời hợp lệ.** Không đoán để tăng số mẫu.
5. Nhãn lấy từ **bộ phân loại sự kiện mới** (đang làm ở luồng khác). Quy tắc nháp ở trên chỉ để ước lượng cỡ mẫu.
6. **Đóng băng phiên bản** bộ phân loại khi khóa. Sửa nhãn sau đó phải thành m9-4.

### 2.3 Điều kiện nhận bộ nhãn

- Mỗi nhóm chính: hai người đọc độc lập 100 tin chọn ngẫu nhiên, **ít nhất 95 tin đúng**. Người đọc không thấy giá.
- Đọc thêm 100 tin bị loại, để biết tỷ lệ bỏ sót.
- Hiện mới có một người đọc. Cần bạn hoặc người bạn chọn làm người thứ hai.

## 3. Ghép đối chứng

### 3.1 Chọn thang đà giá

Chỉ dùng giá **trước** tin. Tiêu chí đặt ra: chênh chuẩn hóa của cả bốn đại lượng không quá 0,10 và độ phủ từ 70%.

| Cách ghép | Rủi ro nặng: đà giá | Rủi ro nặng: biến động | Cổ tức: đà giá | Phủ (rủi ro / cổ tức) | Đối chứng khác ngành (rủi ro) |
|---|---|---|---|---|---|
| m9-2 | **−0,30** | **0,13** | 0,10 | 84% / 86% | 0% |
| Thêm đà giá, thang 0,12 | **−0,13** | **0,15** | 0,10 | 80% / 86% | 0% |
| Thang 0,08 | −0,08 | **0,18** | 0,08 | 73% / 81% | 0% |
| Thang 0,08, biến động 0,3 | −0,07 | **0,14** | 0,08 | 69% / 77% | 0% |
| **Như trên, cho lấy khác ngành có phạt 0,5** | **−0,05** | **0,09** | **0,05** | **95% / 98%** | 37% |
| Như trên, không xét ngành | −0,04 | 0,06 | 0,04 | 95% / 98% | 86% |

**Đề xuất cách có phạt 0,5.** Lý do: đạt tiêu chí ở cổ tức, pha loãng, lãnh đạo, báo cáo tài chính và rủi ro nặng, mà phần lớn đối chứng vẫn cùng ngành. Riêng "gỡ cảnh báo" (33 sự kiện) còn lệch thanh khoản −0,16, nên chỉ để thăm dò.

Ví dụ về phạt: mã cùng ngành có khoảng cách 0,7 được xếp trước mã khác ngành có khoảng cách 0,3, vì 0,3 + 0,5 = 0,8.

### 3.2 Công thức

`d = bình quân của [(Δln vốn hóa / 1,5)², (Δln thanh khoản / 1,5)², (Δln biến động / 0,3)², (Δđà giá 20 phiên / 0,08)²]`

- Giữ mã có `d ≤ 1`. Xếp theo `d`, cộng 0,5 nếu khác ngành.
- Lấy 5 mã; nếu chỉ có 3 hoặc 4 thì lấy 3; ít hơn thì không so. Giữ như m9-2.
- Mọi đại lượng đo tới phiên **liền trước** tin.
- Loại mã có cùng nhãn M9-3 trong cùng phiên. Báo thêm kết quả khi loại cả mã có tin rủi ro trong 20 phiên trước.
- Kiểm tra chéo: đối chứng chỉ cùng ngành phải cho kết quả cùng chiều.

### 3.3 Vốn hóa

- Dùng 51003 của phiên liền trước tin, không dùng số cuối tháng. Nạp một lần từ 12/2023, sau đó cập nhật mỗi ngày.
- Thiếu 51003 thì dùng cách của m9-2 và đánh dấu. Lệch nhau trên 20% thì đưa vào danh sách kiểm tra.
- Phụ thuộc kết quả kiểm toán 8 mã lệch vốn hóa ở luồng khác. Chưa có kết quả thì chưa khóa.
- Kỳ vọng: ảnh hưởng nhỏ. Thử nghiệm với m9-2 cho thấy 83,7% sự kiện giữ nguyên cả 5 đối chứng.

## 4. Giả thuyết chính

Chiều dự đoán ghi trước. Hiệu chỉnh Benjamini–Hochberg 10% **chỉ trong 5 phép so này**.

| Mã | Phép so | Chiều dự đoán |
|---|---|---|
| R1 | Rủi ro mới, phản ứng 5 phiên | Âm |
| C1a | Cổ tức tiền mặt, phản ứng 5 phiên | Dương |
| C1b | Cổ tức tiền mặt, phản ứng 20 phiên | Dương |
| C2 | Cổ tức cổ phiếu và cổ phiếu thưởng, phản ứng 5 phiên | Dương |
| D1 | Phát hành thu tiền, phản ứng 5 phiên | Âm |

- Mọi phép so khác là **thăm dò**: có nêu số, hiệu chỉnh riêng, không ghi "khác biệt rõ".
- Mô phỏng giao dịch giữ cách của m9-2: luôn báo tuyệt đối và vượt trội, trước và sau chi phí.

## 5. Thống kê

**Giữ nguyên:** trung vị theo sự kiện; khoảng tin cậy rộng hơn trong hai cách; tối thiểu 30 cụm mới nêu số; mã rời sàn vẫn tính; sáu điều kiện của "khác biệt rõ".

**Giữ quy tắc "khoảng rộng hơn"** vì đã kiểm chứng: báo nhầm 3,8% ở 5 phiên và 4,6% ở 20 phiên trên lịch tin giống thật. Chỉ dùng khối thời gian thì 8,8% ở 20 phiên. Xem [giải thích 5/20 và 0/20](giai-thich-m9-2-5-20-va-0-20.md).

**Thêm mới:**

| Kiểm định | Quy tắc đạt, đặt trước |
|---|---|
| Ngày ngẫu nhiên | Như m9-2, tăng lên 40 hạt giống |
| **Dời lịch**, từng nhóm chính, 200 lần | Báo nhầm không quá 10% |
| **Mức nền của mã**, từ phép dời lịch | Báo cạnh kết quả, không trừ. Nếu lớn hơn 1/3 kết quả thì không ghi "khác biệt rõ" |
| Cân bằng | Cả bốn đại lượng không quá 0,10 ở từng nhóm chính |

## 6. So với m9-2: đổi từng thứ một

| Bước | Nhãn | Ghép | Vốn hóa | Trả lời câu hỏi |
|---|---|---|---|---|
| m9-2 | Cũ | Cũ | Cũ | Mốc |
| A | **Mới** | Cũ | Cũ | Nhãn sạch thay đổi bao nhiêu |
| B | Mới | **Mới** | Cũ | Đà giá thay đổi bao nhiêu |
| M9-3 | Mới | Mới | **Mới** | Kết quả cuối |

**Thay m9-2 khi đủ cả năm điều kiện**, không phụ thuộc kết quả lớn hay nhỏ:

1. bộ nhãn đạt mục 2.3;
2. cân bằng và độ phủ đạt mục 3.1;
3. hai loại giả dược đạt ở 5 và 20 phiên;
4. cắt dữ liệu tại 3 ngày: 0 sai khác;
5. tính lại độc lập, gồm cả phần chọn đối chứng: 0 sai lệch.

## 7. Trong mẫu và ngoài mẫu

- **Trong mẫu:** 01/2024 tới ngày khóa. Chỉ là mô tả, vì kết quả m9-2 đã được xem.
- **Đã nhìn thấy trước một phần:** bản kiểm định 29/12 đã tính thử biến thể có đà giá thang 0,12 và biến thể không xét ngành. Thang 0,08 ở đây chọn theo cân bằng trước tin, không theo kết quả, nhưng không thể coi là hoàn toàn chưa biết gì.
- **Ngoài mẫu:** chỉ tính tin công bố sau ngày khóa.

**30 cụm không đủ để kết luận.** Nếu hiệu ứng thật đúng bằng mức m9-2 đo được, 30 cụm chỉ có 13–23% khả năng phát hiện. Để có 80% khả năng **[Ước tính]**:

| Phép so | Hiệu ứng giả định | Cụm cần có | Cụm mỗi tháng | Thời gian |
|---|---|---|---|---|
| Cổ tức tiền mặt, 5 phiên | 0,51% | ~360 | 18,5 | ~20 tháng |
| Cổ tức tiền mặt, 20 phiên | 1,09% | ~310 | 15,2 | ~20 tháng |
| Rủi ro mới, 5 phiên | −1,45% | ~160–230 | 4,4 | ~3–4 năm |
| m9-2, cổ tức gộp, 5 phiên | 0,51% | ~360 | 34 | ~11 tháng |

Ước tính dùng độ phân tán của nhóm cũ. Nhãn sạch có thể làm hiệu ứng rõ hơn và rút ngắn thời gian; hiệu ứng thật nhỏ hơn một nửa thì cần gấp bốn lần số cụm.

**Quy tắc xem kết quả:** chỉ kiểm định một lần khi đủ số cụm đã định. Trước đó chỉ báo số sự kiện và trung vị, ghi "chưa kiểm định". Xem nhiều lần rồi dừng lúc đẹp sẽ làm tăng báo nhầm.

m9-2 tiếp tục tính ngoài mẫu từ 25/12/2026, chạy song song.

## 8. Trình tự thực hiện

| Bước | Việc | Phụ thuộc |
|---|---|---|
| 1 | Nhận bộ phân loại mới, đọc mẫu hai người | Luồng phân loại sự kiện |
| 2 | Nạp 51003 hằng ngày, xử lý 8 mã lệch | Luồng kiểm toán vốn hóa |
| 3 | Lập trình M9-3 thành tệp riêng, không nối vào trang | Bước 1, 2 |
| 4 | Chạy giả dược và cân bằng, **chưa** xem kết quả tin | Bước 3 |
| 5 | **Bạn duyệt**, khóa phương pháp bằng một commit ghi ngày | Bước 4 |
| 6 | Chạy lần đầu, so ba bước ở mục 6 | Bước 5 |

Bước 5 là cổng chặn. Không có kết quả tin nào trước bước đó.

## 9. Việc cần bạn quyết khi duyệt

| Câu hỏi | Tôi đề xuất |
|---|---|
| 5 giả thuyết chính ở mục 4 có đúng điều bạn quan tâm? | Giữ 5 |
| Đối chứng được lấy khác ngành, có phạt 0,5? | Đồng ý |
| Ai là người đọc nhãn thứ hai? | Bạn, khoảng 100 tiêu đề mỗi nhóm |
| Chấp nhận chờ khoảng 20 tháng mới kết luận ngoài mẫu về cổ tức? | Chấp nhận, không hạ tiêu chuẩn |

## 10. Rủi ro và giới hạn

- Quy tắc nhãn nháp chưa được kiểm độ chính xác; số cụm có thể thay đổi.
- Số cân bằng đo trên nhãn cũ. Phải đo lại trên nhãn mới trước khi khóa.
- 83% tin rủi ro thuộc mã kém thanh khoản, vẫn nằm ngoài phép đo.
- Phân ngành trước 25/12/2026 không theo thời điểm.
- 51003 và giá cùng nguồn VNDirect.
- Tác động tới điểm số, xếp hạng và tín hiệu của trang: **không có**.

## 11. Trạng thái

| Trạng thái | Nội dung |
|---|---|
| Đã thực hiện | Tài liệu này, công cụ `tools/m9-3-chuan-bi.js` |
| Đã kiểm chứng trên dữ liệu thật | Số đếm mục 2.1, cân bằng mục 3.1, tỷ lệ báo nhầm mục 5 |
| Đang chờ dữ liệu | Bộ phân loại mới, kiểm toán vốn hóa |
| Chưa thực hiện | Lập trình, khóa và chạy M9-3 |
| Đã triển khai | Không có gì |

Chạy lại số liệu: `PART=nhan` (mục 2.1), `PART=can-bang` (mục 3.1), `PART=dich` (mục 5), với `DATA_DIR` trỏ tới kho công khai của trang.

**Giả định:** danh sách 7 file báo cáo của yêu cầu trước chưa có trong dự án, nên tên tệp và cấu trúc tài liệu này do tôi tự chọn.
