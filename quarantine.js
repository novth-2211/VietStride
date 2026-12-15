/* Bộ cách ly dữ liệu (Data Quarantine Engine, Giai đoạn 2B). Dùng chung cho máy chủ (dq.js, run-signals.js, market-brief.js) và trang (app.js).
   Phân loại từng điểm dữ liệu của chuỗi vĩ mô, hàng hóa:
     VALID     hợp lệ
     SUSPECT   bước nhảy vượt ngưỡng chưa được kiểm chứng (kỳ sau chưa xác nhận mức mới, nguồn cùng định nghĩa chưa khớp)
     INVALID   sai chắc chắn: không phải số, ngoài khoảng vật lý hợp lệ, ngày ở tương lai, hoặc đã xác minh sai với nguồn gốc
     CORRECTED số đã được sửa (nguồn sửa, đổi nguồn, nến chưa chốt phiên, lỗi bộ đọc): dùng số mới, giữ phiên bản cũ trong kho theo thời điểm
     STALE     (cấp chuỗi) quá hạn theo lịch công bố
     MISSING   kỳ đáng lẽ có mà không đọc được số; không bao giờ tự điền
   Chính sách sử dụng (POLICY):
     INVALID: không dùng ở bất kỳ đâu (chấm điểm, định giá, tín hiệu, dự phóng, kiểm định).
     SUSPECT: không dùng cho chấm điểm và tín hiệu cho tới khi được kiểm chứng; vẫn hiển thị kèm ghi chú.
   Không thay thế điểm bị cách ly bằng 0, trung bình hay giá trị suy đoán: điểm đó chỉ bị bỏ khỏi chuỗi dùng để tính.
   Dữ liệu gốc giữ nguyên trong macro.json, a/mk.json, a/pit để kiểm toán; danh sách cách ly ở data/a/quarantine.json. */
(function(root){
"use strict";
const num=v=>typeof v==="number"&&isFinite(v);
const pad=n=>String(n).padStart(2,"0");
const same=(a,b)=>a===b||(num(a)&&num(b)&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a)));
const POLICY={
  INVALID:"không dùng ở bất kỳ đâu (chấm điểm, định giá, tín hiệu, dự phóng, kiểm định); giữ trong dữ liệu gốc để kiểm toán",
  SUSPECT:"không dùng cho chấm điểm và tín hiệu cho tới khi được kiểm chứng (kỳ sau xác nhận mức mới hoặc nguồn cùng định nghĩa khớp)",
  CORRECTED:"dùng số đã sửa; phiên bản cũ giữ trong kho theo thời điểm",
  STALE:"vẫn hiển thị kèm ngày dữ liệu, được ghi rõ là số cũ",
  MISSING:"để trống, không tự điền bằng 0, trung bình hay giá trị suy đoán"
};
const BLOCK=["INVALID","SUSPECT"];   // không dùng cho chấm điểm, tín hiệu

