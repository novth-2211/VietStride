# M9-2: vì sao có chỗ ghi 5/20, có chỗ ghi 0/20

Ngày lập: 30/12/2026. Dữ liệu cắt tại 25/12/2026, ngày chốt m9-2. Không sửa m9-2, không đổi kết luận PASS hay FAIL nào.

## 1. Trả lời ngắn

**Hai con số cùng đúng.** Chúng đến từ cùng một lần chạy, cùng 20 mẫu ngẫu nhiên, cùng cửa sổ 60 phiên, nhưng đếm theo **hai khoảng tin cậy khác nhau**:

| Con số | Khoảng tin cậy dùng để đếm | Vai trò |
|---|---|---|
| **5/20** | Chỉ tính theo khối thời gian | Phép thử phụ, để xem riêng cách này có tin được không |
| **0/20** | Khoảng **rộng hơn** trong hai khoảng: theo cụm và theo khối | Quy tắc chính thức của m9-2 |

- 5/20 cho biết: ở 60 phiên, nếu chỉ dùng khối thời gian thì báo động nhầm quá nhiều.
- 0/20 cho biết: quy tắc chính thức đã chặn được các báo động nhầm đó.
- **Cửa sổ 60 phiên vẫn FAIL**, vì một lý do khác: độ lệch bình quân −0,18% vượt ngưỡng 0,15%. Con số 0/20 không cứu được điều kiện này.

Báo cáo nghiệm thu m9-2 nêu 5/20 ở mục 2 và 0/20 ở mục 7.3 mà không nói rõ là hai cách đếm. Đó là lỗi trình bày, đã sửa.

## 2. Phép thử này làm gì

1. Chọn ngẫu nhiên 4.000 cặp (mã, ngày), **không liên quan tới tin nào**.
2. Đo chúng y như đo tin thật: lấy lợi nhuận của mã trừ trung vị nhóm đối chứng.
3. Vì không có tin, kết quả đúng phải gần 0. Khoảng tin cậy 95% phải chứa 0.
4. Khoảng nào không chứa 0 là một lần **báo động nhầm**, trong báo cáo gọi là "loại 0".
5. Lặp lại với 20 hạt giống, tức 20 lần chọn ngẫu nhiên khác nhau.

Vậy "5/20" nghĩa là 5 trong 20 lần báo động nhầm. Càng thấp càng tốt, tối đa cho phép là 10%, tức 2/20.

### Ví dụ: hạt giống số 0, cửa sổ 60 phiên

Trung vị đo được là −0,57%.

| Cách tính | Khoảng tin cậy | Có chứa 0? | Đếm |
|---|---|---|---|
| Theo khối thời gian | [−0,83%; −0,22%] | Không | 1 báo động nhầm |
| Theo cụm | [−1,27%; +0,22%] | Có | Không |
| **m9-2: lấy khoảng rộng hơn** | [−1,27%; +0,22%] | Có | **Không** |

Năm hạt giống như vậy là số 0, 4, 8, 17 và 19. Ba hạt cho số âm, hai hạt cho số dương, nên đây không phải một hiệu ứng thật bị bỏ sót.

## 3. Vì sao riêng khối thời gian lại sai ở 60 phiên

Ba năm dữ liệu chỉ chia được **13 khối** 60 phiên. Lấy mẫu lại từ 13 khối thì độ rộng ước lượng thất thường và thường quá hẹp.

| Cửa sổ, nhóm tương đồng | Số khối | Sai số thật giữa 20 lần | Sai số ước theo cụm | Sai số ước theo khối | Báo nhầm: cụm / khối / m9-2 |
|---|---|---|---|---|---|
| 1 phiên | 149 | 0,000% | 0,005% | 0,005% | 0 / 0 / **0** |
| 5 phiên | 148 | 0,034% | 0,059% | 0,059% | 0 / 0 / **0** |
| 20 phiên | 37 | 0,126% | 0,143% | 0,133% | 0 / 0 / **0** |
| 60 phiên | 13 | 0,325% | 0,327% | **0,260%** | 0 / **5** / **0** |

Cách đọc dòng cuối: kết quả dao động thật 0,325%. Cách theo cụm ước đúng (0,327%). Cách theo khối ước 0,260%, thấp hơn khoảng 20%. Với mức hụt đó, tỷ lệ báo nhầm kỳ vọng vào khoảng 12%, tức 2–3 lần trong 20. Quan sát được 5 lần là cao hơn, nhưng vẫn có thể xảy ra (xác suất khoảng 8%).

*Sai số ước = bề rộng khoảng tin cậy bình quân chia 3,92.*

## 4. 0/20 có chứng minh phương pháp tốt không? Chưa đủ

