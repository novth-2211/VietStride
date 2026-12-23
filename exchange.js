/* VietStride: sàn niêm yết theo ngày hiệu lực và đợt chuyển sàn (Thông tư 139/2025/TT-BTC: 299 cổ phiếu HNX sang HOSE từ 28/12/2026).
   Lịch và danh sách mã nằm ở exchange-transfer.json, lịch sử đổi sàn trước đó ở exchange-history.json (kho ghi tiếp ở data/a/floor.json).
   - Mã đổi sàn vẫn là một doanh nghiệp: mọi dữ liệu theo mã giữ nguyên, chỉ thuộc tính sàn đổi theo ngày.
   - Ngày tạm ngừng để chuyển sàn (24–25/12/2026) là "không có phiên" của mã đó, không phải phiên thanh khoản bằng 0.
   - Nguồn cập nhật sàn chậm hoặc sớm: dùng lịch chính thức, ghi nhận lệch để cảnh báo.
   Node và Worker: require/import; trình duyệt: VSExchange.create(cấu hình, lịch sử). Bản PowerShell tương ứng: exchange.ps1. */
(function(root){
"use strict";
function create(cfg,hist){
  const T=((cfg&&cfg.transfers)||[]).map(t=>Object.assign({},t,{set:new Set(t.codes),hs:new Set(t.halt||[])}));
  const H=(hist&&hist.h)||{};
  const by={}; for(const t of T) for(const c of t.codes) by[c]=t;
  const find=code=>by[code]||null;
  const halted=(code,date)=>{ const t=by[code]; return !!(t&&t.hs.has(date)); };
  /* sàn đang áp dụng, từ sàn nguồn đang báo. st: "" khớp, "late" nguồn chưa đổi, "early" nguồn đổi trước ngày hiệu lực */
  function effective(code,src,date){
    const t=by[code]; if(!t) return {f:src,st:""};
    if(date>=t.first) return src===t.from||!src?{f:t.to,st:src?"late":""}:{f:src,st:""};
    return src===t.to||!src?{f:t.from,st:src?"early":""}:{f:src,st:""};
  }
  /* sàn của mã tại một ngày trong quá khứ; cur: sàn hiện tại (dùng khi mã chưa từng đổi sàn) */
  function floorAt(code,date,cur){
    const h=H[code]; let f=cur;
    if(h&&h.length){ f=h[0][1]; for(const x of h) if(x[0]<=date) f=x[1]; }
    return effective(code,f,date).f;
  }
  /* sàn còn giao dịch cổ phiếu niêm yết; chỉ số còn được tính */
  const floorOpen=(floor,date)=>!T.some(t=>t.all&&t.from===floor&&date>t.last);
  const indexOn=(sym,date)=>!T.some(t=>t.idx&&t.idx[sym]&&date>t.idx[sym].last);
  const period=(code,date)=>{ const t=by[code]; return !t?"":date<=t.last?"truoc":date<t.first?"nghi":"sau"; };
  /* Quy định giao dịch theo ngày của mã chuyển sàn: phiên đầu chỉ khớp lệnh lô chẵn; từ ngày full theo quy định thông thường của sàn mới.
     null: mã không thuộc đợt chuyển, hoặc trước ngày chuyển (theo quy định sàn cũ). Hạn chế riêng của từng mã nằm ở trade-status.js, không bị phần này ghi đè. */
  function rules(code,date){
    const t=by[code]; if(!t||!t.rules||date<t.last||date===t.last) return null;
    if(date<t.first) return {phase:"nghi",trade:false,put:false,odd:false};
    const f=!t.full||date<t.full, r=f?t.rules.firstDay:t.rules.after;
    return {phase:f?"phien-dau":"thuong",trade:true,put:r.methods.includes("thoa-thuan"),odd:r.lots.includes("le"),lot:r.lot,maxOrder:r.maxOrder,band:t.rules.band};
  }
  /* Thông báo thủ tục chuyển sàn. "ro": tiêu đề nói rõ chuyển sàn; "ngo": hủy niêm yết, tạm ngừng của mã trong danh sách, trong thời gian
     chuyển giao, không nêu lý do; "": tin khác. Đình chỉ, kiểm soát, vi phạm, bắt buộc luôn là tin khác (giữ mức rủi ro). */
  const TO=/HOSE|HSX|SGDCK (TP|thành phố)|Hồ Chí Minh|TP\.? ?HCM/i, FROM=/HNX|Hà Nội/i;
  const MOVE=/chuyển (giao )?(sàn|niêm yết|đăng ký niêm yết|giao dịch|cổ phiếu)|chuyển giao|chuyển từ/i, LAW=/139\/2025\/TT-BTC/i;
  const HARD=/đình chỉ|kiểm soát|cảnh báo|hạn chế giao dịch|vi phạm|bắt buộc|xử phạt|chứng quyền|trái phiếu|UPCoM|đăng ký giao dịch|phá sản|giải thể|hợp nhất|sáp nhập/i;
  const SOFT=/hủy (bỏ )?niêm yết|tạm ngừng giao dịch|ngày giao dịch cuối cùng|ngày giao dịch đầu tiên|chấp thuận niêm yết|niêm yết lần đầu/i;
  function notice(code,title,date){
    const t=by[code], s=String(title||"").normalize("NFC"); if(!t||HARD.test(s)) return "";
    if(date&&((t.noticeFrom&&date<t.noticeFrom)||(t.noticeTo&&date>t.noticeTo))) return "";
    if((MOVE.test(s)&&(TO.test(s)||(FROM.test(s)&&/sàn|niêm yết/i.test(s))||/chuyển sàn/i.test(s)))||(LAW.test(s)&&(MOVE.test(s)||SOFT.test(s)))) return "ro";
    return SOFT.test(s)?"ngo":"";
  }
  return {T,H,find,halted,effective,floorAt,floorOpen,indexOn,period,rules,notice,create};
}
if(typeof module==="object"&&module.exports) module.exports=create(require("./exchange-transfer.json"),require("./exchange-history.json"));
else root.VSExchange=create(null,null);
})(typeof globalThis!=="undefined"?globalThis:this);
