# Nghiệm thu phương pháp M9-2

Ngày lập: 29/12/2026. Mẫu kiểm định cắt tại 25/12/2026, ngày chốt phương pháp.

**Kết luận: CONDITIONAL PASS.** Dùng được cho nghiên cứu mô tả ở cửa sổ 1, 5 và 20 phiên. **Chưa đủ để dùng làm tín hiệu giao dịch:** toàn bộ kết quả là trong mẫu, và nhãn của vài nhóm tin còn lẫn. Cửa sổ 60 phiên: **FAIL**.

| Phần | Trạng thái | Lý do chính |
|---|---|---|
| 2.1 Vốn hóa lịch sử | PASS | Sai số trung vị 0,02%; thay bằng vốn hóa lịch sử thật không đổi kết luận |
| 2.2 Nhóm đối chứng | CONDITIONAL PASS | Cân bằng tốt về quy mô, thanh khoản; chưa cân bằng đà giá ở nhóm rủi ro nặng |
| 2.3 Thống kê, 1, 5 và 20 phiên | PASS | Giả dược đạt cả hai chuẩn |
| 2.3 Thống kê, 60 phiên | FAIL | Lệch −0,18%, vượt ngưỡng 0,15% |
| 2.4 Khả năng giao dịch | CONDITIONAL PASS | Chi phí công bằng; giờ khớp và trượt giá vẫn là giả định |
| 2.5 Ngoài mẫu | PENDING | Mới 12 sự kiện sau ngày chốt, 2 sự kiện đủ thanh khoản |

## 1. Hiện trạng trước khi thực hiện

- 42.793 sự kiện, 12.587 sự kiện của mã đủ thanh khoản, 91 phép so, 8 phép so còn ý nghĩa sau hiệu chỉnh.
- Chưa có: kiểm chứng vốn hóa ước tính, độ nhạy theo số đối chứng, bảng cân bằng hai nhóm, giả dược báo từng hạt giống.

## 2. Vấn đề phát hiện

1. **Vốn hóa ước tính bị trễ khi doanh nghiệp đổi số cổ phiếu.** Ở nhóm này sai số P95 là 33%.
2. **Nhóm rủi ro nặng đã giảm giá trước tin** nhiều hơn đối chứng 3,3 điểm % trong 20 phiên.
3. **Nhãn sự kiện còn lẫn.** Đây là hạn chế lớn nhất, xem mục 7.5.
4. **Khoảng tin cậy theo khối thời gian quá hẹp ở 60 phiên:** nếu **chỉ** dùng cách này, 5/20 hạt giống loại 0 dù không có hiệu ứng nào. Quy tắc của m9-2 lấy khoảng rộng hơn trong hai cách nên ra 0/20 (mục 7.3). Xem [giải thích](giai-thich-m9-2-5-20-va-0-20.md).

## 3. Nguyên nhân gốc

- **Vốn hóa:** số cổ phiếu được tính bằng lợi nhuận chia EPS. Cả hai số đều là tổng 4 quý, cùng kỳ. Số chỉ đổi khi có báo cáo quý mới, nên giữa hai báo cáo nó chậm hơn thực tế.
- **Đà giá:** m9-2 ghép theo ngành, vốn hóa, thanh khoản và biến động, không ghép theo đà giá.
- **Nhãn:** phân loại chỉ dựa vào tiêu đề và quy tắc từ khóa.

## 4. Nội dung đã sửa

Không sửa M9-2. Chỉ thêm công cụ kiểm định, không ghi vào dữ liệu của trang. Kết quả m9-1 và m9-2 giữ nguyên.

## 5. Danh sách file thay đổi

| File | Commit | Nội dung |
|---|---|---|
| `tools/m9-audit.js` | `b4e414b` | Công cụ kiểm định (mới, chỉ đọc) |
| `.github/workflows/nghiem-thu.yml` | `b4e414b` | Chạy công cụ (mới) |
| `.github/workflows/tests.yml` | `b4e414b` | Kiểm cú pháp công cụ mới |

