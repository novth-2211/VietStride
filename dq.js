/* Bộ máy chất lượng dữ liệu (Data Quality Engine, Giai đoạn 2A, mở rộng 2B). Chạy trong pages.yml sau fetch-data.ps1 và archive.ps1,
   TRƯỚC run-signals.js (để tín hiệu dùng danh sách cách ly mới nhất) và check-data.js.
   Đọc: data/macro.json, data/universe.json, data/a/{manifest,mk,xc,quarantine}.json, data/a/p (seen), data/a/disc, sources.json (Source Registry),
        quarantine-manual.json (cách ly, sửa số đã xác minh với nguồn gốc).
   Ghi (vào kho data/a, được archive.ps1 chép lại ở lần chạy sau vì có trong manifest.files):
     a/quarantine.json: Data Quarantine Engine (2B): các điểm INVALID / SUSPECT / CORRECTED của từng chuỗi (kể cả toàn bộ lịch sử a/mk),
                        kỳ MISSING, trạng thái STALE; điểm đã hết bị cách ly chuyển sang "resolved". run-signals.js, app.js đọc tệp này
                        để bỏ điểm INVALID, SUSPECT khỏi chấm điểm và tín hiệu (quarantine.js). Dữ liệu gốc không bị sửa.
     a/dq/report.json : với từng chuỗi: nguồn gốc, độ mới theo lịch công bố, kiểm tra hợp lệ (trên dữ liệu đã cách ly), đối chiếu nguồn,
                        điểm chất lượng 0–100 theo 5 chiều tách riêng (chính xác, độ mới, độ phủ, độ ổn định, tốc độ) kèm cỡ mẫu,
                        tỷ lệ dữ liệu dùng được; độ phủ theo từng nguồn; độ trễ; thống kê kho theo thời điểm.
     a/dq/state.json  : bộ nhớ giữa các lần chạy (30 lần chạy gần nhất của từng máy chủ, lần tải thành công của từng chuỗi)
     a/pit/macro.json : kho theo thời điểm: s[chuỗi][kỳ] = [[giá trị, thời điểm hệ thống thấy], ...] (giữ định dạng 2A);
                        m[chuỗi][kỳ] = [[nguồn, lý do], ...] song song từng phiên bản (2B): nap-lui | moi | nguon-sua | doi-nguon | chua-chot | loi-bo-doc
     a/rev/<năm>.json : thêm các lần số vĩ mô thay đổi, cột cuối là lý do
   Bốn mốc thời gian (2B): kỳ dữ liệu (khóa của kho), thời điểm nguồn công bố (pub, CHỈ khi nguồn cung cấp; nguồn chỉ có ngày thì
   chỉ ghi ngày), thời điểm tiếp nhận (at), thời điểm sẵn có để dùng (= at: số chỉ được coi là đã biết từ lúc hệ thống thấy nó,
   kể cả lịch sử nạp lùi, nên truy vấn theo thời điểm pitAsOf không dùng được lịch sử vừa nạp cho các thời điểm trong quá khứ).
   Điểm chất lượng dữ liệu độc lập với điểm cổ phiếu: model.js, signals.js không đọc các tệp này.
   DQ_MODE=copy (lần chạy chỉ đổi giao diện): không đổi gì. Thử: DATA_DIR=thư mục, VS_NOW=thời điểm giả lập. */
