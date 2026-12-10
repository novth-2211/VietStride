/* VietStride: phần tổng hợp thị trường ở đầu bản tin email (alerts-run.js).
   - Sau phiên ("post"): chỉ số, thanh khoản so với bình quân 20 phiên, độ rộng, khối ngoại, ngành tăng/giảm mạnh, mã kéo/đè VN-Index,
     mã theo dõi và đang nắm giữ.
   - Trước giờ mở cửa ("pre"): tóm tắt phiên trước, thị trường thế giới qua đêm, tỷ giá, sự kiện doanh nghiệp hôm nay, mã theo dõi.
   Nguồn: universe.json và data/h-<chữ cái>.json của trang (giá đóng cửa đã điều chỉnh, 260 phiên), VNDirect (khối ngoại, sự kiện),
   Yahoo Finance (thị trường thế giới), macro.json (tỷ giá). Nguồn nào lỗi thì bỏ mục đó, ghi chú trong bản tin.
   Đóng góp điểm vào VN-Index là ước tính: vốn hóa hiện tại × % thay đổi, không có số cổ phiếu tính chỉ số (free float). */
"use strict";
const VND="https://api-finfo.vndirect.com.vn/v4";
const BAND={HOSE:.07,HNX:.10,UPCOM:.15};
const IDX=[["VNINDEX","VN-Index"],["VN30","VN30"],["HNX","HNX-Index"],["UPCOM","UPCoM-Index"]];
const WORLD=[["^GSPC","S&P 500"],["^IXIC","Nasdaq"],["^DJI","Dow Jones"],["^N225","Nikkei 225"],["DX-Y.NYB","Chỉ số USD (DXY)"],["^TNX","Lợi suất TPCP Mỹ 10 năm"],
  ["CL=F","Dầu WTI"],["BZ=F","Dầu Brent"],["GC=F","Vàng"]];

