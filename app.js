/* VietStride: tổng quan thị trường, bảng điện, danh sách theo dõi, bộ lọc tín hiệu, phân tích mã.
   Dữ liệu lịch sử đi kèm trang (data/), dữ liệu trong phiên lấy trực tiếp từ API công khai của VNDirect và VPS. */
(() => {
"use strict";
const STYLES = {
  balanced:{trend:1,mom:1,value:1,quality:1,breakout:1},
  value:{trend:.5,mom:.5,value:2,quality:2,breakout:0},
  tech:{trend:2,mom:1.5,value:0,quality:0,breakout:2}
};
const BAND_PCT = {HOSE:.07, HNX:.10, UPCOM:.15};
const LS = "hose-signal-book-v2";
const PAGE = 50;
const VND = "https://api-finfo.vndirect.com.vn/v4/";
const DCH = "https://dchart-api.vndirect.com.vn/dchart/history";
const VPS = "https://bgapidatafeed.vps.com.vn/";
const IDX = [
  {s:"VNINDEX",n:"VN-Index",mc:"10",grp:"HOSE"},
  {s:"VN30",n:"VN30",mc:"11",grp:"VN30"},
  {s:"HNX",n:"HNX-Index",mc:"02",grp:"HNX"},
  {s:"UPCOM",n:"UPCoM-Index",mc:"03",grp:"UPCOM"}
];
const SIGDEF = {
  breakout:["buy","Phá nền"], golden:["buy","Giao cắt vàng"], macdUp:["buy","MACD cắt lên"], ma50Up:["buy","Vượt MA50"], pullback:["buy","Về hỗ trợ MA50"], rsiUp:["buy","Thoát quá bán"],
  stop:["sell","Cắt lỗ động"], breakdown:["sell","Thủng nền"], death:["sell","Giao cắt tử thần"], ma200Dn:["sell","Thủng MA200"], ma50Dn:["sell","Thủng MA50"], macdDn:["sell","MACD cắt xuống"], rsiDn:["sell","Rời quá mua"]
};
const CRIT = ["Xu hướng","Động lượng","Định giá","Chất lượng","Phá nền"];
const $ = id => document.getElementById(id);
const ls = { get(k,d){ try{ const v=localStorage.getItem(LS+":"+k); return v==null?d:JSON.parse(v); }catch(e){ return d; } }, set(k,v){ try{ localStorage.setItem(LS+":"+k,JSON.stringify(v)); }catch(e){} if(ls.onSet) ls.onSet(k); } };

let U=null, D=[], SER={}, INFO={}, A={}, BAND={}, bandDate=null;
let selected = ls.get("sel","FPT"), sortKey="score", sortDir=-1, sig="all", floorF="all", page=0, indMode="rsi";
let style = ls.get("style","balanced"); if(!STYLES[style]) style="balanced";
let stars = new Set(ls.get("stars",[]));
let tab = "overview";
const OV = {idx:ls.get("idx","VNINDEX"), range:ls.get("range","126"), mov:"up", movFloor:"all", lead:"VNINDEX", notMin:3, secSort:"d1", fMode:"1", news:"market", ev:"next", evType:""};
let INTRA={}, LIQ=null, FOREIGN=null, FOREIGN1=null, NEWS={}, EVENTS=null, LIVEIDX={};
$("style").value=style;

/* ---------- format ---------- */
const nf=(d)=>new Intl.NumberFormat("vi-VN",{minimumFractionDigits:d,maximumFractionDigits:d});
const f2=nf(2), f1=nf(1), f0=nf(0);
const pct=(x,d=2)=>x==null||!isFinite(x)?"—":(x>0?"+":"")+nf(d).format(x*100)+"%";
const cls=x=>x>0.00001?"up":x<-0.00001?"down":"flat";
const vol=v=>v>=1e6?f2.format(v/1e6)+" tr":f0.format(v);
const big=v=>Math.abs(v)>=1e12?f1.format(v/1e12)+" nghìn tỷ":f0.format(v/1e9)+" tỷ";
const ty=v=>v>=1e9?f1.format(v/1e9)+" tỷ":f0.format(v/1e6)+" tr";
const tyS=v=>(v>0?"+":v<0?"−":"")+f1.format(Math.abs(v)/1e9)+" tỷ";
const money=(v,sg)=>{ const a=Math.abs(v), s=sg?(v>0?"+":v<0?"−":""):(v<0?"−":""); return s+(a>=1e9?f2.format(a/1e9)+" tỷ":a>=1e6?f1.format(a/1e6)+" tr":f0.format(a)+" đ"); };
const dstr=t=>new Date(t*1000).toLocaleDateString("vi-VN",{timeZone:"UTC",day:"2-digit",month:"2-digit",year:"numeric"});
const iso=t=>new Date(t*1000).toISOString().slice(0,10);
const vnNow=()=>new Date(Date.now()+7*3600e3);
const todayIso=()=>vnNow().toISOString().slice(0,10);
const isoAdd=n=>new Date(Date.now()+7*3600e3+n*86400e3).toISOString().slice(0,10);
const dm=s=>s?s.slice(8,10)+"/"+s.slice(5,7):"";
const dmy=s=>s?s.slice(8,10)+"/"+s.slice(5,7)+"/"+s.slice(0,4):"";
function el(tag,attrs,...kids){const e=document.createElement(tag);if(attrs)for(const k in attrs){if(attrs[k]==null)continue;if(k==="class")e.className=attrs[k];else if(k==="text")e.textContent=attrs[k];else e.setAttribute(k,attrs[k]);}for(const k of kids)if(k!=null&&k!==false)e.append(k);return e;}
function css(n){return getComputedStyle(document.documentElement).getPropertyValue(n).trim();}
const plain=h=>{ if(!h) return ""; try{ return (new DOMParser().parseFromString(String(h),"text/html").body.textContent||"").replace(/\s+/g," ").trim(); }catch(e){ return ""; } };
const safeUrl=u=>typeof u==="string"&&/^https?:\/\//i.test(u)?u:null;
const codeBtn=c=>el("button",{class:"code-btn",type:"button","data-open":c,text:c});
const starBtn=c=>el("button",{class:"star",type:"button","aria-pressed":String(stars.has(c)),"aria-label":(stars.has(c)?"Bỏ theo dõi ":"Theo dõi ")+c,"data-star":c,text:"★"});
const floorTag=f=>el("span",{class:"floor-tag",text:f==="UPCOM"?"UPC":f});
function symCell(code,withStar=true){ const inf=INFO[code]||{}; return el("td",{class:"l"},withStar?starBtn(code):null,el("span",{class:"sym",text:code}),floorTag(inf.f),el("span",{class:"sect",text:inf.i||inf.n||""})); }
function critDots(r){ const w=el("span",{class:"crit","aria-hidden":"true"}); (r.crit||[]).forEach((on,k)=>w.append(el("i",{class:on?"on":"",title:CRIT[k]+(on?": đạt":": chưa đạt")}))); return w; }
const loadingEl=t=>el("div",{class:"loading",text:t});
const emptyEl=t=>el("div",{class:"empty",text:t});

/* ---------- indicators ---------- */
function sma(a,n){const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n;}return o;}
function ema(a,n){const o=new Array(a.length).fill(null);const k=2/(n+1);let p=null;for(let i=0;i<a.length;i++){if(a[i]==null)continue;p=p==null?a[i]:a[i]*k+p*(1-k);o[i]=p;}return o;}
function rsi(c,n=14){const o=new Array(c.length).fill(null);let g=0,l=0;for(let i=1;i<c.length;i++){const d=c[i]-c[i-1];const up=Math.max(d,0),dn=Math.max(-d,0);if(i<=n){g+=up;l+=dn;if(i===n){g/=n;l/=n;o[i]=l===0?100:100-100/(1+g/l);}}else{g=(g*(n-1)+up)/n;l=(l*(n-1)+dn)/n;o[i]=l===0?100:100-100/(1+g/l);}}return o;}
function macd(c){const e12=ema(c,12),e26=ema(c,26);const m=c.map((_,i)=>i>=25?e12[i]-e26[i]:null);const sg=new Array(c.length).fill(null);let p=null;for(let i=25;i<c.length;i++){p=p==null?m[i]:m[i]*.2+p*.8;if(i>=33)sg[i]=p;}return{m,sig:sg,h:m.map((x,i)=>x!=null&&sg[i]!=null?x-sg[i]:null)};}
function stdev(a,n,mean){const o=new Array(a.length).fill(null);for(let i=n-1;i<a.length;i++){let s=0;for(let j=i-n+1;j<=i;j++)s+=(a[j]-mean[i])**2;o[i]=Math.sqrt(s/n);}return o;}
function atr(h,l,c,n=14){const tr=c.map((_,i)=>i===0?h[0]-l[0]:Math.max(h[i]-l[i],Math.abs(h[i]-c[i-1]),Math.abs(l[i]-c[i-1])));const o=new Array(c.length).fill(null);let p=null;for(let i=n-1;i<c.length;i++){p=i===n-1?tr.slice(0,n).reduce((a,b)=>a+b,0)/n:(p*(n-1)+tr[i])/n;o[i]=p;}return o;}
const maxOf=(a,s,e)=>{let m=-Infinity;for(let i=Math.max(0,s);i<e;i++)if(a[i]>m)m=a[i];return m;};
const minOf=(a,s,e)=>{let m=Infinity;for(let i=Math.max(0,s);i<e;i++)if(a[i]<m)m=a[i];return m;};

function tick(p,floor){ if(floor!=="HOSE") return 0.1; return p<10?0.01:p<50?0.05:0.1; }
function limits(code,ref){
  const inf=INFO[code];
  if(BAND[code] && bandDate===D[D.length-1]) return {ref:BAND[code][0],ceil:BAND[code][1],flo:BAND[code][2]};
  const p=BAND_PCT[inf.f]||.07, t1=tick(ref*(1+p),inf.f), t2=tick(ref*(1-p),inf.f);
  return {ref, ceil:Math.floor(ref*(1+p)/t1+1e-9)*t1, flo:Math.ceil(ref*(1-p)/t2-1e-9)*t2};
}

/* ---------- analysis ---------- */
function analyse(code, full){
  const s=SER[code], inf=INFO[code], f=inf.fu||{};
  const c=s.c, h=s.h, l=s.l, v=s.v, n=c.length, i=n-1;
  if(n<2) return null;
  const px=c[i], prev=c[i-1];
  let gt=0,k=0; for(let q=Math.max(0,n-20);q<n;q++){gt+=c[q]*v[q]*1000;k++;} gt/=k||1;
  const pbLive = f.pb!=null && inf.fpx ? f.pb*px/inf.fpx : f.pb;
  const eps=f.eps, peLive = eps>0? px*1000/eps : null;
  const bv=(pbLive&&pbLive>0)?px/pbLive:null;
  const graham=(eps>0&&bv>0)?Math.sqrt(22.5*(eps/1000)*bv):null;
  const chg=b=>n>b&&c[i-b]?px/c[i-b]-1:null;
  const base={code,px,prev,d1:prev?px/prev-1:0,w1:chg(5),m1:chg(21),m3:chg(63),pe:peLive,pb:pbLive,roe:f.roe,eps,bv,graham,gt,v:v[i],val:px*v[i]*1000,
    mcap:f.mcap&&inf.fpx?f.mcap*px/inf.fpx:f.mcap,sig:[],crit:[],critN:0};
  if(n<30){ return Object.assign(base,{rsi:null,score:null,methods:[],short:true}); }
  const ma20=sma(c,20), ma50=sma(c,50), ma200=sma(c,200), r=rsi(c), md=macd(c), at=atr(h,l,c), av20=sma(v,20);
  const R=r[i], H=md.h[i], Hp=md.h[i-1];
  const hi52=maxOf(h,n-250,n), lo52=minOf(l,n-250,n);
  const vr=av20[i-1]?v[i]/av20[i-1]:null;
  const methods=[];
  let golden=false, death=false;
  { let sc=0; const pts=[]; const m50=ma50[i], m200=ma200[i];
    if(m50!=null){ if(px>m50){sc++;pts.push("Giá trên MA50 ("+f2.format(m50)+")");} else {sc--;pts.push("Giá dưới MA50 ("+f2.format(m50)+")");} }
    if(m200!=null&&m50!=null){ if(m50>m200){sc++;pts.push("MA50 trên MA200: xu hướng dài hạn tăng");} else {sc--;pts.push("MA50 dưới MA200: xu hướng dài hạn giảm");}
      for(let q=Math.max(1,i-10);q<=i;q++){ if(ma200[q-1]!=null){ if(ma50[q-1]<=ma200[q-1]&&ma50[q]>ma200[q]){ pts.push("Giao cắt vàng trong 10 phiên gần đây"); if(q>=i-4) golden=true; } if(ma50[q-1]>=ma200[q-1]&&ma50[q]<ma200[q]){ pts.push("Giao cắt tử thần trong 10 phiên gần đây"); if(q>=i-4) death=true; } } } }
    else pts.push("Chưa đủ 200 phiên để tính MA200");
    methods.push({k:"trend",name:"Xu hướng (đường MA)",score:sc,pts}); }
  { let sc=0; const pts=[];
    if(R<30){sc++;pts.push("RSI "+f1.format(R)+": vùng quá bán, dễ hồi kỹ thuật");}
    else if(R>70){sc--;pts.push("RSI "+f1.format(R)+": vùng quá mua, rủi ro điều chỉnh");}
    else pts.push("RSI "+f1.format(R)+": trung tính");
    if(H!=null&&Hp!=null){ if(H>0&&H>=Hp){sc++;pts.push("MACD trên đường tín hiệu và đang mở rộng");} else if(H<0&&H<=Hp){sc--;pts.push("MACD dưới đường tín hiệu và đang xấu đi");} else pts.push(H>0?"MACD dương nhưng động lượng chậm lại":"MACD âm nhưng đà giảm đang thu hẹp"); }
    methods.push({k:"mom",name:"Động lượng (RSI, MACD)",score:sc,pts}); }
  { let sc=0; const pts=[];
    if(graham){ const mos=graham/px-1; sc=mos>=.3?2:mos>=0?1:mos>=-.3?0:-1; pts.push("Giá trị Graham ≈ "+f2.format(graham)+" (biên an toàn "+pct(mos,0)+")"); }
    else { sc=-1; pts.push("EPS âm hoặc thiếu dữ liệu: không áp dụng công thức Graham"); }
    if(peLive!=null){ pts.push("P/E "+f1.format(peLive)+(peLive<10?": rẻ so với thị trường":peLive>20?": đắt":": hợp lý")); if(peLive>25) sc=Math.max(-2,sc-1); }
    if(pbLive!=null) pts.push("P/B "+f2.format(pbLive));
    methods.push({k:"value",name:"Định giá (Benjamin Graham)",score:sc,pts}); }
  { let sc=0; const pts=[];
    if(f.roe!=null){ sc=f.roe>=.2?2:f.roe>=.15?1:f.roe>=.1?0:-1; pts.push("ROE "+f1.format(f.roe*100)+"% (ngưỡng tốt ≥ 15%)"); } else pts.push("Thiếu dữ liệu ROE");
    if(f.roa!=null) pts.push("ROA "+f1.format(f.roa*100)+"%");
    if(f.fsDate) pts.push("Theo BCTC đến "+f.fsDate.split("-").reverse().join("/"));
    methods.push({k:"quality",name:"Chất lượng doanh nghiệp",score:sc,pts}); }
  const boxHi=maxOf(h,i-20,i), boxLo=minOf(l,i-20,i), vrr=vr==null?1:vr;
  { let sc=0; const pts=[];
    pts.push("Hộp 20 phiên: "+f2.format(boxLo)+" – "+f2.format(boxHi));
    if(px>boxHi&&vrr>=1.5){sc=2;pts.push("Vượt đỉnh hộp với khối lượng gấp "+f1.format(vrr)+" lần trung bình");}
    else if(px>boxHi){sc=1;pts.push("Vượt đỉnh hộp nhưng khối lượng chưa xác nhận");}
    else if(px<boxLo){sc=-2;pts.push("Thủng đáy hộp: tín hiệu thoát hàng");}
    else if(px>=hi52*.95){sc=1;pts.push("Giá cách đỉnh 52 tuần chưa tới 5%");}
    else pts.push("Giá đang tích lũy trong hộp");
    pts.push("Khối lượng phiên / TB20: "+f1.format(vrr)+"×");
    methods.push({k:"breakout",name:"Phá nền (Darvas)",score:sc,pts}); }
  const W=STYLES[style]; let num=0,den=0;
  for(const m of methods){m.w=W[m.k];num+=m.w*m.score;den+=m.w*2;}
  const A_=at[i]||px*.02, support=minOf(l,i-19,n), resist=maxOf(h,i-19,n);
  // tín hiệu phiên gần nhất
  const sg=[]; const S=(k,txt,str)=>sg.push({k,side:SIGDEF[k][0],txt,str});
  if(v[i]>0){
    if(px>boxHi&&vrr>=1.5) S("breakout","Phá nền 20 phiên, KL "+f1.format(vrr)+"× bình quân",3);
    if(golden) S("golden","MA50 cắt lên MA200 trong 5 phiên gần đây",3);
    if(death) S("death","MA50 cắt xuống MA200 trong 5 phiên gần đây",3);
    if(H!=null&&Hp!=null){ if(H>0&&Hp<=0&&ma50[i]!=null&&px>ma50[i]) S("macdUp","MACD cắt lên đường tín hiệu, giá trên MA50",2);
      if(H<0&&Hp>=0&&ma50[i]!=null&&px<ma50[i]) S("macdDn","MACD cắt xuống đường tín hiệu, giá dưới MA50",2); }
    for(let q=i;q>=Math.max(1,i-2);q--){ if(r[q-1]!=null&&r[q-1]<30&&r[q]>=30){ S("rsiUp","RSI vượt lên 30 sau vùng quá bán",1); break; } }
    for(let q=i;q>=Math.max(1,i-2);q--){ if(r[q-1]!=null&&r[q-1]>70&&r[q]<=70){ S("rsiDn","RSI rơi khỏi vùng quá mua",1); break; } }
    if(ma50[i]!=null&&ma50[i-1]!=null){
      if(c[i-1]<ma50[i-1]&&px>ma50[i]&&vrr>=1.2) S("ma50Up","Vượt lên MA50 với KL "+f1.format(vrr)+"×",2);
      if(c[i-1]>=ma50[i-1]&&px<ma50[i]&&vrr>=1.2) S("ma50Dn","Cắt xuống MA50 với KL "+f1.format(vrr)+"×",2);
    }
    if(ma200[i]!=null&&ma200[i-1]!=null&&c[i-1]>=ma200[i-1]&&px<ma200[i]) S("ma200Dn","Đóng cửa dưới MA200 ("+f2.format(ma200[i])+")",3);
    if(ma50[i]!=null&&ma200[i]!=null&&ma50[i]>ma200[i]&&px>ma50[i]&&l[i]<=ma50[i]*1.015&&R>=40&&R<=60) S("pullback","Chạm MA50 rồi đóng cửa trên, xu hướng tăng",2);
    if(px<boxLo&&vrr>=1.2) S("breakdown","Thủng đáy 20 phiên, KL "+f1.format(vrr)+"×",3);
    const hiC=maxOf(c,i-19,n), trail=hiC-2.5*A_;
    if(px<trail&&ma20[i]!=null&&px<ma20[i]) S("stop","Dưới mức cắt lỗ động "+f2.format(trail)+" (đỉnh 20 phiên − 2,5×ATR)",3);
    // tín hiệu RSI yếu bị bỏ qua khi có tín hiệu mạnh ngược chiều
    const strong=side=>sg.some(s=>s.side===side&&s.str>=3);
    for(let q=sg.length-1;q>=0;q--){ if((sg[q].k==="rsiUp"&&strong("sell"))||(sg[q].k==="rsiDn"&&strong("buy"))) sg.splice(q,1); }
  }
  const crit=methods.map(m=>m.score>0);
  const out=Object.assign(base,{rsi:R,score:den?num/den:0,methods,hi52,lo52,atr:A_,support,resist,stop:px-2*A_,target:Math.max(resist,px+3*A_),av20:av20[i],vr,
    ma20:ma20[i],ma50:ma50[i],ma200:ma200[i],sig:sg,crit,critN:crit.filter(Boolean).length});
  if(full) out.ind={ma20,ma50,ma200,rsi:r,macd:md,sd:stdev(c,20,ma20)};
  return out;
}
function verdict(s){ if(s==null) return ["Chưa đủ dữ liệu","p-wait"]; if(s>=.35) return ["Mua","p-buy"]; if(s>=.12) return ["Tích lũy","p-acc"]; if(s>-.12) return ["Trung lập","p-hold"]; if(s>-.35) return ["Giảm tỷ trọng","p-red"]; return ["Bán","p-sell"]; }
const vPill=r=>{ const [t,c]=verdict(r.score); return el("span",{class:"pill "+c,text:t}); };
const sigTags=(r,side)=>{ const w=el("span"); for(const s of r.sig) if(!side||s.side===side) w.append(el("span",{class:"tag "+s.side,title:s.txt,text:SIGDEF[s.k][1]})); return w; };
const has=(r,side)=>r.sig.some(s=>s.side===side);

/* ---------- data plumbing ---------- */
function pad(code){ // forward-fill a series to the shared calendar D
  const s=SER[code]; const need=D.length-s.s;
  while(s.c.length<need){ const x=s.c[s.c.length-1]; s.o.push(x);s.h.push(x);s.l.push(x);s.c.push(x);s.v.push(0); }
}
function addDate(t){ if(D.includes(t)) return; if(t<D[D.length-1]) return; D.push(t); for(const k in SER) pad(k); }
function setBar(code,t,bar){ const s=SER[code]; if(!s) return; const p=D.indexOf(t)-s.s; if(p<0) return; pad(code); ["o","h","l","c","v"].forEach((f,q)=>s[f][p]=bar[q]); }
let delta=ls.get("delta",null); // {days:{t:{code:[o,h,l,c,v]}}, band:{}, bandDate, idx:{}, updated}
function applyDeltaTo(code){ if(!delta) return; for(const t in delta.days){ const b=delta.days[t][code]; if(b) setBar(code,+t,b); } }
function mergeIndex(s,j){
  const ix=U.indices[s]; if(!ix||!j||!j.t) return;
  for(const f of ["o","h","l"]) if(!ix[f]) ix[f]=ix.c.slice();
  j.t.forEach((t,k)=>{
    let p=ix.t.indexOf(t);
    if(p<0){ if(t>ix.t[ix.t.length-1]){ ix.t.push(t); p=ix.t.length-1; } else return; }
    const c=j.c[k]; ix.o[p]=j.o?j.o[k]:c; ix.h[p]=j.h?j.h[k]:c; ix.l[p]=j.l?j.l[k]:c; ix.c[p]=c; ix.v[p]=j.v[k];
  });
}
function idxAt(sym,t){ const ix=U.indices[sym]; if(!ix) return null; const p=ix.t.indexOf(t); return p>=0?ix.c[p]:null; }
const inGroup=(code,g)=>{ const inf=INFO[code]; if(!inf) return false; if(g==="all") return true; if(g==="STAR") return stars.has(code); if(g==="VN30"||g==="HNX30") return inf.x===g; if(g==="VNINDEX") return inf.f==="HOSE"; return inf.f===g; };
function computeLiq(){
  const n=D.length, L={HOSE:new Float64Array(n),HNX:new Float64Array(n),UPCOM:new Float64Array(n),VN30:new Float64Array(n)};
  for(const code in SER){ const s=SER[code], inf=INFO[code]; if(!inf||!L[inf.f]) continue; const T=L[inf.f], X=inf.x==="VN30"?L.VN30:null;
    for(let k=0;k<s.c.length;k++){ const val=s.c[k]*s.v[k]*1000; T[s.s+k]+=val; if(X) X[s.s+k]+=val; } }
  LIQ=L;
}

/* ---------- network ---------- */
const say=t=>{ $("status").textContent=t; };
async function browse(url){
  const r=await fetch(url,{cache:"no-store"});
  if(!r.ok) throw new Error("máy chủ dữ liệu trả lỗi "+r.status);
  return r.json();
}
function explain(err){
  if(err instanceof TypeError) return "Không kết nối được tới máy chủ dữ liệu. Kiểm tra mạng rồi thử lại.";
  return "Không cập nhật được: "+(err&&err.message?String(err.message).slice(0,140):"lỗi không rõ")+".";
}
function inSession(){ // 9:00–15:05 giờ Việt Nam, thứ Hai đến thứ Sáu
  const n=vnNow(), d=n.getUTCDay(), m=n.getUTCHours()*60+n.getUTCMinutes();
  return d>=1&&d<=5&&m>=540&&m<=905;
}
function safe(fn){ try{ fn(); }catch(e){ console.error(e); } }
// Tỷ lệ thời gian khớp lệnh đã trôi qua của phiên hôm nay (1 nếu phiên gần nhất đã đóng cửa)
function sessionFrac(){
  if(!D.length||iso(D[D.length-1])!==todayIso()) return 1;
  const n=vnNow(), m=n.getUTCHours()*60+n.getUTCMinutes();
  if(m>=885) return 1;
  const el_=Math.max(0,Math.min(m,690)-540)+Math.max(0,Math.min(m,885)-780);
  return Math.min(1,Math.max(.05,el_/255));
}
// GTGD trong phiên quy ra cả phiên theo tốc độ hiện tại, để so sánh với bình quân
function liqToday(){ if(!LIQ) return null; const i=D.length-1, T=k=>LIQ.HOSE[k]+LIQ.HNX[k]+LIQ.UPCOM[k];
  let ma=0,k=0; for(let q=i-1;q>=Math.max(0,i-20);q--){ ma+=T(q); k++; } ma/=k||1;
  const f=sessionFrac(), now=T(i), proj=now/f; return {now,proj,f,ma,r:proj/ma-1}; }

/* =====================================================================
   TỔNG QUAN THỊ TRƯỜNG
   ===================================================================== */
let LC=null;
function chartOpts(){ return {autoSize:true,layout:{background:{type:"solid",color:"transparent"},textColor:css("--muted"),fontFamily:css("--f-num"),fontSize:11},
  grid:{vertLines:{color:css("--soft")},horzLines:{color:css("--soft")}},rightPriceScale:{borderColor:css("--line")},timeScale:{borderColor:css("--line")},crosshair:{mode:0},
  localization:{locale:"vi-VN",dateFormat:"dd/MM/yyyy"}}; }

/* --- index cards + chart --- */
function renderIdxCards(){
  const box=$("icards");
  if(!box.children.length){
    for(const x of IDX){ if(!U.indices[x.s]) continue;
      box.append(el("button",{type:"button",class:"icard","data-idx":x.s,"aria-pressed":String(x.s===OV.idx)},
        el("span",{class:"label",text:x.n}),el("span",{class:"v",text:"—"}),el("span",{class:"ch"}),el("span",{class:"br"}),el("canvas")));
    }
  }
  box.querySelectorAll(".icard").forEach(card=>{
    const sym=card.dataset.idx, s=U.indices[sym], c=s.c, n=c.length, px=c[n-1], d=px-c[n-2];
    card.setAttribute("aria-pressed",String(sym===OV.idx));
    card.querySelector(".v").textContent=f2.format(px);
    const ch=card.querySelector(".ch"); ch.textContent=(d>0?"+":"")+f2.format(d)+" ("+pct(d/c[n-2])+")"; ch.className="ch "+cls(d);
    const x=IDX.find(q=>q.s===sym), val=LIQ&&LIQ[x.grp]?LIQ[x.grp][D.length-1]:null;
    card.querySelector(".br").textContent=val?"GT khớp "+f0.format(val/1e9)+" tỷ":"";
    drawSpark(card.querySelector("canvas"),c.slice(-60));
  });
}
function drawSpark(cv,a){
  const dpr=window.devicePixelRatio||1,w=cv.clientWidth,h=cv.clientHeight; if(!w||a.length<2) return;
  cv.width=w*dpr;cv.height=h*dpr;const g=cv.getContext("2d");g.scale(dpr,dpr);g.clearRect(0,0,w,h);
  const mn=Math.min(...a),mx=Math.max(...a),pd=3,X=i=>i/(a.length-1)*(w-6),Y=v=>pd+(1-(v-mn)/(mx-mn||1))*(h-2*pd);
  const col=a[a.length-1]>=a[0]?css("--up"):css("--down");
  g.beginPath();a.forEach((v,i)=>i?g.lineTo(X(i),Y(v)):g.moveTo(X(i),Y(v)));g.strokeStyle=col;g.lineWidth=1.5;g.stroke();
  g.lineTo(X(a.length-1),h);g.lineTo(0,h);g.closePath();g.globalAlpha=.12;g.fillStyle=col;g.fill();g.globalAlpha=1;
  g.beginPath();g.arc(X(a.length-1),Y(a[a.length-1]),2.5,0,7);g.fillStyle=col;g.fill();
}
let xChart=null, xs={};
function buildIdxChart(){
  if(!LC) return; if(xChart) xChart.remove();
  xChart=LC.createChart($("idxChart"),chartOpts());
  xChart.priceScale("right").applyOptions({scaleMargins:{top:.06,bottom:.2}});
  xs.candle=xChart.addCandlestickSeries({upColor:css("--up"),downColor:css("--down"),wickUpColor:css("--up"),wickDownColor:css("--down"),borderVisible:false});
  xs.area=xChart.addAreaSeries({lineColor:css("--accent"),topColor:css("--accent")+"44",bottomColor:css("--accent")+"05",lineWidth:2,priceLineVisible:false});
  xs.vol=xChart.addHistogramSeries({priceScaleId:"vol",priceFormat:{type:"volume"},lastValueVisible:false,priceLineVisible:false});
  xChart.priceScale("vol").applyOptions({scaleMargins:{top:.84,bottom:0}});
  const line=col=>xChart.addLineSeries({color:col,lineWidth:1.5,lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false});
  xs.ma20=line(css("--accent")); xs.ma50=line(css("--ref"));
  xChart.subscribeCrosshairMove(p=>{ if(OV.range!=="1D") showOhlc(p&&p.time?U.indices[OV.idx].t.indexOf(p.time):null); });
}
function showOhlc(p){
  const sym=OV.idx, ix=U.indices[sym]; if(!ix) return; const n=ix.t.length; if(p==null||p<0) p=n-1;
  const x=IDX.find(q=>q.s===sym), di=D.indexOf(ix.t[p]), val=LIQ&&di>=0?LIQ[x.grp][di]:null;
  const d=p>0?ix.c[p]-ix.c[p-1]:0;
  const it=(k,v,c)=>el("span",null,k+" ",el("b",{class:c||"",text:v}));
  $("idxOhlc").replaceChildren(el("span",{class:"label",text:x.n+" · "+dstr(ix.t[p])}),
    it("Mở",f2.format(ix.o?ix.o[p]:ix.c[p])),it("Cao",f2.format(ix.h?ix.h[p]:ix.c[p])),it("Thấp",f2.format(ix.l?ix.l[p]:ix.c[p])),
    it("Đóng",f2.format(ix.c[p]),cls(d)),it("±",pct(p>0?d/ix.c[p-1]:0),cls(d)),it("KL",vol(ix.v[p]||0)),val?it("GTGD",f0.format(val/1e9)+" tỷ"):null);
}
async function loadIntra(sym){
  const now=Math.floor(Date.now()/1000);
  const j=await browse(DCH+"?resolution=1&symbol="+sym+"&from="+(now-86400*6)+"&to="+(now+60));
  if(!j.t||!j.t.length) return null;
  if(!todayOk()){ const k=j.t.findIndex(t=>t+7*3600>=todayStart()); if(k>=0){ j.t=j.t.slice(0,k); j.c=j.c.slice(0,k); j.v=j.v.slice(0,k); } if(!j.t.length) return null; }
  const day=t=>Math.floor((t+7*3600)/86400), last=day(j.t[j.t.length-1]);
  const o={t:[],c:[],v:[],day:last};
  j.t.forEach((t,k)=>{ if(day(t)===last){ o.t.push(t+7*3600); o.c.push(j.c[k]); o.v.push(j.v[k]); } });
  INTRA[sym]=o; return o;
}
let idxLine=null;
async function fillIdxChart(fit){
  const sym=OV.idx, ix=U.indices[sym]; if(!xChart||!ix) return;
  if(idxLine){ try{ xs.area.removePriceLine(idxLine); }catch(e){} idxLine=null; }
  if(OV.range==="1D"){
    let it=INTRA[sym];
    if(!it){ $("idxTime").textContent="Đang tải dữ liệu trong ngày…"; try{ it=await loadIntra(sym); }catch(e){ $("idxTime").textContent=explain(e); return; } }
    if(OV.range!=="1D"||OV.idx!==sym) return;
    if(!it||!it.t.length){ $("idxTime").textContent="Chưa có dữ liệu trong ngày."; return; }
    ["candle","ma20","ma50"].forEach(k=>xs[k].setData([]));
    xs.area.setData(it.t.map((t,k)=>({time:t,value:it.c[k]})));
    const up=css("--up"), dn=css("--down");
    xs.vol.setData(it.t.map((t,k)=>({time:t,value:it.v[k],color:(k&&it.c[k]<it.c[k-1]?dn:up)+"66"})));
    const dayStart=it.day*86400, pv=[...ix.t.keys()].reverse().find(p=>ix.t[p]<dayStart);
    if(idxLine){ try{ xs.area.removePriceLine(idxLine); }catch(e){} idxLine=null; }
    if(pv!=null){ idxLine=xs.area.createPriceLine({price:ix.c[pv],color:css("--ref"),lineWidth:1,lineStyle:2,axisLabelVisible:true,title:"TC"}); }
    xChart.applyOptions({timeScale:{timeVisible:true,secondsVisible:false}});
    xChart.timeScale().fitContent();
    const last=it.c[it.c.length-1], ref=pv!=null?ix.c[pv]:null;
    $("idxTime").textContent="Trong ngày "+new Date(it.day*86400e3).toLocaleDateString("vi-VN",{timeZone:"UTC"})+(ref?" · "+f2.format(last)+" ("+pct(last/ref-1)+")":"");
    $("idxOhlc").replaceChildren(el("span",{class:"label",text:IDX.find(q=>q.s===sym).n+" · từng phút"}));
    return;
  }
  xs.area.setData([]);
  const up=css("--up"), dn=css("--down"), T=ix.t, o=ix.o||ix.c, h=ix.h||ix.c, l=ix.l||ix.c;
  xs.candle.setData(T.map((t,k)=>({time:t,open:o[k],high:h[k],low:l[k],close:ix.c[k]})));
  xs.vol.setData(T.map((t,k)=>({time:t,value:ix.v[k]||0,color:(ix.c[k]>=(k?ix.c[k-1]:o[k])?up:dn)+"55"})));
  const pts=a=>a.map((v,k)=>v==null?{time:T[k]}:{time:T[k],value:v});
  xs.ma20.setData(pts(sma(ix.c,20))); xs.ma50.setData(pts(sma(ix.c,50)));
  xChart.applyOptions({timeScale:{timeVisible:false}});
  if(fit!==false){ const n=T.length, R=+OV.range, f=()=>xChart.timeScale().setVisibleLogicalRange({from:Math.max(0,n-R),to:n+1}); f(); requestAnimationFrame(()=>requestAnimationFrame(f)); }
  $("idxTime").textContent="Nến ngày · MA20 (xanh), MA50 (vàng)";
  showOhlc(null);
}

/* --- breadth for the selected index --- */
function breadthOf(g){
  let up=0,dn=0,fl=0,ce=0,fo=0,val=0;
  for(const code in A){ if(!inGroup(code,g)) continue; const r=A[code];
    if(r.v>0||r.d1!==0){ if(r.d1>0.00001) up++; else if(r.d1<-0.00001) dn++; else fl++; } else fl++;
    const L=limits(code,r.prev); if(r.v>0&&r.px>=L.ceil-1e-6) ce++; if(r.v>0&&r.px<=L.flo+1e-6) fo++; val+=r.val||0; }
  return {up,dn,fl,ce,fo,val};
}
function renderBreadth(){
  const x=IDX.find(q=>q.s===OV.idx)||IDX[0], b=breadthOf(x.grp==="HOSE"?"VNINDEX":x.grp);
  const cell=(k,v,c)=>el("div",null,el("span",{class:"label",text:k}),el("b",{class:c||"",text:v}));
  $("breadth").replaceChildren(cell("Tăng",f0.format(b.up),"up"),cell("Đứng giá",f0.format(b.fl),"flat"),cell("Giảm",f0.format(b.dn),"down"),
    cell("Trần",f0.format(b.ce),"c-ceil"),cell("Sàn",f0.format(b.fo),"c-floor"),cell("GTGD khớp",f0.format(b.val/1e9)+" tỷ"));
  const t=b.up+b.dn+b.fl||1, seg=(n,c)=>{ const i=el("i"); i.style.cssText="width:"+(n/t*100)+"%;background:var("+c+")"; return i; };
  $("bbar").replaceChildren(seg(b.up,"--up"),seg(b.fl,"--ref"),seg(b.dn,"--down"));
}

/* --- valuation --- */
function aggregate(g){
  let M=0,E=0,B=0,AS=0,EA=0,n=0,a50=0,n50=0,a200=0,n200=0,hi=0,lo=0;
  for(const code in A){ if(!inGroup(code,g)) continue; const r=A[code], inf=INFO[code], f=inf.fu;
    if(r.ma50!=null&&r.gt>=1e9){ n50++; if(r.px>r.ma50) a50++; }
    if(r.ma200!=null&&r.gt>=1e9){ n200++; if(r.px>r.ma200) a200++; }
    if(r.hi52&&r.v>0&&r.px>=r.hi52) hi++; if(r.lo52&&r.v>0&&r.px<=r.lo52) lo++;
    if(!f||!f.mcap||!inf.fpx||f.eps==null||!(f.pb>0)) continue;
    const sh=f.mcap/(inf.fpx*1000), e=f.eps*sh, b=f.mcap/f.pb;
    M+=f.mcap*r.px/inf.fpx; E+=e; B+=b; n++;
    if(f.roa){ AS+=e/f.roa; EA+=e; }
  }
  return {M,n,pe:E>0?M/E:null,pb:B>0?M/B:null,roe:B>0?E/B:null,roa:AS?EA/AS:null,ey:M?E/M:null,a50:n50?a50/n50:null,a200:n200?a200/n200:null,hi,lo};
}
function renderValuation(){
  const groups=[["VN-Index (HOSE)","VNINDEX"],["VN30","VN30"],["HNX","HNX"],["UPCoM","UPCOM"],["Toàn thị trường","all"]];
  const tb=el("tbody"); const res={};
  for(const [name,g] of groups){ const a=aggregate(g); res[g]=a;
    tb.append(el("tr",null,el("td",{class:"l",text:name}),el("td",{class:"num",text:a.M?big(a.M):"—"}),
      el("td",{class:"num",text:a.pe?f1.format(a.pe):"—"}),el("td",{class:"num",text:a.pb?f2.format(a.pb):"—"}),
      el("td",{class:"num",text:a.roe!=null?f1.format(a.roe*100)+"%":"—"}),el("td",{class:"num",text:a.roa!=null?f1.format(a.roa*100)+"%":"—"}),
      el("td",{class:"num "+(a.a50>=.5?"up":"down"),text:a.a50!=null?f0.format(a.a50*100)+"%":"—"}),el("td",{class:"num "+(a.a200>=.5?"up":"down"),text:a.a200!=null?f0.format(a.a200*100)+"%":"—"})));
  }
  const th=el("thead",null,el("tr",null,...["Nhóm","Vốn hóa","P/E","P/B","ROE","ROA","Trên MA50","Trên MA200"].map((t,k)=>el("th",{class:k?"":"l",text:t}))));
  $("valuation").replaceChildren(el("table",null,th,tb));
  const ix=U.indices.VNINDEX, c=ix.c, n=c.length, R=rsi(c)[n-1], m50=sma(c,50)[n-1], m200=sma(c,200)[n-1];
  const v=res.VNINDEX, peTxt=!v.pe?"—":v.pe<12?"thấp, thị trường đang rẻ":v.pe<=16?"trong vùng hợp lý":"cao, thị trường đang đắt";
  const kv=(k,val,sub,c)=>el("div",null,el("span",{class:"label",text:k}),el("b",{class:c||"",text:val}),sub?el("small",{text:sub}):null);
  $("techStats").replaceChildren(el("div",{class:"kv"},
    kv("RSI 14 VN-Index",f1.format(R),R>70?"quá mua":R<30?"quá bán":"trung tính",R>70?"down":R<30?"up":""),
    kv("VN-Index / MA50",pct(c[n-1]/m50-1,1),"MA50 "+f2.format(m50),cls(c[n-1]-m50)),
    m200?kv("VN-Index / MA200",pct(c[n-1]/m200-1,1),"MA200 "+f2.format(m200),cls(c[n-1]-m200)):null,
    kv("Lợi suất E/P",v.ey!=null?f1.format(v.ey*100)+"%":"—","nghịch đảo P/E HOSE"),
    kv("Đỉnh 52 tuần mới",f0.format(res.all.hi)+" mã",null,"up"),
    kv("Đáy 52 tuần mới",f0.format(res.all.lo)+" mã",null,"down")),
    el("p",{class:"note",style:"margin:10px 0 0",text:"P/E HOSE "+(v.pe?f1.format(v.pe):"—")+" lần: "+peTxt+" (so với vùng 12 đến 16 lần thường gặp). Lợi nhuận 4 quý gần nhất, giá hiện tại. Tỷ lệ trên MA50/MA200 tính trên mã có GTGD bình quân từ 1 tỷ đồng."}));
}

/* --- liquidity --- */
let lChart=null, lq={};
function buildLiqChart(){
  if(!LC) return; if(lChart) lChart.remove();
  lChart=LC.createChart($("liqChart"),Object.assign(chartOpts(),{handleScroll:false,handleScale:false}));
  const fmt={type:"custom",formatter:v=>f0.format(v)+" tỷ",minMove:1};
  lq.tot=lChart.addHistogramSeries({color:css("--s3"),priceFormat:fmt,priceLineVisible:false,lastValueVisible:false});
  lq.two=lChart.addHistogramSeries({color:css("--s2"),priceFormat:fmt,priceLineVisible:false,lastValueVisible:false});
  lq.one=lChart.addHistogramSeries({color:css("--s1"),priceFormat:fmt,priceLineVisible:false,lastValueVisible:false});
  lq.ma=lChart.addLineSeries({color:css("--ink"),lineWidth:1,priceFormat:fmt,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});
}
function renderLiq(){
  if(!LIQ) return; const n=D.length, N=Math.min(60,n), s=n-N;
  const H=LIQ.HOSE, X=LIQ.HNX, P=LIQ.UPCOM, tot=k=>H[k]+X[k]+P[k];
  const T=[...Array(n).keys()].map(tot), ma=sma(T,20);
  if(lChart){
    const rng=[...Array(N).keys()].map(k=>s+k);
    lq.tot.setData(rng.map(k=>({time:D[k],value:T[k]/1e9})));
    lq.two.setData(rng.map(k=>({time:D[k],value:(H[k]+X[k])/1e9})));
    lq.one.setData(rng.map(k=>({time:D[k],value:H[k]/1e9})));
    lq.ma.setData(rng.map(k=>ma[k]==null?{time:D[k]}:{time:D[k],value:ma[k]/1e9}));
    lChart.timeScale().fitContent();
  }
  const i=n-1, q=liqToday(), live=q.f<1;
  const kv=(k,v,sub,c)=>el("div",null,el("span",{class:"label",text:k}),el("b",{class:c||"",text:v}),sub?el("small",{text:sub}):null);
  $("liqStats").replaceChildren(
    kv("Toàn thị trường "+dm(iso(D[i]))+(live?(phase()==="lunch"?" (phiên sáng)":" (đang GD)"):""),f0.format(T[i]/1e9)+" tỷ",live?"ước cả phiên "+f0.format(q.proj/1e9)+" tỷ, "+pct(q.r,0)+" so với TB20":pct(q.r,0)+" so với TB20",cls(q.r)),
    kv("Bình quân 20 phiên",f0.format(q.ma/1e9)+" tỷ","phiên trước "+f0.format(T[i-1]/1e9)+" tỷ"),
    kv("HOSE",f0.format(H[i]/1e9)+" tỷ",f0.format(H[i]/T[i]*100)+"% thị trường"),
    kv("HNX",f0.format(X[i]/1e9)+" tỷ",f0.format(X[i]/T[i]*100)+"%"),
    kv("UPCoM",f0.format(P[i]/1e9)+" tỷ",f0.format(P[i]/T[i]*100)+"%"),
    kv("VN30",f0.format(LIQ.VN30[i]/1e9)+" tỷ",f0.format(LIQ.VN30[i]/H[i]*100)+"% HOSE"));
}

/* --- movers --- */
function renderMovers(){
  let list=Object.values(A).filter(r=>r.v>0&&inGroup(r.code,OV.movFloor));
  if(OV.mov!=="val") list=list.filter(r=>r.gt>=1e9);
  const key={up:r=>r.d1,down:r=>-r.d1,vol:r=>r.vr||0,val:r=>r.val}[OV.mov];
  list.sort((a,b)=>key(b)-key(a)); list=list.slice(0,10);
  const last=OV.mov==="vol"?"KL / TB20":OV.mov==="val"?"GTGD":"KL";
  const tb=el("tbody");
  for(const r of list){ const L=limits(r.code,r.prev), pc=r.px>=L.ceil-1e-6?"c-ceil":r.px<=L.flo+1e-6?"c-floor":cls(r.d1);
    tb.append(el("tr",{"data-open":r.code,tabindex:"0"},symCell(r.code),el("td",{class:"num "+pc,text:f2.format(r.px)}),el("td",{class:"num "+pc,text:pct(r.d1)}),
      el("td",{class:"num",text:OV.mov==="vol"?f1.format(r.vr||0)+"×":OV.mov==="val"?ty(r.val):vol(r.v)})));
  }
  if(!list.length) tb.append(el("tr",null,el("td",{colspan:"4",class:"empty",text:"Chưa có dữ liệu."})));
  $("movers").replaceChildren(el("table",null,el("thead",null,el("tr",null,el("th",{class:"l",text:"Mã"}),el("th",{text:"Giá"}),el("th",{text:"±%"}),el("th",{text:last}))),tb));
}

/* --- notable stocks (đạt tiêu chí phương pháp) --- */
function renderNotable(){
  const all=Object.values(A).filter(r=>!r.short&&r.gt>=1e9);
  const cnt=k=>all.filter(r=>r.critN===k).length;
  let list=all.filter(r=>r.critN>=OV.notMin).sort((a,b)=>b.critN-a.critN||b.score-a.score);
  const tb=el("tbody");
  for(const r of list.slice(0,12)){
    tb.append(el("tr",{"data-open":r.code,tabindex:"0"},symCell(r.code),
      el("td",{class:"l"},critDots(r),el("b",{class:"num",text:r.critN+"/5"})),
      el("td",{class:"num "+cls(r.d1),text:f2.format(r.px)}),el("td",{class:"num "+cls(r.d1),text:pct(r.d1)}),el("td",null,vPill(r))));
  }
  if(!list.length) tb.append(el("tr",null,el("td",{colspan:"5",class:"empty",text:"Không có mã đạt mức này."})));
  $("notable").replaceChildren(
    el("div",{class:"card-b",style:"padding-bottom:4px;font-size:.78rem;color:var(--muted)",text:"Đạt 5/5: "+cnt(5)+" mã · 4/5: "+cnt(4)+" mã · 3/5: "+cnt(3)+" mã"+(list.length>12?" · hiện 12/"+list.length:"")}),
    el("table",null,el("thead",null,el("tr",null,el("th",{class:"l",text:"Mã"}),el("th",{class:"l",text:"Tiêu chí"}),el("th",{text:"Giá"}),el("th",{text:"±%"}),el("th",{text:"Khuyến nghị"}))),tb));
}

/* --- market leaders --- */
function contributions(sym){
  const g=sym==="VNINDEX"?"VNINDEX":sym, prevIdx=idxAt(sym,D[D.length-2]); if(!prevIdx) return null;
  let tot=0; const rows=[];
  for(const code in A){ if(!inGroup(code,g)) continue; const r=A[code], inf=INFO[code], f=inf.fu; if(!f||!f.mcap||!inf.fpx) continue;
    const mp=f.mcap*r.prev/inf.fpx; tot+=mp; rows.push({code,mp,d1:r.d1,i:inf.i||"Khác"}); }
  rows.forEach(x=>x.pts=prevIdx*x.mp/tot*x.d1);
  const sec={}; rows.forEach(x=>{ const s=sec[x.i]||(sec[x.i]={name:x.i,pts:0,mp:0,w:0}); s.pts+=x.pts; s.mp+=x.mp; s.w+=x.mp*x.d1; });
  return {rows,sectors:Object.values(sec).map(s=>Object.assign(s,{d1:s.w/s.mp})),prevIdx};
}
function barList(items,maxAbs,fmt,side){
  const box=el("div",{class:"bars"});
  for(const x of items){ const w=Math.max(2,Math.abs(x.v)/maxAbs*100), i=el("i"); i.style.cssText="left:0;width:"+w+"%;background:var("+(x.v>=0?"--up":"--down")+")";
    box.append(el("div",{class:"barrow","data-open":x.code,title:x.title||""},el("span",{class:"sym",text:x.code}),el("span",{class:"track"},i),el("span",{class:"v "+(x.v>=0?"up":"down"),text:fmt(x.v)}))); }
  if(!items.length) box.append(el("div",{class:"muted",style:"font-size:.8rem",text:side||"Không có"}));
  return box;
}
function renderLeaders(){
  const c=contributions(OV.lead); if(!c){ $("leaders").replaceChildren(emptyEl("Chưa đủ dữ liệu chỉ số.")); return; }
  const up=c.rows.filter(x=>x.pts>0).sort((a,b)=>b.pts-a.pts).slice(0,8), dn=c.rows.filter(x=>x.pts<0).sort((a,b)=>a.pts-b.pts).slice(0,8);
  const mx=Math.max(1e-9,...up.map(x=>x.pts),...dn.map(x=>-x.pts));
  const fp=v=>(v>0?"+":"")+f2.format(v);
  const secs=c.sectors.filter(s=>Math.abs(s.pts)>0.005).sort((a,b)=>b.pts-a.pts);
  const sp=s=>el("div",{class:"barrow",style:"grid-template-columns:1fr auto auto;cursor:default"},el("span",{text:s.name,style:"overflow:hidden;text-overflow:ellipsis;white-space:nowrap"}),el("span",{class:"num "+cls(s.d1),style:"font-size:.75rem",text:pct(s.d1)}),el("span",{class:"v "+cls(s.pts),text:fp(s.pts)+" đ"}));
  $("leaders").replaceChildren(
    el("div",{class:"two"},
      el("div",null,el("div",{class:"label",style:"margin-bottom:6px",text:"Kéo chỉ số (điểm)"}),barList(up.map(x=>({code:x.code,v:x.pts,title:pct(x.d1)})),mx,fp)),
      el("div",null,el("div",{class:"label",style:"margin-bottom:6px",text:"Đè chỉ số (điểm)"}),barList(dn.map(x=>({code:x.code,v:x.pts,title:pct(x.d1)})),mx,fp))),
    el("div",{class:"label",style:"margin:14px 0 6px",text:"Ngành dẫn dắt / gây áp lực"}),
    el("div",{class:"bars"},...secs.slice(0,3).map(sp),...secs.slice(-3).filter(s=>s.pts<0&&!secs.slice(0,3).includes(s)).map(sp)));
}

/* --- sectors overview --- */
function sectorStats(){
  const S={};
  for(const code in A){ const inf=INFO[code], r=A[code], f=inf.fu; const name=inf.i; if(!name) continue;
    const s=S[name]||(S[name]={name,w:0,d1:0,w1:0,w1w:0,m1:0,m1w:0,m3:0,m3w:0,up:0,dn:0,fl:0,val:0,n:0,mem:[],buy:0,sell:0});
    const w=f&&f.mcap&&inf.fpx?f.mcap*r.prev/inf.fpx:0; s.n++;
    if(r.d1>0.00001) s.up++; else if(r.d1<-0.00001) s.dn++; else s.fl++;
    s.val+=r.val||0; if(r.gt>=1e9){ if(has(r,"buy")) s.buy++; if(has(r,"sell")) s.sell++; }
    if(w>0){ s.w+=w; s.d1+=w*r.d1; if(r.w1!=null){s.w1+=w*r.w1;s.w1w+=w;} if(r.m1!=null){s.m1+=w*r.m1;s.m1w+=w;} if(r.m3!=null){s.m3+=w*r.m3;s.m3w+=w;} s.mem.push([code,w,r.d1]); }
  }
  return Object.values(S).filter(s=>s.w>0).map(s=>({name:s.name,n:s.n,up:s.up,dn:s.dn,fl:s.fl,val:s.val,buy:s.buy,sell:s.sell,
    d1:s.d1/s.w,w1:s.w1w?s.w1/s.w1w:null,m1:s.m1w?s.m1/s.m1w:null,m3:s.m3w?s.m3/s.m3w:null,top:s.mem.sort((a,b)=>b[1]-a[1]).slice(0,3)}));
}
function renderSectors(){
  const list=sectorStats(), k=OV.secSort;
  list.sort((a,b)=>(b[k]??-9)-(a[k]??-9));
  const up=list.filter(s=>s.d1>0).length;
  $("secSub").textContent="· "+list.length+" ngành, "+up+" ngành tăng";
  const scale={d1:.03,w1:.06,m1:.12,m3:.2};
  const chg=(v,q,main)=>{ const w=el("span",{class:"chg"});
    if(main){ const b=el("span",{class:"bar"}), i=el("i"), x=Math.min(Math.abs(v||0)/scale[q],1)*50; i.style.cssText=(v>=0?"left:50%;":"right:50%;")+"width:"+x+"%;background:var("+(v>=0?"--up":"--down")+")"; b.append(i); w.append(b); }
    w.append(el("span",{class:"num "+cls(v||0),style:main?"font-weight:600":"",text:pct(v,main?2:1)})); return w; };
  const main=k==="val"?"d1":k;
  const tb=el("tbody");
  for(const s of list){
    const t=s.up+s.dn+s.fl||1, mini=el("span",{class:"mini"}); [[s.up,"--up"],[s.fl,"--ref"],[s.dn,"--down"]].forEach(([n,c])=>{ const i=el("i"); i.style.cssText="width:"+(n/t*100)+"%;background:var("+c+")"; mini.append(i); });
    tb.append(el("tr",{"data-sector":s.name,tabindex:"0",title:"Mở bộ lọc cổ phiếu ngành "+s.name},
      el("td",{class:"l nm",text:s.name}),
      ...["d1","w1","m1","m3"].map(q=>el("td",null,chg(s[q],q,q===main))),
      el("td",{class:"l"},mini,el("span",{class:"num",style:"font-size:.76rem",text:s.up+"↑ "+s.dn+"↓"})),
      el("td",{class:"num",text:ty(s.val)}),
      el("td",{class:"l leadc",text:s.top.map(x=>x[0]).join(" · ")})));
  }
  const H=[["Ngành","l"],["Hôm nay"],["1 tuần"],["1 tháng"],["3 tháng"],["Độ rộng","l"],["GTGD"],["Mã vốn hóa lớn","l"]];
  $("sectors").replaceChildren(el("table",{class:"sectbl"},el("thead",null,el("tr",null,...H.map(([x,c])=>el("th",{class:c||"",text:x})))),tb));
}

/* --- foreign flows --- */
async function loadForeign(mode,quiet){
  const fields="&fields=code,floor,tradingDate,buyVal,sellVal,netVal";
  let rows, from, to;
  // phiên gần nhất theo lịch: trước 9:00 là phiên trước, từ 9:00 là hôm nay
  const lastSess=iso(D[D.length-1]);
  if(mode==="1"){
    to=from=lastSess;
    rows=(await browse(VND+"foreigns?q=type:STOCK~tradingDate:"+to+"&size=5000"+fields)).data||[];
  } else {
    from=iso(D[Math.max(0,D.length-(+mode))]);
    rows=((await browse(VND+"foreigns?q=type:STOCK~tradingDate:gte:"+from+"&size=60000"+fields)).data||[]).filter(x=>x.tradingDate<=lastSess);
    to=rows.reduce((m,x)=>x.tradingDate>m?x.tradingDate:m,from);
  }
  const agg={}, tot={buy:0,sell:0,net:0,HOSE:0,HNX:0,UPCOM:0};
  for(const x of rows){ if(!INFO[x.code]) continue; const a=agg[x.code]||(agg[x.code]={code:x.code,buy:0,sell:0,net:0}); a.buy+=x.buyVal||0; a.sell+=x.sellVal||0; a.net+=x.netVal||0;
    tot.buy+=x.buyVal||0; tot.sell+=x.sellVal||0; tot.net+=x.netVal||0; const fl=INFO[x.code].f; if(tot[fl]!=null) tot[fl]+=x.netVal||0; }
  const res={mode,from,to,rows:Object.values(agg),tot,map:agg};
  if(mode==="1") FOREIGN1=res;
  if(mode===OV.fMode) FOREIGN=res;
  return res;
}
function renderForeign(){
  const F=FOREIGN;
  if(!F){ return; }
  const buy=F.rows.filter(x=>x.net>0).sort((a,b)=>b.net-a.net).slice(0,10), sell=F.rows.filter(x=>x.net<0).sort((a,b)=>a.net-b.net).slice(0,10);
  const mx=Math.max(1,...buy.map(x=>x.net),...sell.map(x=>-x.net));
  const item=x=>({code:x.code,v:x.net,title:"Mua "+ty(x.buy)+" · Bán "+ty(x.sell)});
  $("fBuy").replaceChildren(barList(buy.map(item),mx,tyS,"Không có mã mua ròng."));
  $("fSell").replaceChildren(barList(sell.map(item),mx,tyS,"Không có mã bán ròng."));
  const t=F.tot, kv=(k,v,c)=>el("div",null,el("span",{class:"label",text:k}),el("b",{class:c||"",text:v}));
  $("fSum").replaceChildren(el("div",{class:"kv"},kv("Ròng toàn thị trường",tyS(t.net),cls(t.net)),kv("Mua",ty(t.buy)),kv("Bán",ty(t.sell)),
    kv("HOSE",tyS(t.HOSE),cls(t.HOSE)),kv("HNX",tyS(t.HNX),cls(t.HNX)),kv("UPCoM",tyS(t.UPCOM),cls(t.UPCOM))));
  $("fDate").textContent=F.from===F.to?"Phiên "+dmy(F.to):dmy(F.from)+" – "+dmy(F.to);
}
function foreignUI(){
  const m=OV.fMode;
  if(FOREIGN&&FOREIGN.mode===m){ renderForeign(); return; }
  $("fBuy").replaceChildren(loadingEl("Đang tải dữ liệu khối ngoại…")); $("fSell").replaceChildren(loadingEl("Đang tải…"));
  loadForeign(m).then(()=>{ if(OV.fMode===m){ renderForeign(); if(m==="1") safe(renderComment); } })
    .catch(e=>{ if(OV.fMode===m){ $("fBuy").replaceChildren(emptyEl(explain(e))); $("fSell").replaceChildren(emptyEl("")); } });
}

/* --- news --- */
const NEWS_Q={market:"newsType:company_news,macro_news,international_news,daily_report",disc:"newsGroup:disclosure,rights_disclosure"};
const NEWS_T={company_news:"Doanh nghiệp",macro_news:"Vĩ mô",international_news:"Quốc tế",daily_report:"Báo cáo ngày",financialstatement:"BCTC",resolutions:"Nghị quyết",personnel:"Nhân sự",
  investor_transaction:"GD cổ đông",investor_trans_register:"Đăng ký GD",dividend:"Cổ tức",meeting:"ĐHCĐ",issue:"Phát hành",auditor:"Kiểm toán",listed:"Niêm yết",prospectus:"Bản cáo bạch",legal:"Pháp lý",bond:"Trái phiếu",other_rights:"Quyền khác",contact:"Liên hệ",os:"Khác"};
async function loadNews(kind){
  let q;
  if(kind==="star"){ const c=[...stars].filter(x=>INFO[x]).slice(0,40); if(!c.length){ NEWS.star={at:Date.now(),items:[],codes:""}; return NEWS.star; } q="tagCodes:"+c.join(","); }
  else q=NEWS_Q[kind];
  const j=await browse(VND+"news?q="+q+"&sort=newsDate:desc~newsTime:desc&size="+(kind==="disc"?90:40)+"&fields=newsId,newsGroup,newsType,tagCodes,newsTitle,newsAbstract,newsDate,newsTime,newsSource,newsUrl,dstockUrl,attachments");
  let items=(j.data||[]).filter(x=>x.newsType!=="etf");
  NEWS[kind]={at:Date.now(),items:items.slice(0,40),codes:[...stars].sort().join()};
  return NEWS[kind];
}
function newsList(target,items,emptyText){
  const ul=$(target); ul.replaceChildren();
  if(!items.length){ ul.append(el("li",{class:"empty",text:emptyText})); return; }
  for(const x of items){
    const url=safeUrl(x.newsUrl)||safeUrl(x.dstockUrl)||(x.attachments&&x.attachments[0]&&safeUrl(x.attachments[0].url));
    const codes=String(x.tagCodes||"").split(",").map(s=>s.trim()).filter(c=>INFO[c]).slice(0,5);
    const title=plain(x.newsTitle)||"(không có tiêu đề)", ab=plain(x.newsAbstract);
    ul.append(el("li",null,
      el("div",{class:"meta"},el("span",{class:"num",text:dm(x.newsDate)+" "+String(x.newsTime||"").slice(0,5)}),NEWS_T[x.newsType]?el("span",{class:"tag info",text:NEWS_T[x.newsType]}):null,
        x.newsSource?el("span",{text:String(x.newsSource).toLowerCase()}):null,...codes.map(codeBtn)),
      url?el("a",{class:"t",href:url,target:"_blank",rel:"noopener noreferrer",text:title}):el("span",{class:"t",style:"font-weight:500;font-size:.86rem",text:title}),
      ab&&ab!==title?el("p",{class:"ab",text:ab}):null));
  }
}
function newsUI(){
  const k=OV.news, c=NEWS[k], fresh=c&&Date.now()-c.at<5*60e3&&(k!=="star"||c.codes===[...stars].sort().join());
  if(fresh){ newsList("news",c.items,k==="star"?"Chưa có tin cho các mã đang theo dõi.":"Chưa có tin."); return; }
  if(k==="star"&&!stars.size){ newsList("news",[],"Đánh dấu ★ cho cổ phiếu để xem tin của các mã đó."); return; }
  $("news").replaceChildren(el("li",{class:"loading",text:"Đang tải tin…"}));
  loadNews(k).then(r=>{ if(OV.news===k) newsList("news",r.items,"Chưa có tin."); }).catch(e=>{ if(OV.news===k) $("news").replaceChildren(el("li",{class:"empty",text:explain(e)})); });
}

/* --- corporate events --- */
const EV_CAT=t=>({DIVIDEND:"div",STOCKDIV:"sdiv",KINDDIV:"sdiv",ISSUE:"issue",LISTED:"issue",MEETING:"meet",meetingRight:"meet",POLL:"meet"})[t]||"alert";
const EV_DATE={div:"GDKHQ",sdiv:"GDKHQ",issue:"Hiệu lực",meet:"Ngày",alert:"Hiệu lực",fs:"Ngày"};
function fsDeadlines(from,to){
  const out=[]; const y0=+from.slice(0,4)-1, y1=+to.slice(0,4);
  for(let y=y0;y<=y1;y++){
    const q=[[1,y+"-04-20"],[2,y+"-07-20"],[3,y+"-10-20"],[4,(y+1)+"-01-20"]];
    q.forEach(([k,d])=>out.push({date:d,code:null,cat:"fs",label:"Hạn công bố BCTC quý "+k+"/"+y,note:"Thông tư 96/2020: chậm nhất 20 ngày sau khi kết thúc quý"}));
    out.push({date:y+"-08-14",code:null,cat:"fs",label:"Hạn BCTC bán niên "+y+" đã soát xét",note:"Chậm nhất 45 ngày sau khi kết thúc 6 tháng đầu năm"});
    out.push({date:(y+1)+"-03-31",code:null,cat:"fs",label:"Hạn BCTC năm "+y+" đã kiểm toán",note:"Chậm nhất 90 ngày sau khi kết thúc năm tài chính"});
  }
  return out.filter(e=>e.date>=from&&e.date<=to);
}
async function loadEvents(){
  const from=isoAdd(-30), to=isoAdd(90);
  const [ev,fs]=await Promise.all([
    browse(VND+"events?q=locale:VN~effectiveDate:gte:"+from+"~effectiveDate:lte:"+to+"&sort=effectiveDate&size=6000&fields=code,type,typeDesc,note,dividend,ratio,effectiveDate,actualDate"),
    browse(VND+"news?q=newsType:financialstatement&sort=newsDate:desc&size=80&fields=tagCodes,newsTitle,newsDate,newsUrl,dstockUrl,attachments").catch(()=>({data:[]}))]);
  const items=[];
  for(const e of ev.data||[]){ if(!INFO[e.code]) continue; const cat=EV_CAT(e.type);
    items.push({date:e.effectiveDate,code:e.code,cat,label:String(e.typeDesc||e.type).trim(),note:plain(e.note),pay:e.actualDate&&e.actualDate!==e.effectiveDate?e.actualDate:null}); }
  for(const x of fs.data||[]){ const code=String(x.tagCodes||"").split(",")[0].trim(); if(!INFO[code]) continue;
    items.push({date:x.newsDate,code,cat:"fs",label:"Công bố BCTC",note:plain(x.newsTitle),url:safeUrl(x.newsUrl)||safeUrl(x.dstockUrl)||(x.attachments&&x.attachments[0]&&safeUrl(x.attachments[0].url))}); }
  items.push(...fsDeadlines(from,to));
  items.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.code||"").localeCompare(b.code||""));
  EVENTS={at:Date.now(),items};
  return EVENTS;
}
function eventList(target,list,emptyText){
  const box=$(target); box.replaceChildren();
  if(!list.length){ box.append(emptyEl(emptyText)); return; }
  const today=todayIso(); let day=null;
  for(const e of list.slice(0,120)){
    if(e.date!==day){ day=e.date;
      const lab=new Date(day+"T00:00:00Z").toLocaleDateString("vi-VN",{timeZone:"UTC",weekday:"long",day:"2-digit",month:"2-digit",year:"numeric"});
      box.append(el("div",{class:"evday",text:lab+(day===today?" · hôm nay":"")})); }
    const what=el("div",{class:"what"},el("span",{class:"tag "+(e.cat==="div"||e.cat==="sdiv"?"buy":e.cat==="alert"?"sell":"info"),text:e.label}),
      e.url?el("a",{href:e.url,target:"_blank",rel:"noopener noreferrer",text:e.note||"Xem"}):el("span",{text:" "+(e.note||"")}),
      el("small",{text:(e.code?EV_DATE[e.cat]+" "+dmy(e.date):"Áp dụng chung cho doanh nghiệp niêm yết")+(e.pay?" · thanh toán / thực hiện "+dmy(e.pay):"")}));
    box.append(el("div",{class:"ev"},e.code?el("div",null,codeBtn(e.code)):el("span",{class:"tag info",text:"Toàn TT"}),what));
  }
}
function filterEvents(mode,type){
  if(!EVENTS) return [];
  const today=todayIso(); let list=EVENTS.items;
  if(type) list=list.filter(e=>e.cat===type);
  if(mode==="next") list=list.filter(e=>e.date>=today);
  else if(mode==="past") list=list.filter(e=>e.date<today).reverse();
  else if(mode==="star") list=list.filter(e=>e.code&&stars.has(e.code));
  return list;
}
function eventsUI(){
  if(!EVENTS){ return; }
  const empty=OV.ev==="star"&&!stars.size?"Đánh dấu ★ cho cổ phiếu để xem sự kiện của các mã đó.":"Không có sự kiện phù hợp.";
  eventList("events",filterEvents(OV.ev,OV.evType),empty);
}
let evLoading=null;
function ensureEvents(){
  if(EVENTS&&Date.now()-EVENTS.at<30*60e3) return Promise.resolve(EVENTS);
  if(!evLoading) evLoading=loadEvents().finally(()=>{ evLoading=null; });
  return evLoading;
}

