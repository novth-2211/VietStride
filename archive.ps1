# Kho dữ liệu theo thời điểm (giai đoạn 1 trong docs/ke-hoach-nang-cap.md), ghi vào data/a/ và xuất bản cùng trang.
# Mỗi lần chạy: chép lại kho của lần xuất bản trước từ trang, chỉ tải thêm phần mới, ghi nhận mọi chỗ nguồn sửa số liệu cũ.
# Lần đầu (trang chưa có kho) thì nạp lùi toàn bộ.
#   a/manifest.json          : danh sách tệp, ngày dữ liệu cuối, thời điểm nạp lùi, nhật ký 60 lần chạy gần nhất
#   a/p/<năm>-<chữ cái>.json : theo ngày: giá gốc o,h,l,c; giá đóng cửa điều chỉnh ac của nguồn (giá điều chỉnh = giá gốc × ac/c); KL khớp lệnh v;
#                              KL thỏa thuận pv; giá trị khớp lệnh val (triệu đồng); P/E, P/B. seen = thời điểm hệ thống ghi nhận từng phiên
#   a/w/<năm>-<chữ cái>.json : nến tuần (w) và tháng (m) theo giá điều chỉnh, tính từ dữ liệu ngày ở trên
#   a/mk.json                : hàng hóa, tỷ giá, chỉ số USD, lợi suất Mỹ 10 năm, lãi suất Fed theo ngày (cộng dồn)
#   a/q.json                 : chỉ số tài chính theo quý (cộng dồn, không cắt ở 20 quý) và thời điểm hệ thống thấy từng quý
#   a/ev.json                : sự kiện doanh nghiệp (cổ tức, phát hành, chốt quyền) có ngày công bố, ngày hiệu lực
#   a/recs.json              : khuyến nghị và giá mục tiêu từng CTCK từ 2019
#   a/disc/<năm-tháng>.json  : công bố thông tin chính thức (HOSE, HNX, UPCoM) có giờ công bố và tệp gốc, từ 01/2024
#   a/fspub.json             : thời điểm công bố BCTC thực tế của từng quý
#   a/floor.json             : lịch sử sàn của từng mã theo ngày hiệu lực (h) và sàn mới nhất (cur); chỉ ghi thêm, không sửa sàn của ngày cũ
#   a/ix.json                : VN-Index theo ngày (giá mở, đóng cửa), cộng dồn, làm chuẩn so sánh khi kiểm định
#   a/adj.json               : các lần nguồn điều chỉnh lại giá quá khứ (chia cổ tức, phát hành thêm)
#   a/rev/<năm>.json         : các lần nguồn sửa số liệu đã lưu [thời điểm phát hiện, loại, mã, trường, ngày dữ liệu, cũ, mới]
# Thời điểm ghi theo giờ UTC dạng "yyyy-MM-dd HH:mmZ". Không tự tạo số liệu: nguồn không có thì để trống.
# Thử trên máy với vài mã: $env:SITE_URL="http://localhost:8766"; ./archive.ps1 -Codes HPG,FPT,VCB
param([string]$Codes = "", [switch]$CopyOnly)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
$IC = [Globalization.CultureInfo]::InvariantCulture
$http = New-Object System.Net.Http.HttpClient
$http.Timeout = [TimeSpan]::FromSeconds(90)
$http.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36")
$VN = "https://api-finfo.vndirect.com.vn/v4"
$site = if ($env:SITE_URL) { $env:SITE_URL.TrimEnd('/') } else { "https://vietstride.pages.dev" }
# data/a/fc, sig, bt chỉ mở cho tài khoản đã đăng nhập: máy chạy gửi khóa ALERT_TOKEN, chỉ tới trang của mình (xem lib/auth.js)
$siteHttp = New-Object System.Net.Http.HttpClient
$siteHttp.Timeout = [TimeSpan]::FromSeconds(90)
$siteHttp.DefaultRequestHeaders.UserAgent.ParseAdd("VietStride-archive")
if ($env:ALERT_TOKEN -and $site -notmatch "^https://([a-z0-9-]+\.)?vietstride\.pages\.dev$") { throw "SITE_URL không phải trang VietStride: không gửi ALERT_TOKEN" }
if ($env:ALERT_TOKEN) { $siteHttp.DefaultRequestHeaders.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", $env:ALERT_TOKEN) }
# Đổi khóa: Cloudflare chỉ dùng khóa mới từ lần xuất bản sau, nên lần xuất bản đầu tiên phải đọc kho bằng khóa cũ.
# Đặt tạm secret ALERT_TOKEN_OLD = khóa cũ; trang từ chối khóa mới (401) thì dùng khóa cũ. Xuất bản xong thì xóa secret đó.
if ($env:ALERT_TOKEN -and $env:ALERT_TOKEN_OLD) {
  $probe = $siteHttp.GetAsync("$site/data/a/fc/idx.json?r=$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())").GetAwaiter().GetResult()
  if ([int]$probe.StatusCode -eq 401 -or [int]$probe.StatusCode -eq 403) {
    $siteHttp.DefaultRequestHeaders.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", $env:ALERT_TOKEN_OLD)
    "Trang chưa nhận khóa mới (mã $([int]$probe.StatusCode)): đọc kho bằng khóa cũ ALERT_TOKEN_OLD cho lần xuất bản này"
  } else { "Trang đã nhận khóa mới: có thể xóa secret ALERT_TOKEN_OLD" }
}
$outDir = Join-Path $PSScriptRoot "data/a"
$enc = New-Object Text.UTF8Encoding $false
$runAt = [DateTime]::UtcNow.ToString("yyyy-MM-dd HH:mm", $IC) + "Z"
$vnNow = [DateTime]::UtcNow.AddHours(7)
$today = $vnNow.ToString("yyyy-MM-dd", $IC)
$only = @($Codes -split '[,\s]+' | ? { $_ } | % { $_.Trim().ToUpper() })
$sw = [Diagnostics.Stopwatch]::StartNew()
. (Join-Path $PSScriptRoot "exchange.ps1")
$XF = Read-Transfers (Join-Path $PSScriptRoot "exchange-transfer.json")
function Log($s) { "[{0,4}s] {1}" -f [int]$sw.Elapsed.TotalSeconds, $s }

# ---------- JSON: đọc ra bảng băm (nhanh, không đổi kiểu ngày), ghi bằng tay để kết quả ổn định ----------
if ($PSVersionTable.PSVersion.Major -ge 6) {
  function FromJson([string]$t) { return , (ConvertFrom-Json -InputObject $t -AsHashtable -Depth 100) }
} else {
  Add-Type -AssemblyName System.Web.Extensions
  $jss = New-Object System.Web.Script.Serialization.JavaScriptSerializer
  $jss.MaxJsonLength = [int]::MaxValue; $jss.RecursionLimit = 1000
  function FromJson([string]$t) { return , ($jss.DeserializeObject($t)) }
}
function Esc([string]$s) { '"' + [regex]::Replace($s, '[\x00-\x1f]', ' ').Replace('\', '\\').Replace('"', '\"') + '"' }
function W($sb, $x) {
  if ($null -eq $x) { [void]$sb.Append('null'); return }
  if ($x -is [string]) { [void]$sb.Append((Esc $x)); return }
  if ($x -is [datetime]) { [void]$sb.Append((Esc ($x.ToUniversalTime().ToString("yyyy-MM-dd HH:mm", $IC) + "Z"))); return }
  if ($x -is [bool]) { [void]$sb.Append($(if ($x) { 'true' } else { 'false' })); return }
  if ($x -is [Nullable[double][]] -or $x -is [double[]]) {
    [void]$sb.Append('['); $f = $true
    foreach ($v in $x) { if (-not $f) { [void]$sb.Append(',') }; $f = $false; if ($null -eq $v) { [void]$sb.Append('null') } else { [void]$sb.Append($v.ToString('R', $IC)) } }
    [void]$sb.Append(']'); return
  }
  if ($x -is [Collections.IDictionary]) {
    [void]$sb.Append('{'); $f = $true
    foreach ($k in $x.Keys) { if (-not $f) { [void]$sb.Append(',') }; $f = $false; [void]$sb.Append((Esc ([string]$k))).Append(':'); W $sb $x[$k] }
    [void]$sb.Append('}'); return
  }
  if ($x -is [Collections.IEnumerable]) {
    [void]$sb.Append('['); $f = $true
    foreach ($v in $x) { if (-not $f) { [void]$sb.Append(',') }; $f = $false; W $sb $v }
    [void]$sb.Append(']'); return
  }
  $d = [double]$x
  if ([double]::IsNaN($d) -or [double]::IsInfinity($d)) { [void]$sb.Append('null') } else { [void]$sb.Append($d.ToString('R', $IC)) }
}
function SaveA($rel, $obj) {
  $sb = New-Object Text.StringBuilder; W $sb $obj
  $p = Join-Path $outDir $rel; New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null
  [IO.File]::WriteAllText($p, $sb.ToString(), $enc)
}
function ReadA($rel) { $p = Join-Path $outDir $rel; if (Test-Path $p) { return , (FromJson ([IO.File]::ReadAllText($p, $enc))) }; $null }
function NewArr([int]$n) { return , ([Nullable[double][]]::new($n)) }
# sắp xếp các dòng (mảng) theo khóa chuỗi, không qua pipeline để mảng không bị trải phẳng
function SortRows($rows, [scriptblock]$key) {
  $L = New-Object System.Collections.Generic.List[object]; $K = New-Object System.Collections.Generic.List[string]
  foreach ($r in $rows) { $L.Add($r); $K.Add([string](& $key $r)) }
  $ka = $K.ToArray(); $va = $L.ToArray(); [Array]::Sort($ka, $va, [StringComparer]::Ordinal)
  return , $va
}
function Num($x) { if ($null -eq $x -or $x -is [string]) { return $null }; $d = [double]$x; if ([double]::IsNaN($d) -or [double]::IsInfinity($d)) { return $null }; $d }
function Rn($x, [int]$n) { $d = Num $x; if ($null -eq $d) { return $null }; [Math]::Round($d, $n) }
function Sg($x, [int]$n) { $d = Num $x; if ($null -eq $d) { return $null }; if ($d -eq 0) { return 0.0 }; [double]::Parse($d.ToString("G$n", $IC), $IC) }
function Str($x) { if ($null -eq $x) { return $null }; if ($x -is [datetime]) { return $x.ToString("yyyy-MM-dd", $IC) }; [string]$x }
function DateOf([string]$s) { [datetime]::ParseExact($s.Substring(0, 10), "yyyy-MM-dd", $IC) }
function Iso([datetime]$d) { $d.ToString("yyyy-MM-dd", $IC) }

# ---------- tải song song, thử lại 3 lần ----------
function Get-Many($urls, $par = 12) {
  $out = @{}; $todo = @($urls | Select-Object -Unique)
  for ($try = 0; $try -lt 3 -and $todo.Count; $try++) {
    if ($try) { Start-Sleep -Seconds (4 * $try) }
    for ($b = 0; $b -lt $todo.Count; $b += $par) {
      $batch = @($todo[$b..([Math]::Min($b + $par - 1, $todo.Count - 1))])
      $tasks = @{}; foreach ($u in $batch) { $tasks[$u] = $(if ($u.StartsWith("$site/")) { $siteHttp } else { $http }).GetStringAsync($u) }
      foreach ($u in $batch) { try { $out[$u] = $tasks[$u].GetAwaiter().GetResult() } catch { } }
    }
    $todo = @($todo | ? { -not $out.ContainsKey($_) })
  }
  $out
}
function Get-One($url) { $r = Get-Many @($url) 1; if (-not $r.ContainsKey($url)) { throw "Không tải được $url" }; return , (FromJson $r[$url]) }
# Tệp của kho trên trang: trả $null nếu chưa có (Pages trả trang HTML cho đường dẫn lạ); lỗi mạng thì ném lỗi để không ghi đè kho
function Get-Site($rel) {
  for ($t = 0; $t -lt 4; $t++) {
    if ($t) { Start-Sleep -Seconds (5 * $t) }
    try { $r = $siteHttp.GetAsync("$site/data/a/$($rel)?r=$([uri]::EscapeDataString($runAt))").GetAwaiter().GetResult() } catch { continue }
    if ([int]$r.StatusCode -eq 404) { return $null }
    if (-not $r.IsSuccessStatusCode) { continue }
    $s = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    if ($s.TrimStart().StartsWith("<")) { return $null }
    return $s
  }
  throw "Không đọc được $rel từ $site, dừng để không ghi đè kho đã có"
}

# ---------- 0. chép lại kho của lần xuất bản trước ----------
New-Item -ItemType Directory -Force $outDir | Out-Null
Get-ChildItem $outDir -Recurse -File | Remove-Item -Force
$mt = Get-Site "manifest.json"
$MAN = if ($mt) { FromJson $mt } else { @{} }
if ($MAN.files) {
  $names = @($MAN.files.Keys)
  $urls = @($names | % { "$site/data/a/$($_)?r=$([uri]::EscapeDataString($runAt))" })
  $got = Get-Many $urls 12
  for ($i = 0; $i -lt $names.Count; $i++) {
    $t = $got[$urls[$i]]
    if (-not $t -or -not ($t.StartsWith("{") -or $t.StartsWith("["))) { throw "Thiếu tệp $($names[$i]) của kho đã xuất bản, dừng để không ghi đè kho" }
    $p = Join-Path $outDir $names[$i]; New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null
    [IO.File]::WriteAllText($p, $t, $enc)
  }
  $got = $null
  Log "Đã chép lại $($names.Count) tệp của kho (dữ liệu đến $($MAN.lastDate))"
} else { Log "Trang chưa có kho: nạp lùi toàn bộ" }
# Lần xuất bản chỉ đổi mã nguồn: giữ nguyên kho của trang (kể cả manifest), không tải thêm từ nguồn
if ($CopyOnly) {
  if (-not $mt) { throw "Trang chưa có kho, không thể chỉ chép lại" }
  [IO.File]::WriteAllText((Join-Path $outDir "manifest.json"), $mt, $enc)
  Log "Chỉ chép lại kho, không cập nhật"
  exit 0
}
$status = [ordered]@{}
$bf = [ordered]@{}; if ($MAN.backfill) { foreach ($k in $MAN.backfill.Keys) { $bf[$k] = Str $MAN.backfill[$k] } }
$REV = New-Object System.Collections.Generic.List[object]
function Rev($kind, $code, $field, $date, $old, $new) { $REV.Add(@($runAt, $kind, $code, $field, $date, $old, $new)) }

# ---------- 1. lịch phiên (VN-Index), chỉ lấy phiên đã đóng cửa ----------
$from = [DateTimeOffset]::UtcNow.AddDays(-(366 * 5 + 20)).ToUnixTimeSeconds(); $to = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + 86400
$ix = Get-One "https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=VNINDEX&from=$from&to=$to"
$closed = if ($vnNow.TimeOfDay -ge [TimeSpan]::FromMinutes(15 * 60 + 10)) { $today } else { Iso $vnNow.AddDays(-1) }
$CAL = @($ix.t | % { Iso ([DateTimeOffset]::FromUnixTimeSeconds([long]$_).UtcDateTime) } | ? { $_ -le $closed })
$firstDate = if ($MAN.firstDate) { Str $MAN.firstDate } else { $CAL[0] }

# ---------- 1b. VN-Index theo ngày (giá mở, đóng cửa), cộng dồn: chuẩn so sánh khi kiểm định tín hiệu ----------
try {
  $IXo = ReadA "ix.json"; $ixm = @{}
  if ($IXo -and $IXo.VNINDEX) { $o = $IXo.VNINDEX; for ($k = 0; $k -lt $o.t.Count; $k++) { $ixm[(Str $o.t[$k])] = @((Num $o.o[$k]), (Num $o.c[$k])) } }
  $ixNew = 0
  for ($k = 0; $k -lt $ix.t.Count; $k++) {
    $d = Iso ([DateTimeOffset]::FromUnixTimeSeconds([long]$ix.t[$k]).UtcDateTime); if ($d -gt $closed) { continue }
    $v = @((Num $ix.o[$k]), (Num $ix.c[$k])); $old = $ixm[$d]
    if ($old) { if ($null -ne $old[1] -and $null -ne $v[1] -and [Math]::Abs($old[1] - $v[1]) -gt 0.01) { Rev "ix" "VNINDEX" "c" $d $old[1] $v[1] } } else { $ixNew++ }
    $ixm[$d] = $v
  }
  $ixd = @($ixm.Keys | Sort-Object)
  SaveA "ix.json" ([ordered]@{ VNINDEX = [ordered]@{ t = $ixd; o = @($ixd | % { $ixm[$_][0] }); c = @($ixd | % { $ixm[$_][1] }) } })
  $status.ix = "ok: $ixNew phiên mới, $($ixd.Count) phiên"
} catch { $status.ix = "lỗi: " + $_.Exception.Message }
$lastDate = Str $MAN.lastDate

# ---------- 2. giá ngày, P/E, P/B ----------
$FIELDS = @("o", "h", "l", "c", "ac", "v", "pv", "val", "pe", "pb")
$TRACKED = @{ c = 1; v = 1; val = 1; pe = 1; pb = 1 }
$PF = "code,date,open,high,low,close,adClose,nmVolume,nmValue,ptVolume,floor"
# lịch sử sàn: khởi tạo từ exchange-history.json (sàn từng phiên của VNDirect từ 2021), sau đó ghi thêm mỗi khi mã đổi sàn
$FL = ReadA "floor.json"
if (-not $FL) { $seed = FromJson ([IO.File]::ReadAllText((Join-Path $PSScriptRoot "exchange-history.json"), $enc)); $FL = @{ v = 1; from = $seed.from; d = $null; cur = @{}; h = $seed.h } }
$FLh = @{}; foreach ($c in $FL.h.Keys) { $L = New-Object System.Collections.Generic.List[object]; foreach ($x in $FL.h[$c]) { $L.Add(@((Str $x[0]), [string]$x[1])) }; $FLh[[string]$c] = $L }
$FLc = @{}; foreach ($c in $FL.cur.Keys) { $FLc[[string]$c] = [string]$FL.cur[$c] }
$FLd = Str $FL.d; $FLn = @()
function PutFloor([string]$c, [string]$d, [string]$src) {
  if (-not $src -or ($script:FLd -and [string]::CompareOrdinal($d, $script:FLd) -le 0)) { return }
  $f = (Get-EffFloor $XF $c $src $d).f; $cur = $FLc[$c]
  if (-not $cur -and $FLh[$c]) { $cur = $FLh[$c][$FLh[$c].Count - 1][1] }
  if ($cur -and $cur -ne $f) {
    if (-not $FLh[$c]) { $FLh[$c] = New-Object System.Collections.Generic.List[object]; $FLh[$c].Add(@((Str $FL.from), $cur)) }
    if ($FLh[$c][$FLh[$c].Count - 1][1] -ne $f) { $FLh[$c].Add(@($d, $f)); $script:FLn += "$c $cur→$f" }
  }
  $FLc[$c] = $f
}
$SHARDS = @{}
function GetShard([string]$key) {
  if ($SHARDS.ContainsKey($key)) { return $SHARDS[$key] }
  $y = $key.Substring(0, 4)
  $old = ReadA "p/$key.json"
  $set = New-Object 'System.Collections.Generic.SortedSet[string]' ([StringComparer]::Ordinal)
  if ($old) { foreach ($d in $old.t) { [void]$set.Add((Str $d)) } }
  foreach ($d in $CAL) { if ($d.StartsWith($y)) { [void]$set.Add($d) } }
  $t = [string[]]@($set)
  $sh = @{ t = $t; idx = @{}; seen = [ordered]@{}; s = @{}; dirty = $false }
  for ($i = 0; $i -lt $t.Count; $i++) { $sh.idx[$t[$i]] = $i }
  if ($old) {
    foreach ($d in $old.seen.Keys) { $sh.seen[[string]$d] = Str $old.seen[$d] }
    $ot = @($old.t | % { Str $_ }); $prefix = $ot.Count -le $t.Count -and $ot.Count -and $t[0] -eq $ot[0] -and $t[$ot.Count - 1] -eq $ot[-1]
    foreach ($c in $old.s.Keys) {
      $r = @{}; $src = $old.s[$c]
      foreach ($f in $FIELDS) {
        $a = NewArr $t.Count; $o = $src[$f]
        if ($o) { for ($j = 0; $j -lt $o.Count; $j++) { if ($null -ne $o[$j]) { $a[$(if ($prefix) { $j } else { $sh.idx[$ot[$j]] })] = [double]$o[$j] } } }
        $r[$f] = $a
      }
      $sh.s[[string]$c] = $r
    }
  }
  $SHARDS[$key] = $sh; $sh
}
function KeyOf([string]$code, [string]$date) { $date.Substring(0, 4) + "-" + $code.Substring(0, 1) }
function GetVal([string]$code, [string]$date, [string]$f) {
  $sh = GetShard (KeyOf $code $date); $i = $sh.idx[$date]; $r = $sh.s[$code]
  if ($null -eq $i -or -not $r) { return $null }; $r[$f][$i]
}
function Put([string]$code, [string]$date, $vals, [bool]$track) {
  $sh = GetShard (KeyOf $code $date); $i = $sh.idx[$date]
  if ($null -eq $i) { return }
  $r = $sh.s[$code]
  if (-not $r) { $r = @{}; foreach ($f in $FIELDS) { $r[$f] = NewArr $sh.t.Count }; $sh.s[$code] = $r }
  foreach ($f in @($vals.Keys)) {
    $nv = $vals[$f]; if ($null -eq $nv) { continue }
    $a = $r[$f]; $ov = $a[$i]
    if ($track -and $null -ne $ov -and $TRACKED.ContainsKey($f) -and [Math]::Abs($ov - $nv) -gt 1e-6 * [Math]::Max(1.0, [Math]::Abs($ov))) { Rev "gia" $code $f $date $ov $nv }
    $a[$i] = $nv
  }
  if (-not $sh.seen.Contains($date)) { $sh.seen[$date] = $runAt }
  $sh.dirty = $true
}
function PriceVals($r) {
  $c = Num $r.close; if (-not $c) { return $null }
  $ac = Num $r.adClose
  @{ o = (Rn $r.open 3); h = (Rn $r.high 3); l = (Rn $r.low 3); c = (Rn $c 3); ac = (Rn $ac 3)
     v = (Rn $r.nmVolume 0); pv = (Rn $r.ptVolume 0); val = $(if ($null -ne (Num $r.nmValue)) { Rn ((Num $r.nmValue) / 1e6) 0 } else { $null }) }
}
# Nguồn đã điều chỉnh lại giá quá khứ: giá điều chỉnh cùng phiên lệch quá 0,2% (và quá sai số làm tròn 0,0015)
function AdjChanged($old, $new) { $null -ne $old -and $null -ne $new -and [Math]::Abs($new - $old) -gt [Math]::Max(0.0015, 0.002 * [Math]::Abs($old)) }
$ADJ = New-Object System.Collections.Generic.List[object]
function Refetch($codes, [bool]$logAdj) {
  $codes = @($codes)
  for ($b = 0; $b -lt $codes.Count; $b += 48) {
    $batch = @($codes[$b..([Math]::Min($b + 47, $codes.Count - 1))])
    $urls = @{}; foreach ($c in $batch) { $urls[$c] = "$VN/stock_prices?q=code:$c~date:gte:$firstDate&size=4000&sort=date:asc&fields=$PF" }
    $res = Get-Many @($urls.Values) 16
    foreach ($c in $batch) {
      $txt = $res[$urls[$c]]; if (-not $txt) { $script:missing++; continue }
      $chg = $null
      foreach ($r in (FromJson $txt).data) {
        $v = PriceVals $r; if (-not $v) { continue }; $d = Str $r.date
        if (-not $v.v -and -not $v.pv -and (Test-Halted $XF $c $d)) { continue }
        if ($logAdj) { $ok = GetVal $c $d "ac"; if (AdjChanged $ok $v.ac) { $chg = @($d, $ok, $v.ac) } }
        Put $c $d $v $logAdj
      }
      if ($chg) { $ADJ.Add(@($runAt, $c, $chg[0], (Sg ($chg[2] / $chg[1]) 6))) }
    }
    if ($codes.Count -gt 48) { Log "  giá: $([Math]::Min($b + 48, $codes.Count))/$($codes.Count) mã" }
  }
}
try {
  $script:missing = 0
  $uni = if (Test-Path (Join-Path $PSScriptRoot "data/universe.json")) { @((FromJson ([IO.File]::ReadAllText((Join-Path $PSScriptRoot "data/universe.json"), $enc))).stocks | % { [string]$_.c }) } else { @() }
  $codesAll = if ($only.Count) { $only } else { $uni }
  $refetch = New-Object 'System.Collections.Generic.HashSet[string]'
  $newDates = @()
  if (-not $lastDate) {
    if (-not $codesAll.Count) { throw "không có danh sách mã (cần chạy fetch-data.ps1 trước)" }
    Log "Nạp lùi giá 5 năm của $($codesAll.Count) mã"
    Refetch $codesAll $false
    # P/E, P/B theo ngày: lô 4 mã
    $urls = @(); for ($b = 0; $b -lt $codesAll.Count; $b += 4) { $urls += "$VN/ratios?q=code:$(($codesAll[$b..([Math]::Min($b + 3, $codesAll.Count - 1))]) -join ',')~itemCode:51006,51012~reportDate:gte:$firstDate&size=12000&fields=code,itemCode,value,reportDate" }
    for ($b = 0; $b -lt $urls.Count; $b += 48) {
      $part = @($urls[$b..([Math]::Min($b + 47, $urls.Count - 1))]); $res = Get-Many $part 12
      foreach ($u in $part) {
        if (-not $res[$u]) { $script:missing++; continue }
        $j = FromJson $res[$u]
        foreach ($r in $j.data) { $f = if ([string]$r.itemCode -eq "51006") { "pe" } else { "pb" }; Put ([string]$r.code) (Str $r.reportDate) @{ $f = (Sg $r.value 5) } $false }
      }
      Log "  P/E, P/B: $([Math]::Min($b + 48, $urls.Count))/$($urls.Count) lô"
    }
    $bf.prices = $runAt
    $newDates = $CAL
  } else {
    $after = @($CAL | ? { $_ -gt $lastDate }); $re = @($CAL | ? { $_ -le $lastDate } | Select-Object -Last 5)
    $dates = @($re + $after)
    $pu = @{}; $ru = @{}
    foreach ($d in $dates) { $pu[$d] = "$VN/stock_prices?q=date:$d~type:STOCK&size=5000&fields=$PF"; $ru[$d] = "$VN/ratios?q=itemCode:51006,51012~reportDate:$d&size=5000&fields=code,itemCode,value" }
    $res = Get-Many (@($pu.Values) + @($ru.Values)) 8
    foreach ($d in $dates) {
      if (-not $res[$pu[$d]]) { $script:missing++; continue }
      $rows = @((FromJson $res[$pu[$d]]).data)
      if ($rows.Count -lt 300) { continue }   # nguồn chưa có đủ dữ liệu phiên này, để lần sau
      $isNew = $d -gt $lastDate
      foreach ($r in $rows) {
        $c = [string]$r.code; if ($only.Count -and $only -notcontains $c) { continue }
        if ($isNew) { PutFloor $c $d ([string]$r.floor) }
        $v = PriceVals $r; if (-not $v) { continue }
        # phiên tạm ngừng để chuyển sàn: không ghi dòng khối lượng 0 (không có phiên, khác với phiên không ai mua bán)
        if (-not $v.v -and -not $v.pv -and (Test-Halted $XF $c $d)) { continue }
        if (-not $isNew) { $ok = GetVal $c $d "ac"; if (AdjChanged $ok $v.ac) { [void]$refetch.Add($c); continue } }
        elseif ($null -eq (GetVal $c $lastDate "c") -and -not (GetShard (KeyOf $c $lastDate)).s.ContainsKey($c)) { [void]$refetch.Add($c) }
        Put $c $d $v (-not $isNew)
      }
      if ($res[$ru[$d]]) {
        foreach ($r in (FromJson $res[$ru[$d]]).data) {
          $c = [string]$r.code; if ($only.Count -and $only -notcontains $c) { continue }
          $f = if ([string]$r.itemCode -eq "51006") { "pe" } else { "pb" }; Put $c $d @{ $f = (Sg $r.value 5) } (-not $isNew)
        }
      }
      if ($isNew) { $newDates += $d; $FLd = $d }
    }
    if ($newDates.Count) {
      $h = [ordered]@{}; foreach ($c in ($FLh.Keys | Sort-Object)) { $h[$c] = $FLh[$c] }; $cur = [ordered]@{}; foreach ($c in ($FLc.Keys | Sort-Object)) { $cur[$c] = $FLc[$c] }
      SaveA "floor.json" ([ordered]@{ v = 1; from = (Str $FL.from); d = $FLd; h = $h; cur = $cur })
      if ($FLn.Count) { Log "Đổi sàn: $($FLn.Count) mã: $(($FLn | Select-Object -First 10) -join ', ')" }
    }
    if ($refetch.Count) { Log "Tải lại toàn bộ lịch sử $($refetch.Count) mã do nguồn điều chỉnh giá hoặc mã mới: $(@($refetch) -join ',')"; Refetch @($refetch) $true }
  }
  if ($newDates.Count) { $lastDate = $newDates[-1] }
  $status.prices = "ok: $($newDates.Count) phiên mới, tải lại $($refetch.Count) mã, $($ADJ.Count) lần điều chỉnh giá" + $(if ($script:missing) { ", $($script:missing) yêu cầu lỗi" })
} catch { $status.prices = "lỗi: " + $_.Exception.Message; $SHARDS = @{} }

function WeekKey([string]$d) { $x = DateOf $d; Iso $x.AddDays(-(([int]$x.DayOfWeek + 6) % 7)) }
function SaveShard([string]$key) {
  $sh = $SHARDS[$key]; $keep = @(); for ($i = 0; $i -lt $sh.t.Count; $i++) { if ($sh.seen.Contains($sh.t[$i])) { $keep += $i } }
  $all = $keep.Count -eq $sh.t.Count
  $seen = [ordered]@{}; foreach ($i in $keep) { $seen[$sh.t[$i]] = $sh.seen[$sh.t[$i]] }
  $s = [ordered]@{}
  foreach ($c in ($sh.s.Keys | Sort-Object)) {
    $r = $sh.s[$c]; $o = [ordered]@{}; $any = $false
    foreach ($f in $FIELDS) {
      $a = if ($all) { $r[$f] } else { $x = NewArr $keep.Count; for ($j = 0; $j -lt $keep.Count; $j++) { $x[$j] = $r[$f][$keep[$j]] }; $x }
      if ($f -eq "c") { foreach ($v in $a) { if ($null -ne $v) { $any = $true; break } } }
      $o[$f] = $a
    }
    if ($any) { $s[$c] = $o }
  }
  SaveA "p/$key.json" ([ordered]@{ t = [string[]]@($keep | % { $sh.t[$_] }); seen = $seen; s = $s })
}
# nến tuần (theo tuần thứ Hai → thứ Sáu, tuần vắt qua năm mới tính trọn vào năm của phiên cuối) và nến tháng, theo giá điều chỉnh
function AggShard([string]$key) {
  $sh = $SHARDS[$key]; $y = [int]$key.Substring(0, 4); $L = $key.Substring(5)
  $days = New-Object System.Collections.Generic.List[object]
  for ($i = 0; $i -lt $sh.t.Count; $i++) { if ($sh.seen.Contains($sh.t[$i])) { $days.Add(@($sh, $i, $sh.t[$i])) } }
  if (-not $days.Count) { return }
  $pk = "$($y - 1)-$L"; $pre = New-Object System.Collections.Generic.List[object]
  if ($SHARDS.ContainsKey($pk) -or (Test-Path (Join-Path $outDir "p/$pk.json"))) {
    $ps = GetShard $pk; $w0 = WeekKey $days[0][2]
    for ($i = $ps.t.Count - 1; $i -ge 0 -and $pre.Count -lt 5; $i--) { if (-not $ps.seen.Contains($ps.t[$i])) { continue }; if ((WeekKey $ps.t[$i]) -ne $w0) { break }; $pre.Insert(0, @($ps, $i, $ps.t[$i])) }
  }
  $out = [ordered]@{}
  foreach ($mode in @("w", "m")) {
    $list = New-Object System.Collections.Generic.List[object]; if ($mode -eq "w") { $list.AddRange($pre) }; $list.AddRange($days)
    $bk = [ordered]@{}
    foreach ($x in $list) { $k = if ($mode -eq "w") { WeekKey $x[2] } else { $x[2].Substring(0, 7) }; if (-not $bk.Contains($k)) { $bk[$k] = New-Object System.Collections.Generic.List[object] }; $bk[$k].Add($x) }
    $keys = @($bk.Keys); $n = $keys.Count
    $s = [ordered]@{}
    foreach ($c in ($sh.s.Keys | Sort-Object)) {
      $o = NewArr $n; $h = NewArr $n; $l = NewArr $n; $cl = NewArr $n; $v = NewArr $n; $val = NewArr $n; $any = $false
      for ($b = 0; $b -lt $n; $b++) {
        foreach ($x in $bk[$keys[$b]]) {
          $r = $x[0].s[$c]; if (-not $r) { continue }; $i = $x[1]; $cc = $r.c[$i]; if ($null -eq $cc) { continue }
          $k = if ($null -ne $r.ac[$i] -and $cc) { $r.ac[$i] / $cc } else { 1.0 }
          $oo = $r.o[$i]; $hh = $r.h[$i]; $ll = $r.l[$i]
          if ($null -eq $o[$b] -and $null -ne $oo) { $o[$b] = [Math]::Round($oo * $k, 3) }
          if ($null -ne $hh) { $hv = [Math]::Round($hh * $k, 3); if ($null -eq $h[$b] -or $hv -gt $h[$b]) { $h[$b] = $hv } }
          if ($null -ne $ll) { $lv = [Math]::Round($ll * $k, 3); if ($null -eq $l[$b] -or $lv -lt $l[$b]) { $l[$b] = $lv } }
          $cl[$b] = [Math]::Round($cc * $k, 3); $any = $true
          if ($null -ne $r.v[$i]) { $v[$b] = $(if ($null -eq $v[$b]) { 0.0 } else { $v[$b] }) + $r.v[$i] }
          if ($null -ne $r.val[$i]) { $val[$b] = $(if ($null -eq $val[$b]) { 0.0 } else { $val[$b] }) + $r.val[$i] }
        }
      }
      if ($any) { $s[$c] = [ordered]@{ o = $o; h = $h; l = $l; c = $cl; v = $v; val = $val } }
    }
    $out[$mode] = [ordered]@{ t = [string[]]@($keys | % { $bk[$_][$bk[$_].Count - 1][2] }); s = $s }
  }
  SaveA "w/$key.json" $out
}
$dirty = @($SHARDS.Keys | ? { $SHARDS[$_].dirty } | Sort-Object)
foreach ($k in $dirty) { SaveShard $k }
foreach ($k in $dirty) { AggShard $k }
if ($dirty.Count) { Log "Giá: ghi $($dirty.Count) tệp năm-chữ cái và nến tuần, tháng. $($status.prices)" }
$SHARDS = @{}

# ---------- 3. công bố thông tin chính thức (tầng S), từ 01/2024 ----------
try {
  $discLast = Str $MAN.discLast
  $dFrom = if ($discLast) { DateOf $discLast } else { [datetime]::new(2024, 1, 1) }
  if ($discLast) { $dFrom = $dFrom.AddDays(-3) }
  $end = DateOf $today; $win = @(); $d = $dFrom
  while ($d -le $end) { $e = if ($d.Day -le 15) { [datetime]::new($d.Year, $d.Month, 15) } else { [datetime]::new($d.Year, $d.Month, [datetime]::DaysInMonth($d.Year, $d.Month)) }; if ($e -gt $end) { $e = $end }; $win += , @((Iso $d), (Iso $e)); $d = $e.AddDays(1) }
  $NF = "newsId,newsType,tagCodes,newsTitle,newsDate,newsTime,newsSource,attachments"
  $qurl = { param($a, $b, $p) "$VN/news?q=newsGroup:disclosure,rights_disclosure~newsDate:gte:$a~newsDate:lte:$b&size=5000&page=$p&sort=newsDate:asc,newsTime:asc&fields=$NF" }
  $urls = @($win | % { & $qurl $_[0] $_[1] 1 })
  $res = Get-Many $urls 6
  $more = @()
  foreach ($w in $win) { $u = & $qurl $w[0] $w[1] 1; if (-not $res[$u]) { throw "không tải được công bố $($w[0])" }; $tp = [Math]::Ceiling((FromJson $res[$u]).totalElements / 5000); for ($p = 2; $p -le $tp; $p++) { $more += & $qurl $w[0] $w[1] $p } }
  if ($more.Count) { $r2 = Get-Many $more 6; foreach ($u in $more) { if (-not $r2[$u]) { throw "không tải được trang công bố" }; $res[$u] = $r2[$u] }; $urls += $more }
  $byMonth = @{}; $maxD = $discLast
  foreach ($u in $urls) {
    foreach ($n in (FromJson $res[$u]).data) {
      $codes = ([string]$n.tagCodes).Trim(); $ty = [string]$n.newsType
      if (-not $codes -or $ty -eq "etf") { continue }
      $url = $null; foreach ($a in @($n.attachments)) { if ($a) { $x = if ($a.sourceUrl) { $a.sourceUrl } else { $a.url }; if ($x) { $url = [string]$x; break } } }
      $dd = Str $n.newsDate; $m = $dd.Substring(0, 7)
      if (-not $byMonth[$m]) { $byMonth[$m] = New-Object System.Collections.Generic.List[object] }
      $byMonth[$m].Add(@([string]$n.newsId, $codes, $ty, $dd, (Str $n.newsTime), [string]$n.newsSource, ([string]$n.newsTitle).Trim(), $url, $runAt))
      if (-not $maxD -or $dd -gt $maxD) { $maxD = $dd }
    }
  }
  $res = $null
  $fspOld = ReadA "fspub.json"; $FSP = @{}; if ($fspOld) { foreach ($c in $fspOld.Keys) { $FSP[[string]$c] = [ordered]@{}; foreach ($k in $fspOld[$c].Keys) { $FSP[[string]$c][[string]$k] = Str $fspOld[$c][$k] } } }
  $added = 0; $newFs = New-Object System.Collections.Generic.List[object]
  foreach ($m in ($byMonth.Keys | Sort-Object)) {
    $old = ReadA "disc/$m.json"; $rows = [ordered]@{}
    if ($old) { foreach ($r in $old.r) { $rows[[string]$r[0]] = $r } }
    foreach ($r in $byMonth[$m]) { if (-not $rows.Contains($r[0])) { $rows[$r[0]] = $r; $added++; if ($r[2] -eq "financialstatement") { $newFs.Add($r) } } }
    $sorted = SortRows $rows.Values { param($r) "$($r[3])|$($r[4])|$($r[0])" }
    SaveA "disc/$m.json" ([ordered]@{ r = $sorted })
  }
  # thời điểm công bố BCTC thực tế: công bố BCTC đầu tiên sau ngày kết thúc quý gần nhất (trong vòng 120 ngày)
  foreach ($r in (SortRows $newFs { param($r) "$($r[3])|$($r[4])|$($r[0])" })) {
    $d = DateOf $r[3]; $qe = $null
    foreach ($y in @($d.Year, ($d.Year - 1))) { foreach ($md in @("12-31", "09-30", "06-30", "03-31")) { $x = DateOf "$y-$md"; if ($x -lt $d -and (-not $qe -or $x -gt $qe)) { $qe = $x } } }
    if (($d - $qe).TotalDays -gt 120) { continue }
    foreach ($c in ($r[1] -split ',')) { $c = $c.Trim(); if (-not $c) { continue }; if (-not $FSP[$c]) { $FSP[$c] = [ordered]@{} }; $qk = Iso $qe; if (-not $FSP[$c].Contains($qk)) { $FSP[$c][$qk] = "$($r[3]) $($r[4])" } }
  }
  $fo = [ordered]@{}; foreach ($c in ($FSP.Keys | Sort-Object)) { $fo[$c] = $FSP[$c] }
  SaveA "fspub.json" $fo
  if (-not $discLast) { $bf.disc = $runAt }
  $discLast = $maxD
  $status.disc = "ok: $added công bố mới"
} catch { $status.disc = "lỗi: " + $_.Exception.Message }
Log "Công bố thông tin: $($status.disc)"

# ---------- 4. sự kiện doanh nghiệp ----------
try {
  $evLast = Str $MAN.evLast
  $eFrom = if ($evLast) { Iso (DateOf $evLast).AddDays(-15) } else { "2021-01-01" }
  $u1 = "$VN/events?q=disclosureDate:gte:$eFrom~locale:VN&size=5000&page=1&sort=disclosureDate:asc"
  $j = Get-One $u1; $pages = @($j); $tp = [Math]::Ceiling($j.totalElements / 5000)
  if ($tp -gt 1) { $us = @(2..$tp | % { $u1 -replace 'page=1', "page=$_" }); $r2 = Get-Many $us 6; foreach ($u in $us) { if (-not $r2[$u]) { throw "không tải được trang sự kiện" }; $pages += , (FromJson $r2[$u]) } }
  $evOld = ReadA "ev.json"; $EV = @{}
  if ($evOld) { foreach ($c in $evOld.Keys) { $EV[[string]$c] = [ordered]@{}; foreach ($r in $evOld[$c]) { $EV[[string]$c][[string]$r[0]] = $r } } }
  $added = 0; $maxE = $evLast
  foreach ($pg in $pages) {
    foreach ($e in $pg.data) {
      $c = [string]$e.code; if (-not $c) { continue }
      $row = @([string]$e.id, [string]$e.group, [string]$e.type, [string]$e.typeDesc, [string]$e.note, (Num $e.ratio), (Num $e.dividend), (Num $e.numberOfShares), (Str $e.disclosureDate), (Str $e.effectiveDate), (Str $e.actualDate), $runAt)
      if (-not $EV[$c]) { $EV[$c] = [ordered]@{} }
      $o = $EV[$c][$row[0]]
      if ($o -and [string]$o[11] -eq $runAt) { $EV[$c][$row[0]] = $row }   # trùng mã trong cùng lần tải: lấy bản sau
      elseif ($o) {
        foreach ($i in @(5, 6, 7, 8, 9, 10)) { if ([string]$o[$i] -ne [string]$row[$i]) { Rev "su-kien" $c $(@{5 = "ratio"; 6 = "dividend"; 7 = "shares"; 8 = "disclosureDate"; 9 = "effectiveDate"; 10 = "actualDate" }[$i]) (Str $o[8]) $o[$i] $row[$i]; $row[11] = $o[11] ; $EV[$c][$row[0]] = $row } }
      } else { $EV[$c][$row[0]] = $row; $added++ }
      if ($row[8] -and (-not $maxE -or $row[8] -gt $maxE)) { $maxE = $row[8] }
    }
  }
  $eo = [ordered]@{}; foreach ($c in ($EV.Keys | Sort-Object)) { $eo[$c] = SortRows $EV[$c].Values { param($r) "$($r[8])|$($r[0])" } }
  SaveA "ev.json" $eo
  if (-not $evLast) { $bf.ev = $runAt }
  $evLast = $maxE; $status.ev = "ok: $added sự kiện mới"
} catch { $status.ev = "lỗi: " + $_.Exception.Message }
Log "Sự kiện doanh nghiệp: $($status.ev)"

# ---------- 5. khuyến nghị CTCK từ 2019 ----------
try {
  $j = Get-One "$VN/recommendations?q=reportDate:gte:2019-01-01&sort=reportDate:asc&size=10000"
  $old = ReadA "recs.json"; $RC = [ordered]@{}
  if ($old) { foreach ($r in $old.r) { $RC["$($r[0])|$($r[1])|$($r[4])"] = $r } }
  $added = 0
  foreach ($x in $j.data) {
    $row = @([string]$x.code, [string]$x.firm, [string]$x.analyst, [string]$x.type, (Str $x.reportDate), (Rn $x.reportPrice 2), (Rn $x.targetPrice 2), $runAt)
    $k = "$($row[0])|$($row[1])|$($row[4])"; $o = $RC[$k]
    if ($o -and [string]$o[7] -eq $runAt) { $RC[$k] = $row }
    elseif ($o) { foreach ($i in @(3, 5, 6)) { if ([string]$o[$i] -ne [string]$row[$i]) { Rev "khuyen-nghi" $row[0] @{3 = "type"; 5 = "reportPrice"; 6 = "targetPrice" }[$i] $row[4] $o[$i] $row[$i]; $row[7] = $o[7]; $RC[$k] = $row } } }
    else { $RC[$k] = $row; $added++ }
  }
  SaveA "recs.json" ([ordered]@{ r = (SortRows $RC.Values { param($r) "$($r[4])|$($r[0])|$($r[1])" }) })
  if (-not $bf.recs) { $bf.recs = $runAt }
  $status.recs = "ok: $added khuyến nghị mới, tổng $($RC.Count)"
} catch { $status.recs = "lỗi: " + $_.Exception.Message }
Log "Khuyến nghị CTCK: $($status.recs)"

# ---------- 6. chỉ số tài chính theo quý (lấy từ data/fq.json của lần chạy này) ----------
try {
  $fqp = Join-Path $PSScriptRoot "data/fq.json"
  if (-not (Test-Path $fqp)) { throw "không có data/fq.json" }
  $fq = FromJson ([IO.File]::ReadAllText($fqp, $enc)); $qd = @($fq.q | % { Str $_ })
  $old = ReadA "q.json"; $Q = @{}; $QS = @{}
  if ($old) {
    foreach ($c in $old.s.Keys) { $Q[[string]$c] = @{}; foreach ($f in $old.s[$c].Keys) { $Q[[string]$c][[string]$f] = [ordered]@{}; foreach ($k in $old.s[$c][$f].Keys) { $Q[[string]$c][[string]$f][[string]$k] = $old.s[$c][$f][$k] } } }
    foreach ($c in $old.seen.Keys) { $QS[[string]$c] = [ordered]@{}; foreach ($k in $old.seen[$c].Keys) { $QS[[string]$c][[string]$k] = Str $old.seen[$c][$k] } }
  }
  $nq = 0
  foreach ($c in $fq.s.Keys) {
    if ($only.Count -and $only -notcontains $c) { continue }
    $src = $fq.s[$c]; if (-not $Q[$c]) { $Q[$c] = @{} }; if (-not $QS[$c]) { $QS[$c] = [ordered]@{} }
    foreach ($f in $src.Keys) {
      if ($f -eq "pe" -or $f -eq "pb") { continue }
      if (-not $Q[$c][$f]) { $Q[$c][$f] = [ordered]@{} }
      $a = $src[$f]
      for ($i = 0; $i -lt [Math]::Min($a.Count, $qd.Count); $i++) {
        $nv = Num $a[$i]; if ($null -eq $nv) { continue }; $k = $qd[$i]
        if ($Q[$c][$f].Contains($k)) { $ov = Num $Q[$c][$f][$k]; if ($null -ne $ov -and [Math]::Abs($ov - $nv) -gt 1e-6 * [Math]::Max(1.0, [Math]::Abs($ov))) { Rev "quy" $c $f $k $ov $nv } }
        $Q[$c][$f][$k] = $nv
        if (-not $QS[$c].Contains($k)) { $QS[$c][$k] = $runAt; $nq++ }
      }
    }
  }
  $so = [ordered]@{}; $se = [ordered]@{}
  foreach ($c in ($Q.Keys | Sort-Object)) { $o = [ordered]@{}; foreach ($f in ($Q[$c].Keys | Sort-Object)) { $x = [ordered]@{}; foreach ($k in ($Q[$c][$f].Keys | Sort-Object)) { $x[$k] = $Q[$c][$f][$k] }; $o[$f] = $x }; $so[$c] = $o; $se[$c] = $QS[$c] }
  SaveA "q.json" ([ordered]@{ s = $so; seen = $se })
  if (-not $bf.q) { $bf.q = $runAt }
  $status.q = "ok: $nq quý mới"
} catch { $status.q = "lỗi: " + $_.Exception.Message }
Log "Chỉ số quý: $($status.q)"

# ---------- 7. vĩ mô theo ngày ----------
#   mk.json: chuỗi dùng cho tín hiệu (signals.js đọc mọi chuỗi trong s). seen = lần đầu hệ thống thấy từng ngày (Giai đoạn 2A,
#            dữ liệu theo thời điểm khả dụng); ngày đã có từ trước khi ghi seen thì để trống, không tự điền.
#   xc.json: chuỗi chỉ dùng để đối chiếu nguồn (Yahoo: USD/VND, Brent, vàng), tách riêng để không lọt vào tín hiệu.
try {
  $STO = @{}
  foreach ($f in @("mk", "xc")) {
    $o = ReadA "$f.json"; $M = @{}; $S = [ordered]@{}; $Z = @{}
    if ($o) {
      foreach ($k in $o.s.Keys) { $M[[string]$k] = [ordered]@{}; foreach ($p in $o.s[$k]) { $M[[string]$k][(Str $p[0])] = Num $p[1] } }
      foreach ($k in $o.src.Keys) { $S[[string]$k] = [string]$o.src[$k] }
      if ($o.seen) { foreach ($k in $o.seen.Keys) { $Z[[string]$k] = @{}; foreach ($d in $o.seen[$k].Keys) { $Z[[string]$k][[string]$d] = Str $o.seen[$k][$d] } } }
    }
    $STO[$f] = @{ M = $M; S = $S; Z = $Z }
  }
  $MK = $STO.mk.M
  $lastOf = { param($k, $f = "mk") $X = $STO[$f].M; if ($X[$k] -and $X[$k].Count) { $m = $null; foreach ($d in $X[$k].Keys) { if (-not $m -or $d -gt $m) { $m = $d } }; $m } else { $null } }
  $put = { param($k, $src, $pairs, $f = "mk")
    $X = $STO[$f]; if (-not $X.M[$k]) { $X.M[$k] = [ordered]@{} }; if (-not $X.Z[$k]) { $X.Z[$k] = @{} }; $X.S[$k] = $src
    $hadAny = $X.M[$k].Count -gt 0
    foreach ($p in $pairs) { $d = $p[0]; $v = $p[1]; if ($null -eq $v) { continue }
      if ($X.M[$k].Contains($d)) { $ov = $X.M[$k][$d]; if ($f -eq "mk" -and $null -ne $ov -and [Math]::Abs($ov - $v) -gt 1e-6 * [Math]::Max(1.0, [Math]::Abs($ov))) { Rev "vi-mo" $k "close" $d $ov $v } }
      elseif ($hadAny) { $X.Z[$k][$d] = $runAt }   # lần nạp lùi đầu tiên không ghi seen: không biết lúc đó số đã khả dụng từ khi nào
      $X.M[$k][$d] = $v } }
  $cl = @("GEN1ST_BRENT_OIL", "GEN1ST_WTI_OIL", "GEN1ST_N_GAS", "HRC_3MM_EXPORT", "GEN1ST_TIO", "SPOT_IRON_QINGDAO", "SPOT_GOLDS", "GEN1ST_RUB_TCM", "GEN1ST_RUB_SHAI", "GEN1ST_SUGAR11", "GEN1ST_COTTON2", "GEN1ST_COFF_C", "GEN1ST_COPPER", "GEN1ST_ALUMI", "GEN1ST_SOY_MEAL", "GEN1ST_CORN")
  $since = { param($k, $def) $l = & $lastOf $k; if ($l) { Iso (DateOf $l).AddDays(-10) } else { $def } }
  $u = [ordered]@{}
  foreach ($k in $cl) { $u[$k] = "$VN/commodities?q=code:$k~locale:EN_GB~tradingDate:gte:$(& $since $k '2021-01-01')&sort=tradingDate:asc&size=3000&fields=code,tradingDate,closePrice" }
  foreach ($k in @("USD_VND", "CNY_VND")) { $u[$k] = "$VN/currencies?q=code:$k~tradingDate:gte:$(& $since $k '2021-01-01')&sort=tradingDate:asc&size=3000&fields=code,tradingDate,closePrice" }
  $res = Get-Many @($u.Values) 6; $ok = 0; $bad = @()
  foreach ($k in $u.Keys) {
    if (-not $res[$u[$k]]) { $bad += $k; continue }
    $seen = @{}; $pairs = @(); foreach ($r in (FromJson $res[$u[$k]]).data) { $d = Str $r.tradingDate; $v = Num $r.closePrice; if ($seen[$d] -or -not ($v -gt 0)) { continue }; $seen[$d] = 1; $pairs += , @($d, (Sg $v 6)) }
    & $put $k "VNDirect" $pairs; $ok++
  }
  foreach ($kv in @(@("DXY", "DX-Y.NYB", "mk"), @("UST10Y", "%5ETNX", "mk"), @("USDVND", "VND%3DX", "xc"), @("BRENT", "BZ%3DF", "xc"), @("GOLD", "GC%3DF", "xc"))) {
    try {
      $rg = if (& $lastOf $kv[0] $kv[2]) { "1mo" } elseif ($kv[2] -eq "xc") { "1y" } else { "5y" }
      $r = (Get-One "https://query1.finance.yahoo.com/v8/finance/chart/$($kv[1])?range=$rg&interval=1d").chart.result[0]
      $cq = $r.indicators.quote[0].close; $pairs = @()
      for ($i = 0; $i -lt $r.timestamp.Count; $i++) { if ($null -ne $cq[$i]) { $pairs += , @((Iso ([DateTimeOffset]::FromUnixTimeSeconds([long]$r.timestamp[$i]).UtcDateTime)), (Sg $cq[$i] 6)) } }
      # phiên hôm nay của Yahoo chưa chốt: bỏ điểm cuối nếu là hôm nay theo giờ Mỹ
      if ($pairs.Count -and $pairs[-1][0] -ge (Iso ([DateTime]::UtcNow.AddHours(-5)))) { $pl = New-Object System.Collections.Generic.List[object]; for ($i = 0; $i -lt $pairs.Count - 1; $i++) { $pl.Add($pairs[$i]) }; $pairs = $pl }
      & $put $kv[0] "Yahoo Finance" $pairs $kv[2]; $ok++
    } catch { $bad += $kv[0] }
  }
  try {
    $st = & $since "EFFR" (Iso ([DateTime]::UtcNow.AddYears(-5)))
    $j = Get-One "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=$st&endDate=$today"
    $pairs = @(); foreach ($x in $j.refRates) { $pairs += , @((Str $x.effectiveDate), (Sg $x.percentRate 4)) }; & $put "EFFR" "NY Fed" $pairs; $ok++
  } catch { $bad += "EFFR" }
  foreach ($f in @("mk", "xc")) {
    $X = $STO[$f]; if (-not $X.M.Count) { continue }
    $so = [ordered]@{}; $zo = [ordered]@{}
    foreach ($k in ($X.M.Keys | Sort-Object)) {
      $ks = [string[]]@($X.M[$k].Keys); [Array]::Sort($ks, [StringComparer]::Ordinal); $pl = New-Object System.Collections.Generic.List[object]; foreach ($d in $ks) { $pl.Add(@($d, $X.M[$k][$d])) }; $so[$k] = $pl
      if ($X.Z[$k] -and $X.Z[$k].Count) { $zs = [string[]]@($X.Z[$k].Keys); [Array]::Sort($zs, [StringComparer]::Ordinal); $zd = [ordered]@{}; foreach ($d in $zs) { $zd[$d] = $X.Z[$k][$d] }; $zo[$k] = $zd }
    }
    SaveA "$f.json" ([ordered]@{ s = $so; src = $X.S; seen = $zo })
  }
  if (-not $bf.mk) { $bf.mk = $runAt }
  $status.mk = "ok: $ok chuỗi" + $(if ($bad.Count) { ", lỗi: $($bad -join ',')" })
} catch { $status.mk = "lỗi: " + $_.Exception.Message }
Log "Vĩ mô theo ngày: $($status.mk)"

# ---------- 8. nhật ký điều chỉnh, sửa số liệu, danh mục tệp ----------
$adjOld = ReadA "adj.json"; $adjAll = New-Object System.Collections.Generic.List[object]
if ($adjOld) { foreach ($r in $adjOld.r) { $adjAll.Add($r) } }; foreach ($r in $ADJ) { $adjAll.Add($r) }
SaveA "adj.json" ([ordered]@{ note = "[thời điểm phát hiện, mã, phiên cuối bị điều chỉnh, hệ số mới/cũ]"; r = $adjAll })
if ($REV.Count) {
  $y = $runAt.Substring(0, 4); $ro = ReadA "rev/$y.json"; $all = New-Object System.Collections.Generic.List[object]
  if ($ro) { foreach ($r in $ro.r) { $all.Add($r) } }; foreach ($r in $REV) { $all.Add($r) }
  SaveA "rev/$y.json" ([ordered]@{ note = "[thời điểm phát hiện, loại, mã, trường, ngày dữ liệu, giá trị cũ, giá trị mới]"; r = $all })
}
$files = [ordered]@{}
$root = (Resolve-Path $outDir).Path
foreach ($f in (Get-ChildItem $outDir -Recurse -File | Sort-Object FullName)) { $rel = $f.FullName.Substring($root.Length + 1).Replace('\', '/'); if ($rel -ne "manifest.json") { $files[$rel] = $f.Length } }
$runs = New-Object System.Collections.Generic.List[object]
if ($MAN.runs) { foreach ($r in $MAN.runs) { $runs.Add($r) } }
$runs.Add([ordered]@{ at = $runAt; lastDate = $lastDate; rev = $REV.Count; adj = $ADJ.Count; status = $status })
while ($runs.Count -gt 60) { $runs.RemoveAt(0) }
SaveA "manifest.json" ([ordered]@{ v = 1; updated = $runAt; firstDate = $firstDate; lastDate = $lastDate; discLast = $discLast; evLast = $evLast; backfill = $bf; status = $status; files = $files; runs = $runs })
$tot = ($files.Values | Measure-Object -Sum).Sum
Log "Kho: $($files.Count) tệp, $([math]::Round($tot / 1MB, 1)) MB, dữ liệu giá đến $lastDate, $($REV.Count) lần nguồn sửa số liệu, $($ADJ.Count) lần điều chỉnh giá"
exit 0
