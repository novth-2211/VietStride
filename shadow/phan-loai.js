/* VietStride – bộ phân loại sự kiện v2, CHẠY SONG SONG (shadow). Không tệp nào của trang hay của Worker gọi tới tệp này.
   Khác bộ cũ (scheduler/events.js, một danh sách quy tắc theo thứ tự): v2 tách bốn câu hỏi rồi mới xếp mức.
     1. Tài sản nào?   co-phieu | trai-phieu | chung-quyen | quy   (hủy niêm yết trái phiếu, chứng quyền không phải rủi ro của cổ phiếu)
     2. Việc gì?       nhóm sự kiện (bảng NHOM)
     3. Đến bước nào?  quyet-dinh | thu-tuc | ket-qua
     4. Tiêu đề đủ nghĩa chưa? canDoc = phải đọc văn bản. Có chữ đọc từ PDF (body) thì phân loại lại theo trích yếu, Điều 1.
   Thuần logic: không gọi mạng, không lưu trữ, không dùng AI. dir chỉ mô tả, không phải khuyến nghị. */
"use strict";
const VER = "2.2-shadow";
const TT = require("./trang-thai.js");
const NHOM = {
  "rui-ro": "Hủy niêm yết, kiểm soát, cảnh báo, đình chỉ, tố tụng nặng", "go-rui-ro": "Ra khỏi diện cảnh báo, kiểm soát", "khac-phuc": "Giải trình, lộ trình khắc phục cảnh báo",
  "xu-phat": "Xử phạt, truy thu, nhắc nhở", bctc: "Công bố, đính chính báo cáo tài chính", "giai-trinh": "Giải trình kết quả kinh doanh", "giai-trinh-gia": "Giải trình giá cổ phiếu trần, sàn",
  "ke-hoach": "Kế hoạch kinh doanh", "m-a": "Chào mua, sáp nhập, mua bán tài sản lớn", "dau-tu-von": "Góp vốn, lập công ty con, mua bán vốn góp, dự án, tài sản",
  "phat-hanh-cp": "Chào bán thêm cổ phiếu, trái phiếu chuyển đổi", esop: "Cổ phiếu cho người lao động", "co-tuc": "Cổ tức, cổ phiếu thưởng", "noi-bo": "Giao dịch của người nội bộ và người liên quan",
  "co-dong-lon": "Cổ đông lớn", "co-phieu-quy": "Cổ phiếu quỹ, mua lại cổ phiếu", "lanh-dao": "Chủ tịch HĐQT, Tổng giám đốc", "nhan-su": "Nhân sự khác", "hop-dong": "Hợp đồng, hợp tác kinh doanh",
  "lien-quan": "Giao dịch với bên liên quan", "vay-von": "Vay vốn, hạn mức, bảo lãnh, thế chấp", "trai-phieu": "Trái phiếu thường", "chung-quyen": "Chứng quyền, quỹ", "room-ngoai": "Tỷ lệ sở hữu nước ngoài",
  "chuyen-san": "Thủ tục chuyển sàn", "niem-yet": "Thay đổi đăng ký niêm yết, đăng ký doanh nghiệp, số cổ phiếu", "su-dung-von": "Sử dụng vốn từ đợt chào bán", "kiem-toan": "Chọn, ký hợp đồng kiểm toán",
  "dai-hoi": "Đại hội, lấy ý kiến cổ đông, đề cử", "quan-tri": "Báo cáo quản trị, điều lệ, quy chế", "chi-nhanh": "Chi nhánh, phòng giao dịch, địa chỉ", "bao-cao-nam": "Báo cáo thường niên, bền vững", "nghi-quyet": "Nghị quyết, quyết định chỉ có số hiệu", khac: "Khác",
};
/* viết đầy đủ các chữ tắt hay gặp trong tiêu đề của ba sở */
const ABBR = [[/\bphcp\b/g, "phát hành cổ phiếu"], [/\bcp\b/g, "cổ phiếu"], [/\bcq\b/g, "chứng quyền"], [/\blnst\b/g, "lợi nhuận sau thuế"], [/\bkqkd\b/g, "kết quả kinh doanh"], [/\bkqsxkd\b|\bkqsx\b|\bkết quả sxkd\b/g, "kết quả kinh doanh"], [/\bđtnn\b/g, "đầu tư nước ngoài"], [/\bnvcsh\b|\bvcsh\b|\bvốn csh\b/g, "vốn chủ sở hữu"],
  [/\bbctc\b/g, "báo cáo tài chính"], [/\besop\b/g, "chương trình lựa chọn cho người lao động"], [/\bshnn\b/g, "sở hữu nước ngoài"], [/\bpgd\b|\bphòng gd\b/g, "phòng giao dịch"], [/\bcbtt\b/g, "công bố thông tin"], [/\bcbcnv\b/g, "người lao động"], [/\bvcp\b/g, "vốn cổ phần"]];
/* chữ cái có dấu không nằm trong \b của JavaScript: dùng ranh giới riêng cho các chữ tắt có chữ Đ */
const L0 = "(?<![\\p{L}\\p{N}])", L1 = "(?![\\p{L}\\p{N}])", w = (s, to) => [new RegExp(L0 + "(?:" + s + ")" + L1, "gu"), to];
const ABBR2 = [w("đkcc|ngày chốt danh sách cổ đông", "ngày đăng ký cuối cùng"), w("đhđcđ ?bt", "đại hội đồng cổ đông bất thường"), w("đhđcđ ?tn", "đại hội đồng cổ đông thường niên"), w("đhđcđ|đhcđ", "đại hội đồng cổ đông"), w("nlđ", "người lao động"), w("vđl", "vốn điều lệ"), w("cđ", "cổ đông"), w("cđhh|cđ hiện hữu", "cổ đông hiện hữu"), w("cđ lớn|cđl", "cổ đông lớn"), w("ptgđ|phó tgđ|phó tổng gđ", "phó tổng giám đốc"),
  w("tgđ|tổng gđ", "tổng giám đốc"), w("ct hđqt", "chủ tịch hđqt"), w("tv hđqt", "thành viên hđqt"), w("hội đồng quản trị", "hđqt"), w("đkdn", "đăng ký doanh nghiệp"), w("qtct", "quản trị công ty"), w("nđt", "nhà đầu tư"), w("tpdn", "trái phiếu doanh nghiệp")];