## 6. Phương pháp kiểm thử

Dữ liệu cắt tại 25/12. Mọi biến thể chỉ là phân tích độ nhạy, không thay m9-2. Quy tắc đạt giả dược giữ như đã công bố: lệch bình quân không quá 0,15% và không quá 10% hạt giống có khoảng tin cậy loại 0, ở cả hai chuẩn.

## 7. Kết quả và số liệu thực tế

### 7.1 Vốn hóa lịch sử [Đo]

So số cổ phiếu ước tính với vốn hóa hằng ngày của VNDirect (51003), 37 mốc cuối tháng từ 12/2023. 51003 khớp số lưu hành hiện tại của HOSE: lệch trung vị 0,00%, P95 0,04%.

| Nhóm | Số quan sát | Sai số trung vị | P95 | Lệch quá 2 lần |
|---|---|---|---|---|
| Tất cả mã | 52.506 | 0,02% | 8,6% | 0,55% |
| Đủ thanh khoản | 12.604 | 0,02% | 13,1% | 0,57% |
| Đủ thanh khoản, có đổi số cổ phiếu trong 12 tháng | 4.658 | 0,04% | 33,3% | 1,52% |
| Đủ thanh khoản, không đổi | 7.946 | 0,01% | 1,0% | 0,01% |
| Đang lỗ 4 quý | 957 | 0,02% | 4,5% | 0,10% |

- **Độ phủ:** 93,4% mọi mã, 98,5% mã đủ thanh khoản.
- **EPS:** 15.632 quý; 245 quý thiếu EPS, 2 quý bằng 0, 2.406 quý âm. Doanh nghiệp lỗ vẫn tính được vì lợi nhuận và EPS cùng dấu ở mọi quý.
- **Bình quân hay lưu hành:** ở HPG, thương số giữ đúng 7,68 tỷ cổ phiếu qua bốn quý liền. Vậy VNDirect chia theo số lưu hành, không theo bình quân gia quyền. Mới kiểm chi tiết một mã.
- **Ngoại lệ lớn nhất:** F88 −96%, TRC −75%, L40, KSF −67%, VHM −50%. Tất cả đều có đổi số cổ phiếu, và ước tính đều thấp hơn thật, tức là trễ.
- **Không dùng số tương lai:** ước tính chỉ lấy báo cáo đã công bố trước ngày tin.

**Thay vốn hóa rồi ghép lại:** 83,7% sự kiện giữ nguyên cả 5 đối chứng.

| Nhóm | m9-2 | Dùng 51003 |
|---|---|---|
| Rủi ro nặng, 5 phiên | −1,45% [−2,33; −0,64] | −1,31% [−2,22; −0,56] |
| Rủi ro nặng, 20 phiên | −1,89% [−3,22; −0,67] | −1,76% [−3,20; 0,08] |
| Cổ tức, 5 phiên | +0,51% [0,33; 0,68] | +0,55% [0,33; 0,72] |
| Cổ tức, 20 phiên | +1,09% [0,56; 1,57] | +1,08% [0,69; 1,63] |

### 7.2 Nhóm đối chứng [Đo]

**Số đối chứng 3, 4, 5** (chỉ các sự kiện có đủ 5 đối chứng):

| Nhóm | 3 | 4 | 5 | m9-2 |
|---|---|---|---|---|
| Rủi ro nặng, 5 phiên | −1,53% | −1,11% | −1,37% | −1,45% |
| Rủi ro nặng, 20 phiên | −1,68% | −1,70% | −1,60% | −1,89% |
| Cổ tức, 5 phiên | +0,51% | +0,48% | +0,48% | +0,51% |
| Cổ tức, 20 phiên | +1,04% | +1,01% | +1,25% | +1,09% |

**Tỷ lệ ghép:** tùy loại tin, 61–79% sự kiện có đủ 5 đối chứng, 3–18% có 3–4, 12–23% không ghép được.

