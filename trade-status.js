/* VietStride: trạng thái giao dịch của từng mã theo ngày, đọc từ tiêu đề quyết định, thông báo của Sở trong kho công bố thông tin
   (data/a/disc, từ 01/2024), và phân loại phiên của một mã cho cổng dữ liệu.
   Trạng thái: "canh-bao", "kiem-soat", "han-che", "tam-ngung", "dinh-chi". Một mã có thể mang nhiều trạng thái cùng lúc.
   - Chỉ dùng văn bản của Sở (quyết định, thông báo). Giải trình, biện pháp khắc phục của doanh nghiệp không đổi trạng thái.
   - Mỗi văn bản có hai ngày: ngày công bố (vị trí 0) và ngày hiệu lực (vị trí 5, chỉ khi nội dung công bố của Sở ghi "kể từ ngày …").
     Không ghi ngày hiệu lực thì để trống và nói rõ là chưa rõ, tạm áp dụng từ ngày công bố; không tự suy ra. HOSE thường ghi; HNX, UPCoM chỉ có bản chụp PDF nên chưa đọc được.
   - Mã không có văn bản nào từ 01/2024: để trống (không suy ra là bình thường trước thời điểm đó).
   - Đổi sàn theo lịch chuyển giao KHÔNG xóa trạng thái: mã đang hạn chế, đình chỉ ở HNX vẫn giữ trạng thái đó khi sang HOSE cho tới khi có văn bản mới.
   Node: require; trình duyệt: VSStatus. Kiểm thử: tests/transfer.test.js */
