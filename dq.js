/* Bộ máy chất lượng dữ liệu (Data Quality Engine, Giai đoạn 2A). Chạy trong pages.yml sau fetch-data.ps1 và archive.ps1, trước check-data.js.
   Đọc: data/macro.json, data/universe.json, data/a/{manifest,mk,xc}.json, data/a/p (seen), data/a/disc, sources.json (Source Registry).
   Ghi (vào kho data/a, được archive.ps1 chép lại ở lần chạy sau vì có trong manifest.files):
     a/dq/report.json : với từng chuỗi: nguồn gốc (nguồn thực dùng, kỳ, lần tải thành công, thời điểm công bố nếu nguồn có),
                        độ mới theo tần suất công bố, kiểm tra hợp lệ, đối chiếu nguồn, điểm chất lượng 0–100; độ tin cậy từng máy chủ nguồn;
                        độ trễ (giá cuối ngày, công bố thông tin, vĩ mô); thống kê kho theo thời điểm.
     a/dq/state.json  : bộ nhớ giữa các lần chạy (30 lần chạy gần nhất của từng máy chủ, lần tải thành công của từng chuỗi)
     a/pit/macro.json : kho theo thời điểm của chuỗi vĩ mô: mỗi kỳ giữ mọi phiên bản [giá trị, thời điểm hệ thống thấy]
     a/rev/<năm>.json : thêm các lần nguồn sửa số vĩ mô (cùng sổ với giá, chỉ số, mk)
   Nguyên tắc: không tự tạo thời điểm công bố, không suy đoán kỳ dữ liệu: nguồn không có thì để trống hoặc ghi "chưa xác định".
   Điểm chất lượng dữ liệu độc lập với điểm cổ phiếu: model.js, signals.js không đọc các tệp này.
   DQ_MODE=copy (lần chạy chỉ đổi giao diện): không đổi gì. Thử: DATA_DIR=thư mục, VS_NOW=thời điểm giả lập. */
"use strict";
const fs=require("fs"), path=require("path");
const {isTradingDay}=require("./market-brief.js");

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
  const res=(st,extra)=>Object.assign({id:def.id,name:def.name,series:def.series,st,tol:def.rel!=null?def.rel:def.abs,unit:def.rel!=null?"tương đối":"tuyệt đối"},extra||{});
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
  }
  if(!diffs.length) return res("thieu",{note:"không có đủ số của cả hai nguồn để đối chiếu"});
  const m=med(diffs), mx=Math.max(...diffs), tol=def.rel!=null?def.rel:def.abs;
  return res(m>tol?"lech":"khop",{n:diffs.length,med:def.rel!=null?r2(m*100):r2(m),max:def.rel!=null?r2(mx*100):r2(mx),tolShow:def.rel!=null?r2(tol*100)+"%":tol});
}

