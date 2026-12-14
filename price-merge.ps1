# Ghép lịch sử giá (dùng chung cho fetch-data.ps1 và tests/price-merge.tests.ps1). Không gọi mạng, không đọc ghi tệp.
# Ngữ cảnh $cx:
#   D5    : lịch phiên 5 năm (unix, tăng dần, từ VN-Index)      pos  : bảng ngày → chỉ số trong D5
#   k0    : chỉ số phiên đầu của 260 phiên lưu theo ngày        wIdx : chỉ số phiên cuối mỗi tuần trong D5
#   ws    : chỉ số phiên đầu cửa sổ tải tăng dần (khoảng 10 phiên gần nhất)
#   oldD  : lịch 260 phiên của bản đã xuất bản                 oldWt: ngày các tuần của w5.json đã xuất bản
#   oPrev : phiên áp chót của bản đã xuất bản (phiên cuối có thể đang giao dịch nên không dùng để so)
# Dữ liệu một mã từ dchart: $j = { t, o, h, l, c, v } (giá đã điều chỉnh của nguồn).
# Quy tắc chung: phiên mã không giao dịch (tạm ngừng, thiếu phiên) lấy giá đóng cửa phiên trước, khối lượng 0;
# trùng phiên trong dữ liệu nguồn thì lấy bản sau cùng.

function R2($x) { if ($null -eq $x) { return $null }; [math]::Round([double]$x, 2) }

# Tải đủ 5 năm: trả @{ hist; week } hoặc $null nếu không có dữ liệu
function Build-Full($cx, $j) {
  if (-not $j -or -not $j.t -or $j.t.Count -eq 0) { return $null }
  $n = $cx.D5.Count; $k0 = $cx.k0
  $o = New-Object object[] $n; $h = New-Object object[] $n; $l = New-Object object[] $n; $cl = New-Object object[] $n; $v = New-Object object[] $n
  for ($q = 0; $q -lt $j.t.Count; $q++) {
    $p = $cx.pos[[long]$j.t[$q]]; if ($null -eq $p) { continue }
    $o[$p] = R2 $j.o[$q]; $h[$p] = R2 $j.h[$q]; $l[$p] = R2 $j.l[$q]; $cl[$p] = R2 $j.c[$q]; $v[$p] = [long]$j.v[$q]
  }
  $s = 0; while ($s -lt $n -and $null -eq $cl[$s]) { $s++ }
  if ($s -ge $n) { return $null }
  for ($p = $s + 1; $p -lt $n; $p++) { if ($null -eq $cl[$p]) { $x = $cl[$p-1]; $o[$p] = $x; $h[$p] = $x; $l[$p] = $x; $cl[$p] = $x; $v[$p] = 0 } }
  $week = @($cx.wIdx | % { if ($_ -ge $s) { $cl[$_] } else { $null } })
  if ($s -lt $k0) { $s = $k0 }
  $hist = $null
  if ($s -le $n - 1) { $hist = [ordered]@{ s = $s - $k0; o = @($o[$s..($n-1)]); h = @($h[$s..($n-1)]); l = @($l[$s..($n-1)]); c = @($cl[$s..($n-1)]); v = @($v[$s..($n-1)]) } }
  @{ hist = $hist; week = $week }
}

