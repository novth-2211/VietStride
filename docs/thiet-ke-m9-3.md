# Thiết kế M9-3 (bản nháp 2)

Cập nhật: 30/12/2026, sau khi bạn đồng ý về nguyên tắc. **Chưa khóa phương pháp, chưa chạy kết quả tin nào, chưa đưa vào website.** m9-2 giữ nguyên.

## 1. Tóm tắt

| Yêu cầu bổ sung của bạn | Kết quả | Mục |
|---|---|---|
| 1. Đo lại cân bằng trên nhãn mới | Đã đo. Thang cũ **không đạt** ở nhóm rủi ro, đã chỉnh thang, nay đạt cả 4 nhóm chính | 3 |
| 2. Độ nhạy hệ số phạt khác ngành | Đã so 6 mức. Giữ **0,5** | 3.3 |
| 3. Vốn hóa 51003 theo thời điểm | Đang làm ở luồng kiểm toán vốn hóa | 3.4 |
| 4. Tám mã lệch vốn hóa | Đang làm ở luồng kiểm toán vốn hóa | 3.4 |
| 5. Tin có nhiều nội dung | Đã có quy tắc và số đếm | 2.3 |
| 6. Hủy, đổi phương án sau công bố | Đã có quy tắc và số đếm | 2.4 |
| 7. Chiều dự đoán chỉ là giả thuyết | Đã ghi thành quy tắc | 4 |
| 8. Tiêu chuẩn công nhận ngoài mẫu | Đã viết | 6 |
| 9. Giải thích 5/20 và 0/20 | [Tài liệu riêng](giai-thich-m9-2-5-20-va-0-20.md) | |

**Điều cần biết nhất:** đề xuất kiểm định ngoài mẫu một lần duy nhất, **36 tháng sau ngày khóa**. Lúc đó cổ tức tiền mặt có đủ dữ liệu để kết luận. Rủi ro mới, cổ phiếu thưởng và phát hành thu tiền **có thể vẫn chưa kết luận được**, vì mỗi tháng có quá ít tin ở mã đủ thanh khoản.

## 2. Nhãn sự kiện

### 2.1 Phiên bản nhãn dùng để đo

- Bộ phân loại: `shadow/phan-loai.js`, phiên bản **2.1-shadow**, commit `7927de0`.
- Bảng chuyển sang nhóm M9-3: `tools/m9-3-nhan.js`, phiên bản **nhap-2**.
- Bộ phân loại đang được bổ sung trạng thái quyết định ở luồng khác. **Có phiên bản mới thì phải đo lại mục 2 và 3** trước khi khóa.

### 2.2 Nhóm và số đếm

Dữ liệu 02/01/2024 – 25/12/2026, 35,7 tháng. "Dùng được" là mã đủ thanh khoản và tin chỉ có một nội dung trọng yếu.

| Mã | Nhóm chính | Lần đầu của chuỗi | Đủ thanh khoản | Dùng được | Cụm mỗi tháng, 5 phiên |
|---|---|---|---|---|---|
| R1 | Rủi ro mới hoặc nâng mức | 762 | 147 | 143 | 3,8 |
| C1 | Cổ tức tiền mặt | 2.656 | 584 | 551 | 14,9 |
| C2 | Cổ tức cổ phiếu, cổ phiếu thưởng | 588 | 343 | 318 | 8,5 |
| D1 | Phát hành thu tiền, kế hoạch | 278 | 169 | 160 | 4,4 |

- **Để riêng, chỉ thăm dò:** ESOP (280 tin dùng được), duy trì diện cũ (67), giải trình khắc phục (253), gỡ hoặc hạ mức (38), kết quả phát hành (671), chủ tịch và tổng giám đốc (205).
- **C2** gộp cổ tức bằng cổ phiếu với cổ phiếu thưởng, vì cả hai đều không thu tiền và chỉ chia nhỏ vốn. Vẫn báo riêng từng loại.
- 278 tin cổ tức của mã thanh khoản không nói rõ loại. Chúng cần đọc PDF; chưa đọc được thì không dùng.

