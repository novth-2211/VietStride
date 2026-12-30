# Nghiệm thu lại 2B (vĩ mô) và 2C (sự kiện)

Ngày lập: 29/12/2026, 14:45.

**Kết luận: CONDITIONAL PASS cho cả hai** (bạn giữ nguyên quyết định này ngày 30/12/2026). Việc sửa tên hai tín hiệu ở mục 2.7 và 2.8: **PASS**. Số mới nhất của 2C nằm ở [giam-sat-2c-5-ngay.md](giam-sat-2c-5-ngay.md).

| Phần | Trạng thái | Lý do chính |
|---|---|---|
| 2B, thu thập và phát hiện nguồn hỏng | CONDITIONAL PASS | 55/61 chuỗi còn mới; 5 chuỗi của NHNN không lấy được |
| 2B, độ trễ so với giờ công bố | PENDING | Chưa có kỳ công bố lớn nào của NSO được đo trực tiếp |
| 2B, dùng theo thời điểm trong kiểm định | PENDING | Kho chỉ có từ 15/12/2026, chưa kiểm định nào dùng số vĩ mô |
| 2C, nhận tin từ HOSE | PASS | Trung vị 21 giây, P95 54 giây, phủ 354/354 |
| 2C, tin chỉ đến qua VNDirect | CONDITIONAL PASS | Trễ trung vị 30 phút, P95 69 phút |
| 2C, phân loại | CONDITIONAL PASS | 22/50 tin P1 trong mẫu đọc tay bị sai nhãn |
| 2C, đọc nội dung file đính kèm | FAIL | Chưa có chức năng |
| 2C, email đến hộp thư người dùng | PENDING | Chưa đo được giờ đến, chỉ có giờ gửi |

Ký hiệu: **[Đo]** số đo được; **[Ước tính]** số suy ra; **[Giả định]** chưa có bằng chứng.

## 1. Hiện trạng trước khi thực hiện

- 2B được chấp nhận có điều kiện, 2C được chấp nhận sơ bộ và theo dõi 5 ngày.
- Sáng 29/12 bộ thu thập 2C ngừng từ khoảng 05:06 đến 07:44.

## 2. Vấn đề phát hiện

| # | Vấn đề | Trạng thái |
|---|---|---|
| 2.1 | 2C ngừng gần 3 giờ vì vượt hạn mức đọc miễn phí của Cloudflare | Đã sửa |
| 2.2 | Tin "đính chính", "thay thế", "điều chỉnh lại" không được nhận ra | Đã sửa |
| 2.3 | Bản đính chính có thể bị gắn vào báo cáo của kỳ khác | Đã sửa |
| 2.4 | Giờ tin Báo Chính phủ lệch 7 giờ | Đã sửa cho tin mới; 2 tin cũ giữ giờ sai |
| 2.5 | Số "0 tin bỏ sót" trước đây không đáng tin: lần nạp bù mỗi giờ xóa dấu vết | Đã sửa, đo lại từ 29/12 |
| 2.6 | Nhãn P1 sai nhiều, chủ yếu do chứng quyền | Chưa sửa, cần bạn duyệt |
| 2.7 | **Tín hiệu "Lợi nhuận quý" thực ra dùng lợi nhuận 4 quý gần nhất** | Đã đổi tên chiều 29/12, theo lựa chọn của bạn |
| 2.8 | Tín hiệu "Cung cầu ngành" ghi "Quý 3/2026" nhưng doanh thu và biên gộp cũng là số 4 quý | Đã đổi tên chiều 29/12, bạn đã duyệt |

## 3. Nguyên nhân gốc

