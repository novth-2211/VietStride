/* VietStride – trạng thái quyết định của một sự kiện, CHẠY SONG SONG (shadow). Vào: câu đã qua norm() của phan-loai.js.
   Trả lời ba câu, tách khỏi loại sự kiện và khỏi mức ưu tiên:
     quyetDinh     đã đề xuất, thông qua, không thông qua, tạm dừng, hủy, gia hạn, thay thế, điều chỉnh, hoàn thành?
     chieuThayDoi  tang | giam | dung | huy | khong-doi | khong-ro
     khongThucHien true khi câu nói việc KHÔNG làm ("thông qua việc không chia cổ tức")
   Nguyên tắc: từ phủ định xét trước; không có chữ nào nói rõ thì ghi "chua-xac-dinh", không đoán. */
"use strict";
const NHAN = { "de-xuat": "Đề xuất, đăng ký", "thong-qua": "Thông qua", "khong-thong-qua": "Không thông qua", "tam-dung": "Tạm dừng", "huy-bo": "Hủy bỏ", "gia-han": "Gia hạn", "thay-the": "Thay thế",
  "dieu-chinh-tang": "Điều chỉnh tăng", "dieu-chinh-giam": "Điều chỉnh giảm", "dieu-chinh": "Điều chỉnh, chưa rõ chiều", "hoan-thanh": "Hoàn thành", "khong-ap-dung": "Không có tiến trình", "chua-xac-dinh": "Chưa xác định trạng thái" };
const L0 = "(?<![\\p{L}\\p{N}])", L1 = "(?![\\p{L}\\p{N}])", W = s => new RegExp(L0 + "(?:" + s + ")" + L1, "u"), G = s => new RegExp(L0 + "(?:" + s + ")" + L1, "gu");
const QD = "thông qua|phê duyệt|chấp thuận|đồng ý|tán thành|nhất trí|phê chuẩn", LAM = "chia|chi trả|trả cổ tức|tạm ứng|phát hành|chào bán|phân phối lợi nhuận|đầu tư|thực hiện|triển khai|tiến hành|góp vốn|mua|bán|chuyển nhượng|nhận chuyển nhượng|sáp nhập|ký|tổ chức|thành lập|vay";
const DOI = "tạm dừng|tạm hoãn|hoãn|dừng|ngừng|hủy|hủy bỏ|bãi bỏ|gia hạn|thay thế|điều chỉnh|thay đổi";
/* cụm có chữ "hủy", "không", "chưa", "ngừng" nhưng chính là tên sự kiện hoặc mô tả, không phải trạng thái quyết định */
const CHE = [[G("hủy(?: bỏ)? (?:niêm yết|đăng ký (?:giao dịch|chứng khoán|cổ phiếu|trái phiếu|lưu ký)|tư cách|số lượng|cổ phiếu quỹ|(?:diện |tình trạng )?(?:bị )?(?:cảnh báo|kiểm soát|hạn chế))"), "⟨sk⟩"], [G("(?:tạm )?(?:ngừng|dừng) giao dịch|đình chỉ giao dịch"), "⟨sk⟩"],
  [G("(?:không|chưa) (?:được )?(?:phân phối|chào bán|bán|mua|thực hiện|phát hành) hết|(?:lợi nhuận|cổ phiếu|cổ phần)[^,;]{0,25} (?:chưa|không) phân phối|chưa phân phối|không (?:còn|đáp ứng|điều hành|chuyên trách|chuyển đổi|kèm|có tài sản|thực hiện quyền|hưởng quyền|quá|thấp hơn|vượt quá|bao gồm|giới hạn)|(?:chưa|không) (?:họp|tổ chức (?:đại hội|họp))"), "⟨mt⟩"],
  [G("(?:cổ đông|người lao động|nhà đầu tư|cán bộ)[^,;]{0,25} (?:không|chưa|từ chối)(?: thực hiện| đăng ký| nộp tiền)?(?: quyền)? mua"), "⟨mt⟩"],
  [G("(?:theo|xét|căn cứ|trên cơ sở)(?: nội dung| báo cáo,?| các)*(?: và)? (?:đề xuất|đề nghị|kiến nghị|tờ trình)"), "⟨mt⟩"]];   // "chấp thuận hợp đồng theo đề xuất của Giám đốc": đã chấp thuận. Dòng trên: "xử lý cổ phiếu người lao động không mua": không phải công ty không làm
