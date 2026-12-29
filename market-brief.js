/* VietStride: phần tổng hợp thị trường ở đầu bản tin email (alerts-run.js).
   - Sau phiên ("post"): chỉ số, thanh khoản so với bình quân 20 phiên, độ rộng, khối ngoại, ngành tăng/giảm mạnh, mã kéo/đè VN-Index,
     mã theo dõi và đang nắm giữ.
   - Trước giờ mở cửa ("pre"): tóm tắt phiên trước, thị trường thế giới qua đêm, tỷ giá, sự kiện doanh nghiệp hôm nay, mã theo dõi.
   Nguồn: universe.json và data/h-<chữ cái>.json của trang (giá đóng cửa đã điều chỉnh, 260 phiên), VNDirect (khối ngoại, sự kiện),
   Yahoo Finance (thị trường thế giới), macro.json (tỷ giá). Nguồn nào lỗi thì bỏ mục đó, ghi chú trong bản tin.
   Đóng góp điểm vào VN-Index là ước tính: vốn hóa hiện tại × % thay đổi, không có số cổ phiếu tính chỉ số (free float).
   Giai đoạn 2B: số vĩ mô (macro.json) được bỏ các điểm INVALID, SUSPECT theo data/a/quarantine.json của trang (quarantine.js) trước khi dùng. */
"use strict";
const QZ=require("./quarantine.js"), X0=require("./exchange.js"), CV=require("./coverage.js");
const VND="https://api-finfo.vndirect.com.vn/v4";
const BAND={HOSE:.07,HNX:.10,UPCOM:.15};
const IDX=[["VNINDEX","VN-Index"],["VN30","VN30"],["HNX","HNX-Index"],["UPCOM","UPCoM-Index"]];
const WORLD=[["^GSPC","S&P 500"],["^IXIC","Nasdaq"],["^DJI","Dow Jones"],["^N225","Nikkei 225"],["DX-Y.NYB","Chỉ số USD (DXY)"],["^TNX","Lợi suất TPCP Mỹ 10 năm"],
  ["CL=F","Dầu WTI"],["BZ=F","Dầu Brent"],["GC=F","Vàng"]];

const num=x=>x!=null&&isFinite(x);
/* macro.json của trang đã bỏ điểm bị cách ly; không đọc được danh sách cách ly thì không dùng số vĩ mô (bản tin bỏ mục đó) */
async function macroClean(get,SITE){ const M=await get(SITE+"/data/macro.json"); let QF=null; try{ QF=await get(SITE+"/data/a/quarantine.json"); }catch(e){}
  if(M&&!(QF&&Array.isArray(QF.pts))) throw new Error("không đọc được danh sách cách ly dữ liệu, bỏ mục vĩ mô");   // không dùng số chưa kiểm
  return QZ.cleanMacro(M,QF); }
const isoU=t=>new Date((+t+7*3600)*1000).toISOString().slice(0,10);
const dm=iso=>iso.slice(8,10)+"/"+iso.slice(5,7);
const pct=(x,d=1)=>!num(x)?"—":(x>0?"+":"")+(x*100).toFixed(d).replace(".",",")+"%";
const nf=(x,d=2)=>!num(x)?"—":x.toLocaleString("vi-VN",{minimumFractionDigits:d,maximumFractionDigits:d});
const ty=v=>!num(v)?"—":(Math.abs(v)>=1e12?nf(v/1e12,2)+" nghìn tỷ":nf(v/1e9,0)+" tỷ");
const tyS=v=>!num(v)?"—":(v>0?"+":v<0?"−":"")+ty(Math.abs(v));
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const col=x=>!num(x)||Math.abs(x)<1e-9?"#555":x>0?"#1b873f":"#c62828";

/* thứ Năm thứ ba của tháng: ngày đáo hạn hợp đồng tương lai VN30 (chưa xét nghỉ lễ) */
const expiry=iso=>{ const d=new Date(iso.slice(0,7)+"-01T00:00:00Z"); let n=0; while(true){ if(d.getUTCDay()===4&&++n===3) return d.toISOString().slice(0,10); d.setUTCDate(d.getUTCDate()+1); } };

