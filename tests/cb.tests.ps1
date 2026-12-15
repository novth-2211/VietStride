# Kiểm thử bộ ngắt nguồn (cb.ps1) và chuẩn hóa ngày đọc lại từ JSON, không gọi mạng.
# Chạy: pwsh -NoProfile -File tests/cb.tests.ps1   (mã thoát 1 nếu có ca sai)
# Giai đoạn 2B đổi chính sách tạm dừng (chỉ thử lại theo nextTry, không thăm dò khi đang dừng, xử lý riêng 401/403/404/429/5xx/timeout):
# các ca ghi "[2B]" thay cho ca cùng chủ đề của 2A (2A: lùi 0-1-3-6-24, 403 dừng từ lần 2, 404 không dừng, thăm dò 1 yêu cầu mỗi lần chạy).
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "..\cb.ps1")
$script:fail = 0; $script:pass = 0
function Check($name, $cond, $info = "") { if ($cond) { $script:pass++; "  đạt  $name" } else { $script:fail++; "  SAI  $name $info" } }
$T0 = [datetime]::SpecifyKind([datetime]"2026-12-15T02:00:00", [DateTimeKind]::Utc)
$H = { param($h) $T0.AddHours($h) }
$hrs = { param($hs, $now) if ($hs.nextTry) { ([DateTimeOffset]::Parse($hs.nextTry).UtcDateTime - $now).TotalHours } else { 0 } }

# 1. Phân loại lỗi theo thông điệp thật đã gặp trên máy chạy GitHub (nhóm hiển thị, như 2A)
Check "403 Forbidden (IMF) là bị chặn" ((CB-Kind "Response status code does not indicate success: 403 (Forbidden). (curl mã 22)") -eq "auth")
Check "403 No server (NHNN) là bị chặn" ((CB-Kind "Response status code does not indicate success: 403 (No server). (curl mã 22)") -eq "auth")
Check "hết giờ chờ là lỗi mạng" ((CB-Kind "A task was canceled. (curl mã 28)") -eq "net")
Check "curl 92 (FRED) là lỗi mạng" ((CB-Kind "Operation canceled (curl mã 92)") -eq "net")
Check "503 là lỗi mạng/máy chủ" ((CB-Kind "Response status code does not indicate success: 503 (Service Unavailable).") -eq "net")
Check "404 là lỗi cấu hình" ((CB-Kind "Response status code does not indicate success: 404 (Not Found).") -eq "cfg")
# [2B] loại lỗi chi tiết
$cls = @("HTTP 401 (Unauthorized)", "Response status code does not indicate success: 403 (No server).", "HTTP 404 (Not Found)", "HTTP 429 (Too Many Requests)",
  "Response status code does not indicate success: 503 (Service Unavailable).", "A task was canceled. (curl mã 28)", "Operation canceled (curl mã 92)") | % { CB-Class $_ }
Check "[2B] phân biệt 401, 403, 404, 429, 5xx, timeout, mạng" (($cls -join ",") -eq "401,403,404,429,5xx,timeout,net") ($cls -join ",")

# 2. [2B] Lùi dần theo loại lỗi, mỗi đợt hỏng tính khi lần thử được phép (thời điểm thử = nextTry của đợt trước)
$seq = { param($msg, $k, $ra) $hs = CB-New; $now = $T0; $got = @(); for ($i = 0; $i -lt $k; $i++) { $hs = CB-Update $hs $false $msg $now $ra; $h = & $hrs $hs $now; $got += $h; $now = $now.AddHours($h) }; $got -join "," }
Check "[2B] timeout lùi 0,5-1-3-6-24" ((& $seq "A task was canceled. (curl mã 28)" 6) -eq "0.5,1,3,6,24,24") (& $seq "A task was canceled. (curl mã 28)" 6)
Check "[2B] 5xx lùi như lỗi mạng" ((& $seq "HTTP 502 (Bad Gateway)" 3) -eq "0.5,1,3")
Check "[2B] 403 dừng 24-72-168 giờ ngay từ lần đầu" ((& $seq "403 (Forbidden)" 4) -eq "24,72,168,168") (& $seq "403 (Forbidden)" 4)
Check "[2B] 401 như 403" ((& $seq "HTTP 401 (Unauthorized)" 2) -eq "24,72")
Check "[2B] 404 dừng 24 rồi 168 giờ, ghi loại cfg" ((& $seq "404 (Not Found)" 3) -eq "24,168,168" -and (CB-Update (CB-New) $false "404 (Not Found)" $T0).kind -eq "cfg")
Check "[2B] 429 theo Retry-After của nguồn" ((& $seq "HTTP 429 (Too Many Requests)" 1 7200) -eq "2")
Check "[2B] 429 không có Retry-After: 1-3 giờ" ((& $seq "HTTP 429 (Too Many Requests)" 2 $null) -eq "1,3")

