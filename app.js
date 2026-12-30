/* VietStride: tổng quan thị trường, bảng điện, danh sách theo dõi, bộ lọc tín hiệu, phân tích mã.
   Dữ liệu lịch sử đi kèm trang (data/), dữ liệu trong phiên lấy trực tiếp từ API công khai của VNDirect và VPS. */
(() => {
"use strict";
const {DRV,drvGroupOf,STYLES,BAND_PCT,SIGDEF,WEIGHTS,METHODS,GRP,GRP_INFO,VAL_NAME,sectorGroup,isFin,clamp,num,lin,avgS,median,sortedOf,pctOf,avgRange,lastNum,nums,sdOf,recSide,REC_VN,revisionsOf,CONS_DAYS,CONS_MIN}=VSModel;   // model.js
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
const $ = id => document.getElementById(id);
const ls = { get(k,d){ try{ const v=localStorage.getItem(LS+":"+k); return v==null?d:JSON.parse(v); }catch(e){ return d; } }, set(k,v){ try{ localStorage.setItem(LS+":"+k,JSON.stringify(v)); }catch(e){} if(ls.onSet) ls.onSet(k); } };

/* Sàn theo ngày hiệu lực và đợt chuyển sàn (exchange.js); boot() nạp lịch từ exchange-transfer.json và lịch sử sàn từ data/a/floor.json */
let XF=VSExchange;
/* mã đang cảnh báo, kiểm soát, hạn chế, đình chỉ giao dịch (data/a/status-now.json, theo văn bản của Sở); không đổi khi mã chuyển sàn */
let STAT={};
/* x = [trạng thái, từ ngày, văn bản, ngày công bố, ngày hiệu lực | null, [trạng thái sắp áp dụng, ngày công bố, ngày hiệu lực]] */
const statNote=code=>{ const x=STAT[code]; if(!x) return ""; const nx=x[5]&&x[5][2]>todayIso()?"; từ "+dmy(x[5][2])+": "+(VSStatus.text({st:x[5][0]})||"hết diện hạn chế, cảnh báo")+" (công bố "+dmy(x[5][1])+")":"";
  return x[0].length?" · "+VSStatus.text({st:x[0]})+(x[4]?" (hiệu lực từ "+dmy(x[4])+", công bố "+dmy(x[3])+")":" (công bố "+dmy(x[3]||x[1])+", chưa rõ ngày hiệu lực)")+nx:nx?" · "+nx.slice(2):""; };
/* mã thiếu dữ liệu (data/a/cov.json do cổng dữ liệu ghi): chỉ tiêu nào thiếu quá ngưỡng thì không tính (coverage.js) */
let COV=null;
const covMiss=()=>VSCov.missing(COV,D.length?iso(D[D.length-1]):"",c=>A[c]&&A[c].v>0);
const covOf=(pred,w)=>VSCov.of([...Object.keys(INFO),...((COV&&COV.gone)||[]).filter(c=>!INFO[c])].filter(c=>(!INFO[c]||pred(c))&&!(A[c]&&A[c].halt)),covMiss(),w);
const wVal=c=>A[c]?A[c].gt:null, wCap=c=>{ const f=INFO[c]&&INFO[c].fu; return f?f.mcap:null; };
const covNote=t=>el("p",{class:"note",style:"margin:10px 0 0",text:t});
let U=null, D=[], SER={}, INFO={}, A={}, BAND={}, bandDate=null;
let selected = ls.get("sel","FPT"), sortKey="score", sortDir=-1, sig="all", floorF="all", page=0, indMode="rsi";
let style = ls.get("style","balanced"); if(!STYLES[style]) style="balanced";
let stars = new Set(ls.get("stars",[]));
let tab = "overview";
const OV = {idx:ls.get("idx","VNINDEX"), range:ls.get("range","126"), mov:"up", movFloor:"all", lead:"VNINDEX", notMin:5, secSort:"d1", fMode:"1", news:"market", ev:"next", evType:""};
let INTRA={}, LIQ=null, FOREIGN=null, FOREIGN1=null, NEWS={}, EVENTS=null, LIVEIDX={};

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
function critDots(r){ const w=el("span",{class:"crit","aria-hidden":"true"}); (r.crit||[]).forEach((on,k)=>w.append(el("i",{class:on?"on":"",title:METHODS[k].n+" ("+METHODS[k].who+")"+(on?": đạt":": chưa đạt")}))); return w; }
const loadingEl=t=>el("div",{class:"loading",text:t});
const emptyEl=t=>el("div",{class:"empty",text:t});

/* ---------- indicators ---------- */
const {sma,ema,rsi,macd,stdev,atr,maxOf,minOf}=VSModel;

function tick(p,floor){ if(floor!=="HOSE") return 0.1; return p<10?0.01:p<50?0.05:0.1; }
function limits(code,ref){
  const inf=INFO[code];
  if(BAND[code] && bandDate===D[D.length-1]) return {ref:BAND[code][0],ceil:BAND[code][1],flo:BAND[code][2]};
  const p=BAND_PCT[inf.f]||.07, t1=tick(ref*(1+p),inf.f), t2=tick(ref*(1-p),inf.f);
  return {ref, ceil:Math.floor(ref*(1+p)/t1+1e-9)*t1, flo:Math.ceil(ref*(1-p)/t2-1e-9)*t2};
}

/* ---------- analysis ---------- */
/* =====================================================================
   MÔ HÌNH NGHIÊN CỨU CỔ PHIẾU (thang 100 điểm, định hướng dài hạn)
   Từ trên xuống: 01 vĩ mô → 02 ngành → 03 tài chính, 04 định tính → 05 dự phóng & định giá (+ kỹ thuật, dòng tiền, tâm lý)
   → 06 rủi ro & phản biện → 07 tổng hợp. Kết hợp từ dưới lên: chỉ số tài chính của từng doanh nghiệp so với ngành.
   ===================================================================== */

/* chuỗi giá bỏ các ngày mã tạm ngừng để chuyển sàn (khối lượng null): đó không phải phiên, không tính vào bình quân, thanh khoản, chỉ báo */
function liveSer(s){ if(!s.v.some(x=>x===null)) return s; const o={}; for(const k of ["o","h","l","c","v"]) o[k]=s[k].filter((_,i)=>s.v[i]!==null); return o; }
function analyse(code, full){
  const s0=SER[code], s=liveSer(s0), halt=s0.v[s0.v.length-1]===null, inf=INFO[code], f=inf.fu||{};
  const out=analyseLive(code,full,s,inf,f);
  if(out&&halt){ out.halt=true; out.d1=0; out.prev=out.px; out.v=0; out.val=0; out.vr=null; out.sig=[]; }   // hôm nay mã không giao dịch: không có biến động, không có tín hiệu
  return out;
}
function analyseLive(code, full, s, inf, f){
  const c=s.c, h=s.h, l=s.l, v=s.v, n=c.length, i=n-1;
  if(n<2) return null;
  const px=c[i], prev=c[i-1];
  let gt=0,k=0; for(let q=Math.max(0,n-20);q<n;q++){gt+=c[q]*v[q]*1000;k++;} gt/=k||1;
  const bv=f.bvps>0?f.bvps/1000:(f.pb>0&&inf.fpx?inf.fpx/f.pb:null);
  const eps=f.eps, pe=eps>0?px*1000/eps:null, pb=bv>0?px/bv:null;
  const chg=b=>n>b&&c[i-b]?px/c[i-b]-1:null;
  const base={code,px,prev,d1:prev?px/prev-1:0,w1:chg(5),m1:chg(21),m3:chg(63),m6:chg(126),pe,pb,roe:f.roe,eps,bv,gt,v:v[i],val:px*v[i]*1000,
    mcap:f.mcap&&inf.fpx?f.mcap*px/inf.fpx:f.mcap,sig:[],crit:[],critN:0,score:null,grp:sectorGroup(inf.i)};
  if(n<30){ return Object.assign(base,{rsi:null,short:true}); }
  const ma20=sma(c,20), ma50=sma(c,50), ma200=sma(c,200), r=rsi(c), md=macd(c), at=atr(h,l,c), av20=sma(v,20);
  const R=r[i], H=md.h[i], Hp=md.h[i-1];
  const hi52=maxOf(h,n-250,n), lo52=minOf(l,n-250,n);
  const vr=av20[i-1]?v[i]/av20[i-1]:null;
  let golden=false, death=false;
  if(ma50[i]!=null&&ma200[i]!=null) for(let q=Math.max(1,i-4);q<=i;q++){ if(ma200[q-1]!=null){
    if(ma50[q-1]<=ma200[q-1]&&ma50[q]>ma200[q]) golden=true;
    if(ma50[q-1]>=ma200[q-1]&&ma50[q]<ma200[q]) death=true; } }
  // biến động, sụt giảm tối đa, dòng tiền theo khối lượng
  let sr=0,sr2=0,m=0; for(let q=Math.max(1,n-60);q<n;q++){ const x=c[q]/c[q-1]-1; sr+=x; sr2+=x*x; m++; }
  const vol=m>10?Math.sqrt(Math.max(0,sr2/m-(sr/m)**2)*250):null;
  let pk=-Infinity, mdd=0; for(let q=Math.max(0,n-250);q<n;q++){ if(c[q]>pk) pk=c[q]; mdd=Math.max(mdd,1-c[q]/pk); }
  let uv=0,dv=0; for(let q=Math.max(1,n-20);q<n;q++){ if(c[q]>c[q-1]) uv+=v[q]; else if(c[q]<c[q-1]) dv+=v[q]; }
  const udv=dv>0?uv/dv:(uv>0?3:1);
  const av60=avgRange(v,n-60,n), volTrend=av60?avgRange(v,n-20,n)/av60:1;
  const m6x=n>126&&c[i-126]?c[i-21]/c[i-126]-1:null;          // động lượng 6 tháng, bỏ tháng gần nhất
  const rng20=(maxOf(h,i-19,n)-minOf(l,i-19,n))/px;
  const ma50s=ma50[i]!=null&&ma50[i-10]!=null?ma50[i]/ma50[i-10]-1:null;
  const A_=at[i]||px*.02, support=minOf(l,i-19,n), resist=maxOf(h,i-19,n);
  const boxHi=maxOf(h,i-20,i), boxLo=minOf(l,i-20,i), vrr=vr==null?1:vr;
  // tín hiệu phiên gần nhất (dùng cho Bộ lọc tín hiệu)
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
    const strong=side=>sg.some(s=>s.side===side&&s.str>=3);
    for(let q=sg.length-1;q>=0;q--){ if((sg[q].k==="rsiUp"&&strong("sell"))||(sg[q].k==="rsiDn"&&strong("buy"))) sg.splice(q,1); }
  }
  const out=Object.assign(base,{rsi:R,macdH:H,hi52,lo52,atr:A_,support,resist,stop:px-2*A_,target:Math.max(resist,px+3*A_),av20:av20[i],vr,
    ma20:ma20[i],ma50:ma50[i],ma200:ma200[i],sig:sg,vol,mdd,udv,volTrend,m6x,rng20,ma50s});
  if(full) out.ind={ma20,ma50,ma200,rsi:r,macd:md,sd:stdev(c,20,ma20)};
  if(full&&CTX) scoreStock(out);
  return out;
}

/* ---------- dữ liệu mở rộng: 20 quý chỉ số, giá tuần 5 năm, khuyến nghị CTCK, vĩ mô và biến dẫn dắt ngành ---------- */
let FQ=null, W5=null, RECS=null, MACRO=null, MCTX=null, RVROWS=null, SIGL=null, FCR=null, DQ, QF=null, QMISS=false; const EXT={};
async function loadExtras(){
  const get=n=>fetch("data/"+n+".json").then(r=>r.ok?r.json():null).catch(()=>null);
  let RA; [FQ,W5,RECS,MACRO,RA,SIGL,FCR,QF]=await Promise.all(["fq","w5","recs","macro","a/recs","a/sig/latest","a/fc/rev","a/quarantine"].map(get));
  // lịch sử khuyến nghị CTCK từ 2019 trong kho dữ liệu: [mã, CTCK, chuyên viên, khuyến nghị, ngày, giá lúc báo cáo, giá mục tiêu, thời điểm ghi nhận]
  RVROWS=null;
  if(RA&&Array.isArray(RA.r)){ RVROWS={}; for(const x of RA.r){ (RVROWS[x[0]]=RVROWS[x[0]]||[]).push([x[1],x[2],x[3],x[4],x[5],x[6]]); } }
  else if(RECS&&RECS.s){ RVROWS={}; for(const c in RECS.s) RVROWS[c]=RECS.s[c].map(x=>[x[0],"",x[1],x[2],x[3],x[4]]); }
  // Trang NHNN chặn máy chủ tải dữ liệu ở nước ngoài: khi thiếu thì hỏi qua máy chủ Cloudflare của trang
  const sbvOk=k=>/^ok/.test((MACRO&&MACRO.src&&MACRO.src[k])||"");
  if(MACRO&&(!sbvOk("sbvCredit")||!sbvOk("sbvRate"))){
    const s=await fetch("/api/sbv",{credentials:"same-origin",signal:AbortSignal.timeout(9000)}).then(r=>r.ok?r.json():null).catch(()=>null);
    if(s){ MACRO.src=MACRO.src||{};
      if(s.credit){ MACRO.credit=s.credit; MACRO.src.sbvCredit="ok"; }
      if(s.interbank){ MACRO.interbank=s.interbank; MACRO.src.sbvRate="ok"; } }
  }
  // Giai đoạn 2B: bỏ điểm INVALID, SUSPECT (data/a/quarantine.json) khỏi số vĩ mô trước khi tính điểm và hiển thị; không điền số thay thế
  // không đọc được danh sách cách ly thì không dùng số vĩ mô (không quay về dữ liệu gốc chưa kiểm)
  QMISS=!!(MACRO&&!(QF&&Array.isArray(QF.pts)&&window.VSQuarantine));
  MACRO=QMISS?null:MACRO?VSQuarantine.cleanMacro(MACRO,QF):MACRO;
  for(const k in EXT) delete EXT[k];
  MCTX=MACRO?buildMacro():null;
}
function extOf(code){
  if(EXT[code]) return EXT[code];
  const o={};
  const q=FQ&&FQ.s&&FQ.s[code];
  if(q){
    o.q=q;
    o.roeAvg=avgS(q.roe||[]); o.roeSd=sdOf(q.roe); const rv=nums(q.roe); o.roeMin=rv.length>=8?Math.min(...rv):null;
    o.gmSd=sdOf(q.gm);
    const np=nums(q.np); o.npPos=np.length>=8?np.filter(x=>x>0).length/np.length:null;
    const cagr=a=>{ if(!a) return null; let i0=-1; for(let i=0;i<a.length;i++) if(num(a[i])){ i0=i; break; } const iL=a.length-1; if(i0<0||!num(a[iL])||iL-i0<8||!(a[i0]>0)||!(a[iL]>0)) return null; return Math.pow(a[iL]/a[i0],4/(iL-i0))-1; };
    o.revCagr=cagr(q.rev); o.npCagr=cagr(q.np);
    const g8=nums((q.npg||[]).slice(-8)); o.grPos=g8.length>=4?g8.filter(x=>x>0).length/g8.length:null;
    const band=a=>{ const v=nums(a).filter(x=>x>0&&x<300); if(v.length<12) return null; const s=v.slice().sort((p,r)=>p-r); return {med:median(v),lo:s[Math.floor(s.length*.1)],hi:s[Math.min(s.length-1,Math.floor(s.length*.9))],min:s[0],max:s[s.length-1],n:v.length,now:lastNum(a)}; };
    o.peH=band(q.pe); o.pbH=band(q.pb);
  }
  const w=W5&&W5.c&&W5.c[code];
  if(w){ const v=nums(w); if(v.length>=52){ o.yrs5=(v.length-1)/52; o.ret5=Math.pow(v[v.length-1]/v[0],1/o.yrs5)-1;
    let pk=0,mdd=0; for(const x of v){ if(x>pk) pk=x; mdd=Math.max(mdd,1-x/pk); } o.mdd5=mdd;
    let s=0,s2=0,m=0; for(let i=1;i<v.length;i++){ const r=Math.log(v[i]/v[i-1]); if(isFinite(r)){ s+=r; s2+=r*r; m++; } } o.vol5=m>20?Math.sqrt(Math.max(0,s2/m-(s/m)**2)*52):null; } }
  const rr=RVROWS&&RVROWS[code];
  if(rr&&rr.length){
    const rv=revisionsOf(rr,todayIso()); o.rv=rv;
    o.recs=rv.events.map(e=>[e.firm,e.type,e.date,e.px,e.target]);          // mới nhất trước
    const c=rv.cons;
    if(c.enough) o.cons={n:c.n,avg:c.avg,med:c.med,lo:c.lo,hi:c.hi,buy:c.buy,hold:c.hold,sell:c.sell,last:c.last,list:c.list.map(x=>[x[0],x[2],x[3],x[4],x[5]])};
  }
  return EXT[code]=o;
}

/* --- 01 · vĩ mô từ số liệu thật: Cục Thống kê, NHNN, IMF, World Bank, FRED, VNDirect --- */
const COM_N={GEN1ST_BRENT_OIL:"Dầu Brent",GEN1ST_WTI_OIL:"Dầu WTI",GEN1ST_N_GAS:"Khí tự nhiên",HRC_3MM_EXPORT:"Thép HRC (Thượng Hải)",GEN1ST_TIO:"Quặng sắt 62% kỳ hạn",SPOT_IRON_QINGDAO:"Quặng sắt 62% (Thanh Đảo)",
  SPOT_GOLDS:"Vàng giao ngay",GEN1ST_RUB_TCM:"Cao su TOCOM",GEN1ST_RUB_SHAI:"Cao su Thượng Hải",GEN1ST_SUGAR11:"Đường thô",GEN1ST_COTTON2:"Bông",GEN1ST_COFF_C:"Cà phê",GEN1ST_COPPER:"Đồng",GEN1ST_ALUMI:"Nhôm",
  GEN1ST_SOY_MEAL:"Bột đậu nành",GEN1ST_CORN:"Ngô",USD_VND:"Tỷ giá USD/VND",CNY_VND:"Tỷ giá CNY/VND"};
const NSO_N={cpi:"CPI so với cùng kỳ",iip:"Sản xuất công nghiệp (IIP)",retail:"Bán lẻ hàng hóa và dịch vụ",exp:"Kim ngạch xuất khẩu",imp:"Kim ngạch nhập khẩu",pubinv:"Giải ngân vốn ngân sách (đầu tư công)",
  fdi:"FDI thực hiện",fish:"Sản lượng thủy sản",freight:"Vận tải hàng hóa",tourist:"Khách quốc tế",gdp:"GDP (theo báo cáo gần nhất)",power:"Sản xuất và phân phối điện",mfg:"Công nghiệp chế biến, chế tạo"};
const wkChg=(a,w=13)=>{ if(!a||a.length<2) return null; const k=Math.max(0,a.length-1-w), x=a[a.length-1][1], y=a[k][1]; return x>0&&y>0?x/y-1:null; };
const wkDiff=(a,w=13)=>{ if(!a||a.length<2) return null; const k=Math.max(0,a.length-1-w); return a[a.length-1][1]-a[k][1]; };
const lastPt=a=>a&&a.length?a[a.length-1]:null;
function nsoVal(k){
  const src=k==="power"||k==="mfg"?(MACRO.nsoIip||[]):(MACRO.nso||[]);
  for(const r of src) if(num(r[k])) return {v:r[k],d:r.d,url:r.url,title:r.title};
  return null;
}
function creditNow(){
  const c=MACRO&&MACRO.credit; if(!c||!c.length) return null;
  const [lab,v]=c[c.length-1], mo=+String(lab).split("/")[0];
  return {v,lab,ann:mo>0?v/mo*12:v};
}
/* ngày bắt đầu dùng số cũ của một chỉ tiêu vĩ mô (nguồn lỗi, giữ số hợp lệ gần nhất), null nếu số đang mới */
function macroStaleOf(x){
  const st=MACRO.stale||{}, ss=MACRO.sstale||{}, F=MACRO.fred||{};
  if(x.src==="Cục Thống kê") return st.nso||null;
  if(x.k==="credit") return st.sbvCredit||null;
  if(x.k==="ib") return st.sbvRate||null;
  const key={fx:"com.USD_VND",fed:"fred.DFF",us10:"fred.DGS10",dxy:F.DTWEXBGS?"fred.DTWEXBGS":"fred.DXY",lend:"wb.FR.INR.LEND"}[x.k]
    ||(x.src==="IMF"?{gdp:"imf.NGDP_RPCH",cpi:"imf.PCPIPCH"}[x.k]:x.src==="World Bank"&&x.k==="gdp"?"wb.NY.GDP.MKTP.KD.ZG":null);
  return key?ss[key]||null:null;
}
function buildMacro(){
  const M=MACRO, it=[], y=new Date().getFullYear();
  const add=(k,n,val,txt,s,src,d,url)=>it.push({k,n,val,txt,s,src,d,url});
  const P=(x,d=1)=>num(x)?nf(d).format(x)+"%":"—";
  const imfG=M.imf&&M.imf.NGDP_RPCH, imfC=M.imf&&M.imf.PCPIPCH, wbG=M.wb&&M.wb["NY.GDP.MKTP.KD.ZG"];
  const nG=nsoVal("gdp");
  const gNow=nG?nG.v:(imfG&&num(imfG[y])?imfG[y]:wbG?Object.entries(wbG).sort().pop()?.[1]:null);
  if(num(gNow)) add("gdp","Tăng trưởng GDP",P(gNow,2),(imfG&&num(imfG[y+1])?"IMF dự báo "+(y+1)+": "+P(imfG[y+1]):"")+(nG?"":" (số liệu năm)"),lin(gNow,4,8),nG?"Cục Thống kê":imfG?"IMF":"World Bank",nG?nG.d:null,nG?nG.url:null);
  const cpi=nsoVal("cpi"); const core=(M.nso||[]).find(r=>num(r.core));
  if(cpi) add("cpi","Lạm phát (CPI so với cùng kỳ)",P(cpi.v,2),core?"lạm phát cơ bản bình quân "+P(core.core,2):"",lin(cpi.v,6,2.5),"Cục Thống kê",cpi.d,cpi.url);
  else if(imfC&&num(imfC[y])) add("cpi","Lạm phát năm "+y,P(imfC[y]),"IMF dự báo",lin(imfC[y],6,2.5),"IMF");
  for(const [k,lo,hi] of [["iip",0,12],["retail",4,12],["exp",-5,20],["imp",-5,20],["pubinv",0,25],["fdi",-10,15]]){
    const x=nsoVal(k); if(x) add(k,NSO_N[k],(x.v>0?"+":"")+P(x.v),"so với cùng kỳ",lin(x.v,lo,hi),"Cục Thống kê",x.d,x.url); }
  const cr=creditNow();
  if(cr) add("credit","Tăng trưởng tín dụng",P(cr.v,2),"từ đầu năm đến "+cr.lab+", ước cả năm "+P(cr.ann),lin(cr.ann,8,16),"Ngân hàng Nhà nước");
  if(M.interbank&&num(M.interbank["Qua đêm"])) add("ib","Lãi suất liên ngân hàng qua đêm",P(M.interbank["Qua đêm"],2),M.interbank["1 Tháng"]?"kỳ hạn 1 tháng "+P(M.interbank["1 Tháng"],2):"",lin(M.interbank["Qua đêm"],6,2),"Ngân hàng Nhà nước",M.interbank.d);
  const wbL=M.wb&&M.wb["FR.INR.LEND"]; if(wbL){ const e=Object.entries(wbL).sort().pop(); if(e) add("lend","Lãi suất cho vay bình quân",P(e[1],2),"năm "+e[0],lin(e[1],10,6),"World Bank"); }
  const fx=M.com&&M.com.USD_VND, fxc=wkChg(fx);
  if(fx) add("fx","Tỷ giá USD/VND",f0.format(lastPt(fx)[1]),"3 tháng "+pct(fxc,1),lin(fxc,.03,-.01),"VNDirect",lastPt(fx)[0]);
  const F=M.fred||{}, fs=k=>(M.fsrc&&M.fsrc[k])||"FRED";
  const fo=Array.isArray(M.fomc)&&M.fomc[0];
  if(F.DFF) add("fed","Lãi suất Fed (hiệu dụng EFFR, bình quân tuần)",P(lastPt(F.DFF)[1],2),(M.nyTarget&&num(M.nyTarget.effr)?"ngày "+dmy(M.nyTarget.d)+": "+P(M.nyTarget.effr,2)+"; ":"")+"6 tháng "+(wkDiff(F.DFF,26)>=0?"+":"")+f2.format(wkDiff(F.DFF,26))+" điểm %",lin(wkDiff(F.DFF,26),.5,-.5),fs("DFF"),lastPt(F.DFF)[0]);
  if(F.DGS10) add("us10","Lợi suất TPCP Mỹ 10 năm",P(lastPt(F.DGS10)[1],2),"3 tháng "+(wkDiff(F.DGS10)>=0?"+":"")+f2.format(wkDiff(F.DGS10))+" điểm %",lin(wkDiff(F.DGS10),.4,-.4),fs("DGS10"),lastPt(F.DGS10)[0]);
  const DX=F.DTWEXBGS||F.DXY, dxK=F.DTWEXBGS?"DTWEXBGS":"DXY";
  if(DX) add("dxy",F.DTWEXBGS?"Chỉ số USD (rộng)":"Chỉ số USD (DXY)",f1.format(lastPt(DX)[1]),"3 tháng "+pct(wkChg(DX),1),lin(wkChg(DX),.04,-.04),fs(dxK),lastPt(DX)[0]);
  const score=avgS(it.map(x=>x.s));
  /* Giai đoạn 2B: chỉ hiển thị, KHÔNG vào điểm vĩ mô (giữ nguyên công thức và trọng số chấm điểm) */
  const info=[], inf=(n,val,txt,src,d,url)=>info.push({k:"i",n,val,txt,s:null,src,d,url,info:1});
  if(fo&&num(fo[1])&&num(fo[2])) inf("Lãi suất mục tiêu của Fed (biên)",nf(2).format(fo[1])+"–"+nf(2).format(fo[2])+"%",(fo[3]>0?"tăng ":fo[3]<0?"giảm ":"giữ nguyên")+(fo[3]?Math.abs(fo[3])+" điểm cơ bản":"")+" tại cuộc họp FOMC; khác lãi suất hiệu dụng ở dòng trên","Fed (FOMC)",fo[0],"https://www.federalreserve.gov/monetarypolicy/openmarket.htm");
  if(F.DTWEXBGS&&F.DXY) inf("Chỉ số DXY (ICE, 6 đồng tiền)",f1.format(lastPt(F.DXY)[1]),"khác chỉ số USD rộng của Fed; 3 tháng "+pct(wkChg(F.DXY),1),fs("DXY"),lastPt(F.DXY)[0]);
  const B=M.sbv||{};
  if(B.central&&num(B.central.v)) inf("Tỷ giá trung tâm USD/VND",f0.format(B.central.v),B.central.doc?"văn bản "+B.central.doc:"","Ngân hàng Nhà nước",B.central.d,"https://sbv.gov.vn/t%E1%BB%B7-gi%C3%A1");
  if(M.vcb&&num(M.vcb.sell)) inf("Tỷ giá USD/VND thương mại (bán ra)",f0.format(M.vcb.sell),"mua chuyển khoản "+f0.format(M.vcb.transfer),"Vietcombank",M.vcb.d);
  if(B.ib&&B.ib.d&&B.ib.r&&num(B.ib.r["Qua đêm"])) inf("Liên ngân hàng qua đêm (bình quân, chỉ hiển thị)",P(B.ib.r["Qua đêm"],2),["1 Tuần","1 Tháng","3 Tháng"].filter(k=>num(B.ib.r[k])).map(k=>k.toLowerCase()+" "+P(B.ib.r[k],2)).join(", "),"Ngân hàng Nhà nước",B.ib.d,"https://sbv.gov.vn/l%C3%A3i-su%E1%BA%A5t1");
  if(B.omo&&B.omo.d) inf("Thị trường mở (ngày gần nhất)",num(B.omo.total)?f0.format(B.omo.total)+" tỷ đồng":"không có giao dịch",(B.omo.rows||[]).map(r=>r.tenor+" ngày "+nf(2).format(r.rate)+"%").slice(0,3).join(", ")+(B.omoNote?" · "+B.omoNote:""),"Ngân hàng Nhà nước",B.omo.d);
  if(B.bills&&B.bills.auction) inf("Tín phiếu NHNN (đợt gần nhất)",num(B.bills.vol)?f0.format(B.bills.vol)+" tỷ đồng":"—",(B.bills.tenor?"kỳ hạn "+B.bills.tenor+" ngày":"")+(B.bills.maturity?", đến hạn "+dmy(B.bills.maturity):""),"Ngân hàng Nhà nước",B.bills.auction);
  return {items:it,info,score,n:it.length};
}

/* --- 02 · biến dẫn dắt từng ngành (dữ liệu đầu vào trước khi có báo cáo tài chính) --- */
function drvGroup(code){
  const i4=(INFO[code]||{}).i4;
  return drvGroupOf(code,i4);
}
function driverItem(spec){
  const [key,sign,base,span]=spec, [kind,id]=key.split(":");
  const imp=sign>0?"thuận":"nghịch";
  if(kind==="com"||kind==="fx"){ const a=MACRO.com&&MACRO.com[id]; const c=wkChg(a); if(c==null) return null;
    return {n:COM_N[id]||id,v:pct(c,1),sub:"3 tháng · "+f2.format(lastPt(a)[1]),s:lin(sign*c,-.15*(kind==="fx"?.2:1),.15*(kind==="fx"?.2:1)),imp,sign,chg:c,src:"VNDirect",d:lastPt(a)[0]}; }
  if(kind==="fred"){ const a=MACRO.fred&&MACRO.fred[id]; const c=wkDiff(a); if(c==null) return null;
    return {n:"Lợi suất TPCP Mỹ 10 năm",v:(c>=0?"+":"")+f2.format(c)+" điểm %",sub:"3 tháng · "+f2.format(lastPt(a)[1])+"%",s:lin(sign*c,-.4,.4),imp,sign,chg:c,src:"FRED",d:lastPt(a)[0]}; }
  if(kind==="nso"){ const x=nsoVal(id); if(!x) return null;
    return {n:NSO_N[id]||id,v:(x.v>0?"+":"")+nf(1).format(x.v)+"%",sub:"so với cùng kỳ",s:lin(sign*(x.v-base),-span,span),imp,sign,chg:x.v/100,src:"Cục Thống kê",d:x.d,url:x.url}; }
  if(kind==="credit"){ const c=creditNow(); if(!c) return null;
    return {n:"Tăng trưởng tín dụng",v:nf(2).format(c.v)+"%",sub:"đến "+c.lab+", ước năm "+nf(1).format(c.ann)+"%",s:lin(sign*(c.ann-12),-4,4),imp,sign,chg:c.ann/100,src:"Ngân hàng Nhà nước"}; }
  if(kind==="ib"){ const r=MACRO.interbank&&MACRO.interbank["Qua đêm"]; if(!num(r)) return null;
    return {n:"Lãi suất liên ngân hàng qua đêm",v:nf(2).format(r)+"%",sub:MACRO.interbank.d||"",s:lin(sign*(r-4),-2,2),imp,sign,chg:r/100,src:"Ngân hàng Nhà nước"}; }
  return null;
}
function driversOf(code){
  if(!MACRO) return null;
  const g=drvGroup(code); if(!g) return null;
  const list=g.d.map(driverItem).filter(Boolean);
  if(!list.length) return {g,list,score:null};
  return {g,list,score:avgS(list.map(x=>x.s))};
}

/* ---------- bối cảnh từ trên xuống: thị trường, ngành, xếp hạng toàn thị trường ---------- */
let CTX=null;
function buildContext(){
  const all=Object.values(A).filter(r=>!r.short);
  const liquid=all.filter(r=>r.gt>=1e9);
  // 01 · vĩ mô, đo gián tiếp qua thị trường (không có nguồn số liệu lãi suất, lạm phát)
  const ix=U.indices.VNINDEX, c=ix.c, n=c.length, last=c[n-1];
  const m50=sma(c,50)[n-1], m200=sma(c,200)[n-1], ixM3=n>63?last/c[n-64]-1:0, ixRsi=rsi(c)[n-1];
  const breadth=liquid.length?liquid.filter(r=>r.ma50!=null&&r.px>r.ma50).length/liquid.length:.5;
  const regimeParts=[m200?(last>m200?1:0):null,m50&&m200?(m50>m200?1:0):null,lin(ixM3,-.1,.1),lin(breadth,.3,.7)];
  const regime=avgS(regimeParts)??.5;
  const mktUp=m50?last>m50:true;
  // 02 · ngành
  const bySec={};
  for(const r of all){ const nm=INFO[r.code].i; if(!nm) continue; (bySec[nm]=bySec[nm]||[]).push(r); }
  const sec={};
  for(const nm in bySec){
    const rs=bySec[nm], liq=rs.filter(r=>r.gt>=.5e9), core=liq.length>=4?liq:rs;   // trung vị ngành tính trên mã có thanh khoản
    const fu=core.map(r=>INFO[r.code].fu||{});
    const S_={n:rs.length,
      pe:median(core.map(r=>r.pe>0&&r.pe<60?r.pe:null)), pb:median(core.map(r=>r.pb>0&&r.pb<15?r.pb:null)),
      roe:median(fu.map(f=>f.roe)), gm:median(fu.map(f=>f.gm)), nim:median(fu.map(f=>f.nim)),
      npg:median(fu.map(f=>num(f.npg)?clamp(f.npg,-1,2):null)), rg:median(fu.map(f=>f.rg)),
      m3:median((liq.length?liq:rs).map(r=>r.m3)),
      breadth:(liq.length?liq:rs).filter(r=>r.ma50!=null&&r.px>r.ma50).length/((liq.length?liq:rs).length||1)};
    S_.rel=num(S_.m3)?S_.m3-ixM3:null;
    S_.parts={growth:lin(S_.npg,-.1,.25),strength:lin(S_.rel,-.1,.1),breadth:lin(S_.breadth,.2,.7),cheap:lin(S_.pe,25,8)};
    S_.score=avgS(Object.values(S_.parts))??.5;
    sec[nm]=S_;
  }
  const secRank=Object.keys(sec).filter(k=>sec[k].n>=3).sort((a,b)=>sec[b].score-sec[a].score);
  // xếp hạng toàn thị trường (mã có thanh khoản ≥ 1 tỷ/phiên)
  const nonFin=liquid.filter(r=>!isFin(r.grp)&&r.pe>0&&num((INFO[r.code].fu||{}).roa));
  const eyS=sortedOf(nonFin.map(r=>1/r.pe)), roaS=sortedOf(nonFin.map(r=>INFO[r.code].fu.roa));
  const magicOf=r=>{ const f=INFO[r.code].fu||{}; if(isFin(r.grp)||!(r.pe>0)||!num(f.roa)) return null; return (pctOf(eyS,1/r.pe)+pctOf(roaS,f.roa))/2; };
  const magicS=sortedOf(nonFin.map(magicOf));
  const momS=sortedOf(liquid.map(r=>r.m6x)), volS=sortedOf(liquid.map(r=>r.vol));
  const eyAll=sortedOf(liquid.map(r=>r.pe>0?1/r.pe:null)), roeAll=sortedOf(liquid.map(r=>(INFO[r.code].fu||{}).roe));
  const quantOf=r=>avgS([r.pe>0?pctOf(eyAll,1/r.pe):0,pctOf(roeAll,(INFO[r.code].fu||{}).roe),pctOf(momS,r.m6x),num(r.vol)?1-pctOf(volS,r.vol):null]);
  const quantS=sortedOf(liquid.map(quantOf));
  CTX={regime,regimeParts,breadth,mktUp,ix:{last,m50,m200,m3:ixM3,rsi:ixRsi},sec,secRank,magicOf,magicS,momS,volS,quantOf,quantS,
    all:{pe:median(liquid.map(r=>r.pe>0&&r.pe<60?r.pe:null)),pb:median(liquid.map(r=>r.pb>0&&r.pb<15?r.pb:null)),roe:median(liquid.map(r=>(INFO[r.code].fu||{}).roe))}};
}
function scoreAll(){ if(!U||!Object.keys(A).length) return; buildContext(); for(const k in A) scoreStock(A[k]); }

/* ---------- 05 · dự phóng 5 năm và định giá theo nhóm ngành ---------- */
function valuation(r,f,sec){
  const G=GRP_INFO[r.grp], px=r.px;
  const beta=num(f.beta)?clamp(f.beta,.6,1.6):1;
  const ke=clamp(.04+.08*beta,.12,.18);                        // chi phí vốn chủ: lãi suất phi rủi ro ~4% + beta × phần bù rủi ro 8%, tối thiểu 12%
  const peS=clamp(sec.pe??CTX.all.pe??12,6,20), pbS=clamp(sec.pb??CTX.all.pb??1.5,.5,5), roeS=num(sec.roe)&&sec.roe>.02?sec.roe:(CTX.all.roe||.12);
  const roe=f.roe, bvK=r.bv>0?r.bv:null;
  const roeN=clamp(.6*(num(roe)?roe:roeS)+.4*roeS,-.1,.3);   // ROE chuẩn hóa: kéo về gần mức ngành (lợi thế vượt trội khó giữ mãi)
  let epsK=r.eps>0?r.eps/1000:null, oneOff=false;
  if(epsK&&bvK&&epsK>bvK*Math.max(roeN,.05)*1.6){ epsK=bvK*Math.max(roeN,.05)*1.6; oneOff=true; }   // lợi nhuận đột biến: giới hạn theo ROE chuẩn hóa
  const payout=num(f.payout)?clamp(f.payout,0,.9):.3;
  // tăng trưởng lợi nhuận dự phóng: trung vị của tăng trưởng LN 3 năm, DT 3 năm, LN 4 quý; giảm dần về 5% vào năm thứ 5
  const g0=clamp(median([f.npg3,f.rg3,num(f.npg)?clamp(f.npg,-.3,.5):null])??.05,-.1,.15), gT=.05;
  const proj=[]; let e=epsK, bvp=bvK;
  for(let t=1;t<=5;t++){ const g=g0+(gT-g0)*(t-1)/4; if(e!=null) e*=1+g; if(bvp!=null) bvp*=1+roeN*(1-payout); proj.push({t,g,eps:e,bv:bvp}); }
  const V={};
  if(epsK){
    V.per=epsK*peS;
    let pv=0; proj.forEach(p=>{ pv+=p.eps*payout/Math.pow(1+ke,p.t); }); V.dcf=pv+proj[4].eps*clamp(peS,6,12)/Math.pow(1+ke,5);
    if(g0>.03){ V.peg=epsK*clamp(g0*100+(f.dy||0)*100,5,15); }
  }
  if(bvK){
    V.pbr=bvK*pbS*clamp(roeN/roeS,.5,1.5);
    if(roeN>0){ const gL=Math.min(.06,Math.max(0,roeN*(1-payout))); V.pbj=bvK*clamp((roeN-gL)/(ke-gL),.2,2.5); }
    V.pen=bvK*roeN*Math.min(peS,clamp(pbS/roeS,5,16));          // lợi nhuận chuẩn hóa = BVPS × ROE chuẩn hóa, nhân P/E ngành
  }
  if(f.dy>0){ const g=.04; V.ddm=Math.min(px*f.dy,(epsK||0)*.9||px*f.dy)*(1+g)/(ke-g); }
  // định giá so với chính lịch sử 5 năm của mã và giá mục tiêu bình quân của các công ty chứng khoán
  const ex=extOf(r.code), W=Object.assign({},G.m), finLike=isFin(r.grp)||r.grp==="re";
  if(ex.peH&&epsK&&!finLike){ V.peh=epsK*clamp(ex.peH.med,4,30); W.peh=.15; }
  if(ex.pbH&&bvK){ V.pbh=bvK*clamp(ex.pbH.med,.3,6); W.pbh=finLike?.2:.05; }
  if(ex.cons){ V.cons=ex.cons.avg; W.cons=.2; }          // chỉ có khi đủ 3 CTCK trong 6 tháng
  const parts=[]; let sw=0, sv=0;
  for(const k in W){ const x=V[k]; if(!(x>0)||x>px*4||x<px*.15) continue; parts.push({k,n:VAL_NAME[k],v:x,w:W[k]}); sw+=W[k]; sv+=W[k]*x; }
  parts.forEach(p=>p.w=p.w/sw);
  let fair=sw?sv/sw:null, capped=false;
  if(fair&&(fair>px*2||fair<px*.4)){ fair=clamp(fair,px*.4,px*2); capped=true; }
  return {fair,up:fair?fair/px-1:null,parts,ke,g0,proj,peS,pbS,roeS,roeN,payout,oneOff,capped};
}

/* ---------- chấm điểm 10 nhóm tiêu chí và 10 phương pháp ---------- */
function scoreStock(r){
  if(r.short||!CTX) { r.score=null; return r; }
  const inf=INFO[r.code], f=inf.fu||{}, g=r.grp, sec=CTX.sec[inf.i]||{score:.5}, fin=isFin(g);
  const val=valuation(r,f,sec); r.val5=val; r.fair=val.fair; r.upside=val.up;
  const S={}, note={}, e=extOf(r.code), drv=driversOf(r.code); r.drv=drv;
  const blend=(a,b,wb)=>a==null?b:b==null?a:(1-wb)*a+wb*b;
  // 03 · sức khỏe tài chính
  S.health= g==="bank"?avgS([lin(f.npl,.03,.01),lin(f.cov,.5,1.5),lin(f.car,.08,.13),lin(f.cc,.02,.005)])
    : (g==="broker"||g==="ins")?avgS([lin(f.de,2.5,.5),lin(f.eqa,.2,.6),lin(f.cr,.8,2)])
    : g==="re"?avgS([lin(f.de,2,.3),lin(f.cr,.8,2.5),num(f.cfo2)?f.cfo2/2:null,lin(f.cfor,-.3,.15),lin(f.ncash,-.8,.2)])
    : avgS([lin(f.de,1.5,.2),lin(f.cr,.8,2),num(f.cfo2)?f.cfo2/2:null,lin(f.cfor,-.1,.15),lin(f.ncash,-.5,.3)]);
  // độ bền 5 năm: số quý có lãi, độ ổn định của ROE
  S.health=blend(S.health,avgS([lin(e.npPos,.6,1),lin(e.roeSd,.1,.02)]),.25);
  // tăng trưởng: 4 quý gần nhất + tăng trưởng kép 5 năm và mức độ đều đặn
  S.growth= g==="bank"?avgS([lin(f.lg,0,.2),lin(f.npg,-.1,.3),lin(f.npg3,0,.2),lin(f.eqg,0,.2)])
    : avgS([lin(f.rg,-.1,.25),lin(f.npg,-.2,.3),lin(f.rg3,0,.2),lin(f.npg3,-.05,.2),lin(f.npgq,-.2,.4)]);
  S.growth=blend(S.growth,avgS([lin(e.revCagr,0,.2),lin(e.npCagr,0,.2),lin(e.grPos,.25,.85)]),.3);
  // định giá: tiềm năng so với giá hợp lý theo ngành, rẻ/đắt so với ngành, so với lịch sử 5 năm của chính mã, PEG
  const rel=(fin||g==="re")?(r.pb>0&&val.pbS?lin(r.pb/val.pbS,1.6,.6):null):(r.pe>0?lin(r.pe/val.peS,1.6,.6):0);
  const hist=(fin||g==="re")?(r.pb>0&&e.pbH?lin(r.pb/e.pbH.med,1.5,.7):null):(r.pe>0&&e.peH?lin(r.pe/e.peH.med,1.5,.7):null);
  const peg=r.pe>0&&val.g0>.03?r.pe/(val.g0*100):null;
  S.value=num(val.up)?.5*lin(val.up,-.3,.4)+.2*(rel??.5)+.15*(hist??rel??.5)+.15*(num(peg)?lin(peg,2,.5):.4):(rel!=null?rel*.6:null);
  if(!(r.eps>0)&&!fin&&num(S.value)) S.value*=.6;            // lỗ 4 quý: trừ điểm định giá
  // 04 · lợi thế cạnh tranh (hào kinh tế) + quản trị
  const moat=avgS([num(f.roe)&&num(sec.roe)&&sec.roe>0?lin(f.roe/sec.roe,.5,1.5):null,lin(f.roe,.05,.2),
    g==="bank"?(num(f.nim)&&sec.nim?lin(f.nim/sec.nim,.7,1.3):null):(num(f.gm)&&sec.gm>0?lin(f.gm/sec.gm,.6,1.4):null),
    lin(f.msp,.003,.08),num(f.npg3)&&num(f.roe)?(f.npg3>0&&f.roe>=.12?1:0):null]);
  const gov=avgS([f.ir?1:0,f.ar?1:0,lin(f.payout,0,.4),lin(f.esop,.03,0),lin(f.capr,.3,0)]);
  S.moat=moat==null?gov:gov==null?moat:.7*moat+.3*gov;
  S.moat=blend(S.moat,avgS([lin(e.roeAvg,.06,.2),lin(e.roeMin,0,.12),g!=="bank"?lin(e.gmSd,.08,.01):null]),.25);   // hiệu quả bền vững 5 năm
  // 01 · vĩ mô: số liệu thật (Cục Thống kê, NHNN, IMF, Fed…) kết hợp chế độ thị trường, khuếch đại theo beta
  const beta=num(f.beta)?clamp(f.beta,.5,1.5):1;
  const mac=MCTX&&num(MCTX.score)?.5*CTX.regime+.5*MCTX.score:CTX.regime;
  S.macro=clamp(.5+(mac-.5)*beta,0,1);
  // 02 · ngành: sức khỏe ngành trên thị trường + biến dẫn dắt ngành (giá hàng hóa, xuất khẩu, tín dụng…)
  S.sector=blend(sec.score??.5,drv&&drv.score,.4);
  // kỹ thuật + động lượng
  const momP=pctOf(CTX.momS,r.m6x);
  S.tech=avgS([r.ma50!=null?(r.px>r.ma50?1:0):null,r.ma200!=null&&r.ma50!=null?(r.ma50>r.ma200?1:0):null,
    num(r.rsi)?(r.rsi>=45&&r.rsi<=70?1:r.rsi>78?.2:r.rsi<30?.3:.6):null,num(r.macdH)?(r.macdH>0?1:0):null,lin(r.px/r.hi52,.7,.95),momP]);
  // dòng tiền: KL phiên tăng/giảm, khối lượng xác nhận xu hướng giá
  S.flow=avgS([lin(r.udv,.6,1.6),num(r.m1)?(r.m1>=0?lin(r.volTrend,.7,1.3):lin(r.volTrend,1.3,.7)):null]);
  // tâm lý: thị trường sợ hãi là cơ hội cho nhà đầu tư dài hạn; cổ phiếu quá hưng phấn bị trừ
  S.mood=avgS([lin(CTX.breadth,.8,.25),num(r.rsi)?lin(r.rsi,82,70):null,lin(r.w1,.2,.05)]);
  // kiểm soát rủi ro: biến động, sụt giảm, beta, thanh khoản, tỷ lệ tự do chuyển nhượng
  S.risk=avgS([num(r.vol)?1-pctOf(CTX.volS,r.vol):null,lin(r.mdd,.6,.15),lin(e.mdd5,.85,.35),lin(f.beta,1.6,.7),r.gt>0?lin(Math.log10(r.gt),8.5,10.5):0,lin(f.ff,.1,.5)]);
  let tot=0, miss=0;
  for(const w of WEIGHTS){ let s=S[w.k]; if(!num(s)){ s=.5; miss+=w.w; } S[w.k]=s; tot+=s*w.w; }
  r.cat=S; r.score=Math.round(tot*10)/10; r.miss=miss;
  r.lowData=!num(f.roe)&&!num(f.eps);
  // 10 phương pháp đầu tư
  const fy=(c,t)=>({pass:!!c,txt:t});
  const growth=val.g0, magicP=CTX.magicOf(r), quantP=CTX.quantOf(r);
  const M={};
  M.graham=r.pe>0&&r.pb>0?fy(r.pe<=15&&r.pe*r.pb<=22.5,"P/E "+f1.format(r.pe)+", P/E × P/B = "+f1.format(r.pe*r.pb)+" (Graham: P/E ≤ 15 và P/E × P/B ≤ 22,5)"):fy(false,"Lỗ hoặc thiếu EPS, giá trị sổ sách");
  M.buffett=fy(num(f.roe)&&f.roe>=.15&&(fin||!num(f.de)||f.de<=1)&&(fin||f.cfo2===2)&&!(num(f.npg3)&&f.npg3<0),
    "ROE "+(num(f.roe)?f1.format(f.roe*100)+"%":"—")+(fin?"":", nợ vay/vốn chủ "+(num(f.de)?f2.format(f.de):"—")+", CFO dương "+(num(f.cfo2)?f.cfo2:"—")+"/2 năm")+" (cần ROE ≥ 15%, nợ thấp, dòng tiền đều)");
  M.fisher=fy(num(f.rg3)&&f.rg3>=.1&&num(f.npg3)&&f.npg3>=.1&&(g==="bank"||!num(f.gm)||!sec.gm||f.gm>=sec.gm*.9),
    "Tăng trưởng 3 năm: doanh thu "+pct(f.rg3,0)+", lợi nhuận "+pct(f.npg3,0)+(g!=="bank"&&num(f.gm)?", biên gộp "+f1.format(f.gm*100)+"% (ngành "+(sec.gm?f1.format(sec.gm*100)+"%":"—")+")":""));
  M.lynch=num(peg)?fy(peg<=1&&growth>.05,"PEG = "+f2.format(peg)+" (P/E chia tốc độ tăng trưởng "+f1.format(growth*100)+"%; tốt khi ≤ 1)"):fy(false,"Không tính được PEG (lỗ hoặc tăng trưởng thấp)");
  M.canslim=fy(num(f.npgq)&&f.npgq>=.25&&num(f.npg3)&&f.npg3>=.15&&r.px>=r.hi52*.85&&momP!=null&&momP>=.7&&CTX.mktUp,
    "LN quý "+pct(f.npgq,0)+", LN 3 năm "+pct(f.npg3,0)+", cách đỉnh 52 tuần "+pct(r.px/r.hi52-1,0)+", sức mạnh giá "+(momP!=null?Math.round(momP*100):"—")+"/100, thị trường "+(CTX.mktUp?"tăng":"giảm"));
  M.magic=magicP!=null?fy(pctOf(CTX.magicS,magicP)>=.7,"Xếp hạng tỷ suất lợi nhuận (E/P) + hiệu quả vốn (ROA): top "+Math.max(1,Math.round((1-pctOf(CTX.magicS,magicP))*100))+"% thị trường"):fy(false,fin?"Không áp dụng cho ngân hàng, chứng khoán, bảo hiểm":"Lỗ hoặc thiếu ROA");
  M.momentum=fy(momP!=null&&momP>=.8&&r.ma50!=null&&r.px>r.ma50&&!(num(f.npgq)&&f.npgq<0),"Lợi suất 6 tháng (bỏ tháng gần nhất) "+pct(r.m6x,0)+", sức mạnh "+(momP!=null?Math.round(momP*100):"—")+"/100");
  const wy=wyckoffPhase(r);
  M.wyckoff=fy(wy==="Tích lũy"||wy==="Tăng giá","Giai đoạn: "+wy+" (KL phiên tăng / phiên giảm "+f2.format(r.udv)+")");
  M.quant=quantP!=null?fy(pctOf(CTX.quantS,quantP)>=.7,"Điểm đa nhân tố (giá trị, chất lượng, động lượng, biến động thấp): "+Math.round(pctOf(CTX.quantS,quantP)*100)+"/100"):fy(false,"Thiếu dữ liệu");
  M.macro=fy(mac>=.5&&S.sector>=.55&&!(drv&&num(drv.score)&&drv.score<.4),"Vĩ mô "+Math.round(mac*100)+"/100"+(MCTX?" (số liệu thật + thị trường)":"")+", triển vọng ngành "+Math.round(S.sector*100)+"/100"+(drv&&num(drv.score)?", biến dẫn dắt ngành "+Math.round(drv.score*100)+"/100":""));
  r.meth=M; r.crit=METHODS.map(x=>M[x.k].pass); r.critN=r.crit.filter(Boolean).length; r.wy=wy;
  return r;
}
function wyckoffPhase(r){
  if(r.ma50==null) return "Chưa xác định";
  const up=r.udv>=1.1, dn=r.udv<=.9, flat=r.rng20<.12;
  if(r.ma200!=null&&r.px>r.ma50&&r.ma50>r.ma200&&(r.ma50s??0)>0&&!dn) return "Tăng giá";
  if(r.ma200!=null&&r.px<r.ma50&&r.ma50<r.ma200&&!up) return "Giảm giá";
  if(flat&&(r.m6??0)<-.1&&up) return "Tích lũy";
  if(flat&&(r.m6??0)>.2&&dn) return "Phân phối";
  return r.px>r.ma50?(up?"Tích lũy":"Đi ngang"):"Đi ngang";
}
function verdict(s){ if(s==null) return ["Chưa đủ dữ liệu","p-wait"]; if(s>=70) return ["Mua","p-buy"]; if(s>=60) return ["Tích lũy","p-acc"]; if(s>=45) return ["Trung lập","p-hold"]; if(s>=35) return ["Giảm tỷ trọng","p-red"]; return ["Bán","p-sell"]; }
const isPos=r=>r.score!=null&&r.score>=60, isNeg=r=>r.score!=null&&r.score<45;
function scoreBar(s){ const bar=el("span",{class:"scorebar",title:s==null?"":"Điểm "+f0.format(s)+"/100"}); if(s!=null){ const fl=el("i"); fl.style.cssText="left:0;width:"+clamp(s,0,100)+"%;background:var("+(s>=60?"--up":s<45?"--down":"--ref")+")"; bar.append(fl); } return bar; }
const vPill=r=>{ const [t,c]=verdict(r.score); return el("span",{class:"pill "+c,text:t+(r.score!=null?" · "+f0.format(r.score):"")}); };
const sigTags=(r,side)=>{ const w=el("span"); for(const s of r.sig) if(!side||s.side===side) w.append(el("span",{class:"tag "+s.side,title:s.txt,text:SIGDEF[s.k][1]})); return w; };
const has=(r,side)=>r.sig.some(s=>s.side===side);

/* ---------- data plumbing ---------- */
function pad(code){ // forward-fill a series to the shared calendar D
  const s=SER[code]; const need=D.length-s.s;
  while(s.c.length<need){ const x=s.c[s.c.length-1]; s.o.push(x);s.h.push(x);s.l.push(x);s.c.push(x);s.v.push(XF.halted(code,iso(D[s.s+s.c.length-1]))?null:0); }
}
function addDate(t){ if(D.includes(t)) return; if(t<D[D.length-1]) return; D.push(t); for(const k in SER) pad(k); }
function setBar(code,t,bar){ const s=SER[code]; if(!s) return; const p=D.indexOf(t)-s.s; if(p<0) return; pad(code); if(!(bar[4]>0)&&XF.halted(code,iso(t))) return; ["o","h","l","c","v"].forEach((f,q)=>s[f][p]=bar[q]); }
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
const floorGone=f=>XF.T.some(t=>t.all&&t.from===f&&todayIso()>=t.first);   // sàn không còn cổ phiếu niêm yết
const idxGone=s=>floorGone(s)&&!XF.indexOn(s,todayIso());   // chỉ số đã dừng cùng sàn: không hiện thẻ, dữ liệu cũ vẫn giữ trong kho
/* ghi chú chuyển sàn của một mã: trong đợt chuyển và 30 ngày sau đó */
function moveNote(code){ const t=XF.find(code), d=todayIso(); if(!t||d>new Date(Date.parse(t.first)+30*864e5).toISOString().slice(0,10)) return "";
  return d<t.halt[0]?" · chuyển sang "+t.to+" từ "+dmy(t.first)+" (tạm ngừng "+t.halt.map(dm).join(", ")+")":d<t.first?" · tạm ngừng để chuyển sang "+t.to+", giao dịch lại "+dmy(t.first):" · chuyển từ "+t.from+" ngày "+dmy(t.first)+(t.full&&d<t.full?", phiên đầu chỉ khớp lệnh lô chẵn, chưa có thỏa thuận và lô lẻ":""); }
/* trong 30 ngày sau ngày chuyển: ghi riêng phần của nhóm chuyển sàn, để số của HOSE tăng do thêm mã không bị hiểu là dòng tiền mới */
const moved30=d=>XF.T.some(t=>d>=t.first&&(Date.parse(d)-Date.parse(t.first))/864e5<=30);
function computeLiq(){
  const n=D.length, L={HOSE:new Float64Array(n),HNX:new Float64Array(n),UPCOM:new Float64Array(n),VN30:new Float64Array(n)};
  /* mỗi phiên tính vào sàn của mã tại chính phiên đó; mv: phần của mã chuyển sàn, off: phiên các mã đó tạm ngừng */
  const day=D.map(iso), mv=new Float64Array(n), off=new Uint8Array(n);
  for(const t of XF.T) day.forEach((d,k)=>{ if(t.hs.has(d)) off[k]=1; });
  for(const code in SER){ const s=SER[code], inf=INFO[code]; if(!inf) continue; const tr=XF.find(code), dyn=tr||XF.H[code], X=inf.x==="VN30"?L.VN30:null; let T=L[inf.f]; if(!T&&!dyn) continue;
    for(let k=0;k<s.c.length;k++){ const val=s.c[k]*s.v[k]*1000; if(!val) continue; const p=s.s+k; if(dyn) T=L[XF.floorAt(code,day[p],inf.f)]; if(!T) continue; T[p]+=val; if(tr) mv[p]+=val; if(X) X[p]+=val; } }
  L.mv=mv; L.off=off; LIQ=L;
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
function liqToday(){ if(!LIQ||!covOf(()=>true,wVal).ok) return null; const i=D.length-1, T=k=>LIQ.HOSE[k]+LIQ.HNX[k]+LIQ.UPCOM[k];
  let ma=0,k=0; for(let q=i-1;q>=Math.max(0,i-20);q--){ ma+=T(q)-LIQ.mv[q]; k++; } ma/=k||1;
  // mã chuyển sàn: bình quân trên các phiên mã được giao dịch; ngày cả nhóm tạm ngừng thì không so nhóm đó
  if(!LIQ.off[i]){ let a=0,b=0; for(let q=i-1;q>=0&&b<20;q--){ if(LIQ.off[q]) continue; a+=LIQ.mv[q]; b++; } ma+=b?a/b:0; }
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
    for(const x of IDX){ if(!U.indices[x.s]||!U.indices[x.s].c.length||idxGone(x.s)) continue;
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
    const end=!XF.indexOn(sym,todayIso());
    card.querySelector(".br").textContent=end?"Đã dừng, đến "+dmy(iso(s.t[n-1])):val?"GT khớp "+f0.format(val/1e9)+" tỷ":"";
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
let xChart=null, xs={}, xFit=true;   // xFit: biểu đồ vừa dựng, lần vẽ đầu phải áp khung thời gian đang chọn
function buildIdxChart(){
  if(!LC) return; if(xChart) xChart.remove();
  xChart=LC.createChart($("idxChart"),chartOpts()); xFit=true;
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
  if(fit!==false||xFit){ xFit=false; const n=T.length, R=+OV.range, f=()=>xChart.timeScale().setVisibleLogicalRange({from:Math.max(0,n-R),to:n+1}); f(); requestAnimationFrame(()=>requestAnimationFrame(f)); }
  $("idxTime").textContent="Nến ngày · MA20 (xanh), MA50 (vàng)";
  showOhlc(null);
}

/* --- breadth for the selected index --- */
function breadthOf(g){
  let up=0,dn=0,fl=0,ce=0,fo=0,val=0;
  for(const code in A){ if(!inGroup(code,g)||A[code].halt) continue; const r=A[code];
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
  const cv=covOf(c=>inGroup(c,x.grp==="HOSE"?"VNINDEX":x.grp)), ct=VSCov.text(cv,"độ rộng");
  if(!cv.ok){ $("breadth").replaceChildren(el("div",{class:"empty",text:ct})); $("bbar").replaceChildren(); return; }
  if(ct) $("breadth").append(el("div",{style:"grid-column:1/-1"},el("small",{class:"note",text:ct})));
  $("bbar").replaceChildren(seg(b.up,"--up"),seg(b.fl,"--ref"),seg(b.dn,"--down"));
}

/* fund-fix.js: chỉ số đã quy đổi (fu.sc) và chỉ số bị bỏ vì là số của quý cũ (fu.old) */
const scOf=a=>{ const f=INFO[a.code]&&INFO[a.code].fu; return f&&f.sc||{}; };
const OLDN={npg:"tăng trưởng LN 4 quý",npg3:"tăng trưởng LN 3 năm",npgq:"tăng trưởng LN quý",payout:"tỷ lệ chi trả cổ tức",rg:"tăng trưởng doanh thu",rg3:"tăng trưởng doanh thu 3 năm",cfor:"CFO / doanh thu",roe:"ROE",de:"nợ vay / vốn chủ",ncash:"tiền mặt ròng",nm:"biên ròng",gm:"biên gộp"};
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
  const tb=el("tbody"); const res={}, cvs=[];
  for(const [name,g] of groups){ let a=aggregate(g); const cv=covOf(c=>inGroup(c,g),wCap), ct=VSCov.text(cv,"định giá "+name); if(ct) cvs.push(ct); if(!cv.ok) a={M:0,n:0,pe:null,pb:null,roe:null,roa:null,ey:null,a50:null,a200:null,hi:null,lo:null};
    res[g]=a; if(g==="HNX"&&floorGone("HNX")) continue;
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
    kv("Đỉnh 52 tuần mới",res.all.hi==null?"—":f0.format(res.all.hi)+" mã",null,"up"),
    kv("Đáy 52 tuần mới",res.all.lo==null?"—":f0.format(res.all.lo)+" mã",null,"down")),
    ...cvs.map(covNote),
    el("p",{class:"note",style:"margin:10px 0 0",text:"P/E HOSE "+(v.pe?f1.format(v.pe):"—")+" lần"+(v.pe?": "+peTxt:"")+" (so với vùng 12 đến 16 lần thường gặp). Lợi nhuận 4 quý gần nhất, giá hiện tại. Tỷ lệ trên MA50/MA200 tính trên mã có GTGD bình quân từ 1 tỷ đồng."}));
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
  const i=n-1, cv=covOf(()=>true,wVal), ct=VSCov.text(cv,"thanh khoản toàn thị trường"), q=liqToday();
  if(!q){ $("liqStats").replaceChildren(el("div",{class:"empty",style:"grid-column:1/-1",text:ct||"Chưa đủ dữ liệu thanh khoản."})); return; }
  const live=q.f<1;
  const kv=(k,v,sub,c)=>el("div",null,el("span",{class:"label",text:k}),el("b",{class:c||"",text:v}),sub?el("small",{text:sub}):null);
  $("liqStats").replaceChildren(
    kv("Toàn thị trường "+dm(iso(D[i]))+(live?(phase()==="lunch"?" (phiên sáng)":" (đang GD)"):""),f0.format(T[i]/1e9)+" tỷ",live?"ước cả phiên "+f0.format(q.proj/1e9)+" tỷ, "+pct(q.r,0)+" so với TB20":pct(q.r,0)+" so với TB20",cls(q.r)),
    kv("Bình quân 20 phiên",f0.format(q.ma/1e9)+" tỷ","phiên trước "+f0.format(T[i-1]/1e9)+" tỷ"),
    kv("HOSE",f0.format(H[i]/1e9)+" tỷ",f0.format(H[i]/T[i]*100)+"% thị trường"+(moved30(iso(D[i]))?"; HOSE cũ "+f0.format((H[i]-LIQ.mv[i])/1e9)+" tỷ, mã từ HNX "+f0.format(LIQ.mv[i]/1e9)+" tỷ":"")),
    floorGone("HNX")?"":kv("HNX",f0.format(X[i]/1e9)+" tỷ",X[i]||XF.floorOpen("HNX",iso(D[i]))?f0.format(X[i]/T[i]*100)+"%":"tạm ngừng để chuyển sang HOSE"),
    kv("UPCoM",f0.format(P[i]/1e9)+" tỷ",f0.format(P[i]/T[i]*100)+"%"),
    kv("VN30",f0.format(LIQ.VN30[i]/1e9)+" tỷ",f0.format(LIQ.VN30[i]/H[i]*100)+"% HOSE"));
  if(ct) $("liqStats").append(el("div",{style:"grid-column:1/-1"},el("small",{class:"note",text:ct})));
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
  const cnt=k=>all.filter(r=>r.critN>=k).length;
  let list=all.filter(r=>r.critN>=OV.notMin).sort((a,b)=>b.critN-a.critN||(b.score??0)-(a.score??0));
  const tb=el("tbody");
  for(const r of list.slice(0,12)){
    tb.append(el("tr",{"data-open":r.code,tabindex:"0"},symCell(r.code),
      el("td",{class:"l"},critDots(r),el("b",{class:"num",text:r.critN+"/10"})),
      el("td",{class:"num "+cls(r.d1),text:f2.format(r.px)}),el("td",{class:"num "+cls(r.d1),text:pct(r.d1)}),el("td",null,vPill(r))));
  }
  if(!list.length) tb.append(el("tr",null,el("td",{colspan:"5",class:"empty",text:"Không có mã đạt mức này."})));
  $("notable").replaceChildren(
    el("div",{class:"card-b",style:"padding-bottom:4px;font-size:.78rem;color:var(--muted)",text:"Đạt ≥ 7/10 phương pháp: "+cnt(7)+" mã · ≥ 6: "+cnt(6)+" mã · ≥ 5: "+cnt(5)+" mã"+(list.length>12?" · hiện 12/"+list.length:"")}),
    el("table",null,el("thead",null,el("tr",null,el("th",{class:"l",text:"Mã"}),el("th",{class:"l",text:"Phương pháp đạt"}),el("th",{text:"Giá"}),el("th",{text:"±%"}),el("th",{text:"Khuyến nghị"}))),tb));
}

/* --- market leaders --- */
function contributions(sym){
  const g=sym==="VNINDEX"?"VNINDEX":sym, prevIdx=idxAt(sym,D[D.length-2]); if(!prevIdx) return null;
  let tot=0; const rows=[];
  for(const code in A){ if(!inGroup(code,g)||A[code].halt) continue; const r=A[code], inf=INFO[code], f=inf.fu; if(!f||!f.mcap||!inf.fpx) continue;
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
  const cv=covOf(c=>inGroup(c,OV.lead),wCap); if(!cv.ok){ $("leaders").replaceChildren(emptyEl(VSCov.text(cv,"đóng góp điểm chỉ số"))); return; }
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
  const S={}, miss=covMiss(), by={}; if(miss.size) for(const c in INFO) if(INFO[c].i&&!(A[c]&&A[c].halt)) (by[INFO[c].i]=by[INFO[c].i]||[]).push(c);
  const bad=[]; for(const i in by) if(!VSCov.of(by[i],miss,wCap).ok||!VSCov.of(by[i],miss,wVal).ok) bad.push(i); SECBAD=bad;
  for(const code in A){ const inf=INFO[code], r=A[code], f=inf.fu; const name=inf.i; if(!name) continue;
    const s=S[name]||(S[name]={name,w:0,d1:0,w1:0,w1w:0,m1:0,m1w:0,m3:0,m3w:0,up:0,dn:0,fl:0,val:0,n:0,mem:[],buy:0,sell:0});
    const w=f&&f.mcap&&inf.fpx?f.mcap*r.prev/inf.fpx:0; s.n++;
    if(r.halt); else if(r.d1>0.00001) s.up++; else if(r.d1<-0.00001) s.dn++; else s.fl++;
    s.val+=r.val||0; if(r.gt>=1e9){ if(has(r,"buy")) s.buy++; if(has(r,"sell")) s.sell++; }
    if(w>0){ s.w+=w; s.d1+=w*r.d1; if(r.w1!=null){s.w1+=w*r.w1;s.w1w+=w;} if(r.m1!=null){s.m1+=w*r.m1;s.m1w+=w;} if(r.m3!=null){s.m3+=w*r.m3;s.m3w+=w;} s.mem.push([code,w,r.d1]); }
  }
  return Object.values(S).filter(s=>s.w>0&&!bad.includes(s.name)).map(s=>({name:s.name,n:s.n,up:s.up,dn:s.dn,fl:s.fl,val:s.val,buy:s.buy,sell:s.sell,
    d1:s.d1/s.w,w1:s.w1w?s.w1/s.w1w:null,m1:s.m1w?s.m1/s.m1w:null,m3:s.m3w?s.m3/s.m3w:null,top:s.mem.sort((a,b)=>b[1]-a[1]).slice(0,3)}));
}
let SECBAD=[];
function renderSectors(){
  const list=sectorStats(), k=OV.secSort;
  list.sort((a,b)=>(b[k]??-9)-(a[k]??-9));
  const up=list.filter(s=>s.d1>0).length;
  $("secSub").textContent="· "+list.length+" ngành, "+up+" ngành tăng"+(SECBAD.length?"; không tính "+SECBAD.length+" ngành vì thiếu dữ liệu: "+SECBAD.join(", "):"");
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
  const agg={}, tot={buy:0,sell:0,net:0,HOSE:0,HNX:0,UPCOM:0,mv:0};
  for(const x of rows){ if(!INFO[x.code]) continue; const a=agg[x.code]||(agg[x.code]={code:x.code,buy:0,sell:0,net:0}); a.buy+=x.buyVal||0; a.sell+=x.sellVal||0; a.net+=x.netVal||0;
    tot.buy+=x.buyVal||0; tot.sell+=x.sellVal||0; tot.net+=x.netVal||0; const fl=XF.floorAt(x.code,x.tradingDate,INFO[x.code].f); if(tot[fl]!=null) tot[fl]+=x.netVal||0; if(fl==="HOSE"&&XF.find(x.code)) tot.mv+=x.netVal||0; }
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
  const t=F.tot, kv=(k,v,c,sub)=>el("div",null,el("span",{class:"label",text:k}),el("b",{class:c||"",text:v}),sub?el("small",{text:sub}):null);
  $("fSum").replaceChildren(el("div",{class:"kv"},kv("Ròng toàn thị trường",tyS(t.net),cls(t.net)),kv("Mua",ty(t.buy)),kv("Bán",ty(t.sell)),
    kv("HOSE",tyS(t.HOSE),cls(t.HOSE),moved30(F.to)?"HOSE cũ "+tyS(t.HOSE-t.mv)+", mã từ HNX "+tyS(t.mv):""),floorGone("HNX")&&!t.HNX?"":kv("HNX",tyS(t.HNX),cls(t.HNX)),kv("UPCoM",tyS(t.UPCOM),cls(t.UPCOM))));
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
  else if(kind==="press"){   // tin tổng hợp từ báo chí (CafeF, VnExpress) qua máy chủ của trang
    const r=await fetch("/api/feed",{credentials:"same-origin"}); if(!r.ok) throw new Error(r.status===401?"Cần đăng nhập để đọc tin báo chí.":"Không tải được tin báo chí.");
    const j=await r.json();
    const items=(j.rss||[]).map(x=>{ const d=x.d?new Date(x.d+7*3600e3).toISOString():""; return {newsTitle:x.t,newsUrl:x.u,newsAbstract:x.ab,newsDate:d.slice(0,10),newsTime:d.slice(11,16),newsSource:x.src,tagCodes:""}; });
    return NEWS.press={at:Date.now(),items:items.slice(0,40),codes:""};
  }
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
  const ms=covMiss(), maOk=covOf(c=>A[c]?A[c].gt>=1e9:ms.has(c)); if(!maOk.ok) all.a50=all.a200=null;                  // thiếu mã quá ngưỡng: không dùng tỷ lệ trên MA50 trong nhận xét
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
  const lead=covOf(c=>inGroup(c,"VNINDEX"),wCap).ok?contributions("VNINDEX"):null, bOk=covOf(()=>true), secs=sectorStats().sort((a,b)=>b.d1-a.d1);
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
      !bOk.ok?VSCov.text(bOk,"độ rộng toàn thị trường"):"Toàn thị trường "+b.up+" mã tăng, "+b.dn+" mã giảm, "+b.fl+" mã đứng giá ("+b.ce+" trần, "+b.fo+" sàn).",
      VSCov.maText(maOk,all.a50,all.a200),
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

/* Toàn thị trường: các lần CTCK đổi giá mục tiêu, khuyến nghị trong 90 ngày */
function renderRevisions(){
  const box=$("revs"); if(!box) return;
  if(!RVROWS){ box.replaceChildren(el("div",{class:"empty",text:"Chưa tải được lịch sử khuyến nghị."})); return; }
  const asOf=todayIso(), from=VSModel.isoMinus(asOf,90), E=[];
  for(const c in RVROWS){ if(!INFO[c]) continue; for(const e of revisionsOf(RVROWS[c],asOf).events){ if(e.date<from) break; E.push(Object.assign({code:c},e)); } }
  E.sort((p,q)=>q.date.localeCompare(p.date)||p.code.localeCompare(q.code));
  const n=k=>E.filter(e=>e.dir===k).length, by={};
  for(const e of E){ if(e.dir!=="up"&&e.dir!=="down") continue; by[e.code]=(by[e.code]||0)+(e.dir==="up"?1:-1); }
  const netUp=Object.values(by).filter(x=>x>0).length, netDn=Object.values(by).filter(x=>x<0).length;
  $("revSub").textContent=E.length+" báo cáo trong 90 ngày";
  if(!E.length){ box.replaceChildren(el("div",{class:"empty",text:"Không có báo cáo mới trong 90 ngày."})); return; }
  const head=el("div",{class:"r3",style:"margin-bottom:8px"},
    el("div",null,el("small",{class:"muted",text:"Giá mục tiêu"}),el("div",{text:n("up")+" lần nâng · "+n("down")+" lần hạ · "+n("same")+" giữ nguyên · "+n("new")+" chưa có báo cáo trước để so"})),
    el("div",null,el("small",{class:"muted",text:"Khuyến nghị"}),el("div",{text:E.filter(e=>e.rec==="upgrade").length+" nâng hạng · "+E.filter(e=>e.rec==="downgrade").length+" hạ hạng"})),
    el("div",null,el("small",{class:"muted",text:"Số mã"}),el("div",{text:netUp+" mã được nâng nhiều hơn hạ · "+netDn+" mã bị hạ nhiều hơn nâng"})));
  const tb=el("div",{class:"tbl-wrap"},el("table",{class:"rtbl"},
    el("thead",null,el("tr",null,...["Ngày","Mã","CTCK","Khuyến nghị","Giá mục tiêu","Thay đổi","So với giá hiện tại"].map((t,k)=>el("th",{class:k<4?"l":"",text:t})))),
    el("tbody",null,...E.slice(0,40).map(x=>{ const px=A[x.code]&&A[x.code].px;
      return el("tr",null,el("td",{class:"l num",text:dmy(x.date)}),el("td",{class:"l"},codeBtn(x.code)),el("td",{class:"l",text:x.firm}),
        el("td",{class:"l"},x.prevType&&x.rec!=="same"?el("span",null,recTag(x.prevType)," → ",recTag(x.type)):recTag(x.type)),
        el("td",{class:"num",text:(x.prevTarget>0&&x.dir!=="same"?f2.format(x.prevTarget)+" → ":"")+(x.target>0?f2.format(x.target):"—")}),
        el("td",{class:"num "+(x.dir==="up"?"up":x.dir==="down"?"down":""),text:REVTXT[x.dir]+(x.chg!=null&&x.dir!=="same"?" "+pct(x.chg,0):"")}),
        el("td",{class:"num "+(x.target>0&&px?cls(x.target-px):""),text:x.target>0&&px?pct(x.target/px-1,0):"—"})); }))));
  box.replaceChildren(head,tb);
}
/* Sổ sự kiện (Giai đoạn 2C): bộ thu thập trên Cloudflare đẩy về /api/events; trang chỉ đọc */
let EVF, EVT=0;
function renderEvents(){
  const box=$("events"); if(!box) return;
  // tải lại khi chưa có (kể cả lần trước bị từ chối do chưa đăng nhập) hoặc bản đang hiện đã quá 5 phút
  if(EVF===undefined||(EVF!==null&&Date.now()-EVT>(EVF?300e3:20e3))){ const keep=EVF; EVF=null; EVT=Date.now();
    fetch("/api/events",{credentials:"same-origin"}).then(r=>r.ok?r.json():null).catch(()=>null).then(j=>{ EVF=j||(keep||false); EVT=Date.now(); safe(renderEvents); }); if(!keep) return; EVF=keep; }
  if(!EVF||!EVF.at){ box.replaceChildren(el("div",{class:"empty",text:EVF===null?"Đang tải sổ sự kiện…":"Chưa có dữ liệu từ bộ thu thập sự kiện."})); return; }
  const vt=s=>{ if(!s) return "—"; const d=new Date(Date.parse(s)+7*3600e3).toISOString(); return d.slice(11,16)+" "+d.slice(8,10)+"/"+d.slice(5,7); };
  const sec=x=>x==null?"—":x<120?Math.round(x)+" giây":Math.round(x/60)+" phút";
  const DIR={"tich-cuc":["up","nghiêng tích cực"],"tieu-cuc":["down","nghiêng tiêu cực"],"trung-tinh":["","trung tính"],"chua-ro":["muted","chưa rõ"]};
  const L=(EVF.items||[]).filter(e=>!e.bf&&e.prio!=="P3").slice(0,30);
  const tb=(head,rows)=>el("div",{class:"tbl-wrap"},el("table",{class:"rtbl"},el("thead",null,el("tr",null,...head.map((t,k)=>el("th",{class:k===2||k===1?"l":"",text:t})))),el("tbody",null,...rows)));
  const left=tb(["Công bố","Mã","Sự kiện","Mức","Chiều tác động","Trễ"],L.map(e=>{ const s0=(e.sources||[]).find(s=>s.src!=="vnd")||(e.sources||[])[0]||{}, d=DIR[e.dir]||["",e.dir];
    return el("tr",{title:"Nguồn: "+(e.sources||[]).map(s=>s.name).join(", ")+" · xác minh: "+e.verify+(e.ver>1?" · phiên bản "+e.ver:"")},el("td",{text:vt(e.t&&e.t.pub)}),
      el("td",{class:"l"},e.code?el("a",{href:"#phan-tich/"+encodeURIComponent(e.code),text:e.code}):el("span",{text:"Vĩ mô"})),
      el("td",{class:"l"},s0.url?el("a",{href:s0.url,target:"_blank",rel:"noopener noreferrer",text:e.title}):el("span",{text:e.title})),
      el("td",{class:e.prio==="P1"?"down":"",text:e.prio}),el("td",{class:d[0],text:d[1]}),el("td",{class:"num",text:sec(e.latencySec&&e.latencySec.pubToIngest)})); }));
  const C=(EVF.cal||[]).filter(c=>c.sched||c.actualAt).sort((a,b)=>String(a.sched||a.actualAt).localeCompare(String(b.sched||b.actualAt)));
  const now=Date.now(), up=C.filter(c=>Date.parse(c.sched||c.actualAt)>=now-3*864e5).slice(0,12);
  const IND={"us.fomc":"FOMC (biên trên)","us.cpi.mom":"CPI Mỹ m/m","us.cpi.yoy":"CPI Mỹ y/y","us.core.mom":"CPI lõi Mỹ m/m","us.nfp":"Việc làm phi NN Mỹ","us.ur":"Thất nghiệp Mỹ","us.gdp":"GDP Mỹ (BEA)","us.pce":"Thu nhập, chi tiêu, PCE Mỹ (BEA)"};
  const v=x=>x==null?"—":String(x).replace(".",",");
  const right=tb(["Giờ công bố (VN)","Chỉ tiêu","Kỳ","Trước","Kỳ vọng","Thực tế","Chênh lệch"],up.map(c=>{ const cs=(c.cons||[]).slice(-1)[0];
    return el("tr",null,el("td",{text:c.sched?vt(c.sched):"chưa có lịch"}),el("td",{class:"l",text:IND[c.ind]||c.ind}),el("td",{class:"l",text:c.period||""}),el("td",{class:"num",text:v(c.prev)}),
      el("td",{class:"num",title:cs?cs.src:"Chưa có nguồn kỳ vọng hợp lệ; hệ thống không tự tạo",text:cs?v(cs.v):"—"}),el("td",{class:"num",text:v(c.revised!=null?c.revised:c.actual)+(c.revised!=null?" (đ/c)":"")}),
      el("td",{class:"num",title:c.surpriseNote||"",text:v(c.surprise)})); }));
  box.replaceChildren(el("div",null,L.length?left:el("div",{class:"empty",text:"Chưa có sự kiện P1, P2 mới."})),el("div",null,up.length?right:el("div",{class:"empty",text:"Chưa có lịch kinh tế."})));
  const S=EVF.stats, H=EVF.health, lt=S&&S.latency&&S.latency["tat-ca"];
  $("evSub").textContent=(EVF.items||[]).length+" sự kiện 3 ngày"+(H&&H.lastTick?" · cập nhật "+vt(H.lastTick):"");
  const cov=S&&S.coverage?Object.entries(S.coverage).map(([k,x])=>k.toUpperCase()+" "+(x.coverage==null?"—":(x.coverage*100).toFixed(1).replace(".",",")+"%")).join(", "):"";
  $("evNote").textContent="Bộ thu thập chạy mỗi phút trên Cloudflare, cả ngoài giờ giao dịch, không phụ thuộc việc mở trang. "+
    (lt?"Độ trễ từ công bố đến tiếp nhận (7 ngày, "+lt.pubToIngest.n+" tin mới): trung vị "+sec(lt.pubToIngest.med)+", P95 "+sec(lt.pubToIngest.p95)+". ":"Chưa đủ tin mới để đo độ trễ. ")+
    (cov?"Độ phủ so với danh sách của sở: "+cov+". ":"")+"Mức quan trọng (P1, P2, P3) tách khỏi chiều tác động; tin nghiêng tích cực không phải tín hiệu mua. Kỳ vọng chỉ hiển thị khi có nguồn hợp lệ ghi trước giờ công bố; hệ thống không tự tạo.";
}
function renderMacro(){
  const box=$("macro"); if(!box) return;
  if(!MACRO||!MCTX){ box.replaceChildren(el("div",{class:"empty",text:QMISS?"Chưa đọc được danh sách cách ly dữ liệu (data/a/quarantine.json) nên tạm không dùng số vĩ mô; điểm cổ phiếu dùng chế độ thị trường như khi thiếu số vĩ mô.":"Chưa có số liệu vĩ mô (đang tải hoặc nguồn lỗi)."})); return; }
  const tone=s=>s>=.6?"up":s<.45?"down":"";
  $("macSub").textContent="điểm "+Math.round(MCTX.score*100)+"/100";
  const tb=(head,rows)=>el("div",{class:"tbl-wrap"},el("table",{class:"rtbl"},el("thead",null,el("tr",null,...head.map((t,k)=>el("th",{class:k===0||k===head.length-1?"l":"",text:t})))),el("tbody",null,...rows)));
  const left=tb(["Chỉ tiêu","Giá trị","Ghi chú","Nguồn"],MCTX.items.concat(MCTX.info||[]).map(x=>el("tr",x.info?{title:"Chỉ hiển thị, không dùng trong điểm vĩ mô"}:null,el("td",{class:"l",text:x.n+(x.info?" ·":"")}),el("td",{class:"num "+tone(x.s),text:x.val}),el("td",{class:"num",style:"color:var(--muted)",text:x.txt||""}),
    el("td",{class:"l"},x.url?el("a",{href:x.url,target:"_blank",rel:"noopener noreferrer",text:x.src}):el("span",{text:x.src}),x.d?el("small",{class:"muted",text:" "+dmy(String(x.d).slice(0,10))}):null,
      (s=>s?el("small",{class:"down",title:"Nguồn lỗi từ ngày này, đang dùng số hợp lệ gần nhất",text:" · số cũ từ "+dmy(String(s).slice(0,10))}):null)(macroStaleOf(x))))));
  const com=MACRO.com||{};
  const right=tb(["Hàng hóa, tỷ giá","Giá","1 tháng","3 tháng","1 năm"],Object.keys(COM_N).filter(k=>com[k]).map(k=>{ const a=com[k], c=w=>wkChg(a,w);
    return el("tr",null,el("td",{class:"l",text:COM_N[k]}),el("td",{class:"num",text:nf(lastPt(a)[1]>=100?0:2).format(lastPt(a)[1])}),...[4,13,52].map(w=>el("td",{class:"num "+cls(c(w)||0),text:pct(c(w),1)}))); }));
  box.replaceChildren(left,right);
  const SN={vnd:"VNDirect",fred:"Lãi suất, USD (Mỹ)",imf:"IMF",wb:"World Bank",nso:"Cục Thống kê",nsoIip:"Cục Thống kê (IIP theo ngành)",sbvCredit:"NHNN (tín dụng)",sbvRate:"NHNN (lãi suất liên ngân hàng)",sbvCentral:"NHNN (tỷ giá trung tâm)",sbvOmo:"NHNN (thị trường mở)",sbvBills:"NHNN (tín phiếu)",sbvPolicy:"NHNN (lãi suất điều hành)",sbvM2:"NHNN (M2)",vcb:"Vietcombank (tỷ giá)",fomc:"Fed (quyết định FOMC)"}, st=MACRO.stale||{}, ss=MACRO.sstale||{}, isOk=k=>/^ok/.test((MACRO.src||{})[k]||"");
  const GRP={vnd:"com.",fred:"fred.",imf:"imf.",wb:"wb."}, SER={"com.USD_VND":"Tỷ giá USD/VND","fred.DFF":"Lãi suất Fed","fred.DGS2":"Lợi suất TPCP Mỹ 2 năm","fred.DGS10":"Lợi suất TPCP Mỹ 10 năm","fred.DTWEXBGS":"Chỉ số USD (rộng)","fred.DXY":"Chỉ số DXY (ICE)","imf.NGDP_RPCH":"IMF: tăng trưởng GDP","imf.PCPIPCH":"IMF: lạm phát","wb.FR.INR.LEND":"World Bank: lãi suất cho vay","wb.NY.GDP.MKTP.KD.ZG":"World Bank: tăng trưởng GDP"};
  const bad=Object.keys(MACRO.src||{}).filter(k=>!isOk(k)&&!st[k]&&!(GRP[k]&&Object.keys(ss).some(s=>s.startsWith(GRP[k])))).map(k=>SN[k]||k);
  const old=[...Object.keys(st).filter(k=>!isOk(k)).map(k=>(SN[k]||k)+" (từ "+dmy(String(st[k]).slice(0,10))+")"),
    ...Object.keys(ss).map(k=>(SER[k]||COM_N[k.slice(4)]||k)+" (từ "+dmy(String(ss[k]).slice(0,10))+")")];
  const hl=MACRO.health||{}, nt=h=>hl[h].nextTry||hl[h].until, paused=Object.keys(hl).filter(h=>nt(h)&&new Date(nt(h))>new Date()).map(h=>h.replace(/^www\./,"")+(hl[h].cls?" ("+hl[h].cls+")":"")+" tới "+new Date(nt(h)).toLocaleString("vi-VN",{hour:"2-digit",minute:"2-digit",day:"2-digit",month:"2-digit"}));
  $("macNote").textContent="Điểm vĩ mô dùng trong mô hình chấm điểm: 50% số liệu kinh tế, 50% chế độ thị trường. Xanh là thuận lợi, đỏ là bất lợi cho thị trường chứng khoán. Cập nhật "+dmy(String(MACRO.updated).slice(0,10))+"."+
    (old.length?" Nguồn lỗi, đang dùng số hợp lệ gần nhất: "+old.join(", ")+".":"")+(bad.length?" Lần cập nhật này không đọc được: "+bad.join(", ")+".":"")+
    (paused.length?" Tạm dừng gọi nguồn hỏng liên tục: "+paused.join(", ")+".":"")+
    (QF&&QF.pts&&QF.pts.some(p=>p.st!=="CORRECTED")?" Cách ly dữ liệu sai (không dùng trong điểm vĩ mô và tín hiệu, không thay bằng số khác): "+
      QF.pts.filter(p=>p.st!=="CORRECTED").slice(0,4).map(p=>(COM_N[String(p.id).slice(4)]||p.id)+" "+(String(p.k).length===10?dmy(p.k):p.k)+" = "+p.v+" ("+(p.st==="INVALID"?"sai":"chờ kiểm chứng")+")").join(", ")+
      (QF.pts.filter(p=>p.st!=="CORRECTED").length>4?" và "+(QF.pts.filter(p=>p.st!=="CORRECTED").length-4)+" điểm khác":"")+".":"");
  /* Chất lượng dữ liệu (Giai đoạn 2A, data/a/dq/report.json): chỉ hiển thị, không dùng trong chấm điểm. Quá hạn tính theo giờ hiện tại từ staleAt. */
  if(DQ===undefined){ DQ=null; fetch("data/a/dq/report.json").then(r=>r.ok?r.json():null).catch(()=>null).then(j=>{ DQ=j||false; if(j) safe(renderMacro); }); }
  if(DQ&&DQ.overall){
    const now=Date.now(), S=Object.values(DQ.series||{});
    const late=S.filter(s=>s.fresh&&s.fresh.st!=="thieu"&&(s.fresh.st==="cu"||(s.fresh.staleAt&&Date.parse(s.fresh.staleAt)<=now))).map(s=>s.name);
    const miss=S.filter(s=>s.fresh&&s.fresh.st==="thieu").map(s=>s.name), lech=Object.values(DQ.xs||{}).filter(x=>x.st==="lech"&&x.def==="cung").map(x=>x.name);
    const ot=DQ.overall.onTime;
    $("macNote").textContent+=" Chất lượng dữ liệu (độc lập với điểm cổ phiếu): "+DQ.overall.score+"/100 trên "+DQ.overall.n+" chuỗi"+(ot?", đúng hạn "+ot.n+"/"+ot.of+" (mục tiêu 95%)":"")+
      (DQ.v>=2?"; 5 chiều: chính xác, độ mới, độ phủ, ổn định, tốc độ, kèm cỡ mẫu trong data/a/dq/report.json":"")+" (độ mới theo lịch công bố của từng chỉ tiêu"+
      (late.length?"; quá hạn: "+late.join(", "):"")+(miss.length?"; chưa có số: "+miss.length+" chuỗi":"")+(lech.length?"; lệch giữa hai nguồn: "+lech.join(", "):"")+").";
  }
}
function renderOverview(){
  safe(renderIdxCards); safe(renderBreadth); safe(()=>fillIdxChart(false));
  if(loading) return;
  safe(renderValuation); safe(renderLiq); safe(renderMovers); safe(renderNotable); safe(renderLeaders); safe(renderSectors);
  safe(renderForeign); safe(renderComment); safe(renderMacro); safe(renderEvents); safe(renderRevisions);
  if(!window.__evTimer) window.__evTimer=setInterval(()=>{ if(!document.hidden) safe(renderEvents); },60e3);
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
  for(const r of j||[]){ const x=IDX.find(q=>q.mc===r.mc); if(!x||!XF.indexOn(x.s,todayIso())) continue; const ot=String(r.ot||"").split("|");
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
    kv("Khuyến nghị Mua, Tích lũy",String(rs.filter(isPos).length),"up"),kv("Giảm tỷ trọng, Bán",String(rs.filter(isNeg).length),"down"),
    kv("Có tín hiệu mua",String(rs.filter(r=>has(r,"buy")).length),"up"),kv("Cảnh báo / cắt lỗ",String(rs.filter(r=>has(r,"sell")).length),"down")));
  const H=["Mã","Giá","±%","KL giữ","Giá vốn","Lãi / lỗ","","1 tuần","1 tháng","3 tháng","60 phiên","Khuyến nghị","PP đạt","Tín hiệu hôm nay","RSI","P/E","P/B","ROE","Cắt lỗ","Mục tiêu","NN ròng"];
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
      el("td",null,cv),el("td",{class:"l"},vPill(r)),el("td",{class:"l"},critDots(r),el("span",{class:"num",text:r.critN+"/10"})),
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
  const buys=pick("buy").sort((a,b)=>b.str-a.str||(b.r.score??0)-(a.r.score??0)||b.r.gt-a.r.gt);
  const sells=pick("sell").sort((a,b)=>(stars.has(b.r.code)-stars.has(a.r.code))||b.str-a.str||b.r.gt-a.r.gt);
  const table=(list,side)=>{
    const tb=el("tbody");
    for(const {r} of list.slice(0,150)){
      tb.append(el("tr",{"data-open":r.code,tabindex:"0"},symCell(r.code),
        el("td",{class:"num "+cls(r.d1),text:f2.format(r.px)}),el("td",{class:"num "+cls(r.d1),text:pct(r.d1)}),
        el("td",{class:"num",text:r.vr==null?"—":f1.format(r.vr)+"×"}),
        el("td",{class:"l",style:"white-space:normal;min-width:150px"},sigTags(r,side)),
        el("td",{class:"l"},vPill(r)),
        el("td",{class:"l"},critDots(r),el("span",{class:"num",text:r.critN+"/10"})),
        side==="buy"?el("td",{class:"num up",text:r.short?"—":f2.format(r.target)}):el("td",{class:"num down",text:r.short?"—":f2.format(r.stop)})));
    }
    if(!list.length) tb.append(el("tr",null,el("td",{colspan:"8",class:"empty",text:"Không có mã nào khớp bộ lọc."})));
    return el("table",null,el("thead",null,el("tr",null,...["Mã","Giá","±%","KL/TB20","Tín hiệu","Khuyến nghị","PP đạt",side==="buy"?"Mục tiêu":"Cắt lỗ 2×ATR"].map((t,k)=>el("th",{class:k===0||k>=4&&k<=6?"l":"",text:t})))),tb);
  };
  $("sBuy").replaceChildren(table(buys,"buy")); $("sSell").replaceChildren(table(sells,"sell"));
  $("sBuyN").textContent="· "+buys.length+" mã"+(buys.length>150?" (hiện 150)":"");
  $("sSellN").textContent="· "+sells.length+" mã"+(sells.length>150?" (hiện 150)":"");
}
/* ---------- tín hiệu sớm: đọc sổ tín hiệu do máy chủ ghi mỗi ngày (data/a/sig/latest.json, xem signals.js) ---------- */
const EG={types:new Set(),dir:"",priced:"",days:7,min:50,star:false};
const DIRTXT={"1":"Tích cực","-1":"Tiêu cực","0":"Chưa rõ"};
const prcTag=p=>p&&p.cls&&SIGL.priced[p.cls]?el("span",{class:"prc "+p.cls,title:SIGL.priced[p.cls].d,text:SIGL.priced[p.cls].n}):el("span",{class:"muted",text:"—"});
const dirTag=d=>el("span",{class:"tag "+(d>0?"buy":d<0?"sell":"info"),text:DIRTXT[String(d)]});
function earlyRows(){
  if(!SIGL||!Array.isArray(SIGL.r)) return [];
  const from=VSModel.isoMinus(SIGL.asOf,EG.days);
  return SIGL.r.filter(s=>s.d>=from&&s.sc>=EG.min&&(!EG.types.size||EG.types.has(s.t))&&(EG.dir===""||String(s.dir)===EG.dir)
    &&(!EG.priced||(s.p&&s.p.cls===EG.priced))&&(!EG.star||(s.code?stars.has(s.code):(s.codes||[]).some(c=>stars.has(c)))));
}
/* giờ phát hiện theo giờ Việt Nam: s.at là giờ UTC lúc máy chủ ghi sổ ("YYYY-MM-DD HH:MMZ") */
const vnAt=at=>{ const t=Date.parse(String(at).replace(" ","T").replace(/Z?$/,"Z")); if(!isFinite(t)) return null;
  const d=new Date(t+7*36e5).toISOString(); return d.slice(8,10)+"/"+d.slice(5,7)+" "+d.slice(11,16); };
function earlyTable(list,withCode){
  const tb=el("tbody"), sm=(t,c)=>el("div",{class:"muted"+(c?" "+c:""),style:"font-size:11px;white-space:nowrap",text:t});
  for(const s of list){
    const T=SIGL.types[s.t]||{n:s.t}, p=s.p, ex=p?(p.exS!=null?p.exS:p.exI):null, now=s.code&&A[s.code]?A[s.code].px:null;
    const since=now&&p&&p.px?now/p.px-1:null, at=vnAt(s.at);
    const who=s.code?el("td",{class:"l"},codeBtn(s.code)):el("td",{class:"l",style:"white-space:normal;min-width:130px"},el("div",{style:"font-weight:600",text:s.g}),
      el("div",null,...(s.codes||[]).filter(c=>INFO[c]).slice(0,4).map(c=>el("span",{style:"margin-right:4px"},codeBtn(c)))));
    const ti=el("td",{class:"l ti"},s.ti,s.src&&s.src.url?el("span",null," · ",el("a",{href:s.src.url,target:"_blank",rel:"noopener",text:"văn bản gốc"})):null,
      s.x&&s.x.ai?el("span",{class:"muted",text:" · cần AI đánh giá quy mô"}):null);
    /* điểm là độ mạnh của thông tin, không nói cơ hội còn sớm: đặt ngay cạnh lúc phát hiện, giá lúc đó và mức giá đã chạy */
    const run=p&&p.r!=null?p.r:null;
    tb.append(el("tr",null,el("td",{class:"l num",text:dmy(s.d)}),withCode?who:null,el("td",{class:"l",text:T.n}),el("td",{class:"l"},dirTag(s.dir)),
      el("td",{class:"num",title:"Độ mạnh của thông tin theo quy tắc, không cho biết cơ hội còn sớm hay muộn: xem giá đã chạy và cột Đã phản ánh",text:String(s.sc)}),
      el("td",{class:"num",style:"white-space:nowrap"},el("div",{text:at||"—"}),
        s.bf?sm("tính lại, không phải lúc thật"):p&&p.px?sm("giá "+f2.format(p.px)+" (đóng cửa "+dmy(p.pxD).slice(0,5)+")"):null),
      el("td",{class:"num",title:p&&p.r!=null?"Giá mã thay đổi trong 20 phiên tính đến phiên dữ liệu của tín hiệu":""},
        el("div",{class:run!=null?cls(run):"",text:run!=null?pct(run,1):"—"}),
        ex!=null?sm("vượt "+(p.exS!=null?"ngành":"VN-Index")+" "+pct(ex,1),cls(ex)):null),
      el("td",{class:"l"},prcTag(p)),
      el("td",{class:"num "+(since!=null?cls(since):""),title:p&&p.pxD?"So với giá đóng cửa "+f2.format(p.px)+" ngày "+dmy(p.pxD):"",text:since!=null?pct(since,1):"—"}),
      ti));
  }
  if(!list.length) tb.append(el("tr",null,el("td",{colspan:"10",class:"empty",text:"Không có tín hiệu nào khớp bộ lọc."})));
  const H=["Ngày",withCode?"Mã / ngành":null,"Loại","Hướng","Điểm","Phát hiện (giờ VN)","Giá đã chạy 20 phiên","Đã phản ánh","Từ lúc phát hiện","Nội dung"].filter(Boolean);
  return el("table",{class:"rtbl etbl"},el("thead",null,el("tr",null,...H.map((t,k)=>el("th",{class:k<4||t==="Nội dung"||t==="Đã phản ánh"||t==="Mã / ngành"?"l":"",text:t})))),tb);
}
function renderEarly(){
  const box=$("eList"); if(!box) return;
  if(!SIGL||!Array.isArray(SIGL.r)){ box.replaceChildren(el("div",{class:"empty",text:loading?"Đang tải sổ tín hiệu…":"Chưa có sổ tín hiệu. Sổ được tạo ở lần cập nhật dữ liệu sau phiên kế tiếp."})); return; }
  const from=VSModel.isoMinus(SIGL.asOf,EG.days), base=SIGL.r.filter(s=>s.d>=from), cnt={};
  for(const s of base) cnt[s.t]=(cnt[s.t]||0)+1;
  $("eTypes").replaceChildren(...Object.keys(SIGL.types).map(k=>{ const T=SIGL.types[k];
    return el("button",{type:"button",class:"chip info","data-etype":k,"aria-pressed":String(EG.types.has(k)),disabled:T.pending?"":null,title:T.d},el("span",{text:T.n}),el("b",{text:T.pending?"chờ AI":String(cnt[k]||0)})); }));
  const L=earlyRows().sort((p,q)=>q.d.localeCompare(p.d)||q.sc-p.sc);
  $("eSub").textContent="· "+L.length+" tín hiệu"+(L.length>300?" (hiện 300)":"");
  $("eUpd").textContent="Dữ liệu đến phiên "+dmy(SIGL.asOf)+" · quét lúc "+String(SIGL.updated||"").replace("Z"," UTC")+" · quy tắc "+SIGL.ver;
  box.replaceChildren(earlyTable(L.slice(0,300),true),el("p",{class:"rnote",style:"margin:8px 12px",text:"Điểm là độ mạnh của thông tin, không cho biết cơ hội còn sớm: một mã điểm cao có thể đã chạy xa trước khi phát hiện. Đọc điểm cùng giờ phát hiện, giá lúc phát hiện, mức giá đã chạy 20 phiên và cột Đã phản ánh. Dòng \"tính lại\" là tín hiệu dựng lại cho các phiên trước khi có sổ, không phải lúc phát hiện thật."}));
  $("ePricedNote").textContent=Object.values(SIGL.priced).map(x=>x.n+": "+x.d).join(" ");
  $("eTypeNote").replaceChildren(el("b",{text:"Các nhóm tín hiệu. "}),...Object.values(SIGL.types).map(T=>el("span",null,el("b",{text:T.n+": "}),T.d+" ")));
  safe(renderBT);
}
/* ---------- hiệu quả tín hiệu: kết quả kiểm định do máy chủ tính (data/a/bt/summary.json, xem backtest.js) ---------- */
let BT=null, btH=20, btLoading=null;
function ensureBT(){
  if(BT||btLoading) return btLoading;
  return btLoading=fetch("data/a/bt/summary.json").then(r=>r.ok?r.json():null).catch(()=>null).then(j=>{ BT=j||{missing:true}; if(tab==="early") safe(renderBT); });
}
const PCT=x=>x==null?"—":pct(x,1);
function btCells(s){
  if(!s||!s.n) return [el("td",{class:"num",text:"0"}),el("td",{class:"num muted",colspan:"5",text:"Chưa có mẫu"})];
  const hit=s.ci?el("span",{title:"Khoảng tin cậy 95%: "+Math.round(s.ci[0]*100)+"–"+Math.round(s.ci[1]*100)+"%"},nf(0).format(s.hit*100)+"% ",el("small",{class:"muted",text:"("+Math.round(s.ci[0]*100)+"–"+Math.round(s.ci[1]*100)+"%)"}))
    :el("span",{title:"Dưới "+BT.minN+" mẫu: chưa đủ để coi là tỷ lệ đúng"},el("span",{class:"muted",text:nf(0).format(s.hit*100)+"%"}),el("small",{class:"muted",text:" chưa đủ mẫu"}));
  return [el("td",{class:"num",title:s.days+" phiên phát hiện khác nhau",text:nf(0).format(s.n)}),el("td",{class:"num"},hit),
    el("td",{class:"num",text:nf(0).format(s.fa*100)+"%"}),el("td",{class:"num "+cls(s.mean),text:PCT(s.mean)}),el("td",{class:"num "+cls(s.med),text:PCT(s.med)}),
    el("td",{class:"num "+(s.meanI!=null?cls(s.meanI):""),text:PCT(s.meanI)})];
}
const BT_HEAD=["Số mẫu","Tỷ lệ đúng","Cảnh báo sai","Vượt chuẩn bình quân","Trung vị","Vượt VN-Index bình quân"];
function renderBT(){
  const box=$("btBox"); if(!box) return;
  if(!BT){ ensureBT(); return; }
  if(BT.missing){ box.replaceChildren(el("div",{class:"empty",text:"Chưa có kết quả kiểm định. Kết quả được tính ở lần cập nhật dữ liệu sau phiên kế tiếp."})); return; }
  const R=BT.replay, hk="h"+btH, T=BT.types;
  $("btSub").textContent="· chạy lại "+nf(0).format(R.n)+" tín hiệu từ "+dmy(R.from)+" đến "+dmy(R.to);
  const dirN=d=>d==="1"?"Tích cực":"Tiêu cực";
  const keys=Object.keys(R.type).sort((p,q)=>{ const a=p.split("|"),b=q.split("|"); return Object.keys(T).indexOf(a[0])-Object.keys(T).indexOf(b[0])||(+b[1])-(+a[1]); });
  const tbl=(head,rows)=>el("div",{class:"tbl-wrap"},el("table",{class:"rtbl"},el("thead",null,el("tr",null,...head.map((t,k)=>el("th",{class:k<2?"l":"",text:t})))),el("tbody",null,...rows)));
  const byType=tbl(["Nhóm tín hiệu","Hướng",...BT_HEAD],[el("tr",{style:"font-weight:600"},el("td",{class:"l",text:"Tất cả"}),el("td",{class:"l",text:""}),...btCells(R.all.all[hk]))]
    .concat(keys.map(k=>{ const [t,d]=k.split("|"); return el("tr",null,el("td",{class:"l",text:(T[t]||{n:t}).n}),el("td",{class:"l"},dirTag(+d)),...btCells(R.type[k][hk])); })));
  const pr=["chua","dang","da","nguoc"].filter(c=>R.pricedAll[c]);
  const byPriced=tbl(["Mức đã phản ánh lúc phát hiện","",...BT_HEAD],pr.map(c=>el("tr",null,el("td",{class:"l"},el("span",{class:"prc "+c,text:BT.priced[c].n})),el("td"),...btCells(R.pricedAll[c][hk]))));
  const sk=Object.keys(R.score).sort((p,q)=>{ const a=p.split("|"),b=q.split("|"); return Object.keys(T).indexOf(a[0])-Object.keys(T).indexOf(b[0])||BT.buckets.indexOf(a[1])-BT.buckets.indexOf(b[1]); });
  const byScore=tbl(["Nhóm tín hiệu","Điểm",...BT_HEAD],sk.map(k=>{ const [t,b]=k.split("|"); return el("tr",null,el("td",{class:"l",text:(T[t]||{n:t}).n}),el("td",{class:"l",text:b}),...btCells(R.score[k][hk])); }));
  const L=BT.live, ls=L.all&&L.all.all?L.all.all[hk]:null;
  box.replaceChildren(
    el("p",{class:"rnote",style:"margin:0 0 8px",text:"Tỷ lệ đúng: phần tín hiệu mà sau "+btH+" phiên, theo hướng của tín hiệu, mã (hoặc rổ ngành) vượt chuẩn sau khi trừ phí. Chuẩn là chỉ số ngành tự tính; tín hiệu theo ngành thì so với VN-Index. Với tín hiệu tiêu cực, đúng nghĩa là mã kém chuẩn, tức bán sớm tránh được thua lỗ."}),
    byType,
    el("div",{class:"label",style:"margin:14px 0 6px",text:"Theo mức đã phản ánh vào giá lúc phát hiện (mọi nhóm)"}),byPriced,
    el("details",{style:"margin-top:14px"},el("summary",{class:"label",style:"cursor:pointer",text:"Theo khoảng điểm: điểm cao có thật sự tốt hơn không"}),byScore),
    el("p",{class:"rnote",style:"margin:12px 0 0",text:"Sổ thời gian thực (tín hiệu ghi đúng lúc phát hiện, không tính lại): "+nf(0).format(L.n)+" tín hiệu, "+(ls&&ls.n?nf(0).format(ls.n)+" mẫu đã đủ "+btH+" phiên, tỷ lệ đúng "+nf(0).format(ls.hit*100)+"%"+(ls.ci?"":" (chưa đủ mẫu)"):"chưa có mẫu nào đủ "+btH+" phiên")+"."}));
  $("btNote").textContent="Cách tính: vào lệnh ở giá mở cửa phiên kế tiếp sau phiên phát hiện, đo đến giá đóng cửa sau "+btH+" phiên; trừ phí "+nf(2).format(BT.cost.fee*100)+"% mỗi chiều và thuế bán "+nf(1).format(BT.cost.tax*100)+"% (tín hiệu tích cực: mua và bán; tiêu cực: chỉ bán). Mã ngừng giao dịch, thiếu giá thì bỏ mẫu. Chỉ số ngành là bình quân đều các mã cùng ngành có GTGD từ 1 tỷ/phiên. Khoảng tin cậy 95% chỉ hiện khi có từ "+BT.minN+" mẫu; điểm tín hiệu không phải xác suất. Hạn chế: chỉ có các mã đang niêm yết (thiếu mã đã hủy niêm yết, kết quả có thể đẹp hơn thực tế); các mẫu chồng lấn thời gian nên không độc lập; công bố thông tin chỉ có từ 01/2024 và số liệu quý là bản mới nhất của nguồn. Cập nhật "+String(BT.updated||"").replace("Z"," UTC")+", quy tắc "+BT.ver+".";
}
/* ---------- kiểm định nhãn Mua/Bán của điểm tổng hợp (data/a/bt/score.json, xem scorebt.js) ---------- */
let SBT=null, sbtLoading=null, sbtH=126;
const SBT_H={21:"1 tháng",63:"3 tháng",126:"6 tháng",252:"12 tháng"};
function ensureSBT(){
  if(SBT||sbtLoading) return sbtLoading||Promise.resolve();
  return sbtLoading=fetch("data/a/bt/score.json").then(r=>r.ok?r.json():null).catch(()=>null).then(j=>{ SBT=j&&j.byLabel?j:{none:true};
    if(tab==="screener"&&$("sbtBox")&&$("sbtBox").open) safe(renderSBT); if(tab==="analysis") safe(renderDossier); });
}
const tTxt=t=>t==null?"":t>=2?"rõ ràng":t>=1.5?"gợi ý, chưa chắc":t>-1.5?"chưa đủ bằng chứng":"ngược chiều";
const tCell=s=>s?el("td",{class:"num "+cls(s.m),title:"t = "+String(s.t).replace(".",",")+" ("+tTxt(s.t)+"); "+Math.round(s.pos*100)+"% số tháng dương"},pct(s.m,1),
  el("small",{class:"muted",text:" t "+String(s.t).replace(".",",")})):el("td",{class:"num muted",text:"—"});
/* một dòng cho Phân tích mã: nhóm nhãn này trong quá khứ */
function sbtLine(lb,grp){
  if(!SBT){ ensureSBT(); return null; }
  if(SBT.none) return null;
  const b=(SBT.byLabel[126]||[]).find(x=>x.lb===lb); if(!b||!b.ex) return null;
  const gk=grp==="bank"?"bank":isFin(grp)?"fin":grp==="re"?"re":"other", G=SBT.byGrp&&SBT.byGrp[126]&&SBT.byGrp[126][gk];
  const gTxt=G&&G.buy?(gk==="re"&&!(G.buy.t>=1.5)?"Lưu ý: với bất động sản, nhãn Mua và Tích lũy chưa cho thấy hiệu quả trong kiểm định (bình quân "+pct(G.buy.m,1)+" so với thị trường sau 6 tháng). "
    :"Riêng nhóm "+({bank:"ngân hàng",fin:"chứng khoán, bảo hiểm",re:"bất động sản",other:"ngành này"})[gk]+": Mua + Tích lũy "+pct(G.buy.m,1)+" so với thị trường sau 6 tháng ("+tTxt(G.buy.t)+"). "):"";
  return el("p",{class:"rnote",style:"margin:6px 0 0"},"Kiểm định quá khứ: mã nhãn "+lb+" "+(b.ex.m>=0?"vượt":"kém")+" bình quân đều thị trường "+pct(Math.abs(b.ex.m),1).replace("+","")
    +" sau 6 tháng ("+tTxt(b.ex.t)+", "+SBT.nDates+" tháng từ "+dmy(SBT.from)+"). ",gTxt,el("a",{href:"#bo-loc",text:"Xem kiểm định"}));
}
function renderSBT(){
  const box=$("sbtBody"); if(!box) return;
  if(!SBT){ box.replaceChildren(loadingEl("Đang tải kết quả kiểm định…")); ensureSBT(); return; }
  if(SBT.none){ box.replaceChildren(emptyEl("Chưa có kết quả kiểm định. Kết quả được tính ở lần cập nhật dữ liệu sau phiên kế tiếp.")); return; }
  const h=sbtH, L=SBT.byLabel[h], sp=SBT.spread[h], ic=SBT.icTot[h], hn=SBT_H[h];
  document.querySelectorAll("#sbtH button").forEach(b=>b.setAttribute("aria-pressed",String(+b.dataset.h===h)));
  const th=(...a)=>el("thead",null,el("tr",null,...a.map((t,k)=>el("th",{class:k===0?"l":"",text:t}))));
  const tbl=(head,rows)=>el("div",{class:"tbl-wrap"},el("table",{class:"rtbl etbl"},th(...head),el("tbody",null,...rows)));
  /* kết luận tự động */
  const ok=sp&&sp.t>=2&&ic&&ic.t>=2, weak=sp&&sp.t>=1.5;
  const head=el("p",{style:"margin:0 0 10px;font-size:.92rem"},el("b",{text:ok?"Nhãn có giá trị dự báo ở kỳ hạn "+hn+". ":weak?"Nhãn có dấu hiệu dự báo ở kỳ hạn "+hn+", nhưng chưa chắc. ":"Chưa đủ bằng chứng nhãn dự báo được giá ở kỳ hạn "+hn+". "}),
    sp?"Mỗi tháng, nhóm Mua (hoặc Mua + Tích lũy) hơn nhóm Bán (hoặc Giảm tỷ trọng + Bán) bình quân "+pct(sp.m,1)+" (t "+String(sp.t).replace(".",",")+", "+Math.round(sp.pos*100)+"% số tháng có chênh lệch dương). ":"",
    ic?"Tương quan hạng giữa điểm và lợi nhuận sau đó (IC) bình quân "+nf(3).format(ic.m)+". ":"",
    (L[0].exI&&L[0].exI.m<0?"Lưu ý: so với VN-Index sau phí, nhóm Mua vẫn kém "+pct(-L[0].exI.m,1).replace("+","")+" (VN-Index được vài mã vốn hóa lớn kéo lên, trong khi chuẩn \"thị trường\" ở đây là bình quân đều mọi mã). ":""),
    "Tính trên "+SBT.nDates+" tháng, từ "+dmy(SBT.from)+" đến "+dmy(SBT.to)+".");
  const rowsL=L.map(b=>el("tr",null,el("td",{class:"l"},el("span",{class:"pill "+verdict([75,65,50,40,20][SBT.labels.indexOf(b.lb)])[1],text:b.lb})),
    el("td",{class:"num",text:f0.format(b.n)}),tCell(b.ex),el("td",{class:"num",text:b.ex?Math.round(b.ex.pos*100)+"%":"—"}),
    el("td",{class:"num",text:b.hit!=null?Math.round(b.hit*100)+"%":"—"}),el("td",{class:"num "+cls(b.ret||0),text:PCT(b.ret)}),tCell(b.exI)));
  const q=SBT.quint[h];
  const qRow=el("tr",null,el("td",{class:"l",text:"Vượt thị trường"}),...q.map(s=>tCell(s)));
  const CN={}; SBT.cats.forEach(c=>CN[c.k]=c);
  const rowsC=SBT.cats.map(c=>{ const s=SBT.ic[h][c.k]; return el("tr",null,el("td",{class:"l",text:c.n}),el("td",{class:"num",text:String(c.w)}),
    el("td",{class:"num "+(s?cls(s.m):""),text:s?nf(3).format(s.m):"—"}),el("td",{class:"num",text:s?String(s.t).replace(".",","):"—"}),
    el("td",{class:"l",text:!s?"—":s.t>=2?"Có ích":s.t>=1.5?"Có thể có ích":s.t>-1.5?"Chưa thấy tác dụng":"Ngược chiều"})); });
  const GN={bank:"Ngân hàng",fin:"Chứng khoán, bảo hiểm",re:"Bất động sản",other:"Các ngành khác"};
  const rowsG=["bank","fin","re","other"].filter(k=>SBT.byGrp[h][k]).map(k=>{ const g=SBT.byGrp[h][k];
    return el("tr",null,el("td",{class:"l",text:GN[k]}),el("td",{class:"num",text:g.ic?nf(3).format(g.ic.m):"—"}),tCell(g.buy),tCell(g.sell)); });
  const R=SBT.byRegime[h], rowsR=["up","down"].map(k=>el("tr",null,el("td",{class:"l",text:k==="up"?"VN-Index trên MA200":"VN-Index dưới MA200"}),...R[k].map(s=>tCell(s))));
  /* danh mục giả định theo năm */
  const P=SBT.port, yr={};
  if(P&&P.d) P.d.forEach((d,i)=>{ const y=d.slice(0,4); if(!yr[y]) yr[y]={a:Math.max(0,i-1)}; yr[y].b=i; });
  const yrRows=Object.keys(yr).sort().map(y=>{ const {a,b}=yr[y], g=k=>P[k][a]?P[k][b]/P[k][a]-1:null;
    return el("tr",null,el("td",{class:"l",text:y+(a===0&&P.d[0].slice(0,4)===y?" (từ "+dmy(P.d[0]).slice(3)+")":"")+(b===P.d.length-1?" (đến "+dmy(P.d[b]).slice(0,5)+")":"")}),...["buy","sell","univ","vni"].map(k=>el("td",{class:"num "+cls(g(k)||0),text:PCT(g(k))})));});
  const tot=k=>P[k][P[k].length-1]-1;
  yrRows.push(el("tr",{class:"tot"},el("td",{class:"l",text:"Cả giai đoạn"}),...["buy","sell","univ","vni"].map(k=>el("td",{class:"num "+cls(tot(k)),text:PCT(tot(k))}))));
  /* độ khớp của bản tái dựng với điểm đang hiện trên trang */
  let fit=null;
  if(SBT.latest&&SBT.latest.s){ const pr=[]; for(const c in SBT.latest.s){ const r=A[c]; if(r&&num(r.score)) pr.push([SBT.latest.s[c],r.score]); }
    if(pr.length>=30){ const same=pr.filter(p=>verdict(p[0])[0]===verdict(p[1])[0]).length/pr.length, near=pr.filter(p=>Math.abs(p[0]-p[1])<=5).length/pr.length;
      fit=el("p",{class:"rnote",style:"margin:10px 0 0",text:"Độ khớp của bản tái dựng với điểm đang hiện trên trang ("+pr.length+" mã, tháng "+dmy(SBT.latest.asOf).slice(3)+"): tương quan hạng "
        +nf(2).format(spear(pr))+", cùng nhãn "+Math.round(same*100)+"%, lệch không quá 5 điểm "+Math.round(near*100)+"%. Khớp càng cao, kết quả kiểm định càng đại diện cho điểm đang dùng."}); } }
  box.replaceChildren(head,
    el("div",{class:"label",style:"margin:6px 0"},"Theo nhãn, sau "+hn),
    tbl(["Nhãn","Số mẫu (mã × tháng)","Vượt thị trường","Tháng vượt","Mã vượt","Lợi nhuận sau phí","So VN-Index sau phí"],rowsL),
    el("div",{class:"label",style:"margin:14px 0 6px",text:"Theo 5 nhóm điểm bằng nhau (từ thấp đến cao): điểm cao hơn có tốt hơn không"}),
    tbl(["","Nhóm 1 (thấp nhất)","Nhóm 2","Nhóm 3","Nhóm 4","Nhóm 5 (cao nhất)"],[qRow]),
    el("div",{class:"label",style:"margin:14px 0 6px",text:"Nhóm tiêu chí nào thực sự giúp dự báo"}),
    tbl(["Nhóm tiêu chí","Trọng số","IC","t","Đánh giá"],rowsC),
    el("div",{class:"label",style:"margin:14px 0 6px",text:"Theo nhóm ngành"}),
    tbl(["Nhóm ngành","IC","Mua + Tích lũy vượt thị trường","Giảm tỷ trọng + Bán vượt thị trường"],rowsG),
    el("div",{class:"label",style:"margin:14px 0 6px",text:"Theo trạng thái thị trường lúc chấm điểm (vượt thị trường)"}),
    tbl(["Trạng thái",...SBT.labels],rowsR),
    el("div",{class:"label",style:"margin:14px 0 6px",text:"Danh mục giả định: cuối mỗi tháng mua đều các mã nhãn Mua, giữ 1 tháng, trừ phí theo phần thay đổi"}),
    tbl(["Năm","Danh mục Mua","Nhóm Bán","Thị trường (bình quân đều)","VN-Index"],yrRows),
    fit,
    el("p",{class:"rnote",style:"margin:10px 0 0",text:"Cách làm: cuối mỗi tháng, chấm lại điểm cho mọi mã có GTGD bình quân 20 phiên từ 1 tỷ, chỉ dùng giá đến ngày đó và BCTC đã công bố trước ngày đó "
      +"(quý chưa có ngày công bố thật thì coi như công bố trễ "+Object.entries(SBT.lag||{}).map(([k,v])=>"Q"+(+k/3)+" "+v+" ngày").join(", ")+"). Vào lệnh ở giá mở cửa phiên kế tiếp. "
      +"\"Vượt thị trường\" so với bình quân đều mọi mã đủ thanh khoản cùng tháng (phí hai bên như nhau nên không trừ); t từ 2 trở lên là rõ ràng, kỳ hạn dài đã tính phần chồng lấn giữa các tháng. "
      +"IC là tương quan hạng giữa điểm và lợi nhuận sau đó, bình quân theo tháng; dương là điểm cao đi kèm lợi nhuận cao."}),
    el("p",{class:"rnote",style:"margin:6px 0 0",text:"Trọng số đã chỉnh ngày 10/12/2026: định giá 20 → 25, vĩ mô 5 → 2, dòng tiền 5 → 3. Cách chỉnh: chia hai giai đoạn 08/2022–06/2024 và 09/2024–10/2026, chỉ đổi nhóm có kết quả cùng chiều ở cả hai, rồi kiểm tra lại trên từng giai đoạn. Chỉnh mọi nhóm theo một giai đoạn thì kết quả ở giai đoạn kia kém đi (ví dụ sức khỏe tài chính có ích ở giai đoạn đầu nhưng ngược chiều ở giai đoạn sau), nên các nhóm khác giữ nguyên. Kết quả trên đã dùng trọng số mới."}),
    el("p",{class:"rnote",style:"margin:6px 0 0",text:"Giới hạn: đây là bản tái dựng, không có các chỉ tiêu chỉ có số hiện tại ("+SBT.missing.join("; ")+"). Ngành phân loại theo hiện tại; kho có thể thiếu mã đã hủy niêm yết; "
      +"chỉ khoảng "+Math.round(SBT.nDates/12)+" năm dữ liệu nên kết quả chịu ảnh hưởng của chu kỳ thị trường giai đoạn này. Kết quả quá khứ không bảo đảm tương lai."}));
}
const spear=pr=>{ const n=pr.length, rk=a=>{ const o=a.map((v,i)=>[v,i]).sort((p,q)=>p[0]-q[0]), r=new Array(n); o.forEach((x,i)=>r[x[1]]=i); return r; };
  const a=rk(pr.map(p=>p[0])), b=rk(pr.map(p=>p[1])), m=(n-1)/2; let s=0,sa=0,sb=0; for(let i=0;i<n;i++){ s+=(a[i]-m)*(b[i]-m); sa+=(a[i]-m)**2; sb+=(b[i]-m)**2; } return s/Math.sqrt(sa*sb); };
/* tín hiệu của một mã trong Phân tích mã: tín hiệu riêng của mã và tín hiệu ngành có chứa mã, 30 ngày gần nhất */
function earlyBlock(code){
  if(!SIGL||!Array.isArray(SIGL.r)) return null;
  const L=SIGL.r.filter(s=>s.code===code||(!s.code&&(s.codes||[]).includes(code))).sort((p,q)=>q.d.localeCompare(p.d)||q.sc-p.sc);
  return el("div",{class:"wbox",style:"margin:14px 0 0"},
    el("div",{class:"label",style:"margin-bottom:6px",text:"Tín hiệu sớm 30 ngày gần nhất"}),
    L.length?el("div",{class:"tbl-wrap"},earlyTable(L.slice(0,20),false)):el("div",{class:"muted",style:"font-size:.86rem",text:"Không có tín hiệu nào cho mã này hoặc ngành của mã trong 30 ngày."}),
    el("p",{class:"rnote",style:"margin:6px 0 0",text:"Điểm là độ mạnh của thông tin theo quy tắc, chưa hiệu chỉnh, không phải xác suất và không cho biết cơ hội còn sớm. Muốn biết còn sớm hay không, xem giờ phát hiện, giá lúc phát hiện, mức giá đã chạy 20 phiên trước đó và cột Đã phản ánh."}));
}
/* thay đổi dự phóng đọc từ báo cáo PDF của CTCK (fc-run.js, fc-parse.js) */
function fcBlock(code){
  if(!FCR||!Array.isArray(FCR.e)) return null;
  const L=FCR.e.filter(e=>e.c===code).slice(0,12); if(!L.length) return null;
  const MN={np:"LNST",pbt:"LNTT",eps:"EPS",rev:"Doanh thu"}, n0=x=>Math.round(x).toLocaleString("vi-VN"), pc=x=>(x>0?"+":"")+(x*100).toFixed(1).replace(".",",")+"%";
  const arr=d=>d>0?"↑":d<0?"↓":"·", dc=d=>d>0?"up":d<0?"down":"";
  /* mũi tên hướng chung kèm căn cứ (fc-parse.js: e.by); bản dữ liệu cũ chưa có e.by thì suy lại theo cùng thứ tự ưu tiên */
  const basis=e=>{
    let d=e.dir, b=e.by;
    if(b==null){   // bản dữ liệu cũ chưa có e.by: tính lại cả hướng lẫn căn cứ theo cùng thứ tự ưu tiên với fc-parse.js (chỉ số đã xác minh)
      const ry=+String(e.d).slice(0,4), key=(e.ch||[]).filter(c=>c[7]==="v"&&c[1]>=ry&&c[1]<=ry+1).sort((p,q)=>["np","pbt","eps","rev"].indexOf(p[0])-["np","pbt","eps","rev"].indexOf(q[0])||p[1]-q[1]);
      const pf=key.find(c=>c[0]!=="rev"), rv=key.find(c=>c[0]==="rev"), big=c=>c&&Math.abs(c[4])>=.03;
      [d,b]=big(pf)?[Math.sign(pf[4]),pf[0]+":"+pf[1]]:e.tpc!=null&&Math.abs(e.tpc)>=.05?[Math.sign(e.tpc),"tp"]:e.rtc?[e.rtc,"rt"]:big(rv)?[Math.sign(rv[4]),"rev:"+rv[1]]:e.ev?[e.ev,"ev"]:[0,""];
    }
    if(!d||!b) return {d:0,t:""};
    const [k,y]=b.split(":");
    return {d,t:k==="tp"?"giá mục tiêu":k==="rt"?"khuyến nghị":k==="ev"?"KQKD so với dự phóng":(MN[k]||k)+" "+y}; };
  const rows=L.map(e=>{
    // nhãn xác minh (fc-verify.js): chưa xác minh thì ghi rõ, không dùng để tính điểm; số lỗi ghi riêng, không dùng
    const ch=(e.ch||[]).slice(0,4).map(c=>arr(Math.sign(c[4]))+" "+MN[c[0]]+" "+c[1]+": "+n0(c[2])+" → "+n0(c[3])+(c[0]==="eps"?" đ":" tỷ")+" ("+pc(c[4])+")"+(c[7]==="v"?" ✓ đã xác minh":" · chưa xác minh")).join("; ")
      +((e.xs||[]).length?(e.ch&&e.ch.length?"; ":"")+"loại "+e.xs.length+" số lỗi ("+e.xs.slice(0,2).map(x=>MN[x[0]]+" "+x[1]+": "+x[3]).join("; ")+")":"");
    const pg=e.m&&e.m[5]?e.m[5]:null, B=basis(e), tpd=e.tpc!=null&&e.tpc!==0?Math.sign(e.tpc):0;
    return el("tr",null,el("td",{text:e.d}),el("td",{text:e.br}),el("td",{text:(e.rt0&&e.rtc?e.rt0+" → ":"")+(e.rt||"—")}),
      el("td",{class:"r"},e.tp!=null?(e.tp0!=null?String(e.tp0).replace(".",",")+" → ":"")+String(e.tp).replace(".",","):"—",
        e.tpc!=null&&e.tp0!=null?el("span",{class:dc(tpd),style:"margin-left:6px;white-space:nowrap",text:arr(tpd)+" "+pc(e.tpc)}):null),
      el("td",{class:"l"+(ch?"":" muted"),text:(ch||"Chưa có số dự phóng để so với báo cáo trước")+(e.ev!=null?"; "+(e.ev<0?"KQKD thấp hơn dự phóng":e.ev>0?"KQKD cao hơn dự phóng":"KQKD phù hợp dự phóng"):"")}),
      el("td",{class:"l",style:"white-space:nowrap"},B.d?el("span",{class:dc(B.d),text:arr(B.d)+" "}):el("span",{class:"muted",text:"·"}),
        B.t?el("span",{class:"muted",text:"theo "+B.t}):null),
      el("td",null,e.u?(/\.pdf(\?|#|$)/i.test(e.u)?el("a",{href:e.u+(pg?"#page="+pg:""),target:"_blank",rel:"noopener",text:pg?"PDF tr. "+pg:"PDF"}):el("a",{href:e.u,target:"_blank",rel:"noopener",text:"Trang tóm tắt"})):"—"));
  });
  return el("div",{class:"wbox",style:"margin:14px 0 0"},
    el("div",{class:"label",style:"margin-bottom:6px",text:"Dự phóng của CTCK đọc từ báo cáo phân tích"}),
    el("div",{class:"tbl-wrap"},el("table",{class:"etbl"},el("thead",null,el("tr",null,...["Ngày","CTCK","Khuyến nghị","Giá mục tiêu","Thay đổi dự phóng","Hướng chung","Nguồn"].map(t=>el("th",{text:t})))),el("tbody",null,...rows))),
    el("p",{class:"rnote",style:"margin:6px 0 0",text:"So với báo cáo trước của cùng CTCK. Mũi tên ở cột Giá mục tiêu chỉ nói về giá mục tiêu. Hướng chung xét lần lượt: dự phóng lợi nhuận năm nay và năm sau (đổi từ 3%), giá mục tiêu (từ 5%), khuyến nghị, dự phóng doanh thu, KQKD so với dự phóng; chữ \"theo …\" cho biết căn cứ đã dùng, nên hai cột có thể ngược chiều (ví dụ hạ giá mục tiêu nhưng nâng dự phóng lợi nhuận). Số lấy tự động từ câu văn của báo cáo (không đọc bảng), có thể thiếu hoặc sai. Số dự phóng được gắn nhãn: \u201cđã xác minh\u201d (đã đối chiếu với bản gốc), \u201cchưa xác minh\u201d (chỉ để tham khảo, không dùng để tính điểm, tín hiệu, định giá hay đồng thuận) và số lỗi (đã loại); mở nguồn để kiểm chứng (BSC chỉ công khai trang tóm tắt). Giá mục tiêu theo nghìn đồng. Chỉ dùng cá nhân theo điều khoản của các CTCK."}));
}
function updateCounts(){
  $("starCnt").textContent=String([...stars].filter(c=>INFO[c]).length);
  if(loading) return;
  const liq=Object.values(A).filter(r=>r.gt>=1e9);
  $("sigCnt").textContent=liq.filter(r=>has(r,"buy")).length+"↑ "+liq.filter(r=>has(r,"sell")).length+"↓";
  if(SIGL&&Array.isArray(SIGL.r)){ const f=VSModel.isoMinus(SIGL.asOf,3); $("earlyCnt").textContent=String(SIGL.r.filter(s=>s.d>=f&&s.sc>=50).length); } else $("earlyCnt").textContent="—";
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
        if(sig==="pos"&&!isPos(r)) continue;
        if(sig==="neg"&&!isNeg(r)) continue;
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
    tb.append(el("tr",{tabindex:"0","data-s":code},
      first,
      el("td",{style:"text-align:left"},scoreBar(r.score),el("span",{class:"pill "+vc,text:vt})),
      el("td",{class:"l"},r.short?el("span",{class:"muted",text:"—"}):critDots(r),r.short?null:el("span",{class:"num",text:r.critN+"/10"})),
      el("td",{class:"num "+cls(r.d1),text:f2.format(r.px)}),
      el("td",{class:"num "+cls(r.d1),text:pct(r.d1)}),
      el("td",{class:"num "+cls(r.m1||0),text:r.m1==null?"—":pct(r.m1,1)}),
      el("td",{class:"num "+cls(r.upside||0),title:r.fair?"Giá hợp lý "+f2.format(r.fair):"",text:r.upside==null?"—":(r.val5&&r.val5.capped?(r.upside>0?"≥ ":"≤ "):"")+pct(r.upside,0)}),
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
/* giá ngày 5 năm của mã đang xem: tải trực tiếp từ VNDirect khi mở hồ sơ, ghép với dữ liệu trong phiên */
const LONG={}, LONG_REQ={};
let chRange=ls.get("chRange",130), chN=0;
async function loadLong(code){
  const now=Math.floor(Date.now()/1000);
  const j=await browse(DCH+"?resolution=D&symbol="+code+"&from="+(now-86400*(366*5+20))+"&to="+(now+86400));
  if(j&&j.t&&XF.find(code)){ const ok=j.t.map((t,i)=>j.v[i]>0||!XF.halted(code,iso(+t))); for(const k of ["t","o","h","l","c","v"]) j[k]=j[k].filter((_,i)=>ok[i]); }
  if(!j||!j.t||!j.t.length) return null;
  return LONG[code]={t:j.t.map(Number),o:j.o,h:j.h,l:j.l,c:j.c,v:j.v};
}
function fitRange(){ if(!pChart||!chN) return; pChart.timeScale().setVisibleLogicalRange({from:Math.max(0,chN-chRange),to:chN+2}); }
function fillCharts(a){
  if(!pChart) return;
  const s0=SER[a.code], up=css("--up"), dn=css("--down");
  let T=D.slice(s0.s, s0.s+s0.c.length).filter((_,i)=>s0.v[i]!==null); const s=Object.assign({},liveSer(s0));
  const lg=LONG[a.code];
  if(lg){ let m=lg.t.findIndex(t=>t>=T[0]); if(m<0) m=lg.t.length;
    if(m>0){ T=lg.t.slice(0,m).concat(T); for(const k of ["o","h","l","c","v"]) s[k]=lg[k].slice(0,m).concat(s[k]); } }
  else if(!LONG_REQ[a.code]){ LONG_REQ[a.code]=1; loadLong(a.code).then(x=>{ if(x&&selected===a.code&&tab==="analysis") fillCharts(a); }).catch(()=>{}); }
  if(lg&&!a.short){ const C=s.c, m20=sma(C,20); a={...a,ind:{ma20:m20,ma50:sma(C,50),ma200:sma(C,200),rsi:rsi(C),macd:macd(C),sd:stdev(C,20,m20)}}; }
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
  chN=T.length; fitRange(); requestAnimationFrame(()=>requestAnimationFrame(fitRange));
}
function renderDossier(){
  const inf=INFO[selected]; if(!inf) return;
  $("dSym").textContent=selected; $("dName").textContent=inf.n;
  $("dSect").textContent=(inf.i||"Chưa phân ngành")+" · "+(inf.f==="UPCOM"?"UPCoM":inf.f)+(inf.x?" · "+inf.x:"")+statNote(selected)+moveNote(selected);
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
  const [vt,vc]=verdict(a.score); $("dPill").textContent=vt+(a.score!=null?" · "+f0.format(a.score)+"/100":""); $("dPill").className="pill "+vc;
  if(a.short){ $("dWhy").textContent="Mã mới giao dịch dưới 30 phiên nên chưa chấm điểm."; }
  else if(!a.cat){ $("dWhy").textContent="Đang chấm điểm, chờ tải xong dữ liệu toàn thị trường để so sánh với ngành…"; }
  else {
    const ranked=WEIGHTS.filter(w=>w.w>=10).map(w=>({n:w.n.toLowerCase(),s:a.cat[w.k]})).sort((p,q)=>q.s-p.s);
    const passed=METHODS.filter((m,k)=>a.crit[k]).map(m=>m.n);
    $("dWhy").textContent="Điểm "+f0.format(a.score)+"/100 theo mô hình dài hạn. "+(a.fair?"Giá hợp lý "+f2.format(a.fair)+" ("+(a.upside>=0?"cao hơn":"thấp hơn")+" giá hiện tại "+pct(Math.abs(a.upside),0).replace("+","")+"). ":"Chưa đủ dữ liệu để định giá. ")+
      "Mạnh nhất: "+ranked.slice(0,2).map(x=>x.n).join(", ")+"; yếu nhất: "+ranked.slice(-2).map(x=>x.n).join(", ")+". Đạt "+a.critN+"/10 phương pháp"+(passed.length?" ("+passed.join(", ")+")":"")+"."+(a.lowData?" Thiếu báo cáo tài chính nên điểm kém tin cậy.":"");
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
    el("div",{style:"border-color:var(--up)"},el("span",{class:"label",text:"Mục tiêu kỹ thuật"}),el("b",{class:"up",text:f2.format(a.target)+"  "+pct(a.target/a.px-1,1)}))]));
  renderReport(a);
  $("dFacts").replaceChildren(...[[scOf(a).eps?"EPS 4 quý (quy đổi)":"EPS 4 quý",a.eps?f0.format(a.eps)+" đ":"—"],[scOf(a).bvps?"Giá trị sổ sách (quy đổi)":"Giá trị sổ sách",a.bv?f2.format(a.bv):"—"],["P/E",a.pe?f1.format(a.pe):"—"],["P/B",a.pb?f2.format(a.pb):"—"],
    ["ROE",a.roe!=null?f1.format(a.roe*100)+"%":"—"],["Vốn hóa",a.mcap?big(a.mcap):"—"],["ATR 14",a.atr?f2.format(a.atr):"—"],["GTGD TB20",ty(a.gt)]]
    .map(([k,v])=>el("div",null,el("span",{class:"label",text:k}),el("b",{text:v}))));
  renderPeers(a);
  if(tab==="analysis") fillCharts(a);
}


/* ---------- báo cáo nghiên cứu theo quy trình 01 → 07 ---------- */
/* Điều chỉnh dự phóng của CTCK cho một mã: tóm tắt 30/90 ngày và các lần đổi giá mục tiêu, khuyến nghị gần nhất */
const REVTXT={up:"Nâng",down:"Hạ",same:"Giữ",new:"Chưa có mốc so",na:"—"};
const recTag=t=>el("span",{class:"tag "+(recSide(t)==="buy"?"buy":recSide(t)==="sell"?"sell":"info"),text:t||"—"});
function revBlock(rv,px){
  const s=w=>w.up+" nâng · "+w.down+" hạ giá mục tiêu"+(w.recUp||w.recDown?" · "+w.recUp+" nâng, "+w.recDown+" hạ khuyến nghị":"")+(w.new?" · "+w.new+" chưa có báo cáo trước để so":"");
  const trendTxt=rv.trend!=null?pct(rv.trend,1)+" so với 90 ngày trước":rv.prev.enough?"":"90 ngày trước chưa đủ "+CONS_MIN+" CTCK";
  return el("div",{class:"wbox",style:"margin:10px 0 0"},
    el("div",{class:"label",style:"margin-bottom:6px",text:"Điều chỉnh dự phóng của các công ty chứng khoán"}),
    el("div",{class:"r3",style:"margin-bottom:8px"},
      el("div",null,el("small",{class:"muted",text:"30 ngày"}),el("div",{text:rv.d30.n?s(rv.d30):"Không có báo cáo mới"})),
      el("div",null,el("small",{class:"muted",text:"90 ngày"}),el("div",{class:rv.net==null?"":rv.net>0?"up":rv.net<0?"down":"",text:rv.d90.n?s(rv.d90):"Không có báo cáo mới"})),
      el("div",null,el("small",{class:"muted",text:"Giá mục tiêu đồng thuận"}),el("div",{class:rv.trend==null?"":cls(rv.trend),text:rv.cons.enough?f2.format(rv.cons.avg)+(trendTxt?" · "+trendTxt:""):"Chưa đủ dữ liệu"}))),
    el("div",{class:"tbl-wrap"},el("table",{class:"rtbl"},
      el("thead",null,el("tr",null,...["Ngày","CTCK","Khuyến nghị","Giá mục tiêu","Thay đổi","So với giá hiện tại"].map((t,k)=>el("th",{class:k<3?"l":"",text:t})))),
      el("tbody",null,...rv.events.slice(0,12).map(x=>el("tr",null,el("td",{class:"l num",text:dmy(x.date)}),el("td",{class:"l",text:x.firm}),
        el("td",{class:"l"},x.prevType&&x.rec!=="same"?el("span",null,recTag(x.prevType)," → ",recTag(x.type)):recTag(x.type)),
        el("td",{class:"num",text:(x.prevTarget>0&&x.dir!=="same"?f2.format(x.prevTarget)+" → ":"")+(x.target>0?f2.format(x.target):"—")}),
        el("td",{class:"num "+(x.dir==="up"?"up":x.dir==="down"?"down":""),text:REVTXT[x.dir]+(x.chg!=null&&x.dir!=="same"?" "+pct(x.chg,0):"")}),
        el("td",{class:"num "+(x.target>0?cls(x.target-px):""),text:x.target>0?pct(x.target/px-1,0):"—"})))))),
    el("p",{class:"rnote",style:"margin:6px 0 0",text:"Mỗi báo cáo được so với báo cáo trước đó của cùng CTCK. Đồng thuận lấy báo cáo mới nhất của mỗi CTCK trong "+CONS_DAYS/30+" tháng, chỉ tính khi có từ "+CONS_MIN+" CTCK. Nguồn miễn phí (VNDirect tổng hợp) không có dự phóng doanh thu, EPS, lợi nhuận của CTCK nên chưa theo dõi được phần này. Nguồn chỉ giữ đủ lịch sử với báo cáo của VNDirect; với CTCK khác thường chỉ còn báo cáo mới nhất. Kho của trang giữ mọi báo cáo từ 03/12/2026, nên số lần nâng, hạ sẽ đầy đủ dần."}));
}
function renderReport(a){
  const box=$("dReport"); if(!box) return;
  if(a.short||!a.cat||!CTX){ box.replaceChildren(el("div",{class:"muted",style:"font-size:.86rem",text:a.short?"Mã mới niêm yết, chưa đủ dữ liệu cho báo cáo nghiên cứu.":"Đang chờ dữ liệu toàn thị trường để so sánh với ngành…"})); return; }
  const inf=INFO[a.code], f=inf.fu||{}, sec=CTX.sec[inf.i]||{}, g=a.grp, G=GRP_INFO[g], V=a.val5, S=a.cat;
  const P=(x,d=1)=>num(x)?nf(d).format(x*100)+"%":"—", N=(x,d=2)=>num(x)?nf(d).format(x):"—";
  const sc=s=>Math.round(s*100);
  const row=(k,v,cmp,c)=>el("div",{class:"kvr"},el("span",{text:k}),el("b",{class:c||"",text:v}),cmp?el("small",{text:cmp}):null);
  const tone=s=>s>=.6?"up":s<.45?"down":"";
  const step=(no,title,s,kids,note)=>el("section",{class:"rstep"},
    el("div",{class:"rstep-h"},el("span",{class:"rno",text:no}),el("h3",{text:title}),s!=null?el("span",{class:"rsc "+tone(s),text:sc(s)+"/100"}):null),
    el("div",{class:"rstep-b"},...kids),note?el("p",{class:"rnote",text:note}):null);
  // 07 · bảng điểm
  const bars=WEIGHTS.map(w=>{ const s=S[w.k], i=el("i"); i.style.width=(s*100)+"%"; i.style.background="var("+(s>=.6?"--up":s<.45?"--down":"--ref")+")";
    return el("div",{class:"wrow"},el("span",{class:"wn",text:w.n}),el("span",{class:"wbar"},i),el("span",{class:"wv num",text:nf(1).format(s*w.w)+" / "+w.w})); });
  const [vt,vc]=verdict(a.score);
  const summary=el("div",{class:"rsum"},
    el("div",{class:"rscore"},el("span",{class:"label",text:"Điểm tổng hợp"}),el("b",{class:"num",text:f0.format(a.score)+" / 100"}),el("span",{class:"pill "+vc,text:vt})),
    el("div",{class:"rscore"},el("span",{class:"label",text:"Giá hợp lý"}),el("b",{class:"num",text:a.fair?f2.format(a.fair):"—"}),el("span",{class:"num "+cls(a.upside||0),text:a.upside!=null?pct(a.upside,0)+" so với giá hiện tại":""})),
    el("div",{class:"rscore"},el("span",{class:"label",text:"Phương pháp đạt"}),el("b",{class:"num",text:a.critN+" / 10"}),critDots(a)),
    el("div",{class:"rscore"},el("span",{class:"label",text:"Nhóm định giá"}),el("b",{style:"font-size:.95rem",text:G.n})));
  // 01 · vĩ mô
  const ix=CTX.ix, beta=f.beta, e=extOf(a.code), drv=a.drv;
  const mrows=MCTX?MCTX.items.map(x=>row(x.n,x.val,[x.txt,x.src+(x.d?" "+dmy(String(x.d).slice(0,10)):"")].filter(Boolean).join(" · "),tone(x.s))):[];
  const s1=step("01","Kinh tế vĩ mô",S.macro,[
    ...(MCTX?[row("Điểm vĩ mô (số liệu thật)",sc(MCTX.score)+"/100",MCTX.n+" chỉ tiêu",tone(MCTX.score))]:[]),
    row("Chế độ thị trường",sc(CTX.regime)+"/100",(CTX.regime>=.6?"thuận lợi":CTX.regime<.4?"bất lợi":"trung tính")+" · VN-Index so với MA200 "+(ix.m200?pct(ix.last/ix.m200-1,1):"—")+", 3 tháng "+pct(ix.m3,1),tone(CTX.regime)),
    ...mrows,
    row("Beta của mã",N(beta),num(beta)?(beta>1.2?"nhạy với vĩ mô và thị trường":beta<.8?"ít nhạy":"tương đương thị trường"):"")],
    MCTX?"Điểm vĩ mô = 50% số liệu kinh tế (Cục Thống kê, Ngân hàng Nhà nước, IMF, World Bank, Fed) + 50% chế độ thị trường, khuếch đại theo beta của mã.":"Chưa tải được số liệu vĩ mô nên vĩ mô được đo gián tiếp qua xu hướng và độ rộng của thị trường; beta cao khuếch đại tác động.");
  // 02 · ngành
  const rk=CTX.secRank.indexOf(inf.i);
  const s2=step("02","Phân tích ngành",S.sector,[
    row("Ngành",inf.i||"—",rk>=0?"xếp "+(rk+1)+"/"+CTX.secRank.length+" ngành":""),
    row("Tăng trưởng LN trung vị",P(sec.npg,0),"",cls(sec.npg||0)),
    row("Ngành so với VN-Index 3 tháng",num(sec.rel)?pct(sec.rel,1):"—","",cls(sec.rel||0)),
    row("Tỷ lệ mã ngành trên MA50",P(sec.breadth,0)),row("P/E trung vị ngành",N(sec.pe,1),"P/B "+N(sec.pb)),
    ...(drv&&num(drv.score)?[row("Biến dẫn dắt ngành ("+drv.g.n+")",sc(drv.score)+"/100",drv.list.length+" biến đầu vào, xem chi tiết bên dưới",tone(drv.score))]:[])],
    rk>=0&&rk<3?"Ngành đang hưởng lợi: tăng trưởng và dòng tiền tốt hơn mặt bằng.":rk>=0&&rk>=CTX.secRank.length-3?"Ngành đang gặp bất lợi so với mặt bằng thị trường.":"");
  // biến dẫn dắt ngành: đọc dữ liệu đầu vào trước khi có báo cáo tài chính
  let sDrv=null;
  if(drv&&drv.list.length){
    const gap=num(sec.rel)?sec.rel:null, ds=drv.score;
    const verdictTxt=ds>=.6?"Các biến đầu vào cho thấy khả năng kết quả kinh doanh của ngành cải thiện"+(num(a.m3)&&num(sec.m3)&&a.m3<sec.m3?", trong khi giá cổ phiếu chưa tăng tương xứng: cơ hội cần nghiên cứu thêm.":".")
      :ds<.4?"Các biến đầu vào đang bất lợi cho ngành: rủi ro biên lợi nhuận hoặc sản lượng giảm trong các quý tới"+(num(a.m3)&&a.m3>0?", dù giá cổ phiếu vẫn đang tăng.":".")
      :"Các biến đầu vào trái chiều, chưa cho tín hiệu rõ về kết quả kinh doanh các quý tới.";
    sDrv=el("section",{class:"rstep"},
      el("div",{class:"rstep-h"},el("span",{class:"rno",text:"02+"}),el("h3",{text:"Biến dẫn dắt ngành · "+drv.g.n}),el("span",{class:"rsc "+tone(ds),text:sc(ds)+"/100"})),
      el("div",{class:"dgrid"},...drv.list.map(x=>el("div",{class:"dcard"},el("span",{class:"label",text:x.n}),
        el("b",{class:"num "+cls(x.s-.5),text:x.v}),el("small",{text:x.sub}),
        el("small",{class:x.s>=.6?"up":x.s<.4?"down":"",text:(x.s>=.6?"Hỗ trợ":x.s<.4?"Bất lợi":"Trung tính")+" · "+(x.imp==="thuận"?"cùng chiều":"ngược chiều")+" · "+x.src+(x.d?" "+dmy(String(x.d).slice(0,10)):"")})))),
      el("div",{class:"dflow"},el("span",{text:"Biến đầu vào"}),el("i",{text:"→"}),el("span",{text:"Tác động tới doanh thu, biên lợi nhuận"}),el("i",{text:"→"}),el("span",{text:"So với kỳ vọng thị trường"+(e.cons?" (giá mục tiêu CTCK)":"")+" và định giá"})),
      el("div",{class:"dfind "+tone(ds)},el("b",{text:"Phát hiện cần nghiên cứu"}),el("p",{text:verdictTxt+(gap!=null?" Ngành "+(gap>=0?"mạnh hơn":"yếu hơn")+" VN-Index "+pct(Math.abs(gap),1).replace("+","")+" trong 3 tháng.":"")+" Cần kiểm chứng thêm tồn kho, hợp đồng, công suất và mức độ đã phản ánh vào giá."})),
      drv.g.note?el("p",{class:"rnote",text:drv.g.note}):null);
  }
  // 03 · tài chính
  const fin3= g==="bank"?[row("Nợ xấu (NPL)",P(f.npl,2),"tốt khi dưới 1,5%",f.npl>.03?"down":""),row("Bao phủ nợ xấu",P(f.cov,0),"tốt khi trên 100%"),row("CAR",P(f.car,1),"tối thiểu 8%"),row("Chi phí tín dụng",P(f.cc,2)),row("Cho vay / tiền gửi",P(f.ldr,0)),row("ROE",P(f.roe),"ngành "+P(sec.roe))]
    : (g==="broker"||g==="ins")?[row("Nợ vay / vốn chủ",N(f.de)),row("Vốn chủ / tài sản",P(f.eqa,0)),row("Thanh toán hiện hành",N(f.cr)),row("ROE",P(f.roe),"ngành "+P(sec.roe)),row("Biên LN ròng",P(f.nm))]
    : [row("Nợ vay / vốn chủ",N(f.de),"",f.de>1.5?"down":""),row("Thanh toán hiện hành",N(f.cr)),row("CFO dương (2 năm)",num(f.cfo2)?f.cfo2+"/2":"—","",f.cfo2===0?"down":""),row("CFO / doanh thu",P(f.cfor,0)),
       row("Tiền mặt ròng / vốn chủ",P(f.ncash,0)),row("Biên gộp",P(f.gm),"ngành "+P(sec.gm)),row("Biên ròng",P(f.nm)),row("ROE",P(f.roe),"ngành "+P(sec.roe))];
  const s3=step("03","Tài chính",S.health,fin3,(f.fsDate?"Báo cáo tài chính đến "+f.fsDate.split("-").reverse().join("/")+". ":"")+
    (f.sc&&f.sc.eps?"EPS"+(f.sc.bvps?" và giá trị sổ sách":"")+" đã quy đổi theo số cổ phiếu hiện tại (gấp "+f2.format(f.sc.k)+" lần cuối quý). ":"")+
    (f.old?"Kỳ này nguồn không có số mới, để trống: "+Object.keys(f.old).map(k=>OLDN[k]||k).join(", ")+". ":"")+
    (num(e.npPos)?"Có lãi "+Math.round(e.npPos*20)+"/20 quý gần nhất (lũy kế 4 quý). ":"")+(num(e.roeSd)?"Độ lệch ROE 5 năm "+P(e.roeSd)+".":""));
  // lịch sử 20 quý và 60 tháng của chính mã
  const sHist=e.q?histBlock(e,g):null;
  // 04 · định tính
  const s4=step("04","Định tính",S.moat,[
    row("ROE so với ngành",num(f.roe)&&sec.roe>0?f2.format(f.roe/sec.roe)+"×":"—"),
    g==="bank"?row("NIM",P(f.nim,2),"ngành "+P(sec.nim,2)):row("Biên gộp so với ngành",num(f.gm)&&sec.gm>0?f2.format(f.gm/sec.gm)+"×":"—"),
    row("Thị phần lợi nhuận trong ngành",P(f.msp,1)),row("Tỷ lệ chi trả cổ tức",P(f.payout,0),"tỷ suất cổ tức "+P(f.dy,1)),
    row("Phát hành ESOP năm gần nhất",P(f.esop,1),"",f.esop>.02?"down":""),row("Tăng vốn năm gần nhất",P(f.capr,0),"",f.capr>.2?"down":""),
    row("Báo cáo thường niên / IR tốt",(f.ar?"Có":"Không")+" / "+(f.ir?"Có":"Không")),row("Sở hữu nước ngoài",P(f.fown,1),"tự do chuyển nhượng "+P(f.ff,0))],
    "Lãnh đạo và lợi thế cạnh tranh được đo qua hiệu quả vượt ngành, thị phần, chính sách cổ tức, mức pha loãng và chất lượng công bố thông tin.");
  // 05 · dự phóng & định giá
  const vt5=el("table",{class:"rtbl"},el("thead",null,el("tr",null,el("th",{class:"l",text:"Phương pháp định giá"}),el("th",{text:"Giá trị"}),el("th",{text:"Trọng số"}))),
    el("tbody",null,...V.parts.map(p=>el("tr",null,el("td",{class:"l",text:p.n}),el("td",{class:"num",text:f2.format(p.v)}),el("td",{class:"num",text:f0.format(p.w*100)+"%"}))),
      el("tr",{class:"tot"},el("td",{class:"l",text:"Giá hợp lý"}),el("td",{class:"num",text:a.fair?f2.format(a.fair):"—"}),el("td",{class:"num "+cls(a.upside||0),text:a.upside!=null?pct(a.upside,0):""}))));
  const pj=el("table",{class:"rtbl"},el("thead",null,el("tr",null,el("th",{class:"l",text:"Dự phóng"}),...V.proj.map(p=>el("th",{text:"Năm +"+p.t})))),
    el("tbody",null,el("tr",null,el("td",{class:"l",text:"Tăng trưởng LN"}),...V.proj.map(p=>el("td",{class:"num",text:pct(p.g,0)}))),
      a.eps>0?el("tr",null,el("td",{class:"l",text:"EPS (nghìn đ)"}),...V.proj.map(p=>el("td",{class:"num",text:p.eps!=null?f2.format(p.eps):"—"}))):null,
      a.eps>0?el("tr",null,el("td",{class:"l",text:"P/E theo giá hiện tại"}),...V.proj.map(p=>el("td",{class:"num",text:p.eps>0?f1.format(a.px/p.eps):"—"}))):null,
      V.proj[0].bv?el("tr",null,el("td",{class:"l",text:"BVPS (nghìn đ)"}),...V.proj.map(p=>el("td",{class:"num",text:p.bv!=null?f2.format(p.bv):"—"}))):null));
  // đồng thuận của các công ty chứng khoán và khoảng cách kỳ vọng
  let cons=null;
  if(e.cons){ const c=e.cons;
    cons=el("div",{class:"wbox",style:"margin:10px 0 0"},
      el("div",{class:"label",style:"margin-bottom:6px",text:"Đồng thuận của các công ty chứng khoán · "+c.n+" CTCK trong 6 tháng"}),
      el("div",{class:"r3",style:"margin-bottom:8px"},row("Giá mục tiêu bình quân",f2.format(c.avg),pct(c.avg/a.px-1,0)+" so với giá hiện tại",cls(c.avg-a.px)),
        row("Khuyến nghị",c.buy+" mua · "+c.hold+" trung lập · "+c.sell+" bán","thấp nhất "+f2.format(c.lo)+", cao nhất "+f2.format(c.hi)),
        row("Khoảng cách kỳ vọng",a.fair?pct(a.fair/c.avg-1,0):"—",a.fair?(a.fair>c.avg*1.1?"mô hình lạc quan hơn CTCK":a.fair<c.avg*.9?"mô hình thận trọng hơn CTCK":"mô hình gần với CTCK"):"")),
      el("div",{class:"tbl-wrap"},el("table",{class:"rtbl"},el("thead",null,el("tr",null,...["CTCK","Ngày","Khuyến nghị","Giá lúc báo cáo","Giá mục tiêu","So với giá hiện tại"].map((t,k)=>el("th",{class:k<3?"l":"",text:t})))),
        el("tbody",null,...c.list.sort((p,q)=>q[2].localeCompare(p[2])).map(x=>el("tr",null,el("td",{class:"l",text:x[0]}),el("td",{class:"l num",text:dmy(x[2])}),
          el("td",{class:"l"},el("span",{class:"tag "+(recSide(x[1])==="buy"?"buy":recSide(x[1])==="sell"?"sell":"info"),text:x[1]})),
          el("td",{class:"num",text:x[3]?f2.format(x[3]):"—"}),el("td",{class:"num",text:f2.format(x[4])}),el("td",{class:"num "+cls(x[4]-a.px),text:pct(x[4]/a.px-1,0)})))))));
  }
  if(!e.cons&&e.rv) cons=el("p",{class:"rnote",style:"margin:10px 0 0",text:"Chưa đủ dữ liệu đồng thuận: "+e.rv.cons.n+" CTCK có giá mục tiêu trong 6 tháng, cần ít nhất "+CONS_MIN+". Giá mục tiêu của CTCK chưa được đưa vào định giá."});
  const revB=e.rv&&e.rv.events.length?revBlock(e.rv,a.px):null;
  const band=(t,b,now)=>b?row(t,N(now,1)+" hiện tại","5 năm: thấp "+N(b.min,1)+" · trung vị "+N(b.med,1)+" · cao "+N(b.max,1),now!=null&&b.med?(now<b.med*.85?"up":now>b.med*1.15?"down":""):""):null;
  const s5=step("05","Dự phóng và định giá",S.value,[el("p",{class:"rnote",style:"margin:0 0 8px",text:G.how+" Bổ sung: P/E, P/B trung vị 5 năm của chính mã và giá mục tiêu bình quân của các công ty chứng khoán (nếu có)."}),el("div",{class:"r2"},el("div",{class:"tbl-wrap"},vt5),el("div",{class:"tbl-wrap"},pj)),
    (e.peH||e.pbH)?el("div",{class:"r2",style:"margin-top:10px"},band("P/E so với lịch sử",e.peH,a.pe),band("P/B so với lịch sử",e.pbH,a.pb)):null,cons,revB],
    "Giả định: chi phí vốn "+P(V.ke,1)+" (4% + beta × 8%, tối thiểu 12%), tăng trưởng năm đầu "+P(V.g0,0)+" (tối đa 15%) giảm dần về 5%, ROE chuẩn hóa "+P(V.roeN)+" (60% của mã, 40% của ngành), P/E ngành "+f1.format(V.peS)+", P/B ngành "+f2.format(V.pbS)+", tỷ lệ chi trả "+P(V.payout,0)+"."+(V.oneOff?" Lợi nhuận 4 quý cao bất thường so với vốn chủ (có thể do khoản thu một lần) nên EPS được giới hạn theo ROE chuẩn hóa.":"")+(V.capped?" Giá hợp lý bị giới hạn trong khoảng 0,4 đến 2 lần giá hiện tại vì các phương pháp cho kết quả quá xa giá thị trường.":""));
  // kỹ thuật · dòng tiền · tâm lý
  const mini=(t,s,kids)=>el("div",{class:"rmini"},el("div",{class:"rstep-h"},el("h3",{text:t}),el("span",{class:"rsc "+tone(s),text:sc(s)+"/100"})),...kids);
  const momP=pctOf(CTX.momS,a.m6x);
  const s5b=el("div",{class:"r3"},
    mini("Kỹ thuật",S.tech,[row("Xu hướng",a.ma200!=null?(a.px>a.ma50&&a.ma50>a.ma200?"Tăng":a.px<a.ma50&&a.ma50<a.ma200?"Giảm":"Đi ngang"):"—"),row("RSI 14",N(a.rsi,0)),row("Sức mạnh giá 6 tháng",momP!=null?Math.round(momP*100)+"/100":"—"),row("Cách đỉnh 52 tuần",pct(a.px/a.hi52-1,0))]),
    mini("Dòng tiền",S.flow,[row("Giai đoạn Wyckoff",a.wy),row("KL phiên tăng / phiên giảm",N(a.udv)),row("KL 20 phiên / 60 phiên",N(a.volTrend))]),
    mini("Tâm lý",S.mood,[row("Độ rộng thị trường",P(CTX.breadth,0),CTX.breadth>.7?"hưng phấn":CTX.breadth<.3?"sợ hãi":"bình thường"),row("RSI của mã",N(a.rsi,0)),row("Biến động 1 tuần",pct(a.w1,1))]));
  // 06 · rủi ro & phản biện
  const bull=[], bear=[];
  const add=(c,arr,t)=>{ if(c) arr.push(t); };
  add(a.upside>.15,bull,"Giá hiện tại thấp hơn giá hợp lý "+P(a.upside,0)+".");
  add(num(f.npg3)&&f.npg3>.15,bull,"Lợi nhuận tăng bình quân "+P(f.npg3,0)+"/năm trong 3 năm.");
  add(num(f.roe)&&sec.roe>0&&f.roe>sec.roe*1.2,bull,"ROE "+P(f.roe)+" vượt trung vị ngành "+P(sec.roe)+".");
  add(S.health>=.7,bull,"Sức khỏe tài chính tốt ("+sc(S.health)+"/100).");
  add(S.sector>=.6,bull,"Ngành đang được dòng tiền và tăng trưởng hỗ trợ.");
  add(a.critN>=6,bull,"Đạt "+a.critN+"/10 phương pháp đầu tư.");
  add(a.upside!=null&&a.upside<-.1,bear,"Giá đã cao hơn giá hợp lý "+P(-a.upside,0)+".");
  add(num(f.npg)&&f.npg<-.1,bear,"Lợi nhuận 4 quý giảm "+P(-f.npg,0)+" so với cùng kỳ.");
  add(!(a.eps>0),bear,"Đang lỗ trong 4 quý gần nhất.");
  add(!isFin(g)&&f.de>1.5,bear,"Nợ vay gấp "+N(f.de,1)+" lần vốn chủ.");
  add(!isFin(g)&&f.cfo2===0,bear,"Dòng tiền kinh doanh âm cả 2 năm gần nhất.");
  add(g==="bank"&&f.npl>.025,bear,"Nợ xấu "+P(f.npl,2)+" ở mức cao.");
  add(f.esop>.02||f.capr>.2,bear,"Pha loãng: phát hành thêm cổ phiếu đáng kể trong năm gần nhất.");
  add(a.gt<1e9,bear,"Thanh khoản thấp ("+ty(a.gt)+"/phiên), khó mua bán khối lượng lớn.");
  add(a.mdd>.4,bear,"Từng giảm "+P(a.mdd,0)+" từ đỉnh trong 1 năm, biến động mạnh.");
  add(S.sector<.4,bear,"Ngành đang kém hơn mặt bằng thị trường.");
  add(CTX.regime<.4,bear,"Thị trường chung đang trong xu hướng bất lợi.");
  add(a.lowData,bear,"Thiếu báo cáo tài chính, kết quả kém tin cậy.");
  const lst=(t,arr,c)=>el("div",{class:"rlist "+c},el("div",{class:"label",text:t}),arr.length?el("ul",null,...arr.map(x=>el("li",{text:x}))):el("p",{class:"muted",style:"margin:4px 0 0;font-size:.82rem",text:"Không có điểm nổi bật."}));
  const s6=step("06","Rủi ro và phản biện",S.risk,[el("div",{class:"r2"},lst("Luận điểm đầu tư",bull,"pos"),lst("Phản biện, rủi ro",bear,"neg")),
    el("div",{class:"r2",style:"margin-top:10px"},row("Biến động năm hóa",P(a.vol,0),num(e.vol5)?"5 năm: "+P(e.vol5,0):""),row("Sụt giảm tối đa 1 năm",P(a.mdd,0),num(e.mdd5)?"5 năm: "+P(e.mdd5,0):""),
      num(e.ret5)?row("Lợi suất bình quân năm",pct(e.ret5,1),"trong "+f1.format(e.yrs5)+" năm",cls(e.ret5)):null)]);
  // 10 phương pháp
  const meth=el("div",{class:"mgrid"},...METHODS.map(m=>{ const x=a.meth[m.k];
    return el("div",{class:"mcard"+(x.pass?" ok":"")},el("div",{class:"method-top"},el("h3",null,m.n,el("small",{text:" · "+m.who})),el("span",{class:"pill "+(x.pass?"p-buy":"p-hold"),text:x.pass?"Đạt":"Chưa đạt"})),el("p",{text:x.txt})); }));
  box.replaceChildren(...[
    el("div",{class:"label",style:"margin-bottom:8px",text:"07 · Báo cáo nghiên cứu tổng hợp"}),summary,sbtLine(vt,a.grp),
    el("div",{class:"wbox"},el("div",{class:"label",style:"margin-bottom:8px",text:"Mô hình trọng số · định hướng dài hạn · tổng 100 điểm"}),...bars),
    el("div",{class:"rgrid"},s1,s2,s3,s4),sDrv,sHist,s5,s5b,earlyBlock(a.code),fcBlock(a.code),s6,
    el("div",{class:"label",style:"margin:14px 0 8px",text:"Góc nhìn theo 10 phương pháp đầu tư"}),meth,
    el("div",{class:"label",style:"margin:18px 0 8px",text:"Tin tức và thông tin theo mức độ ưu tiên"}),el("div",{id:"dNews"}),
    el("div",{class:"label",style:"margin:18px 0 8px",text:"Báo cáo tài chính chi tiết"}),el("div",{id:"dFS"})].filter(Boolean));
  renderNewsTiers(a); renderFS();
}

/* --- lịch sử 20 quý / 60 tháng của chính mã, kèm biểu đồ nhỏ --- */
function spark(a,w=120,h=28){
  const v=a.map(x=>num(x)?x:null), ok=v.filter(x=>x!=null);
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg"); svg.setAttribute("viewBox","0 0 "+w+" "+h); svg.setAttribute("class","spark"); svg.setAttribute("aria-hidden","true");
  if(ok.length<2) return svg;
  const lo=Math.min(...ok), hi=Math.max(...ok), sp=hi-lo||1, X=i=>(i/(v.length-1))*w, Y=x=>h-2-(x-lo)/sp*(h-4);
  let d=""; v.forEach((x,i)=>{ if(x==null) return; d+=(d?"L":"M")+X(i).toFixed(1)+" "+Y(x).toFixed(1); });
  const p=document.createElementNS("http://www.w3.org/2000/svg","path"); p.setAttribute("d",d); svg.append(p);
  if(lo<0&&hi>0){ const z=document.createElementNS("http://www.w3.org/2000/svg","line"); z.setAttribute("x1",0); z.setAttribute("x2",w); z.setAttribute("y1",Y(0)); z.setAttribute("y2",Y(0)); z.setAttribute("class","zero"); svg.append(z); }
  return svg;
}
function histBlock(e,g){
  const q=e.q, Q=FQ.q, last=Q[Q.length-1];
  const defs=g==="bank"?[["roe","ROE",1],["roa","ROA",1],["nim","NIM",1],["npl","Nợ xấu",1],["npg","Tăng trưởng LN (4 quý)",1],["rev","Thu nhập (4 quý, tỷ)",0],["np","Lợi nhuận (4 quý, tỷ)",0]]
    :[["roe","ROE",1],["gm","Biên gộp",1],["nm","Biên ròng",1],["rg","Tăng trưởng DT (4 quý)",1],["npg","Tăng trưởng LN (4 quý)",1],["de","Nợ vay / vốn chủ",2],["rev","Doanh thu (4 quý, tỷ)",0],["np","Lợi nhuận (4 quý, tỷ)",0]];
  const fmt=(x,t)=>!num(x)?"—":t===1?nf(1).format(x*100)+"%":t===2?f2.format(x):f0.format(x/1e9);
  const rows=defs.filter(([k])=>q[k]&&nums(q[k]).length>=4).map(([k,n,t])=>{ const v=nums(q[k]);
    return el("tr",null,el("td",{class:"l",text:n}),el("td",{class:"num",text:fmt(lastNum(q[k]),t)}),el("td",{class:"num",text:fmt(v.reduce((p,x)=>p+x,0)/v.length,t)}),
      el("td",{class:"num",text:fmt(Math.min(...v),t)}),el("td",{class:"num",text:fmt(Math.max(...v),t)}),el("td",{class:"l"},spark(q[k]))); });
  for(const [k,n] of [["pe","P/E cuối tháng"],["pb","P/B cuối tháng"]]) if(q[k]&&nums(q[k]).length>=12){ const v=nums(q[k]).filter(x=>x>0&&x<300); if(!v.length) continue;
    rows.push(el("tr",null,el("td",{class:"l",text:n}),el("td",{class:"num",text:f1.format(lastNum(q[k]))}),el("td",{class:"num",text:f1.format(median(v))+" (trung vị)"}),
      el("td",{class:"num",text:f1.format(Math.min(...v))}),el("td",{class:"num",text:f1.format(Math.max(...v))}),el("td",{class:"l"},spark(q[k])))); }
  const head=el("tr",null,...["Chỉ tiêu","Gần nhất","Bình quân","Thấp nhất","Cao nhất","Diễn biến"].map((t,k)=>el("th",{class:k===0||k===5?"l":"",text:t})));
  const notes=[num(e.revCagr)?"Doanh thu tăng bình quân "+pct(e.revCagr,1)+"/năm":null,num(e.npCagr)?"lợi nhuận "+pct(e.npCagr,1)+"/năm":null,num(e.grPos)?"lợi nhuận tăng trưởng dương "+Math.round(e.grPos*8)+"/8 quý gần nhất":null].filter(Boolean);
  return el("section",{class:"rstep"},el("div",{class:"rstep-h"},el("span",{class:"rno",text:"03+"}),el("h3",{text:"Lịch sử 5 năm: "+Q.length+" quý chỉ số tài chính, "+FQ.m.length+" tháng định giá"})),
    el("div",{class:"tbl-wrap"},el("table",{class:"rtbl"},el("thead",null,head),el("tbody",null,...rows))),
    el("p",{class:"rnote",text:(notes.length?notes.join(", ")+". ":"")+"Số liệu lũy kế 4 quý, từ quý "+dmy(Q[0])+" đến "+dmy(last)+". Nguồn: VNDirect."}));
}

/* --- tin tức theo thứ tự ưu tiên nguồn: S chính thức → A dữ liệu ngành → B phân tích CTCK → C báo chí → D diễn đàn --- */
const TIER={S:["Nguồn gốc chính thức","HOSE, HNX, UBCKNN qua công bố thông tin, báo cáo tài chính. Ưu tiên kiểm chứng sự kiện và thời điểm công bố."],
  A:["Dữ liệu chuyên ngành","Cục Thống kê, Ngân hàng Nhà nước, giá hàng hóa. Phục vụ dự báo kết quả kinh doanh."],
  B:["Phân tích chuyên nghiệp","Khuyến nghị và giá mục tiêu của các công ty chứng khoán. Đánh giá kỳ vọng của thị trường."],
  C:["Tin tổng hợp","VNDirect News, CafeF, VnExpress. Theo dõi tin tức và mức độ lan truyền."],
  D:["Diễn đàn","F319. Chỉ dùng để đo tâm lý, không coi là dữ kiện đã xác minh."]};
const OFFICIAL=/disclosure|financialstatement|resolutions|personnel|investor_trans|dividend|meeting|issue|auditor|listed|prospectus|legal|bond|other_rights/;
const NEWSC={};
function loadCodeNews(code){
  const c=NEWSC[code]; if(c&&Date.now()-c.at<5*60e3) return c.p;      // dùng lại kết quả (hoặc yêu cầu đang chạy) trong 5 phút
  const p=(async()=>{
    const out={vnd:[],feed:null};
    const [v,fd]=await Promise.allSettled([
      browse(VND+"news?q=tagCodes:"+code+"&sort=newsDate:desc~newsTime:desc&size=40&fields=newsId,newsGroup,newsType,tagCodes,newsTitle,newsAbstract,newsDate,newsTime,newsSource,newsUrl,dstockUrl,attachments"),
      fetch("/api/feed?code="+code+"&kw="+encodeURIComponent(feedKw(code)),{credentials:"same-origin"}).then(r=>r.ok?r.json():null)]);
    if(v.status==="fulfilled") out.vnd=(v.value.data||[]).filter(x=>x.newsType!=="etf");
    if(fd.status==="fulfilled"&&fd.value) out.feed=fd.value;
    return out;
  })();
  NEWSC[code]={at:Date.now(),p}; p.catch(()=>{ delete NEWSC[code]; });
  return p;
}
function feedKw(code){ const n=String((INFO[code]||{}).n||"").replace(/^(CTCP|Công ty cổ phần|Tổng công ty|Ngân hàng TMCP|Ngân hàng)\s+/i,"").trim(); return n.length>=4&&n.length<=40?n:""; }
function renderNewsTiers(a){
  const box=$("dNews"); if(!box) return; const code=a.code;
  box.replaceChildren(el("div",{class:"loading",text:"Đang tải tin của "+code+"…"}));
  loadCodeNews(code).then(N=>{
    if(selected!==code||!$("dNews")) return;
    const T={S:[],A:[],B:[],C:[],D:[]};
    for(const x of N.vnd){ const url=safeUrl(x.newsUrl)||safeUrl(x.dstockUrl)||(x.attachments&&x.attachments[0]&&safeUrl(x.attachments[0].url));
      const it={d:x.newsDate+" "+String(x.newsTime||"").slice(0,5),t:plain(x.newsTitle)||"(không có tiêu đề)",u:url,tag:NEWS_T[x.newsType]||"",src:x.newsSource?String(x.newsSource).toLowerCase():"VNDirect"};
      (OFFICIAL.test(String(x.newsGroup)+" "+String(x.newsType))?T.S:T.C).push(it); }
    const drv=a.drv; if(drv) for(const x of drv.list) T.A.push({d:x.d?String(x.d).slice(0,10):"",t:x.n+": "+x.v+" ("+x.sub+"), tác động "+x.imp+" tới ngành "+drv.g.n,u:x.url||null,tag:"Dữ liệu ngành",src:x.src});
    const e=extOf(code); for(const x of (e.recs||[]).slice(0,10)) T.B.push({d:x[2],t:x[0]+": "+x[1]+(x[4]?", giá mục tiêu "+f2.format(x[4])+(x[3]?" (giá lúc báo cáo "+f2.format(x[3])+")":""):""),u:null,tag:REC_VN[recSide(x[1])],src:"CTCK"});
    const fd=N.feed;
    if(fd) for(const x of fd.rss||[]) T.C.push({d:x.d?new Date(x.d+7*3600e3).toISOString().slice(0,16).replace("T"," "):"",t:x.t,u:safeUrl(x.u),tag:"Báo chí",src:x.src});
    const f319=fd&&fd.f319;
    if(f319) for(const x of f319.items) T.D.push({d:"",t:x.t,u:safeUrl(x.u),tag:"Diễn đàn",src:"F319"});
    T.C.sort((p,q)=>String(q.d).localeCompare(String(p.d)));
    const sec=k=>{ const [n,desc]=TIER[k]; const L=T[k];
      let extra=null;
      if(k==="D") extra=el("p",{class:"rnote",style:"margin:4px 0 6px",text:f319?"Mức độ bàn luận: "+f319.n+"/"+f319.total+" chủ đề mới nhất trên F319 nhắc tới "+code+(f319.n>=5?" (đang được bàn tán nhiều, cẩn trọng tâm lý đám đông)":f319.n===0?" (ít được chú ý)":"")+".":fd?"Không đọc được diễn đàn F319 lúc này.":"Cần đăng nhập để đọc tin báo chí và diễn đàn qua máy chủ của trang."});
      if(k==="C"&&!fd) extra=el("p",{class:"rnote",style:"margin:4px 0 6px",text:"Tin CafeF, VnExpress cần đăng nhập để đọc qua máy chủ của trang."});
      return el("div",{class:"tier"},el("div",{class:"tier-h"},el("span",{class:"tier-b t"+k,text:k}),el("b",{text:n}),el("small",{text:desc})),extra,
        L.length?el("ul",{class:"feed"},...L.slice(0,k==="C"?12:8).map(x=>el("li",null,el("div",{class:"meta"},x.d?el("span",{class:"num",text:x.d.length>10?dm(x.d.slice(0,10))+x.d.slice(10):dmy(x.d)}):null,x.tag?el("span",{class:"tag info",text:x.tag}):null,el("span",{text:x.src})),
          x.u?el("a",{class:"t",href:x.u,target:"_blank",rel:"noopener noreferrer",text:x.t}):el("span",{class:"t",style:"font-weight:500;font-size:.86rem",text:x.t})))):(k!=="D"||f319?el("p",{class:"muted",style:"margin:4px 0 0;font-size:.82rem",text:"Chưa có thông tin."}):null));
    };
    box.replaceChildren(el("div",{class:"tiers"},...["S","A","B","C","D"].map(sec)));
  }).catch(err=>{ if($("dNews")) $("dNews").replaceChildren(el("div",{class:"empty",text:explain(err)})); });
}

/* --- báo cáo tài chính chi tiết (VNDirect): KQKD, CĐKT, LCTT, thuyết minh; theo quý hoặc năm --- */
const FS={t:2,p:"QUARTER",cache:{}};
const FS_T=[[2,"Kết quả kinh doanh"],[1,"Cân đối kế toán"],[3,"Lưu chuyển tiền tệ"],[4,"Thuyết minh"]];
function loadFS(code,t,p){
  const key=code+"|"+t+"|"+p; if(FS.cache[key]) return FS.cache[key];
  return FS.cache[key]=(async()=>{
  const from=p==="QUARTER"?isoAdd(-366*3):isoAdd(-366*7);
  const [m,s]=await Promise.all([
    browse(VND+"financial_models?sort=displayOrder:asc&q=codeList:"+code+"~modelType:"+t+"&size=500&fields=itemCode,itemVnName,displayLevel,displayOrder"),
    browse(VND+"financial_statements?q=code:"+code+"~reportType:"+p+"~modelType:"+t+"~fiscalDate:gte:"+from+"&sort=fiscalDate:desc&size=5000&fields=itemCode,numericValue,fiscalDate")]);
  return {m:m.data||[],s:s.data||[]};
  })().catch(err=>{ delete FS.cache[key]; throw err; });
}
function renderFS(){
  const box=$("dFS"); if(!box) return; const code=selected;
  const segT=el("div",{class:"seg",role:"group","aria-label":"Loại báo cáo"},...FS_T.map(([t,n])=>el("button",{type:"button","data-fst":t,"aria-pressed":String(FS.t===t),text:n})));
  const segP=el("div",{class:"seg",role:"group","aria-label":"Kỳ báo cáo"},...[["QUARTER","Theo quý"],["ANNUAL","Theo năm"]].map(([p,n])=>el("button",{type:"button","data-fsp":p,"aria-pressed":String(FS.p===p),text:n})));
  const body=el("div",{class:"tbl-wrap"},el("div",{class:"loading",text:"Đang tải báo cáo tài chính…"}));
  box.replaceChildren(el("div",{class:"filters",style:"border:0;padding:0 0 8px"},segT,segP),body);
  loadFS(code,FS.t,FS.p).then(({m,s})=>{
    if(selected!==code) return;
    const dates=[...new Set(s.map(x=>x.fiscalDate))].sort().reverse().slice(0,FS.p==="QUARTER"?8:6);
    if(!dates.length){ body.replaceChildren(el("div",{class:"empty",text:"VNDirect chưa có báo cáo này cho "+code+"."})); return; }
    const val={}; for(const x of s) val[x.itemCode+"|"+x.fiscalDate]=x.numericValue;
    const lab=d=>FS.p==="QUARTER"?"Q"+(Math.floor((+d.slice(5,7)-1)/3)+1)+"/"+d.slice(0,4):d.slice(0,4);
    const fmt=v=>!num(v)?"—":Math.abs(v)>=1e6?nf(Math.abs(v)>=1e11?0:1).format(v/1e9):nf(2).format(v);
    const rows=m.filter(it=>dates.some(d=>num(val[it.itemCode+"|"+d])&&val[it.itemCode+"|"+d]!==0)).map(it=>
      el("tr",{class:it.displayLevel<=1?"lv1":""},el("td",{class:"l",style:"padding-left:"+(6+Math.max(0,(it.displayLevel||1)-1)*14)+"px",text:it.itemVnName}),...dates.map(d=>{ const v=val[it.itemCode+"|"+d]; return el("td",{class:"num"+(v<0?" down":""),text:fmt(v)}); })));
    body.replaceChildren(el("table",{class:"rtbl fstbl"},el("thead",null,el("tr",null,el("th",{class:"l",text:"Chỉ tiêu (tỷ đồng)"}),...dates.map(d=>el("th",{text:lab(d)})))),el("tbody",null,...rows)),
      el("p",{class:"rnote",text:"Nguồn: VNDirect, theo báo cáo tài chính hợp nhất doanh nghiệp công bố. Số tiền quy ra tỷ đồng; chỉ tiêu không phải tiền giữ nguyên đơn vị. Chưa có nguồn miễn phí cho doanh thu theo từng mảng kinh doanh."}));
  }).catch(err=>body.replaceChildren(el("div",{class:"empty",text:explain(err)})));
}

/* ---------- so sánh với các mã cùng ngành ---------- */
let peerSort="mcap";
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
      el("td",{class:"l"},isMed||r.short?null:critDots(r),isMed||r.short?null:el("span",{class:"num",text:" "+r.critN+"/10"})));
  };
  const head=el("tr",null,...["Mã","Giá","±%","1 tháng","3 tháng","P/E","P/B","ROE","Vốn hóa","GTGD TB20","Khuyến nghị","PP đạt"].map((t,k)=>el("th",{class:k===0||k>=10?"l":"",text:t})));
  box.replaceChildren(el("table",{class:"peertbl"},el("thead",null,head),el("tbody",null,...show.map(r=>row(r,false)),row(med,true))),
    all.length>show.length?el("div",{class:"card-f",text:"Hiển thị "+show.length+"/"+all.length+" mã. Trung vị tính trên cả ngành. Bấm vào một mã để phân tích."}):el("div",{class:"card-f",text:"Bấm vào một mã để phân tích."}));
}

/* =====================================================================
   ĐIỀU HƯỚNG, SỰ KIỆN
   ===================================================================== */
const TABS={overview:"tong-quan",board:"bang-dien",watch:"theo-doi",signals:"tin-hieu",early:"tin-hieu-som",screener:"bo-loc",analysis:"phan-tich"};
const TITLES={overview:"Tổng quan thị trường",board:"Bảng điện tử",watch:"Danh sách theo dõi",signals:"Bộ lọc tín hiệu",early:"Tín hiệu sớm",screener:"Bộ lọc cổ phiếu",analysis:"Phân tích mã"};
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
  else if(tab==="early") safe(renderEarly);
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
  const fst=e.target.closest("[data-fst]"); if(fst){ FS.t=+fst.dataset.fst; renderFS(); return; }
  const fsp=e.target.closest("[data-fsp]"); if(fsp){ FS.p=fsp.dataset.fsp; renderFS(); return; }
  const op=e.target.closest("[data-open]"); if(op){ openCode(op.dataset.open); return; }
  const sc=e.target.closest("[data-sector]"); if(sc){ $("industry").value=sc.dataset.sector; floorF="all"; sig="all"; page=0; $("search").value="";
    document.querySelectorAll("#floorSeg button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v==="all")));
    document.querySelectorAll("#filter button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.f==="all")));
    showTab("screener"); window.scrollTo({top:0,behavior:"smooth"}); return; }
  const et=e.target.closest("[data-etype]"); if(et){ const k=et.dataset.etype; EG.types.has(k)?EG.types.delete(k):EG.types.add(k); renderEarly(); return; }
  const sg=e.target.closest("[data-sig]"); if(sg){ const k=sg.dataset.sig; SG.on.has(k)?SG.on.delete(k):SG.on.add(k); renderSignals(); return; }
});
document.addEventListener("keydown",e=>{ if(e.key!=="Enter") return; const t=e.target; if(!t.matches) return;
  if(t.matches("tr[data-open]")) openCode(t.dataset.open); else if(t.matches("tr[data-sector]")) t.click(); });
const side=$("side");
const setCollapsed=v=>{ side.classList.toggle("collapsed",v); $("collapse").setAttribute("aria-expanded",String(!v)); $("collapse").setAttribute("aria-label",v?"Mở rộng menu":"Thu gọn menu"); };
setCollapsed(ls.get("collapsed",window.innerWidth<760));
$("collapse").addEventListener("click",()=>{ const v=!side.classList.contains("collapsed"); setCollapsed(v); ls.set("collapsed",v); });
$("aForm").addEventListener("submit",e=>{ e.preventDefault(); const c=$("aSearch").value.trim().toUpperCase(); if(INFO[c]){ $("aSearch").value=""; openCode(c); } else $("aSearch").setCustomValidity?.(""); });
document.querySelector(".tabs").addEventListener("click",e=>{ const b=e.target.closest("[data-tab]"); if(!b) return; showTab(b.dataset.tab); if(window.innerWidth<=760) setCollapsed(true); });
const hashCode=()=>{ const m=/^#phan-tich\/([A-Za-z0-9]{3,})$/.exec(location.hash); const c=m&&m[1].toUpperCase(); return c&&INFO[c]?c:null; };   // liên kết sâu từ email cảnh báo
window.addEventListener("hashchange",()=>{ const hc=hashCode(); if(hc){ openCode(hc); return; } const k=Object.keys(TABS).find(x=>"#"+TABS[x]===location.hash); if(k&&k!==tab) showTab(k,false); });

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
segBind("rangeSeg",b=>{ chRange=+b.dataset.n; ls.set("chRange",chRange); fitRange(); },"n",chRange);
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
for(const [id,k,f] of [["eDir","dir",String],["ePriced","priced",String],["eDays","days",Number],["eMin","min",Number]]) $(id).addEventListener("change",()=>{ EG[k]=f($(id).value); renderEarly(); });
$("eStar").addEventListener("click",()=>{ EG.star=!EG.star; $("eStar").setAttribute("aria-pressed",String(EG.star)); renderEarly(); });
segBind("btH",b=>{ btH=+b.dataset.h; renderBT(); });
segBind("sbtH",b=>{ sbtH=+b.dataset.h; safe(renderSBT); });
$("sbtBox").addEventListener("toggle",()=>{ if($("sbtBox").open) safe(renderSBT); });
$("bSearch").addEventListener("input",()=>renderBoard());
$("boardRefresh").addEventListener("click",()=>loadBoard());
$("board").querySelector("thead").addEventListener("click",e=>{ const th=e.target.closest("th.sortable"); if(!th) return; const k=th.dataset.k; if(k===BRD.sortK) BRD.dir*=-1; else { BRD.sortK=k; BRD.dir=k==="code"?1:-1; } sortBoard(); });
$("bAuto").checked=ls.get("bauto",true); $("bAuto").addEventListener("change",()=>ls.set("bauto",$("bAuto").checked));
setInterval(()=>{ if(tab==="board"&&$("bAuto").checked&&inSession()&&!document.hidden) loadBoard(); },10000);
$("wAdd").addEventListener("submit",e=>{ e.preventDefault(); const c=$("wCode").value.trim().toUpperCase(); if(!c) return;
  if(!INFO[c]){ $("wMsg").textContent="Không tìm thấy mã "+c+" trên HOSE, UPCoM."; return; }
  $("wMsg").textContent=""; $("wCode").value=""; openAdd(c,stars.has(c)?"buy":undefined); });
["industry","liq"].forEach(id=>$(id).addEventListener("change",()=>{ page=0; renderRows(); }));
let st; $("search").addEventListener("input",()=>{ clearTimeout(st); st=setTimeout(()=>{ page=0; renderRows(); },150); });
$("search").addEventListener("keydown",e=>{ if(e.key==="Enter"){ const q=$("search").value.trim().toUpperCase(); if(INFO[q]) openCode(q); else { const f=filtered(); if(f.length) openCode(f[0]); } } });
$("prev").addEventListener("click",()=>{ page--; renderRows(); });
$("next").addEventListener("click",()=>{ page++; renderRows(); });
const retheme=()=>{ if(!U) return; buildCharts(); buildIdxChart(); buildLiqChart(); renderActive(); if(tab==="analysis") renderDossier(); };
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change",retheme);
new MutationObserver(retheme).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});

function recomputeAll(){ for(const code in SER){ const r=analyse(code,false); if(r) A[code]=r; } scoreAll(); computeLiq(); renderActive(); }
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
    await Promise.all(IDX.filter(x=>U.indices[x.s]&&XF.indexOn(x.s,todayIso())).map(async x=>{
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
  try{ const [cfg,h]=await Promise.all(["exchange-transfer.json","data/a/floor.json"].map(p=>fetch(p,{cache:"no-cache"}).then(r=>r.ok?r.json():null).catch(()=>null))); XF=VSExchange.create(cfg,h); }catch(e){ console.error(e); }
  fetch("data/a/status-now.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).then(j=>{ if(j&&j.s){ STAT=j.s; if(selected&&INFO[selected]) $("dSect").textContent=(INFO[selected].i||"Chưa phân ngành")+" · "+(INFO[selected].f==="UPCOM"?"UPCoM":INFO[selected].f)+(INFO[selected].x?" · "+INFO[selected].x:"")+statNote(selected)+moveNote(selected); } }).catch(()=>{});
  await fetch("data/a/cov.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).then(j=>{ if(j&&j.d) COV=j; }).catch(()=>{});
  if(floorGone("HNX")){ document.querySelectorAll('[data-v="HNX"],[data-v="HNX30"]').forEach(b=>b.remove()); $("floors").textContent="HOSE · UPCoM";
    if(/^HNX/.test(BRD.floor)){ BRD.floor="HOSE"; ls.set("bfloor","HOSE"); document.querySelectorAll("#bFloor button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v==="HOSE"))); } }
  D=U.dates.slice(); bandDate=Date.parse(U.bandDate+"T00:00:00Z")/1000;
  for(const s of U.stocks){ INFO[s.c]={n:s.n,nn:norm(s.n),f:XF.effective(s.c,s.f,todayIso()).f,i:s.i,i4:s.i4,x:s.x==="HNX30"&&floorGone("HNX")?null:s.x,fu:s.fu}; if(s.b) BAND[s.c]=s.b; }
  if(!INFO[selected]) selected="FPT";
  if(!U.indices[OV.idx]||idxGone(OV.idx)){ OV.idx="VNINDEX"; ls.set("idx",OV.idx); }
  const inds=[...new Set(U.stocks.map(s=>s.i).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"vi"));
  inds.forEach(x=>{ $("industry").append(el("option",{value:x,text:x})); $("sInd").append(el("option",{value:x,text:x})); });
  $("codeList").replaceChildren(...U.stocks.map(s=>el("option",{value:s.c,text:s.n})));
  if(delta && !(delta.updated && new Date(delta.updated)>new Date(U.updated))) delta=null;
  if(delta && !todayOk()){ const t0=todayStart(); for(const t in delta.days) if(+t>=t0) delete delta.days[t];
    for(const s in delta.idx){ const ij=delta.idx[s], k=ij.t?ij.t.findIndex(t=>t>=t0):-1; if(k>=0) for(const f of ["t","o","h","l","c","v"]) if(ij[f]) ij[f]=ij[f].slice(0,k); } }
  if(delta){ Object.keys(delta.days).map(Number).sort((a,b)=>a-b).forEach(t=>{ if(t>=D[D.length-1]) addDate(t); });
    for(const k in delta.band) BAND[k]=delta.band[k]; if(delta.bandDate) bandDate=delta.bandDate; for(const s in delta.idx) mergeIndex(s,delta.idx[s]); }
  buildCharts(); buildIdxChart(); buildLiqChart(); setAsOf(); updateCounts();
  const hc=hashCode(); if(hc){ selected=hc; ls.set("sel",hc); recent=[hc,...recent.filter(c=>c!==hc)].slice(0,10); ls.set("recent",recent); }
  const fromHash=hc?"analysis":Object.keys(TABS).find(x=>"#"+TABS[x]===location.hash);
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
    if(Date.now()-last>1500){ last=Date.now(); if(tab!=="overview"&&tab!=="board"){ scoreAll(); renderActive(); } }
  };
  await loadShard(order[0]);
  const extras=loadExtras().catch(e=>console.error(e));
  const queue=order.slice(1);
  await Promise.all([0,1,2,3].map(async()=>{ while(queue.length){ const sh=queue.shift(); try{ await loadShard(sh); }catch(e){} } }));
  await extras;
  loading=false; $("prog").style.width="0";
  scoreAll(); computeLiq(); renderActive();
  say("Đã phân tích "+f0.format(Object.keys(A).length)+" mã trên "+(floorGone("HNX")?"HOSE và UPCoM.":"HOSE, HNX và UPCoM."));
  $("liveNote").textContent="Lịch sử giá, chỉ số tài chính 20 quý, khuyến nghị CTCK và số liệu vĩ mô được làm mới mỗi ngày sau phiên. Khi mở trang, giá mới nhất, tin tức và báo cáo tài chính chi tiết được lấy trực tiếp từ VNDirect; bảng điện lấy từ VPS; tin báo chí và diễn đàn qua máy chủ của trang.";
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
   Tên đăng nhập + mật khẩu. Mật khẩu được kéo giãn bằng PBKDF2-SHA256 ngay trên trình duyệt, chỉ khóa kết quả được gửi lên
   máy chủ qua HTTPS; máy chủ băm thêm lần nữa với muối riêng của từng tài khoản rồi mới lưu (xem lib/auth.js). */
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
async function pbkdf2(pw,salt,iter){
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(pw),"PBKDF2",false,["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:iter},key,256));
}
const accountKey=(u,pw)=>pbkdf2(pw,new TextEncoder().encode("vietstride|"+u),150000);
let booted=false, ready=false, regMode=false;
try{ sessionStorage.removeItem(LS+":auth"); localStorage.removeItem(LS+":auth"); }catch(e){}   // dọn dấu đăng nhập của cách cũ
function unlock(){
  $("gate").hidden=true; $("app").hidden=false;
  if(!booted){ booted=true; boot(); }
}
function setReg(on){
  regMode=on;
  $("pw2Row").hidden=!on; $("invRow").hidden=!on;
  $("pw").autocomplete=on?"new-password":"current-password";
  $("loginBtn").textContent=on?"Tạo tài khoản":"Đăng nhập";
  $("modeTx").textContent=on?"Đã có tài khoản?":"Chưa có tài khoản?"; $("modeSwitch").textContent=on?"Đăng nhập":"Tạo tài khoản";
  $("gateSub").textContent=on?"Tạo tài khoản mới. Cần mã mời do người quản lý trang cung cấp.":"Đăng nhập để dùng danh sách theo dõi và lệnh mua đã lưu trên mọi thiết bị.";
  $("loginErr").textContent="";
}
function showGate(msg){
  ready=true; $("loginForm").classList.remove("busy");
  setReg(false); ($("user").value?$("pw"):$("user")).focus();
  if(msg) $("loginErr").textContent=msg;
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
  if(!ready) return;
  $("loginErr").textContent="";
  if(!window.crypto||!crypto.subtle){ $("loginErr").textContent="Trình duyệt này không hỗ trợ đăng nhập an toàn. Hãy dùng Chrome, Edge, Firefox hoặc Safari bản mới."; return; }
  const btn=$("loginBtn"), label=btn.textContent; btn.disabled=true; btn.textContent="Đang kiểm tra…";
  try{ await accountSubmit(); }
  catch(e){ $("loginErr").textContent="Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại."; }
  finally{ btn.disabled=false; if(btn.textContent==="Đang kiểm tra…") btn.textContent=label; }
});
$("logout").addEventListener("click",async()=>{
  if(SYNC.on){
    if(SYNC.dirty){ clearTimeout(SYNC.timer); await pushNow().catch(()=>{}); }
    SYNC.on=false;
    try{ for(const k of ["stars","hold","recent","syncUser"]) localStorage.removeItem(LS+":"+k); }catch(e){}   // máy dùng chung: không để lại dữ liệu của tài khoản
  }
  await api("/api/logout",{method:"POST",body:{}}).catch(()=>{});
  location.reload();
});
(async()=>{
  let r=null; try{ r=await api("/api/me"); }catch(e){}
  if(r&&r.ok&&r.j.u){
    try{ await startSync(r.j.u); unlock(); return; }
    catch(e){ showGate("Không tải được dữ liệu tài khoản. Tải lại trang để thử lại."); return; }
  }
  if(r&&r.status===401){ showGate(); return; }
  showGate("Không kết nối được máy chủ đăng nhập"+(r?" (mã "+r.status+")":"")+". Kiểm tra mạng rồi tải lại trang.");
})();
})();