const num=x=>x!=null&&isFinite(x);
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
  for(const c in SER){
    const s=SER[c], inf=INFO[c]; if(!inf||!fl[inf.f]) continue;
    for(let j=0;j<21;j++){ const i=at(s,N-1-j); if(i>=0&&s.v[i]>0) day[j][inf.f]+=s.c[i]*s.v[i]*1000; }
    const i1=at(s,N-1), i0=at(s,N-2); if(i1<0||i0<0||!(s.c[i0]>0)) continue;
    const r=s.c[i1]/s.c[i0]-1, F=fl[inf.f], b=BAND[inf.f];
    if(!(s.v[i1]>0)){ F.z++; continue; }
    if(r>1e-9) F.u++; else if(r<-1e-9) F.d++; else F.z++;
    if(r>=b-.003) F.ce++; else if(r<=-b+.003) F.fo++;
    F.val+=s.c[i1]*s.v[i1]*1000;
    const mc=inf.fu&&inf.fu.mcap>0?inf.fu.mcap:null;
    rows.push({c,f:inf.f,i:inf.i,r,px:s.c[i1],val:s.c[i1]*s.v[i1]*1000,mc});
  }
  const liq={}; for(const f in fl){ const avg=day.slice(1).reduce((p,x)=>p+x[f],0)/20; liq[f]={v:day[0][f],avg,r:avg?day[0][f]/avg-1:null}; }
  const liqAll=day[0].HOSE+day[0].HNX+day[0].UPCOM, liqAvg=liq.HOSE.avg+liq.HNX.avg+liq.UPCOM.avg;

  /* chỉ số */
  const idx=IDX.map(([k,n])=>{ const X=uni.indices&&uni.indices[k]; if(!X||!X.c||X.c.length<2) return null; const a=X.c[X.c.length-2], b=X.c[X.c.length-1]; return {n,v:b,ch:b-a,r:b/a-1}; }).filter(Boolean);
  const vni=idx.find(x=>x.n==="VN-Index");

  /* ngành: bình quân theo vốn hóa */
  const sec={}; for(const x of rows){ if(!x.i||!x.mc) continue; const s=sec[x.i]=sec[x.i]||{w:0,rw:0,n:0}; s.w+=x.mc; s.rw+=x.mc*x.r; s.n++; }
  const secL=Object.entries(sec).filter(([,s])=>s.n>=3).map(([k,s])=>({n:k,r:s.rw/s.w})).sort((a,b)=>b.r-a.r);

  /* đóng góp điểm vào VN-Index (ước tính) */
  let lead=null;
  if(vni){ const H=rows.filter(x=>x.f==="HOSE"&&x.mc), base=H.reduce((p,x)=>p+x.mc/(1+x.r),0), ix0=vni.v-vni.ch;
    if(base>0){ for(const x of H) x.pt=ix0*(x.mc/(1+x.r))/base*x.r; const srt=H.slice().sort((a,b)=>b.pt-a.pt); lead={up:srt.slice(0,5).filter(x=>x.pt>0),dn:srt.slice(-5).reverse().filter(x=>x.pt<0)}; } }

  /* khối ngoại phiên gần nhất */
  let fo=null;
  try{ const j=await get(VND+"/foreigns?q=type:STOCK~tradingDate:"+last+"&size=5000&fields=code,netVal,buyVal,sellVal");
    const L=((j&&j.data)||[]).filter(x=>INFO[x.code]);
    if(L.length){ const net=L.reduce((p,x)=>p+(x.netVal||0),0), srt=L.slice().sort((a,b)=>(b.netVal||0)-(a.netVal||0));
      fo={net,buy:L.reduce((p,x)=>p+(x.buyVal||0),0),sell:L.reduce((p,x)=>p+(x.sellVal||0),0),top:srt.slice(0,5).filter(x=>x.netVal>0),bot:srt.slice(-5).reverse().filter(x=>x.netVal<0)}; }
    else notes.push("chưa có số liệu khối ngoại phiên "+dm(last));
  }catch(e){ notes.push("không đọc được khối ngoại"); }

  /* mã theo dõi, đang nắm giữ */
  const mine=[...W].map(c=>{ const s=SER[c]; if(!s) return null; const i1=at(s,N-1), i0=at(s,N-2); if(i1<0||i0<0) return null;
    let ma=null; if(i1>=49){ let t=0; for(let q=i1-49;q<=i1;q++) t+=s.c[q]; ma=t/50; }
    const lots=hold[c]||[], q=lots.reduce((p,x)=>p+(+x.q||0),0), cost=q?lots.reduce((p,x)=>p+(+x.p||0)*(+x.q||0),0)/q:null;
    return {c,px:s.c[i1],r:s.c[i1]/s.c[i0]-1,ma,held:q>0,pl:cost?s.c[i1]/cost-1:null}; }).filter(Boolean).sort((a,b)=>(b.held-a.held)||Math.abs(b.r)-Math.abs(a.r));

  /* ---------- riêng bản tin trước giờ mở cửa ---------- */
  let world=null, fx=null, ev=null;
  if(kind==="pre"){
    world=(await Promise.all(WORLD.map(async([sym,n])=>{ try{
      const j=await get("https://query1.finance.yahoo.com/v8/finance/chart/"+encodeURIComponent(sym)+"?range=5d&interval=1d"), R=j&&j.chart&&j.chart.result&&j.chart.result[0];
      const t=R.timestamp||[], c=R.indicators.quote[0].close||[], P=[]; for(let i=0;i<c.length;i++) if(num(c[i])) P.push([t[i],c[i]]);
      if(P.length<2) return null; const a=P[P.length-2][1], b=P[P.length-1][1];
      return {n,v:b,r:sym==="^TNX"?null:b/a-1,bp:sym==="^TNX"?(b-a)*100:null,d:new Date(P[P.length-1][0]*1000).toISOString().slice(0,10)};
    }catch(e){ return null; } }))).filter(Boolean);
    if(world.length<WORLD.length) notes.push("thiếu "+(WORLD.length-world.length)+" chỉ số thế giới");
    try{ const M=await get(SITE+"/data/macro.json"), U=M&&M.com&&M.com.USD_VND; if(Array.isArray(U)&&U.length>=2){ const a=U[U.length-2], b=U[U.length-1]; fx={v:b[1],d:b[0],r:b[1]/a[1]-1,d0:a[0]}; } }catch(e){}
    try{ const j=await get(VND+"/events?q=locale:VN~effectiveDate:"+today+"&size=500&fields=code,type,typeDesc,note,effectiveDate");
      ev=((j&&j.data)||[]).filter(x=>INFO[x.code]&&(W.has(x.code)||((INFO[x.code].fu||{}).mcap||0)>=1e13))
        .map(x=>({c:x.code,t:String(x.typeDesc||x.type||"").trim(),w:W.has(x.code)})).sort((a,b)=>b.w-a.w).slice(0,15);
    }catch(e){ notes.push("không đọc được lịch sự kiện"); }
  }
  const exp=expiry(today), stale=kind==="post"&&last!==today;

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
  const lq=`Thanh khoản khớp lệnh 3 sàn ${ty(liqAll)}`+(liqAvg?`, ${liqAll>=liqAvg?"cao":"thấp"} hơn bình quân 20 phiên ${pct(Math.abs(liqAll/liqAvg-1),0).replace("+","")}`:"")+` (HOSE ${ty(liq.HOSE.v)}).`;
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

module.exports={build,expiry};
