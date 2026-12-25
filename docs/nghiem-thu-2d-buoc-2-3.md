# Báo cáo nghiệm thu Giai đoạn 2D, bước 2 và 3 (bản 2)

Ngày lập: 25/12/2026, sửa tối cùng ngày sau nghiệm thu có điều kiện. Phạm vi: M2 (sức mạnh tương đối), M4 phần cuối ngày (luân chuyển ngành), M5 (độ rộng), M6 (trạng thái thị trường), M9 cửa sổ phiên (phản ứng giá sau sự kiện). Số liệu tính đến phiên 25/12/2026, bản sơ bộ lúc 15:30.

## 1. Điểm chính của bản 2

1. **Kết luận về mô phỏng ở bản 1 là sai cách.** Bản 1 lấy số sau chi phí trừ nhóm so sánh trước chi phí, nên loại tin nào cũng có vẻ kém. Khi nhóm so sánh chịu cùng chi phí, tin cổ tức **vượt** nhóm tương đồng +0,28% sau 5 phiên và +0,88% sau 20 phiên.
2. **Vượt trội không có nghĩa là có lãi.** Lệnh theo tin cổ tức vẫn **lỗ** ở mức trung vị: −0,79% sau 5 phiên, −0,92% sau 20 phiên, đã trừ chi phí. Mua và giữ VN-Index cùng thời gian, sau chi phí, là −0,43% và +0,30%.
3. **Số kết quả "có ý nghĩa" giảm từ 35/94 xuống 8/91 phép so.** Chỉ còn hai loại tin khác biệt rõ: rủi ro nặng và cổ tức.
4. **Độ lệch +0,78% ở 60 phiên phần lớn là may rủi của một hạt giống**, cộng một phần lệch thật khoảng +0,3% do cách tính theo cụm. Cách mới giảm độ lệch, nhưng cửa sổ 60 phiên **vẫn chưa đạt** ngưỡng ở chuẩn chính (−0,18%, ngưỡng 0,15%).
5. **Điểm và thứ hạng của cả 1.515 mã không đổi**, kiểm tra trên đầu ra thật.

## 2. Trước và sau khi sửa

| Nội dung | Bản 1 (m9-1) | Bản 2 (m9-2) |
|---|---|---|
| So sánh hiệu suất | Sau chi phí so với trước chi phí | Cùng loại với cùng loại; báo riêng tuyệt đối và vượt trội, trước và sau chi phí |
| Đối chứng của mô phỏng | Trung vị thị trường, không theo quy tắc giao dịch | Mô phỏng cùng giờ nhận tin, quy tắc vào lệnh, thời gian giữ, thanh khoản, phí, thuế, trượt giá |
| Chuẩn chính | Cổ phiếu thông thường | Nhóm tương đồng: cùng ngành, gần về vốn hóa, thanh khoản, biến động trước tin. Vẫn giữ ba chuẩn còn lại |
| Chuẩn thụ động | Không tách riêng | Mua và giữ VN-Index, trước và sau chi phí |
| Giá trị nêu ra | Trung vị các trung vị cụm | Trung vị các sự kiện; cụm và khối thời gian chỉ dùng tính sai số |
| Kiểm định ngày ngẫu nhiên | 1 hạt giống | 20 hạt giống mỗi lần xuất bản, ngưỡng đạt đặt trước |
| Mã rời sàn trong cửa sổ | Bỏ qua | Tính tới giá cuối cùng, đếm riêng |
| Độ nhạy theo độ trễ | Không có | 5 phương án |
| Phiên bản phương pháp | Không có | [m9-2](phuong-phap-m9.md), chốt trước khi xem kết quả |

| Loại tin, chỉ tiêu | Bản 1 | Bản 2, chuẩn chính | Bản 2, so cổ phiếu thông thường |
|---|---|---|---|
| Rủi ro nặng, phản ứng 5 phiên | −1,55%, rõ | −1,45%, **rõ** | −1,66% |
| Rủi ro nặng, phản ứng 20 phiên | −1,98%, rõ | −1,89%, không còn ý nghĩa sau hiệu chỉnh | −2,61% |
| Rủi ro nặng, mô phỏng 5 phiên, vượt trội sau chi phí | −1,92% | −0,48%, không rõ | −0,94% |
| Cổ tức, phản ứng 5 phiên | +0,71%, rõ | +0,51%, **rõ** | +0,67% |
| Cổ tức, phản ứng 20 phiên | +1,11%, rõ | +1,09%, **rõ** | +1,17% |
| Cổ tức, mô phỏng 5 phiên, vượt trội sau chi phí | −0,49% | **+0,28%** | +0,46% |
| Cổ tức, mô phỏng 20 phiên, vượt trội sau chi phí | +0,24% | **+0,88%** | +0,94% |
| Báo cáo tài chính, phản ứng 5 phiên | −0,27%, rõ | −0,17%, không rõ | −0,24% |
| Giải trình lợi nhuận, phản ứng 1 phiên | +0,15%, rõ | +0,08%, không rõ | +0,14% |
| Gỡ cảnh báo, phản ứng 5 phiên | +1,68% (32 cụm) | Chưa đủ dữ liệu (26 cụm có đối chứng) | +1,49% |