- **2.1:** một truy vấn tìm tin của Fed quét cả bảng nguồn mỗi phút. Bảng lớn dần nên số dòng đọc tăng từ 0,56 triệu (21/12) lên 5,11 triệu (28/12), vượt hạn mức 5 triệu.
- **2.2:** ký hiệu ranh giới từ `\b` của JavaScript không hiểu chữ có dấu. Trong 3 năm có 3.729 tiêu đề loại này, quy tắc cũ chỉ bắt được 2.070, và không bắt được tiêu đề nào trong 1.754 tiêu đề "đính chính".
- **2.4:** nguồn RSS ghi giờ Việt Nam nhưng không kèm múi giờ.
- **2.6:** phân loại chỉ dựa vào từ khóa trong tiêu đề. "Hủy niêm yết chứng quyền" bị coi như hủy niêm yết cổ phiếu.
- **2.7:** mã số 52015 của VNDirect là lợi nhuận cộng dồn 4 quý. Đã kiểm ở HPG: tổng 4 quý là 27.446 tỷ, bằng đúng 52015. Chữ trên trang lại ghi "Lợi nhuận quý".

## 4. Nội dung đã sửa

- Thêm chỉ mục cho truy vấn và bộ đếm dòng đọc trong ngày, xem được ở `/health`.
- Viết lại quy tắc nhận bản sửa đổi; chỉ gắn khi cùng năm, cùng quý hoặc bán niên, và cùng loại hợp nhất hay riêng.
- Tín hiệu lợi nhuận mang tên "Lợi nhuận 4 quý gần nhất (đến quý …)", gồm cả hai trường hợp chuyển sang lỗ và có lãi trở lại. Chỉ đổi chữ; điều kiện, điểm và số không đổi. Sổ tín hiệu cũ giữ nguyên bản gốc, tên chỉ đổi khi hiển thị.
- Sửa múi giờ Báo Chính phủ; giữ số tin bỏ sót đến khi chốt ngày.

Không đổi trọng số, ngưỡng, xếp hạng hay phân hạng tin.

## 5. Danh sách file thay đổi

| File | Commit | Nội dung |
|---|---|---|
| `scheduler/store.js` | `d3b9966` | Chỉ mục, bộ đếm đọc, giữ số bỏ sót |
| `scheduler/events.js` | `d3b9966`, `3a7338e` | Múi giờ; nhận bản sửa đổi |
| `signals.js`, `run-signals.js`, `README.md` | `2732993` | Tên tín hiệu lợi nhuận |
| `signals.js`, `README.md`, `tests/signals.test.js` | `0b39577` | Tên tín hiệu Cung cầu ngành |
| `tests/signals.test.js` | `2732993`, `ac5c13c` | Kiểm thử tên, điểm, số của tín hiệu (mới) |
| `tests/events.test.js` | `d3b9966`, `e901cf2`, `3a7338e` | Kiểm thử hồi quy cho từng lỗi |

Khôi phục: `git revert` từng commit; bộ hẹn giờ tự triển khai lại.

## 6. Phương pháp kiểm thử

- **Độ trễ:** lấy từ sổ sự kiện của hệ thống, 22–29/12.
- **Độ phủ:** so danh sách tin của HOSE và HNX với sổ sự kiện.
- **Phân loại:** đọc tay 200 tiêu đề chọn ngẫu nhiên từ 1.376 tin của 21–28/12 (hạt giống 20261229): 50 P1, 50 P2, 100 P3. **Chỉ một người đọc (Claude), chưa có người thứ hai.**
- **2B:** báo cáo chất lượng ngày 28/12 và kho theo thời điểm.

## 7. Kết quả và số liệu thực tế

### 7.1 2B: độ mới và nguồn [Đo]

| Chỉ tiêu | Kết quả |
|---|---|
| Điểm chất lượng chung | 85/100 |
| Chuỗi còn mới | 55/61 |
| Chuỗi thiếu | 5, đều của NHNN: tín phiếu và lãi suất liên ngân hàng 4 kỳ hạn |
| Chuỗi cũ | 1, giá cuối ngày, do báo cáo chạy trước giờ có dữ liệu |
| Đúng hạn | 90%, mục tiêu 95% |
| Bị cách ly | 5 giá trị sai, 4 giá trị đã sửa |

