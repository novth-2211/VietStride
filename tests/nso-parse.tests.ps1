# Kiểm thử bộ đọc báo cáo Cục Thống kê (nso-parse.ps1, Giai đoạn 2B) bằng câu nguyên văn trong báo cáo NSO, không gọi mạng.
# Mỗi ca ghi kỳ báo cáo và số bộ đọc cũ (trước 2B) đã đọc sai, đối chiếu với lượt quét 50 báo cáo 11/2022–11/2026 trên GitHub.
# Chạy: pwsh -NoProfile -File tests/nso-parse.tests.ps1   (mã thoát 1 nếu có ca sai)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "..\nso-parse.ps1")
$script:fail = 0; $script:pass = 0
function Check($name, $cond, $info = "") { if ($cond) { $script:pass++; "  đạt  $name" } else { $script:fail++; "  SAI  $name $info" } }
$CPI = "Chỉ số giá tiêu dùng (CPI)"; $GOLD = @("Chỉ số giá vàng")
function Read-Cpi($html) { NSO-YoY (NSO-Plain $html) $CPI $GOLD }

# 1. CPI: số đứng sau cụm so sánh; không đọc sang chỉ số giá vàng
$q4 = "Chỉ số giá tiêu dùng (CPI) tháng Mười Hai tăng 0,19% so với tháng trước. So với cùng kỳ năm trước, CPI tháng Mười Hai tăng 3,48%. CPI bình quân quý IV/2025 tăng 3,44% so với quý IV/2024. Tính chung cả năm 2025, CPI tăng 3,31% so với năm trước, đạt mục tiêu Quốc hội đề ra. – Chỉ số giá vàng tháng Mười Hai tăng 2,18% so với tháng trước; tăng 70,37% so với cùng kỳ năm trước; bình quân năm 2025, chỉ số giá vàng tăng 47,67%."
Check "12/2025: CPI 3,48 (bản cũ đọc nhầm giá vàng 70,37)" ((Read-Cpi $q4) -eq 3.48) "$(Read-Cpi $q4)"
$q23 = "Chỉ số giá tiêu dùng (CPI) tháng 12/2023 tăng 0,12% so với tháng trước. So với cùng kỳ năm trước, CPI tháng Mười Hai tăng 3,58%. CPI bình quân quý IV/2023 tăng 3,54% so với quý IV/2022."
Check "12/2023: CPI 3,58 (bản cũ 13,13)" ((Read-Cpi $q23) -eq 3.58) "$(Read-Cpi $q23)"
$j24 = "Chỉ số giá tiêu dùng (CPI) tháng 01/2024 tăng 0,31% so với tháng trước. So với cùng kỳ năm 2023, CPI tháng Một tăng 3,37%; lạm phát cơ bản tháng 01/2024 tăng 2,72%. – Chỉ số giá vàng tháng 01/2024 tăng 2,55% so với tháng 12/2023 và tăng 15,43% so với cùng kỳ năm trước."
Check "01/2024: 'so với cùng kỳ năm 2023' → 3,37 (bản cũ 15,43)" ((Read-Cpi $j24) -eq 3.37) "$(Read-Cpi $j24)"
$d24 = "Chỉ số giá tiêu dùng (CPI) tháng 12/2024 tăng 0,29% so với tháng trước. So với tháng 12/2023, CPI tháng Mười Hai tăng 2,94%. CPI bình quân quý IV/2024 tăng 2,87% so với quý IV/2023. – Chỉ số giá vàng tháng Mười Hai tăng 0,7% so với tháng trước; tăng 31,07% so với cùng kỳ năm trước."
Check "12/2024: tháng 12 so với tháng 12 năm trước → 2,94 (bản cũ 31,07)" ((Read-Cpi $d24) -eq 2.94) "$(Read-Cpi $d24)"
$f23 = "Chỉ số giá tiêu dùng (CPI) tháng 02/2023 tăng 0,45% so với tháng trước. So với tháng 12/2022, CPI tháng Hai tăng 0,97% và so với cùng kỳ năm trước tăng 4,31%. Bình quân hai tháng đầu năm 2023, CPI tăng 4,6% so với cùng kỳ năm 2022; lạm phát cơ bản tăng 5,08%, cao hơn mức CPI bình quân chung (tăng 4,6%)."
Check "02/2023: CPI của tháng 4,31, không lấy số bình quân 2 tháng 4,6" ((Read-Cpi $f23) -eq 4.31) "$(Read-Cpi $f23)"
$q2 = "Chỉ số giá tiêu dùng , chỉ số giá vàng và chỉ số giá đô la Mỹ Chỉ số giá tiêu dùng (CPI ) tháng Sáu giảm 0,39% so với tháng trước; tăng 3,21% so với tháng 12/2024 và tăng 4,69% so với cùng kỳ năm trước. CPI bình quân quý II/2026 tăng 5,25% so với quý II/2025. Bình quân sáu tháng đầu năm 2026, CPI tăng 4,38% so với cùng kỳ năm trước; lạm phát cơ bản tăng 4,12%."
Check "06/2026: '(CPI )' có khoảng trắng → 4,69 (bản cũ bỏ trống)" ((Read-Cpi $q2) -eq 4.69) "$(Read-Cpi $q2)"
$n26 = "Chỉ số giá tiêu dùng (CPI) tháng 11/2022 tăng 0,39% so với tháng trước; tăng 4,56% so với tháng 12/2021 và tăng 4,37% so với cùng kỳ năm trước."
Check "mẫu câu cũ vẫn đọc đúng (11/2022: 4,37)" ((Read-Cpi $n26) -eq 4.37)
Check "giảm thì mang dấu âm" ((Read-Cpi "Chỉ số giá tiêu dùng (CPI) tháng Hai tăng 0,1% so với tháng trước. So với cùng kỳ năm trước, CPI tháng Hai giảm 0,5%.") -eq -0.5)
Check "không có câu CPI thì để trống, không đoán" ($null -eq (Read-Cpi "– Chỉ số giá vàng tháng Mười Hai tăng 70,37% so với cùng kỳ năm trước."))
Check "chỉ có câu so với tháng trước thì để trống" ($null -eq (Read-Cpi "Chỉ số giá tiêu dùng (CPI) tháng Mười Hai tăng 0,19% so với tháng trước. – Chỉ số giá vàng tăng 70,37% so với cùng kỳ năm trước."))
Check "chỉ tiêu khác (IIP) không đổi cách đọc" ((NSO-YoY "Chỉ số sản xuất công nghiệp (IIP) tháng 01/2026 ước giảm 0,2% so với tháng trước và tăng 21,5% so với cùng kỳ năm trước." "Chỉ số sản xuất công nghiệp (IIP)") -eq 21.5)

