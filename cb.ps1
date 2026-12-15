# Bộ ngắt nguồn (circuit breaker) theo máy chủ, dùng trong fetch-data.ps1. Kiểm thử: tests/cb.tests.ps1
# Trạng thái mỗi máy chủ: fail = số đợt hỏng liên tiếp, cls = loại lỗi chi tiết, kind = nhóm hiển thị (auth/cfg/net),
#   nextTry = thời điểm sớm nhất được thử lại (UTC, ISO; "until" giữ cùng giá trị cho các chỗ đọc của Giai đoạn 2A),
#   ok = lần thành công gần nhất, err = lỗi gần nhất.
# Giai đoạn 2B:
#   - Chỉ thử lại khi đã tới nextTry. Trong thời gian tạm dừng không gửi yêu cầu nào (không thăm dò), nên nhiều workflow
#     chạy liên tiếp không làm tăng cấp độ tạm dừng: một đợt hỏng chỉ được tính khi lần thử đó được phép.
#   - Tới nextTry: yêu cầu đầu tiên là lần thử (trial); thử hỏng thì ngừng máy chủ đó trong cả lần chạy.
#   - Xử lý riêng từng loại lỗi (số giờ tạm dừng sau đợt hỏng thứ 1, 2, 3, ...):
#       timeout, lỗi mạng, 5xx : 0,5 - 1 - 3 - 6 - 24
#       429 (quá giới hạn)     : theo Retry-After của nguồn nếu có (tối thiểu 15 phút), không có thì 1 - 3 - 6 - 24
#       401, 403 (từ chối)     : 24 - 72 - 168 (7 ngày): không thăm dò liên tục nguồn đã từ chối truy cập
#       404, 410 (sai đường dẫn): 24 - 168, báo lỗi cấu hình để sửa

$CB_IC = [Globalization.CultureInfo]::InvariantCulture

# Loại lỗi chi tiết từ thông điệp lỗi (HttpClient, curl)
function CB-Class([string]$msg) {
  if ($msg -match '\b401\b|Unauthorized') { return "401" }
  if ($msg -match '\b403\b|Forbidden|No server') { return "403" }
  if ($msg -match '\b(404|410)\b|Not Found|\bGone\b') { return "404" }
  if ($msg -match '\b429\b|Too Many Requests') { return "429" }
  if ($msg -match '\b5\d\d\b|Service Unavailable|Bad Gateway|Internal Server Error|Gateway Time-?out') { return "5xx" }
  if ($msg -match 'task was canceled|timed? ?out|Timeout|curl mã 28') { return "timeout" }
  "net"
}
# Nhóm hiển thị (như Giai đoạn 2A): auth = bị chặn, cfg = sai đường dẫn, net = mạng, máy chủ, giới hạn truy cập
function CB-Kind([string]$msg) { switch (CB-Class $msg) { "401" { "auth" } "403" { "auth" } "404" { "cfg" } default { "net" } } }

# Số giờ tạm dừng sau đợt hỏng thứ $n của loại lỗi $cls; $ra = Retry-After (giây) nếu nguồn gửi
function CB-Pause([string]$cls, [int]$n, $ra = $null) {
  if ($n -lt 1) { return 0 }
  $pick = { param($a) $a[[Math]::Min($n, $a.Count) - 1] }
  switch ($cls) {
    "401" { return (& $pick @(24, 72, 168)) }
    "403" { return (& $pick @(24, 72, 168)) }
    "404" { return (& $pick @(24, 168)) }
    "429" { if ($null -ne $ra -and [double]$ra -gt 0) { return [Math]::Max(0.25, [double]$ra / 3600) }; return (& $pick @(1, 3, 6, 24)) }
    default { return (& $pick @(0.5, 1, 3, 6, 24)) }
  }
}
# Chuẩn hóa thời điểm về chuỗi: ConvertFrom-Json của PowerShell tự đổi chuỗi ISO thành DateTime, ghi lại bằng [string]
# sẽ ra định dạng Mỹ (12/15/2026 07:41:30). Hàm này đưa về "yyyy-MM-ddTHH:mm:ssZ" (UTC); chuỗi rỗng giữ rỗng.
function CB-Iso($x) {
  if ($null -eq $x -or "$x" -eq "") { return "" }
  if ($x -is [datetime]) {
    $d = if ($x.Kind -eq [DateTimeKind]::Unspecified) { [datetime]::SpecifyKind($x, [DateTimeKind]::Utc) } else { $x.ToUniversalTime() }
    return $d.ToString("yyyy-MM-ddTHH:mm:ssZ", $CB_IC)
  }
  $s = [string]$x; $o = [DateTimeOffset]::MinValue
  $st = [Globalization.DateTimeStyles]::AssumeUniversal
  if ([DateTimeOffset]::TryParse($s, $CB_IC, $st, [ref]$o)) { return $o.UtcDateTime.ToString("yyyy-MM-ddTHH:mm:ssZ", $CB_IC) }
  if ([DateTimeOffset]::TryParse($s, [Globalization.CultureInfo]::GetCultureInfo("en-US"), $st, [ref]$o)) { return $o.UtcDateTime.ToString("yyyy-MM-ddTHH:mm:ssZ", $CB_IC) }
  ""
}