/* ---------- trích chuỗi từ macro.json ---------- */
function extract(macro,mk){
  const S={}, ss=macro.sstale||{}, st=macro.stale||{}, src=macro.src||{};
  const put=(id,o)=>{ S[id]=o; };
  for(const [k,a] of Object.entries(macro.com||{})){ const d=((mk&&mk.s&&mk.s[k])||[]); const last=d.length?d[d.length-1][0]:(a.length?a[a.length-1][0]:null);
    put("com."+k,{pts:a.map(p=>[String(p[0]),p[1]]),last,stale:ss["com."+k]||null,src:"VNDirect"}); }
  const F=macro.fred||{}, fs_=macro.fsrc||{};
  for(const k of ["DFF","DGS2","DGS10"]) if(F[k]) put("fred."+k,{pts:F[k].map(p=>[String(p[0]),p[1]]),stale:ss["fred."+k]||null,src:fs_[k]||"FRED",pit:true});
  const uk=F.DTWEXBGS?"DTWEXBGS":F.DXY?"DXY":null;
  if(uk) put("fred.USD",{pts:F[uk].map(p=>[String(p[0]),p[1]]),stale:ss["fred."+uk]||null,src:fs_[uk]||"FRED",note:uk,pit:true});
  for(const [g,grp] of [["imf",macro.imf],["wb",macro.wb]]) for(const [k,o] of Object.entries(grp||{})){
    const pts=Object.keys(o).sort().map(y=>[y,o[y]]); const pub=g==="wb"&&macro.wbPub&&macro.wbPub[k]?macro.wbPub[k]:null;
    put(g+"."+k,{pts,stale:ss[g+"."+k]||null,src:g==="imf"?"IMF":"World Bank",pubAt:pub,pit:true}); }
  const nsoStale=st.nso||(/^ok/.test(src.nso||"")?null:"?"), iipStale=st.nsoIip||(/^ok/.test(src.nsoIip||"")?null:"?");
  const rows=(macro.nso||[]).map(r=>({r,per:periodNso(r.title)})).filter(x=>x.per).sort((a,b)=>a.per<b.per?-1:1);
  const latestNso=rows.length?rows[rows.length-1].per:null;
  for(const f of ["cpi","core","iip","retail","exp","imp","pubinv","fdi","fish","freight","tourist","gdp"]){
    const pts=[], pub={}; for(const {r,per} of rows) if(num(r[f])&&!pts.some(p=>p[0]===per)){ pts.push([per,r[f]]); if(r.pub) pub[per]=r.pub; }
    if(macro.nso) put("nso."+f,{pts,stale:nsoStale,src:"Cục Thống kê",pubs:pub,latest:latestNso,pit:true,
      perUnknown:(macro.nso||[]).length-rows.length});
  }
  const irows=(macro.nsoIip||[]).map(r=>({r,per:periodIip(r.url)})).filter(x=>x.per).sort((a,b)=>a.per<b.per?-1:1);
  const latestIip=irows.length?irows[irows.length-1].per:null;
  for(const f of ["mfg","power","mining"]){
    const pts=[], pub={}; for(const {r,per} of irows) if(num(r[f])&&!pts.some(p=>p[0]===per)){ pts.push([per,r[f]]); if(r.pub) pub[per]=r.pub; }
    if(macro.nsoIip) put("nsoIip."+f,{pts,stale:iipStale,src:"Cục Thống kê",pubs:pub,latest:latestIip,pit:true,perUnknown:(macro.nsoIip||[]).length-irows.length});
  }
  if(macro.credit){ const pts=[]; let unk=0; for(const [l,v] of macro.credit){ const p=periodCredit(l); if(p) pts.push([p,v]); else unk++; }
    put("sbv.credit",{pts,stale:st.sbvCredit||(/^ok/.test(src.sbvCredit||"")?null:"?"),src:"NHNN",pit:true,perUnknown:unk}); }
  if(macro.interbank){ const t=parseAt(macro.interbank.d), per=t!=null?isoDay(t):null;
    for(const [id,key] of [["ON","Qua đêm"],["1W","1 Tuần"],["1M","1 Tháng"],["3M","3 Tháng"]]) if(num(macro.interbank[key]))
      put("sbv.ib."+id,{pts:per?[[per,macro.interbank[key]]]:[],last:per,stale:st.sbvRate||(/^ok/.test(src.sbvRate||"")?null:"?"),src:"NHNN",pit:true,perUnknown:per?0:1}); }
  return S;
}

