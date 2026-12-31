# Báo cáo giám sát 2C, 5 ngày giao dịch (22–28/12) và ngày 29/12

Ngày lập: 30/12/2026, cập nhật lúc 07:30 ngày 31/12/2026. Nguồn số: `/daily`, `/stats` và `/health` của bộ thu thập, danh sách tin của HOSE và HNX, sổ sự kiện (một lượt đọc, bạn đã cho phép). Báo cáo này trả phần còn nợ ở mục 1.5 của `giam-sat-2c.md`.

## Kết luận

**2C: CONDITIONAL PASS** (bạn quyết định ngày 30/12/2026).

**Hai số còn thiếu đã có và đều đạt.** Ngày 30/12 là ngày trọn vẹn đầu tiên theo bộ đếm mới: 223/223 tin của sở được nhận trực tiếp, bỏ sót 0%. Chu kỳ hạn mức đầy đủ đầu tiên dùng 76% dòng đọc.

| Tiêu chí | Kết quả | Đánh giá |
|---|---|---|
| Tốc độ nhận tin HOSE | Trung vị 13–30 giây, P95 dưới 1 phút ở cả 6 ngày | Đạt |
| Tốc độ nhận tin qua VNDirect | Trung vị 24–33 phút, P95 53–74 phút | Chậm do nguồn |
| Độ phủ HOSE, khớp từng mã tin | 28/12: 85/85. 29/12: 101/101 | Đạt |
| Tỷ lệ bỏ sót trọn ngày 30/12, bộ đếm mới | HOSE 0/138, UPCoM 0/85 | Đạt, 1 ngày |
| Độ phủ UPCoM, khớp từng mã tin | 28/12: 71/71. 29/12: 60/60 | Đạt, 2 ngày |
| Độ phủ khung 16–18h | 29/12: HOSE 62/62, UPCoM 25/25. 30/12: 42/42 và 26/26 | Đạt, 3 ngày |
| Cảnh báo nghi trùng | 12/149 trong 7 ngày; cả 10 cảnh báo P1 là văn bản khác nhau | Bộ đếm báo nhầm, xem mục 3.2 |
| Email P1 của mã vốn hóa nhỏ | Trung vị 14 giờ, lâu nhất 61,4 giờ | Đúng thiết kế cũ; đã thêm bản tin 20:30, mục 2.5 |
| Thu thập liên tục | 30/12 đủ 1.440 phút, 13 phút có lỗi; 29/12 thiếu 157 phút | 6/7 ngày đủ |
| Hạn mức đọc Cloudflare | 28/12 dùng 102%; 30/12 dùng 76% | Đạt, 1 chu kỳ. Cần theo dõi vì bảng còn lớn dần |

**Thay đổi đáng kể nhất:** từ 29/12, tin của nhóm 299 mã đến thẳng từ HOSE sau khoảng 31 giây, thay vì khoảng 32–35 phút qua VNDirect trước ngày chuyển sàn.

Cách đọc bảng: mỗi ô là **trung vị / P95 (số tin)**. P95 nghĩa là 95% số tin nhanh hơn mức này. Tin nạp bù không được tính. Nhóm có dưới 20 tin chỉ để tham khảo.

## 1. Từ lúc công bố đến lúc nhận

### 1.1 Theo nguồn

| Nhóm | 22/12 | 23/12 | 24/12 | 25/12 | 28/12 | 29/12 |
|---|---|---|---|---|---|---|
| Tất cả | 26 phút / 70 phút (236) | 20 phút / 60 phút (227) | 25 phút / 52 phút (271) | 27 phút / 72 phút (376) | 16 phút / 56 phút (270) | 8 phút / 50 phút (275) |
| HOSE | 28 giây / 58 giây (59) | 23 giây / 45 giây (46) | 17 giây / 54 giây (70) | 13 giây / 38 giây (78) | 26 giây / 53 giây (85) | 30 giây / 52 giây (101) |
| UPCoM, đọc thẳng HNX | – | – | – | – | 9 phút / 10 phút (3) | 8 phút / 10 phút (59) |
| Qua VNDirect | 31 phút / 70 phút (176) | 26 phút / 67 phút (179) | 33 phút / 53 phút (201) | 31 phút / 74 phút (298) | 24 phút / 58 phút (182) | 30 phút / 59 phút (115) |

