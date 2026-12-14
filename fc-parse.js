/* VietStride: đọc báo cáo phân tích của CTCK (văn bản do pdftotext tách từ PDF) và tính thay đổi dự phóng.
   Thuần, không đọc ghi tệp: dùng chung cho fc-run.js (GitHub Actions) và trình duyệt.
   - parse(meta, layout, plain, abstract): một bản ghi báo cáo.
       layout: văn bản "pdftotext -layout" (giữ nhãn và số trên cùng dòng, dùng cho ô thông tin trang đầu)
       plain:  văn bản "pdftotext" thường (đúng thứ tự đọc, dùng cho câu văn dự phóng)
       abstract: phần tóm tắt của tin (HTML đã bỏ thẻ), dự phòng khi PDF hỏng hoặc không tải được
   - revisions(records): so từng báo cáo với báo cáo trước đó của cùng CTCK, cùng mã: giá mục tiêu, khuyến nghị,
       dự phóng doanh thu, LNTT, LNST, EPS theo từng năm tài chính.
   Bảng số trong PDF bị pdftotext làm lệch dòng nên KHÔNG đọc bảng; chỉ lấy số từ câu văn có năm và đơn vị rõ ràng.
   Báo cáo không lấy được gì thì để trạng thái "ai" (chờ AI đọc khi có quyết định dùng mô hình). */