/* --- automated commentary --- */
function renderComment(){
  const ix=U.indices.VNINDEX, c=ix.c, n=c.length, i=n-1, px=c[i], d=px-c[i-1], dp=d/c[i-1];
  const m20=sma(c,20)[i], m50=sma(c,50)[i], m200=sma(c,200)[i], R=rsi(c)[i], md=macd(c), H=md.h[i], Hp=md.h[i-1];
  const mid=m200==null?(px>m50?"tăng":"giảm"):(px>m50&&m50>m200)?"tăng":(px<m50&&m50<m200)?"giảm":"đi ngang, giằng co";
  const shortT=(px>m20&&H>0)?"tích cực":(px<m20&&H<0)?"tiêu cực":"giằng co";
  const b=breadthOf("all"), agg=aggregate("VNINDEX"), all=aggregate("all");
  const lq_=liqToday(), liqR=lq_?lq_.r:null, liqLive=lq_&&lq_.f<1;
  let sc=0; sc+=mid==="tăng"?1:mid==="giảm"?-1:0; sc+=shortT==="tích cực"?1:shortT==="tiêu cực"?-1:0;
  if(all.a50!=null) sc+=all.a50>.55?1:all.a50<.4?-1:0;
  if(liqR!=null&&liqR>.1) sc+=d>0?.5:-.5;
  const F=FOREIGN1; if(F&&Math.abs(F.tot.net)>2e11) sc+=F.tot.net>0?.5:-.5;
  const st=sc>=2?["Tích cực","p-buy","Có thể nâng dần tỷ trọng ở cổ phiếu dẫn dắt có tín hiệu mua, đặt cắt lỗ rõ ràng."]:
    sc>=.5?["Khả quan","p-acc","Duy trì tỷ trọng, giải ngân thăm dò khi cổ phiếu vượt nền với thanh khoản tốt."]:
    sc>-.5?["Trung tính","p-hold","Giữ tỷ trọng vừa phải, ưu tiên quan sát phản ứng tại các vùng hỗ trợ, kháng cự."]:
    sc>-2?["Thận trọng","p-red","Hạn chế mua đuổi, hạ tỷ trọng ở mã yếu, tuân thủ mức cắt lỗ."]:
    ["Tiêu cực","p-sell","Ưu tiên quản trị rủi ro: hạn chế mua mới, cắt lỗ các vị thế đã thủng hỗ trợ."];
  const ul=(...li)=>el("ul",null,...li.filter(Boolean).map(t=>el("li",{text:t})));
  const sec=(t,...li)=>[el("h3",{text:t}),ul(...li)];
  const lead=contributions("VNINDEX"), secs=sectorStats().sort((a,b)=>b.d1-a.d1);
  const top=lead?lead.rows.filter(x=>x.pts>0).sort((a,b)=>b.pts-a.pts).slice(0,3):[], bot=lead?lead.rows.filter(x=>x.pts<0).sort((a,b)=>a.pts-b.pts).slice(0,3):[];
  const fp=x=>x.code+" ("+(x.pts>0?"+":"")+f2.format(x.pts)+")";
  const liqTxt=liqR==null?null:(liqLive?"Theo tốc độ khớp lệnh hiện tại, GTGD cả phiên ước tính ":"GTGD khớp lệnh toàn thị trường ")+(liqR>=0?"cao hơn ":"thấp hơn ")+f0.format(Math.abs(liqR)*100)+"% so với bình quân 20 phiên"+
    (d>0&&liqR>.1?": dòng tiền xác nhận đà tăng.":d>0&&liqR<-.1?": đà tăng chưa được dòng tiền xác nhận.":d<0&&liqR>.1?": áp lực bán mạnh, cần thận trọng.":d<0&&liqR<-.1?": lực bán chưa lớn.":".");
  const sig=Object.values(A).filter(r=>r.gt>=1e9);
  const nb=sig.filter(r=>has(r,"buy")).length, ns=sig.filter(r=>has(r,"sell")).length;
  const lo20=Math.min(...(ix.l||c).slice(-20)), hi20=Math.max(...(ix.h||c).slice(-20)), hi52=Math.max(...(ix.h||c).slice(-250));
  $("comment").replaceChildren(
    el("div",{class:"stance"},el("span",{class:"pill "+st[1],text:st[0]}),el("p",{text:"VN-Index "+(d>=0?"tăng ":"giảm ")+f2.format(Math.abs(d))+" điểm ("+pct(dp)+") về "+f2.format(px)+"; xu hướng trung hạn "+mid+"."})),
    el("p",{class:"note",style:"margin:0",text:"Gợi ý hành động: "+st[2]}),
    ...sec("Xu hướng",
      "Trung hạn "+mid+": chỉ số "+(px>m50?"trên":"dưới")+" MA50 ("+f2.format(m50)+")"+(m200?", MA50 "+(m50>m200?"trên":"dưới")+" MA200 ("+f2.format(m200)+")":"")+".",
      "Ngắn hạn "+shortT+": "+pct(px/m20-1,1)+" so với MA20, MACD "+(H>0?"trên":"dưới")+" đường tín hiệu và "+((H>0&&H>=Hp)||(H<0&&H<=Hp)?"đang mở rộng":"đang thu hẹp")+".",
      "RSI 14 ở "+f1.format(R)+(R>70?": quá mua, dễ có nhịp điều chỉnh.":R<30?": quá bán, có thể hồi kỹ thuật.":": trung tính.")+" Biến động 1 tuần "+pct(px/c[i-5]-1,1)+", 1 tháng "+pct(px/c[i-21]-1,1)+"."),
    ...sec("Độ rộng và dòng tiền",
      "Toàn thị trường "+b.up+" mã tăng, "+b.dn+" mã giảm, "+b.fl+" mã đứng giá ("+b.ce+" trần, "+b.fo+" sàn).",
      all.a50!=null?f0.format(all.a50*100)+"% cổ phiếu thanh khoản nằm trên MA50, "+f0.format((all.a200||0)*100)+"% trên MA200"+(all.a50>.6?": sức khỏe thị trường tốt.":all.a50<.4?": số đông cổ phiếu còn yếu.":"."):null,
      liqTxt),
    ...sec("Khối ngoại",
      F?"Phiên "+dmy(F.to)+" khối ngoại "+(F.tot.net>=0?"mua ròng ":"bán ròng ")+ty(Math.abs(F.tot.net))+". Mua nhiều nhất: "+F.rows.filter(x=>x.net>0).sort((a,b)=>b.net-a.net).slice(0,3).map(x=>x.code).join(", ")+"; bán nhiều nhất: "+F.rows.filter(x=>x.net<0).sort((a,b)=>a.net-b.net).slice(0,3).map(x=>x.code).join(", ")+".":"Đang tải dữ liệu khối ngoại."),
    ...sec("Dẫn dắt",
      top.length?"Kéo chỉ số: "+top.map(fp).join(", ")+".":null,
      bot.length?"Gây áp lực: "+bot.map(fp).join(", ")+".":null,
      secs.length?"Ngành mạnh nhất: "+secs.slice(0,2).map(s=>s.name+" "+pct(s.d1,1)).join(", ")+"; yếu nhất: "+secs.slice(-2).reverse().map(s=>s.name+" "+pct(s.d1,1)).join(", ")+".":null),
    ...sec("Định giá",
      agg.pe?"P/E sàn HOSE khoảng "+f1.format(agg.pe)+" lần, P/B "+f2.format(agg.pb)+", ROE "+f1.format(agg.roe*100)+"%: "+(agg.pe<12?"định giá hấp dẫn.":agg.pe<=16?"định giá hợp lý.":"định giá không còn rẻ, cần chọn lọc.")+"":null),
    ...sec("Mốc cần theo dõi",
      "Hỗ trợ gần: "+f2.format(lo20)+" (đáy 20 phiên), MA50 "+f2.format(m50)+". Kháng cự: "+f2.format(hi20)+" (đỉnh 20 phiên), đỉnh 52 tuần "+f2.format(hi52)+".",
      nb+" mã có tín hiệu mua và "+ns+" mã có tín hiệu xấu hôm nay (GTGD từ 1 tỷ)."));
}