- Ngày 29/12, trung vị chung giảm còn 8 phút, vì nhiều tin đến thẳng từ HOSE và HNX hơn; tốc độ của VNDirect không đổi.
- Dòng "Tất cả" gồm cả 1 tin của Fed (22/12) và 2 tin Báo Chính phủ (23/12). Hai tin Báo Chính phủ mang giờ lệch 7 giờ, lỗi đã sửa ngày 29/12, nên không có dòng riêng.

### 1.2 Theo nguồn và mức

| Nhóm | 22/12 | 23/12 | 24/12 | 25/12 | 28/12 | 29/12 |
|---|---|---|---|---|---|---|
| HOSE P1 | – | – | 0 giây / 25 giây (7) | 14 giây / 40 giây (6) | 33 giây / 50 giây (5) | 27 giây / 53 giây (14) |
| HOSE P2 | 23 giây / 48 giây (11) | 16 giây / 30 giây (5) | 25 giây / 52 giây (14) | 12 giây / 24 giây (10) | 12 giây / 34 giây (9) | 26 giây / 46 giây (17) |
| HOSE P3 | 30 giây / 58 giây (48) | 24 giây / 46 giây (41) | 22 giây / 54 giây (49) | 12 giây / 38 giây (62) | 26 giây / 55 giây (71) | 33 giây / 52 giây (70) |
| UPCoM P1 | – | – | – | – | 10 phút / 10 phút (1) | 7 phút / 9 phút (6) |
| UPCoM P2 | – | – | – | – | – | 8 phút / 10 phút (15) |
| UPCoM P3 | – | – | – | – | 8 phút / 9 phút (2) | 8 phút / 9 phút (38) |
| VNDirect P1 | 18 phút / 35 phút (13) | 36 phút / 52 phút (7) | 37 phút / 53 phút (23) | 29 phút / 50 phút (28) | 29 phút / 54 phút (13) | – |
| VNDirect P2 | 23 phút / 49 phút (12) | 23 phút / 56 phút (22) | 30 phút / 49 phút (17) | 30 phút / 72 phút (42) | 28 phút / 61 phút (21) | 15 phút / 15 phút (1) |
| VNDirect P3 | 32 phút / 71 phút (151) | 27 phút / 68 phút (150) | 32 phút / 52 phút (161) | 31 phút / 77 phút (228) | 23 phút / 58 phút (148) | 30 phút / 59 phút (114) |

- Tin P1 qua VNDirect chậm 18–37 phút ở mức trung vị. Ngày 29/12 không có tin P1 nào phải đi đường này.

## 2. Đến trang và đến email

### 2.1 Từ lúc công bố đến lúc hiện trên trang

| Nhóm | 22/12 | 23/12 | 24/12 | 25/12 | 28/12 | 29/12 |
|---|---|---|---|---|---|---|
| Tất cả | 27 phút / 72 phút (236) | 22 phút / 60 phút (227) | 27 phút / 53 phút (271) | 27 phút / 72 phút (376) | 17 phút / 57 phút (270) | 9 phút / 54 phút (275) |
| HOSE | 2 phút / 5 phút (59) | 115 giây / 5 phút (46) | 116 giây / 5 phút (70) | 2 phút / 5 phút (78) | 3 phút / 6 phút (85) | 2 phút / 5 phút (101) |
| Qua VNDirect | 31 phút / 72 phút (176) | 29 phút / 67 phút (179) | 35 phút / 54 phút (201) | 32 phút / 78 phút (298) | 26 phút / 59 phút (182) | 33 phút / 62 phút (115) |

