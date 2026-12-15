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
  catch {
    $e = $_.Exception; while ($e.InnerException) { $e = $e.InnerException }; $msg = $e.Message
    $exe = if ($env:OS -eq "Windows_NT") { "curl.exe" } else { "curl" }; $t = & $exe -s -f -L -m $sec -A $UA $url
    if ($LASTEXITCODE -ne 0 -or -not $t) { throw "$msg (curl mã $LASTEXITCODE)" }; $t -join "`n"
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
$recBad = @()
for ($b = 0; $b -lt $full.Count; $b += 16) {
  $batch = $full.GetRange($b, [Math]::Min(16, $full.Count - $b))
  $tasks = @{}
  foreach ($c in $batch) { $tasks[$c] = $http.GetStringAsync("https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=$c&from=$from&to=$to") }
  foreach ($c in $batch) {
    $f = $null; try { $f = Build-Full $cx ($tasks[$c].GetAwaiter().GetResult() | ConvertFrom-Json) } catch { }
    $ri = $recInc[$c]
    if (-not $f) { if ($ri) { $hist[$c] = $ri.hist; $week[$c] = $ri.week; $nInc++ }; continue }   # tải đủ lỗi: dùng bản ghép
    if ($ri) { $dif = Compare-Hist $cx $ri $f; if ($dif.days -or $dif.weeks) { $recBad += "$c ($($dif.days) phiên, $($dif.weeks) tuần)" } }
    if ($f.hist) { $hist[$c] = $f.hist }; $week[$c] = $f.week
  }
}
$old = $null; $oh = $null
"Có lịch sử: $($hist.Count) (ghép tăng dần $nInc mã, tải đủ 5 năm $($full.Count) mã: $nAdj mã do nguồn điều chỉnh giá, $nEv mã có sự kiện quyền 7 ngày qua, $($recInc.Count) mã đối chiếu định kỳ nhóm $recGroup/20)"
if ($recInc.Count) { if ($recBad.Count) { "Đối chiếu định kỳ: $($recBad.Count)/$($recInc.Count) mã ghép tăng dần lệch bản tải đủ, đã thay bằng bản tải đủ: " + (($recBad | Select-Object -First 20) -join ", ") } else { "Đối chiếu định kỳ: $($recInc.Count) mã ghép tăng dần khớp bản tải đủ" } }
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
$runFail = @{}; $runOk = @{}; $runTried = @{}; $runErr = @{}; $runProbe = @{}
# Bộ ngắt theo máy chủ: xem cb.ps1 (lùi dần theo loại lỗi, thăm dò 1 yêu cầu mỗi lần chạy khi đang tạm dừng)
function Get-Src($url, [switch]$Fast, [switch]$Json) {
  $h = ([uri]$url).Host; $hs = $health[$h]
  $g = CB-Gate $hs $nowU ([bool]$runProbe[$h])
  if ($g -eq "closed") { throw "nguồn $h tạm dừng tới $($hs.until)" }
  if ($g -eq "probe") { $runProbe[$h] = 1 }
  if ([int]$runFail[$h] -ge 2 -and -not $runOk[$h]) { throw "nguồn $h lỗi liên tiếp trong lần chạy này, bỏ qua" }
  $runTried[$h] = 1
  try { $t = Get-Text $url -Fast:$Fast } catch { $runFail[$h] = [int]$runFail[$h] + 1; $runErr[$h] = $_.Exception.Message; throw }
  $runFail[$h] = 0; $runOk[$h] = 1
  if ($g -eq "probe") { $hs.until = ""; Write-Host "Thăm dò $($h): nguồn đã hồi phục, mở lại" }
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

# 9b. Lãi suất Fed, lợi suất TPCP Mỹ 2 và 10 năm, chỉ số USD: FRED trước; chuỗi nào FRED lỗi thì thử nguồn thay thế của chuỗi đó
$fred = [ordered]@{}; $fsrc = [ordered]@{}; $fErr = @()
foreach ($id in @("DFF","DGS2","DGS10","DTWEXBGS")) {
  try {
    $lines = (Get-Src "https://fred.stlouisfed.org/graph/fredgraph.csv?id=$id&cosd=$since&fq=Weekly%2C%20Ending%20Friday&fam=avg" -Fast) -split "`n" | Select-Object -Skip 1
    $pairs = @(); foreach ($ln in $lines) { $p = $ln.Trim() -split ','; if ($p.Count -eq 2 -and $p[1] -ne '.' -and $p[1] -ne '') { $pairs += ,@($p[0], (G4 ([double]::Parse($p[1], [Globalization.CultureInfo]::InvariantCulture)))) } }
    if ($pairs.Count) { $fred[$id] = $pairs } else { $fErr += "FRED $($id): rỗng" }
  } catch { $fErr += "FRED $($id): $($_.Exception.Message)" }
}
if (-not $fred.Contains("DFF")) {
  try {
    $j = Get-Src "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=$since&endDate=$((Get-Date).ToString('yyyy-MM-dd'))" -Fast -Json
    $pairs = @($j.refRates | Sort-Object effectiveDate | % { ,@([string]$_.effectiveDate, (G4 $_.percentRate)) })
    if ($pairs.Count) { $fred.DFF = Weekly $pairs; $fsrc.DFF = "NY Fed" }
  } catch { $fErr += "NY Fed: $($_.Exception.Message)" }
}
foreach ($kv in @(@("DGS10", "%5ETNX"), @("DXY", "DX-Y.NYB"))) {
  if ($fred.Contains($kv[0]) -or ($kv[0] -eq "DXY" -and $fred.Contains("DTWEXBGS"))) { continue }
  try {
    $r = (Get-Src "https://query1.finance.yahoo.com/v8/finance/chart/$($kv[1])?range=3y&interval=1d" -Fast -Json).chart.result[0]
    $q = $r.indicators.quote[0].close; $pairs = @()
    for ($i = 0; $i -lt $r.timestamp.Count; $i++) { if ($null -ne $q[$i]) { $pairs += ,@((IsoOf $r.timestamp[$i]), (G4 $q[$i])) } }
    # phiên hôm nay của Yahoo chưa chốt (giá trong phiên): bỏ điểm cuối nếu là hôm nay theo giờ Mỹ, như archive.ps1
    if ($pairs.Count -and $pairs[-1][0] -ge [DateTime]::UtcNow.AddHours(-5).ToString("yyyy-MM-dd")) { $pairs = if ($pairs.Count -gt 1) { @($pairs[0..($pairs.Count - 2)]) } else { @() } }
    if ($pairs.Count) { $fred[$kv[0]] = Weekly $pairs; $fsrc[$kv[0]] = "Yahoo Finance" }
  } catch { $fErr += "Yahoo $($kv[0]): $($_.Exception.Message)" }
}
# chỉ số USD: DTWEXBGS (FRED) hoặc DXY (Yahoo) là một chỉ tiêu; có một trong hai bản mới thì không giữ bản cũ của bản kia
$fWant = @("DFF", "DGS2", "DGS10", $(if ($fred.Contains("DTWEXBGS") -or -not $fred.Contains("DXY")) { "DTWEXBGS" } else { "DXY" }))
$fUsed = @($fsrc.Values | Select-Object -Unique)
# chỉ báo lỗi của chuỗi vẫn còn thiếu sau khi đã thử nguồn thay thế
$fMiss = @($fWant | ? { -not $fred.Contains($_) }); $alt = @{ DFF = "NY Fed"; DGS10 = "Yahoo DGS10"; DXY = "Yahoo DXY"; DTWEXBGS = "Yahoo DXY" }
$fErrShown = @($fErr | ? { $e = $_; @($fMiss | ? { $e -match "^FRED $_\b" -or ($alt[$_] -and $e.StartsWith($alt[$_])) }).Count })
$macro.src.fred = Status $fred $fWant $fErrShown $(if ($fUsed.Count) { "thay thế: " + ($fUsed -join ", ") })
$pf = if ($prev) { $prev.fred } else { $null }
if ($pf) {
  $hasUsd = $fred.Contains("DTWEXBGS") -or $fred.Contains("DXY")
  foreach ($p in @($pf.PSObject.Properties)) {
    if ($fred.Contains($p.Name)) { continue }
    if ($hasUsd -and ($p.Name -eq "DTWEXBGS" -or $p.Name -eq "DXY")) { continue }
    $fred[$p.Name] = $p.Value
    if ($prev.fsrc -and $prev.fsrc.($p.Name)) { $fsrc[$p.Name] = $prev.fsrc.($p.Name) }
    $k = "fred.$($p.Name)"; $sstale[$k] = if ($prev.sstale -and $prev.sstale.$k) { [string]$prev.sstale.$k } else { $prevDay }
  }
}
$macro.fred = $fred; $macro.fsrc = $fsrc

# 9c. IMF (có dự báo) và World Bank: số liệu năm của Việt Nam, mỗi chỉ tiêu tải riêng
$imf = [ordered]@{}; $iErr = @(); $y0 = (Get-Date).Year - 4; $per = (($y0)..((Get-Date).Year + 2)) -join ','
$imfIds = @("NGDP_RPCH","PCPIPCH","BCA_NGDPD","GGXWDG_NGDP")
foreach ($id in $imfIds) {
  try {
    $j = Get-Src "https://www.imf.org/external/datamapper/api/v1/$id/VNM?periods=$per" -Fast -Json
    $v = $j.values.$id.VNM; if ($v) { $o = [ordered]@{}; foreach ($p in $v.PSObject.Properties) { $o[$p.Name] = G4 $p.Value }; $imf[$id] = $o } else { $iErr += "$($id): rỗng" }
  } catch { $iErr += "$($id): $($_.Exception.Message)" }
}
$macro.src.imf = Status $imf $imfIds $iErr ""
Keep-Series "imf" $imf $(if ($prev) { $prev.imf })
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
  $posts = @((Get-Src "https://www.nso.gov.vn/wp-json/wp/v2/posts?per_page=13&tags=727&_fields=date,date_gmt,link,title,content" -Json) | % { $_ })
  if ($posts.Count -lt 3) { $posts = @((Get-Src "https://www.nso.gov.vn/wp-json/wp/v2/posts?per_page=100&search=$([uri]::EscapeDataString('Báo cáo tình hình kinh tế'))&_fields=date,date_gmt,link,title,content" -Json) | % { $_ }) }
  $posts = @($posts | ? { (Plain $_.title.rendered) -match "^Báo cáo tình hình kinh tế" } | Sort-Object { $_.date } -Descending | Select-Object -First 13)
  foreach ($p in $posts) {
    $t = Plain $p.content.rendered
    $r = [ordered]@{ d = ([string](Norm-Dates $p.date)).Substring(0, 10); pub = CB-Iso $p.date_gmt; title = (Plain $p.title.rendered).Trim(); url = $p.link
      cpi = YoY $t "Chỉ số giá tiêu dùng (CPI)"; iip = YoY $t "Chỉ số sản xuất công nghiệp (IIP)"; retail = YoY $t "Tổng mức bán lẻ hàng hóa và doanh thu dịch vụ tiêu dùng"
      exp = YoY $t "Kim ngạch xuất khẩu hàng hóa"; imp = YoY $t "Kim ngạch nhập khẩu hàng hóa"; pubinv = YoY $t "Vốn đầu tư thực hiện từ nguồn ngân sách nhà nước"
      fdi = YoY $t "Vốn đầu tư trực tiếp nước ngoài thực hiện tại Việt Nam"; fish = YoY $t "Sản lượng thủy sản"; freight = YoY $t "Vận tải hàng hóa"
      tourist = YoY $t "Khách quốc tế đến Việt Nam"; gdp = YoY $t "Tổng sản phẩm trong nước (GDP)" }
    $m = [regex]::Match($t, "lạm phát cơ bản (tăng|giảm) ([0-9]+(?:,[0-9]+)?)%"); if ($m.Success) { $r.core = [double]$m.Groups[2].Value.Replace(",", ".") * $(if ($m.Groups[1].Value -eq "giảm") { -1 } else { 1 }) }
    $nso += ,$r
  }
  if ($nso.Count) { $macro.nso = $nso; $macro.src.nso = "ok " + $nso.Count } else { $macro.src.nso = "lỗi: không có báo cáo" }
} catch { $macro.src.nso = "lỗi: " + (Short $_.Exception.Message) }
try {   # chỉ số sản xuất công nghiệp theo ngành: tải riêng, lỗi không ảnh hưởng báo cáo tháng ở trên
  $iipPosts = @((Get-Src "https://www.nso.gov.vn/wp-json/wp/v2/posts?per_page=13&search=$([uri]::EscapeDataString('Chỉ số sản xuất công nghiệp tháng'))&_fields=date,date_gmt,link,title,content" -Json) | % { $_ } | ? { (Plain $_.title.rendered) -match "^Chỉ số sản xuất công nghiệp" })
  $iip = @()
  foreach ($p in ($iipPosts | Sort-Object { $_.date } -Descending)) {
    $t = Plain $p.content.rendered
    $iip += ,([ordered]@{ d = ([string](Norm-Dates $p.date)).Substring(0, 10); pub = CB-Iso $p.date_gmt; url = $p.link; mfg = YoY $t "ngành chế biến, chế tạo"; power = YoY $t "ngành sản xuất và phân phối điện"; mining = YoY $t "ngành khai khoáng" })
  }
  if ($iip.Count) { $macro.nsoIip = $iip; $macro.src.nsoIip = "ok " + $iip.Count } else { $macro.src.nsoIip = "lỗi: không có báo cáo" }
} catch { $macro.src.nsoIip = "lỗi: " + (Short $_.Exception.Message) }

# 9e. Ngân hàng Nhà nước: tăng trưởng tín dụng (so với cuối năm trước) và lãi suất liên ngân hàng
try {
  $h = Get-Src "https://sbv.gov.vn/vi/du-no-tin-dung-doi-voi-nen-kt-dttktt" -Fast
  $lab = [regex]::Match($h, "const labels\s*=\s*\[([^\]]*)\]"); $tot = [regex]::Match($h, "const tongCong\s*=\s*\[([^\]]*)\]")
  if ($lab.Success -and $tot.Success) {
    $L = @($lab.Groups[1].Value -split ',' | % { $_.Trim().Trim('"') }); $V = @($tot.Groups[1].Value -split ',' | % { [double]::Parse($_.Trim(), [Globalization.CultureInfo]::InvariantCulture) })
    $macro.credit = @(for ($i = 0; $i -lt [Math]::Min($L.Count, $V.Count); $i++) { ,@($L[$i], $V[$i]) })
  }
  $macro.src.sbvCredit = if ($macro.credit) { "ok" } else { "lỗi: không đọc được bảng" }
} catch { $macro.src.sbvCredit = "lỗi: " + (Short $_.Exception.Message) }
try {
  $t = Plain (Get-Src "https://dttktt.sbv.gov.vn/webcenter/portal/vi/menu/rm/ls/lsttlnh" -Fast)
  $ib = [ordered]@{}
  foreach ($k in @("Qua đêm","1 Tuần","1 Tháng","3 Tháng")) { $m = [regex]::Match($t, [regex]::Escape($k) + "\s+([0-9]+,[0-9]+)"); if ($m.Success) { $ib[$k] = [double]$m.Groups[1].Value.Replace(",", ".") } }
  $m = [regex]::Match($t, "Ngày áp dụng:?\s*([0-9]{2}/[0-9]{2}/[0-9]{4})"); if ($m.Success) { $ib.d = $m.Groups[1].Value }
  if ($ib.Count) { $macro.interbank = $ib }
  $macro.src.sbvRate = if ($ib.Count) { "ok" } else { "lỗi: không đọc được bảng" }
} catch { $macro.src.sbvRate = "lỗi: " + (Short $_.Exception.Message) }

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
}
if ($sstale.Count) { $macro.sstale = $sstale }
# Tình trạng từng máy chủ nguồn: số lần chạy liên tiếp hỏng hoàn toàn, tạm dừng tới khi nào, lần thành công gần nhất
foreach ($h in @($runTried.Keys)) { $health[$h] = CB-Update $health[$h] ([bool]$runOk[$h]) ([string]$runErr[$h]) $nowU }
$hOut = [ordered]@{}; foreach ($h in ($health.Keys | Sort-Object)) { $hOut[$h] = [ordered]@{ fail = $health[$h].fail; kind = $health[$h].kind; until = $health[$h].until; ok = $health[$h].ok; err = $health[$h].err } }
$macro.health = $hOut
Save "macro.json" $macro 6
"Vĩ mô: " + (($macro.src.GetEnumerator() | % { "$($_.Key)=$($_.Value)" }) -join "; ")
$KN = @{ net = "lỗi mạng/máy chủ"; auth = "bị chặn (401/403)"; cfg = "sai đường dẫn (404)" }
$ps = @($hOut.Keys | ? { $hOut[$_].until }); if ($ps.Count) { "Nguồn đang tạm dừng: " + (($ps | % { "$_ tới $($hOut[$_].until) ($($KN[$hOut[$_].kind]), hỏng $($hOut[$_].fail) lần liên tiếp)" }) -join "; ") }
$pc = @($hOut.Keys | ? { $hOut[$_].kind -eq "cfg" }); if ($pc.Count) { "Lỗi cấu hình nguồn (không tạm dừng, cần sửa đường dẫn): " + ($pc -join ", ") }
if ($sstale.Count -or $macro.stale) { "Đang dùng số cũ: " + ((@($sstale.Keys | % { "$_ từ $($sstale[$_])" }) + @($(if ($macro.stale) { $macro.stale.Keys | % { "$_ từ $($macro.stale[$_])" } }))) -join ", ") }
}
$tot = (Get-ChildItem $outDir | Measure-Object Length -Sum).Sum
"Tổng dữ liệu $([math]::Round($tot/1MB,1)) MB"
# curl dự phòng có thể để lại mã lỗi; dữ liệu thiếu đã được ghi nhận trong macro.src
exit 0