"use strict";
const fs=require("fs"), path=require("path");
const {isTradingDay}=require("./market-brief.js");
const Q=require("./quarantine.js");
const {periodNso,periodIip,periodCredit}=Q;
const DAY=864e5, HOUR=36e5;
const pad=n=>String(n).padStart(2,"0");
const isoDay=ms=>new Date(ms).toISOString().slice(0,10);
const atStr=ms=>{ const d=new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}Z`; };
const vnDay=ms=>isoDay(ms+7*HOUR);
const vnHM=ms=>{ const d=new Date(ms+7*HOUR); return d.getUTCHours()*60+d.getUTCMinutes(); };
const num=v=>typeof v==="number"&&isFinite(v);
const r2=v=>v==null?null:Math.round(v*100)/100;

/* thời điểm: "yyyy-MM-dd HH:mmZ" (kho), ISO có hoặc không múi giờ (không múi giờ coi là UTC), "yyyy-MM-dd", "dd/MM/yyyy" (NHNN) */
function parseAt(s){
  if(s==null||s==="") return null; s=String(s).trim();
  let m=s.match(/^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)(:\d\d)?(\.\d+)?(Z|[+-]\d\d:\d\d)?$/);
  if(m){ const t=Date.parse(m[1]+"T"+m[2]+(m[3]||":00")+(m[5]||"Z")); return isNaN(t)?null:t; }
  m=s.match(/^(\d{4}-\d\d-\d\d)$/); if(m) return Date.parse(m[1]+"T00:00:00Z");
  m=s.match(/^(\d\d)\/(\d\d)\/(\d{4})$/); if(m) return Date.parse(`${m[3]}-${m[2]}-${m[1]}T00:00:00Z`);
  return null;
}
const isBday=(iso,vn)=>vn?isTradingDay(iso):(d=>d>=1&&d<=5)(new Date(iso+"T00:00:00Z").getUTCDay());
const addDays=(iso,n)=>isoDay(Date.parse(iso+"T00:00:00Z")+n*DAY);
/* số ngày làm việc nằm giữa a và b (không tính a, b) */
function bdaysBetween(a,b,vn){ let n=0; for(let d=addDays(a,1);d<b;d=addDays(d,1)) if(isBday(d,vn)) n++; return n; }
function addBdays(a,n,vn){ let d=a,k=0; while(k<n){ d=addDays(d,1); if(isBday(d,vn)) k++; } return d; }


const monthEnd=per=>{ const [y,m]=per.split("-").map(Number); return Date.UTC(y,m,0); };
const nextMonth=per=>{ let [y,m]=per.split("-").map(Number); m++; if(m>12){ m=1; y++; } return `${y}-${pad(m)}`; };

/* ---------- Freshness Engine: độ mới theo tần suất công bố ----------
   trạng thái: ok (còn mới) | cho (đến hạn kỳ mới, đang chờ nguồn công bố) | cu (quá hạn) | thieu (không có số) | ? (chưa xác định kỳ)
   staleAt: thời điểm sẽ thành quá hạn nếu chưa có số mới (để trang tự so với giờ hiện tại) */
function freshness(rule,x,now){
  const out=(st,staleAt,due,why)=>({st,staleAt:staleAt==null?null:new Date(staleAt).toISOString(),due:due==null?null:new Date(due).toISOString(),why});
  const today=vnDay(now);
  if(rule.t==="eod"){
    if(!x.last) return out("thieu",null,null,"chưa có bảng giá");
    const after=isTradingDay(today)&&vnHM(now)>=15*60+15;
    const need=after?today:(()=>{ let d=addDays(today,-1); while(!isTradingDay(d)) d=addDays(d,-1); return d; })();
    let nx=addDays(x.last,1); while(!isTradingDay(nx)) nx=addDays(nx,1);
    const sa=Date.parse(nx+"T08:15:00Z");
    if(x.last<need) return out("cu",sa,null,`phiên cuối ${x.last}, cần ${need}`);
    if(after&&x.eod!==today) return out("cu",sa,null,`chưa qua cổng cuối ngày ${today}`);
    return out("ok",sa,null,`phiên cuối ${x.last}`);
  }
  if(rule.t==="poll"){
    if(!x.has) return out("thieu",null,null,"không có số");
    if(!x.okAt) return out("?",null,null,"chưa có lần tải thành công được ghi nhận");
    const sa=x.okAt+(rule.n+1)*DAY;
    return out(now>=sa?"cu":"ok",sa,null,`tải thành công lần cuối ${atStr(x.okAt)} (nguồn không có lịch công bố cố định; cũ sau ${rule.n} ngày)`);
  }
  if(!x.has) return out("thieu",null,null,"không có số");
  if(rule.t==="bday"){
    if(!x.last) return out("?",null,null,"không có ngày dữ liệu");
    const miss=bdaysBetween(x.last,today,rule.vn), sa=Date.parse(addDays(addBdays(x.last,rule.n+1,rule.vn),1)+"T00:00:00Z");
    return out(miss>rule.n?"cu":miss===rule.n?"cho":"ok",sa,null,`số liệu đến ${x.last}, thiếu ${miss} ngày làm việc (cho phép ${rule.n})`);
  }
  if(rule.t==="days"){
    if(!x.last) return out("?",null,null,"không có ngày dữ liệu");
    const age=Math.floor((Date.parse(today+"T00:00:00Z")-Date.parse(x.last+"T00:00:00Z"))/DAY), sa=Date.parse(addDays(x.last,rule.n+1)+"T00:00:00Z");
    return out(age>rule.n?"cu":"ok",sa,null,`số liệu đến ${x.last} (${age} ngày, cho phép ${rule.n})`);
  }
  if(!x.per) return out("?",null,null,"không xác định được kỳ dữ liệu từ nguồn");
  if(rule.t==="month"||rule.t==="quarter"){
    let nxt=nextMonth(x.per); if(rule.t==="quarter"){ nxt=nextMonth(nextMonth(nxt)); }
    const due=Date.parse(nextMonth(nxt)+"-"+pad(rule.due)+"T00:00:00Z"), sa=due+(rule.grace+1)*DAY;
    return out(now>=sa?"cu":now>=due?"cho":"ok",sa,due,`kỳ ${x.per}; kỳ ${nxt} dự kiến công bố ngày ${rule.due} tháng sau${rule.t==="quarter"?" quý":""}, cho phép thêm ${rule.grace} ngày`);
  }
  if(rule.t==="nextlag"){
    const sa=monthEnd(nextMonth(x.per))+(rule.n+1)*DAY;
    return out(now>=sa?"cu":"ok",sa,null,`kỳ ${x.per}; cũ khi đã qua cuối kỳ ${nextMonth(x.per)} ${rule.n} ngày mà chưa có số`);
  }
  return out("?",null,null,"quy tắc không hỗ trợ: "+rule.t);
}

/* ---------- Data Validation ---------- */
function validate(e,pts,now){
  const errs=[],warns=[]; if(!pts||!pts.length) return {ok:false,errs:["không có số"],warns};
  const seen=new Set(); let prevK=null, nf=0, out=0, jumps=0, fut=0, dup=0, ord=0;
  const lim=vnDay(now+DAY), curM=vnDay(now).slice(0,7);
  for(const [k,v] of pts){
    if(seen.has(k)) dup++; seen.add(k);
    if(prevK!=null&&k<prevK) ord++; prevK=k;
    if(k.length===10&&k>lim) fut++;
    if(k.length===7&&k>curM) fut++;
    if(!num(v)){ nf++; continue; }
    if((e.min!=null&&v<e.min)||(e.max!=null&&v>e.max)) out++;
  }
  const tail=pts.slice(-30).filter(p=>num(p[1]));
  for(let i=1;i<tail.length;i++){ const a=tail[i-1][1], b=tail[i][1];
    if((e.jump!=null&&a!==0&&Math.abs(b-a)/Math.abs(a)>e.jump)||(e.jumpAbs!=null&&Math.abs(b-a)>e.jumpAbs)) jumps++; }
  if(nf) errs.push(`${nf} giá trị không phải số`);
  if(out) errs.push(`${out} giá trị ngoài khoảng hợp lệ [${e.min}, ${e.max}]`);
  if(fut) errs.push(`${fut} kỳ/ngày ở tương lai`);
  if(dup) errs.push(`${dup} kỳ trùng`);
  if(ord) errs.push(`${ord} chỗ ngày không tăng dần`);
  if(jumps) warns.push(`${jumps} bước nhảy vượt ngưỡng (${e.jump!=null?Math.round(e.jump*100)+"%":e.jumpAbs+" điểm"}) trong 30 kỳ gần nhất`);
  return {ok:!errs.length,errs,warns};
}

/* ---------- Cross-source Validation ---------- */
const med=a=>{ if(!a.length) return null; const s=[...a].sort((x,y)=>x-y), h=s.length>>1; return s.length%2?s[h]:(s[h-1]+s[h])/2; };
const pct=(a,p)=>{ if(!a.length) return null; const s=[...a].sort((x,y)=>x-y); return s[Math.min(s.length-1,Math.max(0,Math.ceil(p*s.length)-1))]; };
function weeklyMean(daily,d){ const lo=addDays(d,-7); const v=daily.filter(p=>p[0]>lo&&p[0]<=d&&num(p[1])).map(p=>p[1]); return v.length?v.reduce((s,x)=>s+x,0)/v.length:null; }
function xcheck(def,ctx,now){
  const res=(st,extra)=>Object.assign({id:def.id,name:def.name,series:def.series,def:def.def||"khac",st,tol:def.rel!=null?def.rel:def.abs,unit:def.rel!=null?"tương đối":"tuyệt đối"},extra||{});
  const lo=isoDay(now-30*DAY); let diffs=[];
  if(def.a.f==="mk"||def.a.f==="xc"){
    const A=new Map((((ctx[def.a.f]||{}).s||{})[def.a.k]||[]).filter(p=>p[0]>=lo&&num(p[1])));
    const B=(((ctx[def.b.f]||{}).s||{})[def.b.k]||[]).filter(p=>p[0]>=lo&&num(p[1])&&A.has(p[0])).slice(-10);
    diffs=B.map(p=>{ const a=A.get(p[0]); return def.rel!=null?Math.abs(a-p[1])/Math.abs(p[1]):Math.abs(a-p[1]); });
  } else if(def.a.f==="fred"){
    const src=(ctx.macro.fsrc||{})[def.a.k]||"FRED";
    if(def.same&&src===def.same) return res("mot-nguon",{note:`chuỗi chính đang lấy từ nguồn thay thế ${src}, trùng nguồn đối chiếu: chưa đối chiếu được`});
    const A=((ctx.macro.fred||{})[def.a.k]||[]).filter(p=>p[0]>=isoDay(now-60*DAY)&&num(p[1])).slice(-6);
    const daily=((ctx.mk||{}).s||{})[def.b.k]||[];
    for(const [d,v] of A){ const b=weeklyMean(daily,d); if(b!=null) diffs.push(Math.abs(v-b)); }
  } else if(def.a.f==="wb"){
    const A=((ctx.macro.wb||{})[def.a.k])||{}, B=((ctx.macro.imf||{})[def.b.k])||{}, yMax=new Date(now).getUTCFullYear()-1;
    for(const y of Object.keys(A)) if(+y<=yMax&&num(A[y])&&num(B[y])) diffs.push(Math.abs(A[y]-B[y]));
  } else if(def.a.f==="fomc"){
    // quyết định FOMC gần nhất và biên mục tiêu NY Fed công bố kèm EFFR cho ngày sau quyết định: cùng định nghĩa
    const F=[...(ctx.macro.fomc||[])].sort((a,b)=>a[0]<b[0]?1:-1), T=ctx.macro.nyTarget, last=F[0];
    if(last&&T&&num(T.hi)&&String(T.d)>=last[0]) diffs=[Math.abs(last[2]-T.hi),Math.abs(last[1]-T.lo)];
  }
  if(!diffs.length) return res("thieu",{note:"không có đủ số của cả hai nguồn để đối chiếu"});
  const m=med(diffs), mx=Math.max(...diffs), tol=def.rel!=null?def.rel:def.abs;
  return res(m>tol?"lech":"khop",{n:diffs.length,med:def.rel!=null?r2(m*100):r2(m),max:def.rel!=null?r2(mx*100):r2(mx),tolShow:def.rel!=null?r2(tol*100)+"%":tol});
}


/* ---------- trích chuỗi từ macro.json ---------- */
function extract(macro,mk){
  const S={}, ss=macro.sstale||{}, st=macro.stale||{}, src=macro.src||{};
  const put=(id,o)=>{ S[id]=o; };
  const okSrc=k=>/^ok/.test(src[k]||"");
  for(const [k,a] of Object.entries(macro.com||{})){ const d=((mk&&mk.s&&mk.s[k])||[]); const last=d.length?d[d.length-1][0]:(a.length?a[a.length-1][0]:null);
    put("com."+k,{pts:a.map(p=>[String(p[0]),p[1]]),last,stale:ss["com."+k]||null,src:"VNDirect",daily:d.map(p=>[String(p[0]),p[1]])}); }
  const F=macro.fred||{}, fs_=macro.fsrc||{};
  for(const k of ["DFF","DGS2","DGS10","DTWEXBGS"]) if(F[k]) put("fred."+k,{pts:F[k].map(p=>[String(p[0]),p[1]]),stale:ss["fred."+k]||null,src:fs_[k]||"FRED",pit:true});
  // 2B: DXY (ICE, 6 đồng tiền) là chỉ tiêu khác chỉ số USD rộng của Fed: chuỗi riêng, không thay thế cho nhau
  if(F.DXY) put("usd.DXY",{pts:F.DXY.map(p=>[String(p[0]),p[1]]),stale:ss["fred.DXY"]||null,src:fs_.DXY||"Yahoo Finance",pit:true});
  if(Array.isArray(macro.fomc)&&macro.fomc.length){
    const rows=[...macro.fomc].filter(r=>Array.isArray(r)&&r[0]).sort((a,b)=>a[0]<b[0]?-1:1), pubs={};
    for(const r of rows) pubs[r[0]]=r[0];          // Fed chỉ ghi ngày quyết định: thời điểm công bố chỉ có ngày, không tự thêm giờ
    put("fomc.target",{pts:rows.map(r=>[String(r[0]),r[2]]),stale:ss.fomc||(okSrc("fomc")?null:"?"),src:"Fed (FOMC)",pubs,pit:true,
      extra:{lo:rows.length?rows[rows.length-1][1]:null}});
  }
  for(const [g,grp] of [["imf",macro.imf],["wb",macro.wb]]) for(const [k,o] of Object.entries(grp||{})){
    const pts=Object.keys(o).sort().map(y=>[y,o[y]]);
    const pub=g==="wb"?(macro.wbPub&&macro.wbPub[k]?macro.wbPub[k]:null):(macro.imfPub||null);
    put(g+"."+k,{pts,stale:ss[g+"."+k]||null,src:g==="imf"?"IMF (WEO)":"World Bank",pubAt:pub,pit:true}); }
  const nsoStale=st.nso||(okSrc("nso")?null:"?"), iipStale=st.nsoIip||(okSrc("nsoIip")?null:"?");
  const rows=(macro.nso||[]).map(r=>({r,per:periodNso(r.title)})).filter(x=>x.per).sort((a,b)=>a.per<b.per?-1:1);
  const latestNso=rows.length?rows[rows.length-1].per:null;
  const miss=(rs,f)=>rs.filter(({r,per})=>!num(r[f])&&!(f==="gdp"&&!/-(03|06|09|12)$/.test(per))).map(x=>x.per);
  for(const f of ["cpi","core","coreM","iip","retail","exp","imp","pubinv","fdi","fish","freight","tourist","gdp"]){
    const pts=[], pub={}; for(const {r,per} of rows) if(num(r[f])&&!pts.some(p=>p[0]===per)){ pts.push([per,r[f]]); if(r.pub) pub[per]=r.pub; }
    if(macro.nso&&(f!=="coreM"||pts.length||macro.nsoParser)) put("nso."+f,{pts,stale:nsoStale,src:"Cục Thống kê",pubs:pub,latest:f==="coreM"?null:latestNso,pit:true,
      perUnknown:(macro.nso||[]).length-rows.length,parser:macro.nsoParser||null,pgrp:"nso",missing:f==="coreM"?[]:miss(rows,f)});
  }
  const irows=(macro.nsoIip||[]).map(r=>({r,per:periodIip(r.url)})).filter(x=>x.per).sort((a,b)=>a.per<b.per?-1:1);
  const latestIip=irows.length?irows[irows.length-1].per:null;
  for(const f of ["mfg","power","mining"]){
    const pts=[], pub={}; for(const {r,per} of irows) if(num(r[f])&&!pts.some(p=>p[0]===per)){ pts.push([per,r[f]]); if(r.pub) pub[per]=r.pub; }
    if(macro.nsoIip) put("nsoIip."+f,{pts,stale:iipStale,src:"Cục Thống kê",pubs:pub,latest:latestIip,pit:true,perUnknown:(macro.nsoIip||[]).length-irows.length,
      parser:macro.nsoParser||null,pgrp:"nso",missing:miss(irows,f)});
  }
  if(macro.credit){ const pts=[]; let unk=0; for(const [l,v] of macro.credit){ const p=periodCredit(l); if(p) pts.push([p,v]); else unk++; }
    put("sbv.credit",{pts,stale:st.sbvCredit||(okSrc("sbvCredit")?null:"?"),src:"NHNN",pit:true,perUnknown:unk}); }
  const IB=macro.sbv&&macro.sbv.ib;
  if(IB&&IB.d&&IB.r){ for(const [id,key] of [["ON","Qua đêm"],["1W","1 Tuần"],["1M","1 Tháng"],["3M","3 Tháng"]]) if(num(IB.r[key]))
      put("sbv.ib."+id,{pts:[[IB.d,IB.r[key]]],last:IB.d,stale:ss["sbv.ib"]||(okSrc("sbvIb")?null:"?"),src:"NHNN",pit:true}); }
  else if(macro.interbank){ const t=parseAt(macro.interbank.d), per=t!=null?isoDay(t):null;
    for(const [id,key] of [["ON","Qua đêm"],["1W","1 Tuần"],["1M","1 Tháng"],["3M","3 Tháng"]]) if(num(macro.interbank[key]))
      put("sbv.ib."+id,{pts:per?[[per,macro.interbank[key]]]:[],last:per,stale:st.sbvRate||(okSrc("sbvRate")?null:"?"),src:"NHNN",pit:true,perUnknown:per?0:1}); }
  /* 2B: NHNN (tỷ giá trung tâm, thị trường mở, tín phiếu, lãi suất điều hành, M2) và Vietcombank; lịch sử theo ngày do fetch-data.ps1 tích lũy */
  const H=macro.sbvHist||{}, B=macro.sbv||{};
  const ser=(id,pairs,o)=>{ const pts=(pairs||[]).filter(p=>p&&p[0]&&num(p[1])).map(p=>[String(p[0]),p[1]]).sort((a,b)=>a[0]<b[0]?-1:1); put(id,Object.assign({pts,pit:true,src:"NHNN"},o)); };
  if(H.central||B.central) ser("sbv.central",H.central||(B.central?[[B.central.d,B.central.v]]:[]),{stale:ss["sbv.central"]||(okSrc("sbvCentral")?null:"?"),
    pubs:Object.fromEntries((H.centralPub||[]).filter(p=>p&&p[1]).map(p=>[p[0],p[1]]))});
  if(H.omo||B.omo){ const o=H.omo||(B.omo?[[B.omo.d,B.omo.total,null]]:[]);
    ser("sbv.omo.inj",o.map(r=>[r[0],r[1]]),{stale:ss["sbv.omo"]||(okSrc("sbvOmo")?null:"?")});
    ser("sbv.omo.rate",o.map(r=>[r[0],r[2]]),{stale:ss["sbv.omo"]||(okSrc("sbvOmo")?null:"?")}); }
  if(B.bills) ser("sbv.bills",num(B.bills.vol)?[[B.bills.auction,B.bills.vol]]:[],{stale:ss["sbv.bills"]||(okSrc("sbvBills")?null:"?"),
    note:num(B.bills.vol)?null:"NHNN không công bố khối lượng của đợt gần nhất ("+(B.bills.auction||"?")+")"});
  if(B.policy) ser("sbv.policy.refi",num(B.policy.refi)?[[B.policy.d||"?",B.policy.refi]]:[],{stale:ss["sbv.policy"]||(okSrc("sbvPolicy")?null:"?"),perUnknown:B.policy.d?0:1});
  if(B.m2&&B.m2.labels){ const k=Object.keys(B.m2.series||{})[0], v=k?B.m2.series[k]:[], pts=[]; let unk=0;
    B.m2.labels.forEach((l,i)=>{ const p=periodCredit(l); if(p&&num(v[i])) pts.push([p,v[i]]); else unk++; });
    put("sbv.m2",{pts,pit:true,src:"NHNN",stale:ss["sbv.m2"]||(okSrc("sbvM2")?null:"?"),perUnknown:unk}); }
  if(macro.vcbHist||macro.vcb) ser("vcb.usd",macro.vcbHist||[[macro.vcb.d,macro.vcb.sell]],{src:"Vietcombank",stale:ss["vcb.usd"]||(okSrc("vcb")?null:"?")});
  return S;
}

/* ---------- Point-in-Time Storage và Revision History cho chuỗi vĩ mô ----------
   Giữ định dạng 2A của s (mảng [giá trị, thời điểm thấy]) để các bản cũ, kiểm thử cũ đọc được; m song song ghi [nguồn, lý do].
   Lý do: nap-lui (lần nạp đầu của chuỗi hoặc kỳ cũ hơn kỳ đã có: lịch sử, không phải số mới công bố), moi (kỳ mới),
   nguon-sua (nguồn sửa số), doi-nguon (số khác vì đổi sang nguồn thay thế), chua-chot (nến/phiên chưa chốt), loi-bo-doc (sửa lỗi bộ đọc của hệ thống). */
const same=Q.same;
const WHY={"nap-lui":"nạp lùi lịch sử","moi":"kỳ mới","nguon-sua":"nguồn sửa số","doi-nguon":"đổi nguồn","chua-chot":"phiên chưa chốt","loi-bo-doc":"sửa lỗi bộ đọc"};
function pitMeta(pit,fix){
  pit.m=pit.m||{};
  for(const [id,P] of Object.entries(pit.s||{})){ const M=pit.m[id]||(pit.m[id]={}), since=parseAt((pit.since||{})[id]);
    for(const [per,V] of Object.entries(P)){ const A=M[per]||(M[per]=[]);
      for(let i=A.length;i<V.length;i++){ const t=parseAt(V[i][1]); A.push([null,i===0?(since!=null&&t!=null&&t<=since+HOUR?"nap-lui":"moi"):"nguon-sua"]); } } }
  for(const f of fix||[]){ const A=pit.m[f.id]&&pit.m[f.id][f.k]; if(A) for(const i of (f.i==null?A.map((_,j)=>j):[].concat(f.i))) if(A[i]) A[i][1]=f.why; }
  return pit;
}
function pitUpdate(pit,S,at,opt){
  opt=opt||{};
  pit=pit||{v:1,since:{},s:{},pub:{}}; pit.since=pit.since||{}; pit.s=pit.s||{}; pit.pub=pit.pub||{}; pit.parser=pit.parser||{};
  pitMeta(pit,opt.fix);
  const man=new Map(((opt.manual&&opt.manual.pts)||[]).filter(m=>m.rule&&m.st==="CORRECTED").map(m=>[m.id+"|"+m.k,m.rule]));
  const rev=[]; let added=0; const parserSeen={};
  for(const [id,x] of Object.entries(S)){
    if(!x.pit||x.stale||!x.pts.length) continue;        // chỉ ghi số vừa tải được ở lần này, không ghi lại số cũ đang giữ
    const first=!pit.s[id]; const P=pit.s[id]||(pit.s[id]={}), M=pit.m[id]||(pit.m[id]={}); if(first) pit.since[id]=at;
    // bộ đọc đổi phiên bản (kho 2A chưa ghi phiên bản = bộ đọc cũ): số khác đi ở lần chạy này là do sửa bộ đọc, không phải nguồn sửa
    const parserChanged=!!(x.parser&&x.pgrp&&!first&&pit.parser[x.pgrp]!==x.parser);
    if(x.parser&&x.pgrp) parserSeen[x.pgrp]=x.parser;
    const known=Object.keys(P).sort(), lastKnown=known.length?known[known.length-1]:null;
    for(const [per,v] of x.pts){
      const V=P[per];
      if(!V){ P[per]=[[v,at]]; M[per]=[[x.src||null,first?"nap-lui":(lastKnown&&per<lastKnown)?(parserChanged?"loi-bo-doc":"nap-lui"):"moi"]]; added++;
        const pb=(x.pubs&&x.pubs[per])||(x.pubAt&&per===x.pts[x.pts.length-1][0]?x.pubAt:null); if(pb){ (pit.pub[id]||(pit.pub[id]={}))[per]=pb; } }
      else if(!same(V[V.length-1][0],v)){
        const A=M[per]||(M[per]=V.map(()=>[null,"moi"])), prevSrc=A.length?A[A.length-1][0]:null;
        const why=man.get(id+"|"+per)||(parserChanged?"loi-bo-doc":(prevSrc&&x.src&&prevSrc!==x.src?"doi-nguon":"nguon-sua"));
        rev.push([at,"vi-mo-pit",id,"v",per,V[V.length-1][0],v,why]); V.push([v,at]); A.push([x.src||null,why]); added++; }
    }
  }
  Object.assign(pit.parser,parserSeen);
  return {pit,rev,added};
}
const pitStats=pit=>{ let series=0,points=0,periods=0; for(const P of Object.values((pit&&pit.s)||{})){ series++; for(const V of Object.values(P)){ periods++; points+=V.length; } } return {series,periods,points}; };
/* giá trị của chuỗi mà hệ thống ĐÃ BIẾT tại thời điểm asOf (theo thời điểm thấy, không theo kỳ): {kỳ: giá trị} */
function pitAsOf(pit,id,asOf){
  const P=(pit&&pit.s&&pit.s[id])||{}, t=typeof asOf==="number"?asOf:parseAt(asOf), out={};
  for(const [per,V] of Object.entries(P)){ let v; for(const [x,at] of V){ const a=parseAt(at); if(a!=null&&a<=t) v=x; } if(v!==undefined) out[per]=v; }
  return out;
}
/* Ba cách xem kho theo thời điểm, không lẫn nhau:
   - pitAsOf(pit,id,t): KHẢ DỤNG THẬT tại t. Đúng số hệ thống đã có lúc đó, kể cả số sau này mới biết là sai (vd CPI 12/2025 = 70,37 trước ngày
     sửa bộ đọc). Đây là cách duy nhất được dùng khi dựng lại quá khứ để kiểm định.
   - pitClean(pit,id,QF): ĐÃ LÀM SẠCH HỒI TỐ. Phiên bản mới nhất của từng kỳ, bỏ kỳ đang bị cách ly (INVALID, SUSPECT). Có thông tin của
     tương lai (bản sửa về sau), chỉ dùng để xem lịch sử đúng, không dùng cho kiểm định.
   - pitVersions(pit,id,kỳ,QF): từng phiên bản kèm thời điểm thấy, nguồn, lý do, và đánh giá hiện nay (hop-le, so-cu-da-sua, cach-ly-INVALID,
     cach-ly-SUSPECT), để biết tại một thời điểm hệ thống đã dùng số mà nay biết là sai hay không. */
function pitClean(pit,id,QF){
  const P=(pit&&pit.s&&pit.s[id])||{}, blk=Q.index(QF)[id], out={};
  for(const [per,V] of Object.entries(P)){ if(blk&&blk.has(String(per))) continue; if(V.length) out[per]=V[V.length-1][0]; }
  return out;
}
function pitVersions(pit,id,per,QF,manual){
  const V=(pit&&pit.s&&pit.s[id]&&pit.s[id][per])||[], M=(pit&&pit.m&&pit.m[id]&&pit.m[id][per])||[];
  const qs=((QF&&QF.pts)||[]).concat((manual&&manual.pts)||[]).filter(p=>p.id===id&&String(p.k)===String(per));
  return V.map(([v,at],i)=>{ let now="hop-le";
    for(const q of qs){
      if(q.st==="CORRECTED"&&num(q.old)&&same(q.old,v)) now="so-cu-da-sua";
      else if(Q.BLOCK.includes(q.st)&&(q.v==null||same(q.v,v))) now="cach-ly-"+q.st; }
    return {v,at,src:(M[i]||[])[0]||null,why:(M[i]||[])[1]||null,latest:i===V.length-1,now}; });
}
/* chống ghi đè theo định danh bản ghi (chuỗi, kỳ, phiên bản), không chỉ theo tổng số điểm */
function pitCompare(oldPit,newPit){
  const E=[]; if(!oldPit||!oldPit.s) return E;
  for(const [id,P] of Object.entries(oldPit.s)){ const N=newPit&&newPit.s&&newPit.s[id];
    if(!N){ E.push(`mất chuỗi ${id}`); continue; }
    for(const [per,V] of Object.entries(P)){ const W=N[per];
      if(!W){ E.push(`mất kỳ ${id} ${per}`); continue; }
      if(W.length<V.length){ E.push(`giảm phiên bản ${id} ${per}: ${W.length} < ${V.length}`); continue; }
      for(let i=0;i<V.length;i++) if(!same(V[i][0],W[i][0])||V[i][1]!==W[i][1]){ E.push(`phiên bản ${i+1} của ${id} ${per} bị sửa`); break; } } }
  return E;
}
/* ---------- Latency Monitor ---------- */
const stat=(a,unit)=>a.length?{n:a.length,med:r2(med(a)),p95:r2(pct(a,.95)),unit}:{n:0,unit};
function perEnd(per){ if(/^\d{4}-\d\d-\d\d$/.test(per)) return Date.parse(per+"T00:00:00Z")+DAY; if(/^\d{4}-\d\d$/.test(per)) return monthEnd(per)+DAY; if(/^\d{4}$/.test(per)) return Date.UTC(+per+1,0,1); return null; }
function latency(inp,now){
  const L={}, bf=(inp.man&&inp.man.backfill)||{};
  const px=[]; const sh=inp.pshard;
  if(sh&&sh.seen){ const bp=parseAt(bf.prices); for(const d of Object.keys(sh.seen).sort().slice(-40)){ const s=parseAt(sh.seen[d]); if(s==null||(bp!=null&&s<=bp+HOUR)) continue; const h=(s-Date.parse(d+"T08:00:00Z"))/HOUR; if(h>=0) px.push(h); } }
  L.px=Object.assign(stat(px,"giờ"),{what:"giá cuối ngày: thời điểm hệ thống ghi nhận phiên − 15:00 giờ VN"});
  const dz=[], bd=parseAt(bf.disc), lo=now-30*DAY;
  for(const f of inp.disc||[]) for(const r of (f&&f.r)||[]){ const s=parseAt(r[8]), p=Date.parse(`${r[3]}T${String(r[4]||"00:00:00").slice(0,8).padEnd(8,":00")}+07:00`);
    if(s==null||isNaN(p)||p<lo||(bd!=null&&s<=bd+HOUR)) continue; const m=(s-p)/60000; if(m>=0) dz.push(m); }
  L.disc=Object.assign(stat(dz,"phút"),{what:"công bố thông tin: thời điểm hệ thống ghi nhận − giờ công bố (mục tiêu Giai đoạn 2C: 1–5 phút)"});
  const mz=[]; const ms=(inp.mk&&inp.mk.seen)||{};
  for(const k of Object.keys(ms)) for(const d of Object.keys(ms[k])){ if(d<isoDay(lo)) continue; const s=parseAt(ms[k][d]); if(s!=null) mz.push((s-Date.parse(d+"T00:00:00Z"))/HOUR); }
  L.mk=Object.assign(stat(mz,"giờ"),{what:"hàng hóa, tỷ giá theo ngày: thời điểm ghi nhận − 0 giờ UTC của ngày dữ liệu"});
  const dl=[], pl=[], pit=inp.pitNew||{};
  for(const [id,P] of Object.entries(pit.s||{})){ const since=parseAt((pit.since||{})[id]);
    for(const [per,V] of Object.entries(P)){ const s=parseAt(V[0][1]); if(s==null||since==null||s<=since+HOUR) continue;
      const w=(((pit.m||{})[id]||{})[per]||[])[0]; if(w&&w[1]!=="moi") continue;     // kỳ điền lại do sửa bộ đọc, nạp lùi: không phải độ trễ công bố
      const e=perEnd(per); if(e!=null) dl.push((s-e)/DAY); const pb=parseAt(((pit.pub||{})[id]||{})[per]); if(pb!=null&&s>=pb) pl.push((s-pb)/HOUR); } }
  L.macroData=Object.assign(stat(dl,"ngày"),{what:"vĩ mô: thời điểm hệ thống thấy kỳ mới − cuối kỳ (không tính lần nạp đầu)"});
  L.macroPub=Object.assign(stat(pl,"giờ"),{what:"vĩ mô: thời điểm hệ thống thấy − thời điểm nguồn công bố (chỉ chuỗi nguồn có giờ công bố)"});
  return L;
}


/* ---------- Data Quarantine Engine (2B) ----------
   Phân loại mọi chuỗi trong Registry, gồm toàn bộ lịch sử theo ngày ở a/mk (hàng hóa, tỷ giá), theo quarantine.js.
   Danh sách cách ly giữ "since" (lần đầu bị cách ly) qua các lần chạy; điểm không còn bị cách ly chuyển sang resolved. */
function quarantine(REG,S,mk,manual,prevQ,now){
  const lim=vnDay(now+DAY), limM=vnDay(now).slice(0,7), at=atStr(now), man={};
  for(const m of (manual&&manual.pts)||[]) (man[m.id]||(man[m.id]=[])).push(m);
  const pts=[], series={};
  for(const e of REG.series){
    const x=S[e.id]; if(!x) continue;
    const lists=[x.pts||[]]; if(x.daily&&x.daily.length) lists.push(x.daily);
    const got=new Map();
    for(const L of lists) for(const p of Q.classify(e,L,{manual:man[e.id],lim,limM})){ const key=p.k+"|"+p.st; if(!got.has(key)) got.set(key,Object.assign({id:e.id},p)); }
    const list=[...got.values()]; pts.push(...list);
    const c={}; for(const p of list) c[p.st]=(c[p.st]||0)+1;
    if(list.length||(x.missing&&x.missing.length)) series[e.id]=Object.assign(c,{missing:x.missing&&x.missing.length?x.missing:undefined});
  }
  const pk=p=>p.id+"|"+p.k+"|"+p.st, prev=new Map(((prevQ&&prevQ.pts)||[]).map(p=>[pk(p),p]));
  for(const p of pts){ const o=prev.get(pk(p)); p.since=o&&o.since?o.since:at; }
  const cur=new Set(pts.map(pk)), resolved=((prevQ&&prevQ.resolved)||[]).slice(-300);
  for(const p of (prevQ&&prevQ.pts)||[]) if(!cur.has(pk(p))) resolved.push({id:p.id,k:p.k,st:p.st,v:p.v,since:p.since,until:at,
    why:p.st==="SUSPECT"?"đã được kiểm chứng (kỳ sau xác nhận mức mới) hoặc không còn trong dữ liệu":"không còn trong dữ liệu đang dùng"});
  const Qo={v:1,at,policy:Q.POLICY,block:Q.BLOCK,series,pts,resolved,filled:(manual&&manual.filled)||[],
    note:"Điểm INVALID, SUSPECT không được dùng cho chấm điểm, tín hiệu, định giá, dự phóng, kiểm định (quarantine.js). Dữ liệu gốc giữ nguyên để kiểm toán. Không điền số thay thế."};
  return Qo;
}

/* ---------- Data Quality Score (0–100), độc lập với điểm cổ phiếu ----------
   2B: 5 chiều tách riêng, mỗi chiều 0–1 kèm cỡ mẫu n; chiều không đo được (n = 0) thì không tính và chia lại trọng số.
     chính xác 30: dữ liệu dùng được (không bị cách ly), lỗi kiểm tra hợp lệ, đối chiếu nguồn CÙNG định nghĩa (khác định nghĩa không tính)
     độ mới 30   : theo lịch công bố
     độ phủ 20   : số kỳ có số / số kỳ đáng lẽ có (12 kỳ gần nhất theo tần suất)
     ổn định 10  : tỷ lệ lần tải thành công của máy chủ, ước lượng Bayes (thành công + 1) / (số lần + 2): 1–2 lần thành công không thành 100%
     tốc độ 10   : thời điểm hệ thống thấy − thời điểm nguồn công bố (chỉ chuỗi nguồn có thời điểm công bố) */
const W={acc:30,fresh:30,cov:20,stab:10,speed:10};
const FRESH_V={ok:1,cho:.8,"?":.4,cu:0,thieu:0};
function coverage(e,pts,now){
  const have=new Set((pts||[]).map(p=>String(p[0])));
  if(!have.size) return {v:0,n:0,have:0};
  const t=e.fresh.t, keys=[...have].sort(), last=keys[keys.length-1];
  let exp=[];
  if(t==="month"||t==="nextlag"){ if(!/^\d{4}-\d\d$/.test(last)) return {v:null,n:0}; let p=last; for(let i=0;i<12;i++){ exp.push(p); const [y,m]=p.split("-").map(Number); p=m===1?`${y-1}-12`:`${y}-${pad(m-1)}`; } exp=exp.filter(p=>p>=keys[0]); }
  else if(t==="quarter"){ if(!/^\d{4}-\d\d$/.test(last)) return {v:null,n:0}; let [y,m]=last.split("-").map(Number); for(let i=0;i<8;i++){ exp.push(`${y}-${pad(m)}`); m-=3; if(m<1){ m+=12; y--; } } exp=exp.filter(p=>p>=keys[0]); }
  else if(t==="bday"){ if(!/^\d{4}-\d\d-\d\d$/.test(last)) return {v:null,n:0}; let d=last; while(exp.length<20&&d>=keys[0]){ if(isBday(d,e.fresh.vn)) exp.push(d); d=addDays(d,-1); } }
  else if(t==="days"){ if(!/^\d{4}-\d\d-\d\d$/.test(last)) return {v:null,n:0}; const step=e.id.startsWith("fomc")?null:7; if(!step) return {v:1,n:1,have:1};
    // chuỗi tuần: mỗi tuần (7 ngày) trong 12 tuần gần nhất phải có ít nhất một điểm
    let n=0,h=0; for(let i=0;i<12;i++){ const hi=addDays(last,-7*i), lo=addDays(hi,-7); if(lo<addDays(keys[0],-1)) break; n++; if(keys.some(k=>k>lo&&k<=hi)) h++; } return {v:n?h/n:null,n,have:h}; }
  else return {v:1,n:1,have:1};
  const h=exp.filter(p=>have.has(p)).length; return {v:exp.length?h/exp.length:null,n:exp.length,have:h};
}
function score(r){
  if(r.fresh.st==="thieu") return 0;
  let s=0,w=0; for(const [k,wt] of Object.entries(W)){ const d=r.dim&&r.dim[k]; if(d&&d.v!=null&&(d.n==null||d.n>0)){ s+=wt*d.v; w+=wt; } }
  return w?Math.round(100*s/w):0;
}

/* ---------- ghép toàn bộ ---------- */
function build(inp,now){
  const REG=inp.reg, at=atStr(now), macro=inp.macro||{}, state=inp.state||{v:1,hosts:{},series:{}};
  state.hosts=state.hosts||{}; state.series=state.series||{};
  const S=extract(macro,inp.mk), mAt=parseAt(macro.updated);
  /* độ tin cậy máy chủ: ghi 1 kết quả mỗi lần macro.json được tải mới */
  const newRun=!!(inp.macro&&macro.updated&&state.lastMacro!==macro.updated);
  if(newRun){
    const H=macro.health||{};
    for(const h of Object.keys(H)){ const o=H[h], ok=o.fail===0&&parseAt(o.ok)!=null&&parseAt(o.ok)>=mAt-120000;
      state.hosts[h]=((state.hosts[h]||"")+(ok?"1":"0")).slice(-30); }
    state.hosts["api-finfo.vndirect.com.vn"]=((state.hosts["api-finfo.vndirect.com.vn"]||"")+(/^ok/.test((macro.src||{}).vnd||"")?"1":"0")).slice(-30);
    state.lastMacro=macro.updated;
  }
  const runs=h=>state.hosts[h]||"", okN=h=>[...runs(h)].filter(c=>c==="1").length;
  const up=h=>{ const r=runs(h); return r.length?okN(h)/r.length:null; };
  /* cách ly trước, mọi bước sau (hợp lệ, đối chiếu, điểm) dùng dữ liệu đã bỏ điểm INVALID, SUSPECT */
  const QR=quarantine(REG,S,inp.mk,inp.manual,inp.qPrev,now), QI=Q.index(QR);
  const clean=(id,pts)=>{ const ks=QI[id]; return ks?(pts||[]).filter(p=>!ks.has(String(p[0]))):(pts||[]); };
  /* kho theo thời điểm: ghi cả số bị cách ly (giữ bằng chứng), lý do ghi ở m */
  const P=pitUpdate(inp.pit?JSON.parse(JSON.stringify(inp.pit)):null,S,at,{manual:inp.manual,fix:inp.manual&&inp.manual.pitWhy});
  /* đối chiếu trên dữ liệu đã cách ly */
  const ctx={macro:Q.cleanMacro(macro,QR),mk:Q.cleanMk(inp.mk,QR),xc:inp.xc}, XS={};
  for(const d of REG.xs||[]){ try{ XS[d.series]=xcheck(d,ctx,now); }catch(e){ XS[d.series]={id:d.id,name:d.name,series:d.series,def:d.def||"khac",st:"thieu",note:"lỗi: "+e.message}; } }
  const H=macro.health||{};
  /* từng chuỗi */
  const out={};
  for(const e of REG.series){
    try{
      let x;
      if(e.id==="px.eod"){
        const u=inp.uni, last=u&&u.dates&&u.dates.length?isoDay(u.dates[u.dates.length-1]*1000):null;
        x={has:!!last,last,eod:inp.man&&inp.man.eod,pts:[],src:"VNDirect"};
      } else if(e.id==="disc"){
        const last=inp.man&&inp.man.discLast||null; x={has:!!last,last,pts:[],src:"VNDirect",pubAt:null};
      } else x=S[e.id]||{pts:[],src:e.src};
      const raw=x.pts||[], cp=clean(e.id,raw), cd=x.daily?clean(e.id,x.daily):null;
      const has=x.has!=null?x.has:!!cp.length;
      const fresh_=!has?false:(e.id==="px.eod"||e.id==="disc"?true:!x.stale);
      const st0=state.series[e.id]||{}; if(fresh_&&mAt!=null&&e.id!=="px.eod"&&e.id!=="disc") st0.okAt=atStr(mAt);
      if(e.id==="px.eod"||e.id==="disc") st0.okAt=inp.man&&inp.man.updated?String(inp.man.updated):st0.okAt;
      // ổn định của chính chuỗi: mỗi lần tải mới ghi 1 nếu có số dùng được (từ nguồn chính hay nguồn thay thế cùng định nghĩa), 0 nếu không
      if(newRun) st0.runs=((st0.runs||"")+(fresh_?"1":"0")).slice(-30);
      state.series[e.id]=st0;
      const lastP=cp.length?cp[cp.length-1][0]:null;
      const per=lastP&&/^\d{4}-\d\d$/.test(lastP)?lastP:null;
      const last=(cd&&cd.length?cd[cd.length-1][0]:null)||(lastP&&lastP.length===10?lastP:null)||(x.daily?null:x.last)||null;
      const fr=freshness(e.fresh,{has,last,per,okAt:parseAt(st0.okAt),eod:x.eod},now);
      const val=e.id==="px.eod"||e.id==="disc"?{ok:true,errs:[],warns:[],note:"kiểm tra ở check-data.js (Giai đoạn 1)"}:validate(e,cp,now);
      if(x.latest&&per!==x.latest&&has&&!(e.id==="nso.gdp"&&!/-(03|06|09|12)$/.test(x.latest))) val.warns.push(`kỳ mới nhất ${x.latest}: không đọc được số từ báo cáo`);
      if(x.perUnknown) val.warns.push(`${x.perUnknown} bản ghi không xác định được kỳ (không đưa vào chuỗi)`);
      const qs=QR.series[e.id]||{}, nq=(qs.INVALID||0)+(qs.SUSPECT||0);
      if(nq) val.q=`${nq} điểm bị cách ly (${["INVALID","SUSPECT"].filter(k=>qs[k]).map(k=>k+" "+qs[k]).join(", ")}), không dùng để tính`;
      const pitS=(P.pit.s||{})[e.id], firstSeen=pitS&&lastP&&pitS[lastP]?pitS[lastP][0][1]:null;
      const pubAt=x.pubAt||(x.pubs&&lastP&&x.pubs[lastP])||null;
      const prov={src:x.src||e.src,regSrc:e.src,host:e.host,alt:e.alt||null,per:per||(lastP&&lastP.length===4?lastP:null),last,okAt:st0.okAt||null,firstSeen,pubAt,pubNeeded:!!e.pub&&e.id!=="disc",
        staleSince:x.stale&&x.stale!=="?"?x.stale:null,usingOld:!!x.stale,note:x.note||null,pit:e.pit||null};
      /* 5 chiều */
      const xs=XS[e.id]||null, xsSame=xs&&xs.def==="cung"&&(xs.st==="khop"||xs.st==="lech")?xs:null;
      const win=raw.slice(-30), blockedWin=win.filter(p=>QI[e.id]&&QI[e.id].has(String(p[0]))).length;
      const latestBlocked=raw.length&&QI[e.id]&&QI[e.id].has(String(raw[raw.length-1][0]));
      let acc=val.errs.length?0:1-0.05*Math.min(2,val.warns.filter(w=>/bước nhảy/.test(w)).length);
      if(win.length) acc*=1-blockedWin/win.length; if(latestBlocked) acc=0;
      if(xsSame) acc*=xsSame.st==="khop"?1:0.3; else acc*=0.85;     // chưa đối chiếu được với nguồn cùng định nghĩa: chưa xác minh
      const usable=win.length?(win.length-blockedWin)/win.length:null;
      const cov=e.id==="px.eod"||e.id==="disc"?{v:has?1:0,n:1,have:has?1:0}:coverage(e,cd&&cd.length?cd:cp,now);
      const sr=st0.runs||"", sok=[...sr].filter(c=>c==="1").length;
      const stab={v:(sok+1)/(sr.length+2),n:sr.length,ok:sok,hostUp:up(e.host)};
      // tốc độ: chỉ kỳ mới thật (lý do "moi"), không tính kỳ nạp lùi hay kỳ điền lại do sửa bộ đọc
      const pitM=(P.pit.m||{})[e.id]||{};
      const lat=[]; if(pitS) for(const [pp,V] of Object.entries(pitS)){ const pb=parseAt(((P.pit.pub||{})[e.id]||{})[pp]), s=parseAt(V[0][1]), since=parseAt((P.pit.since||{})[e.id]);
        if(pitM[pp]&&pitM[pp][0]&&pitM[pp][0][1]!=="moi") continue;
        if(pb!=null&&s!=null&&since!=null&&s>since+HOUR&&s>=pb) lat.push((s-pb)/HOUR); }
      const lm=lat.length?med(lat):null;
      const speed={v:lm==null?null:lm<=24?1:lm<=72?.6:lm<=168?.3:.1,n:lat.length,medH:lm==null?null:r2(lm)};
      const dim={acc:{v:r2(acc),n:win.length,xs:xsSame?xsSame.st:(xs?"khác định nghĩa: "+xs.st:"chưa có")},fresh:{v:FRESH_V[fr.st]??0,n:1,st:fr.st},cov,stab,speed};
      const r={id:e.id,grp:e.grp,name:e.name,fresh:fr,val,xs,prov,hostUp:up(e.host),n:raw.length,nUsable:cp.length,usable:usable==null?null:r2(usable),dim,
        q:Object.keys(qs).length?qs:null};
      r.score=score(r); out[e.id]=r;
    }catch(err){ out[e.id]={id:e.id,grp:e.grp,name:e.name,error:err.message,score:0,fresh:{st:"thieu"},val:{ok:false,errs:[err.message],warns:[]}}; }
  }
  const groups={}; for(const r of Object.values(out)){ const g=groups[r.grp]||(groups[r.grp]={name:REG.groups[r.grp]||r.grp,n:0,sum:0,fresh:{}}); g.n++; g.sum+=r.score; g.fresh[r.fresh.st]=(g.fresh[r.fresh.st]||0)+1; }
  for(const g of Object.values(groups)){ g.score=Math.round(g.sum/g.n); delete g.sum; }
  const all=Object.values(out), cnt={}; for(const r of all) cnt[r.fresh.st]=(cnt[r.fresh.st]||0)+1;
  const onTime=r=>r.fresh.st==="ok"||r.fresh.st==="cho", usableNow=r=>onTime(r)&&!(r.dim&&r.dim.acc&&r.dim.acc.v===0);
  const xsc={}; for(const v of Object.values(XS)) xsc[(v.def==="cung"?"":"tham khảo ")+v.st]=(xsc[(v.def==="cung"?"":"tham khảo ")+v.st]||0)+1;
  /* độ phủ theo từng nguồn (máy chủ): có số, đúng hạn, dùng được, trạng thái truy cập và nguyên nhân */
  const hosts={}; for(const h of Object.keys(REG.hosts)){ const o=H[h]||{}, u=up(h), ser=all.filter(r=>(REG.series.find(s=>s.id===r.id)||{}).host===h);
    const status=!ser.length&&!o.ok&&!o.fail?"không dùng":o.nextTry&&parseAt(o.nextTry)>now?`tạm dừng tới ${o.nextTry}`:o.fail?"lỗi ở lần chạy gần nhất":"hoạt động";
    hosts[h]={name:REG.hosts[h].name,free:REG.hosts[h].free,runs:runs(h).length,ok:okN(h),uptime:u==null?null:r2(u),stab:r2((okN(h)+1)/(runs(h).length+2)),score:u==null?null:Math.round(100*u),
      fail:o.fail||0,kind:o.kind||"",cls:o.cls||"",until:o.until||"",nextTry:o.nextTry||o.until||"",lastOk:o.ok||"",err:o.err||"",status,
      series:ser.length,has:ser.filter(r=>r.fresh.st!=="thieu").length,onTime:ser.filter(onTime).length,usable:ser.filter(usableNow).length}; }
  const ps=pitStats(P.pit), why={}; for(const M of Object.values(P.pit.m||{})) for(const A of Object.values(M)) for(const a of A) why[a[1]]=(why[a[1]]||0)+1;
  const nOn=all.filter(onTime).length, nUse=all.filter(usableNow).length;
  const report={v:2,at,macroAt:macro.updated||null,
    overall:{score:all.length?Math.round(all.reduce((s,r)=>s+r.score,0)/all.length):0,n:all.length,fresh:cnt,xs:xsc,
      onTime:{n:nOn,of:all.length,share:all.length?r2(nOn/all.length):null,target:0.95},usable:{n:nUse,of:all.length,share:all.length?r2(nUse/all.length):null},
      quarantine:Q.counts(QR)},
    groups,series:out,xs:XS,hosts,latency:latency(Object.assign({},inp,{pitNew:P.pit}),now),
    pit:Object.assign(ps,{added:P.added,rev:P.rev.length,recentRev:P.rev.slice(-20),why}),
    note:"Điểm chất lượng dữ liệu (0–100) gồm 5 chiều tách riêng: chính xác 30, độ mới 30, độ phủ 20, ổn định 10, tốc độ 10; chiều chưa đo được thì không tính. Mỗi chiều có cỡ mẫu n. Độc lập với điểm cổ phiếu."};
  return {report,pit:P.pit,rev:P.rev,state,quarantine:QR};
}

/* ---------- chạy ---------- */
function main(){
  const DIR=process.env.DATA_DIR||path.join(__dirname,"data"), A=path.join(DIR,"a");
  const now=process.env.VS_NOW?Date.parse(process.env.VS_NOW):Date.now();
  if((process.env.DQ_MODE||"data")==="copy"){ console.log("Chất lượng dữ liệu: lần chạy chỉ đổi giao diện, giữ nguyên báo cáo, danh sách cách ly và kho theo thời điểm đang xuất bản"); return 0; }
  const rd=(f,must)=>{ if(!fs.existsSync(f)){ if(must) throw new Error("thiếu "+f); return null; } return JSON.parse(fs.readFileSync(f,"utf8").replace(/^\uFEFF/,"")); };
  const man=rd(path.join(A,"manifest.json"),true), files=man.files||{};
  // kho theo thời điểm, danh sách cách ly đã có trên trang thì phải đọc được, không thì dừng để không ghi đè mất lịch sử
  const pit=rd(path.join(A,"pit","macro.json"),!!files["pit/macro.json"]);
  const qPrev=rd(path.join(A,"quarantine.json"),!!files["quarantine.json"]);
  const state=rd(path.join(A,"dq","state.json"),false);
  const y=vnDay(now).slice(0,4), pk=Object.keys(files).filter(f=>f.startsWith(`p/${y}-`)).sort()[0];
  const ym=vnDay(now).slice(0,7), ym0=vnDay(now-32*DAY).slice(0,7);
  const inp={reg:rd(path.join(__dirname,"sources.json"),true),manual:rd(path.join(__dirname,"quarantine-manual.json"),false)||{pts:[]},
    macro:rd(path.join(DIR,"macro.json")),uni:rd(path.join(DIR,"universe.json")),man,
    mk:rd(path.join(A,"mk.json")),xc:rd(path.join(A,"xc.json")),pshard:pk?rd(path.join(A,pk)):null,
    disc:[ym0,ym].filter((v,i,a)=>a.indexOf(v)===i).map(m=>rd(path.join(A,"disc",m+".json"))).filter(Boolean),pit,qPrev,state};
  // lỗi khi dựng báo cáo không chặn việc xuất bản dữ liệu giá (chỉ cảnh báo, giữ nguyên tệp cũ); lỗi toàn vẹn kho thì dừng
  let B; try{ B=build(inp,now); }catch(e){ console.log("::warning::Chất lượng dữ liệu: không dựng được báo cáo ("+e.message+"), giữ nguyên báo cáo, danh sách cách ly và kho đang xuất bản"); return 0; }
  const before=pitStats(pit);
  if(pit&&pitStats(B.pit).points<before.points) throw new Error("kho theo thời điểm bị giảm số điểm, dừng");
  const lost=pitCompare(pit,B.pit); if(lost.length) throw new Error("kho theo thời điểm mất hoặc bị sửa bản ghi cũ ("+lost.slice(0,3).join("; ")+"), dừng");
  const wr=(rel,obj)=>{ const p=path.join(A,rel); fs.mkdirSync(path.dirname(p),{recursive:true}); const s=JSON.stringify(obj); fs.writeFileSync(p,s); files[rel]=Buffer.byteLength(s); };
  wr("pit/macro.json",Object.assign({v:2,note:"Kho theo thời điểm của chuỗi vĩ mô: s[chuỗi][kỳ] = [[giá trị, thời điểm hệ thống thấy (cũng là thời điểm sẵn có để dùng)], ...]; m[chuỗi][kỳ] = [[nguồn, lý do], ...] song song (nap-lui, moi, nguon-sua, doi-nguon, chua-chot, loi-bo-doc); since = lần đầu ghi chuỗi; pub = thời điểm nguồn công bố (chỉ khi nguồn cung cấp; nguồn chỉ có ngày thì chỉ ghi ngày); parser = phiên bản bộ đọc; views: ba cách xem (dq.js: pitAsOf khả dụng thật tại thời điểm, pitClean làm sạch hồi tố chỉ để xem, pitVersions)",views:{asOf:"khả dụng thật tại thời điểm: dùng cho kiểm định",clean:"đã làm sạch hồi tố theo a/quarantine.json: chỉ để xem, có thông tin tương lai"}},B.pit));
  wr("quarantine.json",B.quarantine);
  wr("dq/state.json",B.state);
  wr("dq/report.json",B.report);
  if(B.rev.length){ const rel=`rev/${y}.json`, old=rd(path.join(A,rel))||{note:"[thời điểm phát hiện, loại, mã, trường, ngày dữ liệu, giá trị cũ, giá trị mới, lý do (vĩ mô, từ 2B)]",r:[]}; old.r=(old.r||[]).concat(B.rev); wr(rel,old); }
  man.files=files; man.pit={series:B.report.pit.series,periods:B.report.pit.periods,points:B.report.pit.points,rev:B.report.pit.points-B.report.pit.periods};
  man.dq={at:B.report.at,score:B.report.overall.score,onTime:B.report.overall.onTime.share,usable:B.report.overall.usable.share};
  man.quarantine=Object.assign({at:B.quarantine.at},Q.counts(B.quarantine));
  fs.writeFileSync(path.join(A,"manifest.json"),JSON.stringify(man));
  const R=B.report, F=R.overall.fresh, NM={ok:"còn mới",cho:"chờ công bố",cu:"quá hạn",thieu:"thiếu","?":"chưa xác định kỳ"};
  console.log(`Chất lượng dữ liệu: ${R.overall.score}/100 trên ${R.overall.n} chuỗi; độ mới: ${Object.keys(F).map(k=>(NM[k]||k)+" "+F[k]).join(", ")}`);
  console.log(`Đúng hạn theo lịch công bố: ${R.overall.onTime.n}/${R.overall.onTime.of} (${Math.round(100*R.overall.onTime.share)}%, mục tiêu 95%); dùng được: ${R.overall.usable.n}/${R.overall.usable.of}`);
  const qc=R.overall.quarantine; console.log("Cách ly: "+(Object.keys(qc).length?Object.entries(qc).map(([k,v])=>k+" "+v).join(", "):"không có điểm nào")+"; "+B.quarantine.pts.filter(p=>p.st!=="CORRECTED").slice(0,8).map(p=>`${p.id} ${p.k}=${p.v} (${p.st})`).join("; "));
  console.log("Theo nhóm: "+Object.values(R.groups).map(g=>`${g.name} ${g.score}`).join("; "));
  const bad=Object.values(R.series).filter(r=>r.fresh.st==="cu"||r.fresh.st==="thieu"||!r.val.ok);
  if(bad.length) console.log("Cần xem: "+bad.map(r=>`${r.id} (${NM[r.fresh.st]||r.fresh.st}${r.val.errs&&r.val.errs.length?"; "+r.val.errs.join(", "):""})`).join("; "));
  console.log("Đối chiếu nguồn: "+Object.values(R.xs).map(x=>`${x.id}${x.def==="cung"?"":" (tham khảo)"} ${x.st}${x.med!=null?" (lệch trung vị "+x.med+(x.unit==="tương đối"?"%":"")+", ngưỡng "+x.tolShow+")":""}`).join("; "));
  console.log("Nguồn: "+Object.entries(R.hosts).filter(([h,o])=>o.series||o.runs).map(([h,o])=>`${h} ${o.status}, ${o.onTime}/${o.series} chuỗi đúng hạn, ${o.ok}/${o.runs} lần tải được`).join("; "));
  const L=R.latency; console.log("Độ trễ (trung vị/p95): "+["px","disc","mk","macroData","macroPub"].map(k=>`${k} ${L[k].n?L[k].med+"/"+L[k].p95+" "+L[k].unit+" (n="+L[k].n+")":"chưa đủ số đo"}`).join("; "));
  console.log(`Kho theo thời điểm vĩ mô: ${R.pit.series} chuỗi, ${R.pit.periods} kỳ, ${R.pit.points} phiên bản (thêm ${R.pit.added}), ${R.pit.rev} lần thay đổi; lý do: ${Object.entries(R.pit.why).map(([k,v])=>(WHY[k]||k)+" "+v).join(", ")}`);
  return 0;
}
if(require.main===module){ try{ process.exitCode=main(); }catch(e){ console.error("::error::Chất lượng dữ liệu: "+e.message); process.exitCode=1; } }
module.exports={parseAt,periodNso,periodIip,periodCredit,freshness,validate,xcheck,extract,quarantine,coverage,pitUpdate,pitMeta,pitStats,pitAsOf,pitClean,pitVersions,pitCompare,latency,score,build,bdaysBetween,addBdays};