/* ---------- Point-in-Time Storage và Revision History cho chuỗi vĩ mô ---------- */
const same=(a,b)=>a===b||(num(a)&&num(b)&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a)));
function pitUpdate(pit,S,at){
  pit=pit||{v:1,since:{},s:{},pub:{}}; pit.since=pit.since||{}; pit.s=pit.s||{}; pit.pub=pit.pub||{};
  const rev=[]; let added=0;
  for(const [id,x] of Object.entries(S)){
    if(!x.pit||x.stale||!x.pts.length) continue;        // chỉ ghi số vừa tải được ở lần này, không ghi lại số cũ đang giữ
    const first=!pit.s[id]; const P=pit.s[id]||(pit.s[id]={}); if(first) pit.since[id]=at;
    for(const [per,v] of x.pts){
      const V=P[per];
      if(!V){ P[per]=[[v,at]]; added++; const pb=(x.pubs&&x.pubs[per])||(x.pubAt&&per===x.pts[x.pts.length-1][0]?x.pubAt:null); if(pb){ (pit.pub[id]||(pit.pub[id]={}))[per]=pb; } }
      else if(!same(V[V.length-1][0],v)){ rev.push([at,"vi-mo-pit",id,"v",per,V[V.length-1][0],v]); V.push([v,at]); added++; }
    }
  }
  return {pit,rev,added};
}
const pitStats=pit=>{ let series=0,points=0,periods=0; for(const P of Object.values((pit&&pit.s)||{})){ series++; for(const V of Object.values(P)){ periods++; points+=V.length; } } return {series,periods,points}; };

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
      const e=perEnd(per); if(e!=null) dl.push((s-e)/DAY); const pb=parseAt(((pit.pub||{})[id]||{})[per]); if(pb!=null&&s>=pb) pl.push((s-pb)/HOUR); } }
  L.macroData=Object.assign(stat(dl,"ngày"),{what:"vĩ mô: thời điểm hệ thống thấy kỳ mới − cuối kỳ (không tính lần nạp đầu)"});
  L.macroPub=Object.assign(stat(pl,"giờ"),{what:"vĩ mô: thời điểm hệ thống thấy − thời điểm nguồn công bố (chỉ chuỗi nguồn có giờ công bố)"});
  return L;
}

/* ---------- Data Quality Score (0–100), độc lập với điểm cổ phiếu ---------- */
const FRESH_PT={ok:40,cho:32,"?":16,cu:0,thieu:0};
function score(x){
  if(x.fresh.st==="thieu") return 0;
  const f=FRESH_PT[x.fresh.st]||0;
  const v=x.val.errs.length?0:25-5*Math.min(2,x.val.warns.length);
  const c=x.xs?({khop:15,lech:0}[x.xs.st]??7):7;
  const need=[x.prov.src,x.prov.okAt,x.prov.per||x.prov.last]; if(x.prov.pubNeeded) need.push(x.prov.pubAt);
  const p=10*need.filter(Boolean).length/need.length;
  const h=x.hostUp==null?5:10*x.hostUp;
  return Math.round(f+v+c+p+h);
}