/* bỏ phần dẫn "Thông báo nhận được…" không đổi nghĩa; giữ nguyên cơ quan ban hành vì dùng để biết bước thủ tục */
function norm(s) {
  let t = String(s || "").normalize("NFC").toLowerCase().replace(/[“”"]/g, " ").replace(/sản xuất, kinh doanh/g, "sản xuất kinh doanh").replace(/huỷ/g, "hủy").replace(/toà/g, "tòa").replace(/uỷ/g, "ủy").replace(/thoả/g, "thỏa").replace(/cổ phấn/g, "cổ phần").replace(/\s+/g, " ").trim();
  for (const [a, b] of ABBR) t = t.replace(a, (m, i, all) => /[\p{L}\p{N}]/u.test(all[i - 1] || "") || /[\p{L}\p{N}]/u.test(all[i + m.length] || "") ? m : b);
  for (const [a, b] of ABBR2) t = t.replace(a, b);
  t = t.replace(/(?<!\p{L})(công ty|tổng công ty|ngân hàng tmcp|ngân hàng) cổ phần(?!\p{L})/gu, "$1").replace(/(?<!\p{L})ctcp(?!\p{L})/gu, "công ty");   // "cổ phần" trong tên doanh nghiệp không phải là cổ phần được mua bán
  return t.replace(/\s+/g, " ").trim();
}

/* ---------- 1. tài sản ---------- */
function taiSan(t) {
  if (/chứng quyền/.test(t) && !/trái phiếu kèm chứng quyền/.test(t)) return "chung-quyen";
  if (/chứng chỉ quỹ|quỹ etf|(giá trị tài sản ròng|nav).{0,20}quỹ/.test(t)) return "quy";
  if (/trái phiếu|quyền (trả|thanh toán) (gốc|lãi)|trả lãi kỳ/.test(t) && !/trái phiếu chuyển đổi|chuyển đổi trái phiếu|trái phiếu kèm chứng quyền/.test(t) && !/cổ phiếu/.test(t)) return "trai-phieu";
  return "co-phieu";
}
/* ---------- 3. bước ---------- */
function buoc(t) {
  if (/(tiến độ|tình hình|phương án|mục đích|thay đổi).{0,25}sử dụng (số tiền|vốn|tiền)|sử dụng (số tiền|vốn|tiền).{0,20}thu được/.test(t) && !/phương án phát hành|phương án chào bán|hồ sơ/.test(t)) return "su-dung-von";
  if (/xử lý.{0,30}(cổ phiếu|cổ phần).{0,30}(còn lại|lẻ|chưa|không)/.test(t)) return "ket-qua";
  if (/(báo cáo|thông qua|công bố|về|hiệu chỉnh|điều chỉnh)[^,;]{0,20} kết quả|kết quả (đợt |thực hiện )?(chào bán|phát hành|giao dịch|quyền mua|chào mua)|kết thúc đợt|hoàn tất/.test(t)) return "ket-qua";
  if (/^(công bố thông tin |thông báo |nghị quyết hđqt )*(về việc )?(giấy chứng nhận đăng ký chào bán|phát hành cổ phiếu|chào bán)/.test(t)) return "quyet-dinh";
  if (/điều chỉnh (thời gian|ngày|lịch)|gia hạn/.test(t)) return "thu-tuc";
  if (/(công văn|văn bản|thông báo).{0,40}(ubcknn|ủy ban chứng khoán|ssc)|(ubcknn|ủy ban chứng khoán).{0,30}(nhận được|có ý kiến|về)/.test(t)) return "thu-tuc";
  return "quyet-dinh";
}

/* ---------- 2. nhóm sự kiện: [nhóm, điều kiện]. Dòng đầu tiên khớp được dùng; nhóm hẹp và chắc đứng trước ---------- */
const CHAO_BAN = /(chào bán|phát hành)/, GIAM = /(diện |bị |tình trạng )(cảnh báo|kiểm soát|hạn chế giao dịch|đình chỉ)|kiểm soát đặc biệt/;
const Q = [
  /* cách ghi của HNX: "Tên người - chức vụ - đăng ký mua 30.000 CP" */
  ["noi-bo", t => /(đăng ký|đã) (mua|bán|nhận|chuyển nhượng|tặng) [\d.,]+ (cổ phiếu|quyền mua|cổ phần|trái phiếu)/.test(t) && !/cổ đông lớn/.test(t)],
  ["khac-phuc", t => /(giải trình|báo cáo|biện pháp|lộ trình|phương án|tình hình).{0,80}khắc phục/.test(t)],
  ["khac-phuc", t => /giải trình.{0,60}(bị |diện )(cảnh báo|kiểm soát|hạn chế|đình chỉ)/.test(t)],
  ["go-rui-ro", t => /(đưa .{0,30}ra khỏi|ra khỏi diện|dỡ bỏ|hủy bỏ|gỡ bỏ|thoát).{0,50}(cảnh báo|kiểm soát|hạn chế giao dịch|tạm ngừng|đình chỉ)|giao dịch trở lại/.test(t)],
  ["go-rui-ro", t => /từ diện (kiểm soát|hạn chế giao dịch|kiểm soát đặc biệt) sang (diện )?(cảnh báo|kiểm soát)$/.test(t) && /sang (diện )?cảnh báo/.test(t)],
  ["rui-ro", t => /hủy (bỏ )?(niêm yết|đăng ký giao dịch|tư cách)|đình chỉ giao dịch|tạm ngừng giao dịch|kiểm soát đặc biệt|khởi tố|bắt tạm giam|bị bắt|cưỡng chế|mở thủ tục phá sản|phá sản|mất khả năng thanh toán|chậm (thanh )?toán|không (có khả năng )?thanh toán|(ý kiến|kết luận) (kiểm toán |soát xét )?(ngoại trừ|trái ngược)|từ chối (đưa ra )?(ý kiến|kết luận)|không đưa ra (ý kiến|kết luận)|nghi ngờ.{0,30}hoạt động liên tục/.test(t) || GIAM.test(t) || /tình trạng chứng khoán|(quyết định|đưa vào|duy trì|thông báo) (diện )?(bị )?(cảnh báo|kiểm soát)|không được (phép )?giao dịch ký quỹ|sang diện (bị )?(cảnh báo|kiểm soát|hạn chế|đình chỉ)|không (còn )?đáp ứng (đủ )?điều kiện (là )?công ty đại chúng|(tạm dừng|tạm ngừng|ngừng|dừng) (toàn bộ )?hoạt động (sản xuất|khai thác|kinh doanh|của nhà máy)/.test(t) || /giải thể (công ty|doanh nghiệp)( \(.*\))?$/.test(t)],
  ["xu-phat", t => /xử phạt|vi phạm hành chính|truy thu|nộp bổ sung.{0,20}thuế|xử lý (vi phạm )?(về )?thuế|vi phạm.{0,40}(công bố thông tin|thuế|chứng khoán)|nhắc nhở|khiển trách|bản án|tòa án|khởi kiện|khiếu kiện|giám đốc thẩm|tranh chấp|trách nhiệm thanh toán|kê biên|(?<!\p{L})thanh tra(?!\p{L})|kiểm tra (việc chấp hành |chấp hành )?(pháp luật )?(về )?thuế|quyết định.{0,30}(cục|chi cục|cơ quan)? ?thuế/u.test(t) && !/hoàn thuế/.test(t)],
  ["giai-trinh-gia", t => /giá (cổ phiếu|chứng khoán|cp).{0,25}(tăng|giảm|trần|sàn|biến động)|(tăng trần|giảm sàn|kịch trần|tăng|giảm).{0,20}phiên/.test(t)],
  ["quan-tri", t => /báo cáo.{0,12} ?(tình hình )?quản trị|quy chế|^điều lệ|điều lệ (công ty|đã sửa|sửa đổi|tổ chức)|thông báo điều lệ|ban hành điều lệ|sửa đổi.{0,20}điều lệ(?!.*vốn)/.test(t) && !/tăng vốn/.test(t)],
  ["bao-cao-nam", t => /báo cáo (thường niên|phát triển bền vững|bền vững|esg)/.test(t)],
  ["quan-tri", t => /(thay đổi|danh sách|cập nhật).{0,20}người (nội bộ|có liên quan|liên quan)/.test(t) || /(mô hình (hoạt động )?công ty|mô hình).{0,30}loại (báo cáo tài chính|bc)|loại báo cáo tài chính/.test(t)],
  ["vay-von", t => /(vay v[ốẫ]n|hạn mức|tín dụng|cấp bảo lãnh)[^;]{0,120}tại (các )?(ngân hàng|tổ chức tín dụng)/.test(t) && /kế hoạch kinh doanh|báo cáo tài chính|phương án (vay|sử dụng vốn|kinh doanh)/.test(t)],   // "kế hoạch kinh doanh và phương án vay vốn tại Ngân hàng…": hồ sơ vay, không phải kế hoạch của năm
  ["kiem-toan", t => /(ký|lựa chọn|chọn|chấp thuận|phê duyệt|thông qua|thay đổi).{0,60}(đơn vị |công ty |dịch vụ )(kiểm toán|soát xét)|(ký|lựa chọn|chọn|chấp thuận|thay đổi).{0,60}(kiểm toán|soát xét)|hợp đồng.{0,40}(kiểm toán|soát xét)/.test(t) && !/giải trình|trưởng ban|ủy ban kiểm toán/.test(t)],
  ["dau-tu-von", t => /báo cáo nghiên cứu khả thi|(thông qua|phê duyệt|chấp thuận)( chủ trương)?( thực hiện)? dự án đầu tư/.test(t)],   // hồ sơ dự án, kể cả khi còn phải trình đại hội
  ["ke-hoach", t => (t = t.replace(/(để|nhằm) (phục vụ|thực hiện|triển khai|bổ sung|đáp ứng)[^;]{0,60}kế hoạch.*$/, "")) && !/giao [^,;]{0,60}xây dựng (và trình )?kế hoạch|^(thông qua |thống nhất )?(việc )?giao .*(xây dựng|đảm bảo|hoàn thành|phấn đấu).*(kế hoạch|chỉ tiêu)|danh mục/.test(t) && /(điều chỉnh|thay đổi|sửa đổi|thông qua|phê duyệt|giao|chỉ tiêu).{0,30}kế hoạch (sản xuất |sx)?(kinh doanh|sxkd|lợi nhuận|doanh thu|kd|hoạt động)|kế hoạch (sản xuất kinh doanh|sxkd|kinh doanh|lợi nhuận|doanh thu)|chỉ tiêu (kế hoạch|lợi nhuận|doanh thu)|kế hoạch quý/.test(t)],
  ["giai-trinh", t => /giải trình/.test(t) && /(lợi nhuận|kết quả (hoạt động )?(sản xuất )?kinh doanh|kqhđkd|báo cáo tài chính|doanh thu|chênh lệch|biến động|\blãi\b|\blỗ\b|lnst)/.test(t) && !/(công bố|link|đường dẫn).{0,20}báo cáo tài chính|về việc đính chính|đính chính.{0,20}(một số|chỉ tiêu)/.test(t)],
  ["bctc", t => /báo cáo tài chính|kết quả (hoạt động )?(sản xuất )?kinh doanh.{0,25}(quý|năm|tháng|bán niên)/.test(t) && !/sử dụng|nhà cung cấp/.test(t) && !/tài sản|giao dịch (cổ phiếu|quyền)/.test(t)],
  /* giao dịch nội bộ, cổ đông lớn đứng trước phát hành: "giao dịch quyền mua cổ phiếu của người nội bộ" không phải đợt phát hành */
  ["co-dong-lon", t => /cổ đông lớn|báo cáo (về )?(sự )?thay đổi (tỷ lệ )?sở hữu(?! nước ngoài)/.test(t) && !/hợp đồng|giao dịch giữa/.test(t)],
  ["noi-bo", t => /(giao dịch|quyền mua|mua|bán|chuyển nhượng|tặng|thừa kế|đăng ký).{0,90}(người nội bộ|người có liên quan|tổ chức có liên quan|người (có )?liên quan|cổ đông nội bộ)/.test(t) && /cổ phiếu|quyền mua|chứng khoán|trái phiếu chuyển đổi/.test(t) && !/hợp đồng|nghị quyết hđqt|giao dịch (năm \d+ )?với (người|bên|tổ chức)|người lao động là|danh sách người|thẻ tín dụng/.test(t)],
  ["noi-bo", t => /(kết quả|thông báo|thực hiện) (giao dịch )?(chuyển nhượng )?quyền mua cổ phiếu( của| ?-)|(kết quả|thông báo|thực hiện) giao dịch cổ phiếu( của| ?-)/.test(t)],
  ["chuyen-san", t => /chuyển (sàn|niêm yết|đăng ký giao dịch).{0,120}(hnx|hose|hsx|upcom|hồ chí minh|hà nội)/.test(t)],
  ["m-a", t => /chào mua công khai|sáp nhập|thâu tóm|(phương án|hợp đồng|chủ trương|giao dịch|việc) hợp nhất(?! quý)|hoán đổi cổ phiếu|(mua|bán|nhận chuyển nhượng).{0,20}tài sản(?!.{0,40}(nhỏ hơn|dưới|không quá|thấp hơn)).{0,40}(1[05]|[2-9]\d) ?%/.test(t)],
  ["co-phieu-quy", t => /cổ phiếu quỹ|mua lại (cổ phiếu|cổ phần) (của chính|đã phát hành|quỹ)|(giao dịch|phương án|việc|triển khai|thông báo) mua lại cổ phiếu/.test(t) && !/người lao động/.test(t)],
  ["su-dung-von", (t, b) => b === "su-dung-von"],
  ["esop", t => /người lao động/.test(t) && /(phát hành|chào bán|lựa chọn|thưởng|cổ phiếu)/.test(t) && !/thỏa ước|nội quy/.test(t)],
  ["chuyen-san", (t, b, o) => !!o.chuyenSan],
  /* chào bán thu tiền (pha loãng) xét trước cổ tức khi cả hai cùng có, vì ảnh hưởng lớn hơn */
  ["phat-hanh-cp", t => /(chào bán|phát hành).{0,70}(riêng lẻ|ra công chúng|cổ đông hiện hữu|cổ đông chiến lược|nhà đầu tư chiến lược|chuyên nghiệp)|(quyền mua|mua) cổ phiếu (chào bán|phát hành thêm|của cổ đông hiện hữu)|quyền mua cổ phiếu|chào bán (thêm )?cổ phiếu|phát hành thêm|trái phiếu chuyển đổi|chuyển đổi trái phiếu|(phương án|kế hoạch|triển khai|hồ sơ|đợt) phát hành cổ phiếu$|gia hạn.{0,30}phân phối cổ phiếu|phân phối cổ phiếu|kết quả phát hành cổ phiếu$|cổ phiếu chưa phân phối/.test(t) && !(/chào bán/.test(t) && /(do|của) .{3,80}(sở hữu|nắm giữ)/.test(t))],
  ["dai-hoi", t => /tờ trình đại hội/.test(t)],
  ["co-tuc", t => /cổ tức|cổ phiếu thưởng|chia thưởng|phân phối lợi nhuận|(phát hành|tăng vốn).{0,60}(từ )?(nguồn )?vốn chủ sở hữu|phát hành cổ phiếu để tăng vốn/.test(t)],
  ["room-ngoai", t => /(tỷ lệ )?sở hữu nước ngoài|room ngoại/.test(t)],
  ["phat-hanh-cp", t => /(phương án|thông qua|kế hoạch|chủ trương|triển khai|việc|đăng ký)[^,;]{0,25}tăng vốn( điều lệ| cổ phần)?(?! (cho|tại|của|vào|công ty))/.test(t) && !/góp|hoàn tất|công ty (con|tnhh)/.test(t)],
  ["dai-hoi", t => !/(bổ nhiệm|miễn nhiệm|thay đổi nhân sự|người đại diện (phần )?vốn)/.test(t) && /(đại hội đồng cổ đông|lấy ý kiến cổ đông|ý kiến cổ đông|kiểm phiếu|đề cử|ứng cử|danh sách cổ đông)/.test(t)],
  ["chi-nhanh", t => /chấm dứt hoạt động.{0,25}(đơn vị|xí nghiệp|trung tâm|văn phòng)|thay đổi địa điểm|chi nhánh|phòng giao dịch|văn phòng đại diện|địa điểm kinh doanh|(trụ sở|địa chỉ)|địa điểm hoạt động/.test(t) && !/ngân hàng.{0,40}chi nhánh|(tín dụng|vay|cấp tín dụng|bảo lãnh|bảo đảm).{0,120}chi nhánh|bổ nhiệm|miễn nhiệm|nhân sự|giữ chức|công văn của nhnn.{0,20}chi nhánh(?!.*(địa điểm|phòng giao dịch))/.test(t)],
  /* cấp phó, chủ tịch của ủy ban hay công ty con không phải lãnh đạo chủ chốt */
  ["lanh-dao", t => { const u = t.replace(/phó (tổng giám đốc|chủ tịch)( thường trực)?( hđqt)?|chủ tịch (ủy ban|công đoàn|hội đồng thành viên|công ty con|hđtv)|phó giám đốc|(giám đốc|chủ tịch).{0,12}(chi nhánh|công ty (con|tnhh|thành viên))|ban tổng giám đốc/g, " ");
    return /(bổ nhiệm|miễn nhiệm|bãi nhiệm|từ nhiệm|từ chức|thôi giữ|bầu|thay đổi|nhân sự|kiêm nhiệm|điều hành).{0,70}(chủ tịch|tổng giám đốc|giám đốc công ty)|(bổ nhiệm|miễn nhiệm|bãi nhiệm|từ nhiệm|thôi giữ)[^,;]{0,60}(chức vụ|chức danh) giám đốc( của| đối với| kể từ|,|\.|$)(?! (chi nhánh|khối|trung tâm|phòng|ban))|(chủ tịch|tổng giám đốc|giám đốc công ty).{0,50}(từ nhiệm|miễn nhiệm|từ chức|bổ nhiệm|nhiệm kỳ)/.test(u) && !/người đại diện.*công ty con/.test(u); }],
  ["nhan-su", (t, b, o) => (!o.vanBan || /(bổ nhiệm|miễn nhiệm|bãi nhiệm|từ nhiệm|từ chức|thôi giữ|bầu |thay đổi nhân sự|người đại diện (phần )?vốn)/.test(t)) && /bổ nhiệm|miễn nhiệm|bãi nhiệm|từ nhiệm|từ chức|nhân sự|bầu (bổ sung )?(thành viên|chủ tịch|phó)|kế toán trưởng|người phụ trách quản trị|người (được ủy quyền|đại diện)|giữ chức|thư ký|giấy ủy quyền.{0,20}công bố|người (thực hiện )?công bố thông tin|bản cung cấp thông tin/.test(t)],
  ["lien-quan", (t, b, o) => (o.vanBan && /^(chấp\.? ?thuận|thông qua|phê duyệt)?.{0,50}giao dịch giữa/.test(t)) || /giao dịch mua bán.{0,40}giữa/.test(t) || /(giao dịch|hợp đồng|ký kết).{0,90}(người|bên|công ty|tổ chức|đơn vị|cá nhân) (có |có mối )?liên quan|giao dịch (với|giữa).{0,50}(công ty con|công ty mẹ|liên quan)|hợp đồng, giao dịch|người có liên quan|(chấp thuận|phê duyệt|thông qua|về việc|về) giao dịch (với|giữa)/.test(t)],
  ["vay-von", t => /vay vốn|khoản vay|\bvay\b|hạn mức|cấp tín dụng|tín dụng|bảo lãnh|thế chấp|tài sản (đảm|bảo) (bảo|đảm)|cầm cố/.test(t)],
  ["dau-tu-von", t => /điều chỉnh vốn góp|(góp|thoái|chuyển nhượng|nhận chuyển nhượng|tăng|giảm|đầu tư|mua|bán).{0,30}(vốn góp|vốn|cổ phần|phần vốn|dự án|cổ phiếu tại)|thành lập.{0,30}công ty|công ty con|giải thể.{0,30}công ty|công ty liên kết|chào bán.{0,120}(sở hữu|nắm giữ)|chuyển nhượng.{0,40}(dự án|cổ phần|tài sản|quyền sử dụng đất|bất động sản)|(thanh lý|mua|bán) (các )?tài sản|đầu tư dự án|chủ trương đầu tư|tái cấu trúc|tỷ lệ sở hữu tại|khoản đầu tư/.test(t) && !/đăng ký doanh nghiệp|đăng ký niêm yết/.test(t.replace(/thành lập.*$/, ""))],
  ["hop-dong", t => !/hợp đồng (với|tại) ngân hàng/.test(t) && /trúng thầu|(ký|kết|gia hạn|thực hiện|thông qua).{0,40}(hợp đồng|thỏa thuận)|thỏa thuận hợp tác|hợp tác (liên doanh|chiến lược|đầu tư)|biên bản ghi nhớ|về (việc )?mua bán |hợp đồng (thi công|xây lắp|mua bán|cung cấp|tổng thầu|epc|kinh tế)/.test(t)],
  ["niem-yet", t => /đăng ký niêm yết|niêm yết (bổ sung|và (ngày )?giao dịch|cổ phiếu|lần đầu)|chấp thuận niêm yết|bản cáo bạch|đăng ký doanh nghiệp|số lượng (cổ phiếu|cổ phần).{0,20}biểu quyết|số lượng (chứng khoán|ck) đăng ký|đăng ký dn|đăng ký kinh doanh|con dấu|số lượng cổ phiếu|cổ phiếu có quyền biểu quyết|tiếp tục niêm yết|chủ sở hữu hưởng lợi|đăng ký chứng khoán|đăng ký đầu tư|ngành nghề|giấy phép (thành lập|hoạt động)|vốn điều lệ|đăng ký thuế|đăng ký giao dịch|giao dịch chứng khoán thay đổi|ngày giao dịch đầu tiên/.test(t)],
];
/* tiêu đề chỉ có loại văn bản và số hiệu: "Nghị quyết HĐQT số 13 ngày 24/08/2026 (kèm …)" */
const TRONG = /^(đính chính |bổ sung |trích lục |trích yếu |công bố thông tin (về )?|thông báo (và |về )?|biên bản (họp )?(và )?)*(các )?(nghị quyết|quyết định|thông báo|tờ trình|công văn)( (của )?(hđqt|công ty|tổng giám đốc|đại hội đồng cổ đông))?( (định kỳ|phiên họp|họp))?( (quý|tháng) [\divx\/.]+)?[\s,]*((số|ngày) ?[\p{L}\-./]{0,12}\d[\s\S]{0,160}|(về việc họp( hđqt)? định kỳ|tại phiên họp|phiên họp)[\s\S]{0,160})?$/u;
const chungChung = t => { if (/^(văn bản )?công bố thông tin( bất thường| định kỳ| khác)?( ngày.{0,20})?$/.test(t)) return true; t = t.replace(/^công bố thông tin bất thường (về )?(?=nghị quyết|quyết định)/, ""); const u = t.replace(/\((kèm|v\/v kèm)[^)]*\)/g, "").replace(/như sau:?$/, "").trim(); if (/(số|ngày).{0,60}(thông qua|phê duyệt|chấp thuận) (việc |chủ trương )?(?!nghị quyết|biên bản)\p{L}{3}/u.test(u)) return false; return TRONG.test(u) && !/về (việc )?(?!họp định kỳ)\p{L}{3}/u.test(u.replace(/^.*?(số|ngày)/, "")); };
const NHAN_SU_CHUNG = /^(thông báo |công bố thông tin |cbtt )*(về )?(việc )?thay đổi nhân sự( \(.*\))?( nội bộ)?$/;

/* ---------- mức và chiều ---------- */
const MUC = { "rui-ro": "P1", bctc: "P1", "ke-hoach": "P1", "m-a": "P1", "phat-hanh-cp": "P1", "lanh-dao": "P1", "go-rui-ro": "P2", "khac-phuc": "P2", "xu-phat": "P2", "giai-trinh": "P2", "dau-tu-von": "P2", esop: "P2", "co-tuc": "P2", "noi-bo": "P2", "co-dong-lon": "P2",
  "co-phieu-quy": "P2", "nhan-su": "P2", "hop-dong": "P2", "room-ngoai": "P2" };
function xep(nhom, t, b, ts) {
  if (ts !== "co-phieu") return "P3";
  let p = MUC[nhom] || "P3";
  if (nhom === "phat-hanh-cp") p = b === "ket-qua" ? "P3" : b === "thu-tuc" ? "P2" : "P1";
  if ((nhom === "esop" || nhom === "co-tuc") && b !== "quyet-dinh") p = "P3";
  if (nhom === "noi-bo" && /quyền mua|người lao động|trái phiếu chuyển đổi/.test(t)) p = "P3";                                     // thực hiện quyền, nhận ESOP: đi theo đợt phát hành, ít tin mới
  if (nhom === "nhan-su" && /chi nhánh|kiểm toán nội bộ|ủy quyền|(giữ|quyền|người) công bố thông tin|công bố thông tin$|thư ký|phụ trách quản trị|người đại diện (phần )?vốn/.test(t)) p = "P3";
  if (nhom === "lanh-dao" && /tái bổ nhiệm|bổ nhiệm lại|tiếp tục/.test(t)) p = "P2";
  if (nhom === "ke-hoach" && /kế hoạch (kinh doanh |sản xuất kinh doanh |sxkd )?(quý|tháng)/.test(t)) p = "P2";                // kế hoạch từng quý: thông lệ, ít đổi kỳ vọng năm
  if (nhom === "rui-ro" && phu(nhom, t, b).tinhTrang === "duy-tri") p = "P2";                                          // giữ nguyên diện cũ, hoặc thông báo tình trạng định kỳ: không phải tin mới
  if (nhom === "xu-phat" && /nhắc nhở/.test(t)) p = "P3";
  return p;
}
/* nhãn phụ, để kiểm định tách được các trường hợp trước đây gộp chung. Không xác định được từ chữ thì ghi "khong-ro", không đoán */
const THU_BAC = [["huy-niem-yet", /hủy (bỏ )?(niêm yết|đăng ký giao dịch|tư cách)/], ["dinh-chi", /đình chỉ|tạm ngừng giao dịch/], ["han-che", /hạn chế giao dịch/], ["kiem-soat", /kiểm soát/], ["canh-bao", /cảnh báo/]];
function phu(nhom, t, b) {
  if (["rui-ro", "go-rui-ro", "khac-phuc"].includes(nhom)) {
    const bac = (THU_BAC.find(([, re]) => re.test(t)) || ["khong-ro"])[0], m = t.match(/từ (?:diện )?(?:bị )?(cảnh báo|kiểm soát|hạn chế giao dịch|đình chỉ)[^,;]{0,30} sang (?:diện )?(?:bị )?(cảnh báo|kiểm soát|hạn chế giao dịch|đình chỉ)/);
    const h = { "cảnh báo": 1, "kiểm soát": 2, "hạn chế giao dịch": 3, "đình chỉ": 4 };
    /* "đưa vào đình chỉ giao dịch, duy trì hạn chế giao dịch": có diện mới thì là tin mới, lấy bậc của diện mới */
    const mv = /(duy trì|giữ nguyên)/.test(t) && t.match(/(?:đưa|chuyển|bổ sung)[^,;]{0,60}(?:vào|sang) (?:diện )?(?:bị )?(đình chỉ|tạm ngừng|hạn chế|kiểm soát|cảnh báo)/); if (nhom === "rui-ro" && mv) return { tinhTrang: "moi", bac: { "đình chỉ": "dinh-chi", "tạm ngừng": "dinh-chi", "hạn chế": "han-che", "kiểm soát": "kiem-soat", "cảnh báo": "canh-bao" }[mv[1]] };
    const tinhTrang = nhom === "khac-phuc" ? "khac-phuc" : m ? (h[m[2]] > h[m[1]] ? "nang-muc" : "ha-muc") : nhom === "go-rui-ro" ? "ra-khoi" : /(đưa|chuyển) .{0,40}(vào|sang) diện|vào diện/.test(t) ? "moi" : /giữ nguyên|duy trì|tiếp tục|ký quỹ|tình trạng chứng khoán/.test(t) ? "duy-tri" : /lưu ý|khả năng|không (còn )?đáp ứng|nguy cơ|có thể/.test(t) ? "canh-bao-som" : /đưa .{0,40}vào|quyết định|hủy|đình chỉ/.test(t) ? "moi" : "khong-ro";
    return { tinhTrang, bac: m ? { "cảnh báo": "canh-bao", "kiểm soát": "kiem-soat", "hạn chế giao dịch": "han-che", "đình chỉ": "dinh-chi" }[m[2]] : bac };
  }
  if (nhom === "phat-hanh-cp") return { loai: /chuyển đổi/.test(t) ? "chuyen-doi" : /riêng lẻ|chiến lược|chuyên nghiệp/.test(t) ? "rieng-le" : /cổ đông hiện hữu|quyền mua/.test(t) ? "co-dong-hien-huu" : /công chúng/.test(t) ? "cong-chung" : "khong-ro", thuTien: /chuyển đổi trái phiếu/.test(t) ? "khong" : /chào bán|quyền mua|phát hành thêm/.test(t) ? "co" : "khong-ro" };
  if (nhom === "co-tuc") { const cp = /(cổ tức|tạm ứng)[^,;]{0,60}bằng (cổ phiếu|cp)|cổ phiếu (để )?(trả|chi trả) cổ tức|nhận cổ phiếu để trả cổ tức/.test(t), ti = /bằng tiền/.test(t);
    return { loai: cp && ti ? "ca-hai" : cp ? "co-phieu" : ti ? "tien-mat" : /thưởng|vốn chủ sở hữu/.test(t) ? "co-phieu-thuong" : "khong-ro" }; }
  if (nhom === "lanh-dao") return { cap: /chủ tịch/.test(t) && /tổng giám đốc/.test(t) ? "ca-hai" : /chủ tịch/.test(t) ? "chu-tich" : "tong-giam-doc" };
  if (nhom === "nhan-su") return { cap: /phó (tổng giám đốc|chủ tịch)/.test(t) ? "cap-pho" : /kiểm toán|kiểm soát/.test(t) ? "kiem-toan-kiem-soat" : /thành viên (độc lập )?hđqt/.test(t) ? "thanh-vien-hdqt" : /kế toán trưởng|giám đốc tài chính/.test(t) ? "ke-toan-tai-chinh" : "khong-ro" };
  return {};
}
function chieu(nhom, t, b) {
  if (nhom === "rui-ro") { const x = phu(nhom, t, b).tinhTrang; if (x === "duy-tri" || x === "khong-ro") return x === "duy-tri" ? "trung-tinh" : "tieu-cuc"; }
  if (nhom === "rui-ro" || nhom === "xu-phat") return "tieu-cuc";
  if (nhom === "go-rui-ro") return "tich-cuc";
  if (nhom === "phat-hanh-cp") return b === "ket-qua" ? "trung-tinh" : "tieu-cuc";
  if (nhom === "noi-bo" || nhom === "co-dong-lon") return /đăng ký bán|đã bán|(kết quả|giao dịch) bán|không còn là cổ đông lớn/.test(t) ? "tieu-cuc" : /đăng ký mua|đã mua|(kết quả|giao dịch) mua (?!lại)|trở thành cổ đông lớn/.test(t) ? "tich-cuc" : "chua-ro";
  if (["niem-yet", "dai-hoi", "quan-tri", "chi-nhanh", "bao-cao-nam", "kiem-toan", "chuyen-san", "trai-phieu", "chung-quyen"].includes(nhom)) return "trung-tinh";
  return "chua-ro";
}
function mot(title, o) {
  let t = norm(title); const day = t;
  if (o.vanBan) t = t.replace(/^.{0,60}?(nghị quyết|quyết định|tờ trình)( của)?( hđqt)?[^,;]{0,12}số.{0,90}?(về việc|v\/v ?:?|thông qua|phê duyệt|(?<!\p{L})về(?= ))\s*:?/u, "").trim() || t;       // "Nghị quyết số 28/2026 … về Phương án…": chỉ giữ phần nội dung
  const ts = taiSan(t), b = buoc(t);
  let nhom = null;
  if (ts === "chung-quyen" || ts === "quy") nhom = "chung-quyen";
  else if (ts === "trai-phieu" && !/giao dịch.{0,60}người nội bộ|cổ tức/.test(t)) nhom = /chậm (thanh )?toán|không thanh toán|mất khả năng/.test(t) ? "rui-ro" : "trai-phieu";
  else if (!o.vanBan && chungChung(t)) nhom = "nghi-quyet";
  else { const r = Q.find(([, f]) => f(t, b, o)); nhom = r ? r[0] : "khac"; }
  const tsx = nhom === "rui-ro" ? "co-phieu" : ts;                                                                 // chậm trả trái phiếu là rủi ro của doanh nghiệp, giữ P1
  const tt = TT.trangThai(o.vanBan ? day : t, nhom, b, c => { const g = Q.find(([, f]) => f(c, buoc(c), o)); return g ? g[0] : "khac"; });
  /* chiều dự đoán chỉ là giả thuyết thống kê của việc ĐƯỢC LÀM; việc bị dừng, hủy, bác, đảo lại thì không gán chiều. Mức P không liên quan tới chiều */
  const dao = tt.khongThucHien || ["khong-thong-qua", "tam-dung", "huy-bo"].includes(tt.quyetDinh);
  return { nhom, buoc: b, taiSan: ts, prio: xep(nhom, t, b, tsx), dir: dao ? "chua-ro" : chieu(nhom, t, b), phu: phu(nhom, t, b), tt, t };
}
const LY_VAY = new Set(["bctc", "ke-hoach", "hop-dong", "quan-tri"]), RANK = { P1: 0, P2: 1, P3: 2 }, HA = { P1: "P2", P2: "P3", P3: "P3" };
const gonTT = x => ({ nhom: x.nhom, prio: x.prio, buoc: x.buoc, quyetDinh: x.tt.quyetDinh, chieuThayDoi: x.tt.chieuThayDoi, khongThucHien: x.tt.khongThucHien, hienThi: TT.hienThi(x.tt, NHOM[x.nhom]) });
/* độ tin cậy của NHÃN (không phải của con số): cao khi loại việc và trạng thái đều có chữ nói rõ ở tiêu đề hoặc trích yếu */
const tinCayNhan = (x, nguon, ocr) => { const ly = []; if (["khac", "nghi-quyet"].includes(x.nhom)) ly.push("khong-ro-loai-viec"); if (x.tt.quyetDinh === "chua-xac-dinh") ly.push("khong-ro-trang-thai"); else if (!x.tt.ro) ly.push("trang-thai-suy-tu-loai-van-ban"); if (nguon === "dieu") ly.push("chi-dua-vao-mot-dieu"); if (ocr != null && ocr < 75) ly.push("ocr-mo");
  return { doTinCay: ly.includes("khong-ro-loai-viec") || ly.includes("ocr-mo") || ly.length > 1 ? "thap" : ly.length ? "trung-binh" : "cao", lyDoTinCay: ly }; };
/* item: {code, title, pub, url}; o: {chuyenSan, trichYeu: [{loai, s, trang, tinCay}] đọc từ PDF (doc-pdf.js)} */
function phanLoai(item, o = {}) {
  const k = mot(item.title, o);
  /* tiêu đề không đủ nghĩa, hoặc biết việc nhưng thiếu chi tiết quyết định mức (ai, bao nhiêu) */
  const ly = k.nhom === "nghi-quyet" ? "tieu-de-trong" : NHAN_SU_CHUNG.test(k.t) ? "thieu-chuc-vu" : /tình trạng chứng khoán/.test(k.t) && k.phu.bac === "khong-ro" ? "thieu-tinh-trang" : k.nhom === "khac" && !/^số liệu quản lý sở hữu|nhận hồ sơ đăng ký niêm yết/.test(k.t) ? "khong-khop" : /đại hội đồng cổ đông/.test(k.t) && /nghị quyết|biên bản/.test(k.t) ? "nhieu-noi-dung" : null;
  const ten = x => x.nhom === "rui-ro" || x.nhom === "go-rui-ro" ? (x.nhom === "go-rui-ro" ? "Ra khỏi hoặc giảm mức diện " : "") + ({ "huy-niem-yet": "Hủy niêm yết, hủy đăng ký giao dịch, hủy tư cách đại chúng", "dinh-chi": "Đình chỉ, tạm ngừng giao dịch", "han-che": "Hạn chế giao dịch", "kiem-soat": "Kiểm soát", "canh-bao": "Cảnh báo" }[x.phu.bac] || "Rủi ro khác") : NHOM[x.nhom];
  const xuat = (x, them) => ({ v: VER, nhom: x.nhom, buoc: x.buoc, taiSan: x.taiSan, prio: x.prio, dir: x.dir, phu: x.phu, quyetDinh: x.tt.quyetDinh, chieuThayDoi: x.tt.chieuThayDoi, khongThucHien: x.tt.khongThucHien, ...(x.tt.ve ? { ve: x.tt.ve } : {}), ...(x.tt.phuDinhDoi ? { phuDinhDoi: x.tt.phuDinhDoi } : {}), hienThi: TT.hienThi(x.tt, ten(x)), ...them });
  const r = xuat(k, { canDoc: !!ly, lyDo: ly, tu: "tieu-de", ...tinCayNhan(k, "tieu-de"), chungCu: { nguon: "tieu-de", cau: String(item.title || "").slice(0, 300), cum: k.tt.cum, url: item.url || null } });
  if (!(ly && o.trichYeu && o.trichYeu.length)) return r;
  /* trích yếu (hoặc mục "nội dung công bố") là tóm tắt do chính công ty viết: cùng nhóm thì theo trích yếu, không để một câu ở Điều sau nâng mức.
     Việc khác nhóm có mức cao hơn (ví dụ miễn nhiệm Tổng Giám đốc nằm ở Điều 3) vẫn được lấy, trừ hai trường hợp:
     - nghị quyết vay vốn: báo cáo tài chính, kế hoạch, hợp đồng đi kèm là hồ sơ vay, không phải sự kiện riêng
     - lấy ý kiến, triệu tập đại hội: nội dung chỉ mới là đề xuất, chưa có hiệu lực, nên hạ một bậc và ghi "đề xuất" */
  /* tờ trình đính kèm chỉ dùng khi tin là biên bản hoặc nghị quyết đại hội; tài liệu họp gửi trước thì bỏ qua */
  const L = o.trichYeu.map(x => typeof x === "string" ? { loai: "", s: x } : x).filter(x => x.loai !== "to-trinh" || (/biên bản|nghị quyết/.test(k.t) && /đại hội|đhđcđ/.test(k.t) && !/tài liệu|hồ sơ|dự thảo/.test(k.t)));
  let A = L.map(y => ({ ...y, ...mot(y.s.slice(0, 260), { vanBan: true }) })).map(x => x.nhom === "bctc" && /^(dieu-|muc)/.test(x.loai) ? { ...x, prio: "P3" } : x).map(x => x.loai === "to-trinh" ? { ...x, dir: "chua-ro", tt: { ...x.tt, quyetDinh: "de-xuat", cum: "tờ trình" } } : x).filter(x => !["nghi-quyet", "khac"].includes(x.nhom));
  /* hủy đăng ký giao dịch để sang niêm yết ở sở khác là thủ tục chuyển sàn, không phải cổ phiếu bị hủy: chỉ kết luận khi chính văn bản có dòng về niêm yết */
  if (A.some(x => /đăng ký niêm yết|niêm yết cổ phiếu|chuyển (sàn|niêm yết)/.test(x.t))) A = A.map(x => x.nhom === "rui-ro" && x.phu.bac === "huy-niem-yet" && /đăng ký giao dịch/.test(x.t) ? { ...x, nhom: "chuyen-san", prio: "P3", dir: "chua-ro", phu: {}, tt: { ...x.tt, quyetDinh: x.tt.quyetDinh === "huy-bo" ? "thong-qua" : x.tt.quyetDinh } } : x);
  const la = x => x.loai === "trich-yeu" || x.loai === "noi-dung", Y = A.find(x => la(x) && x.nhom !== "dai-hoi") || A.find(la);
  if (Y && Y.nhom === "vay-von") A = A.filter(x => !LY_VAY.has(x.nhom));
  if (Y && Y.nhom === "dai-hoi" && /lấy ý kiến|triệu tập|tổ chức (họp )?đại hội|(tài liệu|hồ sơ) (họp )?(đại hội|gửi cổ đông)|chương trình (họp|đại hội)|ngày đăng ký cuối cùng/.test(Y.t) && !/kiểm phiếu|kết quả lấy ý kiến|nghị quyết đại hội/.test(Y.t))
    A = A.map(x => x.nhom === "dai-hoi" || la(x) ? x : { ...x, prio: HA[x.prio], dir: "chua-ro", tt: x.tt.quyetDinh === "thong-qua" || x.tt.quyetDinh === "chua-xac-dinh" ? { ...x.tt, quyetDinh: "de-xuat" } : x.tt });
  /* cùng một việc mà trích yếu, nội dung công bố hoặc Điều 1 ghi tạm dừng, hủy, không thông qua: trạng thái đó thắng chữ "thông qua" ở dòng khác */
  const MANH = ["khong-thong-qua", "huy-bo", "tam-dung", "thay-the", "gia-han"], manh = n => A.filter(x => x.nhom === n && (la(x) || x.loai === "dieu-1" || x.loai === "muc") && (MANH.includes(x.tt.quyetDinh) || x.tt.khongThucHien))[0];
  const C = A.filter(x => !Y || x === Y || x.nhom !== Y.nhom).sort((a, b) => RANK[a.prio] - RANK[b.prio] || (b === Y) - (a === Y) || (a.nhom === "go-rui-ro") - (b.nhom === "go-rui-ro"));   // vừa ra khỏi một diện vừa còn ở diện khác: diện còn lại đứng trước
  /* không hạ mức của tiêu đề, trừ tiêu đề "Thay đổi nhân sự" chưa nêu chức vụ mà văn bản nêu rõ chức vụ ít quan trọng hơn */
  if (!C.length || (RANK[C[0].prio] > RANK[k.prio] && !(ly === "thieu-chuc-vu" && C[0].nhom === "nhan-su"))) return r;
  let c = C[0]; const m = manh(c.nhom); if (m && !MANH.includes(c.tt.quyetDinh) && !c.tt.khongThucHien) c = { ...c, tt: m.tt, dir: m.dir, s: m.s, loai: m.loai, trang: m.trang, tinCay: m.tinCay };
  if (/^(công bố thông tin )?(về (việc )?)?đính chính/.test(k.t)) c = { ...c, tt: { ...c.tt, quyetDinh: "dieu-chinh", cum: "đính chính" } };   // văn bản đính chính nhắc lại nguyên văn nghị quyết cũ: không phải thông qua lần nữa
  /* văn bản là nghị quyết, quyết định mà trích yếu chỉ nêu tên việc ("V/v: Vay vốn…"): đã được thông qua, ghi rõ là suy từ loại văn bản */
  if (c.tt.quyetDinh === "chua-xac-dinh" && !c.tt.khongThucHien && !c.tt.phuDinhDoi && (/nghị quyết|quyết định/.test(k.t) || (c.vb && c.nhom !== "dai-hoi"))) c = { ...c, tt: { ...c.tt, quyetDinh: "thong-qua", ro: false, cum: "nghị quyết, quyết định" } };
  const sk = []; for (const x of [c, ...C.slice(1), ...A]) if (!sk.some(y => y.nhom === x.nhom)) sk.push(x);
  return xuat(c, { canDoc: false, lyDo: ly, tu: "van-ban", ...tinCayNhan(c, la(c) ? "trich-yeu" : "dieu", c.tinCay), bangChung: c.s.slice(0, 200), chungCu: { nguon: "van-ban", loai: c.loai, cau: c.s.slice(0, 300), cum: c.tt.cum, trang: c.trang || null, tinCayOcr: c.tinCay == null ? null : c.tinCay, url: o.url || item.url || null },
    nhomKhac: sk.slice(1).map(x => x.nhom), suKien: sk.slice(0, 6).map(gonTT) });
}
module.exports = { VER, NHOM, norm, phanLoai, taiSan, buoc, chungChung };