Kết quả đầy đủ của bản 1 giữ ở `docs/m9/react-m9-1.json`.

## 3. Công thức thực tế

Nguồn: `market-intel.js` và `event-study.js`. Mọi cửa sổ đếm theo phiên của từng mã, bỏ ngày tạm ngừng để chuyển sàn. "Đủ thanh khoản" nghĩa là giá trị giao dịch bình quân 60 phiên trước đó từ 1 tỷ đồng, với ít nhất 20 phiên.

### M2. Sức mạnh tương đối (5, 20, 60, 120, 250 phiên)

- So với VN-Index: `(P[t]/P[t−n]) / (I[t]/I[t−n]) − 1`.
- So với ngành: `(P[t]/P[t−n]) / (1 + trung vị lợi nhuận các mã khác cùng ngành) − 1`, cần từ 5 mã đủ thanh khoản.
- Hạng 0–100: vị trí trong nhóm mã đủ thanh khoản, cần từ 30 mã.
- Để trống khi thiếu lịch sử hoặc mã khớp lệnh dưới một nửa số phiên.

### M4. Luân chuyển ngành, cuối ngày

- Tỷ trọng = giá trị giao dịch của ngành / toàn thị trường. "5 / 60 phiên" = tỷ trọng 5 phiên gần nhất / tỷ trọng 60 phiên trước đó.
- `x` = trung vị của (lợi nhuận 60 phiên của mã − lợi nhuận 60 phiên của VN-Index). `y = x(t) − x(t−5)`.
- Dẫn dắt: x ≥ 0, y ≥ 0. Đang suy yếu: x ≥ 0, y < 0. Đang cải thiện: x < 0, y ≥ 0. Tụt lại: x < 0, y < 0.
- Ngành dưới 5 mã đủ thanh khoản không xếp hạng. Ngành thiếu dữ liệu quá 5% thanh khoản thì không tính.

### M5. Độ rộng

- Tăng, giảm, đứng giá: so giá đóng cửa với phiên trước của mã. Mã không khớp lệnh không tính là đứng giá.
- Tỷ lệ trên MA20, MA50, MA200. Đỉnh, đáy mới 20 và 250 phiên: so giá đóng cửa với các phiên **trước**, không gồm phiên hiện tại.
- Độ phủ dưới 85% thì để trống tỷ lệ.

### M6. Trạng thái thị trường

Xét theo thứ tự, nhãn chỉ đổi khi điều kiện giữ 3 phiên liền:

| Nhãn | Điều kiện |
|---|---|
| Căng thẳng | Biến động 20 phiên cao từ mức 90% của 750 phiên gần nhất, và (VN-Index dưới MA50 hoặc dưới 30% mã trên MA50) |
| Tăng | VN-Index trên MA200, MA50 trên MA200, từ 50% mã trên MA50 |
| Giảm | VN-Index dưới MA200, MA50 dưới MA200, dưới 50% mã trên MA50 |
| Đi ngang | Còn lại |

Cảnh báo sớm, xét riêng từng phiên bằng **số cuối ngày**, chỉ cần một điều kiện: VN-Index giảm từ 3% hoặc từ 3 độ lệch chuẩn; từ 80% mã giảm khi VN-Index giảm từ 1,5%; biến động 5 phiên từ 2,5 lần 60 phiên; từ 40% mã xuống đáy 20 phiên. Các ngưỡng đặt trước khi xem kết quả lịch sử, không dò tìm.

### M9. Phản ứng giá sau sự kiện

Xem [tài liệu phương pháp m9-2](phuong-phap-m9.md). Tóm tắt phần mô phỏng:

