# Tải dữ liệu toàn thị trường (HOSE, HNX, UPCOM) từ VNDirect vào thư mục data/
#   data/universe.json : danh sách mã, ngành, chỉ số cơ bản, giá trần/sàn, 4 chỉ số thị trường (VN-Index, VN30, HNX, UPCoM)
#   data/h-<chữ cái>.json : lịch sử giá ~260 phiên, chia theo chữ cái đầu của mã
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
$BARS = 260
$http = New-Object System.Net.Http.HttpClient
$http.Timeout = [TimeSpan]::FromSeconds(60)
$http.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0")
function Get-Json($url) { ($http.GetStringAsync($url)).GetAwaiter().GetResult() | ConvertFrom-Json }
function R2($x) { if ($null -eq $x) { return $null }; [math]::Round([double]$x, 2) }

$outDir = Join-Path $PSScriptRoot "data"
New-Item -ItemType Directory -Force $outDir | Out-Null
$now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$to = $now + 86400; $from = $now - 86400 * 400

# 1. Danh sách mã + ngành (ICB cấp 2)
$stocks = (Get-Json "https://api-finfo.vndirect.com.vn/v4/stocks?q=type:stock~status:listed~floor:HOSE,HNX,UPCOM&size=5000&fields=code,companyName,shortName,floor,indexCode").data
$ind = @{}
foreach ($g in (Get-Json "https://api-finfo.vndirect.com.vn/v4/industry_classification?q=industryLevel:2&size=100").data) {
  foreach ($c in ($g.codeList -split ',')) { if ($c) { $ind[$c.Trim()] = $g.vietnameseName.Trim() } }
}
"Mã: $($stocks.Count)"

# 2. Chỉ số thị trường => lịch phiên chung
$indices = [ordered]@{}
foreach ($s in @("VNINDEX","VN30","HNX","UPCOM")) {
  $j = Get-Json "https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=$s&from=$from&to=$to"
  $k = [Math]::Max(0, $j.t.Count - $BARS); $e = $j.t.Count - 1
  $indices[$s] = [ordered]@{ t = @($j.t[$k..$e]); o = @($j.o[$k..$e] | % { R2 $_ }); h = @($j.h[$k..$e] | % { R2 $_ }); l = @($j.l[$k..$e] | % { R2 $_ }); c = @($j.c[$k..$e] | % { R2 $_ }); v = @($j.v[$k..$e]) }
}
$D = $indices.VNINDEX.t
$pos = @{}; for ($i = 0; $i -lt $D.Count; $i++) { $pos[[long]$D[$i]] = $i }

# 3. Lịch sử từng mã (song song 16 yêu cầu một lúc)
$hist = @{}
$codes = @($stocks | % { $_.code })
for ($b = 0; $b -lt $codes.Count; $b += 16) {
  $batch = $codes[$b..([Math]::Min($b + 15, $codes.Count - 1))]
  $tasks = @{}
  foreach ($c in $batch) { $tasks[$c] = $http.GetStringAsync("https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=$c&from=$from&to=$to") }
  foreach ($c in $batch) {
    try { $j = $tasks[$c].GetAwaiter().GetResult() | ConvertFrom-Json } catch { continue }
    if (-not $j.t -or $j.t.Count -eq 0) { continue }
    $n = $D.Count
    $o = New-Object object[] $n; $h = New-Object object[] $n; $l = New-Object object[] $n; $cl = New-Object object[] $n; $v = New-Object object[] $n
    for ($q = 0; $q -lt $j.t.Count; $q++) {
      $p = $pos[[long]$j.t[$q]]; if ($null -eq $p) { continue }
      $o[$p] = R2 $j.o[$q]; $h[$p] = R2 $j.h[$q]; $l[$p] = R2 $j.l[$q]; $cl[$p] = R2 $j.c[$q]; $v[$p] = [long]$j.v[$q]
    }
    $s = 0; while ($s -lt $n -and $null -eq $cl[$s]) { $s++ }
    if ($s -ge $n) { continue }
    for ($p = $s + 1; $p -lt $n; $p++) { if ($null -eq $cl[$p]) { $x = $cl[$p-1]; $o[$p] = $x; $h[$p] = $x; $l[$p] = $x; $cl[$p] = $x; $v[$p] = 0 } }
    $hist[$c] = [ordered]@{ s = $s; o = @($o[$s..($n-1)]); h = @($h[$s..($n-1)]); l = @($l[$s..($n-1)]); c = @($cl[$s..($n-1)]); v = @($v[$s..($n-1)]) }
  }
  Write-Progress -Activity "Lịch sử giá" -Status "$($b + $batch.Count)/$($codes.Count)" -PercentComplete (100 * ($b + $batch.Count) / $codes.Count)
}
"Có lịch sử: $($hist.Count)"

