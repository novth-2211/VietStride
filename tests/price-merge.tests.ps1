# Kiểm thử ghép lịch sử giá (price-merge.ps1) trên dữ liệu giả lập, không gọi mạng.
# Chạy: powershell -NoProfile -ExecutionPolicy Bypass -File tests/price-merge.tests.ps1   (mã thoát 1 nếu có ca sai)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "..\price-merge.ps1")
$script:fail = 0; $script:pass = 0
function Check($name, $cond, $info = "") { if ($cond) { $script:pass++; "  đạt  $name" } else { $script:fail++; "  SAI  $name $info" } }

# Lịch phiên giả lập: 300 phiên (bỏ thứ Bảy, Chủ nhật), lưu 260 phiên gần nhất
$D5 = @(); $t = [long]1640995200   # 01/01/2022 00:00 UTC
while ($D5.Count -lt 300) { $dw = [DateTimeOffset]::FromUnixTimeSeconds($t).DayOfWeek; if ($dw -ne 'Saturday' -and $dw -ne 'Sunday') { $D5 += $t }; $t += 86400 }
$N5 = $D5.Count; $k0 = $N5 - 260
$pos = @{}; for ($i = 0; $i -lt $N5; $i++) { $pos[$D5[$i]] = $i }
$wIdx = @(); for ($i = 0; $i -lt $N5; $i++) { $wk = [Math]::Floor(($D5[$i] / 86400 + 3) / 7); if ($i -eq $N5 - 1 -or [Math]::Floor(($D5[$i + 1] / 86400 + 3) / 7) -ne $wk) { $wIdx += $i } }

# Chuỗi giá gốc: giá đóng cửa p(i) = 20 + 0,01 i (đã làm tròn 2 số), khối lượng 1000 + i
function Bars($idx, [scriptblock]$px = { param($i) 20 + 0.01 * $i }) {
  $o = @{ t = @(); o = @(); h = @(); l = @(); c = @(); v = @() }
  foreach ($i in $idx) { $p = [math]::Round((& $px $i), 2); $o.t += $D5[$i]; $o.o += $p; $o.h += $p; $o.l += $p; $o.c += $p; $o.v += 1000 + $i }
  [pscustomobject]$o
}
# Trạng thái đã xuất bản sau phiên L (chỉ số trong D5); bản mới có 2 phiên mới hơn
function Published($L, $j) {
  $cx0 = @{ D5 = @($D5[0..$L]); pos = @{}; k0 = [Math]::Max(0, $L + 1 - 260); wIdx = @() }
  for ($i = 0; $i -le $L; $i++) { $cx0.pos[$D5[$i]] = $i }
  for ($i = 0; $i -le $L; $i++) { $wk = [Math]::Floor(($D5[$i] / 86400 + 3) / 7); if ($i -eq $L -or [Math]::Floor(($D5[$i + 1] / 86400 + 3) / 7) -ne $wk) { $cx0.wIdx += $i } }
  $f = Build-Full $cx0 $j
  @{ hist = [pscustomobject]$f.hist; week = $f.week; D = @($D5[$cx0.k0..$L]); wt = @($cx0.wIdx | % { $D5[$_] }) }
}
$L = $N5 - 3
function Ctx($pub) { @{ D5 = $D5; pos = $pos; k0 = $k0; wIdx = $wIdx; ws = [Math]::Max(0, [Math]::Min($N5 - 10, ($N5 - 3) - 3)); oldD = $pub.D; oldWt = $pub.wt; oPrev = $pub.D[-2] } }
function Win($cx, $j) {   # cắt dữ liệu nguồn theo cửa sổ tải tăng dần
  $s = $D5[$cx.ws] - 1; $o = @{ t = @(); o = @(); h = @(); l = @(); c = @(); v = @() }
  for ($q = 0; $q -lt $j.t.Count; $q++) { if ($j.t[$q] -gt $s) { foreach ($k in @("t","o","h","l","c","v")) { $o[$k] += $j.$k[$q] } } }
  [pscustomobject]$o
}
function SameAsFull($name, $cx, $r, $src) {
  $f = Build-Full $cx $src; $d = Compare-Hist $cx $r $f
  Check $name ($r.ok -and $d.days -eq 0 -and $d.weeks -eq 0) "(ok=$($r.ok) why=$($r.why) lệch $($d.days) phiên, $($d.weeks) tuần)"
}
$all = 0..($N5 - 1)