(function(root,factory){ const m=factory(); if(typeof module==="object"&&module.exports) module.exports=m; else root.VSFc=m; })(typeof self!=="undefined"?self:this,function(){
"use strict";
const VER="f3";
const MET={rev:"Doanh thu",pbt:"LNTT",np:"LNST",eps:"EPS"};
const RTS=[["kém khả quan",-1],["kém hiệu quả",-1],["mua mạnh",2],["tăng tỷ trọng",1],["giảm tỷ trọng",-1],["khả quan",1],["tích lũy",1],["vượt trội",1],["trung lập",0],["nắm giữ",0],["theo dõi",0],["phù hợp thị trường",0],["mua",2],["bán",-2]];
const RT_ALT=RTS.map(r=>r[0]).join("|");
const NUM="\\d{1,3}(?:\\.\\d{3})+|\\d+";
const L="\\p{L}";

const numVN=s=>{ s=String(s).trim(); if(!/^(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(s)) return NaN; return +s.replace(/\./g,"").replace(",","."); };
const price=s=>{ const v=numVN(s); return v>=1000&&v<=5e6?v/1000:null; };          // nghìn đồng, như giá trên trang
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
const norm=s=>String(s||"").replace(/\r/g,"").replace(/[   ]/g," ");

/* ---------- ô thông tin trang đầu ---------- */
const RX_TP=new RegExp("Giá mục tiêu(?!\\s*(?:trước|cũ|gần nhất|kỳ trước))[ \\t:]*(?:\\((?:VNĐ|VND|đồng)\\))?[ \\t:]*(?:VNĐ|VND)?[ \\t]*("+NUM+")(?![\\d,])","iu");
const RX_TPG=new RegExp(RX_TP.source+"(?=[ \\t]*(?:\\n|$)|[ \\t]{2})","giu");
const RX_TPP=new RegExp("(?:Giá mục tiêu (?:trước đó|cũ|gần nhất|kỳ trước)|Cập nhật gần nhất)[ \\t:]*(?:VNĐ|VND)?[ \\t]*("+NUM+")(?![\\d,])","iu");
const RX_PX=new RegExp("(?:Giá hiện tại|Giá thị trường|Thị giá|Giá đóng cửa)(?:\\s*\\([^)\\n]{0,14}\\))?[ \\t:]*(?:VNĐ|VND)?[ \\t]*("+NUM+")(?![\\d,])","iu");
/* "giá mục tiêu (1 năm) (tăng 15%) (cuối năm 2027) là 21.300 đồng": trong cùng một vế câu */
const RX_TP_TXT=new RegExp("giá mục tiêu(?:\\s+\\d\\s*năm)?(?:[^.;:\\d]{0,40}?[+-]?\\d+(?:,\\d+)?\\s?%)?(?:[^.;:\\d]{0,40}?20\\d\\d)?[^.;:\\d]{0,30}?("+NUM+")\\s*(?:đồng|VNĐ|VND)","iu");
const RX_RT_TXT=new RegExp("khuyến nghị\\s*:?\\s*(?:duy trì\\s+|nâng\\s+(?:lên\\s+)?|hạ\\s+(?:xuống\\s+)?|chuyển\\s+(?:sang\\s+)?)?(?:mức\\s+)?("+RT_ALT+")(?![\\p{L}])","iu");
const RX_RT_UP=/(?:^|[^\p{L}])(KÉM KHẢ QUAN|KHẢ QUAN|TĂNG TỶ TRỌNG|GIẢM TỶ TRỌNG|TRUNG LẬP|NẮM GIỮ|MUA MẠNH|MUA|BÁN|TÍCH LŨY|THEO DÕI)(?=\s*\(|\s*$)/mu;
const RX_RT_HEAD=new RegExp("\\([A-Z0-9]{3}\\)\\s{2,}("+RT_ALT+")\\s*$","imu");
const RX_EV=/\[\s*(thấp hơn|cao hơn|vượt|phù hợp(?: với)?|missed|beat|in ?line)(?: dự phóng| kỳ vọng)?\s*\]/i;

function rating(abs,plain1,lay1){
  let m=RX_RT_TXT.exec(abs)||RX_RT_TXT.exec(plain1);
  if(!m){ const lines=lay1.split("\n").filter(l=>!/^\s*(Triển vọng|Định giá|Phân tích kỹ thuật|Khuyến nghị cổ|Khuyến nghị\s+Định nghĩa)/i.test(l)).join("\n"); m=RX_RT_HEAD.exec(lines)||RX_RT_UP.exec(lines); }
  if(!m) return null;
  const w=m[1].toLowerCase(), r=RTS.find(x=>x[0]===w);
  return r?[cap(w),r[1]]:null;
}
function kindOf(title){
  const t=title.toLowerCase();
  if(/lần đầu|initiation|khởi tạo/.test(t)) return "init";
  if(/kqkd|kết quả kinh doanh|earning|flash/.test(t)) return "earn";
  if(/cập nhật|update/.test(t)) return "upd";
  if(/gặp|meeting|tham quan|site visit|ghi chép|đhđcđ|agm/.test(t)) return "note";
  return "other";
}

/* ---------- dự phóng trong câu văn ---------- */
const RX_VERB=/(dự phóng|dự báo|kỳ vọng|ước tính|dự kiến|forecast)/i;
const RX_SKIP=/(?:^|[^\p{L}\d])(Q[1-4]|[1-4]Q\d{2}|quý|[369]T\d{2}|[69]T|lũy kế|hoàn thành|kế hoạch|ban lãnh đạo|ĐHĐCĐ|cùng kỳ năm trước)(?![\p{L}])/iu;
const MET_RX=[
  ["pbt",/(?:^|[^\p{L}])(LNTT|LN trước thuế|lợi nhuận trước thuế)(?![\p{L}])/giu],
  ["np",/(?:^|[^\p{L}])(LNST(?: cốt lõi| sau lợi ích (?:CĐTS|cổ đông thiểu số)| của cổ đông công ty mẹ| CĐTS| công ty mẹ)?|LN ròng|LN sau thuế|lợi nhuận sau thuế|lợi nhuận ròng|LN)(?![\p{L}])(?!\s*(?:gộp|HĐ|hoạt động|trước|từ|tài chính|khác|mảng))/giu],
  ["rev",/(?:^|[^\p{L}])(doanh thu thuần|doanh thu|DTT|DT|tổng thu nhập hoạt động|TOI)(?=\s+(?:thuần|năm|dự|đạt|lần|trong|sẽ|tăng|giảm|và|cả|của|hợp nhất|ở mức)|\s*\d|\s*,)/giu],
  ["eps",/(?:^|[^\p{L}])(EPS)(?![\p{L}])/gu]
];
/* "X/Y tỷ" hoặc "X và Y tỷ": nhiều số chung một đơn vị */
const RX_AMT=new RegExp("("+NUM+")(?:,(\\d+))?((?:\\s*(?:\\/|và)\\s*(?:"+NUM+")(?:,\\d+)?)*)\\s*(nghìn tỷ đồng|nghìn tỷ|tỷ đồng|tỷ VND|tỷ|đồng\\/cp|đồng\\/cổ phiếu|đồng|VND\\/cp|VND)(?![\\p{L}])","giu");

function metricsIn(s){
  const out=[];
  for(const [m,rx] of MET_RX){ rx.lastIndex=0; let x; while((x=rx.exec(s))){ const at=x.index+x[0].indexOf(x[1]); out.push([m,at,at+x[1].length]); } }
  return out.sort((a,b)=>a[1]-b[1]);   // [chỉ tiêu, vị trí đầu, vị trí cuối], mọi lần nhắc
}
function amountsIn(s){
  const out=[]; RX_AMT.lastIndex=0; let x;
  while((x=RX_AMT.exec(s))){
    const unit=x[4].toLowerCase(), D=/^(đồng|vnd)/.test(unit)&&!/tỷ/.test(unit), k=/nghìn tỷ/.test(unit)?1000:1;
    const first=x[1]+(x[2]?","+x[2]:""), rest=x[3]?x[3].split(/\/|và/).map(t=>t.trim()).filter(Boolean):[];
    const vals=[first,...rest].map(numVN).map(v=>v*k);
    if(vals.some(v=>!isFinite(v)||v<=0)) continue;
    out.push({vals,D,at:x.index,end:x.index+x[0].length});
  }
  return out;
}
function yearsIn(s){
  const slash=[], singles=[]; let x;
  const rs=/(?<![\d\/])(20\d\d)\s*\/\s*(20\d\d|\d\d)(?:\s*\/\s*(20\d\d|\d\d))?(?![\d\/])/g;
  while((x=rs.exec(s))){ const y0=+x[1], ys=[y0]; for(const t of [x[2],x[3]]) if(t) ys.push(t.length===2?Math.floor(y0/100)*100+ +t:+t); if(ys.every((y,i)=>!i||y===ys[i-1]+1)) slash.push({ys,at:x.index}); }
  const rr=/(?<![\d\/])(20\d\d)[FE]?\s*[–-]\s*(20\d\d|\d\d)[FE]?(?![\d\/])/g;            // 2026-2027, 2026-27, 2026F-2027F
  while((x=rr.exec(s))){ const a=+x[1], b=x[2].length===2?Math.floor(a/100)*100+ +x[2]:+x[2]; if(b>a&&b-a<=4){ const ys=[]; for(let y=a;y<=b;y++) ys.push(y); slash.push({ys,at:x.index,range:1}); } }
  const r1=/(?:năm|FY|cả năm|trong)\s+(20\d\d)(?![\d\/–-])|(?<![\d\/])(20\d\d)[FE](?![\p{L}\d])/giu;
  while((x=r1.exec(s))) singles.push({y:+(x[1]||x[2]),at:x.index,end:x.index+x[0].length});
  return {slash,singles};
}
function sentences(page){
  return page.replace(/\s*\n\s*/g," ").split(/[➢•▪●■]|(?<=[.!?;])\s+(?=[\p{Lu}])/u).map(t=>t.trim()).filter(t=>t.length>20);
}
/* trả về [[m,y,v,trang]] */
function forecasts(plain,ry){
  const out=[], have=new Set(), pages=plain.split("\f");
  pages.forEach((pg,pi)=>{ for(const s of sentences(pg)){
    if(!RX_VERB.test(s)||RX_SKIP.test(s)) continue;
    const M0=metricsIn(s); if(!M0.length) continue;
    const A0=amountsIn(s), Y0=yearsIn(s); if(!A0.length) continue;
    const put=(m,y,v)=>{ if(y<ry-1||y>ry+4) return; if(m==="eps"?(v<100||v>1e5):v<=0) return; const k=m+"|"+y; if(have.has(k)) return; have.add(k); out.push([m,y,Math.round(v*100)/100,pi+1]); };
    /* chia câu thành đoạn theo chỉ tiêu: số tiền thuộc chỉ tiêu nhắc gần nhất phía trước; "DT và LN ..." gộp thành một đoạn hai chỉ tiêu */
    const segs=[];
    M0.forEach(([m,at,end],i)=>{ const to=i+1<M0.length?M0[i+1][1]:s.length; segs.push({Ms:[m],at,end,to}); });
    for(let i=segs.length-2;i>=0;i--){ const a=segs[i], b=segs[i+1];
      if(!A0.some(x=>x.at>=a.at&&x.at<a.to)&&/^\s*(và|\/|,|&|cũng như)?\s*$/i.test(s.slice(a.end,b.at))){ b.Ms=[...new Set([...a.Ms,...b.Ms])]; b.at=a.at; segs.splice(i,1); } }
    for(const sg of segs){
    /* chỉ nhận số đứng ngay sau động từ giá trị ("đạt", "lên", "là", "khoảng"...) hoặc nối tiếp số trước bằng "và", dấu phẩy;
       loại số của danh từ khác, ví dụ "không còn thu nhập bất thường hơn 240 tỷ trong 2025" */
    const A=[]; let prev=sg.at;
    for(const x of A0.filter(x=>x.at>=sg.at&&x.at<sg.to)){
      const gap=s.slice(prev,x.at), bare=gap.replace(/\([^)]*\)/g," ").replace(/(?:năm|trong|cả năm)?\s*20\d\d(?:\/\d{2})?/g," ").replace(/[+-]?\d+(?:,\d+)?\s?%\s*(?:svck|yoy)?/gi," ");
      if(/(đạt|lên|xuống|là|còn|khoảng|ở mức|mức|tương ứng|lần lượt|:)\s*(khoảng|gần|hơn|trên|xấp xỉ)?\s*$/i.test(gap)||(A.length&&/^[\s,;]*(và)?[\s,;]*$/i.test(bare))){ A.push(x); prev=x.end; }
    }
    if(!A.length) continue;
    const yy=yearsIn(s.slice(sg.at,sg.to)), Y=yy.slash.length||yy.singles.length?{slash:yy.slash,singles:yy.singles.map(y=>({...y,at:y.at+sg.at,end:y.end+sg.at}))}:Y0;
    for(const eps of [false,true]){
      const Ms=sg.Ms.filter(m=>(m==="eps")===eps), G=A.filter(a=>a.D===eps);
      if(!Ms.length||!G.length) continue;
      const multi=G.filter(g=>g.vals.length>1), single=G.filter(g=>g.vals.length===1);
      const sl=Y.slash[0];
      if(sl&&multi.length&&multi.every(g=>g.vals.length===sl.ys.length)){
        if(Ms.length===multi.length) multi.forEach((g,i)=>g.vals.forEach((v,j)=>put(Ms[i],sl.ys[j],v)));
        else if(Ms.length===1&&multi.length===1) multi[0].vals.forEach((v,j)=>put(Ms[0],sl.ys[j],v));
        continue;
      }
      /* "doanh thu và LNST 2027 lần lượt đạt X và Y tỷ đồng": mỗi chỉ tiêu một số, cùng một năm */
      if(multi.length===1&&!single.length&&Ms.length>1&&Ms.length===multi[0].vals.length){
        const yb=[...new Set([...s.slice(sg.at,multi[0].at).matchAll(/(?<![\d\/–-]\s?)(20\d\d)[FE]?(?![\d\/–-])/g)].map(x=>+x[1]))];
        if(yb.length===1){ multi[0].vals.forEach((v,i)=>put(Ms[i],yb[0],v)); continue; }
      }
      if(multi.length||Ms.length!==1) continue;                      // nhiều chỉ tiêu mà không ghép được: bỏ, chờ AI
      const m=Ms[0];
      /* một số: ưu tiên năm nằm giữa chỉ tiêu và số ("LN ròng 2026 dự kiến đạt X", "LNST năm 2026 ... lên X") */
      if(single.length===1){
        const mid=[...s.slice(sg.at,single[0].at).matchAll(/(?<![\d\/–-]\s?)(20\d\d)(?![\d\/–-])/g)].pop();
        if(mid){ put(m,+mid[1],single[0].vals[0]); continue; }
      }
      /* "X tỷ đồng năm 2026, Y tỷ đồng năm 2027" */
      const near=single.map(g=>Y.singles.find(y=>y.at>=g.end&&y.at-g.end<=12));
      if(near.every(Boolean)&&new Set(near.map(y=>y.y)).size===near.length){ single.forEach((g,i)=>put(m,near[i].y,g.vals[0])); continue; }
      /* năm mở đầu câu, ngay trước chỉ tiêu: "Năm 2027, chúng tôi dự phóng LNST đạt X" (năm nhắc sau số thường là năm so sánh) */
      if(single.length===1){
        const lead=[...s.slice(Math.max(0,sg.at-60),sg.at).matchAll(/(?:năm|FY)\s+(20\d\d)(?![\d\/–-])|(?<![\d\/–-])(20\d\d)[FE](?![\p{L}\d])/giu)].pop();
        if(lead){ put(m,+(lead[1]||lead[2]),single[0].vals[0]); continue; }
      }
      /* "lần lượt đạt X và Y tỷ đồng trong năm 2026/27" hoặc "năm 2026 ... lên X tỷ đồng" */
      const ys=sl?sl.ys:[...new Set(Y.singles.map(y=>y.y))];
      if(ys.length===single.length) single.forEach((g,i)=>put(m,ys[i],g.vals[0]));
    }
    }
  }});
  return out;
}
function assumptions(plain){
  const t=plain.replace(/\s+/g," "), o={};
  let m=/WACC[^.;\d]{0,30}?\(?(?:từ\s*)?\d{1,2}(?:,\d+)?\s?%\s*(?:lên|xuống|thành)\s*(\d{1,2}(?:,\d+)?)\s?%/i.exec(t)||/WACC[^\d%]{0,40}?(\d{1,2}(?:,\d+)?)\s?%/i.exec(t); if(m) o.wacc=numVN(m[1]);
  m=/P\/E mục tiêu[^\d]{0,25}?(\d{1,2}(?:,\d+)?)\s?(?:x|lần)/i.exec(t); if(m) o.pe=numVN(m[1]);
  m=/P\/B mục tiêu[^\d]{0,25}?(\d{1,2}(?:,\d+)?)\s?(?:x|lần)/i.exec(t); if(m) o.pb=numVN(m[1]);
  m=/tăng trưởng (?:dài hạn|vĩnh viễn)[^\d]{0,30}?(\d(?:,\d+)?)\s?%/i.exec(t); if(m) o.g=numVN(m[1]);
  const mth=[...new Set((t.match(/\b(DCF|FCFE|FCFF|RI|SOTP|RNAV|NAV|EV\/EBITDA|P\/E|P\/B|DDM)\b/g)||[]))].slice(0,4); if(mth.length) o.mth=mth;
  const sx=t.split(/(?<=[.;])\s+/).filter(s=>/giả định/i.test(s)&&/\d/.test(s)&&s.length<=220).slice(0,2).map(s=>s.length>140?s.slice(0,139)+"…":s);
  if(sx.length) o.tx=sx;
  return o;
}

/* meta: {id,code,br,d,t (tiêu đề),u}; tùy chọn tp (giá mục tiêu, nghìn đồng) và rt (tên khuyến nghị) lấy từ trang danh sách của CTCK,
   chỉ dùng khi PDF và phần tóm tắt không có */
function parse(meta,layout,plain,abstract){
  layout=norm(layout); plain=norm(plain); abstract=norm(abstract);
  const lay1=layout.split("\f").slice(0,1).join("\n"), plain1=plain.split("\f")[0]||"";
  const ry=+String(meta.d).slice(0,4);
  const r={id:meta.id,c:meta.code,br:meta.br,d:meta.d,t:meta.t,k:kindOf(meta.t||""),u:meta.u,pv:VER};
  let m;
  /* ô thông tin: số đứng cuối dòng hoặc trước khoảng trắng dài; bỏ câu văn như "giá mục tiêu 1 năm lên ..." */
  r.tp=null; for(const x of lay1.matchAll(RX_TPG)){ const v=price(x[1]); if(v!=null){ r.tp=v; break; } }
  if(r.tp==null) r.tp=(m=RX_TP_TXT.exec(abstract)||RX_TP_TXT.exec(plain.replace(/\s+/g," ")))?price(m[1]):null;
  r.tpp=(m=RX_TPP.exec(lay1))?price(m[1]):null;
  r.px=(m=RX_PX.exec(lay1))?price(m[1]):null;
  if(r.tp==null&&meta.tp>0) r.tp=meta.tp;
  let rt=rating(abstract,plain1,lay1);
  if(!rt&&meta.rt){ const w=String(meta.rt).toLowerCase().trim(), x=RTS.find(q=>q[0]===w); if(x) rt=[cap(w),x[1]]; }
  r.rt=rt?rt[0]:null; r.rs=rt?rt[1]:null;
  m=RX_EV.exec((meta.t||"")+" "+plain1.slice(0,1500));
  r.ev=m?(/thấp|missed/i.test(m[1])?-1:/cao|vượt|beat/i.test(m[1])?1:0):null;
  r.fc=plain?forecasts(plain,ry):[];
  r.as=plain?assumptions(plain):{};
  if(r.tp&&r.px&&(r.tp/r.px>5||r.tp/r.px<.2)) r.tp=null;         // số đọc nhầm
  r.st=r.tp!=null||r.fc.length||r.rt||r.ev!=null?"ok":r.k==="note"?"note":"ai";
  return r;
}

/* ---------- Earnings Revision Engine ---------- */
const PRI=["np","pbt","eps","rev"];
/* vf(rec,m,y,v) → [nhãn, lý do] (fc-verify.js): "v" đã xác minh, "u" chưa xác minh, "x" lỗi. Không truyền: mọi số là "u".
   Mỗi thay đổi trong e.ch có nhãn ở vị trí 7 ("v" khi cả hai số đã xác minh). Số lỗi không dùng làm mốc so sánh, ghi riêng ở e.xs.
   Hướng chung và e.m chỉ dựa vào thay đổi đã xác minh: số chưa xác minh không được dùng để tính điểm hay tín hiệu. */
function revisions(records,vf){
  const S=vf||(()=>["u",""]);
  const by={};
  for(const r of records) if(r&&r.c&&r.st!=="err") (by[r.c+"|"+r.br]=by[r.c+"|"+r.br]||[]).push(r);
  const ev=[];
  for(const k in by){
    const L=by[k].sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:String(a.id).localeCompare(String(b.id)));
    let pt=null, pr=null; const pf={};   // giá mục tiêu, khuyến nghị, dự phóng từng năm: giá trị gần nhất trước đó
    for(const r of L){
      const e={c:r.c,br:r.br,d:r.d,id:r.id,u:r.u,k:r.k,t:r.t,rt:r.rt,tp:r.tp,ch:[]};
      const base=r.tpp!=null?r.tpp:pt?pt.v:null;
      if(r.tp!=null&&base!=null&&base>0){ e.tp0=base; e.tpc=Math.round((r.tp/base-1)*1e4)/1e4; if(r.tpp==null) e.d0=pt.d; }
      if(pr&&r.rs!=null&&pr.rs!==r.rs){ e.rt0=pr.rt; e.rtc=Math.sign(r.rs-pr.rs); }
      const cur=[];
      for(const [m,y,v,pg] of r.fc||[]){
        const [s,why]=S(r,m,y,v);
        if(s==="x"){ (e.xs=e.xs||[]).push([m,y,v,why]); continue; }
        cur.push([m,y,v,s]);
        const o=pf[m+"|"+y]; if(o&&o.v>0&&Date.parse(r.d)-Date.parse(o.d)<=400*864e5) e.ch.push([m,y,o.v,v,Math.round((v/o.v-1)*1e4)/1e4,pg,o.d,o.s==="v"&&s==="v"?"v":"u"]);
      }
      if(r.ev!=null) e.ev=r.ev;
      if(r.tp!=null) pt={v:r.tp,d:r.d}; if(r.rs!=null) pr={rs:r.rs,rt:r.rt}; for(const [m,y,v,s] of cur) pf[m+"|"+y]={v,d:r.d,s};
      /* hướng: ưu tiên dự phóng lợi nhuận năm nay và năm sau (chỉ số đã xác minh), rồi giá mục tiêu, khuyến nghị, kết quả so với dự phóng */
      const ry=+r.d.slice(0,4), key=e.ch.filter(c=>c[7]==="v"&&c[1]>=ry&&c[1]<=ry+1).sort((a,b)=>PRI.indexOf(a[0])-PRI.indexOf(b[0])||a[1]-b[1]);
      /* hướng chung: dự phóng lợi nhuận, rồi giá mục tiêu, khuyến nghị, dự phóng doanh thu, KQKD so với dự phóng.
         e.by ghi hướng dựa vào đâu ("np:2026", "tp", "rt", "rev:2026", "ev") để trang ghi rõ, không để người đọc tưởng mũi tên nói về giá mục tiêu */
      const prof=key.find(c=>c[0]!=="rev"), rv=key.find(c=>c[0]==="rev"), main=prof||rv, big=c=>c&&Math.abs(c[4])>=.03;
      if(big(prof)){ e.dir=Math.sign(prof[4]); e.by=prof[0]+":"+prof[1]; }
      else if(e.tpc!=null&&Math.abs(e.tpc)>=.05){ e.dir=Math.sign(e.tpc); e.by="tp"; }
      else if(e.rtc){ e.dir=e.rtc; e.by="rt"; }
      else if(big(rv)){ e.dir=Math.sign(rv[4]); e.by="rev:"+rv[1]; }
      else if(e.ev){ e.dir=e.ev; e.by="ev"; }
      else { e.dir=0; e.by=""; }
      if(main) e.m=main;
      if(e.ch.length||e.tpc!=null||e.rtc||e.ev!=null||e.xs) ev.push(e);
    }
  }
  return ev.sort((a,b)=>a.d<b.d?1:a.d>b.d?-1:0);
}
/* số lần nâng, hạ của từng mã trong n ngày tính đến asOf */
function breadth(events,asOf,days=90){
  const from=new Date(Date.parse(asOf)-days*864e5).toISOString().slice(0,10), s={};
  for(const e of events){ if(e.d<from||e.d>asOf||!e.dir) continue; const o=s[e.c]=s[e.c]||{u:0,d:0,br:new Set()}; if(e.dir>0) o.u++; else o.d++; o.br.add(e.br); }
  for(const c in s) s[c].br=s[c].br.size;
  return s;
}
const vn=(x,d=1)=>String(Math.round(x*10**d)/10**d).replace(".",",");
function describe(e){
  const w=[];
  if(e.m){ const [m,y,o,n,c]=e.m; w.push((c>=0?"nâng":"hạ")+" dự phóng "+MET[m]+" "+y+" "+vn(Math.abs(c)*100,0)+"% ("+(m==="eps"?Math.round(o).toLocaleString("vi-VN")+" → "+Math.round(n).toLocaleString("vi-VN")+" đồng":Math.round(o).toLocaleString("vi-VN")+" → "+Math.round(n).toLocaleString("vi-VN")+" tỷ")+")"); }
  if(e.tpc!=null&&Math.abs(e.tpc)>=.005) w.push((e.tpc>0?"nâng":"hạ")+" giá mục tiêu "+vn(Math.abs(e.tpc)*100,0)+"% ("+vn(e.tp0)+" → "+vn(e.tp)+")");
  if(e.rtc) w.push((e.rtc>0?"nâng":"hạ")+" khuyến nghị "+(e.rt0||"")+" → "+e.rt);
  if(e.ev!=null) w.push(e.ev<0?"KQKD thấp hơn dự phóng":e.ev>0?"KQKD cao hơn dự phóng":"KQKD phù hợp dự phóng");
  return w.join(", ");
}

return {VER,MET,RTS,numVN,parse,forecasts,rating,kindOf,assumptions,revisions,breadth,describe};
});
