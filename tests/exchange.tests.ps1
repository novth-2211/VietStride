# Kiểm thử đợt chuyển sàn ở phần PowerShell (exchange.ps1, ghép giá), không gọi mạng. Mã thoát 1 nếu có ca sai.
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "..\exchange.ps1"); . (Join-Path $PSScriptRoot "..\price-merge.ps1")
$script:fail = 0; $script:pass = 0
function Check($name, $cond, $info = "") { if ($cond) { $script:pass++; "  đạt  $name" } else { $script:fail++; "  SAI  $name $info" } }
$X = Read-Transfers (Join-Path $PSScriptRoot "..\exchange-transfer.json")
Check "299 mã" ($X.by.Count -eq 299) $X.by.Count
Check "ngày tạm ngừng" ((Test-Halted $X "SHS" "2026-12-24") -and (Test-Halted $X "SHS" "2026-12-25") -and -not (Test-Halted $X "SHS" "2026-12-23") -and -not (Test-Halted $X "SHS" "2026-12-28") -and -not (Test-Halted $X "FPT" "2026-12-24"))
Check "HNX-Index đến 23/12, UPCoM-Index không dừng" ((Get-IndexLast $X "HNX") -eq "2026-12-23" -and $null -eq (Get-IndexLast $X "UPCOM"))
function Row($c, $f) { [pscustomobject]@{ code = $c; companyName = "CTCP $c"; shortName = $c; floor = $f; indexCode = $null } }
$old = @([pscustomobject]@{ c = "SHS"; n = "SHS"; f = "HNX"; x = "HNX30" }, [pscustomobject]@{ c = "MBS"; n = "MBS"; f = "HNX"; x = $null }, [pscustomobject]@{ c = "XYZ"; n = "x"; f = "HOSE"; x = $null })
foreach ($d in @("2026-12-23", "2026-12-24", "2026-12-25")) {
  $r = Resolve-Stocks $X @((Row "SHS" "HNX"), (Row "MBS" "HNX"), (Row "FPT" "HOSE"), (Row "ACV" "UPCOM")) $old $d
  Check "$d vẫn là HNX, không thêm mã" ((($r.stocks | ? { -not $_.ms }) | % { "$($_.code):$($_.floor)" }) -join " " -eq "SHS:HNX MBS:HNX FPT:HOSE ACV:UPCOM") (($r.stocks | % { "$($_.code):$($_.floor)" }) -join " ")
}
$r = Resolve-Stocks $X @((Row "SHS" "HNX"), (Row "SHS" "HOSE"), (Row "FPT" "HOSE"), (Row "ACV" "UPCOM")) $old "2026-12-28"
$s = @($r.stocks | ? { $_.code -eq "SHS" })
Check "28/12 mã ở hai sàn: một dòng, sàn HOSE" ($s.Count -eq 1 -and $s[0].floor -eq "HOSE" -and -not $s[0].srcFloor -and $r.log.dup.Count -eq 1)
$ms = @($r.stocks | ? { $_.code -eq "MBS" })[0]; $xy = @($r.stocks | ? { $_.code -eq "XYZ" })
Check "28/12 nguồn thiếu mã: giữ doanh nghiệp cũ ở HOSE, ghi ngày bắt đầu vắng" ($r.log.kept.Count -eq 1 -and $ms.floor -eq "HOSE" -and $ms.ms -eq "2026-12-28")
Check "mã khác vắng khỏi nguồn: vẫn giữ, không coi là hủy niêm yết" ($xy.Count -eq 1 -and $xy[0].floor -eq "HOSE" -and $xy[0].ms -eq "2026-12-28" -and $r.log.absent.Count -eq 1 -and $r.log.gone.Count -eq 0)
$old2 = @($old | % { $_ }) + @([pscustomobject]@{ c = "ABC"; n = "a"; f = "UPCOM"; x = $null; ms = "2026-12-21" })
$r2 = Resolve-Stocks $X @((Row "SHS" "HOSE"), (Row "FPT" "HOSE")) $old2 "2026-12-28" @{ XYZ = "nguồn ghi delisted"; MBS = "nguồn ghi delisted" }
Check "nguồn xác nhận hủy: bỏ mã thường; mã chuyển sàn vẫn giữ (hủy ở HNX là thủ tục); ngày vắng không bị ghi lại" ($r2.log.gone.Count -eq 1 -and $r2.log.gone[0] -eq "XYZ" -and @($r2.stocks | ? { $_.code -eq "MBS" }).Count -eq 1 -and @($r2.stocks | ? { $_.code -eq "ABC" })[0].ms -eq "2026-12-21")
$r = Resolve-Stocks $X @((Row "SHS" "HNX"), (Row "MBS" "HOSE")) $null "2026-12-28"
Check "28/12 nguồn chậm: sửa thành HOSE, ghi sàn nguồn" ($r.stocks[0].floor -eq "HOSE" -and $r.stocks[0].srcFloor -eq "HNX" -and $r.log.late.Count -eq 1)
$r = Resolve-Stocks $X @(, (Row "SHS" "HOSE")) $null "2026-12-24"
Check "24/12 nguồn đổi sớm: vẫn HNX" ($r.stocks[0].floor -eq "HNX" -and $r.log.early.Count -eq 1)
$r = Resolve-Stocks $X @(, (Row "FPT" "HOSE")) $old "2027-03-01"
Check "ngoài thời gian chuyển: mã vắng vẫn giữ khi chưa có bằng chứng" ($r.stocks.Count -eq 4 -and $r.log.absent.Count -eq 3)
$r = Resolve-Stocks $X @(, (Row "FPT" "HOSE")) $old "2027-03-01" @{ SHS = "x"; MBS = "x"; XYZ = "x" }
Check "ngoài thời gian chuyển: nguồn xác nhận hủy thì bỏ" ($r.stocks.Count -eq 1 -and $r.log.gone.Count -eq 3)