const soDau = t => { const m = t.match(/từ (?:mức )?([\d.,]+)\s*(%|tỷ|triệu|nghìn|đồng)?[^\d]{0,30}?(?:lên|xuống|thành|sang|còn)(?: mức| còn)? ([\d.,]+)\s*(%|tỷ|triệu|nghìn|đồng)?/u); if (!m || (m[2] && m[4] && m[2] !== m[4])) return 0; const f = x => +x.replace(/[.,]$/, "").replace(/\.(?=\d{3})/g, "").replace(",", "."), a = f(m[1]), b = f(m[3]); return a && b ? Math.sign(b - a) : 0; };

function xet(t0, nhom, b) {
  let t = t0; for (const [re, s] of CHE) t = t.replace(re, s);
  if (nhom === "rui-ro" || nhom === "chi-nhanh") t = t.replace(G("(?:tạm )?(?:dừng|ngừng) (?:toàn bộ )?hoạt động|chấm dứt hoạt động"), "⟨sk⟩");
  if (nhom === "niem-yet") t = t.replace(G("đăng ký (?:giao dịch|niêm yết)"), "⟨sk⟩");
  if (nhom === "nhan-su" || nhom === "lanh-dao") t = t.replace(G("thay thế|dừng|thay đổi"), "⟨sk⟩");
  /* rủi ro được gỡ: "chấm dứt", "hủy bỏ" là tên của chính sự kiện, không phải quyết định bị hủy */
  if (nhom === "go-rui-ro" || nhom === "rui-ro") t = t.replace(G("(?:chấm dứt|hủy(?: bỏ)?|bãi bỏ|thu hồi|gỡ(?: bỏ)?|dỡ bỏ|giải tỏa|không (?:còn|tiếp tục))(?=.{0,90}(?:cưỡng chế|phong tỏa|cảnh báo|kiểm soát|hạn chế|đình chỉ|tạm ngừng|niêm yết|khởi tố|phá sản))"), "⟨sk⟩");
  const ra = (quyetDinh, m, o = {}) => ({ quyetDinh, cum: m ? m[0].trim() : null, ro: !!m, khongThucHien: false, ve: null, ...o });
  let m;
  /* 0. đính chính đứng đầu: phần sau chỉ là nội dung cũ được nhắc lại, không phải một quyết định mới */
  if ((m = t.match(/^(?:thông báo |công bố thông tin |công văn |nghị quyết hđqt |về việc |về |việc )*(?:đính chính|cải chính)(?![\p{L}\p{N}])/u))) { const d = soDau(t); return ra(d > 0 ? "dieu-chinh-tang" : d < 0 ? "dieu-chinh-giam" : "dieu-chinh", m); }
  /* "không thực hiện đợt chào bán": bỏ hẳn một việc đã có phương án. Khác "không chia cổ tức" ở dưới: không có gì để bỏ */
  if ((m = t.match(W("(?:không|chấm dứt|ngừng)(?: tiếp tục)? (?:thực hiện|triển khai)(?: việc| tiếp)?(?: đợt| phương án| kế hoạch| hồ sơ)(?: đăng ký)?(?: chào bán| phát hành| tăng vốn| chi trả| trả)?")))) return ra("huy-bo", m);
  /* 1. phủ định quyết định: xét trước tất cả. "không thông qua việc hủy…" giữ lại việc bị bác ở "ve" */
  if ((m = t.match(W(`(?:không|chưa)(?: được| có| thể| nhận được)*(?: (?:đại hội|đại hội đồng cổ đông|cổ đông|hđqt|ủy ban chứng khoán|ubcknn|cơ quan[^,;]{0,20}))?(?: sự)? (?:${QD})|bác (?:bỏ|đề nghị|tờ trình|phương án)|từ chối (?:${QD}|cấp|đề nghị)|không (?:đạt|đủ) tỷ lệ (?:${QD})`)))) {
    const sau = xet(t.slice(m.index + m[0].length), nhom, "quyet-dinh"); return ra("khong-thong-qua", m, { ve: sau.quyetDinh === "chua-xac-dinh" || sau.quyetDinh === "thong-qua" ? null : sau.quyetDinh });
  }
  /* 2. "không tạm dừng", "không hủy": không được hiện thành tạm dừng, hủy */
  if ((m = t.match(W(`(?:không|chưa)(?: có)?(?: thực hiện)?(?: việc)? (?:${DOI})`)))) { const g = xet(t.replace(m[0], "⟨pd⟩"), nhom, b); return { ...g, quyetDinh: g.quyetDinh === "hoan-thanh" ? "chua-xac-dinh" : g.quyetDinh, phuDinhDoi: m[0].trim() }; }
  /* 3. "thông qua việc không chia cổ tức" */
  if ((m = t.match(W(`(?:không|chưa)(?: tiếp tục)?(?: thực hiện| tiến hành| triển khai)?(?: việc)?(?: phương án)? (?:${LAM})|không tiếp tục`)))) return ra(W(QD).test(t.slice(0, m.index)) || /nghị quyết|quyết định/.test(t) ? "thong-qua" : "chua-xac-dinh", m, { khongThucHien: true });
  if ((m = t.match(W("(?:chưa|không)(?: thể)? hoàn (?:thành|tất)")))) return ra("chua-xac-dinh", m, { khongThucHien: true });
  /* 4. thay thế: có chữ thay thế, hoặc hủy nghị quyết cũ rồi thông qua nội dung mới */
  if ((m = t.match(W("thay thế(?! (?:thành viên|nhân sự|người))")) || t.match(/(?<!\p{L})(hủy|bãi bỏ)(?: bỏ)? (?:các |toàn bộ )?(?:nghị quyết|quyết định)[^;]{0,120} và (?:thông qua|phê duyệt|ban hành)/u))) return ra("thay-the", m);
  if ((m = t.match(W("hủy(?: bỏ)?|bãi bỏ|thu hồi (?:quyết định|nghị quyết|giấy|hồ sơ)|rút (?:hồ sơ|đăng ký|phương án|lại)|(?:chấm dứt|thanh lý)(?: trước hạn)?(?: việc)? (?:các )?(?:hợp đồng|phương án|triển khai|thực hiện|dự án|hợp tác|đầu tư|thỏa thuận|chào bán|phát hành)|dừng hẳn")))) return ra("huy-bo", m);
  if ((m = t.match(W("tạm (?:dừng|hoãn|ngừng|ngưng)|hoãn|(?:dừng|ngừng|ngưng)(?: việc| lại)?(?: xem xét| thẩm định| xử lý| nộp| tiếp nhận| đăng ký| triển khai| thực hiện| chào bán| phát hành| đầu tư| chi trả| phương án| đợt| dự án| hợp tác| hoạt động| kế hoạch)")))) return ra("tam-dung", m);
  if ((m = t.match(W("gia hạn|kéo dài (?:thời gian|thời hạn)|lùi (?:thời gian|thời hạn|thời điểm|ngày|lịch)|dời (?:ngày|lịch|thời gian)")))) return ra("gia-han", m);
  /* 5. điều chỉnh: chỉ ghi tăng, giảm khi có chữ nói rõ hoặc so được hai con số */
  if ((m = t.match(W("(?:điều chỉnh|thay đổi) (?:tăng|giảm)|(?:điều chỉnh|thay đổi)[^,;]{0,60} (?:tăng|giảm|lên|xuống)(?! vốn điều lệ| vốn cổ phần)|(?:nâng|tăng|giảm|hạ) (?:mức |tỷ lệ |giá trị |quy mô |chỉ tiêu |tổng )*(?:kế hoạch|chỉ tiêu|hạn mức|cổ tức|giá chào bán|giá phát hành|tổng mức đầu tư|vốn góp|vốn đầu tư|tỷ lệ sở hữu|tỷ lệ chi trả)")))) return ra(/giảm|xuống|hạ /.test(m[0]) ? "dieu-chinh-giam" : "dieu-chinh-tang", m);
  if ((m = t.match(W("điều chỉnh|thay đổi(?= (?:phương án|kế hoạch|mục đích|giá|tỷ lệ|thời gian|nội dung|chỉ tiêu|phương thức|hình thức))|cập nhật(?= (?:phương án|kế hoạch|hồ sơ|nội dung))|thay đổi(?= (?:(?:số )?tài khoản|ngày|thông tin|hồ sơ))|sửa đổi|hiệu chỉnh|đính chính|cải chính")))) { const d = soDau(t); return ra(d > 0 ? "dieu-chinh-tang" : d < 0 ? "dieu-chinh-giam" : "dieu-chinh", m); }
  if ((m = t.match(W("(?:báo cáo |thông báo |công bố |thông qua |về |việc )?kết quả (?:đợt |thực hiện |của đợt |triển khai )?(?:chào bán|phát hành|phân phối|giao dịch|quyền mua|chào mua|mua lại|thoái vốn|chi trả|giảm vốn|tăng vốn|chuyển đổi)|hoàn tất|hoàn thành|kết thúc (?:đợt|việc)|đã (?:mua|bán|chi trả|thanh toán|ký|hoàn)")))) return ra("hoan-thanh", m);
  if ((m = t.match(/^(?:tờ trình|dự thảo)(?![\p{L}\p{N}])/u))) return ra("de-xuat", m);   // "Tờ trình về việc thông qua việc miễn nhiệm…": mới trình, chưa được biểu quyết
  /* 6. đề xuất. "Thông qua Tờ trình số…" là đã thông qua; "thông qua việc trình đại hội" vẫn là đề xuất */
  if ((m = t.match(W(`(?:${QD}) (?:các |nội dung )?(?:đề xuất|đề nghị|kiến nghị)(?! (?:đại hội|đhđcđ|cổ đông|cơ quan|ubcknn|ủy ban))`)))) return ra("thong-qua", m);   // "thông qua đề xuất phương án vay vốn": đề xuất đã được chấp thuận
  if (!/đại hội|đề cử|ứng cử/.test(t) && (m = t.match(W(`(?:${QD})(?=[^;]{5,}danh sách[^;]*dự kiến)`)))) return ra("thong-qua", m);
  if ((m = t.match(W("(?:để |việc |nội dung |tài liệu |phương án )?trình (?:đại hội|đhđcđ|cổ đông|cơ quan|cấp có)|đề xuất|đề nghị|kiến nghị|xin (?:ý kiến|chủ trương|phê duyệt)|lấy ý kiến cổ đông[^,;]{0,20} về|nhân sự dự kiến|danh sách[^,;]{0,20} dự kiến|dự kiến (?:bầu|phát hành|chào bán|chia|trả|chi trả|thực hiện|mua|bán|thành lập|đầu tư|triển khai)|đăng ký (?:mua|bán|giao dịch)(?! cuối| nước)")))) return ra("de-xuat", m);
  if ((m = t.match(W(`(?:để|nhằm) (?:${QD})`))) && !W(QD).test(t.slice(0, m.index))) return ra("de-xuat", m);   // "lấy ý kiến cổ đông để thông qua nghị quyết": chưa thông qua
  if ((m = t.match(W(QD)))) return ra("thong-qua", m);
  if ((m = t.match(W("tờ trình|dự thảo")))) return ra("de-xuat", m);
  if ((m = t.match(W("nghị quyết|quyết định|bổ nhiệm|miễn nhiệm|bãi nhiệm|bầu|triển khai|ký(?: kết)? (?:hợp đồng|thỏa thuận)|đưa[^,;]{0,40} (?:vào|ra khỏi)|trúng thầu")))) return { ...ra("thong-qua", m), ro: false };
  return ra("chua-xac-dinh", null);
}
/* câu có nhiều việc: cắt ở chỗ bắt đầu một quyết định mới, để trạng thái của việc này không gắn cho việc kia.
   Không cắt ở động từ chỉ việc ("không thông qua phát hành và chia cổ tức" là một quyết định cho cả hai) */