- Mua: giá mở cửa của phiên đầu tiên sau khi nhận tin. Bán: giá đóng cửa phiên thứ h.
- Trước chi phí: `giá bán / giá mua − 1`. Sau chi phí: `giá bán × (1 − trượt giá − 0,15% − 0,1%) / (giá mua × (1 + trượt giá + 0,15%)) − 1`. Trượt giá 0,1% / 0,2% / 0,5% theo thanh khoản của **từng** mã, kể cả mã đối chứng.
- Vượt trội = kết quả của mã có tin − trung vị kết quả của 5 (hoặc 3) mã đối chứng, cùng loại trước hoặc sau chi phí.
- Lệnh 100 triệu đồng, không quá 5% thanh khoản một phiên. Mở cửa giá trần, không khớp, kẹt giá sàn quá 10 phiên: không giao dịch được, đếm riêng, áp dụng cho cả đối chứng.

## 4. Kiểm tra sai lệch thống kê

### 4.1 Nguyên nhân độ lệch 60 phiên

| Phép thử, 60 phiên, so cổ phiếu thông thường | Kết quả |
|---|---|
| Bản 1, hạt giống 7 (con số từng công bố), dữ liệu hiện tại | +0,62%, khoảng tin cậy [−0,44%; +1,49%] |
| Đúng mã bản 1, 20 hạt giống khác | Bình quân +0,24%, từ −0,40% đến +0,95% |
| Không lấy mẫu, 82.455 cặp mã và phiên | Trung vị 0,000%; bình quân +2,13% vì lợi nhuận lệch phải |
| Cách lấy mẫu mới, vẫn trung vị theo cụm, 40 hạt giống | +0,196% |
| Cách lấy mẫu mới, trung vị theo sự kiện, 40 hạt giống | **−0,021%** |

Kết luận: chuẩn so sánh không tự lệch. Phần lệch thật đến từ trung vị theo cụm: cụm có số tin chẵn lấy trung bình hai giá trị giữa nên bị đẩy lên khi lợi nhuận lệch phải, và cụm nhỏ được tính nặng bằng cụm lớn. Phần còn lại của +0,78% là may rủi. Không trừ độ lệch vào kết quả.

### 4.2 Kiểm định hiện hành, 20 hạt giống × 4.000 ngày ngẫu nhiên

| Cửa sổ | Nhóm tương đồng (chính) | Cổ phiếu thông thường | Ngành | VN-Index | Kết quả |
|---|---|---|---|---|---|
| 1 phiên | 0,00% | 0,00% | 0,00% | −0,21% | Đạt |
| 5 phiên | −0,02% | 0,00% | +0,01% | −0,62% | Đạt |
| 20 phiên | −0,05% | −0,04% | −0,02% | −2,05% | Đạt |
| 60 phiên | **−0,18%** | −0,01% | −0,05% | −5,56% | **Chưa đạt** |

Ngưỡng đặt trước là 0,15%, và không nới sau khi thấy kết quả. Độ lệch −0,18% của nhóm tương đồng ở 60 phiên **chưa có lời giải đầy đủ**: khi lấy 62.924 cặp cùng lúc chỉ còn −0,027%. Trang ghi rõ cửa sổ này chỉ để theo dõi. Không phần chấm điểm hay tín hiệu nào đọc tệp này, có kiểm thử giữ điều đó.

### 4.3 Độ phủ theo loại tin