**Cân bằng** (chênh lệch chuẩn hóa; trên 0,1 là đáng chú ý):

| Nhóm | Vốn hóa | Thanh khoản | Biến động | Đà 5 phiên | Đà 10 | Đà 20 |
|---|---|---|---|---|---|---|
| Rủi ro nặng | −0,05 | −0,01 | 0,13 | −0,18 | −0,18 | **−0,30** |
| Cổ tức | 0,06 | −0,01 | −0,04 | 0,08 | 0,09 | 0,10 |
| Gỡ cảnh báo (33 sự kiện) | 0,02 | −0,11 | −0,03 | **0,40** | **0,51** | **0,31** |
| Cổ đông lớn bán | −0,05 | −0,04 | 0,15 | 0,04 | 0,06 | 0,09 |

**Biến thể ghép:**

| Nhóm | m9-2 | Thêm đà giá | Bỏ điều kiện cùng ngành | Cả hai |
|---|---|---|---|---|
| Rủi ro nặng, 5 phiên | −1,45% | −1,42% | −1,39% | −1,62% |
| Rủi ro nặng, 20 phiên | −1,89% | **−1,02% [−3,07; 0,00]** | −2,19% | −2,65% |
| Cổ tức, 5 phiên | +0,51% | +0,48% | +0,45% | +0,55% |
| Cổ tức, 20 phiên | +1,09% | +1,00% | +0,87% | +0,79% |

Đọc kết quả:

- **Rủi ro nặng 5 phiên và cổ tức 5, 20 phiên** giữ dấu và khoảng tin cậy không chứa 0 ở cả bốn cách ghép.
- **Rủi ro nặng 20 phiên không vững:** một phần là đà giảm có sẵn trước tin. m9-2 cũng không giữ kết quả này sau hiệu chỉnh.
- **Phân ngành:** m9-2 dùng ngành hiện tại cho quá khứ. Bỏ hẳn điều kiện ngành cũng không đổi kết luận, nên ảnh hưởng của việc này nhỏ.

### 7.3 Thống kê [Đo]

**Giả dược, 20 hạt giống × 4.000 ngày ngẫu nhiên:**

| Cửa sổ | Chuẩn | Lệch bình quân | Thấp nhất – cao nhất | Hạt giống loại 0 | Kết quả |
|---|---|---|---|---|---|
| 1 phiên | Tương đồng | 0,00% | 0,00 – 0,00 | 0/20 | Đạt |
| | Thông thường | 0,00% | 0,00 – 0,00 | 0/20 | Đạt |
| 5 phiên | Tương đồng | −0,02% | −0,11 – 0,03 | 0/20 | Đạt |
| | Thông thường | 0,00% | −0,10 – 0,14 | 0/20 | Đạt |
| 20 phiên | Tương đồng | −0,05% | −0,25 – 0,18 | 0/20 | Đạt |
| | Thông thường | −0,04% | −0,31 – 0,17 | 1/20 | Đạt |
| 60 phiên | Tương đồng | **−0,18%** | −0,58 – 0,48 | 0/20 | **Không đạt** |
| | Thông thường | −0,01% | −0,45 – 0,49 | 0/20 | Đạt |

- Cột "Hạt giống loại 0" đếm theo quy tắc m9-2 (khoảng rộng hơn). 0/20 chưa đủ để nói khoảng tin cậy đúng hay quá rộng. Phép thử dời lịch ngày 30/12, giữ cách tin dồn cụm, cho tỷ lệ báo nhầm 3,8% ở 5 phiên và 4,6% ở 20 phiên, gần mức 5% thiết kế.
- Bình quân số học của giả dược dương (0,27% ở 5 phiên, 0,59% ở 20 phiên) do lợi nhuận lệch phải. Vì vậy phải dùng trung vị.

**Hai cách tính khoảng tin cậy và số nhóm độc lập:**