### 2.2 Email, cửa sổ 7 ngày (09:04 ngày 23/12 đến 09:04 ngày 30/12)

| Nhóm | Số tin | Công bố → nhận | Công bố → trang | Số email | Cảnh báo → email | Công bố → email |
|---|---|---|---|---|---|---|
| Tất cả | 1417 | 19 phút / 58 phút | 21 phút / 61 phút | 145 | 4,7 giờ / 61,5 giờ | 4,9 giờ / 61,5 giờ |
| P1 | 110 | 23 phút / 52 phút | 23 phút / 52 phút | 82 | 3 phút / 15,8 giờ | 47 phút / 16,4 giờ |
| P2 | 174 | 16 phút / 62 phút | 19 phút / 66 phút | 63 | 14,2 giờ / 63,0 giờ | 14,2 giờ / 63,8 giờ |
| HOSE P1 | 32 | 26 giây / 50 giây | 40 giây / 4 phút | 31 | 2 phút / 60,8 giờ | 2 phút / 60,9 giờ |
| VNDirect P1 | 71 | 33 phút / 53 phút | 34 phút / 53 phút | 45 | 30 giây / 15,2 giờ | 47 phút / 15,6 giờ |

- **Không dùng số email theo từng ngày.** Bảng ngày chốt lúc 00:05 nên bỏ sót email gửi sang hôm sau và cho kết quả đẹp hơn thực tế. Bảng trên không có lỗi này, trừ các tin mới nhất chưa gửi.
- P2 mất khoảng 14 giờ vì được gom vào bản tổng kết, không phải do lỗi.
- **T3_send** là lúc máy gửi báo đã gửi xong: có số. **T3_receive** là lúc thư vào hộp thư: chưa đo được. Mọi số email trong báo cáo này là T3_send.

### 2.3 Tách bốn nhóm email

| Nhóm | Cách gửi theo thiết kế | Số cảnh báo, sáng 28/12 đến 09:56 ngày 30/12 | Cảnh báo → T3_send |
|---|---|---|---|
| A. P1 đủ điều kiện gửi ngay (mã từ 1.000 tỷ hoặc chính sách) | Gửi ngay | 17 | P50 22 giây, P95 108 giây, lâu nhất 141 giây (12 cảnh báo có mốc gửi) |
| B. P1 của mã dưới 1.000 tỷ | Chờ bản tin 08:00 hoặc tổng kết khoảng 15:45 | 22 | HOSE, 22–29/12: P50 14,0 giờ, P95 61,2 giờ (15 tin, dựng lại) |
| C. P2 | Chủ yếu chờ như nhóm B | 23 | Cửa sổ 7 ngày: P50 14,2 giờ, P95 63,0 giờ (63 email) |
| D. Tạo ngoài khung 08:00–15:45 | Tính trong A, B, C | 30/62, gồm A 7, B 12, C 11 | A vẫn gửi ngay; B, C chờ đến 08:00 ngày giao dịch sau |

- Nhóm A và B chia theo vốn hóa. Mã trong danh sách theo dõi luôn gửi ngay, nhưng báo cáo không tách ra vì kho mã công khai.
- Cuối tuần 26–27/12 không có cảnh báo nào. Chưa có ngày nghỉ lễ nào trong mẫu; ngày đầu tiên là 01/01/2027.
- Nhóm B dựng lại từ giờ đăng của HOSE và giờ gửi thật trong nhật ký. Cách dựng này cho P95 toàn nhóm HOSE P1 là 60,8 giờ, khớp số đo 60,9 giờ.
- **Mốc gửi trên trang bị cũ.** Sau khi email gửi xong, cơ sở dữ liệu có ghi giờ gửi nhưng thường không đẩy lại lên trang, vì `ack` ghi mốc thay đổi bằng đúng mốc đẩy cuối. Email không bị mất: 145/149 cảnh báo đã gửi, 4 đang chờ. Chưa sửa vì nằm ngoài phạm vi được duyệt.