Báo cáo trước viết 0/20 "thấp hơn mức 5% kỳ vọng" nên khoảng tin cậy "hơi rộng". **Kết luận đó quá mạnh.** Nếu tỷ lệ báo nhầm thật đúng bằng 5% thì vẫn có 36% khả năng thấy 0/20. Ngoài ra, ngày chọn rải đều không giống tin thật, vốn dồn vào mùa cổ tức hoặc mùa báo cáo.

Vì vậy tôi làm thêm một phép thử khó hơn: **dời cả lịch tin đi cùng một số phiên**. Các tin vẫn dồn cụm như thật, nhưng rơi vào ngày không có tin. Ngày cách tin thật cùng loại của mã đó dưới 65 phiên bị bỏ. Chạy 80 lần cho mỗi loại tin.

| Cửa sổ | Cổ tức | Lãnh đạo chủ chốt | Rủi ro nặng | Tổng, quy tắc m9-2 | Tổng, chỉ khối thời gian |
|---|---|---|---|---|---|
| 1 phiên | 0/80 | 0/80 | 0/80 | 0/240 (0%) | 2/240 (0,8%) |
| 5 phiên | 4/80 | 2/80 | 3/80 | **9/240 (3,8%)** | 12/240 (5,0%) |
| 20 phiên | 3/80 | 5/80 | 3/80 | **11/240 (4,6%)** | 21/240 (8,8%) |
| 60 phiên | 2/80 | 4/80 | 7/80 | 13/240 (5,4%) | 22/240 (9,2%) |

**Kết luận:** trên lịch tin giống thật, quy tắc của m9-2 báo nhầm 4–5% ở cửa sổ 5 và 20 phiên, gần đúng mức 5% thiết kế. Đây là bằng chứng tốt hơn 0/20. Các lần dời dùng chung một giai đoạn lịch sử nên không độc lập hoàn toàn; xem các tỷ lệ này là gần đúng.

## 5. Hai điều mới phát hiện

**a. Mã hay dính rủi ro vốn đã yếu, kể cả ngày không có tin.** Khi dời lịch, nhóm rủi ro nặng vẫn kém đối chứng:

| Cửa sổ | Ngày có tin (m9-2) | Ngày đã dời, không có tin |
|---|---|---|
| 5 phiên | −1,45% | −0,17% |
| 20 phiên | −1,89% | −0,28% |
| 60 phiên | −3,60% | −1,10% |

Ở 5 phiên, phần yếu sẵn này nhỏ so với phản ứng khi có tin. Ở 60 phiên nó bằng khoảng 30%, thêm một lý do không dùng cửa sổ này. Không trừ các số này vào kết quả.

**b. Độ lệch −0,18% ở 60 phiên phần lớn là may rủi khi chọn mẫu.** Đo trên toàn bộ 264.101 cặp, độ lệch chỉ −0,05%. Bình quân của 20 hạt giống có sai số khoảng 0,07%, quá thô so với ngưỡng 0,15%. **Tôi không dùng điều này để đổi FAIL thành PASS**: ngưỡng đã đặt trước, và 13 khối thời gian vẫn là quá ít.

## 6. Ảnh hưởng tới kết luận hiện hành

| Kết luận | Trạng thái |
|---|---|
| Cửa sổ 60 phiên: FAIL | Giữ nguyên |
| Thống kê ở 5 và 20 phiên: PASS | Giữ nguyên, bằng chứng mạnh hơn |
| Thống kê ở 1 phiên: PASS | Giữ nguyên, nhưng giả dược ở đây là phép thử yếu: trung vị cả 20 lần đều gần đúng 0,000% |
| M9-2: CONDITIONAL PASS | Giữ nguyên |
| "0/20 cho thấy khoảng tin cậy hơi rộng" | **Rút lại**, thay bằng mục 4 |
| "Ngoài mẫu cần 30 cụm: cổ tức 1–2 tháng, rủi ro nặng 4–5 tháng" | **Rút lại.** 30 cụm chỉ đủ để nêu số, không đủ để kết luận. Xem [thiết kế M9-3, mục 7](thiet-ke-m9-3.md) |

## 7. Bằng chứng

- **Số gốc:** lần chạy GitHub Actions 52473706615, dòng `GD` trong log. Đếm lại từ log ra đúng 5/20 và 0/20.
- **Chạy lại độc lập trên máy khác** ngày 30/12: ra đúng 5/20 và 0/20, cùng năm hạt giống, cùng bình quân −0,176%.
- **Công cụ:** `tools/m9-3-chuan-bi.js`, chỉ đọc. Lệnh: `PART=khoang` cho mục 3 và 5b; `PART=dich N=40 SEED=0` và `SEED=1` cho mục 4 và 5a.

| Trạng thái | Nội dung |
|---|---|
| Đã kiểm chứng trên dữ liệu thật | Mọi số ở mục 2 đến 5 |
| Đã triển khai | Không có gì, trang không đổi |
| Chưa thực hiện | Phép thử dời lịch cho các loại tin còn lại |