| Nhóm | Sự kiện | Cụm độc lập | Khối thời gian | Theo cụm | Theo khối |
|---|---|---|---|---|---|
| Rủi ro nặng, 5 phiên | 302 | 285 | 111 | [−2,21; −0,70] | [−2,43; −0,62] |
| Cổ tức, 5 phiên | 1.359 | 1.217 | 147 | [0,32; 0,71] | [0,37; 0,71] |
| Cổ tức, 20 phiên | 1.344 | 673 | 37 | [0,60; 1,63] | [0,67; 1,57] |

**Benjamini–Hochberg 10%:** 8/91 phép so được giữ. Bảy phép dùng được: rủi ro nặng 1 và 5 phiên; cổ tức 1, 5, 20 phiên; mô phỏng cổ tức 5 và 20 phiên. Phép thứ tám là rủi ro nặng 60 phiên, **không dùng** vì cửa sổ này không đạt giả dược.

**83/91 phép so không có ý nghĩa**, gồm mọi phép so của: báo cáo tài chính, kế hoạch, M&A, pha loãng, xử phạt, giải trình, thay đổi lãnh đạo, hợp đồng, cổ đông lớn mua hoặc bán.

### 7.4 Khả năng giao dịch

Phí 0,15% mỗi chiều, thuế bán 0,1%, trượt giá 0,1–0,5% theo thanh khoản, áp như nhau cho lệnh và đối chứng. Lệnh 100 triệu đồng, không quá 5% giá trị giao dịch bình quân. **[Giả định]** cho trượt giá và cỡ lệnh.

| Nhóm | Mua được | Tuyệt đối, sau phí | Vượt trội, sau phí |
|---|---|---|---|
| Cổ tức, 5 phiên | 1.211/1.575 | **−0,79%** | +0,28% [0,06; 0,49] |
| Cổ tức, 20 phiên | 1.195/1.559 | **−0,92%** | +0,88% [0,17; 1,47] |
| Rủi ro nặng, 5 phiên | 237/364 | −2,84% | −0,48% [−1,48; 0,13] |
| Báo cáo tài chính, 5 phiên | 1.859/2.963 | −1,57% | −0,16% [−0,44; 0,03] |

- **Không nhóm nào có lãi tuyệt đối sau phí ở mức trung vị.** Vượt đối chứng không có nghĩa là có lãi.
- **Không mua được:** chủ yếu vì thanh khoản; thêm các trường hợp giá trần, không giao dịch, rời sàn. Không bán được thì chờ tối đa 10 phiên, không giả định bán ở giá cuối.
- **Mã đã rời danh mục:** kho có 257 mã, 1.597 sự kiện, đều được tính.
- **70,6% sự kiện thuộc mã kém thanh khoản**, nằm ngoài kết luận. Với rủi ro nặng là 83%.
- **Ba mốc giờ tách riêng:** giờ công bố, giờ hệ thống nhận, giờ giao dịch được.
- **Độ trễ 35 phút là [Giả định]** cho quá khứ. Số đo thật trong tuần 22–29/12: HOSE 21 giây, VNDirect 30 phút ở mức trung vị.
- Dữ liệu ngày không cho biết lợi nhuận theo phút.

### 7.5 Độ sạch của nhãn sự kiện [Đo, một người đọc]

| Nhóm | Phát hiện |
|---|---|
| Rủi ro nặng (2.004 tiêu đề) | 794 (40%) chỉ là "duy trì" hoặc "giữ nguyên" tình trạng cũ; 398 (20%) là giải trình, khắc phục; 111 (6%) có chữ giải thể, trong mẫu đọc tay phần lớn là giải thể công ty con |
| Pha loãng (3.284) | 395 (12%) là trái phiếu thường, không pha loãng; 1.054 (32%) là thông báo kết quả, không phải kế hoạch mới |
| Lãnh đạo chủ chốt (408) | 151 (37%) là cấp phó |
| Cổ tức (7.477) | Mẫu 35 tiêu đề đều đúng loại; 2.066 (28%) là cổ tức bằng cổ phiếu, đang gộp với tiền mặt |