(function(root){
"use strict";
const NAME={"canh-bao":"cảnh báo","kiem-soat":"kiểm soát","han-che":"hạn chế giao dịch","tam-ngung":"tạm ngừng giao dịch","dinh-chi":"đình chỉ giao dịch"};
const ORDER=["canh-bao","kiem-soat","han-che","tam-ngung","dinh-chi"];
const OFFICIAL=/^(hose|hnx|sgdck[^:]*)?[:\s]*(ngày [\d/.]+,?\s*)?(quyết định|thông báo|v\/v|về việc)/;
const SKIP=/chứng quyền|trái phiếu|(^|\s)hoán đ[ổố]i|giải trình|(biện pháp|lộ trình|tiến độ|tình hình|kế hoạch|phương án).*khắc phục|vụ án|chức vụ|kiểm toán viên|lưu ý|khả năng|nguy cơ|nhận được|ban kiểm soát|kiểm soát (viên|nội bộ)|chứng chỉ quỹ|công văn|xin |đề nghị|kiến nghị/;
const TOK=/khỏi|chấm dứt|gỡ bỏ|dỡ bỏ|hủy bỏ|huỷ bỏ|duy trì|giữ nguyên|sang(?= (diện|điện|bị|cảnh|kiểm|hạn|đình|tạm))|vào|từ(?= (diện|điện|bị|cảnh|kiểm|hạn|đình|tạm))|đình chỉ giao dịch|(?<=diện (bị )?)đình chỉ|hạn chế giao dịch|tạm ngừng giao dịch|kiểm soát|cảnh báo/g;
const STATE={"đình chỉ":"dinh-chi","đình chỉ giao dịch":"dinh-chi","hạn chế giao dịch":"han-che","tạm ngừng giao dịch":"tam-ngung","kiểm soát":"kiem-soat","cảnh báo":"canh-bao"};
const BELOW={"kiem-soat":"canh-bao","han-che":"kiem-soat","dinh-chi":"han-che"};
/* nội dung công bố của Sở → ngày hiệu lực yyyy-mm-dd hoặc null. Chỉ nhận "kể từ ngày d/m/yyyy" (lấy lần cuối), không quá 30 ngày trước hoặc 90 ngày sau ngày công bố */
function effective(html,pub){
  const t=String(html||"").normalize("NFC").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/\s+/g," "); let d=null;
  for(const m of t.matchAll(/kể từ ngày (\d{1,2})\/(\d{1,2})\/(\d{4})/gi)) d=m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
  if(!d||isNaN(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d) return null; const k=(Date.parse(d)-Date.parse(pub))/864e5; return k>=-30&&k<=90?d:null;
}
/* gắn ngày hiệu lực vào lịch sử trạng thái. E: {id văn bản: ngày | 0}; trả số văn bản đã có ngày */
function applyEff(S,E){ let n=0; for(const c in S) for(const e of S[c]){ const d=E&&E[e[2]]; if(d){ if(e.length<5) e[4]=0; e[5]=d; n++; } } return n; }
/* tiêu đề → {add:[…], del:[…]} | {huy:true} (hủy niêm yết, hủy đăng ký giao dịch cổ phiếu) | null (không phải văn bản về trạng thái) */
function parse(title){
  const t=String(title||"").normalize("NFC").toLowerCase().replace(/^\s*[a-z0-9]{3}\s*:\s*/,"").replace(/\s+/g," ").replace(/giao dich/g,"giao dịch").trim();
  if(!OFFICIAL.test(t)||SKIP.test(t)) return null;
  if(/(hủy|huỷ) (bỏ )?(niêm yết|đăng ký giao dịch)/.test(t)&&!/điều chỉnh ngày|bổ sung|một phần/.test(t)) return {huy:true};
  if(!/diện|điện|duy trì|giữ nguyên|giao dịch|cổ phiếu|chứng khoán/.test(t)) return null;
  const add=new Set(), del=new Set(); let verb="vao", from=false, sang=null;
  for(const m of t.matchAll(TOK)){ const w=m[0], s=STATE[w];
    if(!s){ if(/khỏi|chấm dứt|bỏ/.test(w)) verb="ra"; else if(w==="từ"){ verb="ra"; from=true; } else { verb="vao"; if(w==="sang") sang=[]; else sang=null; } continue; }
    if(verb==="ra"){ if(!add.has(s)) del.add(s); } else { add.add(s); del.delete(s); if(sang) sang.push(s); } }
  if(!add.size&&!del.size) return null;
  /* "chuyển sang diện X" không nói từ diện nào: bỏ mức ngay dưới X, trừ khi cùng văn bản nói vẫn duy trì */
  if(!from&&/chuyển/.test(t)&&/sang/.test(t)) for(const s of add){ const b=BELOW[s]; if(b&&!add.has(b)&&new RegExp("sang (diện |điện )?(bị )?"+NAME[s]).test(t)) del.add(b); }
  return {add:[...add],del:[...del]};
}
/* rows: các dòng của a/disc [id, mã, loại, ngày, giờ, sàn, tiêu đề, …]; X: mô-đun exchange (thông báo hủy niêm yết để chuyển sàn không phải hủy thật).
   Trả {mã: [[ngày, [trạng thái], id, tiêu đề, huy?], …]}, chỉ ghi khi trạng thái đổi hoặc được duy trì bằng văn bản mới. */
function build(rows,X){
  const L=rows.filter(r=>r&&r[1]&&r[3]).slice().sort((a,b)=>a[3]<b[3]?-1:a[3]>b[3]?1:String(a[4]||"")<String(b[4]||"")?-1:String(a[4]||"")>String(b[4]||"")?1:(+a[0]||0)-(+b[0]||0)), S={};
  for(const r of L){ if(!/^[A-Z0-9]{3}$/.test(r[1])) continue; const p=parse(r[6]); if(!p) continue;
    if(X&&X.notice(r[1],r[6],r[3])) continue;                                                      // thủ tục chuyển sàn: giữ nguyên trạng thái riêng của mã
    const h=S[r[1]]=S[r[1]]||[], cur=new Set(h.length?h[h.length-1][1]:[]);
    if(p.huy){ h.push([r[3],[],String(r[0]),r[6],1]); continue; }
    for(const s of p.del) cur.delete(s); for(const s of p.add) cur.add(s);
    h.push([r[3],ORDER.filter(s=>cur.has(s)),String(r[0]),r[6]]); }
  return S;
}
/* trạng thái ĐANG HIỆU LỰC tại cuối ngày date: {st:[…], since, pub, eff, id, title, next} hoặc null nếu chưa có văn bản nào có hiệu lực.
   since: ngày bắt đầu trạng thái (ngày hiệu lực, hoặc ngày công bố khi chưa rõ); pub, eff: hai ngày của văn bản đã tạo ra trạng thái này, eff null = chưa rõ;
   next: văn bản đã công bố nhưng chưa tới ngày hiệu lực {st, pub, eff}. Người dùng biết tin từ ngày công bố, còn quy định giao dịch đổi từ ngày hiệu lực. */
function at(S,code,date){ const h=S&&S[code]; if(!h) return null; let x=null, b=null, next=null;
  for(const e of h){ if(e[0]>date) break; if(e[5]&&e[5]>date){ next={st:e[1],pub:e[0],eff:e[5]}; continue; } if(!x||e[1].join()!==x[1].join()) b=e; x=e; next=null; }
  if(!x) return next?{st:[],since:null,pub:null,eff:null,id:"",title:"",huy:false,next}:null;
  const o={st:x[1],since:b[5]||b[0],pub:b[0],eff:b[5]||null,id:x[2],title:x[3],huy:!!x[4]}; if(next) o.next=next; return o; }
/* Thực tế khớp lệnh thắng tiêu đề: mã ghi đình chỉ, tạm ngừng nhưng sau văn bản đó vẫn khớp lệnh từ 2 phiên trở lên thì trạng thái này đã hết (thiếu văn bản
   gỡ bỏ trong kho, hoặc tiêu đề bị đọc sai): bỏ hai trạng thái đó kể từ phiên khớp lệnh thứ hai, các trạng thái khác giữ nguyên. days(mã, từ ngày): các phiên có khớp lệnh sau ngày đó.
   Đã biết ngày hiệu lực thì xét từ ngày đó; chưa biết thì bỏ qua 14 ngày đầu sau văn bản, vì mã vẫn được giao dịch cho tới ngày hiệu lực. */
function reconcile(S,days){
  const fixed=[];
  for(const c in S){ const h=S[c]; for(let i=0;i<h.length;i++){ if(!blocked({st:h[i][1]})) continue; const end=i+1<h.length?h[i+1][0]:"9999", from=h[i][5]?new Date(Date.parse(h[i][5])-864e5).toISOString().slice(0,10):new Date(Date.parse(h[i][0])+14*864e5).toISOString().slice(0,10), d=days(c,from).filter(x=>x<=end); if(d.length<2) continue;
    const rm=s=>s.filter(x=>x!=="dinh-chi"&&x!=="tam-ngung"), ref=h[i]; let j=i+1; for(;j<h.length&&!TS_NEW(h[j]);j++) h[j][1]=rm(h[j][1]);
    h.splice(i+1,0,[d[1],rm(ref[1]),"","suy ra: vẫn khớp lệnh từ "+d[0]+", không thấy văn bản gỡ bỏ"]); fixed.push(c); i++; } }
  return [...new Set(fixed)];
}
const TS_NEW=e=>{ const p=parse(e[3]); return !!(p&&p.add&&p.add.some(x=>x==="dinh-chi"||x==="tam-ngung")); };
const blocked=s=>!!(s&&(s.st.includes("dinh-chi")||s.st.includes("tam-ngung")));
/* Phân loại phiên của một mã:
     khop       có khớp lệnh (cả nguồn và bảng giá)
     khong-khop nguồn có bản ghi đúng ngày, khối lượng khớp lệnh bằng 0: phiên có thật nhưng không ai mua bán
     tam-ngung  ngày tạm ngừng để chuyển sàn, hoặc Sở tạm ngừng giao dịch
     dinh-chi   đang bị đình chỉ giao dịch và không có khớp lệnh
     lech       nguồn có khớp lệnh nhưng bảng giá của trang chưa có: dữ liệu thiếu
     thieu      nguồn không có bản ghi của ngày đó: dữ liệu thiếu
   rec: khối lượng khớp lệnh trong kho (null = không có bản ghi); v: khối lượng trong bảng giá của trang */
function session(o){
  const has=typeof o.rec==="number"&&isFinite(o.rec), traded=o.v>0||(has&&o.rec>0);
  if(!traded){ if(o.halted) return "tam-ngung"; if(o.status&&o.status.st.includes("dinh-chi")) return "dinh-chi"; if(o.status&&o.status.st.includes("tam-ngung")) return "tam-ngung"; }
  if(o.v>0) return "khop";
  if(has) return o.rec>0?"lech":"khong-khop";
  return "thieu";
}
const text=s=>s&&s.st.length?s.st.slice().reverse().map(x=>NAME[x]).join(", "):"";
const api={NAME,ORDER,effective,applyEff,parse,build,reconcile,at,blocked,session,text};
if(typeof module==="object"&&module.exports) module.exports=api; else root.VSStatus=api;
})(typeof globalThis!=="undefined"?globalThis:this);