async function build(o){
  const {kind,uni,get,SITE,W,hold,today}=o, notes=[];
  const N=uni.dates.length, last=isoU(uni.dates[N-1]), prev=isoU(uni.dates[N-2]);
  const INFO={}; for(const s of uni.stocks) INFO[s.c]=s;
  /* giá 260 phiên của mọi mã */
  const SER={};
  const letters=uni.shards&&uni.shards.length?uni.shards:"ABCDEFGHIJKLMNOPQRSTUVWXY".split("");
  await Promise.all(letters.map(L=>get(SITE+"/data/h-"+L+".json").then(j=>{ if(j) Object.assign(SER,j); }).catch(()=>notes.push("thiếu giá nhóm "+L))));
  const at=(s,k)=>{ const i=k-(s.s||0); return i>=0&&i<s.c.length?i:-1; };

  /* ---------- phiên gần nhất ---------- */
  const fl={HOSE:{u:0,d:0,z:0,ce:0,fo:0,val:0},HNX:{u:0,d:0,z:0,ce:0,fo:0,val:0},UPCOM:{u:0,d:0,z:0,ce:0,fo:0,val:0}};
  const day=new Array(21).fill(0).map(()=>({HOSE:0,HNX:0,UPCOM:0}));      // GTGD 21 phiên gần nhất theo sàn
  const rows=[];
  /* sàn của từng mã tại phiên đang tóm tắt (không phải sàn hôm nay); ngày tạm ngừng để chuyển sàn không phải phiên của mã */
  const XF=o.xf||X0.create({transfers:X0.T},await get(SITE+"/data/a/floor.json").catch(()=>null)||{h:X0.H});
  const isoD=j=>isoU(uni.dates[N-1-j]), dayIso=[]; for(let j=0;j<Math.min(N,31);j++) dayIso.push(isoD(j));
  /* mã thiếu dữ liệu (a/cov.json): chỉ tiêu nào thiếu quá ngưỡng thì không nêu trong bản tin (coverage.js) */
  const miss=CV.missing(await get(SITE+"/data/a/cov.json").catch(()=>null),last), avgOf={}, lackMsg=[], enough=(what,codes,w)=>{ const c=CV.of(codes,miss,w), t=CV.text(c,what); if(t) lackMsg.push(t); return c.ok; };
  const FL={}, base={HOSE:0,HNX:0,UPCOM:0}, prevB={HOSE:0,HNX:0,UPCOM:0}; let nHalt=0;
  for(const c in SER){
    const s=SER[c], inf=INFO[c]; if(!inf) continue;
    const f1=FL[c]=XF.floorAt(c,last,inf.f); if(!fl[f1]) continue;
    if(XF.halted(c,last)){ nHalt++; continue; }
    /* bình quân 20 phiên trước, trên đúng nhóm mã đang giao dịch ở sàn đó hôm nay: mã mới chuyển sang không làm thanh khoản sàn tăng giả */
    for(let j=0,n=0;j<dayIso.length&&n<=20;j++){ if(XF.halted(c,dayIso[j])) continue; const i=at(s,N-1-j), x=i>=0&&s.v[i]>0?s.c[i]*s.v[i]*1000:0;
      if(n===0) day[0][f1]+=x; else { base[f1]+=x; avgOf[c]=(avgOf[c]||0)+x; } if(n===1) prevB[f1]+=x; n++; }
    const i1=at(s,N-1), i0=at(s,N-2); if(i1<0||i0<0||!(s.c[i0]>0)) continue;
    const r=s.c[i1]/s.c[i0]-1, F=fl[f1], b=BAND[f1];
    if(!(s.v[i1]>0)){ F.z++; continue; }
    if(r>1e-9) F.u++; else if(r<-1e-9) F.d++; else F.z++;
    if(r>=b-.003) F.ce++; else if(r<=-b+.003) F.fo++;
    F.val+=s.c[i1]*s.v[i1]*1000;
    const mc=inf.fu&&inf.fu.mcap>0?inf.fu.mcap:null;
    rows.push({c,f:f1,i:inf.i,r,px:s.c[i1],val:s.c[i1]*s.v[i1]*1000,mc});
  }
  const liq={}; for(const f in fl){ const avg=base[f]/20; liq[f]={v:day[0][f],avg,r:avg?day[0][f]/avg-1:null}; }
  const capOf=c=>INFO[c].fu&&INFO[c].fu.mcap, inF=f=>Object.keys(FL).filter(c=>FL[c]===f&&!XF.halted(c,last));
  if(miss.size){ if(!enough("so sánh thanh khoản",Object.keys(FL).filter(c=>!XF.halted(c,last)),c=>avgOf[c])) for(const f in liq){ liq[f].avg=0; liq[f].r=null; }
    else for(const f in liq) if(liq[f].avg&&!enough("so sánh thanh khoản "+f,inF(f),c=>avgOf[c])){ liq[f].avg=0; liq[f].r=null; } }
  day[1]=prevB;
  for(const f in fl) if(!XF.floorOpen(f,last)) delete fl[f];                                   // sàn không còn cổ phiếu niêm yết giao dịch
  const nFl=Object.keys(fl).length, moveMsg=[];
  for(const t of XF.T){ const d3=x=>x.split("-").reverse().join("/");
    if(nHalt&&t.hs.has(last)) moveMsg.push(`${nHalt} cổ phiếu ${t.from} tạm ngừng giao dịch để chuyển sang ${t.to}, giao dịch trở lại từ ${d3(t.first)}; không tính vào độ rộng và bình quân`);
    if(last>=t.first&&(Date.parse(last)-Date.parse(t.first))/864e5<=30) moveMsg.push(`từ ${d3(t.first)}, ${t.codes.length} cổ phiếu ${t.from} giao dịch trên ${t.to} và được tính vào VN-Index; bình quân 20 phiên của ${t.to} tính trên cùng nhóm mã`); }
  notes.push(...moveMsg);
  const liqAll=day[0].HOSE+day[0].HNX+day[0].UPCOM, liqAvg=liq.HOSE.avg+liq.HNX.avg+liq.UPCOM.avg;

  /* chỉ số */
  const idx=IDX.filter(([k])=>XF.indexOn(k,last)).map(([k,n])=>{ const X=uni.indices&&uni.indices[k]; if(!X||!X.c||X.c.length<2) return null; const a=X.c[X.c.length-2], b=X.c[X.c.length-1]; return {n,v:b,ch:b-a,r:b/a-1}; }).filter(Boolean);
  const vni=idx.find(x=>x.n==="VN-Index");

  /* ngành: bình quân theo vốn hóa */
  const sec={}; for(const x of rows){ if(!x.i||!x.mc) continue; const s=sec[x.i]=sec[x.i]||{w:0,rw:0,n:0}; s.w+=x.mc; s.rw+=x.mc*x.r; s.n++; }
  const secBad=new Set(); if(miss.size) for(const k in sec) if(!CV.of(Object.keys(FL).filter(c=>INFO[c].i===k&&!XF.halted(c,last)),miss,capOf).ok) secBad.add(k); if(secBad.size) lackMsg.push("Không tính ngành "+[...secBad].join(", ")+" vì thiếu dữ liệu.");
  const secL=Object.entries(sec).filter(([k,s])=>s.n>=3&&!secBad.has(k)).map(([k,s])=>({n:k,r:s.rw/s.w})).sort((a,b)=>b.r-a.r);

  /* đóng góp điểm vào VN-Index (ước tính) */
  let lead=null;
  if(vni&&(!miss.size||enough("mã kéo, đè VN-Index",inF("HOSE"),capOf))){ const H=rows.filter(x=>x.f==="HOSE"&&x.mc), base=H.reduce((p,x)=>p+x.mc/(1+x.r),0), ix0=vni.v-vni.ch;
    if(base>0){ for(const x of H) x.pt=ix0*(x.mc/(1+x.r))/base*x.r; const srt=H.slice().sort((a,b)=>b.pt-a.pt); lead={up:srt.slice(0,5).filter(x=>x.pt>0),dn:srt.slice(-5).reverse().filter(x=>x.pt<0)}; } }

  notes.push(...lackMsg);
  /* khối ngoại phiên gần nhất */
  let fo=null;
  try{ const j=await get(VND+"/foreigns?q=type:STOCK~tradingDate:"+last+"&size=5000&fields=code,floor,netVal,buyVal,sellVal");
    const L=((j&&j.data)||[]).filter(x=>INFO[x.code]);
    if(L.length){ const net=L.reduce((p,x)=>p+(x.netVal||0),0), srt=L.slice().sort((a,b)=>(b.netVal||0)-(a.netVal||0));
      const mvd=XF.T.some(t=>last>=t.first&&(Date.parse(last)-Date.parse(t.first))/864e5<=30)?L.filter(x=>XF.find(x.code)).reduce((p,x)=>p+(x.netVal||0),0):null;   // phần của mã vừa chuyển sang HOSE
      fo={mvd,hose:L.filter(x=>XF.floorAt(x.code,last,x.floor)==="HOSE").reduce((p,x)=>p+(x.netVal||0),0),net,buy:L.reduce((p,x)=>p+(x.buyVal||0),0),sell:L.reduce((p,x)=>p+(x.sellVal||0),0),top:srt.slice(0,5).filter(x=>x.netVal>0),bot:srt.slice(-5).reverse().filter(x=>x.netVal<0)}; }
    else notes.push("chưa có số liệu khối ngoại phiên "+dm(last));
  }catch(e){ notes.push("không đọc được khối ngoại"); }

  /* mã theo dõi, đang nắm giữ */
  const mine=[...W].map(c=>{ const s=SER[c]; if(!s) return null; const i1=at(s,N-1), i0=at(s,N-2); if(i1<0||i0<0) return null;
    let ma=null; if(i1>=49){ let t=0; for(let q=i1-49;q<=i1;q++) t+=s.c[q]; ma=t/50; }
    const lots=hold[c]||[], q=lots.reduce((p,x)=>p+(+x.q||0),0), cost=q?lots.reduce((p,x)=>p+(+x.p||0)*(+x.q||0),0)/q:null;
    return {c,px:s.c[i1],r:s.c[i1]/s.c[i0]-1,ma,held:q>0,pl:cost?s.c[i1]/cost-1:null}; }).filter(Boolean).sort((a,b)=>(b.held-a.held)||Math.abs(b.r)-Math.abs(a.r));

  /* ---------- riêng bản tin trước giờ mở cửa ---------- */
  let world=null, fx=null, ev=null;
  if(kind!=="post"){
    world=(await Promise.all(WORLD.map(async([sym,n])=>{ try{
      const j=await get("https://query1.finance.yahoo.com/v8/finance/chart/"+encodeURIComponent(sym)+"?range=5d&interval=1d"), R=j&&j.chart&&j.chart.result&&j.chart.result[0];
      const t=R.timestamp||[], c=R.indicators.quote[0].close||[], P=[]; for(let i=0;i<c.length;i++) if(num(c[i])) P.push([t[i],c[i]]);
      if(P.length<2) return null; const a=P[P.length-2][1], b=P[P.length-1][1];
      return {n,v:b,r:sym==="^TNX"?null:b/a-1,bp:sym==="^TNX"?(b-a)*100:null,d:new Date(P[P.length-1][0]*1000).toISOString().slice(0,10)};
    }catch(e){ return null; } }))).filter(Boolean);
    console.log("Thế giới qua đêm: "+world.length+"/"+WORLD.length+" chỉ số");
    if(world.length<WORLD.length) notes.push("thiếu "+(WORLD.length-world.length)+" chỉ số thế giới");
    try{ const M=await macroClean(get,SITE), U=M&&M.com&&M.com.USD_VND; if(Array.isArray(U)&&U.length>=2){ const a=U[U.length-2], b=U[U.length-1]; fx={v:b[1],d:b[0],r:b[1]/a[1]-1,d0:a[0]}; } }catch(e){}
    try{ const j=await get(VND+"/events?q=locale:VN~effectiveDate:"+today+"&size=500&fields=code,type,typeDesc,note,effectiveDate");
      ev=((j&&j.data)||[]).filter(x=>INFO[x.code]&&(W.has(x.code)||((INFO[x.code].fu||{}).mcap||0)>=1e13))
        .map(x=>({c:x.code,t:String(x.typeDesc||x.type||"").trim(),w:W.has(x.code)})).sort((a,b)=>b.w-a.w).slice(0,15);
    }catch(e){ notes.push("không đọc được lịch sự kiện"); }
    for(const t of XF.T){ const d3=x=>x.split("-").reverse().join("/");
      const m=t.hs.has(today)?`tạm ngừng giao dịch để chuyển sang ${t.to}, giao dịch trở lại từ ${d3(t.first)}`:today===t.first?`giao dịch phiên đầu tiên trên ${t.to}: giá tham chiếu là giá đóng cửa ngày ${d3(t.last)}, biên độ ±7%, chỉ khớp lệnh lô chẵn`:today===t.last?`giao dịch phiên cuối cùng trên ${t.from}`:null;
      if(m) (ev=ev||[]).unshift({c:t.codes.length+" cổ phiếu "+t.from,t:m,w:false}); }
  }
  const exp=expiry(today), stale=kind==="post"&&last!==today;
  if(kind==="morning"){
    let M=null; try{ M=await macroClean(get,SITE); }catch(e){}
    const news=await headlines(o.getText||(u=>fetch(u,{headers:{"User-Agent":"Mozilla/5.0"},signal:AbortSignal.timeout(20000)}).then(r=>{ if(!r.ok) throw new Error(r.status); return r.text(); })),Date.now()-20*3600e3);
    const X=uni.indices.VNINDEX, liqPrev=day[1].HOSE;
    return morning({last,today,idx,vni,X,liq,liqPrev,fl,fo,lead,secL,world,fx,ev,exp,M,news,mine,notes});
  }

  /* ---------- trình bày ---------- */
  const H=[], T=[];
  const h2=t=>{ H.push(`<div style="font-size:13px;font-weight:bold;color:#0b5394;margin:14px 0 4px;text-transform:uppercase">${esc(t)}</div>`); T.push("\n== "+t+" =="); };
  const p=(h,t)=>{ H.push(`<div style="margin:2px 0">${h}</div>`); T.push(t); };
  const cl=(x,s)=>`<span style="color:${col(x)}">${esc(s)}</span>`;
  const table=(head,body)=>{ H.push(`<table style="border-collapse:collapse;font-size:13px;margin:2px 0">${head?`<tr>${head.map(h=>`<th style="text-align:left;padding:2px 10px 2px 0;color:#777;font-weight:normal">${esc(h)}</th>`).join("")}</tr>`:""}${body.map(r=>`<tr>${r.map(c=>`<td style="padding:2px 10px 2px 0">${c[0]}</td>`).join("")}</tr>`).join("")}</table>`);
    for(const r of body) T.push(r.map(c=>c[1]).join("  ")); };

  if(stale) p(`<i style="color:#c62828">Dữ liệu cuối ngày ${dm(today)} chưa cập nhật; số liệu dưới đây là phiên ${dm(last)}.</i>`,`(Dữ liệu cuối ngày chưa cập nhật; số liệu là phiên ${dm(last)}.)`);
  h2(kind==="pre"?"Phiên trước ("+dm(last)+")":"Chỉ số phiên "+dm(last));
  table(["Chỉ số","Điểm","Thay đổi",""],idx.map(x=>[[esc(x.n),x.n],[nf(x.v),nf(x.v)],[cl(x.r,(x.ch>0?"+":"")+nf(x.ch)),(x.ch>0?"+":"")+nf(x.ch)],[cl(x.r,pct(x.r,2)),pct(x.r,2)]]));
  const lq=`Thanh khoản khớp lệnh ${nFl} sàn ${ty(liqAll)}`+(liqAvg?`, ${liqAll>=liqAvg?"cao":"thấp"} hơn bình quân 20 phiên ${pct(Math.abs(liqAll/liqAvg-1),0).replace("+","")}`:"")+` (HOSE ${ty(liq.HOSE.v)}).`;
  p(esc(lq),lq);
  const br=Object.entries(fl).map(([f,x])=>`${f==="UPCOM"?"UPCoM":f}: ${x.u} tăng (${x.ce} trần), ${x.d} giảm (${x.fo} sàn), ${x.z} đứng giá hoặc không giao dịch`);
  H.push(`<div style="margin:2px 0">Độ rộng: ${br.map(esc).join("; ")}.</div>`); T.push("Độ rộng: "+br.join("; ")+".");
  if(fo){ const s=`Khối ngoại ${fo.net>=0?"mua ròng":"bán ròng"} ${ty(Math.abs(fo.net))} (mua ${ty(fo.buy)}, bán ${ty(fo.sell)}).`;
    p(cl(fo.net,s)+(fo.top.length?" Mua ròng nhiều: "+fo.top.map(x=>`<b>${esc(x.code)}</b> ${esc(tyS(x.netVal))}`).join(", ")+".":"")+(fo.bot.length?" Bán ròng nhiều: "+fo.bot.map(x=>`<b>${esc(x.code)}</b> ${esc(tyS(x.netVal))}`).join(", ")+".":""),
      s+(fo.top.length?" Mua ròng nhiều: "+fo.top.map(x=>x.code+" "+tyS(x.netVal)).join(", ")+".":"")+(fo.bot.length?" Bán ròng nhiều: "+fo.bot.map(x=>x.code+" "+tyS(x.netVal)).join(", ")+".":"")); }
  if(lead&&(lead.up.length||lead.dn.length)){ const f=L=>L.map(x=>`${x.c} ${(x.pt>0?"+":"")+nf(x.pt,1)}`).join(", ");
    p(`Kéo VN-Index (điểm, ước tính): ${lead.up.length?cl(1,f(lead.up)):"—"}. Đè VN-Index: ${lead.dn.length?cl(-1,f(lead.dn)):"—"}.`,`Kéo VN-Index (điểm, ước tính): ${f(lead.up)||"—"}. Đè VN-Index: ${f(lead.dn)||"—"}.`); }
  if(secL.length>=6){ const f=L=>L.map(x=>`${x.n} ${pct(x.r)}`).join("; ");
    p(`Ngành tăng mạnh: ${cl(1,f(secL.slice(0,3)))}. Ngành giảm mạnh: ${cl(-1,f(secL.slice(-3).reverse()))}.`,`Ngành tăng mạnh: ${f(secL.slice(0,3))}. Ngành giảm mạnh: ${f(secL.slice(-3).reverse())}.`); }

  if(kind==="pre"){
    if(world&&world.length){ h2("Thế giới qua đêm");
      table(null,world.map(x=>[[esc(x.n),x.n],[nf(x.v,x.v>1000?0:2),nf(x.v,x.v>1000?0:2)],x.bp!=null?[cl(x.bp,(x.bp>0?"+":"")+nf(x.bp,0)+" điểm cơ bản"),(x.bp>0?"+":"")+nf(x.bp,0)+" bp"]:[cl(x.r,pct(x.r,2)),pct(x.r,2)],[`<span style="color:#999">${dm(x.d)}</span>`,dm(x.d)]])); }
    if(fx){ const s=`Tỷ giá USD/VND ${nf(fx.v,0)} (${dm(fx.d)}), ${pct(fx.r,2)} so với ${dm(fx.d0)}.`; p(esc(s),s); }
    h2("Hôm nay ("+dm(today)+")");
    const L=[]; if(exp===today) L.push("Ngày đáo hạn hợp đồng tương lai chỉ số VN30 tháng này.");
    if(ev&&ev.length) for(const x of ev) L.push(x.c+(x.w?" (đang theo dõi)":"")+": "+x.t);
    if(!L.length) L.push("Không có sự kiện đáng chú ý của mã theo dõi hoặc mã vốn hóa từ 10 nghìn tỷ."+(exp>today?" Đáo hạn phái sinh VN30 tháng này: "+dm(exp)+".":""));
    for(const s of L) p("· "+esc(s),"· "+s);
  }
  if(mine.length){ h2("Danh mục theo dõi");
    table(["Mã","Giá","Phiên "+dm(last),"So với MA50","Lãi/lỗ"],mine.slice(0,20).map(x=>[[`<b>${esc(x.c)}</b>${x.held?" ●":""}`,x.c+(x.held?"*":"")],[nf(x.px),nf(x.px)],[cl(x.r,pct(x.r)),pct(x.r)],
      [x.ma?cl(x.px-x.ma,pct(x.px/x.ma-1)):"—",x.ma?pct(x.px/x.ma-1):"—"],[x.pl!=null?cl(x.pl,pct(x.pl)):"",x.pl!=null?pct(x.pl):""]]));
    if(mine.some(x=>x.held)){ H.push(`<div style="font-size:12px;color:#777">● đang nắm giữ; lãi/lỗ so với giá vốn bình quân đã lưu trên trang.</div>`); T.push("* đang nắm giữ"); } }
  if(notes.length){ H.push(`<div style="font-size:12px;color:#999;margin-top:6px">Ghi chú: ${esc(notes.join("; "))}.</div>`); T.push("Ghi chú: "+notes.join("; ")+"."); }

  const head=vni?`VN-Index ${nf(vni.v)} (${pct(vni.r,2)})`:"";
  return {html:`<div style="background:#f6f8fa;border:1px solid #e1e4e8;border-radius:6px;padding:10px 14px;margin:0 0 14px">${H.join("")}</div>`,text:T.join("\n").trim()+"\n",head,last};
}