| Loại tin | Sự kiện | Mã thanh khoản thấp, loại | Tin đo được, 5 phiên | Cụm độc lập, 5 / 20 phiên | Khối thời gian, 5 / 20 / 60 | Có đối chứng | Không giao dịch được* | Rời sàn trong 60 phiên |
|---|---|---|---|---|---|---|---|---|
| Rủi ro nặng | 2.160 | 83% | 359 | 285 / 231 | 111 / 37 / 13 | 84% | 35% | 0 |
| Gỡ cảnh báo, kiểm soát, hạn chế | 212 | 84% | 33 | 26 / 25 | 17 / 13 / 9 | 82% | 64% | 0 |
| Xử phạt, vi phạm | 247 | 70% | 75 | 60 / 55 | 37 / 17 / 10 | 85% | 23% | 0 |
| Giải trình biến động lợi nhuận | 2.300 | 46% | 1.243 | 724 / 629 | 92 / 35 / 13 | 85% | 22% | 0 |
| Công bố báo cáo tài chính | 15.067 | 80% | 2.959 | 1.517 / 1.162 | 134 / 35 / 12 | 80% | 37% | 3 |
| Kế hoạch kinh doanh | 158 | 55% | 71 | 57 / 57 | 48 / 27 / 11 | 80% | 14% | 0 |
| Mua bán, sáp nhập, thoái vốn | 304 | 43% | 172 | 143 / 130 | 85 / 37 / 13 | 87% | 29% | 8 |
| Phát hành thêm | 2.141 | 32% | 1.461 | 1.118 / 626 | 148 / 37 / 13 | 86% | 12% | 0 |
| Cổ tức, cổ phiếu thưởng | 4.802 | 67% | 1.573 | 1.217 / 673 | 147 / 37 / 13 | 86% | 23% | 1 |
| Cổ đông lớn, nội bộ mua | 2.247 | 76% | 530 | 416 / 299 | 141 / 37 / 13 | 80% | 31% | 1 |
| Cổ đông lớn, nội bộ bán | 2.525 | 71% | 737 | 538 / 390 | 142 / 37 / 13 | 77% | 35% | 0 |
| Thay đổi lãnh đạo chủ chốt | 400 | 67% | 133 | 112 / 108 | 80 / 35 / 11 | 85% | 18% | 0 |
| Thay đổi nhân sự khác | 9.720 | 69% | 2.990 | 1.978 / 1.363 | 148 / 37 / 13 | 82% | 28% | 0 |
| Hợp đồng, trúng thầu | 510 | 58% | 212 | 185 / 158 | 107 / 37 / 13 | 88% | 13% | 0 |

*Tỷ lệ trong số tin của mã đã đủ thanh khoản, mô phỏng 5 phiên. Nguyên nhân gần như hoàn toàn là thanh khoản không đủ cho lệnh 100 triệu đồng.

**Hệ quả quan trọng:** 83% tin rủi ro nặng rơi vào mã thanh khoản thấp và không được đo. Mức −1,45% chỉ nói về nhóm mã còn giao dịch được, nhiều khả năng nhẹ hơn thực tế chung.

### 4.4 Độ nhạy theo độ trễ, tin cổ tức

| Giả định | 5 phiên, tuyệt đối / vượt trội sau chi phí | 20 phiên | Lệnh đổi thời điểm mua |
|---|---|---|---|
| Nhận tin ngay | −0,80% / +0,29% | −0,82% / +0,85% | 1% |
| **Trễ 35 phút (giả định gốc)** | **−0,79% / +0,28%** | **−0,92% / +0,88%** | – |
| Trễ 120 phút | −0,79% / +0,28% | −0,92% / +0,88% | 0% |
| Mua giá đóng cửa cùng phiên | −0,68% / +0,33% | −0,63% / +0,93% | 23% |
| Trễ thêm 1 phiên | −0,83% / +0,41% | −0,97% / +0,64% | 100% |
| Trễ thêm 3 phiên | −1,07% / +0,17% | −0,93% / +0,35% | 100% |

Kho chỉ có giá ngày nên không phân biệt được 0, 35 và 120 phút. Không dùng bảng này để nói VietStride nhanh hơn thì lãi hơn. Các loại tin khác có trên trang.

## 5. Các vấn đề còn tồn tại đã kiểm tra

**Điểm và thứ hạng từng mã.** Chạy trang bản trước 2D (1255c77) và bản hiện tại trên **cùng** bộ dữ liệu 25/12, cùng giờ mô phỏng, rồi so đầu ra trong trình duyệt: 1.515 mã, 1.514 mã có điểm (AMY không có điểm ở cả hai bản). Số mã khác điểm: **0**. Khác thứ hạng: **0**. Khác bất kỳ thành phần nào trong 10 thành phần điểm: **0**. Khác số phương pháp đạt: **0**. Trạng thái thị trường và xếp hạng ngành dùng trong điểm cũng giống hệt.

**Câu nhận xét MA50.** Đã sửa: dưới 85% độ phủ thì ghi "Không tính", nêu mã thiếu, và không đưa tỷ lệ này vào nhận định chung. Trước đây thiếu số MA200 bị ghi thành 0%, cũng đã sửa. Điểm cổ phiếu không dùng câu này.

**Mẫu số 235 mã của cảnh báo ngày 24/12.**

| Bước loại | Số mã |
|---|---|
| Mã niêm yết | 1.515 |
| Đang ngừng để chuyển sàn | −299 (43 mã trong đó bình thường đủ thanh khoản) |
| Giao dịch bình quân dưới 1 tỷ đồng mỗi phiên | −981 (514 mã trong đó khớp lệnh dưới một nửa số phiên) |
| Còn lại | **235** |

