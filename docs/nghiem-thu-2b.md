# Nghiệm thu Giai đoạn 2B — Macro Intelligence (bản gọn)

Ngày 15/12/2026. Bản đầy đủ (bảng điểm từng chuỗi, ảnh chụp giao diện sau đăng nhập) sẽ bổ sung sau.

**Commit trên main:**

| Commit | Nội dung |
|---|---|
| `62bb699`, `f3e0fe5`, `fb39631` | Bản chính và các sửa kiểm thử |
| *(sau `fb39631`)* | Chống ghi đè: so mã nguồn trên trang lại tối đa 180 giây; NHNN qua máy chủ trang không áp bộ ngắt |
| *(tiếp theo)* | Chuẩn hóa NFC văn bản Cục Thống kê |
| *(tiếp theo)* | Ổn định tính theo từng chuỗi, tốc độ chỉ tính kỳ mới thật |
| *(tiếp theo)* | M2 là số dư |

## 1. Kết quả kiểm thử (GitHub Actions)

| Bộ | Kết quả |
|---|---|
| Node: 47 ca cũ và 20 ca mới. Mới: 16 ca cách ly, kho theo thời điểm (PIT), điểm chất lượng (DQ), chống ghi đè; 4 ca bộ đọc NHNN | **67/67 đạt** |
| Ghép giá | **18/18 đạt** |
| Bộ ngắt (`cb.tests.ps1`) | **27/27 đạt** (14 ca 2A giữ nguyên, 13 ca 2B) |
| Bộ đọc Cục Thống kê (mới) | **30/30 đạt** |

Về bộ ngắt: 8 ca 2A kiểm hành vi cũ (thăm dò ở mỗi lần chạy; 404 không tạm dừng) đã được thay bằng ca 2B theo đúng yêu cầu mục 5. Vì vậy, trong 87 ca cũ có **79 ca giữ nguyên và đạt**, 8 ca được thay vì hành vi đã cố ý đổi.

Run xuất bản:

- `49463551062`: kiểm tra sau xuất bản phát hiện tên miền chính còn phục vụ mã cũ, **tự khôi phục** bản trước.
- `49464606945`, `49465444408`, `49466984286`, `49467790925`, `49468705971`: đều đạt.

## 2. Cách ly dữ liệu (`quarantine.js`, `quarantine-manual.json`, `data/a/quarantine.json`)

- **INVALID: 5 điểm, cùng một dòng lỗi của VNDirect ngày 22/09/2026** (giá trị 6,7004) ở HRC, đồng, nhôm, USD/VND và CNY/VND.
  - HRC đã xác minh với nguồn: bản ghi có OHLC riêng, trong khi các phiên HRC khác chỉ có giá đóng cửa.
  - Bốn chuỗi còn lại bị bắt theo quy tắc khoảng hợp lệ.
  - Không điền số thay thế.
- **CORRECTED: 4 điểm**, đều đối chiếu nguyên văn nguồn:

  | Chỉ tiêu | Số cũ | Số đúng | Nguyên nhân |
  |---|---|---|---|
  | CPI 12/2025 | 70,37 | 3,48 | đọc nhầm chỉ số giá vàng |
  | Bán lẻ 12/2025 | 21,5 | 9,8 | văn bản viết dấu dạng tổ hợp |
  | IIP điện 10/2026 | 15 | 15,7 | lấy nhầm IIP chung |
  | IIP khai khoáng 10/2026 | 15 | 4,9 | lấy nhầm IIP chung |

- **Quét lịch sử 50 báo cáo của Cục Thống kê (11/2022–11/2026):**
  - 26 lỗi CPI ở bộ đọc cũ: lấy nhầm chỉ số giá vàng, lấy số bình quân thay cho số tháng, thiếu "(CPI )".
  - Lạm phát cơ bản khớp bản 2A ở mọi kỳ sau khi chuẩn hóa NFC.
  - IIP theo ngành chỉ có từ tháng 7 đến tháng 11/2026.
