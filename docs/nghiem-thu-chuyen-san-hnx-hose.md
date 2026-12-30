# Nghiệm thu chuyển sàn HNX sang HOSE

Ngày lập: 29/12/2026, 14:45. Số liệu giá đến hết phiên 28/12/2026.

**Kết luận: PASS** cho chuyển sàn, danh mục và lịch sử giá 299 mã (bạn nghiệm thu ngày 30/12/2026).

Theo dõi riêng, không ảnh hưởng PASS: giao dịch lô lẻ (công cụ chưa đo), 8 mã lệch vốn hóa, và kiểm tra lại sau 20 phiên trên HOSE.

Ký hiệu: **[Đo]** số đo được; **[Ước tính]** số suy ra; **[Giả định]** chưa có bằng chứng.

## 1. Hiện trạng trước khi thực hiện

| Nội dung | 23/12 (trước) | 28/12 (sau) |
|---|---|---|
| Mã HOSE | 412 | 711 |
| Mã HNX | 299 | 0 |
| Mã UPCoM | 804 | 804 (803 từ 29/12, xem mục 2.6) |
| Tổng | 1.515 | 1.515 |

Lần đối chiếu tự động ngày 28/12 (run `52282585155`): 14 đạt, 2 cảnh báo, 0 sai. Lần đó chỉ kiểm dữ liệu của ngày chuyển, chưa kiểm toàn kho và các module nghiên cứu.

## 2. Vấn đề phát hiện

| # | Vấn đề | Mức | Trạng thái |
|---|---|---|---|
| 2.1 | Lịch nghỉ giao dịch thiếu 3 ngày của 2026 và 2 ngày của 2027, thừa 2 ngày của 2027 | Lỗi thật | Đã sửa |
| 2.2 | BCF: 13 giá đóng cửa và 6 khối lượng khác nguồn | Nguồn trả trùng dòng | Kho đúng, không sửa |
| 2.3 | 13 mã có vốn hóa lệch từ 10% trở lên so với số lưu hành theo HOSE | Khác định nghĩa | 5 mã đã rõ lý do, 8 mã chưa |
| 2.4 | Phần lớn tin của mã đã chuyển vẫn đến qua VNDirect trước HOSE | Đặc điểm nguồn | Giữ nguồn HNX |
| 2.5 | Bộ thu thập ngừng từ khoảng 05:06 đến 07:44 ngày 29/12 | Lỗi thật, không do chuyển sàn | Đã sửa, xem báo cáo 2B, 2C |
| 2.6 | KPF (UPCoM) biến khỏi danh mục ngày 29/12 | Hủy niêm yết thật | Không phải lỗi |

## 3. Nguyên nhân gốc