"1. Ghép bình thường"
$src = Bars $all; $pub = Published $L (Bars (0..$L)); $cx = Ctx $pub
$r = Merge-Inc $cx $pub.hist $pub.week (Win $cx $src)
SameAsFull "ghép 2 phiên mới khớp bản tải đủ" $cx $r $src

"2. Chia tách cổ phiếu, cổ tức, quyền mua trong cửa sổ 10 phiên: nguồn điều chỉnh giá quá khứ"
foreach ($cs in @(@("chia tách 1:2", 0.5), @("cổ tức tiền 1.000 đ (giá 20)", 0.95), @("quyền mua 10:1 giá 10.000", 0.955))) {
  $ex = $N5 - 2; $fac = $cs[1]
  $adj = Bars $all { param($i) if ($i -lt $ex) { (20 + 0.01 * $i) * $fac } else { 20 + 0.01 * $i } }
  $r = Merge-Inc $cx $pub.hist $pub.week (Win $cx $adj)
  Check "$($cs[0]): phát hiện lệch, yêu cầu tải đủ" (-not $r.ok -and $r.why -eq "adj") "(why=$($r.why))"
}

"3. Điều chỉnh lịch sử nằm ngoài 10 phiên gần nhất: ghép không phát hiện, đối chiếu định kỳ phát hiện"
$adjOld = Bars $all { param($i) if ($i -lt $N5 - 30) { (20 + 0.01 * $i) * 0.9 } else { 20 + 0.01 * $i } }
$r = Merge-Inc $cx $pub.hist $pub.week (Win $cx $adjOld)
Check "ghép tăng dần không thấy (giới hạn đã biết)" $r.ok
$d = Compare-Hist $cx $r (Build-Full $cx $adjOld)
Check "đối chiếu với bản tải đủ thấy lệch" ($d.days -gt 0) "(lệch $($d.days) phiên)"

"4. Thiếu phiên (tạm ngừng giao dịch) trong cửa sổ"
$gap = Bars @($all | ? { $_ -ne $N5 - 2 })
$r = Merge-Inc $cx $pub.hist $pub.week (Win $cx $gap)
SameAsFull "phiên thiếu lấy giá phiên trước, khối lượng 0, khớp bản tải đủ" $cx $r $gap
Check "khối lượng phiên thiếu = 0" ($r.hist.v[$r.hist.v.Count - 2] -eq 0)

"5. Trùng phiên trong dữ liệu nguồn (lấy bản sau cùng)"
$w = Win $cx $src; $dup = [pscustomobject]@{ t = @($w.t + $w.t[-1]); o = @($w.o + 30); h = @($w.h + 30); l = @($w.l + 30); c = @($w.c + 30); v = @($w.v + 5) }
$r = Merge-Inc $cx $pub.hist $pub.week $dup
Check "giá phiên trùng là bản sau cùng" ($r.ok -and $r.hist.c[-1] -eq 30) "(c=$($r.hist.c[-1]))"
Check "không sinh thêm phiên" ($r.hist.c.Count -eq 260)
$f = Build-Full $cx ([pscustomobject]@{ t = @($src.t + $src.t[-1]); o = @($src.o + 30); h = @($src.h + 30); l = @($src.l + 30); c = @($src.c + 30); v = @($src.v + 5) })
Check "tải đủ cũng lấy bản sau cùng" ($f.hist.c[-1] -eq 30)