| Nguồn (30 lần chạy gần nhất) | Kết quả | Xử lý |
|---|---|---|
| dttktt.sbv.gov.vn | 0/30 | Đã tạm ngừng gọi, không có nguồn thay |
| fred.stlouisfed.org | 0/30 | Nguồn thay cùng định nghĩa: Fed New York, Bộ Tài chính Mỹ, Fed H.10 |
| www.imf.org | 0/30 | Dùng `api.imf.org`, chạy tốt |
| sbv.gov.vn | 1/30 | Tỷ giá trung tâm là chuỗi NHNN duy nhất còn lấy được |
| worldbank | 28/30 | Đạt |

- **Phát hiện nguồn hỏng: có**, theo từng máy chủ và từng chuỗi.
- **Kiểm chéo:** Brent và lãi suất Fed khớp nguồn thứ hai. Vàng và USD/VND chỉ kiểm được mức hợp lý. Lãi suất DFF chỉ có một nguồn.

### 7.2 2B: độ trễ [Đo]

| Nhóm | Số quan sát | Trung vị | P95 | Tính từ |
|---|---|---|---|---|
| Giá cuối ngày | 17 | 0,6 giờ | 2,6 giờ | 15:00 |
| Hàng hóa, tỷ giá | 184 | 32,7 giờ | 80,6 giờ | 0:00 UTC của ngày số liệu |
| Vĩ mô có giờ công bố | 10 | 8,7 giờ | 290,7 giờ | Giờ công bố |

- Hàng hóa, tỷ giá tính từ đầu ngày số liệu nên gồm cả thời gian chờ nguồn công bố. Đây **không phải** độ trễ của riêng VietStride.
- Dòng vĩ mô chưa dùng được: phần lớn là báo cáo đã công bố trước khi hệ thống chạy. Kỳ NSO đầu tháng 01/2027 sẽ là lần đo thật đầu tiên.

### 7.3 2B: kho theo thời điểm [Đo]

- 37 chuỗi, 1.041 kỳ, 1.162 bản ghi, bắt đầu 15/12/2026. 121 kỳ có nhiều hơn một bản; 118 trong số đó là do chỉnh lúc dựng kho ngày 15/12.
- **Ngày số liệu và ngày công bố lưu riêng.** Số nạp bù không hiện ra khi hỏi về thời điểm trước 15/12/2026.
- **Chưa kiểm định quá khứ nào dùng số vĩ mô.** Vì vậy chưa chứng minh được phần này trong kiểm định thật.

### 7.4 2C: độ trễ theo từng chặng [Đo]

T0 là giờ công bố, T1 giờ VietStride nhận, T2 giờ xử lý xong, T3 giờ gửi email.

| Chặng | Số tin | Trung vị | P95 |
|---|---|---|---|
| T1−T0, HOSE | 357 | **21 giây** | 54 giây |
| T1−T0, UPCoM đọc thẳng từ HNX | 16 | 8 phút | 10 phút |
| T1−T0, qua VNDirect | 1.052 | **30 phút** | 69 phút |
| T1−T0, tất cả | 1.427 | 23 phút | 66 phút |
| T2−T1 | 1.427 | 0 giây | 0 giây |
| T1 đến khi hiện trên trang | – | 1 phút | 5 phút |
| T3−T2, mọi cảnh báo | 132 | 4,7 giờ | 61,6 giờ |
| T3−T2, cảnh báo P1 | 70 | **35 giây** | 40,4 giờ |
| **T3−T0, tin P1** | 70 | **43 phút** | 40,7 giờ |
| T3−T0, tin P1 từ HOSE | 23 | **93 giây** | 61,1 giờ |
| T3−T0, tin P1 qua VNDirect | 46 | 47 phút | – |
| T3−T0, tin P2 | 62 | 14,4 giờ | 63,8 giờ |