/* ---------- ghép toàn bộ ---------- */
function build(inp,now){
  const REG=inp.reg, at=atStr(now), macro=inp.macro||{}, state=inp.state||{v:1,hosts:{},series:{}};
  state.hosts=state.hosts||{}; state.series=state.series||{};
  const S=extract(macro,inp.mk), mAt=parseAt(macro.updated);
  /* độ tin cậy máy chủ: ghi 1 kết quả mỗi lần macro.json được tải mới */
  if(inp.macro&&macro.updated&&state.lastMacro!==macro.updated){
    const H=macro.health||{};
    for(const h of Object.keys(H)){ const o=H[h], ok=o.fail===0&&parseAt(o.ok)!=null&&parseAt(o.ok)>=mAt-120000;
      state.hosts[h]=((state.hosts[h]||"")+(ok?"1":"0")).slice(-30); }
    state.hosts["api-finfo.vndirect.com.vn"]=((state.hosts["api-finfo.vndirect.com.vn"]||"")+(/^ok/.test((macro.src||{}).vnd||"")?"1":"0")).slice(-30);
    state.lastMacro=macro.updated;
  }
  const up=h=>{ const r=state.hosts[h]; return r&&r.length?[...r].filter(c=>c==="1").length/r.length:null; };
  /* kho theo thời điểm */
  const P=pitUpdate(inp.pit?JSON.parse(JSON.stringify(inp.pit)):null,S,at);
  /* đối chiếu */
  const ctx={macro,mk:inp.mk,xc:inp.xc}, XS={};
  for(const d of REG.xs||[]){ try{ XS[d.series]=xcheck(d,ctx,now); }catch(e){ XS[d.series]={id:d.id,name:d.name,series:d.series,st:"thieu",note:"lỗi: "+e.message}; } }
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
      const has=x.has!=null?x.has:!!(x.pts&&x.pts.length);
      const fresh_=!has?false:(e.id==="px.eod"||e.id==="disc"?true:!x.stale);
      const st0=state.series[e.id]||{}; if(fresh_&&mAt!=null&&e.id!=="px.eod"&&e.id!=="disc") st0.okAt=atStr(mAt);
      if(e.id==="px.eod"||e.id==="disc") st0.okAt=inp.man&&inp.man.updated?String(inp.man.updated):st0.okAt;
      state.series[e.id]=st0;
      const lastP=x.pts&&x.pts.length?x.pts[x.pts.length-1][0]:null;
      const per=lastP&&/^\d{4}-\d\d$/.test(lastP)?lastP:null;
      const last=x.last||(lastP&&lastP.length===10?lastP:null);
      const fr=freshness(e.fresh,{has,last,per,okAt:parseAt(st0.okAt),eod:x.eod},now);
      const val=e.id==="px.eod"||e.id==="disc"?{ok:true,errs:[],warns:[],note:"kiểm tra ở check-data.js (Giai đoạn 1)"}:validate(e,x.pts,now);
      if(x.latest&&per!==x.latest&&has&&!(e.id==="nso.gdp"&&!/-(03|06|09|12)$/.test(x.latest))) val.warns.push(`kỳ mới nhất ${x.latest}: không đọc được số từ báo cáo`);
      if(x.perUnknown) val.warns.push(`${x.perUnknown} bản ghi không xác định được kỳ (không đưa vào chuỗi)`);
      const pitS=(P.pit.s||{})[e.id], firstSeen=pitS&&lastP&&pitS[lastP]?pitS[lastP][0][1]:null;
      const pubAt=x.pubAt||(x.pubs&&lastP&&x.pubs[lastP])||null;
      const prov={src:x.src||e.src,regSrc:e.src,host:e.host,alt:e.alt||null,per:per||(lastP&&lastP.length===4?lastP:null),last,okAt:st0.okAt||null,firstSeen,pubAt,pubNeeded:!!e.pub&&e.id!=="disc",
        staleSince:x.stale&&x.stale!=="?"?x.stale:null,usingOld:!!x.stale,note:x.note||null,pit:e.pit||null};
      const r={id:e.id,grp:e.grp,name:e.name,fresh:fr,val,xs:XS[e.id]||null,prov,hostUp:up(e.host),n:x.pts?x.pts.length:0};
      r.score=score(r); out[e.id]=r;
    }catch(err){ out[e.id]={id:e.id,grp:e.grp,name:e.name,error:err.message,score:0,fresh:{st:"thieu"},val:{ok:false,errs:[err.message],warns:[]}}; }
  }
  const groups={}; for(const r of Object.values(out)){ const g=groups[r.grp]||(groups[r.grp]={name:REG.groups[r.grp]||r.grp,n:0,sum:0,fresh:{}}); g.n++; g.sum+=r.score; g.fresh[r.fresh.st]=(g.fresh[r.fresh.st]||0)+1; }
  for(const g of Object.values(groups)){ g.score=Math.round(g.sum/g.n); delete g.sum; }
  const all=Object.values(out), cnt={}; for(const r of all) cnt[r.fresh.st]=(cnt[r.fresh.st]||0)+1;
  const xsc={}; for(const v of Object.values(XS)) xsc[v.st]=(xsc[v.st]||0)+1;
  const hosts={}; for(const h of Object.keys(REG.hosts)){ const o=(macro.health||{})[h]||{}; const u=up(h);
    hosts[h]={name:REG.hosts[h].name,free:REG.hosts[h].free,runs:(state.hosts[h]||"").length,uptime:u==null?null:r2(u),score:u==null?null:Math.round(100*u),
      fail:o.fail||0,kind:o.kind||"",until:o.until||"",lastOk:o.ok||"",err:o.err||"",series:REG.series.filter(s=>s.host===h).length}; }
  const ps=pitStats(P.pit);
  const report={v:1,at,macroAt:macro.updated||null,overall:{score:all.length?Math.round(all.reduce((s,r)=>s+r.score,0)/all.length):0,n:all.length,fresh:cnt,xs:xsc},
    groups,series:out,xs:XS,hosts,latency:latency(Object.assign({},inp,{pitNew:P.pit}),now),
    pit:Object.assign(ps,{added:P.added,rev:P.rev.length,recentRev:P.rev.slice(-20)}),
    note:"Điểm chất lượng dữ liệu (0–100): độ mới 40, hợp lệ 25, đối chiếu nguồn 15, nguồn gốc 10, độ tin cậy máy chủ nguồn 10. Độc lập với điểm cổ phiếu."};
  return {report,pit:P.pit,rev:P.rev,state};
}

