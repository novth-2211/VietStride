# Bộ đọc báo cáo của Cục Thống kê (NSO), dùng trong fetch-data.ps1. Kiểm thử: tests/nso-parse.tests.ps1 (câu nguyên văn của NSO).
# Phiên bản bộ đọc ghi vào macro.json (nsoParser) để kho theo thời điểm phân biệt "sửa bộ đọc" với "nguồn sửa số".
# 2B (2026-12-15), sửa các lỗi đã đối chiếu với nguyên văn trên 50 báo cáo (11/2022 – 11/2026):
#   - Câu "So với cùng kỳ năm trước, CPI tháng Mười Hai tăng 3,48%" (số đứng SAU cụm so sánh): bản cũ lấy số đầu tiên đứng TRƯỚC
#     "so với cùng kỳ", tức chỉ số giá vàng: 70,37 (quý IV/2025), 13,13 (quý IV/2023), 15,43 (01/2024), 31,07 (quý IV/2024), 29,13 (01/2025).
#     Nay đọc cả hai thứ tự, nhận "so với cùng kỳ năm 2023", "So với tháng 12/2024, CPI tháng Mười Hai" (tháng 12 so với tháng 12 năm
#     trước là so với cùng kỳ) và dừng đoạn CPI ở "Chỉ số giá vàng".
#   - "so với cùng kỳ năm trước tăng 4,31%" đứng trước câu bình quân 2 tháng (02/2023): bản cũ lấy số bình quân 4,6.
#   - "(CPI )" có khoảng trắng: bản cũ bỏ trống CPI quý II/2024, II/2025, II/2026.
#   - IIP theo ngành: số đứng ngay sau tên ngành ("sản xuất và phân phối điện tăng 19,8%"), không có "so với cùng kỳ" ngay sau:
#     bản cũ lấy nhầm IIP chung hoặc bỏ trống; nay đọc số ngay sau tên ngành (cho phép "tháng Tám", "ước" chen giữa) trong câu so với cùng kỳ.
#   - Lạm phát cơ bản: NSO thường chỉ công bố số BÌNH QUÂN từ đầu năm so với cùng kỳ (core, như bản cũ và như trang hiển thị);
#     số của riêng tháng ("lạm phát cơ bản tháng 01/2026 tăng 3,19%") ghi riêng vào coreM. Tháng 1: bình quân 1 tháng = số của tháng.
$NSO_PARSER = "2B-2026-12-15b"
$NSO_IC = [Globalization.CultureInfo]::InvariantCulture
function NSO-Plain([string]$html) {
  $t = [regex]::Replace($html, "<[^>]+>", " "); $t = [Net.WebUtility]::HtmlDecode($t); $t = [regex]::Replace($t, "\s+", " ").Normalize([Text.NormalizationForm]::FormC)   # một số bài viết dấu dạng tổ hợp (i + dấu huyền): chuẩn hóa về dạng dựng sẵn
  [regex]::Replace([regex]::Replace($t, "\(\s+", "("), "\s+\)", ")")
}
function NSO-Num([string]$s) { [double]::Parse($s.Replace(".", "").Replace(",", "."), $NSO_IC) }
function NSO-Sign($word, $v) { if ($word -eq "giảm") { -$v } else { $v } }
# Tốc độ so với cùng kỳ năm trước của chỉ tiêu bắt đầu bằng $anchor; $stop: cụm kết thúc đoạn của chỉ tiêu (không đọc sang chỉ tiêu khác)
function NSO-YoY([string]$text, [string]$anchor, [string[]]$stop = @()) {
  $i = $text.IndexOf($anchor); if ($i -lt 0) { return $null }
  $seg = $text.Substring($i, [Math]::Min(700, $text.Length - $i))
  foreach ($s in $stop) { $j = $seg.IndexOf($s, $anchor.Length); if ($j -gt 0) { $seg = $seg.Substring(0, $j) } }
  $X = "([0-9]+(?:,[0-9]+)?)%"
  $c = @()
  $a = [regex]::Match($seg, "$X\s*so với cùng kỳ"); if ($a.Success) { $pre = $seg.Substring(0, $a.Index); $c += ,@($a.Index, $(if ($pre.LastIndexOf("giảm") -gt $pre.LastIndexOf("tăng")) { "giảm" } else { "tăng" }), $a.Groups[1].Value) }
  $b = [regex]::Match($seg, "[Ss]o với cùng kỳ năm (?:trước|\d{4}),?\s*[^.;%]{0,60}?(tăng|giảm)\s+$X"); if ($b.Success) { $c += ,@($b.Index, $b.Groups[1].Value, $b.Groups[2].Value) }
  $d = [regex]::Match($seg, "[Ss]o với tháng 12/\d{4},\s*[^.;%]{0,30}?tháng (?:Mười Hai|12)\s+(tăng|giảm)\s+$X"); if ($d.Success) { $c += ,@($d.Index, $d.Groups[1].Value, $d.Groups[2].Value) }
  if (-not $c.Count) { return $null }
  $m = $c | Sort-Object { $_[0] } | Select-Object -First 1
  NSO-Sign $m[1] (NSO-Num $m[2])
}
# Tốc độ của một ngành công nghiệp so với cùng kỳ năm trước: số ngay sau tên ngành. Xác định phép so sánh theo cụm "so với ..."
# gần nhất đứng trước trong cùng câu; không có thì cụm đầu tiên đứng sau trong câu; không có nữa thì cụm cuối của câu trước
# ("... so với cùng kỳ năm trước. Trong đó, ngành ..."). Không nhận số của câu so với tháng trước.
function NSO-Cmp([string]$s, [switch]$Last) {
  $ms = @([regex]::Matches($s, "so với (tháng trước|cùng kỳ)", [Text.RegularExpressions.RegexOptions]::IgnoreCase))
  if (-not $ms.Count) { return $null }
  $m = if ($Last) { $ms[-1] } else { $ms[0] }
  if ($m.Groups[1].Value -match "cùng kỳ") { "yoy" } else { "mom" }
}
function NSO-Sector([string]$text, [string]$sector) {
  $bound = '[.!?](?:\s*\[\d+\])?\s+(?=[A-ZĐÀ-Ỹ\[–-])'
  foreach ($m in [regex]::Matches($text, "(?:ngành )?" + [regex]::Escape($sector) + "\s+(?:tháng (?:\d{1,2}(?:/\d{4})?|[A-ZĐ][a-zàáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]+(?: [A-ZĐ][a-zàáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]+)?)\s+)?(?:ước(?: tính)?\s+)?(tăng|giảm)\s+([0-9]+(?:,[0-9]+)?)%")) {
    $pre = $text.Substring(0, $m.Index); $bs = @([regex]::Matches($pre, $bound))
    $st = if ($bs.Count) { $bs[-1].Index + $bs[-1].Length } else { 0 }
    $c = NSO-Cmp $pre.Substring($st) -Last
    if (-not $c) { $post = $text.Substring($m.Index); $be = [regex]::Match($post, $bound); $c = NSO-Cmp $(if ($be.Success) { $post.Substring(0, $be.Index) } else { $post }) }
    if (-not $c -and $bs.Count) { $ps = if ($bs.Count -gt 1) { $bs[-2].Index + $bs[-2].Length } else { 0 }; $c = NSO-Cmp $pre.Substring($ps, $st - $ps) -Last }
    if ($c -ne "yoy") { continue }
    return NSO-Sign $m.Groups[1].Value (NSO-Num $m.Groups[2].Value)
  }
  $null
}
# Lạm phát cơ bản so với cùng kỳ: avg = bình quân từ đầu năm (cách NSO thường công bố), month = của riêng tháng báo cáo (khi có)
function NSO-Core([string]$text) {
  $r = @{ avg = $null; month = $null }
  foreach ($m in [regex]::Matches($text, "lạm phát cơ bản")) {
    $seg = $text.Substring($m.Index, [Math]::Min(260, $text.Length - $m.Index)); $e = [regex]::Match($seg, "\.\s|;\s"); if ($e.Success) { $seg = $seg.Substring(0, $e.Index) }
    $pre = $text.Substring([Math]::Max(0, $m.Index - 300), [Math]::Min(300, $m.Index)); $k = $pre.LastIndexOf(". "); if ($k -ge 0) { $pre = $pre.Substring($k) }
    $y = [regex]::Match($seg, "(tăng|giảm)\s+([0-9]+(?:,[0-9]+)?)%\s*so với cùng kỳ")
    if (-not $y.Success) { $y = [regex]::Match($seg, "^lạm phát cơ bản[^%]{0,40}?(tăng|giảm)\s+([0-9]+(?:,[0-9]+)?)%"); if (-not $y.Success -or $seg.Substring($y.Index + $y.Length) -match "^\s*so với tháng") { continue } }
    $v = NSO-Sign $y.Groups[1].Value (NSO-Num $y.Groups[2].Value)
    if ($seg -match "^lạm phát cơ bản (?:bình quân )?tháng \d|^lạm phát cơ bản tháng [A-ZĐ]") { if ($null -eq $r.month) { $r.month = $v } }
    elseif ($pre -match "(?i)bình quân|tính chung|đầu năm" -or $seg -match "bình quân") { if ($null -eq $r.avg) { $r.avg = $v } }
  }
  $r
}