Nhãn lẫn thường làm hiệu ứng thật bị nhỏ đi. Do đó "không có ý nghĩa" ở nhóm pha loãng và lãnh đạo **không chứng minh** là không có ảnh hưởng.

### 7.6 Ngoài mẫu

Đến 28/12 có 12 sự kiện sau ngày chốt: 7 thay đổi lãnh đạo, 2 cổ tức, 2 báo cáo tài chính, 1 pha loãng. Chỉ 2 sự kiện đủ thanh khoản. **Chưa thể kết luận.**

## 8. Bằng chứng có thể kiểm tra lại

- Run `52472185829` và `52473706615`, artifact `nghiem-thu-chinh`, `nghiem-thu-von`, `nghiem-thu-0` đến `nghiem-thu-3`. Trên 71 dòng kết quả đem so giữa hai lần chạy, chỉ 2 số lệch 0,01 điểm % do tin mới nạp thêm; dòng sự kiện sau ngày chốt đổi đúng như dự kiến.
- Đối chiếu độc lập bằng cách tính thứ hai: 530 phép so, 0 sai lệch (run `52471083748`).
- Cắt dữ liệu tại 3 ngày: 449.977 kết quả đã chốt, 0 sai khác, tức không dùng dữ liệu tương lai.

## 9. Hạn chế còn tồn tại

- Toàn bộ kết luận là trong mẫu.
- Một người đọc nhãn, không có người thứ hai độc lập.
- 51003 và giá cùng từ VNDirect.
- Thị trường trong mẫu chỉ khoảng 3 năm; cửa sổ 20 phiên có 37 khối thời gian.

## 10. Nhiệm vụ chưa hoàn thành

- Kiểm ngoài mẫu: PENDING. 30 cụm mỗi nhóm chỉ đủ để nêu số. Để có 80% khả năng phát hiện hiệu ứng cỡ trong mẫu ở 5 phiên, cổ tức cần khoảng 360 cụm (~11 tháng), rủi ro nặng 160–230 cụm (~20–28 tháng) **[Ước tính]**.
- Đo trượt giá thật: chưa có dữ liệu.

## 11. Đề xuất bước tiếp theo

Đề xuất **M9-3**, bản thiết kế đầy đủ ở [thiet-ke-m9-3.md](thiet-ke-m9-3.md), chờ bạn duyệt, chưa chạy:

| Thay đổi | Lý do |
|---|---|
| Tách "duy trì" và "giải trình" khỏi rủi ro nặng; bỏ giải thể công ty con | 40% nhóm không phải tin mới |
| Bỏ trái phiếu thường và thông báo kết quả khỏi pha loãng; tách cấp phó khỏi lãnh đạo chủ chốt | Nhãn sai định nghĩa |
| Tách cổ tức tiền mặt và cổ phiếu | Hai cơ chế khác nhau |
| Thêm đà giá 20 phiên vào khoảng cách ghép | Rủi ro nặng chưa cân bằng |
| Dùng 51003 thay LNST/EPS | Hết trễ khi đổi số cổ phiếu |

Nếu duyệt, phương pháp được viết và khóa trước khi chạy. m9-2 vẫn chạy song song để so. Phần ngoài mẫu của m9-3 tính từ ngày khóa mới.

## Lịch sử thay đổi

| Ngày | Thay đổi |
|---|---|
| 29/12/2026 | Bản đầu |
| 30/12/2026 | Nói rõ 5/20 và 0/20 là hai cách đếm. Rút lại nhận định "khoảng tin cậy hơi rộng" và ước tính ngoài mẫu "cổ tức 1–2 tháng, rủi ro nặng 4–5 tháng" dựa trên 30 cụm. Không đổi trạng thái PASS, FAIL nào |
