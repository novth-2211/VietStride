# Tải dữ liệu toàn thị trường (HOSE, HNX, UPCOM) vào thư mục data/
#   data/universe.json : danh sách mã, ngành (ICB cấp 2 và 4), chỉ số tài chính quý gần nhất, giá trần/sàn, 4 chỉ số thị trường
#   data/h-<chữ cái>.json : lịch sử giá ngày 260 phiên gần nhất, chia theo chữ cái đầu của mã
#   data/w5.json   : giá đóng cửa theo tuần 5 năm của mọi mã và chỉ số
#   data/fq.json   : 20 quý chỉ số tài chính (ROE, biên lợi nhuận, tăng trưởng, nợ…) và P/E, P/B cuối tháng 5 năm
#   data/recs.json : khuyến nghị và giá mục tiêu của các công ty chứng khoán 12 tháng gần nhất
#   data/macro.json: vĩ mô và dữ liệu dẫn dắt ngành (hàng hóa, tỷ giá, Fed, IMF, World Bank, Cục Thống kê, NHNN)
# Chạy riêng một phần để thử: ./fetch-data.ps1 -Only macro   (prices | macro | recs | fq)
# Mặc định cập nhật tăng dần từ dữ liệu đã xuất bản trên trang; đặt FULL_REFRESH=1 để tải lại toàn bộ.
# ./fetch-data.ps1 -Only copy : chỉ chép lại dữ liệu đang có trên trang (lần xuất bản chỉ đổi mã nguồn).
param([string]$Only = "")
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
$BARS = 260
$YEARS = 5
$http = New-Object System.Net.Http.HttpClient
$http.Timeout = [TimeSpan]::FromSeconds(90)
$UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
$http.DefaultRequestHeaders.UserAgent.ParseAdd($UA)
# Nguồn hay chặn máy chủ GitHub (FRED, IMF, NHNN): chờ tối đa 15 giây thay vì 90 giây
$httpFast = New-Object System.Net.Http.HttpClient
$httpFast.Timeout = [TimeSpan]::FromSeconds(15)
$httpFast.DefaultRequestHeaders.UserAgent.ParseAdd($UA)
# .NET đôi khi không kết nối được một số máy chủ (FRED); khi đó thử lại bằng curl
# Lỗi HTTP (nguồn đã trả lời, có mã trạng thái) không thử lại bằng curl: báo nguyên mã và Retry-After cho bộ ngắt (cb.ps1)
$script:lastRetryAfter = $null
function Get-Text($url, [switch]$Fast, $Headers = $null) {
  $cl = if ($Fast) { $httpFast } else { $http }; $sec = if ($Fast) { 15 } else { 60 }
  $script:lastRetryAfter = $null; $msg = $null
  try {
    $rq = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Get, $url)
    if ($Headers) { foreach ($k in $Headers.Keys) { [void]$rq.Headers.TryAddWithoutValidation($k, [string]$Headers[$k]) } }
    $r = $cl.SendAsync($rq).GetAwaiter().GetResult()
    if (-not $r.IsSuccessStatusCode) {
      $ra = $r.Headers.RetryAfter
      if ($ra -and $ra.Delta) { $script:lastRetryAfter = [int]$ra.Delta.Value.TotalSeconds } elseif ($ra -and $ra.Date) { $script:lastRetryAfter = [int]($ra.Date.Value.UtcDateTime - [DateTime]::UtcNow).TotalSeconds }
      throw [System.Net.Http.HttpRequestException]::new("HTTP $([int]$r.StatusCode) ($($r.ReasonPhrase))$(if ($null -ne $script:lastRetryAfter) { " Retry-After $($script:lastRetryAfter) giây" })")
    }
    return $r.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  }
  catch {
    $e = $_.Exception; while ($e.InnerException) { $e = $e.InnerException }; $msg = $e.Message
    if ($msg -match '^HTTP \d{3}') { throw $msg }
    if ($Headers) { throw "$msg" }   # yêu cầu có khóa: không chuyển sang curl
    $exe = if ($env:OS -eq "Windows_NT") { "curl.exe" } else { "curl" }
    $tmp = [IO.Path]::GetTempFileName(); $code = & $exe -s -L -m $sec -A $UA -o $tmp -w "%{http_code}" $url; $ec = $LASTEXITCODE
    try {
      if ($ec -ne 0) { throw "$msg (curl mã $ec)" }
      if ([int]$code -ge 400) { throw "HTTP $code (curl)" }
      $t = [IO.File]::ReadAllText($tmp, [Text.Encoding]::UTF8); if (-not $t) { throw "$msg (curl: rỗng)" }; $t
    } finally { Remove-Item $tmp -ErrorAction SilentlyContinue }
  }
}
function Get-Json($url) { Get-Text $url | ConvertFrom-Json }
function R2($x) { if ($null -eq $x) { return $null }; [math]::Round([double]$x, 2) }
function G4($x) { if ($null -eq $x) { return $null }; [double]("{0:G4}" -f [double]$x) }
function IsoOf($t) { [DateTimeOffset]::FromUnixTimeSeconds([long]$t).UtcDateTime.ToString("yyyy-MM-dd") }
$enc = New-Object Text.UTF8Encoding $false
function Save($name, $obj, $depth = 6) { [IO.File]::WriteAllText((Join-Path $outDir $name), ($obj | ConvertTo-Json -Depth $depth -Compress), $enc) }
# Chạy nhiều yêu cầu song song, trả về bảng url → nội dung (lỗi thì bỏ qua)
function Get-Many($urls, $par = 8) {
  $out = @{}
  for ($b = 0; $b -lt $urls.Count; $b += $par) {
    $batch = $urls[$b..([Math]::Min($b + $par - 1, $urls.Count - 1))]
    $tasks = @{}; foreach ($u in $batch) { $tasks[$u] = $http.GetStringAsync($u) }
    foreach ($u in $batch) { try { $out[$u] = $tasks[$u].GetAwaiter().GetResult() } catch { } }
  }
  $out
}

$outDir = Join-Path $PSScriptRoot "data"
New-Item -ItemType Directory -Force $outDir | Out-Null
# Dữ liệu của lần xuất bản trước (tệp công khai trên trang), dùng để cập nhật tăng dần
$site = if ($env:SITE_URL) { $env:SITE_URL.TrimEnd('/') } else { "https://vietstride.pages.dev" }
$bust = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
function SiteUrl($name) { "$site/data/$($name)?r=$bust" }
function Get-SiteJson($name) { $t = Get-Text (SiteUrl $name); if (-not $t.TrimStart().StartsWith("{")) { throw "Trang chưa có $name" }; $t | ConvertFrom-Json }

# Chỉ đổi mã nguồn (không đổi bước lấy dữ liệu): chép lại nguyên dữ liệu đang chạy trên trang, không tải từ nguồn
if ($Only -eq "copy") {
  $uo = Get-SiteJson "universe.json"
  $names = @("universe.json", "w5.json", "fq.json", "recs.json", "macro.json") + @($uo.shards | % { "h-$_.json" })
  $res = Get-Many @($names | % { SiteUrl $_ }) 8
  foreach ($nm in $names) {
    $t = $res[(SiteUrl $nm)]
    if (-not $t -or -not $t.TrimStart().StartsWith("{")) { throw "Không chép được $nm từ trang" }
    [IO.File]::WriteAllText((Join-Path $outDir $nm), $t, $enc)
  }
  "Chép lại $($names.Count) tệp dữ liệu từ trang, phiên cuối $(IsoOf $uo.dates[-1]), cập nhật lúc $($uo.updated)"
  exit 0
}
$now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$to = $now + 86400; $from = $now - [long](86400 * 366 * $YEARS + 86400 * 20)
$VN = "https://api-finfo.vndirect.com.vn/v4"

# 1. Danh sách mã + ngành ICB cấp 2 và cấp 4
$stocks = (Get-Json "$VN/stocks?q=type:stock~status:listed~floor:HOSE,HNX,UPCOM&size=5000&fields=code,companyName,shortName,floor,indexCode").data
$ind = @{}; $ind4 = @{}
foreach ($g in (Get-Json "$VN/industry_classification?q=industryLevel:2&size=100").data) {
  foreach ($c in ($g.codeList -split ',')) { if ($c) { $ind[$c.Trim()] = $g.vietnameseName.Trim() } }
}
foreach ($g in (Get-Json "$VN/industry_classification?q=industryLevel:4&size=300").data) {
  foreach ($c in ($g.codeList -split ',')) { if ($c) { $ind4[$c.Trim()] = $g.vietnameseName.Trim() } }
}
# Sàn theo lịch chính thức (exchange-transfer.json), bản đang xuất bản để giữ mã và chỉ số mà nguồn tạm không trả trong đợt chuyển sàn
. (Join-Path $PSScriptRoot "exchange.ps1")
$XF = Read-Transfers (Join-Path $PSScriptRoot "exchange-transfer.json")
$pubU = $null; $pubW = $null
try { $pubU = Get-SiteJson "universe.json"; $pubW = Get-SiteJson "w5.json" } catch { "Không đọc được danh sách mã trên trang ($($_.Exception.Message))" }