- Ngày 23/12, trước khi ngừng, mẫu số là 277 và số mã xuống đáy là 79 (29%), chưa tới ngưỡng 40%. Ngày 24/12 là 120/235 (51%).
- Nếu cả 43 mã đang ngừng đều **không** xuống đáy, tỷ lệ vẫn là 120/278 = 43%, vẫn vượt ngưỡng. Cảnh báo không phải do mẫu số nhỏ đi.
- Tính trên mọi mã có giao dịch thì là 210/1.216 (17%). Cảnh báo nói về nhóm mã thanh khoản cao, không phải số đông.
- Trang nay ghi rõ cách ra mẫu số này.

**Cảnh báo căng thẳng có chạy trong phiên không? Không.** Nó chỉ được tính khi chạy dữ liệu cuối ngày, lần đầu lúc 15:30, bằng giá đóng cửa. Bản 1 viết "xét ngay trong phiên", dễ hiểu nhầm. Đã sửa chữ trên trang, trong mã và ở mục 3. Cảnh báo trong giờ giao dịch cần M1, chưa triển khai.

**Thiên lệch sống sót.** Đối chiếu với danh sách hủy niêm yết của nguồn từ 09/11/2021: 262 mã, gồm 256 mã trong `gone.json`, 3 mã trong kho chính, 3 mã (BGM, KSS, NNB) không có giá để nạp. Việc này được kiểm tra lại mỗi ngày. Hạn chế "có thể sót mã giao dịch ngắn" của bản 1 coi như đã xử lý.

**Phân ngành lịch sử: mới xử lý được một phần.** Mã đã rời sàn nay có phân ngành, và từ 25/12 có sổ `a/mi/sec.json` ghi mỗi lần đổi ngành theo ngày. Trước ngày đó không có nguồn lịch sử, nên vẫn dùng phân ngành ghi nhận lần đầu.

**Đối chiếu lại phép tính sau khi đổi cách tính trung vị.** `tools/m9-check.js` đọc thẳng kho giá, không dùng hàm nào của module: 60 sự kiện, 98 nhóm thống kê, 530 phép so, **0 sai lệch** (giá, lợi nhuận, trung vị, số cụm, số khối, cờ hiệu chỉnh). Khoảng tin cậy tính bằng bộ sinh số khác lệch nhiều nhất 12% bề rộng. Phần chọn mã đối chứng gần nhất chỉ được kiểm bằng kiểm thử đơn vị, chưa tính lại độc lập.

## 6. Kiểm thử và bằng chứng GitHub Actions