# 3. [2B] Cổng: chưa tới nextTry thì không gửi gì; tới nextTry thì lần đầu là lần thử
$hs = @{ fail = 3; nextTry = (& $H 3).ToString("yyyy-MM-ddTHH:mm:ssZ"); until = ""; ok = ""; err = "x"; kind = "net"; cls = "timeout" }
Check "[2B] đang dừng: đóng, không thăm dò" ((CB-Gate $hs (& $H 1)) -eq "closed")
Check "[2B] tới nextTry sau đợt hỏng: lần thử" ((CB-Gate $hs (& $H 4)) -eq "trial")
Check "không dừng: mở" ((CB-Gate (CB-New) $T0) -eq "open")
Check "[2B] trạng thái 2A (chỉ có until) đọc lại thành nextTry" ((CB-Load ([pscustomobject]@{ fail = 4; until = "2026-12-16T03:06:57Z"; err = "403 (Forbidden)"; kind = "auth" })).nextTry -eq "2026-12-16T03:06:57Z")

# 4. Hồi phục
$hs = CB-Update $hs $true "" (& $H 1)
Check "thăm dò thành công: fail 0, hết dừng, ghi lần thành công" ($hs.fail -eq 0 -and -not $hs.until -and $hs.ok -eq "2026-12-15T03:00:00Z")
# [2B] Nhiều workflow chạy liên tiếp (mỗi 10 phút trong 3 giờ) khi nguồn từ chối 403: không tăng cấp, chỉ 1 yêu cầu
$hs = CB-New; $sent = 0
for ($r = 0; $r -lt 18; $r++) { $now = $T0.AddMinutes(10 * $r); if ((CB-Gate $hs $now) -eq "closed") { continue }; $sent++; $hs = CB-Update $hs $false "403 (Forbidden)" $now }
Check "[2B] 18 lần chạy liên tiếp với nguồn 403: gửi 1 yêu cầu, vẫn ở đợt 1 (24 giờ)" ($sent -eq 1 -and $hs.fail -eq 1) "gửi $sent, đợt $($hs.fail)"
# [2B] Mô phỏng nguồn timeout 5 giờ đầu rồi hồi phục, chạy mỗi giờ: chỉ thử theo nextTry, mở lại ở lần thử đầu tiên sau khi hồi phục
$hs = CB-New; $reopened = $null; $sent = 0; $tries = @()
for ($r = 0; $r -lt 16; $r++) {
  $now = & $H $r; $up = $r -ge 6; $g = CB-Gate $hs $now
  if ($g -eq "closed") { continue }
  $sent++; $tries += $r
  if ($up) { $hs = CB-Update $hs $true "" $now; if ($null -eq $reopened) { $reopened = $r } } else { $hs = CB-Update $hs $false "A task was canceled. (curl mã 28)" $now }
}
Check "[2B] chỉ thử lại theo nextTry (lần 0, 1, 2, 5, 11) và mở lại ở lần thử đầu tiên sau khi hồi phục" (($tries -join ",") -eq "0,1,2,5,11,12,13,14,15" -and $reopened -eq 11) "thử ở $($tries -join ','), mở lại ở $reopened"

# 5. Ngày đọc lại từ JSON: không ra định dạng Mỹ
$j = '{"updated":"2026-12-14T09:36:16+00:00","d":"2026-12-03","t":"2026-12-03T08:00:00","u":"2026-12-15T07:41:30Z","a":[["2026-12-10",4.14]],"h":{"x":{"until":"2026-12-15T07:41:30Z"}}}' | ConvertFrom-Json
$n = Norm-Dates $j
Check "ngày không giờ giữ yyyy-MM-dd" ($n.d -eq "2026-12-03") "$($n.d)"
Check "giờ có múi giờ về UTC Z" ($n.updated -eq "2026-12-14T09:36:16Z" -and $n.u -eq "2026-12-15T07:41:30Z") "$($n.updated) $($n.u)"
Check "giờ không múi giờ giữ nguyên" ($n.t -eq "2026-12-03T08:00:00") "$($n.t)"
Check "mảng [ngày, số] giữ ngày dạng chuỗi" ($n.a[0][0] -eq "2026-12-10" -and $n.a[0][1] -eq 4.14) "$($n.a[0] -join ' ')"
Check "chuỗi định dạng Mỹ đã lỡ ghi (12/15/2026 07:41:30) đọc lại đúng" ((CB-Iso "12/15/2026 07:41:30") -eq "2026-12-15T07:41:30Z") (CB-Iso "12/15/2026 07:41:30")
Check "trạng thái nguồn đọc lại giữ ISO" ((CB-Load $n.h.x).until -eq "2026-12-15T07:41:30Z")

""
"Kết quả: $script:pass ca đạt, $script:fail ca sai"
if ($script:fail) { exit 1 }