function renderOverview(){
  safe(renderIdxCards); safe(renderBreadth); safe(()=>fillIdxChart(false));
  if(loading) return;
  safe(renderValuation); safe(renderLiq); safe(renderMovers); safe(renderNotable); safe(renderLeaders); safe(renderSectors);
  safe(renderForeign); safe(renderComment);
  safe(eventsUI);
}

/* =====================================================================
   BẢNG ĐIỆN TỬ (VPS)
   ===================================================================== */
const BRD={floor:ls.get("bfloor","HOSE"),rows:new Map(),data:{},built:"",sortK:"code",dir:1,busy:false,at:0};
function boardCodes(){ return Object.keys(INFO).filter(c=>inGroup(c,BRD.floor)).sort(); }
function bLevel(g){ if(!g) return [null,null]; const [p,q]=String(g).split("|"); const pn=parseFloat(p); return [isFinite(pn)&&pn>0?pn:(p&&/[A-Z]/.test(p)?p:null), +q>0?(+q)*10:null]; }
function bParse(r){
  const n=x=>{ const v=parseFloat(x); return isFinite(v)&&v!==0?v:null; };
  const d={ref:n(r.r),ceil:n(r.c),flo:n(r.f),last:n(r.lastPrice),lastVol:n(r.lastVolume)?r.lastVolume*10:null,tot:n(r.lot)?r.lot*10:0,
    hi:n(r.highPrice),lo:n(r.lowPrice),avg:n(r.avePrice),open:n(r.openPrice),b:[bLevel(r.g1),bLevel(r.g2),bLevel(r.g3)],s:[bLevel(r.g4),bLevel(r.g5),bLevel(r.g6)],
    fb:(n(r.fBVol)||0)*10,fs:(n(r.fSVolume)||0)*10,room:(n(r.fRoom)||0)*10};
  d.ch=d.last!=null&&d.ref?d.last-d.ref:null; d.pct=d.ch!=null?d.ch/d.ref:null; d.val=(d.avg||d.last||0)*d.tot*1000;
  return d;
}
const bCls=(p,d)=>typeof p!=="number"||!d.ref?"":p>=d.ceil-1e-9?"ceil":p<=d.flo+1e-9?"flo":Math.abs(p-d.ref)<1e-9?"ref":p>d.ref?"up":"down";
const fP=p=>p==null?"":typeof p==="string"?p:f2.format(p);
const fV=v=>v?f0.format(v):"";
const BCOLS=[
  d=>[fP(d.ceil),"ceil"],d=>[fP(d.flo),"flo"],d=>[fP(d.ref),"ref"],
  d=>[fP(d.b[2][0]),bCls(d.b[2][0],d)],d=>[fV(d.b[2][1]),bCls(d.b[2][0],d)],d=>[fP(d.b[1][0]),bCls(d.b[1][0],d)],d=>[fV(d.b[1][1]),bCls(d.b[1][0],d)],d=>[fP(d.b[0][0]),bCls(d.b[0][0],d)],d=>[fV(d.b[0][1]),bCls(d.b[0][0],d)],
  d=>[fP(d.last),bCls(d.last,d)+" hl"],d=>[fV(d.lastVol),bCls(d.last,d)+" hl"],d=>[d.ch==null?"":(d.ch>0?"+":"")+f2.format(d.ch),bCls(d.last,d)+" hl"],d=>[d.pct==null?"":pct(d.pct),bCls(d.last,d)+" hl"],
  d=>[fP(d.s[0][0]),bCls(d.s[0][0],d)],d=>[fV(d.s[0][1]),bCls(d.s[0][0],d)],d=>[fP(d.s[1][0]),bCls(d.s[1][0],d)],d=>[fV(d.s[1][1]),bCls(d.s[1][0],d)],d=>[fP(d.s[2][0]),bCls(d.s[2][0],d)],d=>[fV(d.s[2][1]),bCls(d.s[2][0],d)],
  d=>[fV(d.tot),""],d=>[d.val?f2.format(d.val/1e9):"",""],d=>[fP(d.open),bCls(d.open,d)],d=>[fP(d.hi),bCls(d.hi,d)],d=>[fP(d.lo),bCls(d.lo,d)],d=>[fP(d.avg),bCls(d.avg,d)],
  d=>[fV(d.fb),""],d=>[fV(d.fs),""],d=>[fV(d.room),""]
];
function buildBoardRows(){
  const tb=$("boardRows"); tb.replaceChildren(); BRD.rows.clear();
  const codes=boardCodes();
  if(!codes.length){ tb.append(el("tr",null,el("td",{colspan:"30",class:"empty",text:BRD.floor==="STAR"?"Chưa có mã theo dõi. Bấm ★ ở bất kỳ bảng nào để thêm.":"Không có mã."}))); }
  for(const code of codes){
    const sym=el("span",{class:"sym",text:code});
    const first=el("td",null,starBtn(code),sym);
    const tds=BCOLS.map(()=>el("td"));
    const tr=el("tr",{"data-open":code,tabindex:"0"},first,...tds);
    BRD.rows.set(code,{tr,tds,sym,star:first.firstChild,txt:[]});
    tb.append(tr);
  }
  BRD.built=BRD.floor+"|"+(BRD.floor==="STAR"?[...stars].sort().join():"");
}
function renderBoard(){
  const key=BRD.floor+"|"+(BRD.floor==="STAR"?[...stars].sort().join():"");
  const fresh=BRD.built!==key; if(fresh) buildBoardRows();
  const q=$("bSearch").value.trim().toUpperCase();
  for(const [code,row] of BRD.rows){
    row.tr.hidden=!!q&&!code.startsWith(q);
    row.star.setAttribute("aria-pressed",String(stars.has(code)));
    const d=BRD.data[code]; if(!d) continue;
    row.sym.className="sym "+bCls(d.last??d.ref,d).replace("ref","flat").replace("ceil","c-ceil").replace("flo","c-floor");
    BCOLS.forEach((f,k)=>{ const [t,c]=f(d), td=row.tds[k];
      if(row.txt[k]!==t){ td.textContent=t; if(row.txt[k]!=null&&!fresh&&t){ td.classList.remove("flash"); void td.offsetWidth; td.className=c+" flash"; } else td.className=c; row.txt[k]=t; }
      else if(td.className.replace(" flash","")!==c) td.className=c; });
  }
  sortBoard();
  renderIxStrip();
}
function sortBoard(){
  const k=BRD.sortK, dir=BRD.dir, tb=$("boardRows");
  const codes=[...BRD.rows.keys()];
  codes.sort((a,b)=>{ if(k==="code") return dir*a.localeCompare(b); const x=BRD.data[a]?BRD.data[a][k]:null, y=BRD.data[b]?BRD.data[b][k]:null; if(x==null&&y==null) return a.localeCompare(b); if(x==null) return 1; if(y==null) return -1; return dir*(x-y); });
  let prev=null; for(const c of codes){ const tr=BRD.rows.get(c).tr; if(prev? prev.nextSibling!==tr : tb.firstChild!==tr) tb.insertBefore(tr,prev?prev.nextSibling:tb.firstChild); prev=tr; }
  document.querySelectorAll("#board th.sortable").forEach(th=>{ if(th.dataset.k===k) th.setAttribute("aria-sort",dir<0?"descending":"ascending"); else th.removeAttribute("aria-sort"); });
}
async function loadLiveIdx(){
  const j=await browse(VPS+"getlistindexdetail/10,11,02,03");
  for(const r of j||[]){ const x=IDX.find(q=>q.mc===r.mc); if(!x) continue; const ot=String(r.ot||"").split("|");
    LIVEIDX[x.s]={v:r.cIndex,ref:r.oIndex,ch:r.cIndex-r.oIndex,pct:r.oIndex?r.cIndex/r.oIndex-1:0,val:(+ot[2]||0)*1e6,vol:r.vol,time:r.time}; }
}
function renderIxStrip(){
  const box=$("ixstrip"); box.replaceChildren();
  for(const x of IDX){ const L=LIVEIDX[x.s]; if(!L) continue;
    box.append(el("div",null,el("span",{class:"label",text:x.n}),el("b",{class:cls(L.ch),text:f2.format(L.v)}),el("span",{class:"num "+cls(L.ch),text:(L.ch>0?"+":"")+f2.format(L.ch)+" ("+pct(L.pct)+")"}),
      el("span",{class:"muted num",text:f0.format(L.val/1e9)+" tỷ"}))); }
}
async function loadBoard(){
  if(BRD.busy) return; BRD.busy=true; $("boardRefresh").disabled=true;
  try{
    const codes=boardCodes(), chunks=[]; for(let k=0;k<codes.length;k+=200) chunks.push(codes.slice(k,k+200));
    const [res]=await Promise.all([Promise.all(chunks.map(c=>browse(VPS+"getliststockdata/"+c.join(",")))),loadLiveIdx().catch(()=>{})]);
    for(const arr of res) for(const r of arr||[]) if(r&&r.sym) BRD.data[r.sym]=bParse(r);
    BRD.at=Date.now();
    if(tab==="board") renderBoard();
    $("boardTime").textContent="Cập nhật "+new Date().toLocaleTimeString("vi-VN");
  }catch(e){ $("boardTime").textContent=explain(e); }
  finally{ BRD.busy=false; $("boardRefresh").disabled=false; }
}