| Lần chạy | Nội dung | Kết quả |
|---|---|---|
| [51766821042](https://github.com/novth-2211/VietStride/actions/runs/51766821042) | Toàn bộ kiểm thử trên đúng bản đưa lên `main` (0da17f9) | Đạt |
| [51766428794](https://github.com/novth-2211/VietStride/actions/runs/51766428794) | Toàn bộ kiểm thử, bản ngay trước | 176/176 |
| [51766428813](https://github.com/novth-2211/VietStride/actions/runs/51766428813) | Dữ liệu thật: cắt dữ liệu tại ngày t (M2–M6: 23.358 giá trị; M9: 448.653 kết quả), giờ vào lệnh, đối chiếu độc lập | 0 sai khác, 0 lệnh vào sớm, 0 sai lệch |
| [51765773203](https://github.com/novth-2211/VietStride/actions/runs/51765773203) | Lần đầu tính kết quả bằng m9-2, sau khi chốt phương pháp (79062aa); 21 hạt giống của bản 1 | Đạt |
| [51765386326](https://github.com/novth-2211/VietStride/actions/runs/51765386326) | Chẩn đoán độ lệch, 40 hạt giống, **chưa** tính kết quả loại tin nào | Đạt |
| [51766926192](https://github.com/novth-2211/VietStride/actions/runs/51766926192) | Xuất bản lên trang | Đạt, cổng chất lượng đạt. Mã trên trang trùng kho, tệp số liệu đúng phiên bản m9-2 |
| [51767289120](https://github.com/novth-2211/VietStride/actions/runs/51767289120) | Đối chiếu 299 mã chuyển sàn ngày 25/12 | 8/8 mục đạt, 0 mã sai lệch. Tiếp tục ngày 28 và 29/12 |

Kiểm thử mới: so cùng loại chi phí; chọn đối chứng không dùng dữ liệu tương lai và luôn lẻ; trung vị cụm chẵn bị lệch; mã rời sàn; độ nhạy độ trễ; phiên bản phương pháp và cấm dùng cửa sổ 60 phiên; sổ phân ngành; mẫu số độ rộng; câu nhận xét MA50.

## 7. Giao diện và độ phủ

![Tổng quan](anh-2d/tong-quan.jpg)
![Phản ứng giá](anh-2d/phan-ung-gia.jpg)
![Giao dịch mô phỏng](anh-2d/mo-phong.jpg)
![Độ nhạy theo thời điểm mua](anh-2d/do-nhay.jpg)
![Sức mạnh tương đối](anh-2d/suc-manh-tuong-doi.jpg)
![Điện thoại](anh-2d/dien-thoai.jpg)

Ảnh sức mạnh tương đối và ảnh điện thoại từ bản 1; các ảnh khác là bản mới. Tất cả chụp từ bản xem thử trên máy vì trang thật cần đăng nhập.

| Dữ liệu | Độ phủ |
|---|---|
| Phiên | 1.279 phiên, từ 09/11/2021 |
| Mã trong lịch sử độ rộng | 1.775, gồm 257 mã đã rời danh mục |
| Độ phủ theo phiên | Thấp nhất 98,47%; phiên 25/12 là 99,92% |
| Sức mạnh tương đối | 796 mã |
| Công bố thông tin | Từ 02/01/2024; 184.345 công bố, 42.793 sự kiện |
| Nhóm đối chứng | 76% số cặp mã và phiên. Viễn thông, du lịch, truyền thông không đủ mã tương đồng nên không có đối chứng |

## 8. Hạn chế còn tồn tại

1. **Mọi kết quả hiện nay là trong mẫu.** Kết quả bản 1 đã được xem trước khi chốt m9-2. Số sự kiện sau ngày chốt đang là 0; kiểm định ngoài mẫu thuộc Giai đoạn 3.
2. **Cửa sổ 60 phiên chưa đạt kiểm định** và chỉ có tối đa 13 khối thời gian.
3. **Kết quả chỉ đúng cho mã đủ thanh khoản** (mục 4.3).
4. **Phân ngành trước 25/12/2026** là phân ngành ghi nhận lần đầu, không phải theo thời điểm.
5. **Số cổ phiếu quá khứ** suy ra từ lợi nhuận và EPS, là số bình quân 4 quý nên phản ánh đợt phát hành chậm. Mã thiếu số này được so bằng thanh khoản và biến động.
6. **Độ trễ 35 phút là giả định.** Giờ hệ thống thực nhận tin chỉ có từ 12/2026; giờ gửi cảnh báo chưa lưu theo từng tin.
7. **Giá trần, sàn quá khứ là ước tính.** Lệnh kẹt không bán được và lệnh gặp mã rời sàn bị loại khỏi lợi nhuận, chỉ đếm số lượng, nên kết quả mô phỏng nhẹ hơn thực tế ở nhóm rủi ro.
8. **VN-Index không gồm cổ tức**, trong khi giá cổ phiếu đã điều chỉnh cổ tức. Chuẩn thụ động vì thế hơi thấp.
9. **Phần lớn ngày hiệu lực đình chỉ chưa xác minh được:** 318/343 tin rủi ro nặng của mã đang bị đình chỉ.
10. **Số lúc 15:30 là sơ bộ.** Cập nhật sau 21:00 và sáng hôm sau mới ở mức nghiên cứu ([kế hoạch, mục 7.1](ke-hoach-2d.md)).

## 9. Phần chưa triển khai

- **M7:** đã duyệt có điều kiện, chờ khảo sát 5 phiên thường (29, 30, 31/12, 04 và 05/01). Quy tắc tách khớp một chiều, tổng hai chiều và mua bán ròng đã ghi trong [kế hoạch](ke-hoach-2d.md).
- **M1A, M1B:** giữ nguyên điều kiện: đủ 5 phiên thường và xác nhận quyền khai thác dữ liệu.
- **Khảo sát VPS toàn thị trường: không bật.** [Điều khoản của VPS](https://www.vps.com.vn/dieu-khoan-su-dung) yêu cầu có văn bản đồng ý trước khi sao chép, chuyển giao nội dung.
- API trả phí, Giai đoạn 3: chưa triển khai. Công thức chấm điểm không đổi. Chi phí: 0 đồng.