/* ---------- lịch nghỉ của sở giao dịch (ngoài thứ Bảy, Chủ nhật) ----------
   Nguồn: thông báo lịch nghỉ giao dịch của HOSE (https://www.hsx.vn/vi/lich-giao-dich). Năm 2027: thông báo đăng 11/12/2026 16:39:48.
   Năm 2026 gồm cả ngày hoán đổi 02/01, 31/8 và ngày bổ sung 24/11 (Ngày Văn hóa Việt Nam), đối chiếu với các phiên thật của VN-Index. Sửa danh sách này mỗi năm khi Sở ra thông báo. */
const HOLIDAYS=new Set([
  "2026-01-01","2026-01-02","2026-02-16","2026-02-17","2026-02-18","2026-02-19","2026-02-20","2026-04-27","2026-04-30","2026-05-01","2026-08-31","2026-09-01","2026-09-02","2026-11-24",
  "2027-01-01","2027-02-04","2027-02-05","2027-02-08","2027-02-09","2027-02-10","2027-04-16","2027-04-30","2027-05-03","2027-07-27","2027-09-02","2027-09-03","2027-11-24",
]);
const isTradingDay=iso=>{ const d=new Date(iso+"T00:00:00Z").getUTCDay(); return d>=1&&d<=5&&!HOLIDAYS.has(iso); };