### 2.4 Vì sao HOSE P1 có P95 60,9 giờ

**Không phải lỗi gửi. Ba tin P1 đăng tối thứ Sáu phải chờ đến sáng thứ Hai.**

| Mã | HOSE đăng (25/12) | Email gửi (28/12) | Chờ |
|---|---|---|---|
| VID | 18:37:12 | 08:00:16 | 61,4 giờ |
| ANT | 18:50:17 | 08:00:16 | 61,2 giờ |
| DSH | 19:27:40 | 08:00:16 | 60,5 giờ |

Ba mã có vốn hóa dưới 1.000 tỷ nên thuộc nhóm B. Tổng kết ngày 25/12 đã gửi lúc 15:45, còn cuối tuần không có bản tin. Hai trong ba tin là ngày đăng ký cuối cùng để mua cổ phiếu chào bán thêm, loại tin có thời hạn.

### 2.5 Tác động của việc đổi chính sách

**Bạn đã chọn thêm bản tin 20:30** (30/12/2026). Đã triển khai ở commit `fc1e294`. Lần gửi thật đầu tiên lúc 20:30:11 ngày 30/12, gồm 3 tin. Ngày 30/12, cả 17 cảnh báo P1 đều được gửi trong ngày; HOSE P1 từ cảnh báo đến lúc gửi: P50 21 giây, P95 2,3 giờ.

Tính trên 15 tin P1 nhóm B của HOSE, 22–29/12:

| Phương án | P50 | P95 | Tin chờ trên 12 giờ | Số email thêm |
|---|---|---|---|---|
| Giữ nguyên | 14,0 giờ | 61,2 giờ | 9/15 | 0 |
| Thêm bản tin 20:30 ngày giao dịch | 1,7 giờ | 3,3 giờ | 0/15 | Tối đa 1 email mỗi ngày giao dịch |
| Gửi ngay mọi P1 | Khoảng 2 phút | Khoảng 2 phút | 0/15 | Tối đa 7 email mỗi ngày trong mẫu, chưa kể UPCoM và VNDirect |

Nhãn P1 còn sai nhiều nên gửi ngay tất cả sẽ gây nhiễu. Bản tin tối chỉ gồm tin P1 đang chờ, không có tin thì không gửi. Tin đăng sau bản tin tối thứ Sáu vẫn chờ đến thứ Hai.

## 3. Độ phủ, bỏ sót, cảnh báo trùng

| Ngày | Tin nhận trực tiếp | HOSE đối chiếu | HNX đối chiếu | Cảnh báo | Nghi trùng |
|---|---|---|---|---|---|
| 22/12 | 236 | 58/58 | chưa có số | 12 | 0 |
| 23/12 | 227 | 46/46 | chưa có số | 16 | 0 |
| 24/12 | 271 | 70/70 | chưa có số | 22 | 1 |
| 25/12 | 376 | 78/78 | chưa có số | 49 | 7 |
| 28/12 | 270 | 85/85 | 47/47 | 32 | 2 |
| 29/12 | 275 | 65/65 (lượt lưu trước bản sửa) | chưa có số | 29 | 0 |

### 3.1 Đối chiếu từng mã tin

So tập mã tin của sở với tập mã tin trong sổ, không so số lượng:

| Nguồn | Ngày | Sở có | Khớp mã | Thiếu | Thừa | Riêng 16–18h |
|---|---|---|---|---|---|---|
| HOSE | 28/12 | 85 | 85 | 0 | 0 | 39/39 |
| HOSE | 29/12 | 101 | 101 | 0 | 0 | 62/62 |
| UPCoM | 28/12 | 71 | 71 | 0 | 0 | 35/35 |
| UPCoM | 29/12 | 60 | 60 | 0 | 0 | 25/25 |
| HNX niêm yết | 28/12 | 47 | 47 | 0 | 0 | 4/4 |
| HNX niêm yết | 29/12 | 0 | 0 | 0 | 0 | – |