# Đưa mọi DateTime trong dữ liệu đọc lại (macro.json của lần trước) về chuỗi như lúc ghi:
# nửa đêm không múi giờ → "yyyy-MM-dd"; có múi giờ → "yyyy-MM-ddTHH:mm:ssZ"; có giờ nhưng không múi giờ → "yyyy-MM-ddTHH:mm:ss"
function Norm-Dates($x) {
  if ($null -eq $x) { return $null }
  if ($x -is [datetime]) {
    if ($x.Kind -eq [DateTimeKind]::Unspecified) { if ($x.TimeOfDay.Ticks -eq 0) { return $x.ToString("yyyy-MM-dd", $CB_IC) }; return $x.ToString("yyyy-MM-ddTHH:mm:ss", $CB_IC) }
    return $x.ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ", $CB_IC)
  }
  if ($x -is [string]) { if ($x -match '^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?(\.\d+)?(Z|[+-]\d\d:\d\d)$') { return CB-Iso $x }; return $x }
  if ($x -is [ValueType]) { return $x }
  if ($x -is [System.Collections.IDictionary]) { $o = [ordered]@{}; foreach ($k in @($x.Keys)) { $o[$k] = Norm-Dates $x[$k] }; return $o }
  if ($x -is [System.Management.Automation.PSCustomObject]) { $o = [ordered]@{}; foreach ($p in $x.PSObject.Properties) { $o[$p.Name] = Norm-Dates $p.Value }; return [pscustomobject]$o }
  if ($x -is [System.Collections.IEnumerable]) { $a = @(); foreach ($e in $x) { $a += , (Norm-Dates $e) }; return , $a }
  $x
}

function CB-New { @{ fail = 0; until = ""; nextTry = ""; ok = ""; err = ""; kind = ""; cls = "" } }

# Trạng thái đọc lại từ lần trước (PSCustomObject hoặc hashtable) → hashtable chuẩn (trạng thái của 2A chỉ có until: dùng làm nextTry)
function CB-Load($p) {
  $h = CB-New
  if ($null -eq $p) { return $h }
  $h.fail = [int]$p.fail; $h.ok = CB-Iso $p.ok; $h.err = [string]$p.err; $h.kind = [string]$p.kind; $h.cls = [string]$p.cls
  $h.nextTry = CB-Iso $(if ($p.nextTry) { $p.nextTry } else { $p.until }); $h.until = $h.nextTry
  if (-not $h.cls -and $h.fail -gt 0) { $h.cls = CB-Class $h.err }
  $h
}

# Có được gửi yêu cầu tới máy chủ không: open = bình thường; trial = đã tới nextTry sau đợt hỏng (yêu cầu đầu là lần thử);
# closed = chưa tới nextTry, không gửi gì
function CB-Gate($hs, [datetime]$nowU) {
  if (-not $hs) { return "open" }
  if ($hs.nextTry -and [DateTimeOffset]::Parse($hs.nextTry, $CB_IC).UtcDateTime -gt $nowU) { return "closed" }
  if ([int]$hs.fail -gt 0) { return "trial" }
  "open"
}

# Cập nhật sau một lần chạy CÓ gửi yêu cầu (máy chủ bị closed thì không gọi): $ok = có ít nhất một yêu cầu thành công;
# $errMsg = lỗi cuối cùng; $ra = Retry-After (giây) nếu có
function CB-Update($hs, [bool]$ok, [string]$errMsg, [datetime]$nowU, $ra = $null) {
  if (-not $hs) { $hs = CB-New }
  if ($ok) { return @{ fail = 0; until = ""; nextTry = ""; ok = $nowU.ToString("yyyy-MM-ddTHH:mm:ssZ", $CB_IC); err = ""; kind = ""; cls = "" } }
  $n = [int]$hs.fail + 1; $c = CB-Class $errMsg; $hrs = CB-Pause $c $n $ra
  $msg = [string]$errMsg; if ($msg.Length -gt 90) { $msg = $msg.Substring(0, 90) + "…" }
  $nt = $nowU.AddSeconds([Math]::Round($hrs * 3600)).ToString("yyyy-MM-ddTHH:mm:ssZ", $CB_IC)
  @{ fail = $n; cls = $c; kind = (CB-Kind $errMsg); err = $msg; ok = [string]$hs.ok; nextTry = $nt; until = $nt }
}