**Lần đầu của chuỗi.** Nghị quyết, giấy phép, ngày chốt của cùng một đợt là một sự kiện. Tin cùng mã, cùng nhóm, cách tin trước không quá số phiên dưới đây thì thuộc chuỗi cũ:

| Nhóm | Số phiên | Lý do |
|---|---|---|
| R1 | 20, và cùng bậc xử lý | Lên bậc nặng hơn luôn là tin mới |
| C1 | 40 | Một đợt thường gồm nghị quyết rồi ngày chốt trong vài tuần. Khoảng cách trên 60 phiên thường là đợt khác |
| C2, D1 | 120 | Thủ tục xin phép kéo dài nhiều tháng |

Các số này chọn theo phân bố khoảng cách giữa các tin, không xem giá.

### 2.3 Tin có nhiều nội dung

Quy tắc định trước, áp dụng theo thứ tự:

1. Xét **cùng mã, cùng phiên phản ứng**: gồm nhiều nội dung trong một tiêu đề và nhiều tin riêng ra cùng phiên.
2. Nội dung trọng yếu gồm: rủi ro, phát hành thu tiền, cổ phiếu thưởng, cổ tức tiền mặt, mua bán sáp nhập, báo cáo tài chính, kế hoạch, lãnh đạo chủ chốt, gỡ cảnh báo.
3. **Có từ hai nhóm trọng yếu trở lên: không đưa vào phép so chính**, vì không biết giá phản ứng với nội dung nào.
4. Phép so phụ: đưa các tin đó trở lại, mỗi tin vào **một** nhóm theo thứ tự ở điểm 2. Kết quả đổi chiều thì không công nhận.
5. Tin trọng yếu ra **sau** đó trong cửa sổ chỉ được đánh dấu, **không** dùng để loại sự kiện. Loại theo việc xảy ra sau là dùng thông tin tương lai.

Mức mất mẫu nhỏ: R1 4/147, C1 33/584, C2 25/343, D1 9/169. Trường hợp hay gặp nhất là trả cổ tức bằng cả tiền và cổ phiếu.

*Hạn chế: số này đếm theo tiêu đề. Nghị quyết đại hội nhiều nội dung cần đọc PDF mới tách được.*

### 2.4 Thay đổi trọng yếu sau công bố đầu tiên

| Loại | Ví dụ | Số tin | Xử lý |
|---|---|---|---|
| Hủy, tạm dừng, không thông qua | HSL tạm dừng chào bán riêng lẻ | 25 | **Sự kiện mới, nhóm riêng** |
| Đổi phương án: tỷ lệ, giá, khối lượng | HTN sửa phương án chào bán | 37 | **Sự kiện mới, nhóm riêng** |
| Đổi lịch, gia hạn | VOS đổi ngày chốt cổ tức | 128 | Ghi vào chuỗi, không phải sự kiện mới |

1. Tin hủy **không bao giờ** được tính vào nhóm gốc. "Tạm dừng phát hành" không phải "phát hành".
2. Sự kiện gốc **vẫn giữ** trong mẫu, dù sau đó bị hủy. Bỏ nó đi là dùng thông tin tương lai.
3. Phép so phụ: cắt cửa sổ của sự kiện gốc ở phiên liền trước tin hủy hoặc đổi. Ảnh hưởng nhỏ: 17 thay đổi rơi vào cửa sổ 20 phiên và 3 vào cửa sổ 5 phiên, tính cả đổi lịch.
4. Hủy và đổi phương án ở mã thanh khoản mới có 41 tin trong ba năm. **Chỉ mô tả, không kiểm định.**

### 2.5 Điều kiện nhận bộ nhãn