- Cả 101 tin HOSE và 60 tin UPCoM ngày 29/12 đều nhận trực tiếp, không có tin nạp bù. HOSE chậm nhất 58 giây.
- UPCoM có 60 mã tin, còn báo cáo trước ghi 59. Số 59 đếm sự kiện nhận từ UPCoM đầu tiên, còn 60 đếm mã tin, nên hai số khác nhau.
- UPCoM ngày 28/12: đọc trực tiếp chỉ bắt đầu lúc 17:42, nên phần lớn tin trước đó được bổ sung mã tin sau.
- Các ngày 22–25/12 không kiểm được theo từng mã, vì sổ trên trang chỉ giữ 3 ngày.

- **30/12:** bộ đếm khớp theo mã tin 138/138 tin HOSE và 85/85 tin UPCoM, không có tin nạp bù. Đây cũng là ngày trên 100 tin đầu tiên chạy bằng bản sửa. HNX niêm yết có 0 tin. Số của 16–18h là 42 và 26 tin theo danh sách của sở; cả ngày không sót nên khung này cũng không sót.

### 3.2 Bộ đếm và nguyên nhân

- **Bộ đếm ghi 0 tin bỏ sót ở cả 6 ngày, nhưng số trước 29/12 không đáng tin:** lần nạp bù mỗi giờ xóa dấu vết tin bị sót. Lỗi này sửa trong ngày 29/12, nên 30/12 mới là ngày trọn vẹn đầu tiên.
- **HOSE ngày 29/12, lỗi đã sửa ở `7d5021b`:** lượt đối chiếu lưu lại chỉ có 65 tin, trong khi cả ngày có 101 tin.
  - **Nguyên nhân:** `reconcile` trong `scheduler/store.js` gửi mọi mã tin vào một truy vấn, mỗi tin một tham số, mà [Cloudflare chỉ cho 100 tham số mỗi truy vấn](https://developers.cloudflare.com/durable-objects/platform/limits/).
  - **Bằng chứng:** theo giờ đăng của HOSE, lượt 17:50 có khoảng 64–65 tin, lượt 18:50 đã có 101 tin. Kiểm thử với giới hạn 100 tham số tái hiện đúng lỗi ở mã cũ. Nhật ký lỗi trong kho của Cloudflare không đọc được từ ngoài.
  - **Có sót tin không:** không. Đã khớp đủ 101 mã tin, mục 3.1.
- **VNDirect, cùng lỗi, đã sửa:** khi trang đầu có đủ 200 tin, bước kiểm tra tin đã biết hỏng và các trang sau không được đọc. Chỉ ảnh hưởng khi có trên 200 tin trong khoảng đọc.
- **UPCoM đã được đối chiếu** từ sáng 30/12: lượt 09:55 khớp 4/4 tin.
- **Cảnh báo nghi trùng P1:** đã tìm được văn bản gốc của cả 10 cảnh báo. **Không có cảnh báo nào trùng thật.**

| Mã | Ngày | Số bị đếm | Thực tế |
|---|---|---|---|
| DCF | 25/12 | 5 | 6 công văn đính chính cho 6 báo cáo tài chính khác nhau |
| KAI | 25/12 | 1 | Hai người khác nhau đăng ký mua |
| PRC | 25/12 | 1 | Bản đính chính và báo cáo sau đó |
| BNA, SGD | 28/12 | 2 | Báo cáo công ty mẹ và báo cáo chung |
| VHM | 24–25/12 | 1 | Hai nghị quyết trái phiếu khác nhau |

Bộ đếm coi hai tin là trùng khi cùng mã, cách dưới 36 giờ và tiêu đề giống từ 60%, nên nhầm các tin cùng mẫu câu. Hai cảnh báo P2 còn lại chưa xem.

## 4. Nhóm 299 mã: trước, trong và sau chuyển sàn

| Giai đoạn | Ngày | Số tin | Nguồn | Công bố → nhận, trung vị / P95 |
|---|---|---|---|---|
| Trước | 22/12 | 17 | VNDirect 17 | 32 phút / 54 phút |
| Trước | 23/12 | 16 | VNDirect 16 | 34 phút / 71 phút |
| Trong (tạm ngừng) | 24/12 | 17 | VNDirect 17 | 35 phút / 40 phút |
| Trong (tạm ngừng) | 25/12 | 68 | VNDirect 68 | 31 phút / 81 phút |
| Sau | 28/12 | 55 | VNDirect 42, HOSE 13 | 29 phút / 57 phút |
| Sau, riêng tin từ HOSE | 28/12 | 13 | HOSE 13 | 29 giây / 52 giây |
| Sau | 29/12 | 20 | HOSE 20 | 31 giây / 47 giây |

- Bộ đếm không ghi tin nào của nhóm này bị sót (xem lưu ý ở mục 3).
- Mới có hai ngày sau chuyển sàn, và ngày 29/12 chỉ có 20 tin. **Chưa đủ để bỏ nguồn HNX hoặc VNDirect.** HNX vẫn cần cho UPCoM.

## 5. Vận hành và tài nguyên

| Ngày | Phút chạy | Phút có lỗi | Dòng đọc | So với 5 triệu | Dòng ghi |
|---|---|---|---|---|---|
| 22/12 | 1.440/1.440 | 59 | 1.861.441 | 37% | 7.988 |
| 23/12 | 1.440/1.440 | 64 | 2.620.534 | 52% | 7.955 |
| 24/12 | 1.440/1.440 | 57 | 3.228.726 | 65% | 8.651 |
| 25/12 | 1.440/1.440 | 58 | 4.117.094 | 82% | 10.276 |
| 28/12 | 1.440/1.440 | 47 | 5.079.048 | 102% | 13.382 |
| 29/12 | 1.283/1.440 | 18 | 4.303.974 | 86% | 9.103 |
| 30/12 | 1.440/1.440 | 13 | 3.613.640 | 72% | 10.933 |

- **29/12 thiếu 157 phút** do sự cố rạng sáng (khoảng 05:06–07:44), khi hạn mức đọc bị vượt.
- **Sau bản sửa:** từ 07:00 đến 09:57 ngày 30/12 dùng 409.967 dòng, khoảng 2.300 dòng mỗi phút, tương đương 3,3 triệu dòng mỗi ngày (67% hạn mức) **[Ước tính]**.
- **24 giờ gần nhất (đến 09:57 ngày 30/12):** chạy đủ 1.440 phút, 15 phút có lỗi, không nguồn nào đang báo lỗi.
- Ngày trong bảng tính theo giờ Việt Nam; hạn mức Cloudflare đặt lại lúc 07:00.

### 5.1 Số của Cloudflare (ngày tính theo UTC, từ 07:00 đến 07:00)

| Chỉ số | 28/12 | 29/12 | **30/12, chu kỳ đầy đủ sau khi sửa** | Hạn mức mỗi ngày |
|---|---|---|---|---|
| CPU Worker, P50 / P99 | 0,6 / 1,6 ms | 0,6 / 2,2 ms | 0,6 / 2,0 ms | 10 ms mỗi lượt |
| CPU Durable Object, P50 / P99 | 16,7 / 95,7 ms | 23,9 / 96,2 ms | 26,2 / 98,0 ms | – |
| GB-giây | 226 | 441 | 500 (4%) | 13.000 |
| Dòng đọc | 5.108.556 (102%) | 3.909.977 (78%) | **3.816.400 (76%)** | 5.000.000 |
| Dòng ghi | 13.042 | 13.202 | 12.390 (12%) | 100.000 |
| Lượt ghi KV | 305 | 287 | 383 (38%) | 1.000 |

Số lấy từ lượt `52869569598`, 07:21 ngày 31/12. Mức 76% cao hơn ước tính 67% của tôi hôm qua, vì buổi chiều và tối có nhiều tin hơn buổi sáng. Còn dư 24%. Dữ liệu trong kho vẫn tăng mỗi ngày nên cần xem lại số này hằng tuần.

## 6. Bản sửa đối chiếu tin

| Trạng thái | Nội dung |
|---|---|
| Đã thực hiện | Chia nhóm 90 mã tin mỗi truy vấn; thêm đối chiếu UPCoM; giới hạn một truy vấn liên quan từ 200 xuống 100 mã. Rà diff: chỉ `scheduler/store.js`, tệp kiểm thử và 3 báo cáo |
| Đã kiểm thử | 210/210 kiểm thử đạt. Đủ 9 cỡ 0, 1, 90, 91, 100, 101, 200, 201, 500 tin; tin ở nhiều trang; trùng nguồn; đính chính, thay thế; lỗi giữa các nhóm; nguồn rỗng hoặc thiếu |
| Đã triển khai | Commit `7d5021b`, 09:38 ngày 30/12, run `52664445550` và `52664445600` thành công |
| Đã kiểm chứng trên dữ liệu thật | Bộ thu thập chạy đủ từng phút, không nguồn nào báo lỗi; 29/12 khớp 101/101 tin HOSE và 60/60 tin UPCoM; đối chiếu UPCoM 30/12 chạy lần đầu |
| Đã kiểm chứng thêm, 30/12 | Ngày trên 100 tin đầu tiên: đối chiếu đủ 138/138; bỏ sót 0%; dòng đọc 76% |
| Chưa thực hiện | Các lỗi nhỏ ở mục 7 |

- Phần lớn các trường hợp kiểm thử bổ sung được chạy **sau** khi triển khai, vì yêu cầu đến sau lúc bản sửa đã lên. Không trường hợp nào cho thấy lỗi nên không cần khôi phục.
- **Khôi phục nếu cần:** `git checkout 1f7b2f6 -- scheduler/store.js tests/events.test.js`, commit rồi đẩy lên `main`. Dữ liệu đã thu thập không bị ảnh hưởng.

## 7. Lỗi nhỏ phát hiện thêm, chưa sửa

| # | Lỗi | Tác động |
|---|---|---|
| 1 | Mốc gửi email trên trang bị cũ (mục 2.3) | Chỉ sai hiển thị |
| 2 | Nguồn lỗi ở trang thứ hai trở đi không được ghi vào nhật ký lỗi | Có thể thiếu tin mà không báo |
| 3 | Lượt đối chiếu hỏng vẫn giữ số cũ, không ghi chú là số cũ | Dễ đọc nhầm |
| 4 | Nguồn trả danh sách rỗng có thể ghi đè số đối chiếu thành 0 | Dễ đọc nhầm |

## 8. Việc còn lại

| Việc | Khi nào |
|---|---|
| T3_receive | Cần cách đọc giờ nhận thư, chưa có |
| 4 lỗi ở mục 7 | Chờ bạn quyết định |

Giữ cả ba nguồn HOSE, HNX và VNDirect.

## Lịch sử thay đổi

| Lúc | Thay đổi |
|---|---|
| 30/12, 09:04 | Bản đầu. Đề xuất giữ CONDITIONAL PASS; UPCoM chưa có đối chiếu; HOSE 29/12 mới đối chiếu 65/101 tin; cuối tuần gây trễ 60,9 giờ mới là giả định |
| 30/12, 09:38 | Triển khai `7d5021b` |
| 30/12, 10:00 | Ghi quyết định của bạn. Khớp từng mã tin 28–29/12; tách bốn nhóm email; xác định ba tin gây ra 60,9 giờ; giải thích cảnh báo nghi trùng; thêm số của Cloudflare |
| 30/12, 10:10 | Bạn chọn thêm bản tin tối 20:30; triển khai `fc1e294` |
| 31/12, 07:30 | Thêm số trọn ngày 30/12: bỏ sót 0/223, dòng đọc 76%, bản tin tối gửi lần đầu. Ước tính 67% hôm qua là thấp |