- **MISSING** (để trống, ghi rõ):
  - đầu tư công: 11 kỳ;
  - IIP chung: 02, 04, 05/2026;
  - xuất khẩu, nhập khẩu: 10/2026;
  - FDI và lạm phát cơ bản: 12/2025.
- **Lỗi định nghĩa do chính hệ thống gây ra:** bộ cách ly đánh INVALID cả 12 điểm M2, vì sổ đăng ký khai là tốc độ tăng (%) trong khi NHNN công bố số dư (tỷ đồng). Đã sửa định nghĩa theo nguồn, không sửa số.

**Trước/sau cách ly (số thật):**

- **Tín hiệu:** 59 → 59. Điểm sai nằm ở tháng 9, ngoài cửa sổ tín hiệu hiện tại.
- **Biến dẫn dắt "thép HRC", thay đổi 3 tháng:**

  | Thời điểm | Trước cách ly | Sau cách ly |
  |---|---|---|
  | 22/09–02/10/2026 | −98,7% (điểm 0) | −1,0% (điểm 0,467) |
  | Hiện tại | 0% (điểm 0,5) | −1,0% (điểm 0,466) |

- **Điểm vĩ mô của trang:** không thay đổi do cách ly. Công thức và trọng số giữ nguyên. Mục tín dụng có lại vì nguồn NHNN đã khôi phục.

## 3. Nguồn và độ phủ (lần chạy `49468705971`)

**Tổng thể:** 92% chuỗi đúng hạn (mục tiêu 95%); điểm chất lượng 84/100. Lần chạy đầu của 2B: 82% và 75/100.

**Mỹ:**

- FRED vẫn hết giờ chờ và đang tạm dừng theo `nextTry`. Bốn chuỗi lấy từ nguồn cùng định nghĩa:
  - EFFR: NY Fed;
  - lợi suất 2 năm và 10 năm: Kho bạc Mỹ;
  - chỉ số USD rộng: Fed H.10.
- DXY (ICE) tách riêng khỏi chỉ số USD rộng.
- Quyết định FOMC lấy trực tiếp từ Fed: biên 4,00–4,25% ngày 10/12/2026. Đối chiếu với biên mục tiêu NY Fed: khớp. Lãi suất hiệu dụng EFFR 4,14% được ghi riêng.

**IMF:** chuyển sang SDMX (`api.imf.org`), 4/4 chuỗi.

**NHNN:** hỏi qua máy chủ của trang.

- Lấy được:
  - tín dụng;
  - tỷ giá trung tâm: 25.701, văn bản 518/TB-NHNN;
  - nghiệp vụ thị trường mở ngày 14/12: 15.541,79 tỷ đồng;
  - M2;
  - thông báo tín phiếu gần nhất 16/07/2025, không công bố khối lượng.
- Không lấy được:
  - liên ngân hàng và lãi suất điều hành: máy chủ `dttktt.sbv.gov.vn` hết giờ chờ từ cả GitHub lẫn Cloudflare;
  - trang lãi suất NHNN: tường lửa trả 403.
- Lượng bơm/hút ròng cần đủ 91 ngày lịch sử, hiện ghi "chưa đủ".
- Lãi suất huy động: chưa có nguồn chính thức có cấu trúc.

**Vietcombank:** tỷ giá thương mại, 1 yêu cầu mỗi lần chạy theo giới hạn của nguồn.

**Bộ ngắt:** phân loại riêng 401, 403, 404, 429 (theo Retry-After), 5xx, hết giờ chờ và lỗi mạng. Chỉ thử lại theo `nextTry`, không tăng mức dừng khi các lần chạy nối tiếp nhau.

## 4. Kho theo thời điểm (PIT) và điểm chất lượng

**PIT:** 35 chuỗi, khoảng 1.100 phiên bản. Mỗi phiên bản có lý do:

| Lý do | Nghĩa |
|---|---|
| `nap-lui` | nạp lùi lịch sử |
| `moi` | kỳ mới |
| `nguon-sua` | nguồn sửa số |
| `doi-nguon` | đổi sang nguồn khác |
| `chua-chot` | phiên chưa chốt (USD ngày 15/12) |
| `loi-bo-doc` | sửa lỗi bộ đọc |

Truy vấn theo thời điểm không coi số nạp lùi là đã biết từ trước. Chống ghi đè so theo định danh bản ghi, ở cả `dq.js` và bước xuất bản.

**Điểm chất lượng:** 5 chiều, mỗi chiều có cỡ mẫu n:

| Chiều | Trọng số | Cách tính |
|---|---|---|
| Chính xác | 30 | |
| Độ mới | 30 | |
| Độ phủ | 20 | |
| Ổn định | 10 | Bayes (thành công + 1)/(số lần + 2), theo từng chuỗi |
| Tốc độ | 10 | chỉ tính kỳ mới thật |

Điểm chất lượng tách khỏi điểm cổ phiếu.

**Độ trễ ghi nhận công bố thông tin doanh nghiệp:** trung vị 1.062 phút (khoảng 17,7 giờ).

## 5. Kiểm tra hiển thị trên trang (sau đăng nhập, 15/12/2026)

Mục "Kinh tế vĩ mô & hàng hóa" (điểm 71/100) hiển thị đủ 14 chỉ tiêu tính điểm và 6 dòng mới của 2B. Mỗi dòng mới có dấu "·" và chú thích khi rê chuột "Chỉ hiển thị, không dùng trong điểm vĩ mô":

- biên lãi suất mục tiêu của Fed (FOMC): 4,00–4,25%;
- DXY (ICE, 6 đồng tiền): 105,9, ghi rõ khác chỉ số USD rộng (124,8);
- tỷ giá trung tâm: 25.701, văn bản 518/TB-NHNN;
- tỷ giá Vietcombank: bán ra 26.200, mua chuyển khoản 25.820;
- thị trường mở: 15.542 tỷ đồng, ghi rõ "chưa đủ lịch sử để tính lượng đến hạn";
- tín phiếu NHNN: không có khối lượng ("—").

Ghi chú cuối mục hiển thị:

- **Cách ly:** 5 điểm ngày 22/09/2026, ghi "không dùng trong điểm vĩ mô và tín hiệu, không thay bằng số khác".
- **Chất lượng dữ liệu:** 84/100, đúng hạn 56/61, mục tiêu 95%.
- **Nguồn tạm dừng:** kèm loại lỗi và thời điểm thử lại.

Thép HRC 3 tháng hiển thị −1,0%. Không có lỗi JavaScript.

Sửa sau khi xem: dòng "Lãi suất Fed hiệu dụng" là **bình quân tuần**, gồm cả những ngày trước quyết định 10/12, nên 3,99% thấp hơn biên dưới mới. Nhãn nay ghi "bình quân tuần" và kèm EFFR của ngày gần nhất theo NY Fed (11/12: 4,14%). Chỉ đổi phần hiển thị.

## 6. Còn lại

1. Kiểm tra giao diện: đã xong (mục 5).
2. **NHNN:** liên ngân hàng, lãi suất điều hành, lãi suất huy động; tỷ lệ đúng hạn 92% so với mục tiêu 95%.
3. **FRED:** chờ nguồn hồi phục để đối chiếu hai nguồn cho EFFR (hiện ghi "một nguồn").

## 7. Kế hoạch 2C (chưa triển khai)

Mục tiêu: giảm độ trễ ghi nhận công bố thông tin doanh nghiệp từ khoảng 18 giờ xuống vài phút.

- Tách việc lấy tin công bố thành lịch chạy dày trong giờ giao dịch.
- Ghi nhận theo thời điểm thấy, dùng chung bộ ngắt 2B.
- Đo bằng chỉ số `latency.disc` đã có.