- Dùng **tập kiểm định mù** đang được tạo ở luồng riêng, 100 tin mỗi nhóm chính và 100 tin bị loại.
- Ít nhất **95/100 đúng** ở từng nhóm chính. Lỗi đảo ngược ý nghĩa ở nhóm chính phải bằng 0.
- Không dùng tin trong tập này để chỉnh quy tắc. Nhãn chưa đạt thì sửa, rồi đo trên tập mới.

## 3. Ghép đối chứng

### 3.1 Công thức mới

`d = bình quân của [(Δln vốn hóa / 1,2)², (Δln thanh khoản / 1,5)², (Δln biến động / 0,3)², (Δđà giá 20 phiên / 0,06)²]`

- Giữ mã có `d ≤ 1`. Xếp theo `d`, cộng 0,5 nếu khác ngành. Lấy 5 mã; có 3 hoặc 4 thì lấy 3; ít hơn thì không so.
- Mọi đại lượng đo tới phiên liền trước tin.

### 3.2 Vì sao phải chỉnh thang

Tiêu chí đặt trước: chênh chuẩn hóa của cả bốn đại lượng không quá 0,10, độ phủ từ 70%. Bản nháp 1 (vốn hóa 1,5; đà giá 0,08) **không đạt** trên nhãn mới:

| Nhóm | Bản nháp 1, lớn nhất | Bản nháp 2, lớn nhất | Đà giá | Biến động | Vốn hóa | Thanh khoản | Phủ |
|---|---|---|---|---|---|---|---|
| R1 | **0,129** (đà giá) | **0,096** | −0,09 | 0,10 | −0,08 | −0,02 | 96% |
| C1 | **0,101** (vốn hóa) | **0,078** | 0,03 | −0,03 | 0,08 | −0,04 | 98% |
| C2 | 0,033 | 0,029 | 0,03 | −0,03 | 0,00 | 0,02 | 97% |
| D1 | 0,054 | 0,060 | 0,03 | −0,01 | 0,00 | 0,06 | 96% |

- Tôi thử lưới 36 tổ hợp thang và hệ số phạt, chọn tổ hợp đạt tiêu chí ở cả bốn nhóm với độ phủ cao nhất trong các tổ hợp có phạt 0,5.
- **R1 đạt sát ngưỡng.** Nhóm này chỉ có 143 tin nên số cân bằng có sai số khoảng 0,08. Nhãn đổi phiên bản có thể làm nó vượt ngưỡng trở lại.
- "Gỡ hoặc hạ mức" (38 tin) lệch thanh khoản −0,15, không đạt. Nhóm này chỉ thăm dò.

### 3.3 Độ nhạy của hệ số phạt khác ngành

| Hệ số phạt | Chênh lớn nhất: R1 | C1 | C2 | D1 | Phủ thấp nhất | Đối chứng khác ngành, R1 | Độ tản, 20 phiên |
|---|---|---|---|---|---|---|---|
| Chỉ cùng ngành | 0,15 | 0,10 | 0,04 | 0,06 | **55%** | 0% | 8,48% |
| 2 | 0,13 | 0,09 | 0,03 | 0,06 | 96% | 38% | 8,75% |
| 1 | 0,13 | 0,09 | 0,03 | 0,06 | 96% | 38% | 8,75% |
| **0,5** | **0,10** | **0,08** | **0,03** | **0,06** | **96%** | **49%** | **8,80%** |
| 0,25 | 0,07 | 0,07 | 0,03 | 0,04 | 96% | 64% | 8,89% |
| Không xét ngành | 0,07 | 0,07 | 0,03 | 0,04 | 96% | 86% | 9,00% |

*Độ tản: khoảng tứ phân vị của kết quả trên ngày ngẫu nhiên không có tin. Càng nhỏ, phép đo càng ít nhiễu.*