/* =====================================================================
   DANH SÁCH THEO DÕI
   ===================================================================== */
function renderWatch(){
  const codes=[...stars].filter(c=>INFO[c]).sort();
  $("wSub").textContent="· "+codes.length+" mã";
  if(!codes.length){
    $("wSummary").replaceChildren();
    const sug=Object.keys(INFO).filter(c=>INFO[c].x==="VN30").sort();
    $("wTable").replaceChildren(el("div",{class:"empty"},el("p",{text:"Chưa có mã nào. Gõ mã vào ô phía trên hoặc bấm ★ ở bảng điện, bộ lọc tín hiệu, phân tích mã."}),
      el("div",{class:"chips",style:"justify-content:center"},...sug.map(c=>el("button",{type:"button",class:"chip","data-star":c,text:"+ "+c})))));
    newsList("wNews",[],"Chưa có mã theo dõi."); eventList("wEvents",[],"Chưa có mã theo dõi.");
    return;
  }
  const rs=codes.map(c=>A[c]).filter(Boolean);
  const avg=rs.length?rs.reduce((s,r)=>s+r.d1,0)/rs.length:0;
  const kv=(k,v,c)=>el("div",null,el("span",{class:"label",text:k}),el("b",{class:c||"",text:v}));
  let cost=0,mv=0,day=0,nh=0; for(const c of codes){ const p=posOf(c), r=A[c]; if(!p||!r) continue; nh++; cost+=p.cost; mv+=p.q*r.px*1000; day+=p.q*(r.px-r.prev)*1000; }
  $("wSummary").replaceChildren(el("div",{class:"kv"},
    ...(nh?[kv("Đang giữ",nh+" mã"),kv("Vốn đã mua",money(cost)),kv("Giá trị hiện tại",money(mv)),kv("Lãi / lỗ",money(mv-cost,1)+" ("+pct((mv-cost)/cost,1)+")",cls(mv-cost)),kv("Lãi / lỗ hôm nay",money(day,1),cls(day))]:[]),
    kv("Bình quân hôm nay",pct(avg),cls(avg)),kv("Tăng / giảm",rs.filter(r=>r.d1>0).length+" / "+rs.filter(r=>r.d1<0).length),
    kv("Khuyến nghị Mua, Tích lũy",String(rs.filter(r=>r.score>=.12).length),"up"),kv("Giảm tỷ trọng, Bán",String(rs.filter(r=>r.score!=null&&r.score<=-.12).length),"down"),
    kv("Có tín hiệu mua",String(rs.filter(r=>has(r,"buy")).length),"up"),kv("Cảnh báo / cắt lỗ",String(rs.filter(r=>has(r,"sell")).length),"down")));
  const H=["Mã","Giá","±%","KL giữ","Giá vốn","Lãi / lỗ","","1 tuần","1 tháng","3 tháng","60 phiên","Khuyến nghị","Tiêu chí","Tín hiệu hôm nay","RSI","P/E","P/B","ROE","Cắt lỗ","Mục tiêu","NN ròng"];
  const tb=el("tbody"), sparks=[];
  // mã đang giữ xếp lên trước
  codes.sort((a,b)=>(!!HOLD[b])-(!!HOLD[a])||a.localeCompare(b));
  for(const code of codes){ const r=A[code], p=posOf(code);
    if(!r){ tb.append(el("tr",{"data-open":code},symCell(code),el("td",{colspan:String(H.length-1),class:"l muted",text:"Đang tải dữ liệu…"}))); continue; }
    const cv=el("canvas",{class:"spark"}); sparks.push([cv,SER[code].c.slice(-60)]);
    const fn=FOREIGN1&&FOREIGN1.map[code];
    const pl=p?p.q*r.px*1000-p.cost:null;
    tb.append(el("tr",{"data-open":code,tabindex:"0"},symCell(code),
      el("td",{class:"num "+cls(r.d1),text:f2.format(r.px)}),el("td",{class:"num "+cls(r.d1),text:pct(r.d1)}),
      el("td",{class:"num",text:p?f0.format(p.q):"—"}),el("td",{class:"num",text:p?f2.format(p.avg):"—"}),
      el("td",{class:"num "+(p?cls(pl):""),text:p?money(pl,1)+" "+pct(pl/p.cost,1):"—"}),
      el("td",null,el("button",{type:"button",class:"btn sm","data-buy":code,title:"Ghi lệnh mua "+code,text:p?"Sửa / mua thêm":"＋ Mua"})),
      el("td",{class:"num "+cls(r.w1||0),text:pct(r.w1,1)}),el("td",{class:"num "+cls(r.m1||0),text:pct(r.m1,1)}),el("td",{class:"num "+cls(r.m3||0),text:pct(r.m3,1)}),
      el("td",null,cv),el("td",{class:"l"},vPill(r)),el("td",{class:"l"},critDots(r),el("span",{class:"num",text:r.critN+"/5"})),
      el("td",{class:"l"},r.sig.length?sigTags(r):el("span",{class:"muted",text:"—"})),
      el("td",{class:"num",text:r.rsi==null?"—":f0.format(r.rsi)}),el("td",{class:"num",text:r.pe==null?"—":f1.format(r.pe)}),el("td",{class:"num",text:r.pb==null?"—":f2.format(r.pb)}),
      el("td",{class:"num",text:r.roe==null?"—":f1.format(r.roe*100)+"%"}),
      el("td",{class:"num down",text:r.short?"—":f2.format(r.stop)}),el("td",{class:"num up",text:r.short?"—":f2.format(r.target)}),
      el("td",{class:"num "+(fn?cls(fn.net):""),text:fn?tyS(fn.net):"—"})));
  }
  $("wTable").replaceChildren(el("table",null,el("thead",null,el("tr",null,...H.map((t,k)=>el("th",{class:k===0||k>=11&&k<=13?"l":"",text:t})))),tb));
  requestAnimationFrame(()=>sparks.forEach(([cv,a])=>drawSpark(cv,a)));
  // tin tức + sự kiện của danh mục
  const key=[...stars].sort().join(), c=NEWS.star;
  if(c&&c.codes===key&&Date.now()-c.at<5*60e3) newsList("wNews",c.items,"Chưa có tin cho các mã này.");
  else { $("wNews").replaceChildren(el("li",{class:"loading",text:"Đang tải tin…"})); loadNews("star").then(r=>{ if(tab==="watch") newsList("wNews",r.items,"Chưa có tin cho các mã này."); }).catch(e=>$("wNews").replaceChildren(el("li",{class:"empty",text:explain(e)}))); }
  if(EVENTS) eventList("wEvents",filterEvents("star",""),"Không có sự kiện của các mã này trong khoảng thời gian trên.");
  else ensureEvents().then(()=>{ if(tab==="watch") eventList("wEvents",filterEvents("star",""),"Không có sự kiện của các mã này."); }).catch(e=>$("wEvents").replaceChildren(emptyEl(explain(e))));
}