/* ---------- tin đáng chú ý từ RSS CafeF, chọn theo từ khóa liên quan thị trường ---------- */
const RSS={intl:["https://cafef.vn/tai-chinh-quoc-te.rss"],dom:["https://cafef.vn/vi-mo-dau-tu.rss","https://cafef.vn/thi-truong-chung-khoan.rss","https://cafef.vn/tai-chinh-ngan-hang.rss"]};
const KW={intl:/\b(Fed|ECB|BoJ|PBoC|CPI|PMI|GDP|OPEC|DXY|Phố Wall|Dow Jones|S&P|Nasdaq|Nikkei|Trump)\b|lãi suất|lạm phát|việc làm|chứng khoán|giá dầu|dầu thô|giá vàng|đồng đô la|trái phiếu|thuế quan|thuế đối ứng|suy thoái|ngân hàng trung ương|thương chiến|chiến tranh thương mại|giá khí đốt/i,
  dom:/\b(NHNN|FDI|GDP|CPI|VN-Index|UBCKNN|IMF|ADB|World Bank|FTSE|MSCI)\b|Ngân hàng Nhà nước|tỷ giá|lãi suất|tín dụng|thuế quan|thuế đối ứng|xuất khẩu|nhập khẩu|đầu tư công|giải ngân|nâng hạng|khối ngoại|chứng khoán|trái phiếu|Bộ Tài chính|Thủ tướng|Chính phủ|Quốc hội|nghị định|thông tư|bơm ròng|hút ròng|thanh khoản|lạm phát|tăng trưởng/ig};