/* ---------- kỳ dữ liệu: chỉ đọc từ nguồn, không đoán ---------- */
const MW={"một":1,"hai":2,"ba":3,"tư":4,"bốn":4,"năm":5,"sáu":6,"bảy":7,"tám":8,"chín":9,"mười":10,"mười một":11,"mười hai":12};
function periodNso(title){
  const t=String(title||"").toLowerCase().replace(/\s+/g," ");
  let m=t.match(/(\d{1,2}) tháng năm (\d{4})/); if(m&&+m[1]>=1&&+m[1]<=12) return `${m[2]}-${pad(+m[1])}`;
  m=t.match(/quý (iv|iii|ii|i)\b.*?năm (\d{4})/); if(m) return `${m[2]}-${pad({i:3,ii:6,iii:9,iv:12}[m[1]])}`;
  m=t.match(/tháng (mười hai|mười một|mười|một|hai|ba|tư|bốn|năm|sáu|bảy|tám|chín)(?=[\s,.;]|$).*?năm (\d{4})/); if(m) return `${m[2]}-${pad(MW[m[1]])}`;
  return null;
}
const SW={"mot":1,"hai":2,"ba":3,"tu":4,"bon":4,"nam":5,"sau":6,"bay":7,"tam":8,"chin":9,"muoi":10,"muoi-mot":11,"muoi-hai":12};
function periodIip(url){
  const m=String(url||"").match(/thang-([a-z]+(?:-[a-z]+)?)-nam-(\d{4})/); if(!m) return null;
  const k=SW[m[1]]; return k?`${m[2]}-${pad(k)}`:null;
}
function periodCredit(label){
  const s=String(label||""); let m=s.match(/(\d{1,2})\s*[\/\-.]\s*(\d{4})/); if(m&&+m[1]>=1&&+m[1]<=12) return `${m[2]}-${pad(+m[1])}`;
  m=s.match(/(\d{4})\s*[\/\-.]\s*(\d{1,2})\b/); if(m&&+m[2]>=1&&+m[2]<=12) return `${m[1]}-${pad(+m[2])}`;
  return null;
}

/* ---------- phân loại ---------- */
function isJump(e,a,b){
  if(!num(a)||!num(b)) return false;
  if(e.jump!=null&&a!==0&&Math.abs(b-a)/Math.abs(a)>e.jump) return true;
  if(e.jumpAbs!=null&&Math.abs(b-a)>e.jumpAbs) return true;
  return false;
}
/* e: mục Source Registry (min, max, jump, jumpAbs); pts: [[kỳ, giá trị], ...] tăng dần;
   ctx: {manual: [{k, v?, st:"INVALID"|"CORRECTED", why, ev, old}], xc: Map kỳ→giá trị của nguồn CÙNG định nghĩa, xcTol, lim: kỳ ngày lớn nhất hợp lệ, limM: kỳ tháng lớn nhất}
   trả về các điểm không VALID: [{k, v, st, why, rule, ...}] */
function classify(e,pts,ctx){
  ctx=ctx||{}; const out=[], man=new Map((ctx.manual||[]).map(m=>[m.k,m]));
  const hard=(k,v)=>{
    const m=man.get(k);
    if(m&&m.st==="INVALID"&&(m.v==null||same(m.v,v))) return {st:"INVALID",why:m.why,rule:"xac-minh",ev:m.ev||null};
    // số sai đã xác minh mà dữ liệu vẫn còn (vd nguồn lỗi nên đang giữ bản cũ): cách ly, không tự thay bằng số đúng
    if(m&&m.st==="CORRECTED"&&m.old!=null&&same(m.old,v)&&!same(m.v,v)) return {st:"INVALID",why:"số sai đã xác minh, chưa được thay: "+m.why,rule:"xac-minh",ev:m.ev||null,fix:m.v};
    if(!num(v)) return {st:"INVALID",why:"không phải số",rule:"so"};
    if((e.min!=null&&v<e.min)||(e.max!=null&&v>e.max)) return {st:"INVALID",why:`ngoài khoảng hợp lệ [${e.min}, ${e.max}]`,rule:"khoang"};
    if((k.length===10&&ctx.lim&&k>ctx.lim)||(k.length===7&&ctx.limM&&k>ctx.limM)) return {st:"INVALID",why:"kỳ dữ liệu ở tương lai",rule:"tuong-lai"};
    return null;
  };
  let prev=null;
  for(let i=0;i<pts.length;i++){
    const [k,v]=pts[i], h=hard(k,v);
    if(h){ out.push(Object.assign({k,v},h)); continue; }
    if(prev&&isJump(e,prev[1],v)){
      const xv=ctx.xc&&ctx.xc.get(k);
      const xok=num(xv)&&xv!==0&&Math.abs(v-xv)/Math.abs(xv)<=(ctx.xcTol||0);
      let nx=null; for(let j=i+1;j<pts.length;j++){ if(!hard(pts[j][0],pts[j][1])){ nx=pts[j]; break; } }
      const persist=nx&&!isJump(e,v,nx[1]);
      if(!xok&&!persist){
        out.push({k,v,st:"SUSPECT",rule:"buoc-nhay",prev:prev[1],
          why:nx?`bước nhảy so với kỳ trước (${prev[1]} → ${v}) rồi quay lại ${nx[1]}, chưa được kiểm chứng`:`bước nhảy so với kỳ trước (${prev[1]} → ${v}), chờ kỳ sau hoặc nguồn cùng định nghĩa xác nhận`});
        continue;
      }
    }
    const m=man.get(k);
    if(m&&m.st==="CORRECTED"&&(m.v==null||same(m.v,v))) out.push({k,v,st:"CORRECTED",why:m.why,rule:m.rule||"sua",old:m.old,ev:m.ev||null});
    prev=[k,v];
  }
  return out;
}