/* =====================================================================
   BỘ LỌC TÍN HIỆU
   ===================================================================== */
const SG={floor:"all",liq:1,ind:"",on:new Set()};
function sigPass(r){ const inf=INFO[r.code]; if(!inGroup(r.code,SG.floor)) return false; if(SG.floor!=="STAR"&&r.gt<SG.liq*1e9) return false; if(SG.ind&&inf.i!==SG.ind) return false; return true; }
function renderSignals(){
  const pool=Object.values(A).filter(r=>r.sig.length&&sigPass(r));
  const count={}; for(const r of pool) for(const s of r.sig) count[s.k]=(count[s.k]||0)+1;
  const chip=k=>el("button",{type:"button",class:"chip "+SIGDEF[k][0],"data-sig":k,"aria-pressed":String(SG.on.has(k))},el("span",{text:SIGDEF[k][1]}),el("b",{text:String(count[k]||0)}));
  const keys=Object.keys(SIGDEF);
  $("chipsBuy").replaceChildren(...keys.filter(k=>SIGDEF[k][0]==="buy").map(chip));
  $("chipsSell").replaceChildren(...keys.filter(k=>SIGDEF[k][0]==="sell").map(chip));
  const pick=side=>{ const on=[...SG.on].filter(k=>SIGDEF[k][0]===side);
    return pool.filter(r=>r.sig.some(s=>s.side===side&&(!on.length||on.includes(s.k)))).map(r=>({r,str:r.sig.filter(s=>s.side===side).reduce((a,s)=>a+s.str,0)}));
  };
  const buys=pick("buy").sort((a,b)=>b.str-a.str||b.r.score-a.r.score||b.r.gt-a.r.gt);
  const sells=pick("sell").sort((a,b)=>(stars.has(b.r.code)-stars.has(a.r.code))||b.str-a.str||b.r.gt-a.r.gt);
  const table=(list,side)=>{
    const tb=el("tbody");
    for(const {r} of list.slice(0,150)){
      tb.append(el("tr",{"data-open":r.code,tabindex:"0"},symCell(r.code),
        el("td",{class:"num "+cls(r.d1),text:f2.format(r.px)}),el("td",{class:"num "+cls(r.d1),text:pct(r.d1)}),
        el("td",{class:"num",text:r.vr==null?"—":f1.format(r.vr)+"×"}),
        el("td",{class:"l",style:"white-space:normal;min-width:150px"},sigTags(r,side)),
        el("td",{class:"l"},vPill(r)),
        el("td",{class:"l"},critDots(r),el("span",{class:"num",text:r.critN+"/5"})),
        side==="buy"?el("td",{class:"num up",text:r.short?"—":f2.format(r.target)}):el("td",{class:"num down",text:r.short?"—":f2.format(r.stop)})));
    }
    if(!list.length) tb.append(el("tr",null,el("td",{colspan:"8",class:"empty",text:"Không có mã nào khớp bộ lọc."})));
    return el("table",null,el("thead",null,el("tr",null,...["Mã","Giá","±%","KL/TB20","Tín hiệu","Khuyến nghị","Tiêu chí",side==="buy"?"Mục tiêu":"Cắt lỗ 2×ATR"].map((t,k)=>el("th",{class:k===0||k>=4&&k<=6?"l":"",text:t})))),tb);
  };
  $("sBuy").replaceChildren(table(buys,"buy")); $("sSell").replaceChildren(table(sells,"sell"));
  $("sBuyN").textContent="· "+buys.length+" mã"+(buys.length>150?" (hiện 150)":"");
  $("sSellN").textContent="· "+sells.length+" mã"+(sells.length>150?" (hiện 150)":"");
}
function updateCounts(){
  $("starCnt").textContent=String([...stars].filter(c=>INFO[c]).length);
  if(loading) return;
  const liq=Object.values(A).filter(r=>r.gt>=1e9);
  $("sigCnt").textContent=liq.filter(r=>has(r,"buy")).length+"↑ "+liq.filter(r=>has(r,"sell")).length+"↓";
}

/* =====================================================================
   PHÂN TÍCH MÃ (bộ lọc + hồ sơ mã)
   ===================================================================== */