**2.1 Lịch nghỉ.** Danh sách cũ được lập khi chưa có thông báo chính thức. Ba ngày bị thiếu của 2026 là 02/01, 31/8 và 24/11. Với 2027, danh sách cũ coi 11 và 12/02 là ngày nghỉ, trong khi [thông báo của HOSE đăng 11/12/2026](https://www.hsx.vn/vi/lich-giao-dich) cho nghỉ Tết từ 04 đến 10/02; danh sách cũ cũng thiếu 27/7 và 24/11. Nếu không sửa, hai phiên thật 11 và 12/02/2027 sẽ bị bỏ qua, còn 27/7 và 24/11 sẽ bị báo thiếu dữ liệu.

**2.2 BCF.** VNDirect trả hai dòng cho 13 ngày cuối tháng từ 11/2021 đến 3/2023: một dòng đúng và một dòng có khối lượng 0, giá thấp hơn khoảng 21–37%. Ví dụ ngày 31/5/2022: 39,5 và 28,9, trong khi phiên trước là 39,5 và phiên sau là 39,6. Kho đang giữ dòng đúng.

**2.3 Vốn hóa.** Trang dùng vốn hóa hằng ngày của VNDirect (mã 51003).

- **Đã rõ, 5 mã (TMB, CLM, DPR, AFX, VTZ):** đã qua ngày giao dịch không hưởng quyền nhưng cổ phiếu mới chưa niêm yết bổ sung. TMB có hệ số điều chỉnh giá 0,253 từ 22/12, vốn hóa đã tính cổ phiếu mới, còn HOSE vẫn ghi 15 triệu cổ phiếu. Tính theo HOSE sẽ ra vốn hóa quá thấp.
- **Có thể do cổ phiếu không niêm yết [Giả định], 2 mã (TCR, TYA):** số lưu hành theo HOSE chỉ bằng 1/4–1/5 số suy ra từ vốn hóa. Chưa đối chiếu với báo cáo thường niên.
- **Chưa xác định, 6 mã (MSB, VBB, TPC, KKC, NAP, NAF):** lệch từ −18% đến +31%. Hai mã KKC và NAP thuộc nhóm chuyển sàn, chênh lệch này có trước khi chuyển.

## 4. Nội dung đã sửa

- Lịch nghỉ 2026 và 2027 khớp thông báo của HOSE; kèm kiểm thử hồi quy.
- Công cụ kiểm toàn kho chạy lại được bất cứ lúc nào.
- Giao diện sau chuyển sàn (bỏ thẻ và nút HNX, "Tất cả" thay "Cả 3 sàn") đã làm sáng 29/12.

Không đổi công thức, trọng số, ngưỡng hay lịch sử giá. Không thay hàng loạt chữ HNX bằng HOSE.

## 5. Danh sách file thay đổi

| File | Commit | Nội dung |
|---|---|---|
| `market-brief.js` | `0a2bf18` | Lịch nghỉ 2026, 2027 |
| `tests/exchange.test.js` | `0a2bf18` | Kiểm thử lịch nghỉ |
| `tools/nghiem-thu-san.js` | `b4e414b` | Công cụ kiểm toàn kho (mới) |
| `.github/workflows/nghiem-thu.yml` | `b4e414b` | Chạy công cụ (mới) |

Khôi phục: `git revert 0a2bf18`.

## 6. Phương pháp kiểm thử

Công cụ tải kho công khai của trang, rồi so với ba nguồn: danh sách niêm yết của HOSE, chuỗi giá của VNDirect và danh sách 299 mã trong `exchange-transfer.json`. Riêng M2, M4, M5, M6 được tính hai lần, một lần với dữ liệu cắt tại 23/12 và một lần với dữ liệu đến 28/12, để chắc rằng số của các phiên trước không đổi.

## 7. Kết quả và số liệu thực tế

**24 đạt, 2 lưu ý (đều là BCF), 0 sai.** [Đo]

### 7.1 Danh mục và giá

| Kiểm tra | Kết quả |
|---|---|
| 299 mã theo kế hoạch có ở HOSE | 299/299 |
| Danh mục HOSE của trang so với HOSE | 711 và 711, không mã nào lệch |
| Mã trùng, mã ISIN trùng | 0 |
| Chuỗi giá từ 09/11/2021 | 381.034 dòng, không thiếu, không thừa phiên |
| Giá tham chiếu 28/12 = giá đóng cửa 23/12 | 299/299 |
| Hệ số điều chỉnh giá qua mốc chuyển sàn | Không mã nào đổi |
| Biến động phiên đầu trong 7% | Đúng |
| Phân ngành | Không đổi, không thiếu |

Báo chí ghi HOSE có 712 mã sau chuyển sàn; danh sách lấy từ hệ thống của HOSE có 711. Chênh 1 mã này chưa rõ nguyên nhân.

### 7.2 Lịch sử sàn

| Ngày | Sàn của 299 mã | Đúng |
|---|---|---|
| 23/12 | HNX | 299/299 |
| 24/12 | HNX, tạm ngừng | 299/299 |
| 28/12 | HOSE | 299/299 |

Lịch sử HNX còn đủ 299/299 mã. Kiểm định quá khứ hỏi sàn theo ngày, nên dùng biên độ 10% của HNX trước 28/12 và 7% của HOSE từ 28/12.

### 7.3 Phiên 28/12 của 299 mã

| Trạng thái | Số mã |
|---|---|
| Có khớp lệnh | 189 |
| Không ai mua bán | 105 |
| Đình chỉ | 5 (BNA, ECI, FID, GKM, HBS) |
| Thiếu dữ liệu | 0 |

Không có giao dịch thỏa thuận nào ở nhóm này trong ngày 28/12, đúng quy định phiên đầu.

### 7.3b Phiên 29/12 [Đo]

| Chỉ tiêu | Kết quả |
|---|---|
| Có khớp lệnh / không ai mua bán / đình chỉ | 184 / 110 / 5 |
| Giá đóng cửa trên trang khớp nguồn | 299/299 |
| Khối lượng trên trang khớp nguồn (lệch dưới 5%) | Đạt |
| Thỏa thuận phiên 28/12, đọc lại | 0 mã, đúng quy định phiên đầu |
| Thỏa thuận phiên 29/12 | 12 mã lúc 18:08, 14 mã lúc 21:00 |
| Lưu ý | 282 mã HOSE ghi ngày giao dịch đầu tiên là ngày cũ; không ảnh hưởng số liệu |

Phép đối chiếu này không kiểm riêng giao dịch lô lẻ.

### 7.4 Mẫu số của độ rộng, sức mạnh tương đối, dòng tiền ngành

| Phiên | M5 toàn thị trường | HOSE | HOSE cũ | Đủ thanh khoản (M2) | Trong đó mã chuyển | Tổng tỷ trọng ngành (M4) |
|---|---|---|---|---|---|---|
| 23/12 | 1.515 | 412 | 412 | 277 | 43 | 100% |
| 24/12 | 1.216 | 412 | 412 | 235 | 0 | 100% |
| 25/12 | 1.216 | 412 | 412 | 236 | 0 | 100% |
| 28/12 | 1.515 | 711 | 412 | 280 | 43 | 100% |

Số mã giảm trong hai ngày 24–25/12 là do tạm ngừng, không phải mất dữ liệu. Độ rộng "HOSE" từ 28/12 có thêm 299 mã, nên muốn so với trước phải dùng dòng "HOSE cũ".

### 7.5 Kiểm thử hồi quy các module

| Module | Cách kiểm | Kết quả |
|---|---|---|
| M2, M4, M5, M6 | 60 phiên trước chuyển sàn, 7.695 giá trị | 0 sai khác |
| M9 | Sàn của 10.055 tin thuộc 299 mã | 0 sai |
| M9 | Sự kiện có cửa sổ vắt qua chuyển sàn | 26, được tách riêng |
| Toàn bộ kiểm thử | GitHub Actions, commit `3a7338e` | Đạt |

### 7.6 Tên sàn, danh sách mã, đường dẫn viết cứng

- Danh sách 299 mã chỉ nằm ở `exchange-transfer.json`. Không có bản chép thứ hai.
- Chữ "HNX" còn trong mã nguồn ở ba nhóm: tên sàn cho dữ liệu lịch sử, biên độ 10% theo ngày, và chỉ số HNX dừng ở 23/12. Cả ba đều cần giữ.
- Đường dẫn HOSE, HNX và VNDirect đều trả dữ liệu tại thời điểm kiểm tra.
- Dòng chú thích "HNX, UPCoM (qua VNDirect)" ở thẻ Sổ sự kiện đã cũ, vì trang HNX đọc trực tiếp được từ 28/12. Chỉ là chữ, chưa sửa.

### 7.7 Tin công bố của nhóm 299 mã

| Giai đoạn | Tin | Có nguồn sở | Đến qua VNDirect trước |
|---|---|---|---|
| 24–25/12 (tạm ngừng) | 85 | 85 | 85 |
| Từ 28/12 | 58 | 58 | 42 (72%) |

Ngày 28/12 trang HOSE đăng 85 tin nhưng chỉ 13 tin của mã đã chuyển. **Vì vậy phải giữ nguồn HNX, kể cả với mã đã sang HOSE.**

## 8. Bằng chứng có thể kiểm tra lại

- Run kiểm toàn kho: `52472185829` (phát hiện lỗi lịch, 1 sai) và `52473706615` (sau khi sửa, 0 sai). Kết quả lưu 90 ngày ở mục artifact `nghiem-thu-san`.
- Chạy lại: mục Actions, chọn "Nghiệm thu giai đoạn 2", bấm Run workflow.
- Báo chí xác nhận 299 mã chuyển ngày 28/12: [VietnamPlus](https://www.vietnamplus.vn/hose-chinh-thuc-tiep-nhan-299-co-phieu-hnx-von-hoa-dat-811-trieu-ty-dong-post1157090.vnp).

## 9. Hạn chế còn tồn tại

- Giá của kho và giá đối chiếu cùng từ VNDirect. Phép so phát hiện lỗi lưu trữ, không phát hiện được lỗi của chính VNDirect.
- Mới có một phiên giao dịch trên HOSE.
- Vốn hóa của phiên chỉ về sau 21:00, nên lần xuất bản buổi chiều dùng vốn hóa phiên trước. Trên trang có nhân theo giá mới; ngưỡng 1.000 tỷ của cảnh báo thì không.
- Chưa tìm thấy văn bản gốc của HNX về việc dừng các chỉ số.

## 10. Nhiệm vụ chưa hoàn thành

| Việc | Trạng thái |
|---|---|
| Đối chiếu tự động phiên 29/12, gồm thỏa thuận | Đạt, run `52507669692` |
| Kiểm riêng giao dịch lô lẻ | Chưa có dữ liệu, công cụ không đo |
| Kiểm M2, M4, M5 khi đủ 20 phiên sau chuyển sàn | PENDING, khoảng cuối tháng 01/2027 |
| Làm rõ vốn hóa của 8 mã ở mục 3 | Chưa xong |

## 11. Đề xuất bước tiếp theo

1. Đọc kết quả đối chiếu tối 29/12. Nếu đạt, chuyển mục này sang PASS.
2. Giữ nguồn HNX tối thiểu 3 tháng, đo lại tỷ lệ tin đến qua từng nguồn rồi mới quyết định.
3. Chạy lại công cụ kiểm toàn kho sau 20 phiên.

## Lịch sử thay đổi

| Lúc | Thay đổi |
|---|---|
| 29/12, 14:45 | CONDITIONAL PASS, chờ đối chiếu phiên 29/12 |
| 30/12, 09:40 | Đối chiếu tối 29/12 (run `52507669692`): 13 đạt, 1 lưu ý, 0 sai lệch. Đề xuất PASS |
| 30/12, 10:15 | Ghi quyết định PASS |
