# Sàn niêm yết theo ngày hiệu lực, đợt chuyển sàn (bản PowerShell của exchange.js; dùng trong fetch-data.ps1, archive.ps1). Không gọi mạng.
# Lịch và danh sách mã: exchange-transfer.json. Kiểm thử: tests/exchange.tests.ps1
function Read-Transfers($path) {
  $j = [IO.File]::ReadAllText($path, [Text.Encoding]::UTF8) | ConvertFrom-Json; $by = @{}; $T = @($j.transfers)
  foreach ($t in $T) { foreach ($c in $t.codes) { $by[[string]$c] = $t } }
  @{ T = $T; by = $by }
}
# ngày trong JSON có thể bị PowerShell 7 đổi thành DateTime: luôn đưa về yyyy-MM-dd
function DayStr($x) { if ($x -is [datetime]) { return $x.ToString("yyyy-MM-dd", [Globalization.CultureInfo]::InvariantCulture) }; [string]$x }
function Test-Halted($X, [string]$code, [string]$date) { $t = $X.by[$code]; if (-not $t) { return $false }; foreach ($d in $t.halt) { if ((DayStr $d) -eq $date) { return $true } }; $false }
# sàn áp dụng từ sàn nguồn báo: @{ f; st } với st = "" | late (nguồn chưa đổi) | early (nguồn đổi trước ngày hiệu lực)
function Get-EffFloor($X, [string]$code, [string]$src, [string]$date) {
  $t = $X.by[$code]; if (-not $t) { return @{ f = $src; st = "" } }
  if ([string]::CompareOrdinal($date, (DayStr $t.first)) -ge 0) { if ($src -eq $t.from) { return @{ f = [string]$t.to; st = "late" } } }
  elseif ($src -eq $t.to) { return @{ f = [string]$t.from; st = "early" } }
  @{ f = $src; st = "" }
}
# ngày cuối của một chỉ số bị dừng; $null nếu chỉ số vẫn tính
function Get-IndexLast($X, [string]$sym) { foreach ($t in $X.T) { if ($t.idx -and $t.idx.PSObject.Properties[$sym]) { return (DayStr $t.idx.$sym.last) } }; $null }
# Danh sách mã của nguồn → danh sách dùng cho trang:
#   - mã xuất hiện ở hai sàn: giữ một dòng (dòng đúng sàn theo lịch, nếu không có thì dòng đầu)
#   - sàn theo lịch chính thức; srcFloor giữ sàn nguồn báo khi khác
#   - mã trong danh sách chuyển sàn mà nguồn chưa trả: giữ dòng của bản đã xuất bản (chỉ trong 30 ngày quanh ngày chuyển)
#   - mã khác biến mất khỏi nguồn: KHÔNG coi là đã hủy niêm yết. Chỉ bỏ khi nguồn nói rõ đã hủy ($delisted: mã → bằng chứng);
#     còn lại giữ dòng cũ, ghi ngày bắt đầu vắng (ms) để cổng dữ liệu cảnh báo
function Resolve-Stocks($X, $rows, $oldStocks, [string]$date, $delisted = @{}) {
  $log = @{ dup = @(); late = @(); early = @(); kept = @(); absent = @(); gone = @() }; $seen = [ordered]@{}
  foreach ($r in $rows) {
    $c = [string]$r.code; $e = Get-EffFloor $X $c ([string]$r.floor) $date
    $n = [pscustomobject]@{ code = $c; companyName = $r.companyName; shortName = $r.shortName; floor = $e.f; indexCode = $r.indexCode; srcFloor = $(if ($e.st) { [string]$r.floor } else { $null }); st = $e.st; ms = $null }
    if ($seen.Contains($c)) { $log.dup += $c; if ($seen[$c].st -and -not $e.st) { $seen[$c] = $n } } else { $seen[$c] = $n }
  }
  foreach ($n in $seen.Values) { if ($n.st -eq "late") { $log.late += $n.code } elseif ($n.st -eq "early") { $log.early += $n.code } }
  if ($oldStocks) {
    foreach ($o in $oldStocks) {
      $c = [string]$o.c; $t = $X.by[$c]; if (-not $c -or $seen.Contains($c)) { continue }
      $gap = if ($t) { ([datetime]$date - [datetime](DayStr $t.first)).TotalDays } else { 999 }; $inMove = $t -and $gap -ge -7 -and $gap -le 30
      if ($delisted[$c] -and -not $inMove) { $log.gone += $c; continue }
      $seen[$c] = [pscustomobject]@{ code = $c; companyName = $o.n; shortName = $o.n; floor = (Get-EffFloor $X $c ([string]$o.f) $date).f; indexCode = $o.x; srcFloor = $null; st = ""; ms = $(if ($o.ms) { DayStr $o.ms } else { $date }) }; if ($inMove) { $log.kept += $c } else { $log.absent += $c }
    }
  }
  @{ stocks = @($seen.Values); log = $log }
}
# Phiên mã tạm ngừng để chuyển sàn: khối lượng rỗng (không phải 0), giá giữ giá đóng cửa trước đó. Có khớp lệnh thật thì giữ nguyên.
function Set-Halt($X, [string]$code, $hist, $dates) {
  if (-not $hist -or -not $X.by[$code]) { return 0 }
  $n = 0; $hs = @($X.by[$code].halt | % { DayStr $_ })
  for ($i = 0; $i -lt $hist.v.Count; $i++) {
    if ($hs -contains $dates[[int]$hist.s + $i] -and -not ($hist.v[$i] -gt 0)) { $hist.v[$i] = $null; $n++ }
  }
  $n
}
# Chỉ số theo tuần: điểm cuối cùng trong tuần (chỉ số đã dừng thì các tuần sau rỗng); tuần nguồn không còn trả thì lấy bản đã xuất bản
function Get-WeekIndex($weekT, $t, $c, $oldT, $oldC) {
  $om = @{}; if ($oldT -and $oldC) { for ($i = 0; $i -lt [Math]::Min($oldT.Count, $oldC.Count); $i++) { $om[[long]$oldT[$i]] = $oldC[$i] } }
  $q = 0; $prev = [long]0
  $out = foreach ($w in $weekT) {
    $v = $null; while ($q -lt $t.Count -and [long]$t[$q] -le [long]$w) { if ([long]$t[$q] -gt $prev) { $v = $c[$q] }; $q++ }
    if ($null -eq $v) { $v = $om[[long]$w] }
    $prev = [long]$w; if ($null -eq $v) { $null } else { [math]::Round([double]$v, 2) }
  }
  , @($out)
}