const norm=s=>s.normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase();
function filtered(){
  const q=norm($("search").value.trim()), ind=$("industry").value, liq=+$("liq").value*1e9;
  const out=[];
  for(const code in INFO){
    const inf=INFO[code], r=A[code];
    if(q){ if(!(norm(code).startsWith(q)||inf.nn.includes(q))) continue; }
    if(!inGroup(code,floorF)) continue;
    if(ind&&inf.i!==ind) continue;
    if(sig==="star"){ if(!stars.has(code)) continue; }
    else {
      if(!r) { if(sig!=="all"||liq) continue; }
      else {
        if(!q && liq && r.gt<liq) continue;
        if(sig==="pos"&&!(r.score>=.12)) continue;
        if(sig==="neg"&&!(r.score!=null&&r.score<=-.12)) continue;
      }
    }
    out.push(code);
  }
  const val=(code)=>{ if(sortKey==="code") return code; const r=A[code]; return r?r[sortKey]:null; };
  out.sort((a,b)=>{ if(sortKey==="code") return sortDir*a.localeCompare(b); const x=val(a),y=val(b); if(x==null&&y==null) return a.localeCompare(b); if(x==null) return 1; if(y==null) return -1; return sortDir*(x-y); });
  return out;
}
function renderRows(){
  const list=filtered(), pages=Math.max(1,Math.ceil(list.length/PAGE)); if(page>=pages) page=pages-1;
  $("count").textContent="· "+f0.format(list.length)+" mã";
  $("pageInfo").textContent="Trang "+(page+1)+"/"+pages;
  $("prev").disabled=page===0; $("next").disabled=page>=pages-1;
  const tb=$("rows"); tb.replaceChildren();
  if(!list.length) tb.append(el("tr",null,el("td",{colspan:"11",class:"empty",text:"Không có mã phù hợp với bộ lọc."})));
  for(const code of list.slice(page*PAGE,(page+1)*PAGE)){
    const r=A[code], inf=INFO[code];
    const first=el("td",null,starBtn(code),el("span",{class:"sym",text:code}),floorTag(inf.f),HOLD[code]?el("span",{class:"held",text:"ĐANG GIỮ"}):null,el("span",{class:"sect",text:inf.i||inf.n}));
    if(!r){ tb.append(el("tr",{"data-s":code,tabindex:"0"},first,el("td",{colspan:"10",style:"text-align:left;color:var(--muted)",text:"Đang tải…"}))); continue; }
    const [vt,vc]=verdict(r.score);
    const bar=el("span",{class:"scorebar"}); if(r.score!=null){ const fl=el("i"); fl.style.cssText=(r.score>=0?"left:50%;":"right:50%;")+"width:"+Math.abs(r.score)*50+"%;background:var("+(r.score>=0?"--up":"--down")+")"; bar.append(fl); }
    tb.append(el("tr",{tabindex:"0","data-s":code},
      first,
      el("td",{style:"text-align:left"},bar,el("span",{class:"pill "+vc,text:vt})),
      el("td",{class:"l"},r.short?el("span",{class:"muted",text:"—"}):critDots(r),r.short?null:el("span",{class:"num",text:r.critN+"/5"})),
      el("td",{class:"num "+cls(r.d1),text:f2.format(r.px)}),
      el("td",{class:"num "+cls(r.d1),text:pct(r.d1)}),
      el("td",{class:"num "+cls(r.m1||0),text:r.m1==null?"—":pct(r.m1,1)}),
      el("td",{class:"num",text:r.rsi==null?"—":f0.format(r.rsi)}),
      el("td",{class:"num",text:r.pe==null?"—":f1.format(r.pe)}),
      el("td",{class:"num",text:r.pb==null?"—":f2.format(r.pb)}),
      el("td",{class:"num",text:r.roe==null?"—":f1.format(r.roe*100)+"%"}),
      el("td",{class:"num",text:ty(r.gt)})));
  }
  document.querySelectorAll("#thead th").forEach(th=>{ if(th.dataset.k===sortKey) th.setAttribute("aria-sort",sortDir<0?"descending":"ascending"); else th.removeAttribute("aria-sort"); });
}
let pChart=null,iChart=null,ser={};
function buildCharts(){
  if(!LC){ $("priceChart").textContent="Không tải được thư viện biểu đồ."; return; }
  if(pChart){pChart.remove();iChart.remove();}
  pChart=LC.createChart($("priceChart"),chartOpts()); iChart=LC.createChart($("indChart"),chartOpts());
  ser.candle=pChart.addCandlestickSeries({upColor:css("--up"),downColor:css("--down"),wickUpColor:css("--up"),wickDownColor:css("--down"),borderVisible:false});
  ser.vol=pChart.addHistogramSeries({priceScaleId:"vol",priceFormat:{type:"volume"},lastValueVisible:false,priceLineVisible:false});
  pChart.priceScale("vol").applyOptions({scaleMargins:{top:.82,bottom:0}});
  const line=(col,w=1.5,dash=0)=>pChart.addLineSeries({color:col,lineWidth:w,lineStyle:dash,lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false});
  ser.ma20=line(css("--accent"));ser.ma50=line(css("--ref"));ser.ma200=line(css("--ceil"));ser.bbU=line(css("--muted"),1,2);ser.bbL=line(css("--muted"),1,2);
  ser.ind1=iChart.addLineSeries({color:css("--accent"),lineWidth:1.5,priceLineVisible:false});
  ser.ind2=iChart.addLineSeries({color:css("--ref"),lineWidth:1,priceLineVisible:false,lastValueVisible:false});
  ser.hist=iChart.addHistogramSeries({priceLineVisible:false,lastValueVisible:false});
  let sy=false;
  pChart.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(sy||!r)return;sy=true;iChart.timeScale().setVisibleLogicalRange(r);sy=false;});
  iChart.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(sy||!r)return;sy=true;pChart.timeScale().setVisibleLogicalRange(r);sy=false;});
}
function fillCharts(a){
  if(!pChart) return;
  const s=SER[a.code], T=D.slice(s.s, s.s+s.c.length), up=css("--up"), dn=css("--down");
  const pts=arr=>arr.map((v,i)=>v==null?{time:T[i]}:{time:T[i],value:v}), blank=T.map(t=>({time:t}));
  ser.candle.setData(T.map((t,i)=>({time:t,open:s.o[i],high:s.h[i],low:s.l[i],close:s.c[i]})));
  ser.vol.setData(T.map((t,i)=>({time:t,value:s.v[i],color:(s.c[i]>=s.o[i]?up:dn)+"55"})));
  if(a.ind){
    ser.ma20.setData(pts(a.ind.ma20));ser.ma50.setData(pts(a.ind.ma50));ser.ma200.setData(pts(a.ind.ma200));
    ser.bbU.setData(pts(a.ind.ma20.map((m,i)=>m==null?null:m+2*a.ind.sd[i])));ser.bbL.setData(pts(a.ind.ma20.map((m,i)=>m==null?null:m-2*a.ind.sd[i])));
  } else ["ma20","ma50","ma200","bbU","bbL"].forEach(k=>ser[k].setData(blank));
  if(ser.lines) ser.lines.forEach(l=>ser.ind1.removePriceLine(l)); ser.lines=[];
  if(!a.ind){ ser.ind1.setData(blank);ser.ind2.setData(blank);ser.hist.setData(blank); }
  else if(indMode==="rsi"){ ser.ind1.setData(pts(a.ind.rsi));ser.ind2.setData(blank);ser.hist.setData(blank);
    ser.lines=[70,30].map(p=>ser.ind1.createPriceLine({price:p,color:css("--muted"),lineWidth:1,lineStyle:2,axisLabelVisible:true})); }
  else { ser.ind1.setData(pts(a.ind.macd.m));ser.ind2.setData(pts(a.ind.macd.sig));
    ser.hist.setData(a.ind.macd.h.map((v,i)=>v==null?{time:T[i]}:{time:T[i],value:v,color:(v>=0?up:dn)+"99"})); }
  const n=T.length, fit=()=>pChart.timeScale().setVisibleLogicalRange({from:Math.max(0,n-130),to:n+2});
  fit(); requestAnimationFrame(()=>requestAnimationFrame(fit));
}
function renderDossier(){
  const inf=INFO[selected]; if(!inf) return;
  $("dSym").textContent=selected; $("dName").textContent=inf.n;
  $("dSect").textContent=(inf.i||"Chưa phân ngành")+" · "+(inf.f==="UPCOM"?"UPCoM":inf.f)+(inf.x?" · "+inf.x:"");
  $("dStar").setAttribute("aria-pressed",String(stars.has(selected)));
  if(!SER[selected]){ $("dPill").textContent="Đang tải"; $("dPill").className="pill p-wait"; $("dWhy").textContent="Đang tải lịch sử giá của mã này…"; return; }
  const a=analyse(selected,true); if(!a) return;
  $("dPrice").textContent=f2.format(a.px); $("dPrice").className="d-price num "+cls(a.d1);
  $("dChg").textContent=(a.px-a.prev>0?"+":"")+f2.format(a.px-a.prev)+" ("+pct(a.d1)+")"; $("dChg").className="num "+cls(a.d1);
  const L=limits(selected,a.prev);
  $("dLimits").replaceChildren(
    el("span",null,"Tham chiếu ",el("b",{class:"flat",text:f2.format(L.ref)})),
    el("span",null,"Trần ",el("b",{style:"color:var(--ceil)",text:f2.format(L.ceil)})),
    el("span",null,"Sàn ",el("b",{style:"color:var(--floor)",text:f2.format(L.flo)})),
    el("span",null,"KL ",el("b",{text:vol(a.v)})),
    a.hi52?el("span",null,"52 tuần ",el("b",{text:f2.format(a.lo52)+" – "+f2.format(a.hi52)})):null);
  const [vt,vc]=verdict(a.score); $("dPill").textContent=vt; $("dPill").className="pill "+vc;
  if(a.short){ $("dWhy").textContent="Mã mới giao dịch dưới 30 phiên nên chưa chấm điểm."; }
  else {
    const act=a.methods.filter(x=>x.w>0), pos=act.filter(x=>x.score>0).map(x=>x.name.split(" (")[0].toLowerCase()), neg=act.filter(x=>x.score<0).map(x=>x.name.split(" (")[0].toLowerCase());
    $("dWhy").textContent="Điểm tổng hợp "+(a.score>0?"+":"")+f2.format(a.score)+" (thang −1 đến +1, phong cách "+$("style").selectedOptions[0].text.toLowerCase()+"). Đạt "+a.critN+"/5 tiêu chí. "+(pos.length?"Điểm cộng: "+pos.join(", ")+". ":"")+(neg.length?"Điểm trừ: "+neg.join(", ")+".":"");
  }
  const pos=posOf(selected);
  if(pos){ const mv=pos.q*a.px*1000, pl=mv-pos.cost;
    const it=(k,v,c)=>el("div",null,el("span",{class:"label",text:k}),el("b",{class:c||"",text:v}));
    $("dPos").replaceChildren(el("div",{class:"label",style:"margin-bottom:6px",text:"Vị thế đang giữ"}),el("div",{class:"pos-box"},
      it("Khối lượng",f0.format(pos.q)+" cp"),it("Giá vốn TB",f2.format(pos.avg)),it("Giá trị hiện tại",money(mv)),it("Lãi / lỗ",money(pl,1)+" ("+pct(pl/pos.cost,1)+")",cls(pl)),
      it("So với cắt lỗ",a.short?"—":pct(a.stop/pos.avg-1,1),a.short?"":cls(a.stop-pos.avg))));
  } else $("dPos").replaceChildren(el("button",{type:"button",class:"btn sm","data-buy":selected,text:"＋ Ghi lệnh mua "+selected}));
  $("dSigs").replaceChildren(...(a.sig.length?[el("span",{class:"label",text:"Tín hiệu phiên gần nhất: "}),...a.sig.map(s=>el("span",{class:"tag "+s.side,text:SIGDEF[s.k][1]+": "+s.txt}))]:[]));
  const warn=a.gt<1e9; $("dWarn").hidden=!warn; if(warn) $("dWarn").textContent="Thanh khoản thấp (GTGD bình quân "+ty(a.gt)+"/phiên): tín hiệu kỹ thuật kém tin cậy, khó mua bán khối lượng lớn.";
  $("dPlan").replaceChildren(...(a.short?[]:[
    el("div",null,el("span",{class:"label",text:"Hỗ trợ 20 phiên"}),el("b",{text:f2.format(a.support)})),
    el("div",null,el("span",{class:"label",text:"Kháng cự 20 phiên"}),el("b",{text:f2.format(a.resist)})),
    el("div",{style:"border-color:var(--down)"},el("span",{class:"label",text:"Cắt lỗ (2×ATR)"}),el("b",{class:"down",text:f2.format(a.stop)+"  "+pct(a.stop/a.px-1,1)})),
    el("div",{style:"border-color:var(--up)"},el("span",{class:"label",text:"Mục tiêu"}),el("b",{class:"up",text:f2.format(a.target)+"  "+pct(a.target/a.px-1,1)}))]));
  const mc=$("dMethods"); mc.replaceChildren();
  for(const x of a.methods){
    const lab=x.score>=2?"Rất tích cực":x.score===1?"Tích cực":x.score===0?"Trung tính":x.score===-1?"Tiêu cực":"Rất tiêu cực";
    const pc=x.score>=2?"p-buy":x.score===1?"p-acc":x.score===0?"p-hold":x.score===-1?"p-red":"p-sell";
    const ul=el("ul"); x.pts.forEach(p=>ul.append(el("li",{text:p})));
    const card=el("div",{class:"method"},el("div",{class:"method-top"},el("h3",{text:x.name}),el("span",{class:"pill "+pc,text:lab})),ul,el("span",{class:"w",text:x.w?"Trọng số "+f1.format(x.w):"Không tính trong phong cách này"}));
    if(!x.w) card.style.opacity=".55"; mc.append(card);
  }
  $("dFacts").replaceChildren(...[["EPS 4 quý",a.eps?f0.format(a.eps)+" đ":"—"],["Giá trị sổ sách",a.bv?f2.format(a.bv):"—"],["P/E",a.pe?f1.format(a.pe):"—"],["P/B",a.pb?f2.format(a.pb):"—"],
    ["ROE",a.roe!=null?f1.format(a.roe*100)+"%":"—"],["Vốn hóa",a.mcap?big(a.mcap):"—"],["ATR 14",a.atr?f2.format(a.atr):"—"],["GTGD TB20",ty(a.gt)]]
    .map(([k,v])=>el("div",null,el("span",{class:"label",text:k}),el("b",{text:v}))));
  renderPeers(a);
  if(tab==="analysis") fillCharts(a);
}

/* ---------- so sánh với các mã cùng ngành ---------- */
let peerSort="mcap";
const median=xs=>{ const v=xs.filter(x=>x!=null&&isFinite(x)).sort((p,q)=>p-q); if(!v.length) return null; const m=v.length>>1; return v.length%2?v[m]:(v[m-1]+v[m])/2; };
function renderPeers(a){
  const inf=INFO[selected], box=$("peers"), rk=$("peerRank");
  if(!inf.i){ $("peerTitle").textContent="So sánh với các mã cùng ngành"; rk.replaceChildren(); box.replaceChildren(el("div",{class:"empty",text:"Mã này chưa được phân ngành."})); return; }
  const all=Object.keys(INFO).filter(c=>INFO[c].i===inf.i&&(c===selected||A[c])).map(c=>c===selected?Object.assign({code:c},a):Object.assign({code:c},A[c]));
  $("peerTitle").textContent="So sánh với các mã cùng ngành · "+inf.i+" ("+all.length+" mã)";
  if(all.length<2){ rk.replaceChildren(); box.replaceChildren(el("div",{class:"empty",text:"Ngành này chỉ có một mã."})); return; }
  const me=all.find(r=>r.code===selected);
  // xếp hạng của mã trong ngành
  const rankOf=(k,hi,ok=x=>x!=null)=>{ const v=all.filter(r=>ok(r[k])); if(!ok(me[k])) return null; const n=v.filter(r=>hi?r[k]>me[k]:r[k]<me[k]).length; return [n+1,v.length]; };
  const items=[["Vốn hóa",rankOf("mcap",1),"lớn thứ"],["Điểm khuyến nghị",rankOf("score",1),"cao thứ"],["Tăng 3 tháng",rankOf("m3",1),"mạnh thứ"],
    ["ROE",rankOf("roe",1),"cao thứ"],["P/E",rankOf("pe",0,x=>x>0),"thấp thứ"],["Thanh khoản",rankOf("gt",1),"cao thứ"]];
  rk.replaceChildren(...items.map(([k,r,w])=>el("div",null,el("span",{class:"label",text:k}),el("b",{text:r?w+" "+r[0]+"/"+r[1]:"—"}))));
  const sk={mcap:r=>r.mcap||0,score:r=>r.score==null?-9:r.score,d1:r=>r.d1||0,m3:r=>r.m3==null?-9:r.m3,roe:r=>r.roe==null?-9:r.roe}[peerSort];
  const sorted=all.slice().sort((p,q)=>sk(q)-sk(p));
  let show=sorted.slice(0,15); if(!show.includes(me)) show=show.slice(0,14).concat(me);
  const med={d1:median(all.map(r=>r.d1)),m1:median(all.map(r=>r.m1)),m3:median(all.map(r=>r.m3)),pe:median(all.map(r=>r.pe>0?r.pe:null)),pb:median(all.map(r=>r.pb>0?r.pb:null)),roe:median(all.map(r=>r.roe)),mcap:median(all.map(r=>r.mcap)),gt:median(all.map(r=>r.gt))};
  const n=(v,f,suf="")=>v==null?"—":f.format(v)+suf;
  const row=(r,isMed)=>{
    const [vt,vc]=isMed?["",""]:verdict(r.short?null:r.score);
    const attrs=isMed?{class:"med"}:{tabindex:"0","data-open":r.code,class:r.code===selected?"me":""};
    return el("tr",attrs,
      isMed?el("td",{class:"l"},el("b",{text:"Trung vị ngành"})):el("td",{class:"l"},el("span",{class:"sym",text:r.code}),floorTag(INFO[r.code].f),HOLD[r.code]?el("span",{class:"held",text:"ĐANG GIỮ"}):null),
      el("td",{class:"num "+(isMed?"":cls(r.d1)),text:isMed?"":f2.format(r.px)}),
      el("td",{class:"num "+cls(r.d1||0),text:r.d1==null?"—":pct(r.d1)}),
      el("td",{class:"num "+cls(r.m1||0),text:r.m1==null?"—":pct(r.m1,1)}),
      el("td",{class:"num "+cls(r.m3||0),text:r.m3==null?"—":pct(r.m3,1)}),
      el("td",{class:"num",text:r.pe>0?f1.format(r.pe):"—"}),
      el("td",{class:"num",text:r.pb>0?f2.format(r.pb):"—"}),
      el("td",{class:"num",text:r.roe==null?"—":f1.format(r.roe*100)+"%"}),
      el("td",{class:"num",text:r.mcap?big(r.mcap):"—"}),
      el("td",{class:"num",text:r.gt==null?"—":ty(r.gt)}),
      el("td",{class:"l"},isMed?null:el("span",{class:"pill "+vc,text:vt})),
      el("td",{class:"l"},isMed||r.short?null:critDots(r),isMed||r.short?null:el("span",{class:"num",text:" "+r.critN+"/5"})));
  };
  const head=el("tr",null,...["Mã","Giá","±%","1 tháng","3 tháng","P/E","P/B","ROE","Vốn hóa","GTGD TB20","Khuyến nghị","Tiêu chí"].map((t,k)=>el("th",{class:k===0||k>=10?"l":"",text:t})));
  box.replaceChildren(el("table",{class:"peertbl"},el("thead",null,head),el("tbody",null,...show.map(r=>row(r,false)),row(med,true))),
    all.length>show.length?el("div",{class:"card-f",text:"Hiển thị "+show.length+"/"+all.length+" mã. Trung vị tính trên cả ngành. Bấm vào một mã để phân tích."}):el("div",{class:"card-f",text:"Bấm vào một mã để phân tích."}));
}

/* =====================================================================
   ĐIỀU HƯỚNG, SỰ KIỆN
   ===================================================================== */