# 2. IIP theo ngành: số ngay sau tên ngành, trong câu so với cùng kỳ
$nov = "Quảng Ngãi giảm 1,3%; Trong tháng Mười Một, chỉ số sản xuất công nghiệp ngành chế biến, chế tạo tăng 19,3% so với cùng kỳ năm trước;ngành sản xuất và phân phối điện tăng 19,8%; ngành cung cấp nước, hoạt động quản lý và xử lý rác thải, nước thải tăng 8,6%; ngành khai khoáng tăng 8,2%. Thúc đẩy bình đẳng giới"
Check "11/2026: điện 19,8 (bản cũ bỏ trống)" ((NSO-Sector $nov "sản xuất và phân phối điện") -eq 19.8)
Check "11/2026: khai khoáng 8,2 (bản cũ bỏ trống)" ((NSO-Sector $nov "khai khoáng") -eq 8.2)
Check "11/2026: chế biến, chế tạo 19,3" ((NSO-Sector $nov "chế biến, chế tạo") -eq 19.3)
$oct = "IIP tháng Mười ước tăng 1,2% so với tháng trước và tăng 15,0% so với cùng kỳ năm trước. Chỉ số sản xuất công nghiệp ngành chế biến, chế tạo tháng Mười tăng 15,7% so với cùng kỳ năm trước; ngành cung cấp nước, hoạt động quản lý và xử lý rác thải, nước thải tăng 7,8%; ngành sản xuất và phân phối điện tăng 15,7%; ngành khai khoáng tăng 4,9%. [1] Tốc độ tăng, giảm chỉ số IIP tháng Mười so với tháng trước của một số địa phương có quy mô công nghiệp lớn: Quảng Ngãi tăng 6,5%"
Check "10/2026: điện 15,7 (bản cũ lấy nhầm IIP chung 15,0)" ((NSO-Sector $oct "sản xuất và phân phối điện") -eq 15.7)
Check "10/2026: khai khoáng 4,9 (bản cũ lấy nhầm IIP chung 15,0)" ((NSO-Sector $oct "khai khoáng") -eq 4.9)
Check "10/2026: 'chế biến, chế tạo tháng Mười tăng' → 15,7" ((NSO-Sector $oct "chế biến, chế tạo") -eq 15.7)
$jan = "Chỉ số sản xuất công nghiệp (IIP) tháng 01/2026 ước giảm 0,2% so với tháng trước và tăng 21,5% so với cùng kỳ năm trước. Trong đó, ngành chế biến, chế tạo tăng 23,6% so với cùng kỳ năm trước; sản xuất và phân phối điện tăng 14,1%; cung cấp nước, hoạt động quản lý và xử lý rác thải, nước thải tăng 13,6%; ngành khai khoáng tăng 10,3%."
Check "01/2026: 'Trong đó' sau câu so với cùng kỳ: 23,6 / 14,1 / 10,3" (((NSO-Sector $jan "chế biến, chế tạo") -eq 23.6) -and ((NSO-Sector $jan "sản xuất và phân phối điện") -eq 14.1) -and ((NSO-Sector $jan "khai khoáng") -eq 10.3))
$mom = "So với tháng trước, ngành khai khoáng tăng 2,0%; ngành sản xuất và phân phối điện giảm 1,1%. So với cùng kỳ năm trước, IIP tăng 9,0%, trong đó ngành khai khoáng giảm 3,4%; ngành sản xuất và phân phối điện tăng 6,6%."
Check "bỏ câu so với tháng trước, lấy câu so với cùng kỳ (giảm mang dấu âm)" (((NSO-Sector $mom "khai khoáng") -eq -3.4) -and ((NSO-Sector $mom "sản xuất và phân phối điện") -eq 6.6))
Check "không có ngành thì để trống" ($null -eq (NSO-Sector $oct "thủy sản"))

