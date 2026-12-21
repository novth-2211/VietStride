# 26 lỗi CPI lịch sử do bộ đọc cũ (Giai đoạn 2B)

Nguồn xác minh: bài "Báo cáo tình hình kinh tế – xã hội" trên www.nso.gov.vn (Cục Thống kê), đọc qua API công khai wp-json/wp/v2/posts (thẻ 727). Quét lại 50 bài từ 11/2022 đến 11/2026 bằng bộ đọc cũ (2A) và bộ đọc mới (2B, phiên bản 2B-2026-12-15b) trên GitHub Actions; lần quét cuối là run của nhánh tạm probe-2b, ngày 15/12/2026.

Giá trị đúng là tốc độ CPI **của tháng** so với cùng kỳ năm trước, đúng định nghĩa chuỗi `nso.cpi`. Cột cuối trích nguyên câu chứa số đúng.

Phạm vi trong hệ thống:

- Hệ thống chỉ lưu 13 báo cáo gần nhất (`macro.json`). Kho theo thời điểm `a/pit/macro.json` bắt đầu từ kỳ 11/2025.
- 24/26 lỗi nằm ngoài cửa sổ đó, nên chưa từng được dùng trong chấm điểm, tín hiệu hay kiểm định.
- Nếu sau này nạp lùi lịch sử (backlog trước Giai đoạn 3), bộ đọc mới cho đúng các số trong bảng. Các ca kiểm thử trong `tests/nso-parse.tests.ps1` giữ các mẫu câu của những lỗi này.

| # | Kỳ | Ngày đăng | Bộ đọc cũ | Giá trị đúng | Nguyên nhân | Tình trạng trong hệ thống | Câu gốc |
|---|---|---|---|---|---|---|---|
| 1 | 2023-02 | 2023-02-28 | 4,6 | **4,31** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2022, CPI tháng Hai tăng 0,97% và so với cùng kỳ năm trước tăng 4,31%" |
| 2 | 2023-03 | 2023-03-29 | 4,18 | **3,35** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2022, CPI tháng 3/2023 tăng 0,74% và so với cùng kỳ năm trước tăng 3,35%" |
| 3 | 2023-04 | 2023-04-29 | 3,84 | **2,81** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2022 CPI tăng 0,39% và so với cùng kỳ năm trước tăng 2,81%" |
| 4 | 2023-05 | 2023-05-29 | 3,55 | **2,43** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2022 CPI tăng 0,4% và so với cùng kỳ năm trước tăng 2,43%" |
| 5 | 2023-06 | 2023-06-29 | 2,41 | **2** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2022, CPI tháng Sáu tăng 0,67% và so với cùng kỳ năm trước tăng 2%" |
| 6 | 2023-07 | 2023-07-29 | 3,12 | **2,06** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2022, CPI tháng Bảy tăng 1,13% và so với cùng kỳ năm trước tăng 2,06%" |
| 7 | 2023-08 | 2023-08-29 | 3,1 | **2,96** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2022, CPI tháng Tám tăng 2,02% và so với cùng kỳ năm trước tăng 2,96%" |
| 8 | 2023-09 | 2023-09-29 | 3,16 | **3,66** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2022, CPI tháng Chín tăng 3,12% và so với cùng kỳ năm trước tăng 3,66%" |
| 9 | 2023-10 | 2023-10-29 | 3,2 | **3,59** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2022, CPI tháng Mười tăng 3,2% và so với cùng kỳ năm trước tăng 3,59%" |
| 10 | 2023-11 | 2023-11-29 | 3,22 | **3,45** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2022, CPI tháng Mười Một tăng 3,46% và so với cùng kỳ năm trước tăng 3,45%" |
| 11 | 2023-12 | 2023-12-29 | 13,13 | **3,58** | bản cũ lấy nhầm chỉ số giá vàng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với cùng kỳ năm trước, CPI tháng Mười Hai tăng 3,58%" |
| 12 | 2024-01 | 2024-01-29 | 15,43 | **3,37** | bản cũ lấy nhầm chỉ số giá vàng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với cùng kỳ năm 2023, CPI tháng Một tăng 3,37%" |
| 13 | 2024-03 | 2024-03-29 | 3,77 | **3,97** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "Chỉ số giá tiêu dùng (CPI) tháng 3/2024 giảm 0,23% so với tháng trước, so với tháng 12/2023 tăng 1,12% và so với cùng kỳ năm trước tăng 3,97%" |
| 14 | 2024-04 | 2024-04-29 | 3,93 | **4,4** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2023 CPI tháng Tư tăng 1,19% và so với cùng kỳ năm trước tăng 4,4%" |
| 15 | 2024-05 | 2024-05-29 | 4,03 | **4,44** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2023 CPI tháng Năm tăng 1,24% và so với cùng kỳ năm trước tăng 4,44%" |
| 16 | 2024-06 | 2024-06-29 | (trống) | **4,34** | bản cũ để trống (tiêu đề '(CPI )' có khoảng trắng) | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2023 CPI tháng Sáu tăng 1,40% và so với cùng kỳ năm trước tăng 4,34%" |
| 17 | 2024-07 | 2024-07-29 | 4,12 | **4,36** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2023, CPI tháng Bảy tăng 1,89% và so với cùng kỳ năm trước tăng 4,36%" |
| 18 | 2024-08 | 2024-09-06 | 4,04 | **3,45** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2023, CPI tháng Tám tăng 1,89% và so với cùng kỳ năm trước tăng 3,45%" |
| 19 | 2024-09 | 2024-10-06 | 3,88 | **2,63** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2023, CPI tháng Chín tăng 2,18% và so với cùng kỳ năm trước tăng 2,63%" |
| 20 | 2024-10 | 2024-11-06 | 3,78 | **2,89** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2023, CPI tháng Mười tăng 2,52% và so với cùng kỳ năm trước tăng 2,89%" |
| 21 | 2024-11 | 2024-12-06 | 3,69 | **2,77** | bản cũ lấy số bình quân/lũy kế từ đầu năm thay cho số của tháng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2023, CPI tháng Mười Một tăng 2,65% và so với cùng kỳ năm trước tăng 2,77%" |
| 22 | 2024-12 | 2025-01-06 | 31,07 | **2,94** | bản cũ lấy nhầm chỉ số giá vàng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với tháng 12/2023, CPI tháng Mười Hai tăng 2,94%" |
| 23 | 2025-01 | 2025-02-06 | 29,13 | **3,63** | bản cũ lấy nhầm chỉ số giá vàng | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "So với cùng kỳ năm 2024, CPI tháng Một tăng 3,63%" |
| 24 | 2025-06 | 2025-07-05 | (trống) | **3,57** | bản cũ để trống (tiêu đề '(CPI )' có khoảng trắng) | Ngoài cửa sổ 13 báo cáo của hệ thống: chưa từng vào dữ liệu, điểm số, tín hiệu | "tăng 3,57% so với cùng kỳ năm trước" |
| 25 | 2025-12 | 2026-01-05 | 70,37 | **3,48** | bản cũ lấy nhầm chỉ số giá vàng | Trong dữ liệu đang dùng: CORRECTED (3,48), số cũ 70,37 giữ trong kho theo thời điểm | "So với cùng kỳ năm trước, CPI tháng Mười Hai tăng 3,48%" |
| 26 | 2026-06 | 2026-07-03 | (trống) | **4,69** | bản cũ để trống (tiêu đề '(CPI )' có khoảng trắng) | Trong dữ liệu đang dùng: trước 2B để trống, nay đọc 4,69 | "tăng 3,21% so với tháng 12/2024 và tăng 4,69% so với cùng kỳ năm trước" |