# 4. Chỉ số tài chính theo lô 40 mã (báo cáo quý gần nhất, VNDirect ratios)
#    định giá, tăng trưởng, sức khỏe tài chính, hiệu quả, quản trị; riêng ngân hàng có NIM, nợ xấu, CAR…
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
for ($b = 0; $b -lt $codes.Count; $b += 40) {
  $list = ($codes[$b..([Math]::Min($b + 39, $codes.Count - 1))]) -join ','
  $r = Get-Json "https://api-finfo.vndirect.com.vn/v4/ratios/latest?filter=itemCode:$items&where=code:$list&order=reportDate&fields=code,itemCode,value,reportDate&size=5000"
  foreach ($row in $r.data) {
    if ($null -eq $row.value) { continue }
    if (-not $fund[$row.code]) { $fund[$row.code] = [ordered]@{} }
    $k = $map[[string]$row.itemCode]; if ($k) { $fund[$row.code][$k] = [double]("{0:G5}" -f [double]$row.value) }
    if ([string]$row.itemCode -eq "52002") { $fund[$row.code]["fsDate"] = $row.reportDate }
  }
}

# 5. Giá tham chiếu/trần/sàn phiên gần nhất
$lastDate = [DateTimeOffset]::FromUnixTimeSeconds([long]$D[-1]).UtcDateTime.ToString("yyyy-MM-dd")
$band = @{}
foreach ($p in (Get-Json "https://api-finfo.vndirect.com.vn/v4/stock_prices?q=date:$lastDate~type:STOCK&size=5000&fields=code,basicPrice,ceilingPrice,floorPrice").data) {
  $band[$p.code] = @((R2 $p.basicPrice), (R2 $p.ceilingPrice), (R2 $p.floorPrice))
}

# 6. Ghi file
$shards = @{}
$list = @()
foreach ($st in ($stocks | Sort-Object code)) {
  $c = $st.code; if (-not $hist[$c]) { continue }
  $sh = $c.Substring(0,1)
  if (-not $shards[$sh]) { $shards[$sh] = [ordered]@{} }
  $shards[$sh][$c] = $hist[$c]
  $nm = if ($st.shortName) { $st.shortName } else { $st.companyName }
  $list += ,([ordered]@{ c = $c; n = ([string]$nm).Trim(); f = $st.floor; i = $ind[$c]; x = $st.indexCode; fu = $fund[$c]; b = $band[$c] })
}
$enc = New-Object Text.UTF8Encoding $false
foreach ($k in $shards.Keys) {
  [IO.File]::WriteAllText((Join-Path $outDir "h-$k.json"), ($shards[$k] | ConvertTo-Json -Depth 4 -Compress), $enc)
}
$uni = [ordered]@{ updated = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK"); source = "VNDirect"; dates = $D; bandDate = $lastDate; indices = $indices; shards = @($shards.Keys | Sort-Object); stocks = $list }
[IO.File]::WriteAllText((Join-Path $outDir "universe.json"), ($uni | ConvertTo-Json -Depth 6 -Compress), $enc)
$tot = (Get-ChildItem $outDir | Measure-Object Length -Sum).Sum
"Đã lưu $($list.Count) mã, $($shards.Count) tệp lịch sử, tổng $([math]::Round($tot/1MB,1)) MB"