/* ---------- chạy ---------- */
function main(){
  const DIR=process.env.DATA_DIR||path.join(__dirname,"data"), A=path.join(DIR,"a");
  const now=process.env.VS_NOW?Date.parse(process.env.VS_NOW):Date.now();
  if((process.env.DQ_MODE||"data")==="copy"){ console.log("Chất lượng dữ liệu: lần chạy chỉ đổi giao diện, giữ nguyên báo cáo và kho theo thời điểm đang xuất bản"); return 0; }
  const rd=(f,must)=>{ if(!fs.existsSync(f)){ if(must) throw new Error("thiếu "+f); return null; } return JSON.parse(fs.readFileSync(f,"utf8").replace(/^\uFEFF/,"")); };
  const man=rd(path.join(A,"manifest.json"),true), files=man.files||{};
  // kho theo thời điểm đã có trên trang thì phải đọc được, không thì dừng để không ghi đè mất lịch sử
  const pit=rd(path.join(A,"pit","macro.json"),!!files["pit/macro.json"]);
  const state=rd(path.join(A,"dq","state.json"),false);
  const y=vnDay(now).slice(0,4), pk=Object.keys(files).filter(f=>f.startsWith(`p/${y}-`)).sort()[0];
  const ym=vnDay(now).slice(0,7), ym0=vnDay(now-32*DAY).slice(0,7);
  const inp={reg:rd(path.join(__dirname,"sources.json"),true),macro:rd(path.join(DIR,"macro.json")),uni:rd(path.join(DIR,"universe.json")),man,
    mk:rd(path.join(A,"mk.json")),xc:rd(path.join(A,"xc.json")),pshard:pk?rd(path.join(A,pk)):null,
    disc:[ym0,ym].filter((v,i,a)=>a.indexOf(v)===i).map(m=>rd(path.join(A,"disc",m+".json"))).filter(Boolean),pit,state};
  // lỗi khi dựng báo cáo không chặn việc xuất bản dữ liệu giá (chỉ cảnh báo, giữ nguyên tệp cũ); lỗi toàn vẹn kho thì dừng
  let B; try{ B=build(inp,now); }catch(e){ console.log("::warning::Chất lượng dữ liệu: không dựng được báo cáo ("+e.message+"), giữ nguyên báo cáo và kho đang xuất bản"); return 0; }
  const before=pitStats(pit);
  if(pit&&pitStats(B.pit).points<before.points) throw new Error("kho theo thời điểm bị giảm số điểm, dừng");
  const wr=(rel,obj)=>{ const p=path.join(A,rel); fs.mkdirSync(path.dirname(p),{recursive:true}); const s=JSON.stringify(obj); fs.writeFileSync(p,s); files[rel]=Buffer.byteLength(s); };
  wr("pit/macro.json",Object.assign({v:1,note:"Kho theo thời điểm của chuỗi vĩ mô: s[chuỗi][kỳ] = [[giá trị, thời điểm hệ thống thấy], ...] (phiên bản sau là số nguồn sửa); since = lần đầu ghi chuỗi (các kỳ ghi lúc đó là nạp lùi); pub = thời điểm nguồn công bố (chỉ khi nguồn cung cấp)"},B.pit));
  wr("dq/state.json",B.state);
  wr("dq/report.json",B.report);
  if(B.rev.length){ const rel=`rev/${y}.json`, old=rd(path.join(A,rel))||{note:"[thời điểm phát hiện, loại, mã, trường, ngày dữ liệu, giá trị cũ, giá trị mới]",r:[]}; old.r=(old.r||[]).concat(B.rev); wr(rel,old); }
  man.files=files; man.pit={series:B.report.pit.series,periods:B.report.pit.periods,points:B.report.pit.points,rev:B.report.pit.points-B.report.pit.periods};
  man.dq={at:B.report.at,score:B.report.overall.score};
  fs.writeFileSync(path.join(A,"manifest.json"),JSON.stringify(man));
  const R=B.report, F=R.overall.fresh, NM={ok:"còn mới",cho:"chờ công bố",cu:"quá hạn",thieu:"thiếu","?":"chưa xác định kỳ"};
  console.log(`Chất lượng dữ liệu: ${R.overall.score}/100 trên ${R.overall.n} chuỗi; độ mới: ${Object.keys(F).map(k=>(NM[k]||k)+" "+F[k]).join(", ")}`);
  console.log("Theo nhóm: "+Object.values(R.groups).map(g=>`${g.name} ${g.score}`).join("; "));
  const bad=Object.values(R.series).filter(r=>r.fresh.st==="cu"||r.fresh.st==="thieu"||!r.val.ok);
  if(bad.length) console.log("Cần xem: "+bad.map(r=>`${r.id} (${NM[r.fresh.st]||r.fresh.st}${r.val.errs&&r.val.errs.length?"; "+r.val.errs.join(", "):""})`).join("; "));
  console.log("Đối chiếu nguồn: "+Object.values(R.xs).map(x=>`${x.id} ${x.st}${x.med!=null?" (lệch trung vị "+x.med+(x.unit==="tương đối"?"%":"")+", ngưỡng "+x.tolShow+")":""}`).join("; "));
  console.log("Máy chủ nguồn: "+Object.entries(R.hosts).filter(([h,o])=>o.runs).map(([h,o])=>`${h} ${Math.round(o.uptime*100)}% (${o.runs} lần)${o.until?" tạm dừng tới "+o.until:""}`).join("; "));
  const L=R.latency; console.log("Độ trễ (trung vị/p95): "+["px","disc","mk","macroData","macroPub"].map(k=>`${k} ${L[k].n?L[k].med+"/"+L[k].p95+" "+L[k].unit+" (n="+L[k].n+")":"chưa đủ số đo"}`).join("; "));
  console.log(`Kho theo thời điểm vĩ mô: ${R.pit.series} chuỗi, ${R.pit.periods} kỳ, ${R.pit.points} phiên bản (thêm ${R.pit.added}), ${R.pit.rev} lần nguồn sửa số`);
  return 0;
}
if(require.main===module){ try{ process.exitCode=main(); }catch(e){ console.error("::error::Chất lượng dữ liệu: "+e.message); process.exitCode=1; } }
module.exports={parseAt,periodNso,periodIip,periodCredit,freshness,validate,xcheck,extract,pitUpdate,pitStats,latency,score,build,bdaysBetween,addBdays};
