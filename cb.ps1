# Bộ ngắt nguồn (circuit breaker) theo máy chủ, dùng trong fetch-data.ps1. Kiểm thử: tests/cb.tests.ps1
# Trạng thái mỗi máy chủ: fail = số lần chạy liên tiếp hỏng hoàn toàn, kind = loại lỗi, until = tạm dừng tới (UTC, ISO),
#   ok = lần thành công gần nhất, err = lỗi gần nhất.
# Lùi dần theo loại lỗi (Giai đoạn 2A):
#   net  (mạng, hết giờ chờ, 5xx): hỏng 2 lần liên tiếp dừng 1 giờ, 3 lần 3 giờ, 4 lần 6 giờ, từ 5 lần 24 giờ
#   auth (401, 403: nguồn chặn máy chạy): từ 2 lần liên tiếp dừng 24 giờ
#   cfg  (404, 410: đổi đường dẫn): không dừng, báo lỗi cấu hình để sửa
# Trong thời gian dừng, mỗi lần chạy vẫn gửi đúng 1 yêu cầu thăm dò; thành công thì mở lại ngay trong lần chạy đó.

$CB_IC = [Globalization.CultureInfo]::InvariantCulture

function CB-Kind([string]$msg) {
  if ($msg -match '\b(401|403)\b|Forbidden|Unauthorized') { return "auth" }
  if ($msg -match '\b(404|410)\b|Not Found') { return "cfg" }
  "net"
}

function CB-PauseHours([string]$kind, [int]$fail) {
  if ($kind -eq "cfg") { return 0 }
  if ($kind -eq "auth") { if ($fail -ge 2) { return 24 } else { return 0 } }
  if ($fail -ge 5) { return 24 }
  switch ($fail) { 4 { return 6 } 3 { return 3 } 2 { return 1 } default { return 0 } }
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

function CB-New { @{ fail = 0; until = ""; ok = ""; err = ""; kind = "" } }

# Trạng thái đọc lại từ lần trước (PSCustomObject hoặc hashtable) → hashtable chuẩn
function CB-Load($p) {
  $h = CB-New
  if ($null -eq $p) { return $h }
  $h.fail = [int]$p.fail; $h.until = CB-Iso $p.until; $h.ok = CB-Iso $p.ok; $h.err = [string]$p.err; $h.kind = [string]$p.kind
  $h
}

# Có được gửi yêu cầu tới máy chủ không: open = bình thường; probe = đang dừng nhưng được gửi 1 yêu cầu thăm dò; closed = bỏ qua
function CB-Gate($hs, [datetime]$nowU, [bool]$probed) {
  if (-not $hs -or -not $hs.until) { return "open" }
  $u = [DateTimeOffset]::Parse($hs.until, $CB_IC).UtcDateTime
  if ($u -le $nowU) { return "open" }
  if ($probed) { return "closed" }
  "probe"
}

# Cập nhật sau một lần chạy: $ok = có ít nhất một yêu cầu thành công; $errMsg = lỗi cuối cùng
function CB-Update($hs, [bool]$ok, [string]$errMsg, [datetime]$nowU) {
  if (-not $hs) { $hs = CB-New }
  if ($ok) { return @{ fail = 0; until = ""; ok = $nowU.ToString("yyyy-MM-ddTHH:mm:ssZ", $CB_IC); err = ""; kind = "" } }
  $n = [int]$hs.fail + 1; $k = CB-Kind $errMsg; $hrs = CB-PauseHours $k $n
  $msg = [string]$errMsg; if ($msg.Length -gt 90) { $msg = $msg.Substring(0, 90) + "…" }
  @{ fail = $n; kind = $k; err = $msg; ok = [string]$hs.ok
     until = $(if ($hrs -gt 0) { $nowU.AddHours($hrs).ToString("yyyy-MM-ddTHH:mm:ssZ", $CB_IC) } else { "" }) }
}