const CAT = new RegExp(`\\s*;\\s*|\\s*(?:,|(?<!\\p{L})và(?: việc)?)\\s+(?=(?:không |chưa )?(?:${QD}|tạm dừng|tạm hoãn|hủy|bãi bỏ|gia hạn|điều chỉnh|bổ nhiệm|miễn nhiệm|bầu|thay đổi)(?!\\p{L}))`, "u");
const menhDe = t => t.split(CAT).map(s => s.trim()).filter(s => s.length > 3);
function trangThai(t, nhom, buoc, nhomCua) {
  const M = menhDe(t), toan = xet(t, nhom, buoc); let r = toan, cau = t;
  if (M.length > 1 && toan.quyetDinh !== "thay-the") { const i = M.findIndex(x => nhomCua(x) === nhom); if (i >= 0) { const x = xet(M[i], nhom, buoc), tr = i ? xet(M.slice(0, i + 1).join(" và "), nhom, buoc) : x; r = x.ro || x.khongThucHien ? x : tr; cau = M[i]; } }
  const q = r.quyetDinh, d = q === "dieu-chinh-tang" ? "tang" : q === "dieu-chinh-giam" ? "giam" : q === "tam-dung" ? "dung" : q === "huy-bo" ? "huy" : /giữ nguyên|duy trì|không thay đổi/.test(cau) ? "khong-doi" : "khong-ro";
  return { ...r, chieuThayDoi: d, cau };
}
/* việc bị dừng, hủy, đổi là gì: "hủy ngày đăng ký cuối cùng" chỉ đổi lịch, "hủy phương án phát hành" là bỏ cả đợt */
const DT = [["ngay-chot", /ngày (?:đăng ký cuối cùng|chốt)|danh sách cổ đông/], ["thoi-gian", /thời gian|thời hạn|thời điểm|lịch|ngày/], ["ho-so", /hồ sơ|đăng ký chào bán|đăng ký phát hành/], ["hop-dong", /hợp đồng|thỏa thuận/], ["van-ban", /nghị quyết|quyết định|thông báo|công văn|báo cáo/], ["tai-khoan", /tài khoản/], ["phuong-an", /phương án|kế hoạch|đợt|chào bán|phát hành|cổ tức|chi trả|tạm ứng|tăng vốn|dự án|đầu tư/]];
function doiTuong(t, r) {
  if (!r.cum || !["huy-bo", "tam-dung", "gia-han", "thay-the", "dieu-chinh", "dieu-chinh-tang", "dieu-chinh-giam", "khong-thong-qua"].includes(r.quyetDinh)) return null;
  const i = t.indexOf(r.cum), sau = i < 0 ? t : t.slice(i, i + r.cum.length + 90); let tot = null; for (const [k, re] of DT) { const m = sau.match(re); if (m && (!tot || m.index < tot[1])) tot = [k, m.index]; } return tot ? tot[0] : "khong-ro";
}
/* câu hiển thị: trạng thái đứng trước tên sự kiện, để "tạm dừng phát hành" không bao giờ đọc thành "phát hành" */
const hienThi = (r, ten) => (r.phuDinhDoi ? "Giữ nguyên, " + r.phuDinhDoi : r.khongThucHien ? "Không thực hiện" + (r.quyetDinh === "thong-qua" ? " (đã quyết định)" : "") : r.ve ? NHAN[r.quyetDinh] + " việc " + NHAN[r.ve].toLowerCase() : NHAN[r.quyetDinh]) + ": " + ten;
module.exports = { NHAN, doiTuong, trangThai, xet, menhDe, hienThi };