- **Với P1, chỗ chậm là nguồn, không phải hệ thống:** nhận xong thì email đi sau 35 giây ở mức trung vị, còn chờ VNDirect đăng lại mất khoảng 30 phút.
- **T2 bằng T1** vì phân loại dùng quy tắc, chạy ngay khi nhận. Chưa có xử lý bằng AI.
- **P95 dài** phần lớn do thiết kế: chỉ P1 của mã theo dõi, mã từ 1.000 tỷ và tin chính sách được gửi ngay; phần còn lại chờ bản tổng kết cuối ngày. Mức khoảng 61 giờ có thể là tin tối thứ Sáu chờ đến sáng thứ Hai **[Giả định]**.
- **T3 là giờ máy gửi báo đã gửi.** Giờ email đến hộp thư: **chưa có dữ liệu**.
- Tổng hợp theo trung vị của từng chặng không cộng lại được với nhau.

### 7.5 2C: độ phủ, trùng, hạ tầng [Đo]

| Chỉ tiêu | Kết quả |
|---|---|
| Tin HOSE có trong sổ | 354/354, 8 ngày |
| Tin HNX có trong sổ | 47/47, 2 ngày |
| Cảnh báo nghi trùng | 12/132 (9,1%) |
| Phút thu thập bị lỗi | 36–64 mỗi ngày, trên 1.440 |
| Dòng đọc sau khi sửa | Khoảng 2.140 mỗi phút, tối đa 3,1 triệu một ngày **[Ước tính]**, bằng 62% hạn mức |

Độ phủ chỉ so được với tin mà sở đăng lên. Website doanh nghiệp, UBCKNN và Bộ Tài chính **không được đọc trực tiếp**.

### 7.6 2C: phân loại, đọc tay [Đo, một người đọc]

| Mức | Mẫu | Sai rõ | Còn tranh cãi |
|---|---|---|---|
| P1 | 50 | 22 (44%) | 9 |
| P1, bỏ chứng quyền | 36 | 8 (22%) | 9 |
| P2 | 50 | 3 (6%) | – |
| P3, tin quan trọng bị bỏ sót | 100 | 5 (5%, khoảng tin cậy 1,6–11,3%) | 4 |

- **Sai ở P1:** 14 chứng quyền, 3 trái phiếu thường ghi là pha loãng, 2 cấp phó ghi là lãnh đạo chủ chốt, 3 tin không phải báo cáo tài chính. Chứng quyền không tạo cảnh báo vì không thuộc danh mục.
- **Bỏ sót ở P3:** giao dịch nội bộ SSB, SZC; phát hành quyền mua ABB, VUG.
- **252/926 tin (27%)** của mã trong danh mục chỉ có tiêu đề chung như "Nghị quyết HĐQT". Không thể phân loại nếu không đọc file.
- **File đính kèm:** 1.273/1.376 tin có PDF. Hệ thống chưa đọc nội dung.

### 7.7 Tín hiệu "Lợi nhuận quý" sai tên [Đo, quý 3/2026]

| Kiểm tra | Số mã |
|---|---|
| Lợi nhuận 4 quý thay đổi trên 30% | 391 |
| Trong đó, lợi nhuận riêng quý đi **ngược chiều** | 94 (24%) |
| Trong đó, chênh quá 30 điểm % | 272 (70%) |
| "Chuyển sang lỗ" nhưng riêng quý có lãi | 12/39 |
| "Có lãi trở lại" nhưng riêng quý không lãi | 41/85 |

Số dùng để tính là đúng, nhưng tên gọi sai. Người đọc sẽ hiểu là kết quả của riêng quý. **Tên đã sửa chiều 29/12.** Bảng trên vẫn đúng sau khi đổi tên: số 4 quý có thể đi ngược riêng quý, nên cần xem thêm kết quả riêng quý trước khi quyết định.

