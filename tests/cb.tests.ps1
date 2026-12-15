# Kiểm thử bộ ngắt nguồn (cb.ps1) và chuẩn hóa ngày đọc lại từ JSON, không gọi mạng.
# Chạy: pwsh -NoProfile -File tests/cb.tests.ps1   (mã thoát 1 nếu có ca sai)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "..\cb.ps1")
$script:fail = 0; $script:pass = 0
function Check($name, $cond, $info = "") { if ($cond) { $script:pass++; "  đạt  $name" } else { $script:fail++; "  SAI  $name $info" } }
$T0 = [datetime]::SpecifyKind([datetime]"2026-12-15T02:00:00", [DateTimeKind]::Utc)
$H = { param($h) $T0.AddHours($h) }

# 1. Phân loại lỗi theo thông điệp thật đã gặp trên máy chạy GitHub
Check "403 Forbidden (IMF) là bị chặn" ((CB-Kind "Response status code does not indicate success: 403 (Forbidden). (curl mã 22)") -eq "auth")
Check "403 No server (NHNN) là bị chặn" ((CB-Kind "Response status code does not indicate success: 403 (No server). (curl mã 22)") -eq "auth")
Check "hết giờ chờ là lỗi mạng" ((CB-Kind "A task was canceled. (curl mã 28)") -eq "net")
Check "curl 92 (FRED) là lỗi mạng" ((CB-Kind "Operation canceled (curl mã 92)") -eq "net")
Check "503 là lỗi mạng/máy chủ" ((CB-Kind "Response status code does not indicate success: 503 (Service Unavailable).") -eq "net")
Check "404 là lỗi cấu hình" ((CB-Kind "Response status code does not indicate success: 404 (Not Found).") -eq "cfg")

# 2. Lùi dần: lỗi mạng 1 → 0 giờ, 2 → 1, 3 → 3, 4 → 6, 5 → 24, 9 → 24
$hs = CB-New; $exp = @(0, 1, 3, 6, 24, 24, 24, 24, 24); $got = @()
for ($i = 0; $i -lt 9; $i++) { $hs = CB-Update $hs $false "A task was canceled. (curl mã 28)" $T0; $got += $(if ($hs.until) { ([DateTimeOffset]::Parse($hs.until).UtcDateTime - $T0).TotalHours } else { 0 }) }
Check "lỗi mạng lùi dần 0-1-3-6-24 giờ" (($got -join ",") -eq ($exp -join ",")) ($got -join ",")
$hs = CB-New; $got = @()
for ($i = 0; $i -lt 3; $i++) { $hs = CB-Update $hs $false "403 (Forbidden)" $T0; $got += $(if ($hs.until) { ([DateTimeOffset]::Parse($hs.until).UtcDateTime - $T0).TotalHours } else { 0 }) }
Check "bị chặn 403: lần 2 dừng 24 giờ" (($got -join ",") -eq "0,24,24") ($got -join ",")
$hs = CB-New; for ($i = 0; $i -lt 6; $i++) { $hs = CB-Update $hs $false "404 (Not Found)" $T0 }
Check "404 không tạm dừng, ghi loại cfg" (-not $hs.until -and $hs.kind -eq "cfg" -and $hs.fail -eq 6)

# 3. Cổng: đang dừng thì chỉ cho 1 yêu cầu thăm dò mỗi lần chạy; hết hạn thì mở
$hs = @{ fail = 3; until = (& $H 3).ToString("yyyy-MM-ddTHH:mm:ssZ"); ok = ""; err = "x"; kind = "net" }
Check "đang dừng, chưa thăm dò: cho thăm dò" ((CB-Gate $hs (& $H 1) $false) -eq "probe")
Check "đang dừng, đã thăm dò trong lần chạy: đóng" ((CB-Gate $hs (& $H 1) $true) -eq "closed")
Check "quá hạn dừng: mở" ((CB-Gate $hs (& $H 4) $false) -eq "open")
Check "không dừng: mở" ((CB-Gate (CB-New) $T0 $false) -eq "open")

# 4. Hồi phục: thăm dò thành công thì về trạng thái bình thường ngay
$hs = CB-Update $hs $true "" (& $H 1)
Check "thăm dò thành công: fail 0, hết dừng, ghi lần thành công" ($hs.fail -eq 0 -and -not $hs.until -and $hs.ok -eq "2026-12-15T03:00:00Z")
# Mô phỏng 1 nguồn hỏng 4 lần chạy (mỗi giờ một lần) rồi hồi phục: mở lại ở đúng lần chạy đầu tiên sau khi hồi phục
$hs = CB-New; $reopened = $null; $sent = 0
for ($r = 0; $r -lt 12; $r++) {
  $now = & $H $r; $up = $r -ge 6; $probed = $false; $okRun = $false; $err = ""
  for ($q = 0; $q -lt 3; $q++) {   # mỗi lần chạy gọi 3 yêu cầu tới nguồn
    $g = CB-Gate $hs $now $probed; if ($g -eq "closed") { break }
    if ($g -eq "probe") { $probed = $true }
    $sent++
    if ($up) { $okRun = $true; if ($g -eq "probe") { $hs.until = "" } } else { $err = "A task was canceled. (curl mã 28)"; break }
  }
  $hs = CB-Update $hs $okRun $err $now
  if ($up -and $okRun -and $null -eq $reopened) { $reopened = $r }
}
Check "mở lại ngay lần chạy đầu tiên sau khi nguồn hồi phục (lần 6)" ($reopened -eq 6) "mở lại ở lần $reopened"
Check "khi đang dừng chỉ gửi yêu cầu thăm dò (không dội nguồn)" ($sent -le 6 + 6 * 3) "đã gửi $sent"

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