const TABS={overview:"tong-quan",board:"bang-dien",watch:"theo-doi",signals:"tin-hieu",screener:"bo-loc",analysis:"phan-tich"};
const TITLES={overview:"Tổng quan thị trường",board:"Bảng điện tử",watch:"Danh sách theo dõi",signals:"Bộ lọc tín hiệu",screener:"Bộ lọc cổ phiếu",analysis:"Phân tích mã"};
function showTab(name,push){
  if(!TABS[name]) name="overview";
  tab=name; ls.set("tab",name);
  document.querySelectorAll(".tabs [data-tab]").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.tab===name)));
  for(const k in TABS) $("tab-"+k).hidden=k!==name;
  $("pageTitle").textContent=TITLES[name]; document.title=TITLES[name]+" · VietStride";
  if(push!==false && location.hash!=="#"+TABS[name]) history.replaceState(null,"","#"+TABS[name]);
  if(!U) return;
  if(name==="overview"){ renderOverview(); newsUI(); foreignUI(); ensureEvents().then(()=>{ if(tab==="overview") safe(eventsUI); }).catch(e=>$("events").replaceChildren(emptyEl(explain(e)))); }
  else if(name==="board"){ renderBoard(); loadBoard(); }
  else renderActive();
}
function renderActive(){
  if(!U) return;
  if(tab==="overview") renderOverview();
  else if(tab==="board") safe(renderBoard);
  else if(tab==="watch") safe(renderWatch);
  else if(tab==="signals") safe(renderSignals);
  else if(tab==="screener") safe(renderRows);
  else { safe(renderDossier); safe(renderRecent); }
  updateCounts();
}
let recent=ls.get("recent",[]);
function renderRecent(){ $("aRecent").replaceChildren(...recent.filter(c=>INFO[c]&&c!==selected).slice(0,8).map(c=>el("button",{type:"button",class:"chip","data-open":c,text:c}))); }
function openCode(code){ if(!INFO[code]) return; selected=code; ls.set("sel",code);
  recent=[code,...recent.filter(c=>c!==code)].slice(0,10); ls.set("recent",recent);
  showTab("analysis"); window.scrollTo({top:0,behavior:"smooth"}); }
function afterStarChange(code){
  $("dStar").setAttribute("aria-pressed",String(stars.has(selected)));
  document.querySelectorAll('[data-star="'+code+'"]').forEach(b=>{ if(b.classList.contains("star")) b.setAttribute("aria-pressed",String(stars.has(code))); });
  updateCounts();
  if(tab==="watch") renderWatch();
  else if(tab==="signals"&&SG.floor==="STAR") renderSignals();
  else if(tab==="board"&&BRD.floor==="STAR"){ renderBoard(); loadBoard(); }
  else if(tab==="screener"&&sig==="star") renderRows();
  else if(tab==="analysis") renderDossier();
}
function toggleStar(code){
  if(!INFO[code]) return;
  if(!stars.has(code)){ openAdd(code); return; }
  const lots=HOLD[code]||[];
  if(lots.length&&!confirm("Bỏ "+code+" khỏi danh sách theo dõi sẽ xóa luôn "+lots.length+" lệnh mua đã ghi. Tiếp tục?")) return;
  stars.delete(code); delete HOLD[code]; ls.set("stars",[...stars]); ls.set("hold",HOLD);
  afterStarChange(code);
}

/* ---------- hộp thêm mã: Mua hoặc Theo dõi ---------- */
let HOLD=ls.get("hold",{}); // {code:[{p,q,d}]}
const posOf=code=>{ const lots=HOLD[code]; if(!lots||!lots.length) return null; let q=0,c=0; for(const l of lots){ q+=l.q; c+=l.p*l.q; } return {q,cost:c*1000,avg:c/q,lots}; };
let dlgCode=null;
function dlgMode(){ return document.querySelector('#dlgForm input[name="mode"]:checked').value; }
function dlgSync(){
  const buy=dlgMode()==="buy"; $("buyForm").hidden=!buy;
  $("dlgOk").textContent=buy?"Lưu lệnh mua":(stars.has(dlgCode)?"Đóng":"Thêm vào danh sách");
  const p=parseFloat($("bPrice").value), q=parseInt($("bQty").value,10);
  $("bTotal").textContent=buy&&p>0&&q>0?"Giá trị mua: "+f0.format(p*q*1000)+" đồng":"";
  const pos=posOf(dlgCode), box=$("bLots"); box.replaceChildren();
  if(buy&&pos){ const tb=el("tbody");
    pos.lots.forEach((l,k)=>tb.append(el("tr",null,el("td",{class:"l num",text:l.d?dmy(l.d):"—"}),el("td",{class:"num",text:f2.format(l.p)}),el("td",{class:"num",text:f0.format(l.q)}),
      el("td",null,el("button",{type:"button",class:"xbtn","data-dellot":String(k),"aria-label":"Xóa lệnh này",text:"Xóa"})))));
    box.append(el("div",{class:"label",style:"margin:4px 0",text:"Đã mua: "+f0.format(pos.q)+" cp, giá vốn TB "+f2.format(pos.avg)}),
      el("table",{class:"lots"},el("thead",null,el("tr",null,el("th",{class:"l",text:"Ngày"}),el("th",{text:"Giá"}),el("th",{text:"KL"}),el("th"))),tb)); }
}
function openAdd(code,mode){
  dlgCode=code; const inf=INFO[code], r=A[code];
  $("dlgTitle").textContent=code+" · "+inf.n; $("dlgSub").textContent=(inf.f==="UPCOM"?"UPCoM":inf.f)+(r?" · giá "+f2.format(r.px):"");
  document.querySelector('#dlgForm input[value="'+(mode||"watch")+'"]').checked=true;
  $("bPrice").value=r?r.px:""; $("bQty").value=""; $("bDate").value=todayIso(); $("dlgErr").textContent="";
  dlgSync(); $("addDlg").showModal();
  if(mode==="buy") $("bQty").focus();
}
document.querySelectorAll('#dlgForm input[name="mode"]').forEach(x=>x.addEventListener("change",()=>{ dlgSync(); if(dlgMode()==="buy") $("bQty").focus(); }));
["bPrice","bQty"].forEach(id=>$(id).addEventListener("input",dlgSync));
$("bLots").addEventListener("click",e=>{ const b=e.target.closest("[data-dellot]"); if(!b) return; e.stopPropagation();
  HOLD[dlgCode].splice(+b.dataset.dellot,1); if(!HOLD[dlgCode].length) delete HOLD[dlgCode]; ls.set("hold",HOLD); dlgSync(); afterStarChange(dlgCode); });
const closeDlg=()=>$("addDlg").close();
$("dlgClose").addEventListener("click",closeDlg); $("dlgCancel").addEventListener("click",closeDlg);
$("dlgForm").addEventListener("submit",e=>{
  e.preventDefault(); const code=dlgCode;
  if(dlgMode()==="buy"){
    const p=parseFloat($("bPrice").value), q=parseInt($("bQty").value,10), d=$("bDate").value;
    if(!(p>0)){ $("dlgErr").textContent="Nhập giá mua lớn hơn 0 (đơn vị nghìn đồng, ví dụ 25,5)."; $("bPrice").focus(); return; }
    if(!(q>0)){ $("dlgErr").textContent="Nhập khối lượng mua (số cổ phiếu)."; $("bQty").focus(); return; }
    (HOLD[code]=HOLD[code]||[]).push({p,q,d}); ls.set("hold",HOLD);
  }
  stars.add(code); ls.set("stars",[...stars]); closeDlg();
  if($("wMsg")) $("wMsg").textContent=dlgMode()==="buy"?"Đã ghi lệnh mua "+code+".":"Đã thêm "+code+" vào danh sách.";
  afterStarChange(code);
});
document.addEventListener("click",e=>{
  const sb=e.target.closest("[data-star]"); if(sb){ e.preventDefault(); e.stopPropagation(); toggleStar(sb.dataset.star); return; }
  if(e.target.closest("a")) return;
  const bb=e.target.closest("[data-buy]"); if(bb){ e.stopPropagation(); openAdd(bb.dataset.buy,"buy"); return; }
  const op=e.target.closest("[data-open]"); if(op){ openCode(op.dataset.open); return; }
  const sc=e.target.closest("[data-sector]"); if(sc){ $("industry").value=sc.dataset.sector; floorF="all"; sig="all"; page=0; $("search").value="";
    document.querySelectorAll("#floorSeg button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v==="all")));
    document.querySelectorAll("#filter button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.f==="all")));
    showTab("screener"); window.scrollTo({top:0,behavior:"smooth"}); return; }
  const sg=e.target.closest("[data-sig]"); if(sg){ const k=sg.dataset.sig; SG.on.has(k)?SG.on.delete(k):SG.on.add(k); renderSignals(); return; }
});
document.addEventListener("keydown",e=>{ if(e.key!=="Enter") return; const t=e.target; if(!t.matches) return;
  if(t.matches("tr[data-open]")) openCode(t.dataset.open); else if(t.matches("tr[data-sector]")) t.click(); });
const side=$("side");
const setCollapsed=v=>{ side.classList.toggle("collapsed",v); $("collapse").setAttribute("aria-expanded",String(!v)); $("collapse").setAttribute("aria-label",v?"Mở rộng menu":"Thu gọn menu"); };
setCollapsed(ls.get("collapsed",window.innerWidth<760));
$("collapse").addEventListener("click",()=>{ const v=!side.classList.contains("collapsed"); setCollapsed(v); ls.set("collapsed",v); });
$("aForm").addEventListener("submit",e=>{ e.preventDefault(); const c=$("aSearch").value.trim().toUpperCase(); if(INFO[c]){ $("aSearch").value=""; openCode(c); } else $("aSearch").setCustomValidity?.(""); });
$("style2").value=style;
$("style2").addEventListener("change",()=>{ $("style").value=$("style2").value; $("style").dispatchEvent(new Event("change")); });
document.querySelector(".tabs").addEventListener("click",e=>{ const b=e.target.closest("[data-tab]"); if(!b) return; showTab(b.dataset.tab); if(window.innerWidth<=760) setCollapsed(true); });
window.addEventListener("hashchange",()=>{ const k=Object.keys(TABS).find(x=>"#"+TABS[x]===location.hash); if(k&&k!==tab) showTab(k,false); });

$("rows").addEventListener("click",e=>{ if(e.target.closest("[data-star]")) return; const tr=e.target.closest("tr[data-s]"); if(tr) openCode(tr.dataset.s); });
$("rows").addEventListener("keydown",e=>{ if(e.key==="Enter"&&e.target.matches("tr[data-s]")) openCode(e.target.dataset.s); });
$("dStar").addEventListener("click",e=>{ e.stopPropagation(); toggleStar(selected); });
$("thead").addEventListener("click",e=>{ const th=e.target.closest("th"); if(!th) return; const k=th.dataset.k; if(k===sortKey) sortDir*=-1; else { sortKey=k; sortDir=k==="code"?1:-1; } page=0; renderRows(); });
const segBind=(id,fn,attr,val)=>{ const box=$(id);
  if(attr&&val!=null) box.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset[attr]===String(val))));
  box.addEventListener("click",e=>{ const b=e.target.closest("button"); if(!b) return; box.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String(x===b))); fn(b); }); };
segBind("filter",b=>{ sig=b.dataset.f; page=0; renderRows(); });
segBind("floorSeg",b=>{ floorF=b.dataset.v; page=0; renderRows(); });
segBind("indSeg",b=>{ indMode=b.dataset.i; renderDossier(); });
segBind("peerSort",b=>{ peerSort=b.dataset.v; if(SER[selected]) renderPeers(analyse(selected,true)); });
segBind("idxRange",b=>{ OV.range=b.dataset.r; ls.set("range",OV.range); fillIdxChart(); },"r",OV.range);
segBind("movSeg",b=>{ OV.mov=b.dataset.m; safe(renderMovers); });
segBind("movFloor",b=>{ OV.movFloor=b.dataset.v; safe(renderMovers); });
segBind("leadSeg",b=>{ OV.lead=b.dataset.v; safe(renderLeaders); });
segBind("notSeg",b=>{ OV.notMin=+b.dataset.v; safe(renderNotable); });
segBind("secSort",b=>{ OV.secSort=b.dataset.v; safe(renderSectors); });
segBind("fSeg",b=>{ OV.fMode=b.dataset.v; FOREIGN=OV.fMode==="1"?FOREIGN1:null; foreignUI(); });
segBind("newsSeg",b=>{ OV.news=b.dataset.v; newsUI(); });
segBind("evSeg",b=>{ OV.ev=b.dataset.v; eventsUI(); });
segBind("bFloor",b=>{ BRD.floor=b.dataset.v; ls.set("bfloor",BRD.floor); renderBoard(); loadBoard(); },"v",BRD.floor);
segBind("sFloor",b=>{ SG.floor=b.dataset.v; renderSignals(); });
$("evType").addEventListener("change",()=>{ OV.evType=$("evType").value; eventsUI(); });
$("icards").addEventListener("click",e=>{ const c=e.target.closest(".icard"); if(!c) return; OV.idx=c.dataset.idx; ls.set("idx",OV.idx); renderIdxCards(); renderBreadth(); fillIdxChart(); });
$("sLiq").addEventListener("change",()=>{ SG.liq=+$("sLiq").value; renderSignals(); });
$("sInd").addEventListener("change",()=>{ SG.ind=$("sInd").value; renderSignals(); });
$("sClear").addEventListener("click",()=>{ SG.on.clear(); renderSignals(); });
$("bSearch").addEventListener("input",()=>renderBoard());
$("boardRefresh").addEventListener("click",()=>loadBoard());
$("board").querySelector("thead").addEventListener("click",e=>{ const th=e.target.closest("th.sortable"); if(!th) return; const k=th.dataset.k; if(k===BRD.sortK) BRD.dir*=-1; else { BRD.sortK=k; BRD.dir=k==="code"?1:-1; } sortBoard(); });
$("bAuto").checked=ls.get("bauto",true); $("bAuto").addEventListener("change",()=>ls.set("bauto",$("bAuto").checked));
setInterval(()=>{ if(tab==="board"&&$("bAuto").checked&&inSession()&&!document.hidden) loadBoard(); },10000);
$("wAdd").addEventListener("submit",e=>{ e.preventDefault(); const c=$("wCode").value.trim().toUpperCase(); if(!c) return;
  if(!INFO[c]){ $("wMsg").textContent="Không tìm thấy mã "+c+" trên HOSE, HNX, UPCoM."; return; }
  $("wMsg").textContent=""; $("wCode").value=""; openAdd(c,stars.has(c)?"buy":undefined); });
["industry","liq"].forEach(id=>$(id).addEventListener("change",()=>{ page=0; renderRows(); }));
let st; $("search").addEventListener("input",()=>{ clearTimeout(st); st=setTimeout(()=>{ page=0; renderRows(); },150); });
$("search").addEventListener("keydown",e=>{ if(e.key==="Enter"){ const q=$("search").value.trim().toUpperCase(); if(INFO[q]) openCode(q); else { const f=filtered(); if(f.length) openCode(f[0]); } } });
$("prev").addEventListener("click",()=>{ page--; renderRows(); });
$("next").addEventListener("click",()=>{ page++; renderRows(); });
$("style").addEventListener("change",()=>{ style=$("style").value; $("style2").value=style; ls.set("style",style); recomputeAll(); });
const retheme=()=>{ if(!U) return; buildCharts(); buildIdxChart(); buildLiqChart(); renderActive(); if(tab==="analysis") renderDossier(); };
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change",retheme);
new MutationObserver(retheme).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});

function recomputeAll(){ for(const code in SER){ const r=analyse(code,false); if(r) A[code]=r; } computeLiq(); renderActive(); }
/* ---------- lịch cập nhật theo phiên giao dịch (giờ Việt Nam) ----------
   trước 9:00 và ngày nghỉ: dữ liệu phiên trước · 9:00–11:30: trực tiếp mỗi phút · 11:30–13:00: chốt dữ liệu phiên sáng
   13:00–15:00: trực tiếp mỗi phút · từ 15:00: dữ liệu cả ngày (lấy lại vài lần tới 16:00 để có số liệu cuối cùng) */
function phase(){
  const n=vnNow(), d=n.getUTCDay(), m=n.getUTCHours()*60+n.getUTCMinutes();
  if(d===0||d===6) return "closed";
  if(m<540) return "pre"; if(m<690) return "morning"; if(m<780) return "lunch"; if(m<900) return "afternoon"; return "close";
}
const PHASE_TXT={closed:"Ngày nghỉ · dữ liệu phiên gần nhất",pre:"Chưa mở cửa · dữ liệu phiên trước",morning:"Phiên sáng · cập nhật trực tiếp mỗi phút",
  lunch:"Nghỉ trưa · dữ liệu phiên sáng hôm nay",afternoon:"Phiên chiều · cập nhật trực tiếp mỗi phút",close:"Đã đóng cửa · dữ liệu cả ngày"};
const isLive=p=>p==="morning"||p==="afternoon";
const todayOk=()=>{ const p=phase(); return p!=="pre"&&p!=="closed"; };   // được dùng dữ liệu của hôm nay chưa
const todayStart=()=>Date.parse(todayIso()+"T00:00:00Z")/1000;
function setAsOf(){
  const t=D[D.length-1], p=phase();
  $("asof").textContent="phiên "+dstr(t)+" · "+PHASE_TXT[p]+" · cập nhật lúc "+new Date((delta&&delta.updated)||U.updated).toLocaleString("vi-VN",{hour:"2-digit",minute:"2-digit",day:"2-digit",month:"2-digit"});
  const pb=$("phaseBox"); pb.classList.toggle("live",isLive(p)); $("phaseTx").textContent=PHASE_TXT[p].split(" · ")[0]+(isLive(p)?" · trực tiếp":""); pb.title=PHASE_TXT[p];
}