# 2. Chỉ số thị trường 5 năm => lịch phiên chung D5, 260 phiên cuối là D
$ix5 = [ordered]@{}
foreach ($s in @("VNINDEX","VN30","HNX","UPCOM")) {
  $il = Get-IndexLast $XF $s; $ended = $il -and $ix5.VNINDEX -and (IsoOf $ix5.VNINDEX.t[-1]) -gt $il
  $j = $null; try { $j = Get-Json "https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=$s&from=$from&to=$to" } catch { if (-not $ended) { throw } }
  if ($ended) {
    # chỉ số đã dừng theo thông báo chính thức: giữ lịch sử đến phiên cuối, bỏ điểm nguồn vẫn ghi sau ngày dừng
    if ((-not $j -or -not $j.t -or -not $j.t.Count) -and $pubU -and $pubU.indices.$s) { $j = $pubU.indices.$s; "Chỉ số $s đã dừng, nguồn không còn trả: giữ lịch sử của bản đang xuất bản" }
    if ($j -and $j.t) {
      $e = $j.t.Count - 1; while ($e -ge 0 -and (IsoOf $j.t[$e]) -gt $il) { $e-- }
      if ($e -ge 0) { $j = [pscustomobject]@{ t = @($j.t[0..$e]); o = @($j.o[0..$e]); h = @($j.h[0..$e]); l = @($j.l[0..$e]); c = @($j.c[0..$e]); v = @($j.v[0..$e]) } }
    }
    if (-not $j -or -not $j.t -or -not $j.t.Count) { "Chỉ số $s đã dừng và không có lịch sử để giữ"; continue }
    "Chỉ số $s đã dừng sau phiên $il, lịch sử đến $(IsoOf $j.t[-1])"
  }
  $ix5[$s] = $j
}
$D5 = @($ix5.VNINDEX.t | % { [long]$_ })
$N5 = $D5.Count
$k0 = [Math]::Max(0, $N5 - $BARS)
$D = @($D5[$k0..($N5 - 1)])
$pos = @{}; for ($i = 0; $i -lt $N5; $i++) { $pos[$D5[$i]] = $i }
$indices = [ordered]@{}
foreach ($s in $ix5.Keys) {
  $j = $ix5[$s]; $k = [Math]::Max(0, $j.t.Count - $BARS); $e = $j.t.Count - 1
  $indices[$s] = [ordered]@{ t = @($j.t[$k..$e]); o = @($j.o[$k..$e] | % { R2 $_ }); h = @($j.h[$k..$e] | % { R2 $_ }); l = @($j.l[$k..$e] | % { R2 $_ }); c = @($j.c[$k..$e] | % { R2 $_ }); v = @($j.v[$k..$e]) }
}
# tuần: phiên cuối cùng của mỗi tuần (thứ Hai → thứ Sáu); tháng: phiên cuối cùng của mỗi tháng
$wIdx = @(); $mIdx = @()
for ($i = 0; $i -lt $N5; $i++) {
  $wk = [Math]::Floor(($D5[$i] / 86400 + 3) / 7)
  if ($i -eq $N5 - 1 -or [Math]::Floor(($D5[$i + 1] / 86400 + 3) / 7) -ne $wk) { $wIdx += $i }
  if ($i -eq $N5 - 1 -or (IsoOf $D5[$i + 1]).Substring(0, 7) -ne (IsoOf $D5[$i]).Substring(0, 7)) { $mIdx += $i }
}
$mIdx = @($mIdx | Select-Object -Last 60)
$monthDates = @($mIdx | % { IsoOf $D5[$_] })
# Danh sách mã theo sàn chính thức tại phiên cuối: bỏ mã trùng hai sàn, sửa sàn nguồn báo chậm, giữ mã chuyển sàn nguồn chưa trả
# Mã có trên trang nhưng nguồn không trả: hỏi lại nguồn từng mã. Chỉ khi nguồn ghi rõ "delisted" và không còn dòng "listed" nào mới coi là đã hủy niêm yết
$gone = @{}
if ($pubU) {
  $have = @{}; foreach ($s in $stocks) { $have[[string]$s.code] = 1 }; $lost = @($pubU.stocks | ? { -not $have[[string]$_.c] } | % { [string]$_.c })
  if ($lost.Count) {
    try {
      $st1 = @{}; for ($b = 0; $b -lt $lost.Count; $b += 100) { foreach ($x in (Get-Json "$VN/stocks?q=type:stock~code:$(($lost[$b..([Math]::Min($b + 99, $lost.Count - 1))]) -join ',')&size=1000&fields=code,status,floor,delistedDate").data) { $st1[[string]$x.code] = @($st1[[string]$x.code]) + @([string]$x.status) } }
      foreach ($c in $lost) { $q = @($st1[$c] | ? { $_ }); if ($q.Count -and -not ($q -contains "listed") -and ($q -contains "delisted")) { $gone[$c] = "nguồn ghi delisted" } }
    } catch { "Không hỏi được trạng thái $($lost.Count) mã vắng ($($_.Exception.Message)): giữ nguyên các mã này" }
  }
}
$rs = Resolve-Stocks $XF $stocks $(if ($pubU) { $pubU.stocks } else { $null }) (IsoOf $D[-1]) $gone
$stocks = $rs.stocks
$codes = @($stocks | % { $_.code })
"Mã: $($stocks.Count) (" + ((@($stocks | Group-Object floor | Sort-Object Name | % { "$($_.Name) $($_.Count)" })) -join ", ") + ")"
foreach ($k in @(@("dup", "trùng ở hai sàn, giữ một dòng"), @("late", "nguồn chưa đổi sàn, dùng sàn chính thức"), @("early", "nguồn đổi sàn trước ngày hiệu lực, dùng sàn chính thức"), @("kept", "chuyển sàn nhưng nguồn chưa trả, giữ theo bản đang xuất bản"), @("absent", "vắng khỏi danh sách của nguồn, chưa có bằng chứng hủy niêm yết, vẫn giữ"), @("gone", "nguồn xác nhận đã hủy niêm yết, bỏ khỏi danh sách"))) {
  $L = @($rs.log[$k[0]]); if ($L.Count) { "Danh mục: $($L.Count) mã $($k[1]): " + (($L | Select-Object -First 15) -join ",") }
}

