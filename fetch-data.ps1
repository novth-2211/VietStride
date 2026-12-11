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
function Get-Text($url, [switch]$Fast) {
  $cl = if ($Fast) { $httpFast } else { $http }; $sec = if ($Fast) { 15 } else { 60 }
  try { ($cl.GetStringAsync($url)).GetAwaiter().GetResult() }
  catch { $exe = if ($env:OS -eq "Windows_NT") { "curl.exe" } else { "curl" }; $t = & $exe -s -f -L -m $sec -A $UA $url; if ($LASTEXITCODE -ne 0 -or -not $t) { throw }; $t -join "`n" }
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
$codes = @($stocks | % { $_.code })
"Mã: $($stocks.Count)"

# 2. Chỉ số thị trường 5 năm => lịch phiên chung D5, 260 phiên cuối là D
$ix5 = [ordered]@{}
foreach ($s in @("VNINDEX","VN30","HNX","UPCOM")) { $ix5[$s] = Get-Json "https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=$s&from=$from&to=$to" }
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

if (-not $Only -or $Only -eq "prices") {
# 3. Lịch sử giá từng mã. Mặc định cập nhật tăng dần: lấy lịch sử đã xuất bản trên trang, mỗi mã chỉ tải khoảng 10 phiên
#    gần nhất rồi ghép vào. Tải lại đủ 5 năm khi: mã mới; nguồn điều chỉnh giá quá khứ (giá các phiên chồng lấn lệch nhau);
#    trang chưa có dữ liệu hoặc dữ liệu trên trang cũ quá 40 phiên; hoặc đặt biến FULL_REFRESH=1.
$hist = @{}; $week = [ordered]@{}
function Add-Full($c, $j) {
  if (-not $j.t -or $j.t.Count -eq 0) { return }
  $n = $N5
  $o = New-Object object[] $n; $h = New-Object object[] $n; $l = New-Object object[] $n; $cl = New-Object object[] $n; $v = New-Object object[] $n
  for ($q = 0; $q -lt $j.t.Count; $q++) {
    $p = $pos[[long]$j.t[$q]]; if ($null -eq $p) { continue }
    $o[$p] = R2 $j.o[$q]; $h[$p] = R2 $j.h[$q]; $l[$p] = R2 $j.l[$q]; $cl[$p] = R2 $j.c[$q]; $v[$p] = [long]$j.v[$q]
  }
  $s = 0; while ($s -lt $n -and $null -eq $cl[$s]) { $s++ }
  if ($s -ge $n) { return }
  for ($p = $s + 1; $p -lt $n; $p++) { if ($null -eq $cl[$p]) { $x = $cl[$p-1]; $o[$p] = $x; $h[$p] = $x; $l[$p] = $x; $cl[$p] = $x; $v[$p] = 0 } }
  $week[$c] = @($wIdx | % { if ($_ -ge $s) { $cl[$_] } else { $null } })
  if ($s -lt $k0) { $s = $k0 }
  if ($s -le $n - 1) {
    $hist[$c] = [ordered]@{ s = $s - $k0; o = @($o[$s..($n-1)]); h = @($h[$s..($n-1)]); l = @($l[$s..($n-1)]); c = @($cl[$s..($n-1)]); v = @($v[$s..($n-1)]) }
  }
}
# 3a. Dữ liệu giá đã xuất bản
$old = $null; $ws = -1
if ($env:FULL_REFRESH -ne '1') {
  try {
    $ou = Get-SiteJson "universe.json"; $ow = Get-SiteJson "w5.json"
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
# 3b. Cập nhật tăng dần (song song 24 yêu cầu một lúc)
$full = New-Object System.Collections.Generic.List[string]
$nInc = 0; $nAdj = 0
if ($ws -ge 0) {
  $wFrom = $D5[$ws] - 1; $wStart = $D5[$ws]
  $oPrev = if ($old.D.Count -gt 1) { $old.D[-2] } else { 0 }   # phiên cuối trên trang có thể là phiên đang giao dịch: không dùng để so
  for ($b = 0; $b -lt $codes.Count; $b += 24) {
    $batch = $codes[$b..([Math]::Min($b + 23, $codes.Count - 1))]
    $tasks = @{}
    foreach ($c in $batch) { if ($old.h[$c] -and $old.wc[$c]) { $tasks[$c] = $http.GetStringAsync("https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=$c&from=$wFrom&to=$to") } }
    foreach ($c in $batch) {
      if (-not $tasks[$c]) { $full.Add($c); continue }
      try { $j = $tasks[$c].GetAwaiter().GetResult() | ConvertFrom-Json } catch { $full.Add($c); continue }
      # lịch sử cũ theo ngày: ngày → [o, h, l, c, v]
      $oc = $old.h[$c]; $s0 = [int]$oc.s; $m = @{}
      for ($q = 0; $q -lt $oc.c.Count; $q++) { $m[$old.D[$s0 + $q]] = @($oc.o[$q], $oc.h[$q], $oc.l[$q], $oc.c[$q], $oc.v[$q]) }
      $nb = @{}
      if ($j.t) { for ($q = 0; $q -lt $j.t.Count; $q++) { $nb[[long]$j.t[$q]] = @((R2 $j.o[$q]), (R2 $j.h[$q]), (R2 $j.l[$q]), (R2 $j.c[$q]), [long]$j.v[$q]) } }
      $bad = $false
      for ($p = $ws; $p -lt $N5; $p++) {
        $dt = $D5[$p]; $nv = $nb[$dt]
        if ($nv -and $dt -le $oPrev -and $m.ContainsKey($dt) -and $null -ne $m[$dt][3] -and [Math]::Abs([double]$m[$dt][3] - [double]$nv[3]) -gt 0.006) { $bad = $true; break }
        if ($nv) { $m[$dt] = $nv }
        elseif ($p -gt 0 -and $m.ContainsKey($D5[$p - 1])) { $x = $m[$D5[$p - 1]][3]; $m[$dt] = @($x, $x, $x, $x, [long]0) }
        else { [void]$m.Remove($dt) }
      }
      if ($bad) { $nAdj++; $full.Add($c); continue }
      $st = -1; for ($p = $k0; $p -lt $N5; $p++) { if ($m.ContainsKey($D5[$p])) { $st = $p; break } }
      if ($st -lt 0) { $full.Add($c); continue }
      $n2 = $N5 - $st
      $o = New-Object object[] $n2; $h = New-Object object[] $n2; $l = New-Object object[] $n2; $cl = New-Object object[] $n2; $v = New-Object object[] $n2
      for ($p = $st; $p -lt $N5; $p++) {
        $r = $m[$D5[$p]]; if (-not $r) { $bad = $true; break }
        $i = $p - $st; $o[$i] = $r[0]; $h[$i] = $r[1]; $l[$i] = $r[2]; $cl[$i] = $r[3]; $v[$i] = $r[4]
      }
      if ($bad) { $full.Add($c); continue }
      # nến tuần: tuần trước cửa sổ lấy từ w5 cũ, tuần trong cửa sổ lấy giá đóng cửa ngày vừa ghép
      $owc = $old.wc[$c]; $wm = @{}; for ($q = 0; $q -lt $old.wt.Count; $q++) { $wm[$old.wt[$q]] = $owc[$q] }
      $week[$c] = @($wIdx | % { $dt = $D5[$_]; if ($dt -ge $wStart) { if ($m.ContainsKey($dt)) { $m[$dt][3] } else { $null } } else { $wm[$dt] } })
      $e = $n2 - 1   # cắt mảng như nhánh tải đủ để ConvertTo-Json ghi ra mảng thường
      $hist[$c] = [ordered]@{ s = $st - $k0; o = @($o[0..$e]); h = @($h[0..$e]); l = @($l[0..$e]); c = @($cl[0..$e]); v = @($v[0..$e]) }
      $nInc++
    }
  }
} else { foreach ($c in $codes) { $full.Add($c) } }
# 3c. Tải đủ 5 năm cho các mã còn lại (song song 16 yêu cầu một lúc)
for ($b = 0; $b -lt $full.Count; $b += 16) {
  $batch = $full.GetRange($b, [Math]::Min(16, $full.Count - $b))
  $tasks = @{}
  foreach ($c in $batch) { $tasks[$c] = $http.GetStringAsync("https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=$c&from=$from&to=$to") }
  foreach ($c in $batch) { try { $j = $tasks[$c].GetAwaiter().GetResult() | ConvertFrom-Json } catch { continue }; Add-Full $c $j }
}
$old = $null; $oh = $null
"Có lịch sử: $($hist.Count) (ghép tăng dần $nInc mã, tải đủ 5 năm $($full.Count) mã, trong đó $nAdj mã do nguồn điều chỉnh giá)"
$wix = [ordered]@{}; foreach ($s in $ix5.Keys) { $cc = $ix5[$s].c; $wix[$s] = @($wIdx | % { R2 $cc[$_] }) }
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
  $list += ,([ordered]@{ c = $c; n = ([string]$nm).Trim(); f = $st.floor; i = $ind[$c]; i4 = $ind4[$c]; x = $st.indexCode; fu = $fund[$c]; b = $band[$c] })
}
foreach ($k in $shards.Keys) { Save "h-$k.json" $shards[$k] 4 }
Save "universe.json" ([ordered]@{ updated = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK"); source = "VNDirect"; dates = $D; bandDate = $lastDate; indices = $indices; shards = @($shards.Keys | Sort-Object); stocks = $list })
}

if (-not $Only -or $Only -eq "fq") {
# 7. 20 quý chỉ số tài chính và P/E, P/B cuối tháng 5 năm (lô 10 mã)
# Số liệu quý ít đổi (chỉ số quý gần nhất đã lấy riêng ở bước 4): dùng lại bản trên trang nếu chưa sang tháng mới
# và bản đó mới hơn 7 ngày, hoặc mới hơn 1 ngày trong mùa báo cáo (15/1–30/4, 15/7–31/8, 15/10–15/11).
$vnD = [DateTime]::UtcNow.AddHours(7); $md = $vnD.Month * 100 + $vnD.Day
$season = ($md -ge 115 -and $md -le 430) -or ($md -ge 715 -and $md -le 831) -or ($md -ge 1015 -and $md -le 1115)
$fqKeep = $null
if ($env:FULL_REFRESH -ne '1') {
  try {
    $pf = Get-SiteJson "fq.json"
    $age = if ($pf.u) { ($vnD.Date - [datetime]::ParseExact([string]$pf.u, "yyyy-MM-dd", $null)).TotalDays } else { 999 }
    # điểm cuối của m là phiên gần nhất (chưa hết tháng): các tháng đã khép lại phải trùng nhau
    if ($pf.m -and $pf.m.Count -eq $monthDates.Count -and $pf.m[-2] -eq $monthDates[-2] -and $age -lt $(if ($season) { 1 } else { 7 })) { $fqKeep = $pf }
  } catch { }
}
if ($fqKeep) {
  # chỉ cập nhật P/E, P/B của phiên gần nhất
  $last = $monthDates[-1]; $cur = @{}
  $urls = @(); for ($b = 0; $b -lt $codes.Count; $b += 40) { $urls += "$VN/ratios?q=code:$((($codes[$b..([Math]::Min($b + 39, $codes.Count - 1))]) -join ','))~itemCode:51006,51012~reportDate:$last&size=5000&fields=code,itemCode,value" }
  $res = Get-Many $urls 6
  foreach ($u in $urls) { if ($res[$u]) { foreach ($row in ($res[$u] | ConvertFrom-Json).data) { if ($null -ne $row.value) { $cur["$($row.code)|$(if ([string]$row.itemCode -eq '51006') { 'pe' } else { 'pb' })"] = G4 $row.value } } } }
  foreach ($pp in $fqKeep.s.PSObject.Properties) { foreach ($k in @("pe", "pb")) { $a = $pp.Value.$k; if ($a) { $a[$a.Count - 1] = $cur["$($pp.Name)|$k"] } } }
  $fqKeep.m[$fqKeep.m.Count - 1] = $last
  Save "fq.json" $fqKeep 4
  "Lịch sử chỉ số: dùng lại bản ngày $($fqKeep.u) ($(@($fqKeep.s.PSObject.Properties).Count) mã), lần tải lại tiếp theo khi bản này cũ $(if ($season) { '1 ngày' } else { '7 ngày' }) hoặc sang tháng mới"
} else {
$qmap = [ordered]@{ "52002"="roe"; "52001"="roa"; "52015"="np"; "52016"="rev"; "52005"="npg"; "53030"="rg"; "53006"="gm"; "52021"="nm"; "53007"="eps"; "54018"="de"; "57050"="nim"; "57016"="npl" }
$qFrom = (Get-Date).AddMonths(-63).ToString("yyyy-MM-dd")
$fq = @{}; $qDates = @{}
$urls = @(); for ($b = 0; $b -lt $codes.Count; $b += 10) { $urls += "$VN/ratios?q=code:$((($codes[$b..([Math]::Min($b + 9, $codes.Count - 1))]) -join ','))~itemCode:$(($qmap.Keys) -join ',')~reportDate:gte:$qFrom&size=5000&fields=code,itemCode,value,reportDate" }
$res = Get-Many $urls 6
foreach ($u in $urls) {
  if (-not $res[$u]) { continue }
  foreach ($row in ($res[$u] | ConvertFrom-Json).data) {
    if ($null -eq $row.value) { continue }
    $d = [string]$row.reportDate; if ($d.Substring(5) -notin @("03-31","06-30","09-30","12-31")) { continue }
    $qDates[$d] = 1
    if (-not $fq[$row.code]) { $fq[$row.code] = @{} }
    $fq[$row.code][$qmap[[string]$row.itemCode] + "|" + $d] = G4 $row.value
  }
}
$qd = @($qDates.Keys | Sort-Object | Select-Object -Last 20)
$mmap = [ordered]@{ "51006"="pe"; "51012"="pb" }
$urls = @(); for ($b = 0; $b -lt $codes.Count; $b += 40) { $urls += "$VN/ratios?q=code:$((($codes[$b..([Math]::Min($b + 39, $codes.Count - 1))]) -join ','))~itemCode:51006,51012~reportDate:$($monthDates -join ',')&size=5000&fields=code,itemCode,value,reportDate" }
$res = Get-Many $urls 6
foreach ($u in $urls) {
  if (-not $res[$u]) { continue }
  foreach ($row in ($res[$u] | ConvertFrom-Json).data) {
    if ($null -eq $row.value) { continue }
    if (-not $fq[$row.code]) { $fq[$row.code] = @{} }
    $fq[$row.code][$mmap[[string]$row.itemCode] + "|" + [string]$row.reportDate] = G4 $row.value
  }
}
$fqOut = [ordered]@{}
foreach ($c in ($fq.Keys | Sort-Object)) {
  $h = $fq[$c]; $o = [ordered]@{}
  foreach ($k in $qmap.Values) { $a = @($qd | % { $h["$k|$_"] }); if (@($a | ? { $null -ne $_ }).Count) { $o[$k] = $a } }
  foreach ($k in $mmap.Values) { $a = @($monthDates | % { $h["$k|$_"] }); if (@($a | ? { $null -ne $_ }).Count) { $o[$k] = $a } }
  if ($o.Count) { $fqOut[$c] = $o }
}
Save "fq.json" ([ordered]@{ u = $vnD.ToString("yyyy-MM-dd"); q = $qd; m = $monthDates; s = $fqOut }) 4
"Lịch sử chỉ số: $($fqOut.Count) mã, $($qd.Count) quý, $($monthDates.Count) tháng"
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
# 9. Vĩ mô và dữ liệu dẫn dắt ngành. Mỗi nguồn chạy độc lập: lỗi nguồn nào thì ghi nhận và bỏ qua nguồn đó.
$macro = [ordered]@{ updated = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK"); src = [ordered]@{} }
$since = (Get-Date).AddYears(-3).ToString("yyyy-MM-dd")
function Weekly($pairs) {   # [[iso, value]…] tăng dần → giá trị cuối mỗi tuần
  $o = [ordered]@{}; foreach ($p in $pairs) { $d = [datetime]::ParseExact($p[0], "yyyy-MM-dd", $null); $k = $d.AddDays(-(([int]$d.DayOfWeek + 6) % 7)).ToString("yyyy-MM-dd"); $o[$k] = @($p[0], $p[1]) }
  @($o.Values)
}
# 9a. Hàng hóa và tỷ giá (VNDirect)
try {
  $com = [ordered]@{}
  $cl = @("GEN1ST_BRENT_OIL","GEN1ST_WTI_OIL","GEN1ST_N_GAS","HRC_3MM_EXPORT","GEN1ST_TIO","SPOT_IRON_QINGDAO","SPOT_GOLDS","GEN1ST_RUB_TCM","GEN1ST_RUB_SHAI","GEN1ST_SUGAR11","GEN1ST_COTTON2","GEN1ST_COFF_C","GEN1ST_COPPER","GEN1ST_ALUMI","GEN1ST_SOY_MEAL","GEN1ST_CORN")
  $urls = @($cl | % { "$VN/commodities?q=code:$_~locale:EN_GB~tradingDate:gte:$since&sort=tradingDate:asc&size=2000&fields=code,commonName,tradingDate,closePrice" })
  $urls += @("USD_VND","CNY_VND") | % { "$VN/currencies?q=code:$_~tradingDate:gte:$since&sort=tradingDate:asc&size=2000&fields=code,tradingDate,closePrice,locale" }
  $res = Get-Many $urls 6
  foreach ($u in $urls) {
    if (-not $res[$u]) { continue }
    $rows = @(($res[$u] | ConvertFrom-Json).data | ? { $_.closePrice -gt 0 }); if (-not $rows.Count) { continue }
    $seen = @{}; $pairs = @(); foreach ($r in $rows) { if ($seen[$r.tradingDate]) { continue }; $seen[$r.tradingDate] = 1; $pairs += ,@([string]$r.tradingDate, (G4 $r.closePrice)) }
    $com[$rows[0].code] = Weekly $pairs
  }
  $macro.com = $com; $macro.src.vnd = "ok " + $com.Count
} catch { $macro.src.vnd = "lỗi: " + $_.Exception.Message }
# 9b. FRED: lãi suất Fed, lợi suất TPCP Mỹ 2 và 10 năm, chỉ số USD
try {
  $fred = [ordered]@{}
  foreach ($id in @("DFF","DGS2","DGS10","DTWEXBGS")) {
    # FRED chặn cả máy chủ: một chuỗi lỗi thì bỏ các chuỗi còn lại, chuyển ngay sang nguồn thay thế
    try { $lines = (Get-Text "https://fred.stlouisfed.org/graph/fredgraph.csv?id=$id&cosd=$since&fq=Weekly%2C%20Ending%20Friday&fam=avg" -Fast) -split "`n" | Select-Object -Skip 1 } catch { break }
    $pairs = @(); foreach ($ln in $lines) { $p = $ln.Trim() -split ','; if ($p.Count -eq 2 -and $p[1] -ne '.' -and $p[1] -ne '') { $pairs += ,@($p[0], (G4 ([double]::Parse($p[1], [Globalization.CultureInfo]::InvariantCulture)))) } }
    if ($pairs.Count) { $fred[$id] = $pairs }
  }
  # FRED thường chặn máy chủ GitHub: thay bằng NY Fed (lãi suất Fed) và Yahoo Finance (lợi suất 10 năm, chỉ số USD DXY)
  $fsrc = [ordered]@{}
  if (-not $fred.DFF) {
    try {
      $j = Get-Json "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=$since&endDate=$((Get-Date).ToString('yyyy-MM-dd'))"
      $pairs = @($j.refRates | Sort-Object effectiveDate | % { ,@([string]$_.effectiveDate, (G4 $_.percentRate)) })
      if ($pairs.Count) { $fred.DFF = Weekly $pairs; $fsrc.DFF = "NY Fed" }
    } catch { }
  }
  foreach ($kv in @(@("DGS10", "%5ETNX"), @("DXY", "DX-Y.NYB"))) {
    if ($fred[$kv[0]] -or ($kv[0] -eq "DXY" -and $fred.DTWEXBGS)) { continue }
    try {
      $r = (Get-Json "https://query1.finance.yahoo.com/v8/finance/chart/$($kv[1])?range=3y&interval=1d").chart.result[0]
      $q = $r.indicators.quote[0].close; $pairs = @()
      for ($i = 0; $i -lt $r.timestamp.Count; $i++) { if ($null -ne $q[$i]) { $pairs += ,@((IsoOf $r.timestamp[$i]), (G4 $q[$i])) } }
      if ($pairs.Count) { $fred[$kv[0]] = Weekly $pairs; $fsrc[$kv[0]] = "Yahoo Finance" }
    } catch { }
  }
  $macro.fred = $fred; $macro.fsrc = $fsrc
  $macro.src.fred = $(if ($fred.Count) { "ok " + $fred.Count + $(if ($fsrc.Count) { " (thay thế: " + (@($fsrc.Values | Select-Object -Unique) -join ", ") + ")" }) } else { "lỗi: không tải được" })
} catch { $macro.src.fred = "lỗi: " + $_.Exception.Message }
# 9c. IMF (có dự báo) và World Bank: số liệu năm của Việt Nam
try {
  $imf = [ordered]@{}; $y0 = (Get-Date).Year - 4; $per = (($y0)..((Get-Date).Year + 2)) -join ','
  foreach ($id in @("NGDP_RPCH","PCPIPCH","BCA_NGDPD","GGXWDG_NGDP")) {
    $j = Get-Text "https://www.imf.org/external/datamapper/api/v1/$id/VNM?periods=$per" -Fast | ConvertFrom-Json
    $v = $j.values.$id.VNM; if ($v) { $o = [ordered]@{}; foreach ($p in $v.PSObject.Properties) { $o[$p.Name] = G4 $p.Value }; $imf[$id] = $o }
  }
  $macro.imf = $imf; $macro.src.imf = "ok " + $imf.Count
} catch { $macro.src.imf = "lỗi: " + $_.Exception.Message }
try {
  $wb = [ordered]@{}
  foreach ($id in @("FR.INR.LEND","FS.AST.PRVT.GD.ZS","NY.GDP.MKTP.KD.ZG")) {
    $j = Get-Json "https://api.worldbank.org/v2/country/VN/indicator/$($id)?format=json&mrv=6"
    $o = [ordered]@{}; foreach ($r in $j[1]) { if ($null -ne $r.value) { $o[$r.date] = G4 $r.value } }; $wb[$id] = $o
  }
  $macro.wb = $wb; $macro.src.wb = "ok " + $wb.Count
} catch { $macro.src.wb = "lỗi: " + $_.Exception.Message }
# 9d. Cục Thống kê (NSO): báo cáo kinh tế - xã hội hằng tháng và chỉ số sản xuất công nghiệp (qua WordPress API của trang)
function Plain($html) { $t = [regex]::Replace($html, "<[^>]+>", " "); $t = [Net.WebUtility]::HtmlDecode($t); [regex]::Replace($t, "\s+", " ") }
function YoY($text, $anchor) {
  $i = $text.IndexOf($anchor); if ($i -lt 0) { return $null }
  $seg = $text.Substring($i, [Math]::Min(700, $text.Length - $i))
  $m = [regex]::Match($seg, "([0-9]+(?:,[0-9]+)?)%\s*so với cùng kỳ"); if (-not $m.Success) { return $null }
  $pre = $seg.Substring(0, $m.Index); $ti = $pre.LastIndexOf("tăng"); $gi = $pre.LastIndexOf("giảm")
  $v = [double]::Parse($m.Groups[1].Value.Replace(",", "."), [Globalization.CultureInfo]::InvariantCulture)
  if ($gi -gt $ti) { -$v } else { $v }
}
try {
  $nso = @()
  # thẻ 727 = "báo cáo tình hình kinh tế - xã hội"; nếu trang đổi thẻ thì tìm theo tiêu đề
  $posts = @((Get-Json "https://www.nso.gov.vn/wp-json/wp/v2/posts?per_page=13&tags=727&_fields=date,link,title,content") | % { $_ })
  if ($posts.Count -lt 3) { $posts = @((Get-Json "https://www.nso.gov.vn/wp-json/wp/v2/posts?per_page=100&search=$([uri]::EscapeDataString('Báo cáo tình hình kinh tế'))&_fields=date,link,title,content") | % { $_ }) }
  $posts = @($posts | ? { (Plain $_.title.rendered) -match "^Báo cáo tình hình kinh tế" } | Sort-Object { $_.date } -Descending | Select-Object -First 13)
  foreach ($p in $posts) {
    $t = Plain $p.content.rendered
    $r = [ordered]@{ d = ([string]$p.date).Substring(0, 10); title = (Plain $p.title.rendered).Trim(); url = $p.link
      cpi = YoY $t "Chỉ số giá tiêu dùng (CPI)"; iip = YoY $t "Chỉ số sản xuất công nghiệp (IIP)"; retail = YoY $t "Tổng mức bán lẻ hàng hóa và doanh thu dịch vụ tiêu dùng"
      exp = YoY $t "Kim ngạch xuất khẩu hàng hóa"; imp = YoY $t "Kim ngạch nhập khẩu hàng hóa"; pubinv = YoY $t "Vốn đầu tư thực hiện từ nguồn ngân sách nhà nước"
      fdi = YoY $t "Vốn đầu tư trực tiếp nước ngoài thực hiện tại Việt Nam"; fish = YoY $t "Sản lượng thủy sản"; freight = YoY $t "Vận tải hàng hóa"
      tourist = YoY $t "Khách quốc tế đến Việt Nam"; gdp = YoY $t "Tổng sản phẩm trong nước (GDP)" }
    $m = [regex]::Match($t, "lạm phát cơ bản (tăng|giảm) ([0-9]+(?:,[0-9]+)?)%"); if ($m.Success) { $r.core = [double]$m.Groups[2].Value.Replace(",", ".") * $(if ($m.Groups[1].Value -eq "giảm") { -1 } else { 1 }) }
    $nso += ,$r
  }
  $iipPosts = @((Get-Json "https://www.nso.gov.vn/wp-json/wp/v2/posts?per_page=13&search=$([uri]::EscapeDataString('Chỉ số sản xuất công nghiệp tháng'))&_fields=date,link,title,content") | % { $_ } | ? { (Plain $_.title.rendered) -match "^Chỉ số sản xuất công nghiệp" })
  $iip = @()
  foreach ($p in ($iipPosts | Sort-Object { $_.date } -Descending)) {
    $t = Plain $p.content.rendered
    $iip += ,([ordered]@{ d = ([string]$p.date).Substring(0, 10); url = $p.link; mfg = YoY $t "ngành chế biến, chế tạo"; power = YoY $t "ngành sản xuất và phân phối điện"; mining = YoY $t "ngành khai khoáng" })
  }
  $macro.nso = $nso; $macro.nsoIip = $iip; $macro.src.nso = "ok " + $nso.Count + "/" + $iip.Count
} catch { $macro.src.nso = "lỗi: " + $_.Exception.Message }
# 9e. Ngân hàng Nhà nước: tăng trưởng tín dụng (so với cuối năm trước) và lãi suất liên ngân hàng
try {
  $h = Get-Text "https://sbv.gov.vn/vi/du-no-tin-dung-doi-voi-nen-kt-dttktt" -Fast
  $lab = [regex]::Match($h, "const labels\s*=\s*\[([^\]]*)\]"); $tot = [regex]::Match($h, "const tongCong\s*=\s*\[([^\]]*)\]")
  if ($lab.Success -and $tot.Success) {
    $L = @($lab.Groups[1].Value -split ',' | % { $_.Trim().Trim('"') }); $V = @($tot.Groups[1].Value -split ',' | % { [double]::Parse($_.Trim(), [Globalization.CultureInfo]::InvariantCulture) })
    $macro.credit = @(for ($i = 0; $i -lt [Math]::Min($L.Count, $V.Count); $i++) { ,@($L[$i], $V[$i]) })
  }
  $macro.src.sbvCredit = if ($macro.credit) { "ok" } else { "không đọc được bảng" }
} catch { $macro.src.sbvCredit = "lỗi: " + $_.Exception.Message }
try {
  $t = Plain (Get-Text "https://dttktt.sbv.gov.vn/webcenter/portal/vi/menu/rm/ls/lsttlnh" -Fast)
  $ib = [ordered]@{}
  foreach ($k in @("Qua đêm","1 Tuần","1 Tháng","3 Tháng")) { $m = [regex]::Match($t, [regex]::Escape($k) + "\s+([0-9]+,[0-9]+)"); if ($m.Success) { $ib[$k] = [double]$m.Groups[1].Value.Replace(",", ".") } }
  $m = [regex]::Match($t, "Ngày áp dụng:?\s*([0-9]{2}/[0-9]{2}/[0-9]{4})"); if ($m.Success) { $ib.d = $m.Groups[1].Value }
  if ($ib.Count) { $macro.interbank = $ib }
  $macro.src.sbvRate = if ($ib.Count) { "ok" } else { "không đọc được bảng" }
} catch { $macro.src.sbvRate = "lỗi: " + $_.Exception.Message }
# Nguồn nào lỗi lần này thì giữ số liệu của lần cập nhật trước (đọc từ trang đã xuất bản)
try { $prev = Get-SiteJson "macro.json" } catch { $prev = $null }
if ($prev) {
  $keep = [ordered]@{ vnd = @("com"); fred = @("fred", "fsrc"); imf = @("imf"); wb = @("wb"); nso = @("nso", "nsoIip"); sbvCredit = @("credit"); sbvRate = @("interbank") }
  foreach ($k in @($keep.Keys)) {
    $f = $keep[$k]
    if ($macro.src[$k] -match '^ok' -or -not $prev.($f[0])) { continue }
    foreach ($x in $f) { if ($prev.$x) { $macro[$x] = $prev.$x } }
    $since0 = if ($prev.stale -and $prev.stale.$k) { $prev.stale.$k } else { ([string]$prev.updated).Substring(0, 10) }
    if (-not $macro.stale) { $macro.stale = [ordered]@{} }
    $macro.stale[$k] = $since0
  }
}
Save "macro.json" $macro 6
"Vĩ mô: " + (($macro.src.GetEnumerator() | % { "$($_.Key)=$($_.Value)" }) -join "; ")
}
$tot = (Get-ChildItem $outDir | Measure-Object Length -Sum).Sum
"Tổng dữ liệu $([math]::Round($tot/1MB,1)) MB"
# curl dự phòng có thể để lại mã lỗi; dữ liệu thiếu đã được ghi nhận trong macro.src
exit 0