/* ---------- live refresh straight from VNDirect's public APIs ---------- */
let busy=false;
async function refreshAll(quiet){
  if(loading){ if(!quiet) say("Đợi tải xong dữ liệu lịch sử rồi cập nhật."); return; }
  if(busy) return; busy=true;
  const btn=$("refresh"); btn.disabled=true;
  try{
    const since=iso(D[D.length-1]);
    if(!quiet) say("Đang lấy giá toàn thị trường từ ngày "+since.split("-").reverse().join("/")+"…");
    const j=await browse(VND+"stock_prices?q=date:gte:"+since+"~type:STOCK&size=20000&sort=date&fields=code,date,adOpen,adHigh,adLow,adClose,nmVolume,basicPrice,ceilingPrice,floorPrice");
    const okToday=todayOk(), tdy=todayIso();
    const rows=(j.data||[]).filter(x=>INFO[x.code]&&x.adClose>0&&(okToday||x.date<tdy));
    if(!rows.length) throw new Error("chưa có dữ liệu giá mới");
    delta=delta||{days:{},band:{},idx:{}};
    const dates=[...new Set(rows.map(x=>Date.parse(x.date+"T00:00:00Z")/1000))].sort((a,b)=>a-b);
    dates.forEach(addDate);
    const lastDay=dates[dates.length-1];
    for(const x of rows){
      const t=Date.parse(x.date+"T00:00:00Z")/1000, bar=[x.adOpen,x.adHigh,x.adLow,x.adClose,x.nmVolume||0];
      setBar(x.code,t,bar); (delta.days[t]=delta.days[t]||{})[x.code]=bar;
      if(t===lastDay){ BAND[x.code]=[x.basicPrice,x.ceilingPrice,x.floorPrice]; delta.band[x.code]=BAND[x.code]; }
    }
    bandDate=lastDay; delta.bandDate=lastDay;
    await Promise.all(IDX.filter(x=>U.indices[x.s]).map(async x=>{
      const ij=await browse(DCH+"?resolution=D&symbol="+x.s+"&from="+(D[D.length-1]-86400*10)+"&to="+(okToday?Math.floor(Date.now()/1000)+86400:todayStart()-1));
      if(!okToday&&ij.t){ const k=ij.t.findIndex(t=>t>=todayStart()); if(k>=0) for(const f of ["t","o","h","l","c","v"]) if(ij[f]) ij[f]=ij[f].slice(0,k); }
      mergeIndex(x.s,ij); delta.idx[x.s]={t:ij.t,o:ij.o,h:ij.h,l:ij.l,c:ij.c,v:ij.v};
    }));
    const keep=Object.keys(delta.days).map(Number).sort((a,b)=>b-a).slice(0,15); for(const t in delta.days) if(!keep.includes(+t)) delete delta.days[t];
    delta.updated=new Date().toISOString(); ls.set("delta",delta);
    INTRA={};
    if(tab==="overview"&&OV.fMode==="1") await loadForeign("1").catch(()=>{});
    else loadForeign("1").catch(()=>{});
    recomputeAll(); setAsOf();
    if(tab==="overview"&&OV.range==="1D") fillIdxChart();
    say("Đã cập nhật "+f0.format(new Set(rows.map(x=>x.code)).size)+" mã lúc "+new Date().toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit"})+".");
    fetchedPhase=phase(); fetchedAt=Date.now();
  }catch(err){ say(explain(err)); fetchedAt=Date.now(); }
  finally{ btn.disabled=false; busy=false; }
}
let fetchedPhase=null, fetchedAt=0;
function phaseTick(){
  if(loading||!U||document.hidden) return;
  const p=phase(), age=Date.now()-fetchedAt, m=vnNow().getUTCHours()*60+vnNow().getUTCMinutes();
  if(p!==fetchedPhase) refreshAll(true);                                   // vừa chuyển phiên: lấy một lần (chốt phiên sáng, cả ngày…)
  else if(isLive(p)&&age>=60e3) refreshAll(true);                          // đang giao dịch: mỗi phút
  else if(p==="close"&&m<960&&age>=5*60e3) refreshAll(true);              // 15:00–16:00: lấy lại để có số liệu cuối ngày
  else setAsOf();
}
setInterval(phaseTick,20000);
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) phaseTick(); });
$("refresh").addEventListener("click",()=>refreshAll(false));

/* ---------- boot ---------- */
let loading=true;
async function boot(){
  LC=window.LightweightCharts||null;
  try{ U=await (await fetch("data/universe.json")).json(); }catch(e){ say("Không đọc được dữ liệu đi kèm trang."); return; }
  D=U.dates.slice(); bandDate=Date.parse(U.bandDate+"T00:00:00Z")/1000;
  for(const s of U.stocks){ INFO[s.c]={n:s.n,nn:norm(s.n),f:s.f,i:s.i,x:s.x,fu:s.fu}; if(s.b) BAND[s.c]=s.b; }
  if(!INFO[selected]) selected="FPT";
  if(!U.indices[OV.idx]) OV.idx="VNINDEX";
  const inds=[...new Set(U.stocks.map(s=>s.i).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"vi"));
  inds.forEach(x=>{ $("industry").append(el("option",{value:x,text:x})); $("sInd").append(el("option",{value:x,text:x})); });
  $("codeList").replaceChildren(...U.stocks.map(s=>el("option",{value:s.c,text:s.n})));
  if(delta && !(delta.updated && new Date(delta.updated)>new Date(U.updated))) delta=null;
  if(delta && !todayOk()){ const t0=todayStart(); for(const t in delta.days) if(+t>=t0) delete delta.days[t];
    for(const s in delta.idx){ const ij=delta.idx[s], k=ij.t?ij.t.findIndex(t=>t>=t0):-1; if(k>=0) for(const f of ["t","o","h","l","c","v"]) if(ij[f]) ij[f]=ij[f].slice(0,k); } }
  if(delta){ Object.keys(delta.days).map(Number).sort((a,b)=>a-b).forEach(t=>{ if(t>=D[D.length-1]) addDate(t); });
    for(const k in delta.band) BAND[k]=delta.band[k]; if(delta.bandDate) bandDate=delta.bandDate; for(const s in delta.idx) mergeIndex(s,delta.idx[s]); }
  buildCharts(); buildIdxChart(); buildLiqChart(); setAsOf(); updateCounts();
  const fromHash=Object.keys(TABS).find(x=>"#"+TABS[x]===location.hash);
  showTab(fromHash||ls.get("tab","overview"),!!fromHash||undefined);
  new ResizeObserver(()=>{ if(tab==="overview"&&U) safe(renderIdxCards); }).observe($("icards"));
  loadForeign("1").then(()=>{ if(tab==="overview"){ safe(renderForeign); if(!loading) safe(renderComment); } }).catch(()=>{});
  // load history shards, selected ticker's first
  const first=selected[0], order=[first,...U.shards.filter(x=>x!==first)];
  let done=0, last=0; const total=U.stocks.length;
  const loadShard=async(sh)=>{
    const j=await (await fetch("data/h-"+sh+".json")).json();
    for(const code in j){ if(!INFO[code]) continue;
      INFO[code].fpx = j[code].c[j[code].c.length-1];  // giá ngày lấy chỉ số cơ bản
      SER[code]=j[code]; pad(code); applyDeltaTo(code);
      const r=analyse(code,false); if(r) A[code]=r; done++; }
    $("prog").style.width=(done/total*100)+"%";
    say("Đang phân tích "+f0.format(done)+"/"+f0.format(total)+" mã…");
    if(sh===first&&tab==="analysis") renderDossier();
    if(Date.now()-last>1500){ last=Date.now(); if(tab!=="overview"&&tab!=="board") renderActive(); }
  };
  await loadShard(order[0]);
  const queue=order.slice(1);
  await Promise.all([0,1,2,3].map(async()=>{ while(queue.length){ const sh=queue.shift(); try{ await loadShard(sh); }catch(e){} } }));
  loading=false; $("prog").style.width="0";
  computeLiq(); renderActive();
  say("Đã phân tích "+f0.format(Object.keys(A).length)+" mã trên HOSE, HNX và UPCoM.");
  $("liveNote").textContent="Lịch sử giá và chỉ số cơ bản được làm mới mỗi ngày sau phiên. Khi mở trang, giá mới nhất được lấy trực tiếp từ API công khai của VNDirect; bảng điện lấy từ VPS.";
  refreshAll(false);
}

/* ---------- đồng bộ dữ liệu người dùng giữa các thiết bị ----------
   Khi trang chạy trên Cloudflare Pages có cấu hình KV, danh sách theo dõi, lệnh mua, mã xem gần đây và phong cách chấm điểm
   được lưu theo tài khoản trên máy chủ (functions/api). Trình duyệt vẫn giữ một bản trong localStorage để mở nhanh. */
const SYNC_KEYS=["stars","hold","recent","style"];
const SYNC={on:false,user:null,rev:0,base:null,dirty:false,timer:null,busy:false,pulledAt:0,quiet:false};
const syncPayload=()=>({stars:[...stars],hold:HOLD,recent,style});
async function api(path,opt){
  const o=Object.assign({credentials:"same-origin",headers:{}},opt||{});
  if(o.body!==undefined){ o.headers["Content-Type"]="application/json"; o.body=JSON.stringify(o.body); }
  const ctl=new AbortController(), t=setTimeout(()=>ctl.abort(),10000); o.signal=ctl.signal;
  try{ const r=await fetch(path,o); let j=null; try{ j=await r.json(); }catch(e){} return {status:r.status,ok:r.ok,j:j||{}}; }
  finally{ clearTimeout(t); }
}
function applyData(d){
  if(!d||typeof d!=="object") return;
  const oldStyle=style;
  stars=new Set((Array.isArray(d.stars)?d.stars:[]).filter(c=>typeof c==="string"));
  HOLD=d.hold&&typeof d.hold==="object"&&!Array.isArray(d.hold)?d.hold:{};
  recent=Array.isArray(d.recent)?d.recent.filter(c=>typeof c==="string").slice(0,10):[];
  if(STYLES[d.style]) style=d.style;
  $("style").value=style; $("style2").value=style;
  SYNC.quiet=true; ls.set("stars",[...stars]); ls.set("hold",HOLD); ls.set("recent",recent); ls.set("style",style); SYNC.quiet=false;
  if(booted&&U){ if(style!==oldStyle) recomputeAll(); else { updateCounts(); renderActive(); } }
}
/* gộp 3 chiều: lấy bản trên máy chủ, áp các thay đổi máy này đã làm kể từ lần đồng bộ trước (base → local) */
function mergeData(server,base,local){
  const st=new Set(server.stars||[]), bs=new Set(base.stars||[]), ls_=new Set(local.stars||[]);
  ls_.forEach(c=>{ if(!bs.has(c)) st.add(c); }); bs.forEach(c=>{ if(!ls_.has(c)) st.delete(c); });
  const hold=Object.assign({},server.hold||{}), bh=base.hold||{}, lh=local.hold||{};
  for(const c of new Set([...Object.keys(bh),...Object.keys(lh)])) if(JSON.stringify(bh[c])!==JSON.stringify(lh[c])){ if(lh[c]) hold[c]=lh[c]; else delete hold[c]; }
  for(const c of Object.keys(hold)) st.add(c);
  return {stars:[...st],hold,recent:local.recent||server.recent||[],style:local.style||server.style};
}
function pushSoon(){ SYNC.dirty=true; clearTimeout(SYNC.timer); SYNC.timer=setTimeout(pushNow,800); }
async function pushNow(){
  if(!SYNC.on) return; if(SYNC.busy){ pushSoon(); return; } SYNC.busy=true;
  try{
    const sent=JSON.parse(JSON.stringify(syncPayload()));
    const r=await api("/api/data",{method:"PUT",body:{base:SYNC.rev,d:sent}});
    if(r.ok){ SYNC.rev=r.j.rev; SYNC.base=sent; if(JSON.stringify(syncPayload())===JSON.stringify(sent)) SYNC.dirty=false; else pushSoon(); }
    else if(r.status===409){   // thiết bị khác vừa lưu: gộp thay đổi của máy này vào bản mới nhất rồi lưu lại
      SYNC.rev=r.j.rev||0; applyData(mergeData(r.j.d||{},SYNC.base||{},sent)); SYNC.base=r.j.d||null; pushSoon();
      say("Đã gộp với thay đổi vừa làm trên thiết bị khác."); }
    else if(r.status===401){ SYNC.on=false; alert("Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục đồng bộ."); location.reload(); }
    else throw new Error(r.j.error||"HTTP "+r.status);
  }catch(e){ say("Chưa lưu được lên máy chủ, sẽ thử lại sau ít giây."); clearTimeout(SYNC.timer); SYNC.timer=setTimeout(pushNow,15000); }
  finally{ SYNC.busy=false; }
}
async function pull(){
  if(!SYNC.on||SYNC.dirty||SYNC.busy) return;
  SYNC.pulledAt=Date.now();
  try{ const r=await api("/api/data");
    if(r.status===401){ SYNC.on=false; location.reload(); return; }
    if(r.ok&&r.j.rev>SYNC.rev&&!SYNC.dirty){ SYNC.rev=r.j.rev; SYNC.base=r.j.d; applyData(r.j.d); }
  }catch(e){}
}
async function startSync(user){
  SYNC.user=user;
  const r=await api("/api/data"); if(!r.ok) throw new Error(r.j.error||"HTTP "+r.status);
  const server=r.j.d, local=syncPayload(), first=ls.get("syncUser",null)!==user;
  SYNC.rev=r.j.rev||0;
  let merged=server||local, push=!server;
  if(server&&first){   // lần đầu đăng nhập trên máy này: gộp dữ liệu đang có trên máy vào tài khoản
    const st=new Set([...(server.stars||[]),...local.stars]), hold=Object.assign({},local.hold,server.hold||{});
    const rc=[...new Set([...(server.recent||[]),...local.recent])].slice(0,10);
    merged={stars:[...st],hold,recent:rc,style:server.style||local.style};
    push=st.size!==(server.stars||[]).length||Object.keys(hold).length!==Object.keys(server.hold||{}).length;
  }
  SYNC.base=server||null; applyData(merged); ls.set("syncUser",user);
  SYNC.on=true;
  ls.onSet=k=>{ if(SYNC.on&&!SYNC.quiet&&SYNC_KEYS.includes(k)) pushSoon(); };
  if(push) pushNow();
  document.addEventListener("visibilitychange",()=>{ if(!document.hidden&&Date.now()-SYNC.pulledAt>15000) pull(); });
  setInterval(()=>{ if(!document.hidden) pull(); },120000);
  window.addEventListener("pagehide",()=>{ if(SYNC.dirty) try{ fetch("/api/data",{method:"PUT",keepalive:true,credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({base:SYNC.rev,d:syncPayload()})}); }catch(e){} });
  $("logoutTx").textContent="Đăng xuất · "+user; $("logout").title="Đăng xuất tài khoản "+user;
}

/* ---------- đăng nhập ----------
   Chế độ tài khoản (có máy chủ): tên đăng nhập + mật khẩu. Mật khẩu được kéo giãn bằng PBKDF2-SHA256 ngay trên trình duyệt,
   chỉ khóa kết quả được gửi lên máy chủ qua HTTPS; máy chủ băm thêm lần nữa với muối riêng rồi mới lưu.
   Chế độ cũ (khi chưa cấu hình máy chủ, hoặc chạy thử trên máy): một mật khẩu chung, dữ liệu chỉ lưu trên trình duyệt. */
const AUTH={salt:"Hq3sQng21elPK2IeCzgisA==",hash:"wfvy5kPZj7c09JAyCkKoOM0IQoVGBq3GvCNM8Q8ph4w=",iter:210000};
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))), unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function pbkdf2(pw,salt,iter){
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(pw),"PBKDF2",false,["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:iter},key,256));
}
const derive=pw=>pbkdf2(pw,unb64(AUTH.salt),AUTH.iter);
const accountKey=(u,pw)=>pbkdf2(pw,new TextEncoder().encode("vietstride|"+u),150000);
let booted=false, gateMode="checking", regMode=false;
function unlock(){
  $("gate").hidden=true; $("app").hidden=false;
  if(!booted){ booted=true; boot(); }
}
function stored(){ try{ return sessionStorage.getItem(LS+":auth")||localStorage.getItem(LS+":auth"); }catch(e){ return null; } }
function setReg(on){
  regMode=on;
  $("pw2Row").hidden=!on; $("invRow").hidden=!on;
  $("pw").autocomplete=on?"new-password":"current-password";
  $("loginBtn").textContent=on?"Tạo tài khoản":"Đăng nhập";
  $("modeTx").textContent=on?"Đã có tài khoản?":"Chưa có tài khoản?"; $("modeSwitch").textContent=on?"Đăng nhập":"Tạo tài khoản";
  $("gateSub").textContent=on?"Tạo tài khoản mới. Cần mã mời do người quản lý trang cung cấp.":"Đăng nhập để dùng danh sách theo dõi và lệnh mua đã lưu trên mọi thiết bị.";
  $("loginErr").textContent="";
}
function showGate(mode){
  gateMode=mode; $("loginForm").classList.remove("busy");
  const acc=mode==="account";
  $("userRow").hidden=!acc; $("modeRow").hidden=!acc; $("uLegacy").disabled=acc;
  if(acc){ setReg(false); ($("user").value?$("pw"):$("user")).focus(); }
  else { $("gateSub").textContent="Sổ tín hiệu chứng khoán HOSE, HNX, UPCoM. Nhập mật khẩu để tiếp tục."; $("pw").focus(); }
}
$("modeSwitch").addEventListener("click",e=>{ e.preventDefault(); setReg(!regMode); $("user").focus(); });
$("showPw").addEventListener("change",()=>{ const t=$("showPw").checked?"text":"password"; $("pw").type=t; $("pw2").type=t; });
async function accountSubmit(){
  const u=$("user").value.trim().toLowerCase(), pw=$("pw").value, err=m=>{ $("loginErr").textContent=m; };
  if(!/^[a-z0-9._-]{3,32}$/.test(u)){ err("Tên đăng nhập dài 3–32 ký tự, chỉ gồm chữ không dấu, số và dấu . _ -"); $("user").focus(); return; }
  if(regMode){
    if(pw.length<8){ err("Mật khẩu cần ít nhất 8 ký tự."); $("pw").focus(); return; }
    if(pw!==$("pw2").value){ err("Hai lần nhập mật khẩu chưa khớp."); $("pw2").focus(); return; }
    if(!$("invite").value.trim()){ err("Nhập mã mời."); $("invite").focus(); return; }
  } else if(!pw){ err("Nhập mật khẩu."); $("pw").focus(); return; }
  const key=await accountKey(u,pw);
  const r=await api(regMode?"/api/register":"/api/login",{method:"POST",body:{u,key,invite:regMode?$("invite").value.trim():undefined,remember:$("remember").checked}});
  if(!r.ok){ err(r.j.error||"Không kết nối được máy chủ (mã "+r.status+")."); return; }
  $("pw").value=""; $("pw2").value=""; $("invite").value="";
  await startSync(r.j.u); unlock();
}
$("loginForm").addEventListener("submit",async e=>{
  e.preventDefault();
  if(gateMode==="checking") return;
  $("loginErr").textContent="";
  if(!window.crypto||!crypto.subtle){ $("loginErr").textContent="Trình duyệt này không hỗ trợ đăng nhập an toàn. Hãy dùng Chrome, Edge, Firefox hoặc Safari bản mới."; return; }
  const btn=$("loginBtn"), label=btn.textContent; btn.disabled=true; btn.textContent="Đang kiểm tra…";
  try{
    if(gateMode==="account") await accountSubmit();
    else {
      const pw=$("pw").value; if(!pw){ $("loginErr").textContent="Nhập mật khẩu để tiếp tục."; return; }
      const h=await derive(pw);
      if(h===AUTH.hash){
        try{ sessionStorage.setItem(LS+":auth",h); if($("remember").checked) localStorage.setItem(LS+":auth",h); }catch(e){}
        $("pw").value=""; unlock();
      } else { $("loginErr").textContent="Mật khẩu không đúng. Kiểm tra chữ hoa, chữ thường rồi thử lại."; $("pw").select(); }
    }
  }catch(e){ $("loginErr").textContent="Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại."; }
  finally{ btn.disabled=false; if(btn.textContent==="Đang kiểm tra…") btn.textContent=label; }
});
$("logout").addEventListener("click",async()=>{
  if(SYNC.on){
    if(SYNC.dirty){ clearTimeout(SYNC.timer); await pushNow().catch(()=>{}); }
    await api("/api/logout",{method:"POST",body:{}}).catch(()=>{});
    SYNC.on=false; try{ for(const k of ["stars","hold","recent","syncUser"]) localStorage.removeItem(LS+":"+k); }catch(e){}   // máy dùng chung: không để lại dữ liệu của tài khoản
  }
  try{ sessionStorage.removeItem(LS+":auth"); localStorage.removeItem(LS+":auth"); }catch(e){}
  location.reload();
});
(async()=>{
  let r=null; try{ r=await api("/api/me"); }catch(e){}
  if(r&&r.ok&&r.j.u){
    try{ await startSync(r.j.u); unlock(); return; }
    catch(e){ showGate("account"); $("loginErr").textContent="Không tải được dữ liệu tài khoản. Tải lại trang để thử lại."; return; }
  }
  if(r&&r.status===401){ showGate("account"); return; }
  showGate("legacy"); if(stored()===AUTH.hash) unlock();
})();
})();