if (-not $Only -or $Only -eq "prices") {
# 3. Lịch sử giá từng mã. Mặc định cập nhật tăng dần: lấy lịch sử đã xuất bản trên trang, mỗi mã chỉ tải khoảng 10 phiên
#    gần nhất rồi ghép vào. Tải lại đủ 5 năm khi: mã mới; nguồn điều chỉnh giá quá khứ (giá các phiên chồng lấn lệch nhau);
#    trang chưa có dữ liệu hoặc dữ liệu trên trang cũ quá 40 phiên; hoặc đặt biến FULL_REFRESH=1.
#    Ngoài ra tải lại đủ 5 năm (hàm ghép ở price-merge.ps1, kiểm thử ở tests/price-merge.tests.ps1):
#    - mã có sự kiện làm điều chỉnh giá (cổ tức tiền, cổ tức cổ phiếu, thưởng, quyền mua, chuyển đổi) hiệu lực trong 7 ngày gần nhất,
#      kể cả khi nguồn điều chỉnh các phiên đã nằm ngoài cửa sổ so khớp;
#    - đối chiếu định kỳ: mỗi lần chạy lấy 1/20 số mã theo vòng (mỗi mã khoảng 4 tuần một lần), ghép tăng dần như thường rồi so với
#      bản tải đủ 5 năm, ghi số mã lệch và dùng bản tải đủ, để sai lệch không tích lũy qua nhiều lần ghép.
. (Join-Path $PSScriptRoot "price-merge.ps1")
$hist = @{}; $week = [ordered]@{}
$cx = @{ D5 = $D5; pos = $pos; k0 = $k0; wIdx = $wIdx; ws = -1; oldD = $null; oldWt = $null; oPrev = 0 }
# 3a. Dữ liệu giá đã xuất bản
$old = $null; $ws = -1
if ($env:FULL_REFRESH -ne '1') {
  try {
    $ou = if ($pubU) { $pubU } else { Get-SiteJson "universe.json" }; $ow = if ($pubW) { $pubW } else { Get-SiteJson "w5.json" }
    $hn = @($ou.shards | % { "h-$_.json" }); $res = Get-Many @($hn | % { SiteUrl $_ }) 8
    $oh = @{}
    foreach ($nm in $hn) { $t = $res[(SiteUrl $nm)]; if (-not $t) { throw "Không đọc được $nm" }; foreach ($pp in ($t | ConvertFrom-Json).PSObject.Properties) { $oh[$pp.Name] = $pp.Value } }
    $wc = @{}; foreach ($pp in $ow.c.PSObject.Properties) { $wc[$pp.Name] = $pp.Value }
    $old = @{ D = @($ou.dates | % { [long]$_ }); h = $oh; wt = @($ow.t | % { [long]$_ }); wc = $wc }
    $res = $null
    $iL = $pos[$old.D[-1]]
    if ($null -ne $iL -and $iL -ge $N5 - 40) { $ws = [Math]::Max(0, [Math]::Min($N5 - 10, $iL - 3)) }
    else { "Dữ liệu giá trên trang cũ quá 40 phiên hoặc lệch lịch phiên: tải lại đủ 5 năm" }
  } catch { "Không dùng được dữ liệu giá trên trang ($($_.Exception.Message)): tải lại đủ 5 năm"; $old = $null; $ws = -1 }
}
# mã có sự kiện điều chỉnh giá hiệu lực trong 7 ngày gần nhất
$evAdj = @{}
if ($ws -ge 0) {
  try {
    $e0 = (Get-Date).AddDays(-7).ToString("yyyy-MM-dd"); $e1 = (Get-Date).ToString("yyyy-MM-dd")
    $j = (Get-Text "$VN/events?q=effectiveDate:gte:$e0~effectiveDate:lte:$e1~type:DIVIDEND,STOCKDIV,KINDDIV,ISSUE,CONVERT&size=2000&fields=code,type,effectiveDate" -Fast) | ConvertFrom-Json
    foreach ($e in $j.data) { if ($e.code) { $evAdj[[string]$e.code] = [string]$e.type } }
  } catch { "Không đọc được sự kiện quyền ($($_.Exception.Message)): chỉ dựa vào so khớp giá" }
}
# nhóm mã đối chiếu lần này: theo số phiên trong lịch, xoay vòng 20 nhóm
$recGroup = $N5 % 20
function RecGroupOf($c) { $h = 0; foreach ($ch in $c.ToCharArray()) { $h = ($h * 31 + [int]$ch) % 1000003 }; $h % 20 }
# 3b. Cập nhật tăng dần (song song 24 yêu cầu một lúc)
$full = New-Object System.Collections.Generic.List[string]
$nInc = 0; $nAdj = 0; $nEv = 0; $recInc = @{}
if ($ws -ge 0) {
  $cx.ws = $ws; $cx.oldD = $old.D; $cx.oldWt = $old.wt
  $cx.oPrev = if ($old.D.Count -gt 1) { $old.D[-2] } else { 0 }   # phiên cuối trên trang có thể là phiên đang giao dịch: không dùng để so
  $wFrom = $D5[$ws] - 1
  for ($b = 0; $b -lt $codes.Count; $b += 24) {
    $batch = $codes[$b..([Math]::Min($b + 23, $codes.Count - 1))]
    $tasks = @{}
    foreach ($c in $batch) { if ($old.h[$c] -and $old.wc[$c] -and -not $evAdj[$c]) { $tasks[$c] = $http.GetStringAsync("https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=$c&from=$wFrom&to=$to") } }
    foreach ($c in $batch) {
      if ($evAdj[$c] -and $old.h[$c]) { $nEv++; $full.Add($c); continue }
      if (-not $tasks[$c]) { $full.Add($c); continue }
      try { $j = $tasks[$c].GetAwaiter().GetResult() | ConvertFrom-Json } catch { $full.Add($c); continue }
      $r = Merge-Inc $cx $old.h[$c] $old.wc[$c] $j
      if (-not $r.ok) { if ($r.why -eq "adj") { $nAdj++ }; $full.Add($c); continue }
      if ((RecGroupOf $c) -eq $recGroup) { $recInc[$c] = $r; $full.Add($c); continue }   # đối chiếu: so với bản tải đủ ở bước 3c
      $hist[$c] = $r.hist; $week[$c] = $r.week; $nInc++
    }
  }
} else { foreach ($c in $codes) { $full.Add($c) } }
# 3c. Tải đủ 5 năm cho các mã còn lại (song song 16 yêu cầu một lúc)
$recBad = @(); $kept0 = @()
for ($b = 0; $b -lt $full.Count; $b += 16) {
  $batch = $full.GetRange($b, [Math]::Min(16, $full.Count - $b))
  $tasks = @{}
  foreach ($c in $batch) { $tasks[$c] = $http.GetStringAsync("https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=$c&from=$from&to=$to") }
  foreach ($c in $batch) {
    $f = $null; try { $f = Build-Full $cx ($tasks[$c].GetAwaiter().GetResult() | ConvertFrom-Json) } catch { }
    $ri = $recInc[$c]
    if (-not $f) {   # tải đủ lỗi: dùng bản ghép; nguồn không còn trả lịch sử thì giữ lịch sử đã xuất bản (phiên mới lấp giá cũ, khối lượng 0; cổng dữ liệu sẽ ghi là thiếu bản ghi)
      if ($ri) { $hist[$c] = $ri.hist; $week[$c] = $ri.week; $nInc++ }
      elseif ($ws -ge 0 -and $old.h[$c] -and $old.wc[$c]) { try { $x = $old.h[$c]; $r = Merge-Inc $cx $x $old.wc[$c] ([pscustomobject]@{ t = @($old.D[[int]$x.s + $x.c.Count - 1]); o = @($x.o[-1]); h = @($x.h[-1]); l = @($x.l[-1]); c = @($x.c[-1]); v = @($x.v[-1]) }); if ($r.ok) { $hist[$c] = $r.hist; $week[$c] = $r.week; $kept0 += $c } } catch { } }
      continue
    }
    if ($ri) { $dif = Compare-Hist $cx $ri $f; if ($dif.days -or $dif.weeks) { $recBad += "$c ($($dif.days) phiên, $($dif.weeks) tuần)" } }
    if ($f.hist) { $hist[$c] = $f.hist }; $week[$c] = $f.week
  }
}
$old = $null; $oh = $null
"Có lịch sử: $($hist.Count) (ghép tăng dần $nInc mã, tải đủ 5 năm $($full.Count) mã: $nAdj mã do nguồn điều chỉnh giá, $nEv mã có sự kiện quyền 7 ngày qua, $($recInc.Count) mã đối chiếu định kỳ nhóm $recGroup/20)"
if ($recInc.Count) { if ($recBad.Count) { "Đối chiếu định kỳ: $($recBad.Count)/$($recInc.Count) mã ghép tăng dần lệch bản tải đủ, đã thay bằng bản tải đủ: " + (($recBad | Select-Object -First 20) -join ", ") } else { "Đối chiếu định kỳ: $($recInc.Count) mã ghép tăng dần khớp bản tải đủ" } }
# phiên tạm ngừng để chuyển sàn: khối lượng rỗng, không phải phiên thanh khoản bằng 0
$Diso = @($D | % { IsoOf $_ }); $nHalt = 0; foreach ($c in @($hist.Keys)) { $nHalt += Set-Halt $XF $c $hist[$c] $Diso }
if ($nHalt) { "Chuyển sàn: $nHalt lượt mã × phiên tạm ngừng được ghi khối lượng rỗng" }
$wT = @($wIdx | % { $D5[$_] })
$wix = [ordered]@{}; foreach ($s in $ix5.Keys) { $wix[$s] = Get-WeekIndex $wT $ix5[$s].t $ix5[$s].c $(if ($pubW) { $pubW.t } else { $null }) $(if ($pubW) { $pubW.idx.$s } else { $null }) }
Save "w5.json" ([ordered]@{ t = @($wIdx | % { $D5[$_] }); idx = $wix; c = $week }) 4

# 4. Chỉ số tài chính quý gần nhất theo lô 40 mã (VNDirect ratios)
$fund = @{}
$map = [ordered]@{
  "51003"="mcap"; "51006"="pe"; "51007"="beta"; "51012"="pb"; "51023"="bvps"; "51030"="eqg"; "51033"="dy"; "51055"="eqg3";
  "52001"="roa"; "52002"="roe"; "52005"="npg"; "52015"="np"; "52016"="rev"; "52021"="nm";
  "53006"="gm"; "53007"="eps"; "53023"="lg"; "53030"="rg"; "53031"="rg3"; "53032"="rgq"; "53034"="npg3"; "53035"="npgq";
  "53038"="cfo2"; "53041"="divn"; "53043"="payout"; "53044"="esop"; "53047"="capr"; "53048"="ar"; "53049"="ir";
  "53051"="msr"; "53053"="msp"; "53060"="cfor";
  "54018"="de"; "55001"="cr"; "55002"="car"; "56006"="ncash"; "56007"="eqa";
  "57012"="ldr"; "57016"="npl"; "57017"="cov"; "57031"="cc"; "57050"="nim"; "57052"="fown"; "57066"="ff"
}
$DK = @("mcap","eps","npg","npg3","npgq","payout","rg","rg3","cfor","roe","de","ncash","nm","gm")
$items = ($map.Keys) -join ','
$urls = @(); for ($b = 0; $b -lt $codes.Count; $b += 40) { $urls += "$VN/ratios/latest?filter=itemCode:$items&where=code:$((($codes[$b..([Math]::Min($b + 39, $codes.Count - 1))]) -join ','))&order=reportDate&fields=code,itemCode,value,reportDate&size=5000" }
$res = Get-Many $urls 6
foreach ($u in $urls) {
  if (-not $res[$u]) { continue }
  foreach ($row in ($res[$u] | ConvertFrom-Json).data) {
    if ($null -eq $row.value) { continue }
    if (-not $fund[$row.code]) { $fund[$row.code] = [ordered]@{} }
    $k = $map[[string]$row.itemCode]; if ($k) { $fund[$row.code][$k] = [double]("{0:G5}" -f [double]$row.value) }
    if ([string]$row.itemCode -eq "52002") { $fund[$row.code]["fsDate"] = $row.reportDate }
    if ($k -in $DK) { if (-not $fund[$row.code]["d"]) { $fund[$row.code]["d"] = [ordered]@{} }; $fund[$row.code]["d"][$k] = [string]$row.reportDate }   # kỳ của chỉ tiêu: fund-fix.js dùng để bỏ số cũ
  }
}

# 5. Giá tham chiếu/trần/sàn phiên gần nhất
$lastDate = IsoOf $D[-1]
$band = @{}
foreach ($p in (Get-Json "$VN/stock_prices?q=date:$lastDate~type:STOCK&size=5000&fields=code,basicPrice,ceilingPrice,floorPrice").data) {
  $band[$p.code] = @((R2 $p.basicPrice), (R2 $p.ceilingPrice), (R2 $p.floorPrice))
}

# 6. Ghi file giá ngày và danh sách mã
$shards = @{}
$list = @()
foreach ($st in ($stocks | Sort-Object code)) {
  $c = $st.code; if (-not $hist[$c]) { continue }
  $sh = $c.Substring(0,1)
  if (-not $shards[$sh]) { $shards[$sh] = [ordered]@{} }
  $shards[$sh][$c] = $hist[$c]
  $nm = if ($st.shortName) { $st.shortName } else { $st.companyName }
  $row = [ordered]@{ c = $c; n = ([string]$nm).Trim(); f = $st.floor; i = $ind[$c]; i4 = $ind4[$c]; x = $st.indexCode; fu = $fund[$c]; b = $band[$c] }
  if ($st.ms) { $row.ms = $st.ms }               # ngày bắt đầu vắng khỏi danh sách của nguồn
  if ($st.srcFloor) { $row.fs = $st.srcFloor }   # sàn nguồn đang báo khi khác lịch chính thức
  $list += , $row
}
foreach ($k in $shards.Keys) { Save "h-$k.json" $shards[$k] 4 }
Save "universe.json" ([ordered]@{ updated = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK"); source = "VNDirect"; dates = $D; bandDate = $lastDate; indices = $indices; shards = @($shards.Keys | Sort-Object); stocks = $list })
}

if (-not $Only -or $Only -eq "fq") {
# 7. 20 quý chỉ số tài chính và P/E, P/B cuối tháng 5 năm
#   Dùng lại bản trên trang (tiết kiệm khoảng 2,5 phút), chỉ tải lại riêng những mã có sự kiện:
#   - "dấu vân tay" các chỉ số quý gần nhất của mã (ngày báo cáo, ROE, ROA, LNST, doanh thu, EPS, biên lợi nhuận, nợ…, lấy ở bước 4)
#     khác lần trước: doanh nghiệp có BCTC quý mới, hoặc BCTC điều chỉnh, đính chính đã vào dữ liệu VNDirect;
#   - công bố thông tin loại BCTC trong 10 ngày gần nhất (kho data/a/disc), trừ thông báo ký hợp đồng kiểm toán:
#     bắt sớm cả khi VNDirect chưa cập nhật chỉ số.
#   Dự phòng: tải lại toàn bộ khi bản trên trang cũ 7 ngày, khi sang tháng mới, hoặc khi xuất hiện quý mới chưa có trong bảng.
#   Điểm nghiên cứu, định giá và các chỉ số tài chính trên trang tính lại từ tệp này mỗi khi mở trang.
$vnD = [DateTime]::UtcNow.AddHours(7)
$qmap = [ordered]@{ "52002"="roe"; "52001"="roa"; "52015"="np"; "52016"="rev"; "52005"="npg"; "53030"="rg"; "53006"="gm"; "52021"="nm"; "53007"="eps"; "54018"="de"; "57050"="nim"; "57016"="npl" }
$mmap = [ordered]@{ "51006"="pe"; "51012"="pb" }
$qFrom = (Get-Date).AddMonths(-63).ToString("yyyy-MM-dd")
$codeSet = New-Object 'System.Collections.Generic.HashSet[string]'; foreach ($c in $codes) { [void]$codeSet.Add($c) }
# dấu vân tay chỉ số quý gần nhất (bỏ các chỉ số đổi theo giá như vốn hóa, P/E, P/B, tỷ suất cổ tức)
$FPK = @("fsDate","roe","roa","np","rev","eps","gm","nm","de","bvps","nim","npl","cfo2")
$sha = [Security.Cryptography.SHA1]::Create()
function FpOf($fu) {
  $s = (@($FPK | % { [string]$fu[$_] }) -join "|")
  (($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($s)) | Select-Object -First 6 | % { $_.ToString("x2") }) -join "")
}
$fpNew = [ordered]@{}
if ($fund) { foreach ($c in ($fund.Keys | Sort-Object)) { if ($fund[$c].fsDate) { $fpNew[$c] = FpOf $fund[$c] } } }
# Tải 20 quý (lô 10 mã) và P/E, P/B cuối tháng (lô 40 mã) của một danh sách mã → @{ rows = mã → @{ "chỉ tiêu|ngày" = giá trị }; qDates }
function Fetch-Fq($list) {
  $fq = @{}; $qDates = @{}; $failed = 0
  $urls = @(); for ($b = 0; $b -lt $list.Count; $b += 10) { $urls += "$VN/ratios?q=code:$((($list[$b..([Math]::Min($b + 9, $list.Count - 1))]) -join ','))~itemCode:$(($qmap.Keys) -join ',')~reportDate:gte:$qFrom&size=5000&fields=code,itemCode,value,reportDate" }
  $res = Get-Many $urls 6
  foreach ($u in $urls) {
    if (-not $res[$u]) { $failed++; continue }
    foreach ($row in ($res[$u] | ConvertFrom-Json).data) {
      if ($null -eq $row.value) { continue }
      $d = [string]$row.reportDate; if ($d.Substring(5) -notin @("03-31","06-30","09-30","12-31")) { continue }
      $qDates[$d] = 1
      if (-not $fq[$row.code]) { $fq[$row.code] = @{} }
      $fq[$row.code][$qmap[[string]$row.itemCode] + "|" + $d] = G4 $row.value
    }
  }
  $urls = @(); for ($b = 0; $b -lt $list.Count; $b += 40) { $urls += "$VN/ratios?q=code:$((($list[$b..([Math]::Min($b + 39, $list.Count - 1))]) -join ','))~itemCode:51006,51012~reportDate:$($monthDates -join ',')&size=5000&fields=code,itemCode,value,reportDate" }
  $res = Get-Many $urls 6
  foreach ($u in $urls) {
    if (-not $res[$u]) { $failed++; continue }
    foreach ($row in ($res[$u] | ConvertFrom-Json).data) {
      if ($null -eq $row.value) { continue }
      if (-not $fq[$row.code]) { $fq[$row.code] = @{} }
      $fq[$row.code][$mmap[[string]$row.itemCode] + "|" + [string]$row.reportDate] = G4 $row.value
    }
  }
  @{ rows = $fq; qDates = $qDates; failed = $failed }
}
function Build-Fq($h, $qd) {
  $o = [ordered]@{}
  foreach ($k in $qmap.Values) { $a = @($qd | % { $h["$k|$_"] }); if (@($a | ? { $null -ne $_ }).Count) { $o[$k] = $a } }
  foreach ($k in $mmap.Values) { $a = @($monthDates | % { $h["$k|$_"] }); if (@($a | ? { $null -ne $_ }).Count) { $o[$k] = $a } }
  $o
}
$fqKeep = $null
if ($env:FULL_REFRESH -ne '1') {
  try {
    $pf = Get-SiteJson "fq.json"
    $age = if ($pf.u) { ($vnD.Date - [datetime]::ParseExact([string]$pf.u, "yyyy-MM-dd", $null)).TotalDays } else { 999 }
    # điểm cuối của m là phiên gần nhất (chưa hết tháng): các tháng đã khép lại phải trùng nhau
    if ($pf.m -and $pf.m.Count -eq $monthDates.Count -and $pf.m[-2] -eq $monthDates[-2] -and $age -lt 7) { $fqKeep = $pf }
  } catch { }
}
$evLog = ""
if ($fqKeep) {
  # sự kiện theo từng mã
  $ev = [ordered]@{}
  if ($fqKeep.fp -and $fpNew.Count) {
    foreach ($c in $fpNew.Keys) { $o = $fqKeep.fp.$c; if ($null -ne $o -and $o -ne $fpNew[$c]) { $ev[$c] = "fp" } elseif ($null -eq $o -and -not $fqKeep.s.$c) { $ev[$c] = "fp" } }
  }
  $cut = $vnD.AddDays(-10).ToString("yyyy-MM-dd")
  foreach ($mo in @(@($vnD.ToString("yyyy-MM"), $vnD.AddDays(-10).ToString("yyyy-MM")) | Select-Object -Unique)) {
    try { $dj = Get-SiteJson "a/disc/$mo.json" } catch { continue }
    foreach ($r in $dj.r) {
      if ([string]$r[2] -ne "financialstatement" -or [string]$r[3] -lt $cut) { continue }
      if ([string]$r[6] -match "(?i)hợp đồng (dịch vụ )?kiểm toán|lựa chọn (công ty|đơn vị) kiểm toán") { continue }
      $c = [string]$r[1]; if (-not $ev.Contains($c)) { $ev[$c] = "disc" }
    }
  }
  $evCodes = @($ev.Keys | ? { $codeSet.Contains($_) })
  if ($evCodes.Count) {
    $r = Fetch-Fq $evCodes
    $newQ = @($r.qDates.Keys | ? { $_ -gt [string]$fqKeep.q[-1] } | Sort-Object)
    if ($newQ.Count) { "Lịch sử chỉ số: có quý mới $($newQ -join ', ') chưa có trong bảng, tải lại toàn bộ"; $fqKeep = $null }
    else {
      $nUp = 0
      foreach ($c in $evCodes) {
        $h = $r.rows[$c]; if (-not $h) { continue }
        $o = Build-Fq $h @($fqKeep.q); if (-not $o.Count) { continue }
        $fqKeep.s | Add-Member -NotePropertyName $c -NotePropertyValue ([pscustomobject]$o) -Force; $nUp++
      }
      $nFp = @($evCodes | ? { $ev[$_] -eq "fp" }).Count; $nDisc = $evCodes.Count - $nFp
      $evLog = "; tải lại theo sự kiện $nUp/$($evCodes.Count) mã ($nFp mã đổi chỉ số quý gần nhất, $nDisc mã có công bố BCTC 10 ngày qua: " + (($evCodes | Select-Object -First 15) -join ",") + $(if ($evCodes.Count -gt 15) { ",…" }) + ")" + $(if ($r.failed) { ", $($r.failed) yêu cầu lỗi" })
    }
  }
}
if ($fqKeep) {
  # P/E, P/B của phiên gần nhất cho mọi mã
  $last = $monthDates[-1]; $cur = @{}
  $urls = @(); for ($b = 0; $b -lt $codes.Count; $b += 40) { $urls += "$VN/ratios?q=code:$((($codes[$b..([Math]::Min($b + 39, $codes.Count - 1))]) -join ','))~itemCode:51006,51012~reportDate:$last&size=5000&fields=code,itemCode,value" }
  $res = Get-Many $urls 6
  foreach ($u in $urls) { if ($res[$u]) { foreach ($row in ($res[$u] | ConvertFrom-Json).data) { if ($null -ne $row.value) { $cur["$($row.code)|$(if ([string]$row.itemCode -eq '51006') { 'pe' } else { 'pb' })"] = G4 $row.value } } } }
  foreach ($pp in $fqKeep.s.PSObject.Properties) { foreach ($k in @("pe", "pb")) { $a = $pp.Value.$k; if ($a) { $a[$a.Count - 1] = $cur["$($pp.Name)|$k"] } } }
  $fqKeep.m[$fqKeep.m.Count - 1] = $last
  # lần đầu chưa có dấu vân tay thì ghi lại để so ở lần sau; chạy riêng phần fq (không có bước 4) thì giữ bản cũ
  if ($fpNew.Count) { $fqKeep | Add-Member -NotePropertyName fp -NotePropertyValue ([pscustomobject]$fpNew) -Force }
  Save "fq.json" $fqKeep 4
  "Lịch sử chỉ số: dùng lại bản ngày $($fqKeep.u) ($(@($fqKeep.s.PSObject.Properties).Count) mã)$evLog; tải lại toàn bộ khi bản này cũ 7 ngày hoặc sang tháng mới"
} else {
  $r = Fetch-Fq $codes
  $qd = @($r.qDates.Keys | Sort-Object | Select-Object -Last 20)
  $fqOut = [ordered]@{}
  foreach ($c in ($r.rows.Keys | Sort-Object)) { $o = Build-Fq $r.rows[$c] $qd; if ($o.Count) { $fqOut[$c] = $o } }
  $out = [ordered]@{ u = $vnD.ToString("yyyy-MM-dd"); q = $qd; m = $monthDates; s = $fqOut }
  if ($fpNew.Count) { $out.fp = $fpNew }
  Save "fq.json" $out 4
  "Lịch sử chỉ số: tải lại toàn bộ $($fqOut.Count) mã, $($qd.Count) quý, $($monthDates.Count) tháng" + $(if ($r.failed) { ", $($r.failed) yêu cầu lỗi" })
}
}

if (-not $Only -or $Only -eq "recs") {
# 8. Khuyến nghị, giá mục tiêu của các công ty chứng khoán 12 tháng gần nhất (VNDirect tổng hợp từ Bloomberg và các CTCK)
$rFrom = (Get-Date).AddMonths(-12).ToString("yyyy-MM-dd")
$recs = [ordered]@{}
foreach ($r in ((Get-Json "$VN/recommendations?q=reportDate:gte:$rFrom&sort=reportDate:desc&size=10000").data)) {
  if (-not $recs[$r.code]) { $recs[$r.code] = @() }
  $recs[$r.code] += ,@($r.firm, $r.type, $r.reportDate, (R2 $r.reportPrice), (R2 $r.targetPrice))
}
Save "recs.json" ([ordered]@{ from = $rFrom; s = $recs }) 4
"Khuyến nghị CTCK: $($recs.Count) mã"
}

if (-not $Only -or $Only -eq "macro") {
# 9. Vĩ mô và dữ liệu dẫn dắt ngành.
#   - Mỗi chuỗi số liệu tải và xử lý lỗi riêng: chuỗi này lỗi không kéo theo chuỗi khác.
#   - Mỗi yêu cầu thử tối đa 2 lần (HttpClient rồi curl), nguồn hay chặn máy chủ GitHub chờ tối đa 15 giây mỗi lần.
#   - Bộ ngắt theo máy chủ: trong một lần chạy, máy chủ lỗi 2 yêu cầu liên tiếp mà chưa có yêu cầu nào thành công thì bỏ
#     các chuỗi còn lại của máy chủ đó; qua các lần chạy, máy chủ hỏng hoàn toàn 3 lần liên tiếp thì tạm dừng 24 giờ rồi thử lại.
#   - Chuỗi lỗi thì giữ số liệu hợp lệ gần nhất của lần trước và ghi thời điểm bắt đầu dùng số cũ (sstale, stale) để trang hiển thị.
$macro = [ordered]@{ updated = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK"); src = [ordered]@{} }
$since = (Get-Date).AddYears(-3).ToString("yyyy-MM-dd")
. (Join-Path $PSScriptRoot "cb.ps1")
# Norm-Dates: ConvertFrom-Json tự đổi chuỗi ngày thành DateTime; đưa về chuỗi như lúc ghi để không ra định dạng Mỹ
try { $prev = Norm-Dates (Get-SiteJson "macro.json") } catch { $prev = $null }
$nowU = [DateTime]::UtcNow
$prevDay = if ($prev -and $prev.updated) { ([string]$prev.updated).Substring(0, 10) } else { $nowU.ToString("yyyy-MM-dd") }
$health = @{}
if ($prev -and $prev.health) { foreach ($p in $prev.health.PSObject.Properties) { $health[$p.Name] = CB-Load $p.Value } }
$runFail = @{}; $runOk = @{}; $runTried = @{}; $runErr = @{}; $runRA = @{}; $runTrialFail = @{}; $runLast = @{}
# Giãn cách tối thiểu giữa 2 yêu cầu tới cùng máy chủ (mili giây), theo giới hạn truy cập của nguồn
$hostGap = @{ "www.federalreserve.gov" = 1000; "home.treasury.gov" = 1000; "api.imf.org" = 1000; "www.nso.gov.vn" = 1000; "portal.vietcombank.com.vn" = 300000; "vietstride.pages.dev" = 0 }
# Bộ ngắt theo máy chủ: xem cb.ps1 (chỉ thử lại theo nextTry, không thăm dò khi đang tạm dừng, xử lý riêng từng loại lỗi)
# -Own: máy chủ của chính trang (/api/sbv). Vẫn qua bộ ngắt như mọi nguồn (lỗi mạng, 5xx, 429, hết giờ chờ của trang).
#   Riêng 401 của chính trang không làm tạm dừng: đó là bản triển khai đang chạy chưa nhận khóa máy chạy (vd ngay sau khi đổi mã), không phải nguồn từ chối;
#   ghi rõ trong src. Bộ ngắt cho từng trang NHNN nằm trong functions/api/sbv.js (ghi lỗi vào bộ đệm Cloudflare theo loại lỗi).
function Get-Src($url, [switch]$Fast, [switch]$Json, $Headers = $null, [switch]$Own) {
  $h = ([uri]$url).Host
  $hs = $health[$h]
  $g = CB-Gate $hs $nowU
  if ($g -eq "closed") { throw "nguồn $h tạm dừng tới $($hs.nextTry) ($($hs.cls), đợt hỏng thứ $($hs.fail))" }
  if ($runTrialFail[$h]) { throw "nguồn $($h): lần thử lại đầu tiên đã hỏng, ngừng trong lần chạy này" }
  if ([int]$runFail[$h] -ge 2 -and -not $runOk[$h]) { throw "nguồn $h lỗi liên tiếp trong lần chạy này, bỏ qua" }
  $gap = if ($hostGap.ContainsKey($h)) { $hostGap[$h] } else { 250 }
  if ($runLast[$h]) { $w = $gap - ([DateTime]::UtcNow - $runLast[$h]).TotalMilliseconds; if ($w -gt 0) { if ($w -gt 60000) { throw "nguồn $h chỉ cho 1 yêu cầu mỗi $([int]($gap/60000)) phút" }; Start-Sleep -Milliseconds ([int]$w) } }
  $runTried[$h] = 1; $runLast[$h] = [DateTime]::UtcNow
  try { $t = Get-Text $url -Fast:$Fast -Headers $Headers } catch {
    if ($Own -and $_.Exception.Message -match "\b401\b") { $runTried.Remove($h); throw }
    $runFail[$h] = [int]$runFail[$h] + 1; $runErr[$h] = $_.Exception.Message; $runRA[$h] = $script:lastRetryAfter
    if ($g -eq "trial" -and -not $runOk[$h]) { $runTrialFail[$h] = 1 }
    throw }
  $runFail[$h] = 0; $runOk[$h] = 1
  if ($g -eq "trial" -and -not $runOk["$h|logged"]) { $runOk["$h|logged"] = 1; Write-Host "Thử lại $($h) theo nextTry: nguồn đã hồi phục" }
  if ($Json) { return , ($t | ConvertFrom-Json) }
  $t
}
function Weekly($pairs) {   # [[iso, value]…] tăng dần → giá trị cuối mỗi tuần
  $o = [ordered]@{}; foreach ($p in $pairs) { $d = [datetime]::ParseExact($p[0], "yyyy-MM-dd", $null); $k = $d.AddDays(-(([int]$d.DayOfWeek + 6) % 7)).ToString("yyyy-MM-dd"); $o[$k] = @($p[0], $p[1]) }
  @($o.Values)
}
function Short($s) { $s = [string]$s; if ($s.Length -gt 90) { $s.Substring(0, 90) + "…" } else { $s } }
$sstale = [ordered]@{}
# Chuỗi thiếu ở lần này: lấy lại số của lần trước (nếu có) và ghi ngày bắt đầu dùng số cũ
function Keep-Series($group, $cur, $prevGroup) {
  if (-not $prevGroup) { return }
  foreach ($p in $prevGroup.PSObject.Properties) {
    if ($cur.Contains($p.Name)) { continue }
    $cur[$p.Name] = $p.Value
    $k = "$group.$($p.Name)"
    $sstale[$k] = if ($prev.sstale -and $prev.sstale.$k) { [string]$prev.sstale.$k } else { $prevDay }
  }
}
function Status($cur, $want, $errs, $extra) {
  $n = @($want | ? { $cur.Contains($_) }).Count
  $s = if ($n) { "ok $n/$(@($want).Count)" } else { "lỗi" }
  if ($extra) { $s += " ($extra)" }
  if (@($errs).Count) {   # gộp các chuỗi cùng nguyên nhân: "A, B: nguồn … tạm dừng tới …"
    $g = [ordered]@{}; foreach ($e in @($errs)) { $i = ([string]$e).IndexOf(": "); $id = if ($i -gt 0) { $e.Substring(0, $i) } else { "" }; $why = Short $(if ($i -gt 0) { $e.Substring($i + 2) } else { $e }); if (-not $g.Contains($why)) { $g[$why] = @() }; $g[$why] += $id }
    $s += $(if ($n) { "; " } else { ": " }) + "thiếu " + ((@($g.Keys) | % { ((@($g[$_]) | ? { $_ }) -join ", ") + ": " + $_ }) -join "; ")
  }
  $s
}

# 9a. Hàng hóa và tỷ giá (VNDirect): mỗi mã hàng hóa một yêu cầu, mã nào lỗi thì giữ số cũ của mã đó
$com = [ordered]@{}; $comErr = @()
$cl = @("GEN1ST_BRENT_OIL","GEN1ST_WTI_OIL","GEN1ST_N_GAS","HRC_3MM_EXPORT","GEN1ST_TIO","SPOT_IRON_QINGDAO","SPOT_GOLDS","GEN1ST_RUB_TCM","GEN1ST_RUB_SHAI","GEN1ST_SUGAR11","GEN1ST_COTTON2","GEN1ST_COFF_C","GEN1ST_COPPER","GEN1ST_ALUMI","GEN1ST_SOY_MEAL","GEN1ST_CORN")
$cu = [ordered]@{}
foreach ($c in $cl) { $cu[$c] = "$VN/commodities?q=code:$c~locale:EN_GB~tradingDate:gte:$since&sort=tradingDate:asc&size=2000&fields=code,commonName,tradingDate,closePrice" }
foreach ($c in @("USD_VND","CNY_VND")) { $cu[$c] = "$VN/currencies?q=code:$c~tradingDate:gte:$since&sort=tradingDate:asc&size=2000&fields=code,tradingDate,closePrice,locale" }
$res = Get-Many @($cu.Values) 6
foreach ($c in $cu.Keys) {
  $txt = $res[$cu[$c]]
  if (-not $txt) { try { $txt = Get-Text $cu[$c] } catch { $comErr += "$($c): $($_.Exception.Message)"; continue } }   # thử lại riêng mã lỗi
  try {
    $rows = @(($txt | ConvertFrom-Json).data | ? { $_.closePrice -gt 0 }); if (-not $rows.Count) { $comErr += "$($c): rỗng"; continue }
    $seen = @{}; $pairs = @(); foreach ($r in $rows) { if ($seen[$r.tradingDate]) { continue }; $seen[$r.tradingDate] = 1; $pairs += ,@([string]$r.tradingDate, (G4 $r.closePrice)) }
    $com[$c] = Weekly $pairs
  } catch { $comErr += "$($c): $($_.Exception.Message)" }
}
$macro.src.vnd = Status $com @($cu.Keys) $comErr ""
Keep-Series "com" $com $(if ($prev) { $prev.com })
$macro.com = $com

# 9b. Mỹ: chuỗi tuần = trung bình các ngày trong tuần kết thúc thứ Sáu (như FRED fq=Weekly Ending Friday, fam=avg),
#     bỏ tuần chưa kết thúc (chưa chốt). Nguồn thay thế chỉ dùng khi CÙNG định nghĩa, đơn vị, kỳ hạn:
#   DFF      lãi suất hiệu dụng (EFFR): FRED; thay thế: NY Fed EFFR (nguồn gốc của DFF)
#   DGS2/10  lợi suất TPCP kỳ hạn cố định (CMT): FRED; thay thế: Bộ Tài chính Mỹ, đường cong lợi suất par (nguồn gốc của H.15/DGS)
#   DTWEXBGS chỉ số USD rộng danh nghĩa (Jan 2006 = 100): FRED; thay thế: Fed H.10 hằng tuần (nguồn gốc của DTWEXBGS)
#   DXY      chỉ số ICE 6 đồng tiền: Yahoo, là chỉ tiêu KHÁC, chỉ dùng khi chưa có chỉ số rộng và ghi rõ là DXY
#   Biên lãi suất mục tiêu FOMC: trang Fed (quyết định FOMC), đối chiếu targetRateFrom/To của NY Fed
function WeeklyAvg($pairs, [switch]$KeepOpen) {
  $g = [ordered]@{}; $todayUs = [DateTime]::UtcNow.AddHours(-5).ToString("yyyy-MM-dd")
  foreach ($p in $pairs) { $d = [datetime]::ParseExact($p[0], "yyyy-MM-dd", $null); $f = $d.AddDays((5 - [int]$d.DayOfWeek + 7) % 7).ToString("yyyy-MM-dd"); if (-not $g.Contains($f)) { $g[$f] = New-Object System.Collections.ArrayList }; [void]$g[$f].Add([double]$p[1]) }
  @($g.Keys | Sort-Object | ? { $KeepOpen -or $_ -lt $todayUs } | % { ,@($_, (G4 (($g[$_] | Measure-Object -Average).Average))) })
}
$IC = [Globalization.CultureInfo]::InvariantCulture
$fred = [ordered]@{}; $fsrc = [ordered]@{}; $fErr = @()
foreach ($id in @("DFF","DGS2","DGS10","DTWEXBGS")) {
  try {
    $lines = (Get-Src "https://fred.stlouisfed.org/graph/fredgraph.csv?id=$id&cosd=$since&fq=Weekly%2C%20Ending%20Friday&fam=avg" -Fast) -split "`n" | Select-Object -Skip 1
    $pairs = @(); foreach ($ln in $lines) { $p = $ln.Trim() -split ','; if ($p.Count -eq 2 -and $p[1] -ne '.' -and $p[1] -ne '') { $pairs += ,@($p[0], (G4 ([double]::Parse($p[1], $IC)))) } }
    if ($pairs.Count) { $fred[$id] = $pairs; $fsrc[$id] = "FRED" } else { $fErr += "FRED $($id): rỗng" }
  } catch { $fErr += "FRED $($id): $($_.Exception.Message)" }
}
# NY Fed EFFR: luôn tải (thay thế DFF khi FRED lỗi; đối chiếu biên mục tiêu với quyết định FOMC)
try {
  $j = Get-Src "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=$since&endDate=$((Get-Date).ToString('yyyy-MM-dd'))" -Fast -Json
  $rr = @($j.refRates | Sort-Object effectiveDate)
  if (-not $fred.Contains("DFF")) { $pairs = @($rr | % { ,@([string]$_.effectiveDate, [double]$_.percentRate) }); if ($pairs.Count) { $fred.DFF = WeeklyAvg $pairs; $fsrc.DFF = "NY Fed" } }
  $lt = $rr | ? { $null -ne $_.targetRateFrom } | Select-Object -Last 1
  if ($lt) { $macro.nyTarget = [ordered]@{ d = [string]$lt.effectiveDate; lo = [double]$lt.targetRateFrom; hi = [double]$lt.targetRateTo; effr = [double]$lt.percentRate } }
} catch { $fErr += "NY Fed: $($_.Exception.Message)" }
# Bộ Tài chính Mỹ: lợi suất par theo ngày (năm nay và năm trước), cùng định nghĩa với DGS2, DGS10
if (-not ($fred.Contains("DGS2") -and $fred.Contains("DGS10"))) {
  try {
    $tp = @{ "2 Yr" = New-Object System.Collections.ArrayList; "10 Yr" = New-Object System.Collections.ArrayList }
    foreach ($y in @(((Get-Date).Year - 1), (Get-Date).Year)) {
      $csv = (Get-Src "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/$y/all?type=daily_treasury_yield_curve&field_tdr_date_value=$y&page&_format=csv") -split "`n"
      $hd = @($csv[0].Trim() -split ',' | % { $_.Trim('"') })
      foreach ($ln in ($csv | Select-Object -Skip 1)) { $c = $ln.Trim() -split ','; if ($c.Count -lt $hd.Count) { continue }
        $d = [datetime]::ParseExact($c[0].Trim('"'), "MM/dd/yyyy", $IC).ToString("yyyy-MM-dd")
        foreach ($k in @("2 Yr", "10 Yr")) { $i = [array]::IndexOf($hd, $k); if ($i -ge 0 -and $c[$i] -ne "") { [void]$tp[$k].Add(@($d, [double]::Parse($c[$i], $IC))) } } }
    }
    foreach ($m in @(@("DGS2", "2 Yr"), @("DGS10", "10 Yr"))) { if (-not $fred.Contains($m[0]) -and $tp[$m[1]].Count) { $fred[$m[0]] = WeeklyAvg (@($tp[$m[1]]) | Sort-Object { $_[0] }); $fsrc[$m[0]] = "US Treasury" } }
  } catch { $fErr += "US Treasury: $($_.Exception.Message)" }
}
# Fed H.10: chỉ số USD rộng theo ngày trong bản tin tuần; lần đầu nạp lùi 28 tuần, sau đó chỉ tải bản tin mới nhất
function H10-Parse([string]$html) {
  $t = [regex]::Replace([regex]::Replace($html, "<[^>]+>", " "), "\s+", " ")
  $rd = [regex]::Match($t, "Release Date: ([A-Za-z]+) (\d+), (\d{4})"); $hdr = [regex]::Match($t, "COUNTRY CURRENCY ((?:[A-Z][a-z]{2,4}\.? \d{1,2} ?){1,7})"); $b = [regex]::Match($t, "BROAD JAN06=100 ((?:(?:[\d.]+|ND) ?){1,7})")
  if (-not ($rd.Success -and $hdr.Success -and $b.Success)) { return @() }
  $rel = [datetime]::ParseExact("$($rd.Groups[1].Value) $($rd.Groups[2].Value) $($rd.Groups[3].Value)", "MMMM d yyyy", $IC)
  $ds = @([regex]::Matches($hdr.Groups[1].Value, "([A-Z][a-z]{2,4})\.? (\d{1,2})") | % { $mo = $_.Groups[1].Value.Substring(0, 3); $dt = [datetime]::ParseExact("$mo $($_.Groups[2].Value) $($rel.Year)", "MMM d yyyy", $IC); if ($dt -gt $rel) { $dt = $dt.AddYears(-1) }; $dt.ToString("yyyy-MM-dd") })
  $vs = @($b.Groups[1].Value.Trim() -split ' ')
  @(for ($i = 0; $i -lt [Math]::Min($ds.Count, $vs.Count); $i++) { if ($vs[$i] -ne "ND") { ,@($ds[$i], [double]::Parse($vs[$i], $IC)) } })
}
if (-not $fred.Contains("DTWEXBGS")) {
  try {
    $daily = [ordered]@{}
    $pd = if ($prev -and $prev.h10) { $prev.h10 } else { $null }
    if ($pd) { foreach ($p in @($pd)) { $daily[[string]$p[0]] = [double]$p[1] } }
    $have = @($daily.Keys | Sort-Object); $lastHave = if ($have.Count) { $have[-1] } else { "" }
    $urls = @("https://www.federalreserve.gov/releases/h10/current/default.htm")
    if (-not $lastHave -or $lastHave -lt [DateTime]::UtcNow.AddDays(-21).ToString("yyyy-MM-dd")) {
      $mon = [DateTime]::UtcNow.Date; while ($mon.DayOfWeek -ne [DayOfWeek]::Monday) { $mon = $mon.AddDays(-1) }
      for ($k = 1; $k -le 28; $k++) { $urls += "https://www.federalreserve.gov/releases/h10/$($mon.AddDays(-7 * $k).ToString('yyyyMMdd'))/" }
    }
    $hErr = 0
    foreach ($u in $urls) {
      $html = $null
      try { $html = Get-Src $u } catch { if ($_.Exception.Message -match "HTTP 404") { try { $html = Get-Src ($u -replace '(\d{8})/$', { ([datetime]::ParseExact($_.Groups[1].Value, "yyyyMMdd", $IC).AddDays(1).ToString("yyyyMMdd")) + "/" }) } catch { $hErr++ } } else { $hErr++; if ($hErr -ge 2) { break } } }
      if ($html) { foreach ($p in (H10-Parse $html)) { $daily[$p[0]] = $p[1] } }
    }
    $h10 = @($daily.Keys | Sort-Object | % { ,@($_, $daily[$_]) }); $macro.h10 = @($h10 | Select-Object -Last 400)
    $w = WeeklyAvg $h10
    if ($w.Count -ge 14) { $fred.DTWEXBGS = $w; $fsrc.DTWEXBGS = "Fed H.10" } elseif ($w.Count) { $fErr += "Fed H.10: mới có $($w.Count) tuần (cần 14 tuần để tính thay đổi 3 tháng)" }
  } catch { $fErr += "Fed H.10: $($_.Exception.Message)" }
}
# DXY (Yahoo): chỉ tiêu khác chỉ số rộng; luôn giữ riêng, trang chỉ dùng khi chưa có chỉ số rộng
try {
  $r = (Get-Src "https://query1.finance.yahoo.com/v8/finance/chart/DX-Y.NYB?range=3y&interval=1d" -Fast -Json).chart.result[0]
  $q = $r.indicators.quote[0].close; $pairs = @()
  for ($i = 0; $i -lt $r.timestamp.Count; $i++) { if ($null -ne $q[$i]) { $pairs += ,@((IsoOf $r.timestamp[$i]), (G4 $q[$i])) } }
  # phiên hôm nay của Yahoo chưa chốt (giá trong phiên): bỏ điểm cuối nếu là hôm nay theo giờ Mỹ, như archive.ps1
  if ($pairs.Count -and $pairs[-1][0] -ge [DateTime]::UtcNow.AddHours(-5).ToString("yyyy-MM-dd")) { $pairs = if ($pairs.Count -gt 1) { @($pairs[0..($pairs.Count - 2)]) } else { @() } }
  if ($pairs.Count) { $fred.DXY = Weekly $pairs; $fsrc.DXY = "Yahoo Finance (ICE DXY)" }
} catch { $fErr += "Yahoo DXY: $($_.Exception.Message)" }
# Quyết định FOMC (biên lãi suất mục tiêu), do Fed công bố; chỉ có ngày, không có giờ: không tự thêm giờ
try {
  $t = [regex]::Replace([regex]::Replace((Get-Src "https://www.federalreserve.gov/monetarypolicy/openmarket.htm"), "<[^>]+>", " "), "\s+", " ")
  $fo = @()
  foreach ($yb in [regex]::Matches($t, "(\d{4}) Date Increase Decrease Level \(%\) (.*?)(?=Back to year|$)")) {
    foreach ($m in [regex]::Matches($yb.Groups[2].Value, "(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})(?: \*)? (\d+) (\d+) ([\d.]+)-([\d.]+)")) {
      $d = [datetime]::ParseExact("$($m.Groups[1].Value) $($m.Groups[2].Value) $($yb.Groups[1].Value)", "MMMM d yyyy", $IC).ToString("yyyy-MM-dd")
      $fo += ,@($d, [double]::Parse($m.Groups[5].Value, $IC), [double]::Parse($m.Groups[6].Value, $IC), ([int]$m.Groups[3].Value - [int]$m.Groups[4].Value))
    }
  }
  if ($fo.Count) { $macro.fomc = @($fo | Sort-Object { $_[0] } -Descending | Select-Object -First 16); $macro.src.fomc = "ok" } else { $macro.src.fomc = "lỗi: không đọc được bảng" }
} catch { $macro.src.fomc = "lỗi: " + (Short $_.Exception.Message) }
if (-not $macro.fomc -and $prev -and $prev.fomc) { $macro.fomc = $prev.fomc; $sstale["fomc"] = if ($prev.sstale -and $prev.sstale.fomc) { [string]$prev.sstale.fomc } else { $prevDay } }
$fWant = @("DFF", "DGS2", "DGS10", "DTWEXBGS")
$fUsed = @($fWant | ? { $fsrc[$_] -and $fsrc[$_] -ne "FRED" } | % { "$_ = $($fsrc[$_])" })
$fMiss = @($fWant | ? { -not $fred.Contains($_) })
$fErrShown = @($fErr | ? { $e = $_; @($fMiss | ? { $e -match "^FRED $_\b" }).Count -or $e -match "^(US Treasury|Fed H.10|NY Fed)" })
$macro.src.fred = Status $fred $fWant $fErrShown $(if ($fUsed.Count) { "nguồn cùng định nghĩa: " + ($fUsed -join ", ") })
$pf = if ($prev) { $prev.fred } else { $null }
if ($pf) {
  foreach ($p in @($pf.PSObject.Properties)) {
    if ($fred.Contains($p.Name)) { continue }
    $fred[$p.Name] = $p.Value
    if ($prev.fsrc -and $prev.fsrc.($p.Name)) { $fsrc[$p.Name] = $prev.fsrc.($p.Name) }
    $k = "fred.$($p.Name)"; $sstale[$k] = if ($prev.sstale -and $prev.sstale.$k) { [string]$prev.sstale.$k } else { $prevDay }
  }
}
$macro.fred = $fred; $macro.fsrc = $fsrc

# 9c. IMF (có dự báo) và World Bank: số liệu năm của Việt Nam, mỗi chỉ tiêu tải riêng
# IMF: World Economic Outlook qua API dữ liệu chính thức api.imf.org (SDMX 2.1), một yêu cầu cho cả 4 chỉ tiêu.
# Trang DataMapper cũ (www.imf.org/external/datamapper/api) chặn máy chủ GitHub (403); cùng bộ số WEO nên là cùng định nghĩa.
# COUNTRY_UPDATE_DATE là ngày IMF cập nhật số liệu của Việt Nam (chỉ có ngày, không có giờ).
$imf = [ordered]@{}; $iErr = @(); $y0 = (Get-Date).Year - 4
$imfIds = @("NGDP_RPCH","PCPIPCH","BCA_NGDPD","GGXWDG_NGDP")
try {
  $x = Get-Src "https://api.imf.org/external/sdmx/2.1/data/WEO/VNM.$($imfIds -join '+').A?startPeriod=$y0&endPeriod=$((Get-Date).Year + 2)" -Fast
  $upd = $null
  foreach ($s in [regex]::Matches($x, '<Series ([^>]*)>(.*?)</Series>', [Text.RegularExpressions.RegexOptions]::Singleline)) {
    $sid = [regex]::Match($s.Groups[1].Value, 'INDICATOR="([A-Z_]+)"').Groups[1].Value; if (-not $sid) { continue }
    $o = [ordered]@{}; foreach ($ob in [regex]::Matches($s.Groups[2].Value, 'TIME_PERIOD="(\d{4})" OBS_VALUE="([-0-9.Ee]+)"')) { $o[$ob.Groups[1].Value] = G4 ([double]::Parse($ob.Groups[2].Value, $IC)) }
    if ($o.Count) { $imf[$sid] = $o }
    $u = [regex]::Match($s.Groups[1].Value, 'COUNTRY_UPDATE_DATE="(\d{1,2})/(\d{1,2})/(\d{4})"')
    if ($u.Success) { $upd = "{0}-{1:00}-{2:00}" -f $u.Groups[3].Value, [int]$u.Groups[1].Value, [int]$u.Groups[2].Value }
  }
  foreach ($id in $imfIds) { if (-not $imf.Contains($id)) { $iErr += "$($id): không có trong kết quả" } }
  if ($upd) { $macro.imfPub = $upd }
} catch { foreach ($id in $imfIds) { $iErr += "$($id): $($_.Exception.Message)" } }
$macro.src.imf = Status $imf $imfIds $iErr ""
Keep-Series "imf" $imf $(if ($prev) { $prev.imf })
if (-not $macro.imfPub -and $prev -and $prev.imfPub) { $macro.imfPub = [string]$prev.imfPub }
$macro.imf = $imf
$wb = [ordered]@{}; $wbPub = [ordered]@{}; $wErr = @(); $wbIds = @("FR.INR.LEND","FS.AST.PRVT.GD.ZS","NY.GDP.MKTP.KD.ZG")
foreach ($id in $wbIds) {
  try {
    $j = Get-Src "https://api.worldbank.org/v2/country/VN/indicator/$($id)?format=json&mrv=6" -Json
    $o = [ordered]@{}; foreach ($r in $j[1]) { if ($null -ne $r.value) { $o[$r.date] = G4 $r.value } }
    if ($j[0].lastupdated) { $wbPub[$id] = [string](Norm-Dates $j[0].lastupdated) }   # ngày World Bank cập nhật chuỗi (do nguồn cung cấp)
    if ($o.Count) { $wb[$id] = $o } else { $wErr += "$($id): rỗng" }
  } catch { $wErr += "$($id): $($_.Exception.Message)" }
}
$macro.src.wb = Status $wb $wbIds $wErr ""
Keep-Series "wb" $wb $(if ($prev) { $prev.wb })
$macro.wb = $wb
if ($wbPub.Count) { $macro.wbPub = $wbPub } elseif ($prev -and $prev.wbPub) { $macro.wbPub = $prev.wbPub }

# 9d. Cục Thống kê (NSO): báo cáo kinh tế - xã hội hằng tháng và chỉ số sản xuất công nghiệp (qua WordPress API của trang)
. (Join-Path $PSScriptRoot "nso-parse.ps1")   # bộ đọc NSO (đã sửa ở 2B, có kiểm thử theo nguyên văn)
function Plain($html) { NSO-Plain $html }
$macro.nsoParser = $NSO_PARSER
try {
  $nso = @()
  # thẻ 727 = "báo cáo tình hình kinh tế - xã hội"; nếu trang đổi thẻ thì tìm theo tiêu đề
  $posts = @((Get-Src "https://www.nso.gov.vn/wp-json/wp/v2/posts?per_page=13&tags=727&_fields=date,date_gmt,link,title,content" -Json) | % { $_ })
  if ($posts.Count -lt 3) { $posts = @((Get-Src "https://www.nso.gov.vn/wp-json/wp/v2/posts?per_page=100&search=$([uri]::EscapeDataString('Báo cáo tình hình kinh tế'))&_fields=date,date_gmt,link,title,content" -Json) | % { $_ }) }
  $posts = @($posts | ? { (Plain $_.title.rendered) -match "^Báo cáo tình hình kinh tế" } | Sort-Object { $_.date } -Descending | Select-Object -First 13)
  foreach ($p in $posts) {
    $t = Plain $p.content.rendered
    $r = [ordered]@{ d = ([string](Norm-Dates $p.date)).Substring(0, 10); pub = CB-Iso $p.date_gmt; title = (Plain $p.title.rendered).Trim(); url = $p.link
      cpi = NSO-YoY $t "Chỉ số giá tiêu dùng (CPI)" @("Chỉ số giá vàng"); iip = NSO-YoY $t "Chỉ số sản xuất công nghiệp (IIP)"; retail = NSO-YoY $t "Tổng mức bán lẻ hàng hóa và doanh thu dịch vụ tiêu dùng"
      exp = NSO-YoY $t "Kim ngạch xuất khẩu hàng hóa"; imp = NSO-YoY $t "Kim ngạch nhập khẩu hàng hóa"; pubinv = NSO-YoY $t "Vốn đầu tư thực hiện từ nguồn ngân sách nhà nước"
      fdi = NSO-YoY $t "Vốn đầu tư trực tiếp nước ngoài thực hiện tại Việt Nam"; fish = NSO-YoY $t "Sản lượng thủy sản"; freight = NSO-YoY $t "Vận tải hàng hóa"
      tourist = NSO-YoY $t "Khách quốc tế đến Việt Nam"; gdp = NSO-YoY $t "Tổng sản phẩm trong nước (GDP)" }
    $cc = NSO-Core $t; $jan = (Plain $p.title.rendered) -match "tháng (Một|01) năm"
    $r.core = if ($null -ne $cc.avg) { $cc.avg } elseif ($jan) { $cc.month } else { $null }   # tháng 1: bình quân 1 tháng = số của tháng
    $r.coreM = $cc.month
    $nso += ,$r
  }
  if ($nso.Count) { $macro.nso = $nso; $macro.src.nso = "ok " + $nso.Count } else { $macro.src.nso = "lỗi: không có báo cáo" }
} catch { $macro.src.nso = "lỗi: " + (Short $_.Exception.Message) }
try {   # chỉ số sản xuất công nghiệp theo ngành: tải riêng, lỗi không ảnh hưởng báo cáo tháng ở trên
  $iipPosts = @((Get-Src "https://www.nso.gov.vn/wp-json/wp/v2/posts?per_page=13&search=$([uri]::EscapeDataString('Chỉ số sản xuất công nghiệp tháng'))&_fields=date,date_gmt,link,title,content" -Json) | % { $_ } | ? { (Plain $_.title.rendered) -match "^Chỉ số sản xuất công nghiệp" })
  $iip = @()
  foreach ($p in ($iipPosts | Sort-Object { $_.date } -Descending)) {
    $t = Plain $p.content.rendered
    $iip += ,([ordered]@{ d = ([string](Norm-Dates $p.date)).Substring(0, 10); pub = CB-Iso $p.date_gmt; url = $p.link
      mfg = NSO-Sector $t "chế biến, chế tạo"; power = NSO-Sector $t "sản xuất và phân phối điện"; mining = NSO-Sector $t "khai khoáng" })
  }
  if ($iip.Count) { $macro.nsoIip = $iip; $macro.src.nsoIip = "ok " + $iip.Count } else { $macro.src.nsoIip = "lỗi: không có báo cáo" }
} catch { $macro.src.nsoIip = "lỗi: " + (Short $_.Exception.Message) }

# 9e. Ngân hàng Nhà nước (NHNN). Trang NHNN có tường lửa: chặn máy chủ ở nước ngoài và chặn khi gửi nhiều yêu cầu liền nhau.
#   1) Hỏi qua máy chủ của trang (https://vietstride.pages.dev/api/sbv, Cloudflare): máy chủ đó tải lần lượt, giãn cách, lưu đệm.
#      Khóa ALERT_TOKEN chỉ gửi tới vietstride.pages.dev, không gửi tới nguồn nào khác.
#   2) Phần nào máy chủ của trang không lấy được thì hỏi thẳng NHNN (ít yêu cầu, cách nhau 5 giây, theo bộ ngắt nguồn).
#   Không coi chỉ tiêu khác định nghĩa là tương đương: tỷ giá trung tâm (NHNN) khác tỷ giá thương mại (Vietcombank), liên ngân hàng
#   khác thị trường mở, tín phiếu (chào bán) khác kết quả trúng thầu.
$hostGap["sbv.gov.vn"] = 5000; $hostGap["dttktt.sbv.gov.vn"] = 3000
# ib: lãi suất liên ngân hàng trên trang Lãi suất, hỏi đầu tiên. Lưu riêng ở macro.sbv.ib (hiển thị, chất lượng dữ liệu);
#   KHÔNG ghi vào macro.interbank vì khóa đó đi vào điểm vĩ mô và biến dẫn dắt ngành (app.js).
# Thứ tự hỏi: số theo ngày trước (ib, tỷ giá, thị trường mở), số theo tháng sau. Không hỏi "rate" (cổng dttktt hết giờ chờ 0/30 lần, mỗi lần mất 12 giây).
$SBVP = [ordered]@{ ib = "sbvIb"; central = "sbvCentral"; omo = "sbvOmo"; bills = "sbvBills"; credit = "sbvCredit"; policy = "sbvPolicy"; m2 = "sbvM2" }
$sbv = [ordered]@{}
$site = if ($env:SITE_URL) { $env:SITE_URL.TrimEnd('/') } else { "https://vietstride.pages.dev" }
if ($env:ALERT_TOKEN -and $site -match '^https://([a-z0-9-]+\.)*vietstride\.pages\.dev$') {
  try {
    $j = Get-Src "$site/api/sbv?parts=$($SBVP.Keys -join ',')" -Json -Own -Headers @{ Authorization = "Bearer $($env:ALERT_TOKEN)" }
    foreach ($k in $SBVP.Keys) { $st = [string]$j.status.$k; if ($j.$k -and $st -eq "ok") { $sbv[$k] = $j.$k; $macro.src[$SBVP[$k]] = "ok (qua máy chủ trang, $($j.colo))" } elseif ($st) { $macro.src[$SBVP[$k]] = "lỗi qua máy chủ trang: " + (Short $st) } }
  } catch { foreach ($k in $SBVP.Keys) { $macro.src[$SBVP[$k]] = "lỗi qua máy chủ trang: " + (Short $_.Exception.Message) } }
} else { foreach ($k in $SBVP.Keys) { $macro.src[$SBVP[$k]] = "chưa hỏi qua máy chủ trang (thiếu ALERT_TOKEN)" } }
function SBV-Num([string]$s) { [double]::Parse($s.Replace(".", "").Replace(",", "."), [Globalization.CultureInfo]::InvariantCulture) }
function SBV-Iso([string]$s) { $m = [regex]::Match($s, '(\d{2})/(\d{2})/(\d{4})'); if ($m.Success) { "$($m.Groups[3].Value)-$($m.Groups[2].Value)-$($m.Groups[1].Value)" } else { $null } }
if (-not $sbv.credit) {
  try {
    $h = Get-Src "https://sbv.gov.vn/vi/du-no-tin-dung-doi-voi-nen-kt-dttktt" -Fast
    $lab = [regex]::Match($h, "const labels\s*=\s*\[([^\]]*)\]"); $tot = [regex]::Match($h, "const tongCong\s*=\s*\[([^\]]*)\]")
    if ($lab.Success -and $tot.Success) {
      $L = @($lab.Groups[1].Value -split ',' | % { $_.Trim().Trim('"') }); $V = @($tot.Groups[1].Value -split ',' | % { [double]::Parse($_.Trim(), [Globalization.CultureInfo]::InvariantCulture) })
      $sbv.credit = @(for ($i = 0; $i -lt [Math]::Min($L.Count, $V.Count); $i++) { ,@($L[$i], $V[$i]) })
    }
    $macro.src.sbvCredit = if ($sbv.credit) { "ok" } else { "lỗi: không đọc được bảng" }
  } catch { $macro.src.sbvCredit = "lỗi: " + (Short $_.Exception.Message) + " · " + $macro.src.sbvCredit }
}
if (-not $sbv.rate) {
  try {
    $t = Plain (Get-Src "https://dttktt.sbv.gov.vn/webcenter/portal/vi/menu/rm/ls/lsttlnh" -Fast)
    $ib = [ordered]@{}
    foreach ($k in @("Qua đêm","1 Tuần","2 Tuần","1 Tháng","3 Tháng","6 Tháng","9 Tháng")) { $m = [regex]::Match($t, [regex]::Escape($k) + "\s+([0-9]+,[0-9]+)"); if ($m.Success) { $ib[$k] = [double]$m.Groups[1].Value.Replace(",", ".") } }
    $m = [regex]::Match($t, "Ngày áp dụng:?\s*([0-9]{2}/[0-9]{2}/[0-9]{4})"); if ($m.Success) { $ib.d = $m.Groups[1].Value }
    if ($ib.Count) { $sbv.rate = $ib }
    $macro.src.sbvRate = if ($ib.Count) { "ok" } else { "lỗi: không đọc được bảng" }
  } catch { $macro.src.sbvRate = "lỗi: " + (Short $_.Exception.Message) + " · " + $macro.src.sbvRate }
}
if (-not $sbv.central) {
  try {
    $t = Plain (Get-Src "https://sbv.gov.vn/t%E1%BB%B7-gi%C3%A1")
    $d = [regex]::Match($t, "áp dụng cho ngày\s*(\d{2}/\d{2}/\d{4})"); $v = [regex]::Match($t, "1 Đô la Mỹ\s*=\s*([\d.]+(?:,\d+)?)\s*VN[DĐ]")
    if ($d.Success -and $v.Success) { $doc = [regex]::Match($t, "Số văn bản\s*([0-9A-Za-zĐđ/\-.]+)"); $pb = [regex]::Match($t, "Ngày ban hành\s*(\d{2}/\d{2}/\d{4})")
      $sbv.central = [ordered]@{ d = SBV-Iso $d.Groups[1].Value; v = SBV-Num $v.Groups[1].Value; doc = $(if ($doc.Success) { $doc.Groups[1].Value }); pub = $(if ($pb.Success) { SBV-Iso $pb.Groups[1].Value }) } }
    $macro.src.sbvCentral = if ($sbv.central) { "ok" } else { "lỗi: không đọc được bảng" }
  } catch { $macro.src.sbvCentral = "lỗi: " + (Short $_.Exception.Message) + " · " + $macro.src.sbvCentral }
}
if (-not $sbv.omo -and -not $runTrialFail["sbv.gov.vn"] -and $runOk["sbv.gov.vn"]) {   # chỉ hỏi tiếp NHNN khi yêu cầu trước vừa thành công
  try {
    $t = Plain (Get-Src "https://sbv.gov.vn/vi/nghi%E1%BB%87p-v%E1%BB%A5-th%E1%BB%8B-tr%C6%B0%E1%BB%9Dng-m%E1%BB%9F")
    $m = [regex]::Match($t, "Ngày (\d{1,2}) tháng (\d{1,2}) năm (\d{4}) Loại hình giao dịch(.*?)Tổng cộng\s*([\d.]+(?:,\d+)?)?")
    if ($m.Success) {
      $rows = @(); $ty = $null
      foreach ($x in [regex]::Matches($m.Groups[4].Value, "(Mua kỳ hạn|Bán hẳn|Mua hẳn|Bán kỳ hạn)|Kỳ hạn (\d+) ngày (\d+)\s*/\s*(\d+) ([\d.]+(?:,\d+)?) ([\d.]+(?:,\d+)?)")) {
        if ($x.Groups[1].Success) { $ty = $x.Groups[1].Value; continue }
        $rows += ,([ordered]@{ type = $ty; tenor = [int]$x.Groups[2].Value; bid = [int]$x.Groups[3].Value; win = [int]$x.Groups[4].Value; vol = SBV-Num $x.Groups[5].Value; rate = SBV-Num $x.Groups[6].Value })
      }
      $sbv.omo = [ordered]@{ d = "{0}-{1:00}-{2:00}" -f $m.Groups[3].Value, [int]$m.Groups[2].Value, [int]$m.Groups[1].Value; rows = $rows; total = $(if ($m.Groups[5].Success) { SBV-Num $m.Groups[5].Value }); unit = "tỷ đồng" }
    }
    $macro.src.sbvOmo = if ($sbv.omo) { "ok" } else { "lỗi: không đọc được bảng" }
  } catch { $macro.src.sbvOmo = "lỗi: " + (Short $_.Exception.Message) + " · " + $macro.src.sbvOmo }
}
if ($sbv.credit) { $macro.credit = $sbv.credit }
if ($sbv.rate) { $macro.interbank = $sbv.rate }
# Lịch sử theo ngày (NHNN chỉ hiện số của ngày gần nhất): tích lũy qua các lần chạy, không tự điền ngày thiếu
$hist = [ordered]@{ central = @(); centralPub = @(); omo = @() }
if ($prev -and $prev.sbvHist) { foreach ($k in @("central", "centralPub", "omo")) { if ($prev.sbvHist.$k) { $hist[$k] = @($prev.sbvHist.$k | % { ,@($_) }) } } }
function Hist-Put($arr, $row) {   # [[ngày, ...], ...]: thay dòng cùng ngày, sắp theo ngày, giữ 400 dòng (không cho mảng đi qua Sort-Object để JSON không bị bọc)
  $m = @{}; foreach ($x in @($arr)) { if ($null -ne $x -and @($x).Count) { $m[[string]$x[0]] = [object[]]@(foreach ($y in $x) { $y }) } }
  $m[[string]$row[0]] = [object[]]@(foreach ($y in $row) { $y })
  $l = New-Object System.Collections.ArrayList
  foreach ($k in @($m.Keys | Sort-Object | Select-Object -Last 400)) { [void]$l.Add($m[$k]) }
  , $l.ToArray()
}
if ($sbv.central -and $sbv.central.d) { $hist.central = Hist-Put $hist.central @($sbv.central.d, [double]$sbv.central.v); if ($sbv.central.pub) { $hist.centralPub = Hist-Put $hist.centralPub @($sbv.central.d, $sbv.central.pub) } }
if ($sbv.omo -and $sbv.omo.d) { $r7 = @($sbv.omo.rows | ? { $_.tenor -eq 7 -and $_.type -eq "Mua kỳ hạn" } | Select-Object -First 1)
  $hist.omo = Hist-Put $hist.omo @($sbv.omo.d, $(if ($null -ne $sbv.omo.total) { [double]$sbv.omo.total } else { 0.0 }), $(if ($r7.Count) { [double]$r7[0].rate } else { $null })) }
$macro.sbvHist = $hist
$sb = [ordered]@{}; foreach ($k in @("ib", "central", "omo", "bills", "policy", "m2")) { if ($sbv[$k]) { $sb[$k] = $sbv[$k] } elseif ($prev -and $prev.sbv -and $prev.sbv.$k) { $sb[$k] = $prev.sbv.$k; $sstale["sbv.$k"] = if ($prev.sstale -and $prev.sstale."sbv.$k") { [string]$prev.sstale."sbv.$k" } else { $prevDay } } }
# kỳ đến hạn của nghiệp vụ thị trường mở chỉ tính được khi lịch sử đủ kỳ hạn dài nhất đang dùng (91 ngày); chưa đủ thì ghi rõ, không ước
if ($sb.omo) { $span = if ($hist.omo.Count) { ([datetime]$hist.omo[-1][0] - [datetime]$hist.omo[0][0]).TotalDays } else { 0 }
  $sb.omoNote = if ($span -ge 91) { "đủ lịch sử nhưng chưa tính bơm/hút ròng (chờ đối chiếu số đáo hạn)" } else { "chưa đủ lịch sử để tính lượng đến hạn (có $([int]$span) ngày, cần 91)" } }
$macro.sbv = $sb
if ($sbv.central -and $sstale.Contains("sbv.central")) { $sstale.Remove("sbv.central") }

# 9f. Vietcombank: tỷ giá USD/VND thương mại (một yêu cầu mỗi lần chạy, nguồn chỉ cho 1 yêu cầu mỗi 5 phút)
try {
  $x = Get-Src "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx"
  $dt = [regex]::Match($x, "<DateTime>([^<]+)</DateTime>"); $u = [regex]::Match($x, '<Exrate CurrencyCode="USD"[^>]*Buy="([^"]*)"[^>]*Transfer="([^"]*)"[^>]*Sell="([^"]*)"')
  if ($u.Success) {
    $n = { param($s) if ($s -and $s -ne "-") { [double]::Parse($s.Replace(",", ""), [Globalization.CultureInfo]::InvariantCulture) } else { $null } }
    $at = $null; if ($dt.Success) { try { $at = [datetime]::Parse($dt.Groups[1].Value, [Globalization.CultureInfo]::GetCultureInfo("en-US")) } catch {} }
    $vd = if ($at) { $at.ToString("yyyy-MM-dd") } else { [DateTime]::UtcNow.AddHours(7).ToString("yyyy-MM-dd") }
    $macro.vcb = [ordered]@{ at = $(if ($at) { $at.ToString("yyyy-MM-ddTHH:mm:ss") + "+07:00" }); d = $vd; buy = & $n $u.Groups[1].Value; transfer = & $n $u.Groups[2].Value; sell = & $n $u.Groups[3].Value }
    $vh = if ($prev -and $prev.vcbHist) { @($prev.vcbHist | % { ,@($_) }) } else { @() }
    if ($null -ne $macro.vcb.sell) { $macro.vcbHist = Hist-Put $vh @($vd, $macro.vcb.sell) } else { $macro.vcbHist = $vh }
    $macro.src.vcb = "ok"
  } else { $macro.src.vcb = "lỗi: không đọc được tỷ giá USD" }
} catch { $macro.src.vcb = "lỗi: " + (Short $_.Exception.Message) }
if (-not $macro.vcb -and $prev -and $prev.vcb) { $macro.vcb = $prev.vcb; $macro.vcbHist = $prev.vcbHist; $sstale["vcb.usd"] = if ($prev.sstale -and $prev.sstale."vcb.usd") { [string]$prev.sstale."vcb.usd" } else { $prevDay } }

# Nguồn trả cả khối số liệu (NSO, NHNN): lỗi thì giữ cả khối của lần trước
if ($prev) {
  $keep = [ordered]@{ nso = @("nso"); nsoIip = @("nsoIip"); sbvCredit = @("credit"); sbvRate = @("interbank") }
  foreach ($k in @($keep.Keys)) {
    $f = $keep[$k]
    if ($macro.src[$k] -match '^ok' -or -not $prev.($f[0])) { continue }
    foreach ($x in $f) { if ($prev.$x) { $macro[$x] = $prev.$x } }
    if (-not $macro.stale) { $macro.stale = [ordered]@{} }
    $macro.stale[$k] = if ($prev.stale -and $prev.stale.$k) { [string]$prev.stale.$k } else { $prevDay }
  }
  # Fed (quyết định FOMC), NY Fed (biên mục tiêu), IMF: lỗi thì giữ bản trước, ghi ngày bắt đầu dùng số cũ
  if (-not $macro.nyTarget -and $prev.nyTarget) { $macro.nyTarget = $prev.nyTarget }
  if ($macro.src.imf -notmatch '^ok' -and $prev.imfPub -and -not $macro.imfPub) { $macro.imfPub = [string]$prev.imfPub }
  if ($prev.h10 -and -not $macro.h10) { $macro.h10 = $prev.h10 }
}
if ($sstale.Count) { $macro.sstale = $sstale }
# Tình trạng từng máy chủ nguồn: số lần chạy liên tiếp hỏng hoàn toàn, tạm dừng tới khi nào, lần thành công gần nhất
# chỉ cập nhật máy chủ đã thực sự được hỏi ở lần chạy này (máy chủ đang tạm dừng không bị tăng mức dừng vì các lần chạy liền nhau)
foreach ($h in @($runTried.Keys)) { $health[$h] = CB-Update $health[$h] ([bool]$runOk[$h]) ([string]$runErr[$h]) $nowU $runRA[$h] }
$hOut = [ordered]@{}; foreach ($h in ($health.Keys | Sort-Object)) { $hOut[$h] = [ordered]@{ fail = $health[$h].fail; cls = $health[$h].cls; kind = $health[$h].kind; nextTry = $health[$h].nextTry; until = $health[$h].until; ok = $health[$h].ok; err = $health[$h].err } }
$macro.health = $hOut
Save "macro.json" $macro 6
"Vĩ mô: " + (($macro.src.GetEnumerator() | % { "$($_.Key)=$($_.Value)" }) -join "; ")
$KN = @{ "401" = "cần xác thực (401)"; "403" = "bị chặn (403)"; "404" = "sai đường dẫn (404)"; "429" = "quá giới hạn truy cập (429)"; "5xx" = "lỗi máy chủ nguồn (5xx)"; timeout = "hết giờ chờ"; net = "lỗi mạng" }
$ps = @($hOut.Keys | ? { $hOut[$_].nextTry }); if ($ps.Count) { "Nguồn đang tạm dừng (chỉ thử lại từ thời điểm này): " + (($ps | % { "$_ tới $($hOut[$_].nextTry) ($($KN[[string]$hOut[$_].cls]), đợt hỏng thứ $($hOut[$_].fail))" }) -join "; ") }
$pc = @($hOut.Keys | ? { $hOut[$_].cls -eq "404" }); if ($pc.Count) { "Đường dẫn nguồn không còn (404, cần sửa): " + ($pc -join ", ") }
if ($sstale.Count -or $macro.stale) { "Đang dùng số cũ: " + ((@($sstale.Keys | % { "$_ từ $($sstale[$_])" }) + @($(if ($macro.stale) { $macro.stale.Keys | % { "$_ từ $($macro.stale[$_])" } }))) -join ", ") }
}
$tot = (Get-ChildItem $outDir | Measure-Object Length -Sum).Sum
"Tổng dữ liệu $([math]::Round($tot/1MB,1)) MB"
# curl dự phòng có thể để lại mã lỗi; dữ liệu thiếu đã được ghi nhận trong macro.src
exit 0