"6. Mã mới niêm yết, chuyển sàn, đổi mã"
$new = Bars (($N5 - 5)..($N5 - 1))
$f = Build-Full $cx $new
Check "mã mới: lịch sử bắt đầu đúng phiên niêm yết" ($f.hist.s -eq 255 -and $f.hist.c.Count -eq 5) "(s=$($f.hist.s), n=$($f.hist.c.Count))"
Check "mã mới: tuần trước niêm yết để trống" ($null -eq $f.week[0] -and $null -ne $f.week[-1])
# chuyển sàn: mã giữ nguyên, chuỗi giá liên tục; danh sách sàn lấy mới mỗi lần chạy nên ghép như bình thường
$r = Merge-Inc $cx $pub.hist $pub.week (Win $cx $src)
Check "chuyển sàn: ghép bình thường" $r.ok
# đổi mã: mã mới không có trên trang nên fetch-data tải đủ; nếu nguồn ghi giá mã mới từ phiên chuyển, lịch sử bắt đầu từ đó
$ren = Bars (($N5 - 3)..($N5 - 1))
$f = Build-Full $cx $ren
Check "đổi mã: mã mới tải đủ, không lẫn lịch sử mã cũ" ($f.hist.c.Count -eq 3)
# mã hủy niêm yết hoặc nguồn trả rỗng: giữ các phiên đã đóng cửa trên trang; phiên sau đó (phiên cuối trên trang có thể đang giao dịch) lấy giá phiên đóng cửa gần nhất, khối lượng 0
$r = Merge-Inc $cx $pub.hist $pub.week ([pscustomobject]@{ t = @(); o = @(); h = @(); l = @(); c = @(); v = @() })
Check "nguồn không còn dữ liệu: giữ phiên đã đóng cửa" ($r.ok -and $r.hist.c[-1] -eq $pub.hist.c[-2] -and $r.hist.v[-1] -eq 0 -and $r.hist.v[-4] -eq $pub.hist.v[-2])

"7. Lịch sử cũ đứt đoạn: yêu cầu tải đủ"
$broken = [pscustomobject]@{ s = $pub.hist.s; o = @($pub.hist.o[0..99]); h = @($pub.hist.h[0..99]); l = @($pub.hist.l[0..99]); c = @($pub.hist.c[0..99]); v = @($pub.hist.v[0..99]) }
$r = Merge-Inc $cx $broken $pub.week (Win $cx $src)
Check "phát hiện thiếu phiên không lấp được" (-not $r.ok -and $r.why -eq "gap") "(why=$($r.why))"

"8. Ghép lặp nhiều lần không tích lũy sai lệch"
$state = Published ($N5 - 21) (Bars (0..($N5 - 21)))
for ($L2 = $N5 - 19; $L2 -le $N5 - 1; $L2 += 2) {
  $sub = @($D5[0..$L2]); $cxi = @{ D5 = $sub; pos = @{}; k0 = [Math]::Max(0, $L2 + 1 - 260); wIdx = @(); oldD = $state.D; oldWt = $state.wt; oPrev = $state.D[-2] }
  for ($i = 0; $i -le $L2; $i++) { $cxi.pos[$D5[$i]] = $i }
  for ($i = 0; $i -le $L2; $i++) { $wk = [Math]::Floor(($D5[$i] / 86400 + 3) / 7); if ($i -eq $L2 -or [Math]::Floor(($D5[$i + 1] / 86400 + 3) / 7) -ne $wk) { $cxi.wIdx += $i } }
  $iL = $cxi.pos[$state.D[-1]]; $cxi.ws = [Math]::Max(0, [Math]::Min($L2 + 1 - 10, $iL - 3))
  $s = $D5[$cxi.ws] - 1; $jj = Bars @(0..$L2 | ? { $D5[$_] -gt $s })
  $r = Merge-Inc $cxi $state.hist $state.week $jj
  if (-not $r.ok) { break }
  $state = @{ hist = [pscustomobject]$r.hist; week = $r.week; D = @($sub[$cxi.k0..$L2]); wt = @($cxi.wIdx | % { $D5[$_] }) }
}
SameAsFull "10 lần ghép liên tiếp vẫn khớp bản tải đủ" (Ctx $state) @{ ok = $r.ok; hist = $state.hist; week = $state.week } $src

""
"Kết quả: $script:pass ca đạt, $script:fail ca sai"
if ($script:fail) { exit 1 }