- **Phạt 1 và 2 cho kết quả giống hệt nhau.** Vì `d` không quá 1, phạt từ 1 trở lên nghĩa là chỉ lấy khác ngành khi cùng ngành không đủ.
- **0,5 là mức phạt lớn nhất trong các mức đã thử còn đạt tiêu chí ở R1**, tức giữ được nhiều đối chứng cùng ngành nhất. Phạt nhỏ hơn cân bằng tốt hơn một chút nhưng nhiễu hơn và mất yếu tố ngành.
- Trên ngày ngẫu nhiên, mọi mức phạt đều lệch dưới 0,1%, không mức nào tự tạo ra hiệu ứng.
- Phép so phụ bắt buộc: chạy lại với "chỉ cùng ngành" và "không xét ngành".

### 3.4 Vốn hóa

Số ở mục 3 vẫn dùng vốn hóa kiểu m9-2 (lợi nhuận chia EPS). Việc chuyển sang 51003 **chờ luồng kiểm toán** trả lời hai câu:

1. 51003 của một ngày quá khứ có đúng là số biết được ngày đó không. Báo cáo kiểm toán cho thấy VNDirect cộng trước cổ phiếu quyền mua ở MSB và VBB, tức có thể dùng thông tin sớm.
2. Kết luận cuối cho 8 mã lệch, gồm KKC và NAP.

Nếu 51003 không đúng thời điểm, M9-3 giữ cách của m9-2 và đánh dấu mã vừa đổi số cổ phiếu. Có số mới thì đo lại mục 3.

## 4. Giả thuyết chính

| Mã | Phép so | Chiều dự đoán |
|---|---|---|
| R1 | Rủi ro mới, phản ứng 5 phiên | Âm |
| C1a | Cổ tức tiền mặt, 5 phiên | Dương |
| C1b | Cổ tức tiền mặt, 20 phiên | Dương |
| C2 | Cổ tức cổ phiếu, cổ phiếu thưởng, 5 phiên | Dương |
| D1 | Phát hành thu tiền, 5 phiên | Âm |

**Chiều dự đoán chỉ là giả thuyết để kiểm định:**

1. Phép thử luôn **hai phía**. Kết quả ngược chiều cũng được báo cáo như kết quả cùng chiều.
2. Không dùng chiều này để gắn tin tốt, tin xấu, để đặt mức P1–P3, hay để cộng trừ điểm.
3. Ngay cả khi được công nhận, kết quả chỉ nói về trung vị của **nhóm**, không nói về một tin cụ thể.
4. Ngược chiều và có ý nghĩa: ghi "bác bỏ chiều dự đoán". Không đổi giả thuyết rồi công nhận trên cùng dữ liệu.

## 5. Thống kê

**Giữ như m9-2:** trung vị theo sự kiện; khoảng tin cậy rộng hơn trong hai cách; tối thiểu 30 cụm mới nêu số; mã rời sàn vẫn tính; Benjamini–Hochberg 10%, nay chỉ trong 5 phép so chính. **Không dùng cửa sổ 60 phiên để kết luận.**

**Hai loại giả dược, phải đạt trước khi khóa:** ngày ngẫu nhiên (40 hạt giống, quy tắc như m9-2) và dời lịch (200 lần mỗi nhóm, báo nhầm không quá 10%).

Thử trước phép dời lịch với nhãn và cách ghép mới, 80 lần mỗi nhóm:

| Nhóm | Mức nền, 5 phiên | Báo nhầm, 5 phiên | Mức nền, 20 phiên | Báo nhầm, 20 phiên |
|---|---|---|---|---|
| R1 | −0,27% | 6/80 | **−1,03%** | **12/80 (15%)** |
| C1 | 0,00% | 4/80 | 0,01% | 2/80 |
| C2 | 0,02% | 5/80 | 0,06% | 3/80 |
| D1 | 0,05% | 3/80 | 0,03% | 4/80 |

- Cả 5 phép so chính đều dưới 10%.
- **R1 ở 20 phiên không đạt.** Mã sắp hoặc vừa bị xử lý vốn đã yếu hơn đối chứng, kể cả ngày không có tin. Vì vậy R1 chỉ kiểm định ở 5 phiên.