/* ---------- áp dụng cho dữ liệu dùng để tính ---------- */
function index(Q,sts){
  const S=new Set(sts||BLOCK), I={};
  for(const p of (Q&&Q.pts)||[]) if(S.has(p.st)) (I[p.id]||(I[p.id]=new Set())).add(String(p.k));
  return I;
}
const drop=(pairs,ks)=>!ks||!Array.isArray(pairs)?pairs:pairs.filter(p=>!ks.has(String(p[0])));
/* a/mk.json {s:{mã:[[ngày, giá trị]]}} → bản đã bỏ điểm bị cách ly (mã hàng hóa: com.<mã>; chuỗi khác: mk.<mã>) */
function cleanMk(mk,Q,sts){
  if(!mk||!mk.s) return mk; const I=index(Q,sts), s={};
  for(const id of Object.keys(mk.s)) s[id]=drop(mk.s[id],I["com."+id]||I["mk."+id]);
  return Object.assign({},mk,{s});
}
/* macro.json → bản sao đã bỏ điểm bị cách ly (bảng NSO, tín dụng: để trống đúng ô bị cách ly, không điền số khác) */
function cleanMacro(M,Q,sts){
  if(!M) return M; const I=index(Q,sts); if(!Object.keys(I).length) return M;
  const C=JSON.parse(JSON.stringify(M));
  for(const k of Object.keys(C.com||{})) C.com[k]=drop(C.com[k],I["com."+k]);
  for(const k of Object.keys(C.fred||{})) C.fred[k]=drop(C.fred[k],I["fred."+k]);
  for(const g of ["imf","wb"]) for(const k of Object.keys(C[g]||{})){ const ks=I[g+"."+k]; if(ks) for(const y of ks) delete C[g][k][y]; }
  for(const r of C.nso||[]){ const per=periodNso(r.title); if(!per) continue; for(const f of Object.keys(r)) if(I["nso."+f]&&I["nso."+f].has(per)) r[f]=null; }
  for(const r of C.nsoIip||[]){ const per=periodIip(r.url); if(!per) continue; for(const f of ["mfg","power","mining"]) if(I["nsoIip."+f]&&I["nsoIip."+f].has(per)) r[f]=null; }
  if(Array.isArray(C.credit)&&I["sbv.credit"]) C.credit=C.credit.filter(x=>!I["sbv.credit"].has(periodCredit(x[0])));
  return C;
}
/* số điểm bị cách ly theo trạng thái (để hiển thị) */
function counts(Q){ const c={}; for(const p of (Q&&Q.pts)||[]) c[p.st]=(c[p.st]||0)+1; return c; }

const Q={POLICY,BLOCK,periodNso,periodIip,periodCredit,isJump,classify,index,cleanMk,cleanMacro,counts,same};
if(typeof module==="object"&&module.exports) module.exports=Q; else root.VSQuarantine=Q;
})(typeof self!=="undefined"?self:this);