const SKIP=/\b(cháy|tai nạn|qua đời|bí ẩn|showbiz|ca sĩ|hoa hậu)\b/i;
const unx=s=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#0?39;|&apos;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(+n)).replace(/\s+/g," ").trim();
async function headlines(getText,since){
  const pull=async u=>{ try{ const x=await getText(u); const out=[];
    for(const m of x.matchAll(/<item>([\s\S]*?)<\/item>/g)){ const t=unx((m[1].match(/<title>([\s\S]*?)<\/title>/)||[])[1]||""), l=unx((m[1].match(/<link>([\s\S]*?)<\/link>/)||[])[1]||""), d=Date.parse(unx((m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/)||[])[1]||""));
      if(t&&/^https:\/\//.test(l)&&isFinite(d)&&d>=since) out.push({t,u:l,d}); } return out; }catch(e){ return null; } };
  const res={}, fail=[];
  for(const k of ["intl","dom"]){
    const L=(await Promise.all(RSS[k].map(pull))); if(L.every(x=>x==null)) fail.push(k);
    const seen=new Set();
    res[k]=L.flat().filter(Boolean).filter(x=>!SKIP.test(x.t)&&!seen.has(x.t)&&seen.add(x.t))
      .map(x=>({...x,s:(x.t.match(new RegExp(KW[k].source,"ig"))||[]).length})).filter(x=>x.s>0)
      .sort((a,b)=>b.s-a.s||b.d-a.d).slice(0,k==="intl"?4:5).sort((a,b)=>b.d-a.d);
  }
  res.fail=fail; return res;
}

/* ---------- bản tin sáng: tiêu đề, thông tin đáng chú ý, nhận định phiên trước ---------- */
function morning(d){
  const {last,today,vni,X,liq,liqPrev,fl,fo,lead,secL,world,fx,ev,exp,M,news,mine,notes}=d;
  const H=[], T=[];
  const sec=t=>{ H.push(`<div style="font-size:15px;font-weight:bold;margin:16px 0 6px">${esc(t)}</div>`); T.push("\n"+t); };
  const sub=t=>{ H.push(`<div style="font-weight:bold;margin:8px 0 2px">${esc(t)}</div>`); T.push(t); };
  const ul=L=>{ if(!L.length) return; H.push(`<ul style="margin:2px 0 6px;padding-left:22px">${L.map(x=>`<li style="margin:3px 0">${x[0]}</li>`).join("")}</ul>`); for(const x of L) T.push("• "+x[1]); };
  const para=(h,t)=>{ H.push(`<p style="margin:6px 0;line-height:1.5">${h}</p>`); T.push(t); };
  const lk=x=>[`<a href="${esc(x.u)}" style="color:#0b5394;text-decoration:none">${esc(x.t)}</a> <span style="color:#999">(CafeF, ${new Date(x.d+7*3600e3).toISOString().slice(11,16)} ${dm(new Date(x.d+7*3600e3).toISOString())})</span>`,x.t+" — "+x.u];

  /* số liệu phiên trước */
  const n=X.c.length, c=X.c[n-1], c0=X.c[n-2], lo=X.l[n-1], hi=X.h[n-1], r=vni?vni.r:c/c0-1, ch=c-c0;
  const ma=k=>n>=k?X.c.slice(n-k).reduce((p,x)=>p+x,0)/k:null, ma20=ma(20), ma50=ma(50);
  const lo20=Math.min(...X.l.slice(n-20)), hi20=Math.max(...X.h.slice(n-20));
  const lh=liq.HOSE, lr=lh.avg?lh.v/lh.avg:null, ld=liqPrev?lh.v/liqPrev-1:null;
  const up=r>0, big=Math.abs(r)>=.01;

  /* tiêu đề */
  const verb=Math.abs(r)<.003?"đi ngang":r>=.015?"bật tăng mạnh":r>0?"tăng":r<=-.015?"giảm mạnh":"giảm";
  let tail="";
  if(big&&up&&lr!=null&&lr<1.1) tail="dòng tiền lớn chưa nhập cuộc";
  else if(big&&up&&lr>=1.2) tail="thanh khoản xác nhận đà tăng";
  else if(big&&!up&&lr>=1.2) tail="áp lực bán lan rộng";
  else if(big&&!up&&lr!=null&&lr<.9) tail="lực bán chưa quyết liệt";
  else if(fo&&Math.abs(fo.net)>=5e11) tail="khối ngoại "+(fo.net>0?"mua":"bán")+" ròng mạnh";
  else if(lr!=null) tail="thanh khoản "+(lr>=1.1?"cao":lr<=.9?"thấp":"ngang")+(lr>=1.1||lr<=.9?" hơn":"")+" bình quân";
  const title=`VN-Index ${verb} ${pct(Math.abs(r),2).replace("+","")}${tail?" – "+tail:""}`.toUpperCase();

  H.push(`<div style="font-weight:bold;font-size:15px">BẢN TIN SÁNG ${today.split("-").reverse().join("/")}</div><div style="font-weight:bold;font-size:15px;margin:2px 0 8px">${esc(title)}</div>`);
  T.push("BẢN TIN SÁNG "+today.split("-").reverse().join("/")+"\n"+title);
  para(`Chúc bạn một ngày giao dịch thuận lợi. VietStride gửi bản tin thị trường ngày ${today.split("-").reverse().join("/")}.`,`Chúc bạn một ngày giao dịch thuận lợi. VietStride gửi bản tin thị trường ngày ${today.split("-").reverse().join("/")}.`);

  /* 1. thông tin đáng chú ý */
  sec("1. Thông tin đáng chú ý");
  sub("Quốc tế:");
  const W=k=>(world||[]).find(x=>x.n===k), I=[];
  const us=["S&P 500","Nasdaq","Dow Jones"].map(W).filter(Boolean);
  if(us.length){ const avg=us.reduce((p,x)=>p+x.r,0)/us.length, mood=Math.abs(avg)<.002?"gần như đi ngang":avg>0?(avg>=.01?"tăng mạnh":"tăng"):(avg<=-.01?"giảm mạnh":"giảm");
    const s=`Chứng khoán Mỹ phiên ${dm(us[0].d)} ${mood}: `+us.map(x=>x.n+" "+pct(x.r,2)).join(", ")+".";
    I.push([esc(`Chứng khoán Mỹ phiên ${dm(us[0].d)} ${mood}: `)+us.map(x=>esc(x.n)+" "+`<span style="color:${col(x.r)}">${pct(x.r,2)}</span>`).join(", ")+".",s]); }
  const oil=W("Dầu Brent")||W("Dầu WTI"), gold=W("Vàng"), dxy=W("Chỉ số USD (DXY)"), tnx=W("Lợi suất TPCP Mỹ 10 năm"), nk=W("Nikkei 225");
  const one=(x,unit,lbl)=>x?`${lbl||x.n} ${x.r>=0?"tăng":"giảm"} ${pct(Math.abs(x.r),2).replace("+","")} lên ${nf(x.v,2)}${unit}`.replace(/giảm (.*) lên/,"giảm $1 xuống"):null;
  const cm=[one(oil," USD/thùng","Giá dầu "+(oil&&oil.n==="Dầu Brent"?"Brent":"WTI")),one(gold," USD/ounce","Giá vàng")].filter(Boolean);
  if(cm.length){ const s=cm.join("; ")+"."; I.push([esc(s),s]); }
  const fin=[dxy?one(dxy,"","Chỉ số USD (DXY)"):null,tnx?`lợi suất TPCP Mỹ 10 năm ${nf(tnx.v,2)}% (${tnx.bp>0?"+":""}${nf(tnx.bp,0)} điểm cơ bản)`:null,nk?one(nk,"","Nikkei 225"):null].filter(Boolean);
  if(fin.length){ const s=fin.join("; ").replace(/^./,x=>x.toUpperCase())+"."; I.push([esc(s),s]); }
  const dff=M&&M.fred&&M.fred.DFF, fr=M&&Array.isArray(M.fomc)&&M.fomc[0];
  if(fr&&num(fr[1])&&num(fr[2])){ const s=`Biên lãi suất mục tiêu của Fed: ${nf(fr[1],2)}–${nf(fr[2],2)}% (quyết định FOMC ngày ${dm(fr[0])}/${fr[0].slice(0,4)}).`; I.push([esc(s),s]); }
  if(Array.isArray(dff)&&dff.length){ const s=`Lãi suất quỹ liên bang hiệu dụng (EFFR, bình quân tuần): ${nf(dff[dff.length-1][1],2)}% (${(M.fsrc&&M.fsrc.DFF)||"FRED"}, tuần kết thúc ${dm(dff[dff.length-1][0])}).`; I.push([esc(s),s]); }
  ul(I);
  if(news&&news.intl&&news.intl.length){ H.push(`<div style="color:#555;margin:2px 0">Tin quốc tế qua đêm:</div>`); T.push("Tin quốc tế qua đêm:"); ul(news.intl.map(lk)); }
  sub("Trong nước:");
  const D=[];
  if(fx){ const s=`Tỷ giá USD/VND ${nf(fx.v,0)} đồng (${dm(fx.d)}), ${Math.abs(fx.r)<.0005?"đi ngang":(fx.r>0?"tăng ":"giảm ")+pct(Math.abs(fx.r),2).replace("+","")} so với ${dm(fx.d0)}.`; D.push([esc(s),s]); }
  const ns=M&&Array.isArray(M.nso)&&M.nso[0];
  if(ns&&ns.d){ const [yy,mm,dd]=/^\d{4}-/.test(ns.d)?ns.d.slice(0,10).split("-"):(([a,b,c])=>[c,a,b])(ns.d.split("/")), age=(Date.parse(today)-Date.parse(yy+"-"+mm+"-"+dd))/864e5;
    if(age>=0&&age<=7){ const parts=[num(ns.cpi)?"CPI "+nf(ns.cpi,2)+"% so với cùng kỳ":null,num(ns.iip)?"chỉ số sản xuất công nghiệp +"+nf(ns.iip,1)+"%":null].filter(Boolean);
      if(parts.length){ const s=`Cục Thống kê (${dd}/${mm}): `+parts.join(", ")+"."; D.push([`<a href="${esc(ns.url)}" style="color:#0b5394;text-decoration:none">Cục Thống kê</a> (${dd}/${mm}): `+esc(parts.join(", "))+".",s]); } } }
  ul(D);
  if(news&&news.dom&&news.dom.length){ H.push(`<div style="color:#555;margin:2px 0">Tin trong nước đáng chú ý:</div>`); T.push("Tin trong nước đáng chú ý:"); ul(news.dom.map(lk)); }
  if(news&&news.fail&&news.fail.length) notes.push("không đọc được tin "+news.fail.map(k=>k==="intl"?"quốc tế":"trong nước").join(", "));

  /* 2. nhận định thị trường */
  sec("2. Nhận định thị trường");
  const path=up&&lo<c0*(1-.004)?`, có lúc lùi về ${nf(lo)} điểm trước khi đảo chiều tăng`:!up&&hi>c0*(1+.004)?`, có lúc lên ${nf(hi)} điểm nhưng không giữ được đà tăng`:`, dao động trong biên ${nf(lo)}–${nf(hi)} điểm`;
  const h=fl.HOSE, brd=h.u>h.d*1.5?"độ rộng nghiêng hẳn về bên mua":h.d>h.u*1.5?"độ rộng nghiêng hẳn về bên bán":"độ rộng cân bằng";
  let s1=`VN-Index phiên ${dm(last)} đóng cửa tại ${nf(c)} điểm, ${ch>=0?"tăng":"giảm"} ${nf(Math.abs(ch))} điểm (${pct(r,2)})${path}. Trên HOSE có ${h.u} mã tăng (${h.ce} mã trần) và ${h.d} mã giảm (${h.fo} mã sàn), ${brd}.`;
  para(esc(s1),s1);
  const lead2=lead&&(up?lead.up:lead.dn), s2=[];
  if(lead2&&lead2.length) s2.push(`${lead2.slice(0,4).map(x=>x.c).join(", ")} ${up?"dẫn dắt đà tăng":"gây áp lực lớn nhất"} (ước tính ${lead2.slice(0,4).map(x=>(x.pt>0?"+":"")+nf(x.pt,1)).join(", ")} điểm).`);
  if(secL&&secL.length>=6) s2.push(`Ngành tăng mạnh nhất: ${secL.slice(0,3).map(x=>x.n+" "+pct(x.r)).join(", ")}; yếu nhất: ${secL.slice(-3).reverse().map(x=>x.n+" "+pct(x.r)).join(", ")}.`);
  if(fo){ const sf=`Khối ngoại ${fo.hose>=0?"mua":"bán"} ròng khoảng ${ty(Math.abs(fo.hose))} đồng trên HOSE`+(num(fo.mvd)?` (nhóm chuyển từ HNX ${fo.mvd>=0?"mua":"bán"} ròng ${ty(Math.abs(fo.mvd))} đồng, HOSE cũ ${fo.hose-fo.mvd>=0?"mua":"bán"} ròng ${ty(Math.abs(fo.hose-fo.mvd))} đồng)`:"")+((fo.hose>=0?fo.top:fo.bot).length?`, tập trung vào ${(fo.hose>=0?fo.top:fo.bot).slice(0,4).map(x=>x.code).join(", ")}`:"")+"."; s2.push(sf); }
  if(s2.length){ const t=s2.join(" "); para(esc(t),t); }
  if(lh.v){ let t=`Về thanh khoản: giá trị khớp lệnh trên HOSE đạt khoảng ${ty(lh.v)} đồng`+(ld!=null?`, ${ld>=0?"tăng":"giảm"} ${pct(Math.abs(ld),0).replace("+","")} so với phiên trước`:"")+(lr!=null?` và ${lr>=1?"cao":"thấp"} hơn ${pct(Math.abs(lr-1),0).replace("+","")} so với bình quân 20 phiên`:"")+".";
    if(big&&up&&lr<1.1) t+=" Chỉ số tăng mạnh nhưng thanh khoản chỉ quanh mức bình quân, cho thấy dòng tiền lớn chưa thực sự nhập cuộc.";
    else if(big&&up&&lr>=1.2) t+=" Đà tăng đi kèm thanh khoản cao hơn bình quân, dòng tiền xác nhận xu hướng.";
    else if(big&&!up&&lr>=1.2) t+=" Giảm mạnh kèm thanh khoản cao cho thấy áp lực bán chủ động lớn.";
    else if(big&&!up&&lr<.9) t+=" Chỉ số giảm nhưng thanh khoản thấp, lực bán chưa lan rộng.";
    H.push(`<p style="margin:6px 0;line-height:1.5"><b>Về thanh khoản:</b> ${esc(t.replace(/^Về thanh khoản: /,""))}</p>`); T.push(t); }
  if(ma20&&ma50){ const pos=(x,nm)=>`${c>=x?"trên":"dưới"} ${nm} (${nf(x)})`;
    const t=`Về kỹ thuật: VN-Index đang ${pos(ma20,"MA20")} và ${pos(ma50,"MA50")}. Vùng hỗ trợ gần là đáy 20 phiên quanh ${nf(lo20)} điểm, kháng cự là đỉnh 20 phiên quanh ${nf(hi20)} điểm.`;
    H.push(`<p style="margin:6px 0;line-height:1.5"><b>Về kỹ thuật:</b> ${esc(t.replace(/^Về kỹ thuật: /,""))}</p>`); T.push(t); }

  /* 3. hôm nay */
  const E=[]; if(exp===today) E.push("Ngày đáo hạn hợp đồng tương lai chỉ số VN30 tháng này.");
  if(ev&&ev.length) for(const x of ev) E.push(x.c+(x.w?" (đang theo dõi)":"")+": "+x.t);
  if(E.length){ sec("3. Sự kiện hôm nay"); ul(E.map(s=>[esc(s),s])); }
  if(mine&&mine.length){ const mv=mine.filter(x=>Math.abs(x.r)>=.03||x.held).slice(0,8);
    if(mv.length){ sec((E.length?"4":"3")+". Danh mục theo dõi"); ul(mv.map(x=>{ const s=`${x.c}${x.held?" (đang nắm giữ)":""}: ${nf(x.px)} (${pct(x.r)} phiên ${dm(last)})`+(x.ma?`, ${x.px>=x.ma?"trên":"dưới"} MA50`:"")+(x.pl!=null?`, lãi/lỗ ${pct(x.pl)}`:"")+"."; return [esc(s),s]; })); } }

  H.push(`<p style="font-size:12px;color:#777;margin-top:14px">Nhận định được tạo tự động theo quy tắc từ số liệu (giá, thanh khoản khớp lệnh, khối ngoại); đóng góp điểm là ước tính theo vốn hóa. Tin tức lấy từ RSS CafeF và chọn theo từ khóa. Thông tin tham khảo, không phải khuyến nghị đầu tư.${notes.length?" Ghi chú: "+esc(notes.join("; "))+".":""}</p>`);
  T.push("\nNhận định tạo tự động theo quy tắc; thông tin tham khảo, không phải khuyến nghị đầu tư."+(notes.length?" Ghi chú: "+notes.join("; ")+".":""));
  return {html:`<div style="font-family:Arial,sans-serif;font-size:14px;color:#222;max-width:720px">${H.join("")}</div>`,text:T.join("\n").trim()+"\n",title,head:title,last};
}

module.exports={build,expiry,HOLIDAYS,isTradingDay,headlines};