# Ghép tăng dần: $oc = lịch sử ngày đã xuất bản của mã {s,o,h,l,c,v}; $owc = giá đóng cửa tuần đã xuất bản (theo oldWt);
# $j = dữ liệu cửa sổ gần nhất. Trả @{ ok = $true; hist; week } hoặc @{ ok = $false; why = "adj" | "gap" | "none" }:
#   adj : giá một phiên đã đóng cửa trong cửa sổ khác bản đã xuất bản (nguồn điều chỉnh giá quá khứ: cổ tức, chia tách, quyền mua…)
#   gap : thiếu phiên không lấp được (lịch sử cũ đứt đoạn)      none: không còn phiên nào trong 260 phiên
function Merge-Inc($cx, $oc, $owc, $j) {
  $D5 = $cx.D5; $N5 = $D5.Count; $k0 = $cx.k0; $ws = $cx.ws; $oD = $cx.oldD
  $s0 = [int]$oc.s; $m = @{}
  for ($q = 0; $q -lt $oc.c.Count; $q++) { $m[[long]$oD[$s0 + $q]] = @($oc.o[$q], $oc.h[$q], $oc.l[$q], $oc.c[$q], $oc.v[$q]) }
  $nb = @{}
  if ($j -and $j.t) { for ($q = 0; $q -lt $j.t.Count; $q++) { $nb[[long]$j.t[$q]] = @((R2 $j.o[$q]), (R2 $j.h[$q]), (R2 $j.l[$q]), (R2 $j.c[$q]), [long]$j.v[$q]) } }
  for ($p = $ws; $p -lt $N5; $p++) {
    $dt = $D5[$p]; $nv = $nb[$dt]
    if ($nv -and $dt -le $cx.oPrev -and $m.ContainsKey($dt) -and $null -ne $m[$dt][3] -and [Math]::Abs([double]$m[$dt][3] - [double]$nv[3]) -gt 0.006) { return @{ ok = $false; why = "adj" } }
    if ($nv) { $m[$dt] = $nv }
    elseif ($dt -le $cx.oPrev -and $m.ContainsKey($dt)) { }   # nguồn không trả phiên đã đóng cửa: giữ bản đã xuất bản
    elseif ($p -gt 0 -and $m.ContainsKey($D5[$p - 1])) { $x = $m[$D5[$p - 1]][3]; $m[$dt] = @($x, $x, $x, $x, [long]0) }
    else { [void]$m.Remove($dt) }
  }
  $st = -1; for ($p = $k0; $p -lt $N5; $p++) { if ($m.ContainsKey($D5[$p])) { $st = $p; break } }
  if ($st -lt 0) { return @{ ok = $false; why = "none" } }
  $n2 = $N5 - $st
  $o = New-Object object[] $n2; $h = New-Object object[] $n2; $l = New-Object object[] $n2; $cl = New-Object object[] $n2; $v = New-Object object[] $n2
  for ($p = $st; $p -lt $N5; $p++) {
    $r = $m[$D5[$p]]; if (-not $r) { return @{ ok = $false; why = "gap" } }
    $i = $p - $st; $o[$i] = $r[0]; $h[$i] = $r[1]; $l[$i] = $r[2]; $cl[$i] = $r[3]; $v[$i] = $r[4]
  }
  # nến tuần: tuần trước cửa sổ lấy từ w5 cũ, tuần trong cửa sổ lấy giá đóng cửa ngày vừa ghép
  $wm = @{}; for ($q = 0; $q -lt $cx.oldWt.Count; $q++) { $wm[[long]$cx.oldWt[$q]] = $owc[$q] }
  $wStart = $D5[$ws]
  $week = @($cx.wIdx | % { $dt = $D5[$_]; if ($dt -ge $wStart) { if ($m.ContainsKey($dt)) { $m[$dt][3] } else { $null } } else { $wm[$dt] } })
  $e = $n2 - 1   # cắt mảng để ConvertTo-Json ghi ra mảng thường
  @{ ok = $true; hist = [ordered]@{ s = $st - $k0; o = @($o[0..$e]); h = @($h[0..$e]); l = @($l[0..$e]); c = @($cl[0..$e]); v = @($v[0..$e]) }; week = $week }
}

# So hai bản lịch sử của cùng một mã (đối chiếu định kỳ): số phiên lệch giá đóng cửa và số tuần lệch.
# Bỏ qua phiên cuối và tuần cuối: phiên đang giao dịch, hai lần tải cách nhau vài giây đã khác giá.
function Compare-Hist($cx, $a, $b) {
  $dd = 0; $wd = 0
  if (($null -eq $a.hist) -ne ($null -eq $b.hist)) { return @{ days = 999; weeks = 0 } }
  if ($a.hist) {
    $ma = @{}; for ($i = 0; $i -lt $a.hist.c.Count; $i++) { $ma[$a.hist.s + $i] = $a.hist.c[$i] }
    for ($i = 0; $i -lt $b.hist.c.Count - 1; $i++) { $x = $ma[$b.hist.s + $i]; $y = $b.hist.c[$i]; if ($null -eq $x -or [Math]::Abs([double]$x - [double]$y) -gt 0.006) { $dd++ } }
    $dd += [Math]::Abs($a.hist.c.Count - $b.hist.c.Count)
  }
  for ($i = 0; $i -lt [Math]::Min($a.week.Count, $b.week.Count) - 1; $i++) {
    $x = $a.week[$i]; $y = $b.week[$i]
    if (($null -eq $x) -ne ($null -eq $y)) { $wd++ } elseif ($null -ne $x -and [Math]::Abs([double]$x - [double]$y) -gt 0.006) { $wd++ }
  }
  @{ days = $dd; weeks = $wd }
}