# ghép giá qua đợt chuyển: 22, 23, (24, 25 ngừng), 28/12
function U($d) { [DateTimeOffset]::new([datetime]::SpecifyKind([datetime]$d, 'Utc')).ToUnixTimeSeconds() }
$Dates = @("2026-12-16", "2026-12-17", "2026-12-18", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-28")
function Bars($ds, $v0 = 100) { $o = @{ t = @(); o = @(); h = @(); l = @(); c = @(); v = @() }; $i = 0; foreach ($d in $ds) { $p = 10 + $i * 0.1; $o.t += (U $d); foreach ($k in "o", "h", "l", "c") { $o[$k] += $p }; $o.v += ($v0 + $i); $i++ }; [pscustomobject]$o }
function Cx($n) { $T = @($Dates[0..($n - 1)] | % { U $_ }); $p = @{}; for ($i = 0; $i -lt $n; $i++) { $p[[long]$T[$i]] = $i }; @{ D5 = $T; pos = $p; k0 = 0; wIdx = @(($n - 1)); ws = 0; oldD = $null; oldWt = @(); oPrev = 0 } }
$tr = @($Dates | ? { $_ -notin "2026-12-24", "2026-12-25" })
$cx = Cx 9; $f = Build-Full $cx (Bars $tr)
Check "trước xử lý: hai ngày ngừng bị lấp khối lượng 0" ($f.hist.v[6] -eq 0 -and $f.hist.v[7] -eq 0)
$n = Set-Halt $X "SHS" $f.hist $Dates
Check "hai ngày ngừng: khối lượng rỗng, giữ giá 23/12" ($n -eq 2 -and $null -eq $f.hist.v[6] -and $null -eq $f.hist.v[7] -and $f.hist.c[7] -eq $f.hist.c[5])
Check "các phiên khác giữ nguyên" (($f.hist.v[0..5] -join ",") -eq "100,101,102,103,104,105" -and $f.hist.v[8] -eq 106)
Check "JSON ghi null" ((ConvertTo-Json $f.hist.v -Compress) -match "105,null,null,106")
$g = Build-Full $cx (Bars $tr); Check "mã ngoài danh sách không đổi" ((Set-Halt $X "FPT" $g.hist $Dates) -eq 0 -and $g.hist.v[6] -eq 0)
$h = Build-Full $cx (Bars $Dates); Check "có khớp lệnh thật ngày 24/12 (lịch bị lùi): giữ khối lượng" ((Set-Halt $X "SHS" $h.hist $Dates) -eq 0 -and $h.hist.v[6] -eq 106)
# tăng dần: bản đã xuất bản ngày 25/12 (có null), ghép phiên 28/12
$c8 = Cx 8; $p8 = Build-Full $c8 (Bars @($tr[0..5])); [void](Set-Halt $X "SHS" $p8.hist $Dates)
$pub = ConvertFrom-Json (ConvertTo-Json ([pscustomobject]$p8.hist) -Depth 5)
$cx.ws = 3; $cx.oldD = $c8.D5; $cx.oldWt = @($c8.D5[7]); $cx.oPrev = $c8.D5[6]
$m = Merge-Inc $cx $pub $p8.week (Bars $tr); [void](Set-Halt $X "SHS" $m.hist $Dates)
Check "ghép tăng dần 28/12 khớp bản tải đủ" ($m.ok -and (Compare-Hist $cx $m $f).days -eq 0 -and ($m.hist.v -join ",") -eq ($f.hist.v -join ",")) "$($m.why) $($m.hist.v -join ',')"
# lịch sử gián đoạn: nguồn chỉ trả từ 28/12 (đứt lịch sử cũ)
$m2 = Merge-Inc $cx $pub $p8.week (Bars @(, "2026-12-28") 500); [void](Set-Halt $X "SHS" $m2.hist $Dates)
Check "nguồn mất lịch sử trước 28/12: giữ lịch sử đã xuất bản" ($m2.ok -and $m2.hist.c.Count -eq 9 -and $m2.hist.c[5] -eq $f.hist.c[5] -and $m2.hist.v[8] -eq 500) "$($m2.why)"
# chỉ số theo tuần
$wt = @((U "2026-12-18"), (U "2026-12-25"), (U "2026-12-28"))
$w = Get-WeekIndex $wt @((U "2026-12-17"), (U "2026-12-18"), (U "2026-12-22"), (U "2026-12-23")) @(1, 2, 3, 4) $null $null
Check "HNX-Index theo tuần: tuần 25/12 lấy điểm 23/12, sau đó rỗng" ($w.Count -eq 3 -and $w[0] -eq 2 -and $w[1] -eq 4 -and $null -eq $w[2]) ($w -join ",")
$w = Get-WeekIndex $wt @(, (U "2026-12-23")) @(, 4) @((U "2026-12-18")) @(9)
Check "tuần nguồn không trả: lấy bản đã xuất bản" ($w[0] -eq 9 -and $w[1] -eq 4) ($w -join ",")
# kho lịch sử sàn: lấy đúng hàm PutFloor trong archive.ps1, chạy từng phiên
$ast = [Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot "..\archive.ps1"), [ref]$null, [ref]$null)
$fn = $ast.Find({ param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq "PutFloor" }, $true)
. ([scriptblock]::Create($fn.Extent.Text)); function Str($x) { [string]$x }
$XF = $X; $FL = @{ from = "2021-01-29" }; $FLc = @{}; $FLh = @{}; $script:FLn = @(); $script:FLd = $null
$FLh["SHB"] = New-Object System.Collections.Generic.List[object]; $FLh["SHB"].Add(@("2021-01-29", "HNX")); $FLh["SHB"].Add(@("2021-10-11", "HOSE"))
foreach ($d in "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-28", "2026-12-29") {
  PutFloor "SHS" $d $(if ($d -ge "2026-12-29") { "HOSE" } else { "HNX" })   # nguồn đổi chậm một phiên
  PutFloor "PVS" $d $(if ($d -ge "2026-12-24") { "HOSE" } else { "HNX" })   # nguồn đổi sớm
  PutFloor "FPT" $d "HOSE"; PutFloor "SHB" $d "HOSE"
  PutFloor "ACV" $d $(if ($d -ge "2026-12-29") { "HOSE" } else { "UPCOM" }) # chuyển sàn thường, ngoài danh sách
  $script:FLd = $d
}
function Show-Floor($c) { $o = @(); foreach ($x in $FLh[$c]) { $o += "$($x[0]) $($x[1])" }; $o -join "; " }
Check "kho: đổi sàn đúng 28/12 dù nguồn chậm hay sớm, HNX trước đó giữ nguyên" ((Show-Floor "SHS") -eq "2021-01-29 HNX; 2026-12-28 HOSE" -and (Show-Floor "PVS") -eq (Show-Floor "SHS")) (Show-Floor "SHS")
Check "kho: mã khác không bị ghi đổi sàn; lịch sử cũ giữ nguyên" (-not $FLh["FPT"] -and (Show-Floor "SHB") -eq "2021-01-29 HNX; 2021-10-11 HOSE")
Check "kho: chuyển sàn ngoài danh sách ghi theo nguồn" ((Show-Floor "ACV") -eq "2021-01-29 UPCOM; 2026-12-29 HOSE") (Show-Floor "ACV")
PutFloor "SHS" "2026-12-23" "HOSE"; Check "kho: phiên cũ không được ghi lại" ((Show-Floor "SHS") -eq "2021-01-29 HNX; 2026-12-28 HOSE")
$IC = [Globalization.CultureInfo]::InvariantCulture
foreach ($n in "Esc", "W") { $g = $ast.Find({ param($z) $z -is [Management.Automation.Language.FunctionDefinitionAst] -and $z.Name -ceq $n }, $true); . ([scriptblock]::Create($g.Extent.Text)) }
$sb = New-Object Text.StringBuilder; W $sb ([ordered]@{ h = [ordered]@{ SHS = $FLh["SHS"] }; cur = [ordered]@{ SHS = $FLc["SHS"] } })
Check "kho: ghi JSON đúng dạng trang đọc được" ($sb.ToString() -eq '{"h":{"SHS":[["2021-01-29","HNX"],["2026-12-28","HOSE"]]},"cur":{"SHS":"HOSE"}}') $sb.ToString()
""
"Kết quả: $script:pass ca đạt, $script:fail ca sai"
if ($script:fail) { exit 1 }