## 6. Tiêu chuẩn công nhận ngoài mẫu

### 6.1 Thời điểm

- Chỉ tính tin công bố **sau ngày khóa**. Từ 01/2024 tới ngày khóa là trong mẫu, chỉ để mô tả.
- **Kiểm định đúng một lần, 36 tháng sau ngày khóa**, cả 5 phép so cùng lúc. Không gia hạn. Muốn kéo dài phải lập phiên bản mới.
- Mốc 12 và 24 tháng chỉ báo số sự kiện, trung vị và tình trạng cân bằng, ghi "chưa kiểm định". Không báo khoảng tin cậy, để không ai dừng lúc số đang đẹp.

### 6.2 Điều kiện công nhận: phải đủ cả tám

| | Điều kiện | Ngưỡng |
|---|---|---|
| 1 | Đủ mẫu | Từ 100 cụm và 20 khối thời gian |
| 2 | Có ý nghĩa thống kê | Đạt Benjamini–Hochberg 10% trong 5 phép so |
| 3 | Đúng chiều đã ghi ở mục 4 | Cùng dấu |
| 4 | Lớn hơn mức nền | Mức nền từ phép dời lịch không quá 1/3 kết quả |
| 5 | Không phụ thuộc cách ghép | Cùng dấu ở: chỉ cùng ngành, không xét ngành, cổ phiếu thông thường |
| 6 | Không phụ thuộc cách xử lý tin | Cùng dấu khi đưa lại tin nhiều nội dung, và khi cắt ở tin hủy |
| 7 | Cân bằng trên chính mẫu ngoài | Chênh chuẩn hóa không quá 0,10; độ phủ từ 70% |
| 8 | Nhãn vẫn đúng | Đọc mù 100 tin ngoài mẫu mỗi nhóm, từ 95 tin đúng |

### 6.3 Bốn kết luận có thể có

| Kết luận | Khi nào |
|---|---|
| **Công nhận** | Đủ cả tám điều kiện |
| **Bác bỏ chiều dự đoán** | Có ý nghĩa thống kê nhưng ngược chiều |
| **Không lặp lại** | Không có ý nghĩa, và khoảng tin cậy loại trừ được mức đo trong mẫu |
| **Chưa kết luận** | Mọi trường hợp còn lại |

"Chưa kết luận" không có nghĩa là "không có ảnh hưởng". "Công nhận" không có nghĩa là giao dịch có lãi: điều đó xét riêng ở phần mô phỏng sau chi phí. Đưa vào chấm điểm vẫn cần bạn duyệt riêng.

### 6.4 Sau 36 tháng phát hiện được hiệu ứng cỡ nào **[Ước tính]**

| Phép so | Số cụm sau 36 tháng | Hiệu ứng nhỏ nhất phát hiện được | Mức m9-2 đo trên nhãn cũ | Triển vọng |
|---|---|---|---|---|
| C1a | ~530 | 0,46% | 0,51% | Đủ, không dư nhiều |
| C1b | ~530 | 1,03% | 1,09% | Đủ, không dư nhiều |
| C2 | ~300 | 0,62% | 0,51% | Hơi thiếu |
| D1 | ~150 | 0,88% | 0,13% | Thiếu, trừ khi nhãn sạch cho hiệu ứng lớn hơn hẳn |
| R1 | ~130 | 1,1–2,2% | 1,45% | Không chắc |

- Tính cho 80% khả năng phát hiện, ở mức p 2% là ngưỡng khắt khe nhất của Benjamini–Hochberg với 5 phép so.
- Mức m9-2 của C1 và C2 lấy từ nhóm cổ tức gộp; của D1 từ nhóm pha loãng gộp.
- R1 có khoảng rộng vì giá dao động quanh ngày có tin mạnh gần gấp đôi ngày thường.