**Đã rà các chỗ khác:** "LN quý" ở thẻ CANSLIM dùng mã 53035, đúng là riêng quý (HPG quý 3/2026: +106%, khớp báo cáo tài chính). Tín hiệu "Cung cầu ngành" thì sai tên theo cùng kiểu: doanh thu (52016) và biên gộp (53006) của HPG khớp với tổng 4 quý, không khớp riêng quý. **Tên này cũng đã sửa chiều 29/12** thành "4 quý gần nhất (đến quý 3/2026): trung vị biên gộp ngành …"; ngưỡng và điểm giữ nguyên.

### 7.8 Cổ phiếu có chạy trước cảnh báo không

Chưa có dữ liệu phút, nên **chưa trả lời được ở mức phút**. Dữ liệu ngày cho thấy:

| Nhóm | 5 phiên trước tin | 20 phiên trước | Từ giá đóng cửa trước tin đến giá mua được | 5 phiên sau khi mua |
|---|---|---|---|---|
| Rủi ro nặng | −0,64% | **−2,65%** | −0,32% | −0,44% |
| Cổ tức | +0,42% | +1,03% | +0,05% | +0,29% |
| Ngày ngẫu nhiên | 0,00% | 0,06% | – | – |

**Có dấu hiệu giá đã đi trước, rõ nhất ở nhóm rủi ro nặng.** Điều này không chứng minh rò rỉ thông tin: nhiều tin chỉ xác nhận tình trạng đã biết, và 40% tiêu đề nhóm này là "duy trì" hoặc "giữ nguyên".

**Kế hoạch đo khi có dữ liệu phút (chưa chạy):**

1. Lấy tin P1, P2 có giờ công bố chính xác đến giây và đăng trong phiên.
2. Đo lợi nhuận 5, 15, 30, 60 phút trước T0; từ T0 đến T3; và 5, 15, 30, 60 phút sau T3.
3. Trừ chỉ số chung và trung vị ngành cùng khoảng phút.
4. So với các phút ngẫu nhiên cùng mã, cùng giờ trong ngày.
5. Báo tỷ lệ tin mà trên một nửa biến động đã xảy ra trước T3, và lợi nhuận còn lại sau phí, thuế, trượt giá.
6. Chốt định nghĩa và ngưỡng trước khi xem kết quả; tối thiểu 30 cụm mỗi nhóm.

## 8. Bằng chứng có thể kiểm tra lại

- Trạng thái bộ thu thập: `/health`, `/stats`, `/daily` của bộ hẹn giờ.
- Kiểm thử: run `52472185671`, `52473198797`, `52473703327`, đều đạt.
- Triển khai bộ hẹn giờ: run `52474172490`, đạt.

## 9. Hạn chế còn tồn tại

- Một người đọc nhãn; mẫu một tuần, có hai ngày tạm ngừng giao dịch.
- Sửa lỗi bản đính chính chỉ áp cho tin mới, không chạy lại tin cũ.
- Số dòng đọc trọn ngày sau khi sửa chưa có.

## 10. Nhiệm vụ chưa hoàn thành

| Việc | Trạng thái |
|---|---|
| Độ trễ của NSO | PENDING, đầu tháng 01/2027 |
| Dòng đọc trọn ngày, số tin bỏ sót theo cách đếm mới | PENDING, từ 07:00 ngày 30/12 |
| Đo giờ email đến hộp thư | Chưa có dữ liệu |
| Đo giá theo phút | Chờ M1A |

## 11. Đề xuất bước tiếp theo

Cần bạn duyệt, theo thứ tự ưu tiên:

1. **Loại chứng quyền và trái phiếu thường khỏi P1.** Việc này đổi quy tắc phân loại, nên phải đi cùng M9-3.
2. Đọc nội dung PDF có chữ: để sau, vì là chức năng mới.
