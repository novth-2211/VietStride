# Báo cáo giám sát 2C, 5 ngày giao dịch (22–28/12) và ngày 29/12

Ngày lập: 30/12/2026. Nguồn số: `/daily`, `/stats` và `/health` của bộ thu thập, đọc lúc 09:04 ngày 30/12/2026. Báo cáo này trả phần còn nợ ở mục 1.5 của `giam-sat-2c.md`.

## Kết luận

**Đề xuất giữ CONDITIONAL PASS cho 2C.**

| Tiêu chí | Kết quả | Đánh giá |
|---|---|---|
| Tốc độ nhận tin HOSE | Trung vị 13–30 giây, P95 dưới 1 phút ở cả 6 ngày | Đạt |
| Tốc độ nhận tin qua VNDirect | Trung vị 24–33 phút, P95 53–74 phút | Chậm do nguồn |
| Độ phủ HOSE | 402/402 tin được đối chiếu; 29/12 mới đối chiếu một phần | Có đủ tin trong sổ ở 5 ngày đầu (gồm cả tin nạp bù); tỷ lệ bỏ sót chưa kết luận, xem mục 3 |
| Độ phủ UPCoM | Không có đối chiếu | Chưa đo được |
| Cảnh báo nghi trùng | 10/160 (6,3%), riêng 25/12 có 7 | Cần theo dõi |
| Thu thập liên tục | 5 ngày đầu đủ 1.440 phút; 29/12 thiếu 157 phút | Chưa đạt trọn vẹn |
| Hạn mức đọc Cloudflare | 28/12 dùng 102% hạn mức | Đã sửa 29/12, cần thêm một ngày trọn vẹn để xác nhận |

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
- P2 mất khoảng 14 giờ vì được gom vào bản tổng kết, không phải do lỗi. P95 khoảng 61 giờ có thể là tin chờ qua cuối tuần **[Giả định]**.
- Đây là giờ máy gửi báo đã gửi. Giờ email vào hộp thư chưa đo được.

## 3. Độ phủ, bỏ sót, cảnh báo trùng

| Ngày | Tin nhận trực tiếp | HOSE đối chiếu | HNX đối chiếu | Cảnh báo | Nghi trùng |
|---|---|---|---|---|---|
| 22/12 | 236 | 58/58 | chưa có số | 12 | 0 |
| 23/12 | 227 | 46/46 | chưa có số | 16 | 0 |
| 24/12 | 271 | 70/70 | chưa có số | 22 | 1 |
| 25/12 | 376 | 78/78 | chưa có số | 49 | 7 |
| 28/12 | 270 | 85/85 | 47/47 | 32 | 2 |
| 29/12 | 275 | 65/65 | chưa có số | 29 | 0 |

- **Bộ đếm ghi 0 tin bỏ sót ở cả 6 ngày, nhưng số trước 29/12 không đáng tin:** lần nạp bù mỗi giờ xóa dấu vết tin bị sót. Lỗi này sửa trong ngày 29/12, nên 30/12 mới là ngày trọn vẹn đầu tiên.
- **HOSE ngày 29/12, lỗi mới phát hiện:** lượt đối chiếu lưu lại chỉ có 65 tin, trong khi cả ngày có 101 tin.
  - **Nguyên nhân:** `reconcile` trong `scheduler/store.js` gửi mọi mã tin vào một truy vấn, mỗi tin một tham số, mà [Cloudflare chỉ cho 100 tham số mỗi truy vấn](https://developers.cloudflare.com/durable-objects/platform/limits/).
  - **Bằng chứng:** theo giờ đăng của HOSE, lượt 17:50 có khoảng 64–65 tin, lượt 18:50 đã có 101 tin. Kiểm thử với giới hạn 100 tham số tái hiện đúng lỗi ở mã cũ. Nhật ký lỗi trong kho của Cloudflare không đọc được từ ngoài.
  - **Có sót tin không:** danh sách của HOSE ngày 29/12 có 101 tin, sổ cũng nhận trực tiếp 101 tin, nên không thấy dấu hiệu sót.
- **VNDirect, cùng lỗi:** khi trang đầu có đủ 200 tin, bước kiểm tra tin đã biết hỏng và các trang sau không được đọc. Chỉ ảnh hưởng khi có trên 200 tin trong khoảng đọc.
- **UPCoM chưa được đối chiếu:** `reconcile` chỉ đọc danh sách của HOSE và danh sách tổ chức niêm yết HNX. Sau chuyển sàn, danh sách HNX ngày 29/12 trả 0 tin, còn 59 tin UPCoM trong sổ không có gì để so.
- **Cảnh báo trùng:** cả 7 cảnh báo ngày 25/12 là P1 qua VNDirect.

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

- **29/12 thiếu 157 phút** do sự cố rạng sáng (khoảng 05:06–07:44), khi hạn mức đọc bị vượt.
- **Sau bản sửa:** từ 07:00 đến 09:04 ngày 30/12 dùng 282.998 dòng, khoảng 2.300 dòng mỗi phút, tương đương 3,3 triệu dòng mỗi ngày (66% hạn mức) **[Ước tính]**. Mức này cao hơn một chút so với ước tính 62% trong báo cáo 29/12.
- **24 giờ gần nhất (đến 09:04 ngày 30/12):** chạy đủ 1.440 phút, 15 phút có lỗi, không nguồn nào đang báo lỗi.
- Ngày trong bảng tính theo giờ Việt Nam; hạn mức Cloudflare đặt lại lúc 07:00.

## 6. Phần chưa có số

| Việc | Lý do |
|---|---|
| CPU P99, lượt ghi KV, GB-giây theo số của Cloudflare | Có trong lượt "Tài nguyên Cloudflare" ngày 29/12, chưa tổng hợp vào báo cáo này |
| Tỷ lệ bỏ sót theo cách đếm mới, trọn ngày (cần bản sửa ở mục 7 nếu HOSE quá 100 tin) | Có sau 00:05 ngày 31/12 |
| Dòng đọc trọn ngày sau bản sửa | Có sau 07:00 ngày 31/12 |
| Độ phủ riêng giờ cao điểm 16–18h | Bảng ngày không tách theo giờ |

## 7. Đề xuất

1. Xác nhận lại hai số còn thiếu vào sáng 31/12: dòng đọc trọn ngày và tỷ lệ bỏ sót.
2. Đưa bản sửa trên nhánh `sua-doi-chieu-tin-sot` vào chạy thật: chia mã tin thành nhóm 90 cho mỗi truy vấn, thêm UPCoM vào đối chiếu (chốt lúc 23:50). 188/188 kiểm thử đạt.
3. Giữ cả ba nguồn HOSE, HNX và VNDirect.

Báo cáo không kèm thay đổi nào về mã nguồn, trọng số hay ngưỡng.