**Đính chính bản nháp 1:** bản đó ghi "cổ tức ~20 tháng, rủi ro mới 3–4 năm". Số đó dùng ngưỡng p 5% cho từng phép so và chưa gộp các tin cùng chuỗi. Con số đúng hơn là bảng trên.

## 7. So với m9-2

Đổi từng thứ một để biết khác biệt đến từ đâu: nhãn mới, rồi cách ghép mới, rồi vốn hóa mới. m9-2 vẫn chạy song song. M9-3 thay m9-2 chỉ khi nhãn, cân bằng, giả dược, phép cắt dữ liệu tại 3 ngày và phép tính lại độc lập đều đạt. **Kết quả lớn hay nhỏ không phải là tiêu chí.**

## 8. Trình tự và cổng chặn

| Bước | Việc | Trạng thái |
|---|---|---|
| 1 | Bộ phân loại bản mới, chấm tập kiểm định mù | Đang chờ |
| 2 | Xác minh 51003 và 8 mã lệch vốn hóa | Đang chờ |
| 3 | Đo lại mục 2 và 3 với nhãn và vốn hóa cuối | Chưa, cần bước 1 và 2 |
| 4 | Lập trình M9-3 thành tệp riêng, chạy đủ giả dược | Chưa |
| 5 | **Bạn duyệt**, khóa bằng một commit ghi ngày | Chưa |
| 6 | Chạy kết quả lần đầu | Chưa. **Không chạy trước bước 5** |

**Một điểm cần bạn quyết khi khóa:** mốc kiểm định duy nhất 36 tháng (mục 6.1). Tôi đề xuất mốc này vì ngắn hơn thì cổ tức cũng chưa đủ mẫu.

## 9. Giới hạn

- Bộ phân loại 2.1 chưa được kiểm độc lập trên các nhóm M9-3. Số đếm có thể đổi.
- Thang ghép được chọn trên chính mẫu 2024–2026, nên cân bằng ngoài mẫu có thể kém hơn. Điều kiện 7 kiểm tra điều này.
- Kết quả m9-2 và hai biến thể ghép (đà giá thang 0,12; không xét ngành) đã được xem ngày 29/12. Các lựa chọn ở đây dựa trên nhãn và giá trước tin, nhưng trong mẫu không thể coi là hoàn toàn chưa biết gì.
- Phần lớn tin rủi ro (81%) thuộc mã kém thanh khoản, nằm ngoài phép đo.
- Phân ngành trước 25/12/2026 không theo thời điểm.

## 10. Trạng thái và bằng chứng

| Trạng thái | Nội dung |
|---|---|
| Đã thực hiện | Bản thiết kế này; `tools/m9-3-nhan.js`; `tools/m9-3-do.js` |
| Đã kiểm thử | 5 kiểm thử nhãn M9-3 đạt |
| Đã kiểm chứng trên dữ liệu thật | Số đếm, cân bằng, độ nhạy hệ số phạt, phép dời lịch |
| Đang chờ dữ liệu | Bộ nhãn cuối, 51003, tập kiểm định mù |
| Chưa thực hiện | Lập trình, khóa, chạy M9-3 |
| Đã triển khai | Không có gì |

Không công cụ nào ở trên tính lợi nhuận sau tin của sự kiện thật. Chạy lại: `DATA_DIR=... PART=nhan` (mục 2), `can-bang`, `luoi` và `phat` (mục 3), `dich N=80` (mục 5) với `node tools/m9-3-do.js`.

## Lịch sử thay đổi

| Bản | Thay đổi |
|---|---|
| Nháp 1, 30/12/2026 sáng | Bản đầu, dùng nhãn nháp theo từ khóa |
| Nháp 2, 30/12/2026 chiều | Dùng nhãn 2.1-shadow. Chỉnh thang vốn hóa 1,5 → 1,2 và đà giá 0,08 → 0,06. Thêm quy tắc tin nhiều nội dung, thay đổi sau công bố, tiêu chuẩn ngoài mẫu. Thay ước tính thời gian ngoài mẫu |