# 3. Lạm phát cơ bản: bình quân từ đầu năm (avg) tách khỏi số của riêng tháng (month)
$c = NSO-Core (NSO-Plain $q2); Check "06/2026: bình quân 6 tháng 4,12, không có số của tháng" ($c.avg -eq 4.12 -and $null -eq $c.month) "$($c.avg) $($c.month)"
$c = NSO-Core $j24; Check "01/2024: số của tháng 2,72" ($c.month -eq 2.72) "$($c.avg) $($c.month)"
$c = NSO-Core $f23; Check "02/2023: bình quân 5,08 (có 'cao hơn mức CPI bình quân chung' phía sau)" ($c.avg -eq 5.08) "$($c.avg)"
$c = NSO-Core "Bình quân 7 tháng năm 2023, CPI tăng 3,12% so với cùng kỳ năm trước; lạm phát cơ bản tăng 4,65%, thấp hơn mức CPI bình quân chung so với cùng kỳ."
Check "07/2023: bình quân 4,65" ($c.avg -eq 4.65) "$($c.avg)"
$c = NSO-Core "Lạm phát cơ bản tháng Mười Một tăng 0,25% so với tháng trước, tăng 3,15% so với cùng kỳ năm trước. Bình quân 11 tháng, lạm phát cơ bản tăng 3,2% so với cùng kỳ năm trước."
Check "câu có cả so với tháng trước và so với cùng kỳ: lấy so với cùng kỳ" ($null -eq $c.month -or $c.month -eq 3.15) "$($c.month)"
Check "câu bình quân có 'so với cùng kỳ': 3,2" ($c.avg -eq 3.2) "$($c.avg)"
$c = NSO-Core "CPI tăng 0,2%."; Check "không có câu lạm phát cơ bản thì để trống" ($null -eq $c.avg -and $null -eq $c.month)

# Nguyên văn bài của Cục Thống kê, giữ nguyên dấu dạng tổ hợp ("Bì" = i + dấu huyền rời): phải chuẩn hóa trước khi tìm "bình quân"
$c07 = 'vàng và chỉ số giá đô la Mỹ – Chỉ số giá tiêu dùng (CPI) tháng 7/2023 tăng 0,45% so với tháng trước. So với tháng 12/2022, CPI tháng Bảy tăng 1,13% và so với cùng kỳ năm trước tăng 2,06%. Bình quân 7 tháng năm 2023, CPI tăng 3,12% so với cùng kỳ năm trước; lạm phát cơ bản tăng 4,65%. – Chỉ số giá vàng tháng 7/2023 giảm 0,03% so với tháng trước; tăng 3,27% so với tháng 12/2022; tăng 3,39% so với cùng kỳ năm tr'
Check "07/2023: văn bản dấu tổ hợp vẫn đọc được lạm phát cơ bản bình quân 4,65 (bản 2B đầu bỏ sót)" ((NSO-Core (NSO-Plain $c07)).avg -eq 4.65) "0"
$c12 = 'ỉ số giá vàng và chỉ số giá đô la Mỹ – Chỉ số giá tiêu dùng (CPI) tháng Mười Một tăng 0,45% so với tháng trước; tăng 3,28% so với tháng 12/2024; tăng 3,58% so với cùng kỳ năm trước. Bình quân mười một tháng năm 2025, CPI tăng 3,29% so với cùng kỳ năm trước; lạm phát cơ bản tăng 3,21%. – Chỉ số giá vàng tháng Mười Một tăng 1,9% so với tháng trước; tăng 64,44% so với cùng kỳ năm trước; tăng 66,74% so với tháng 1'
Check "11/2025: 'Bình quân mười một tháng năm 2025' → lạm phát cơ bản 3,21" ((NSO-Core (NSO-Plain $c12)).avg -eq 3.21)
Check "chuẩn hóa NFC: văn bản gốc chưa ở dạng dựng sẵn, sau NSO-Plain thì đã chuẩn" ((-not $c07.IsNormalized([Text.NormalizationForm]::FormC)) -and (NSO-Plain $c07).IsNormalized([Text.NormalizationForm]::FormC))
""
"Kết quả: $script:pass ca đạt, $script:fail ca sai"
if ($script:fail) { exit 1 }
