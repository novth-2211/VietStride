/* VietStride: kiểm định nhãn Mua / Tích lũy / Trung lập / Giảm tỷ trọng / Bán của điểm tổng hợp (app.js: scoreStock, verdict).
   Nguyên tắc:
   - Tại mỗi cuối tháng trong quá khứ, chấm lại điểm cho mọi mã có GTGD bình quân 20 phiên từ 1 tỷ, CHỈ với dữ liệu có tại ngày đó:
     giá đến ngày đó; chỉ số tài chính của các quý đã công bố trước ngày đó (ngày công bố thật trong fspub.json; quý cũ chưa có ngày
     công bố thì dùng độ trễ công bố thường gặp, tính từ chính fspub.json, lấy mức chậm 90% để không dùng số liệu sớm hơn thực tế).
   - Cùng trọng số, cùng ngưỡng, cùng công thức với app.js ở những chỉ tiêu có lịch sử. Chỉ tiêu chỉ có số hiện tại (dòng tiền, CAR,
     nợ xấu bao phủ, quản trị, thị phần, tỷ lệ tự do chuyển nhượng, số liệu vĩ mô, biến dẫn dắt ngành, giá mục tiêu CTCK) thì bỏ, ghi trong MISSING.
     Vì vậy đây là kiểm định bản tái dựng theo thời điểm của mô hình, không phải đúng từng điểm đang hiện trên trang.
   - Vào lệnh giả định ở giá mở cửa phiên kế tiếp, đo tới giá đóng cửa sau H phiên. So với bình quân đều mọi mã đủ thanh khoản cùng ngày
     (chuẩn "thị trường") và với VN-Index. Thiếu giá thì bỏ mẫu.
   - Kỳ hạn dài chồng lấn nhau giữa các tháng, nên t-thống kê dùng số tháng độc lập hiệu dụng = số tháng × 21 / H.
   Trình duyệt dùng qua window.VSScoreBT (cần model.js), Node dùng qua require("./scorebt.js"). */
(function(root){
"use strict";
const isNode=typeof module==="object"&&module.exports;
const VM=isNode?require("./model.js"):root.VSModel;
const {WEIGHTS,GRP,GRP_INFO,sectorGroup,isFin,clamp,num,lin,avgS,median,sortedOf,pctOf,sma,rsi,macd}=VM;

const VER="v2";   // v2: trọng số mới trong model.js (10/12/2026)
const H=[21,63,126,252];
const COST=.004;                      // mua + bán: phí 0,15% × 2 + thuế bán 0,1%
const LIQ=1e9;                        // GTGD bình quân 20 phiên tối thiểu (đồng)
const LABELS=["Mua","Tích lũy","Trung lập","Giảm tỷ trọng","Bán"];
const labelOf=s=>s>=70?0:s>=60?1:s>=45?2:s>=35?3:4;
const MISSING=["Dòng tiền kinh doanh, thanh toán hiện hành, tiền ròng","CAR, bao phủ nợ xấu, chi phí tín dụng, tăng trưởng tín dụng (ngân hàng)",
  "Quản trị (cổ tức, ESOP, phát hành thêm), thị phần","Tỷ lệ tự do chuyển nhượng","Số liệu vĩ mô (chỉ giữ phần trạng thái thị trường)",
  "Biến dẫn dắt ngành","Giá mục tiêu bình quân CTCK, chiết khấu cổ tức","Tăng trưởng lợi nhuận quý so với cùng kỳ (kho chỉ có số 4 quý cộng dồn)"];

const r4=x=>num(x)?Math.round(x*1e4)/1e4:null;
const mean=a=>{ const v=a.filter(num); return v.length?v.reduce((p,q)=>p+q,0)/v.length:null; };
const sd=a=>{ const v=a.filter(num); if(v.length<2) return null; const m=mean(v); return Math.sqrt(v.reduce((p,x)=>p+(x-m)**2,0)/(v.length-1)); };
const addDays=(iso,n)=>new Date(Date.parse(iso+"T00:00:00Z")+n*864e5).toISOString().slice(0,10);

/* ---------- độ trễ công bố BCTC: phân vị 90% theo quý trong năm, từ các quý đã có ngày công bố thật ---------- */
function pubLags(fspub){
  const L={"03":[],"06":[],"09":[],"12":[]};
  for(const c in fspub) for(const q in fspub[c]){ const d=String(fspub[c][q]).slice(0,10), k=q.slice(5,7); if(!L[k]) continue;
    const x=(Date.parse(d)-Date.parse(q))/864e5; if(x>0&&x<200) L[k].push(x); }
  const out={}; for(const k in L){ const v=L[k].sort((a,b)=>a-b); out[k]=v.length>=50?Math.ceil(v[Math.floor(v.length*.9)]):(k==="12"?90:45); }
  return out;
}

/* ---------- chuỗi giá gọn của từng mã (bỏ phiên không giao dịch) và chỉ báo tính một lần ---------- */
function series(D){
  const S={};
  for(const code in D.px){
    const P=D.px[code], ix=[];
    for(let i=0;i<D.N;i++) if(num(P.c[i])&&P.c[i]>0&&!(P.hal&&P.hal.has(i))) ix.push(i);   // ngày tạm ngừng để chuyển sàn không phải phiên
    if(ix.length<60) continue;
    const c=ix.map(i=>P.c[i]), h=ix.map(i=>num(P.h[i])?P.h[i]:P.c[i]), l=ix.map(i=>num(P.l[i])?P.l[i]:P.c[i]), v=ix.map(i=>P.v[i]||0), raw=ix.map(i=>P.raw[i]);
    const md=macd(c);
    S[code]={ix,c,h,l,v,raw,ma50:sma(c,50),ma200:sma(c,200),rsi:rsi(c),mh:md.h};
  }
  return S;
}
const posAt=(ix,i)=>{ let lo=0,hi=ix.length-1,r=-1; while(lo<=hi){ const m=(lo+hi)>>1; if(ix[m]<=i){ r=m; lo=m+1; } else hi=m-1; } return r; };

/* chỉ số tài chính đã công bố tại ngày asOf: quý mới nhất và lịch sử (tối đa 20 quý) */
function fundAt(Q,fp,lag,asOf){
  if(!Q) return null;
  const qs=Object.keys(Q.roe||Q.eps||Q.np||{}).sort();
  const ok=qs.filter(q=>{ const d=fp&&fp[q]?String(fp[q]).slice(0,10):addDays(q,lag[q.slice(5,7)]||60); return d<=asOf; }).slice(-20);
  if(!ok.length) return null;
  const last=ok[ok.length-1], g=k=>Q[k]&&num(Q[k][last])?Q[k][last]:null, hist=k=>ok.map(q=>Q[k]?Q[k][q]:null);
  const back=(k,n)=>{ const q=ok[ok.length-1-n]; return q&&Q[k]&&num(Q[k][q])?Q[k][q]:null; };
  const cagr=(a,b,y)=>num(a)&&num(b)&&a>0&&b>0?Math.pow(a/b,1/y)-1:null;
  const np=hist("np"), rev=hist("rev"), roeH=hist("roe").filter(num), gmH=hist("gm").filter(num), npgH=hist("npg").filter(num);
  const span=ok.length-1, firstNp=np.find(num), firstRev=rev.find(num);
  return {q:last,n:ok.length,roe:g("roe"),roa:g("roa"),eps:g("eps"),de:g("de"),gm:g("gm"),nim:g("nim"),npl:g("npl"),rg:g("rg"),npg:g("npg"),
    npg3:cagr(g("np"),back("np",12),3),rg3:cagr(g("rev"),back("rev",12),3),
    npPos:np.filter(num).length>=4?np.filter(x=>num(x)&&x>0).length/np.filter(num).length:null,
    roeSd:roeH.length>=4?Math.sqrt(roeH.reduce((p,x)=>p+(x-mean(roeH))**2,0)/roeH.length):null,
    roeAvg:roeH.length>=4?mean(roeH):null, roeMin:roeH.length>=4?Math.min(...roeH):null,
    gmSd:gmH.length>=4?Math.sqrt(gmH.reduce((p,x)=>p+(x-mean(gmH))**2,0)/gmH.length):null,
    grPos:npgH.length>=4?npgH.filter(x=>x>0).length/npgH.length:null,
    revCagr:span>=8?cagr(g("rev"),firstRev,span/4):null, npCagr:span>=8?cagr(g("np"),firstNp,span/4):null};
}

/* ---------- số liệu giá của một mã tại vị trí k (giống app.js: analyze) ---------- */
function priceStats(s,k,I){
  const c=s.c, px=c[k], chg=b=>k>=b&&c[k-b]?px/c[k-b]-1:null;
  let gt=0,m=0; for(let q=Math.max(0,k-19);q<=k;q++){ gt+=s.raw[q]*s.v[q]*1000; m++; } gt/=m||1;
  let sr=0,sr2=0,mm=0; for(let q=Math.max(1,k-59);q<=k;q++){ const x=c[q]/c[q-1]-1; sr+=x; sr2+=x*x; mm++; }
  const vol=mm>10?Math.sqrt(Math.max(0,sr2/mm-(sr/mm)**2)*250):null;
  let pk=-Infinity, mdd=0; for(let q=Math.max(0,k-249);q<=k;q++){ if(c[q]>pk) pk=c[q]; mdd=Math.max(mdd,1-c[q]/pk); }
  let pk5=-Infinity, mdd5=0; for(let q=Math.max(0,k-1249);q<=k;q++){ if(c[q]>pk5) pk5=c[q]; mdd5=Math.max(mdd5,1-c[q]/pk5); }
  let uv=0,dv=0; for(let q=Math.max(1,k-19);q<=k;q++){ if(c[q]>c[q-1]) uv+=s.v[q]; else if(c[q]<c[q-1]) dv+=s.v[q]; }
  const udv=dv>0?uv/dv:(uv>0?3:1);
  let a60=0,n60=0,a20=0,n20=0; for(let q=Math.max(0,k-59);q<=k;q++){ a60+=s.v[q]; n60++; if(q>k-20){ a20+=s.v[q]; n20++; } }
  const volTrend=a60>0?(a20/n20)/(a60/n60):1;
  let hi52=-Infinity; for(let q=Math.max(0,k-249);q<=k;q++) hi52=Math.max(hi52,s.h[q]);
  /* beta 1 năm so với VN-Index (app.js lấy beta của nguồn; ở đây tự tính) */
  let sx=0,sy=0,sxy=0,sxx=0,nb=0;
  for(let q=Math.max(1,k-249);q<=k;q++){ const a=s.ix[q-1], b=s.ix[q]; if(!num(I[a])||!num(I[b])||!I[a]) continue;
    const x=I[b]/I[a]-1, y=c[q]/c[q-1]-1; sx+=x; sy+=y; sxy+=x*y; sxx+=x*x; nb++; }
  const beta=nb>=120&&(sxx-sx*sx/nb)>0?(sxy-sx*sy/nb)/(sxx-sx*sx/nb):null;
  return {px,raw:s.raw[k],gt,vol,mdd,mdd5:k>=500?mdd5:null,udv,volTrend,hi52,beta,w1:chg(5),m1:chg(21),m3:chg(63),
    m6x:k>=126&&c[k-126]?c[k-21]/c[k-126]-1:null,ma50:s.ma50[k],ma200:s.ma200[k],rsi:s.rsi[k],macdH:s.mh[k]};
}

/* ---------- định giá (app.js: valuation) với số liệu tại thời điểm; không có cổ tức, giá mục tiêu CTCK ---------- */
function valuation(r,f,sec,all){
  const G=GRP_INFO[r.grp], px=r.px;
  const beta=num(r.beta)?clamp(r.beta,.6,1.6):1, ke=clamp(.04+.08*beta,.12,.18);
  const peS=clamp(sec.pe??all.pe??12,6,20), pbS=clamp(sec.pb??all.pb??1.5,.5,5), roeS=num(sec.roe)&&sec.roe>.02?sec.roe:(all.roe||.12);
  const bvK=r.bv>0?r.bv:null, roeN=clamp(.6*(num(f.roe)?f.roe:roeS)+.4*roeS,-.1,.3);
  let epsK=r.eps>0?r.eps/1000:null;
  if(epsK&&bvK&&epsK>bvK*Math.max(roeN,.05)*1.6) epsK=bvK*Math.max(roeN,.05)*1.6;
  const payout=.3, g0=clamp(median([f.npg3,f.rg3,num(f.npg)?clamp(f.npg,-.3,.5):null])??.05,-.1,.15), gT=.05;
  const proj=[]; let e=epsK; for(let t=1;t<=5;t++){ const g=g0+(gT-g0)*(t-1)/4; if(e!=null) e*=1+g; proj.push(e); }
  const V={};
  if(epsK){ V.per=epsK*peS; let pv=0; proj.forEach((x,t)=>{ pv+=x*payout/Math.pow(1+ke,t+1); }); V.dcf=pv+proj[4]*clamp(peS,6,12)/Math.pow(1+ke,5);
    if(g0>.03) V.peg=epsK*clamp(g0*100,5,15); }
  if(bvK){ V.pbr=bvK*pbS*clamp(roeN/roeS,.5,1.5);
    if(roeN>0){ const gL=Math.min(.06,Math.max(0,roeN*(1-payout))); V.pbj=bvK*clamp((roeN-gL)/(ke-gL),.2,2.5); }
    V.pen=bvK*roeN*Math.min(peS,clamp(pbS/roeS,5,16)); }
  const W=Object.assign({},G.m), finLike=isFin(r.grp)||r.grp==="re";
  delete W.ddm;
  if(r.peH&&epsK&&!finLike){ V.peh=epsK*clamp(r.peH,4,30); W.peh=.15; }
  if(r.pbH&&bvK){ V.pbh=bvK*clamp(r.pbH,.3,6); W.pbh=finLike?.2:.05; }
  let sw=0,sv=0; for(const k in W){ const x=V[k]; if(!(x>0)||x>px*4||x<px*.15) continue; sw+=W[k]; sv+=W[k]*x; }
  let fair=sw?sv/sw:null; if(fair) fair=clamp(fair,px*.4,px*2);
  return {up:fair?fair/px-1:null,peS,pbS,g0};
}

/* ---------- điểm 10 nhóm (app.js: scoreStock), chỉ phần có lịch sử ---------- */
function score(r,f,sec,ctx){
  const g=r.grp, fin=isFin(g), S={};
  const blend=(a,b,wb)=>a==null?b:b==null?a:(1-wb)*a+wb*b;
  S.health= g==="bank"?avgS([lin(f.npl,.03,.01)]) : (g==="broker"||g==="ins")?avgS([lin(f.de,2.5,.5)]) : g==="re"?avgS([lin(f.de,2,.3)]) : avgS([lin(f.de,1.5,.2)]);
  S.health=blend(S.health,avgS([lin(f.npPos,.6,1),lin(f.roeSd,.1,.02)]),.25);
  S.growth= g==="bank"?avgS([lin(f.npg,-.1,.3),lin(f.npg3,0,.2)]) : avgS([lin(f.rg,-.1,.25),lin(f.npg,-.2,.3),lin(f.rg3,0,.2),lin(f.npg3,-.05,.2)]);
  S.growth=blend(S.growth,avgS([lin(f.revCagr,0,.2),lin(f.npCagr,0,.2),lin(f.grPos,.25,.85)]),.3);
  const val=valuation(r,f,sec,ctx.all);
  const rel=(fin||g==="re")?(r.pb>0&&val.pbS?lin(r.pb/val.pbS,1.6,.6):null):(r.pe>0?lin(r.pe/val.peS,1.6,.6):0);
  const hist=(fin||g==="re")?(r.pb>0&&r.pbH?lin(r.pb/r.pbH,1.5,.7):null):(r.pe>0&&r.peH?lin(r.pe/r.peH,1.5,.7):null);
  const peg=r.pe>0&&val.g0>.03?r.pe/(val.g0*100):null;
  S.value=num(val.up)?.5*lin(val.up,-.3,.4)+.2*(rel??.5)+.15*(hist??rel??.5)+.15*(num(peg)?lin(peg,2,.5):.4):(rel!=null?rel*.6:null);
  if(!(r.eps>0)&&!fin&&num(S.value)) S.value*=.6;
  S.moat=avgS([num(f.roe)&&num(sec.roe)&&sec.roe>0?lin(f.roe/sec.roe,.5,1.5):null,lin(f.roe,.05,.2),
    g==="bank"?(num(f.nim)&&sec.nim?lin(f.nim/sec.nim,.7,1.3):null):(num(f.gm)&&sec.gm>0?lin(f.gm/sec.gm,.6,1.4):null),
    num(f.npg3)&&num(f.roe)?(f.npg3>0&&f.roe>=.12?1:0):null]);
  S.moat=blend(S.moat,avgS([lin(f.roeAvg,.06,.2),lin(f.roeMin,0,.12),g!=="bank"?lin(f.gmSd,.08,.01):null]),.25);
  const beta=num(r.beta)?clamp(r.beta,.5,1.5):1;
  S.macro=clamp(.5+(ctx.regime-.5)*beta,0,1);
  S.sector=sec.score??.5;
  S.tech=avgS([r.ma50!=null?(r.px>r.ma50?1:0):null,r.ma200!=null&&r.ma50!=null?(r.ma50>r.ma200?1:0):null,
    num(r.rsi)?(r.rsi>=45&&r.rsi<=70?1:r.rsi>78?.2:r.rsi<30?.3:.6):null,num(r.macdH)?(r.macdH>0?1:0):null,lin(r.px/r.hi52,.7,.95),pctOf(ctx.momS,r.m6x)]);
  S.flow=avgS([lin(r.udv,.6,1.6),num(r.m1)?(r.m1>=0?lin(r.volTrend,.7,1.3):lin(r.volTrend,1.3,.7)):null]);
  S.mood=avgS([lin(ctx.breadth,.8,.25),num(r.rsi)?lin(r.rsi,82,70):null,lin(r.w1,.2,.05)]);
  S.risk=avgS([num(r.vol)?1-pctOf(ctx.volS,r.vol):null,lin(r.mdd,.6,.15),lin(r.mdd5,.85,.35),lin(r.beta,1.6,.7),r.gt>0?lin(Math.log10(r.gt),8.5,10.5):0]);
  let tot=0; for(const w of WEIGHTS){ let s=S[w.k]; if(!num(s)) s=.5; S[w.k]=s; tot+=s*w.w; }
  return {tot:Math.round(tot*10)/10,S};
}

/* ---------- chấm điểm toàn thị trường tại phiên i ---------- */
function scoreAt(D,SR,i,lag,hist){
  const asOf=D.dates[i], I=D.idx, rows=[];
  for(const code in SR){
    const s=SR[code], k=posAt(s.ix,i); if(k<200||i-s.ix[k]>5) continue;      // cần 200 phiên giá, còn giao dịch trong 5 phiên gần nhất
    const p=priceStats(s,k,I); if(!(p.gt>=LIQ)) continue;
    const inf=D.info[code]; if(!inf||!inf.i) continue;
    const f=fundAt(D.q[code],D.fspub[code],lag,asOf)||{};
    const grp=sectorGroup(inf.i), eps=f.eps, pe=eps>0?p.raw*1000/eps:null, bv=eps>0&&f.roe>0?eps/f.roe/1000:null, pb=bv>0?p.raw/bv:null;
    const H_=hist[code]||{pe:[],pb:[]};
    rows.push(Object.assign(p,{code,grp,ind:inf.i,f,eps,pe,pb,bv,peH:H_.pe.length>=12?median(H_.pe):null,pbH:H_.pb.length>=12?median(H_.pb):null}));
  }
  /* bối cảnh: trạng thái thị trường, độ rộng, ngành (giống app.js: buildContext, phần có lịch sử) */
  const breadth=rows.length?rows.filter(r=>r.ma50!=null&&r.px>r.ma50).length/rows.length:.5;
  const ic=[]; for(let q=0;q<=i;q++) if(num(I[q])) ic.push(I[q]);
  const n=ic.length, last=ic[n-1], m50=n>=50?mean(ic.slice(n-50)):null, m200=n>=200?mean(ic.slice(n-200)):null, ixM3=n>63?last/ic[n-64]-1:0;
  const regime=avgS([m200?(last>m200?1:0):null,m50&&m200?(m50>m200?1:0):null,lin(ixM3,-.1,.1),lin(breadth,.3,.7)])??.5;
  const by={}; for(const r of rows) (by[r.ind]=by[r.ind]||[]).push(r);
  const sec={};
  for(const nm in by){ const rs=by[nm];
    const S_={pe:median(rs.map(r=>r.pe>0&&r.pe<60?r.pe:null)),pb:median(rs.map(r=>r.pb>0&&r.pb<15?r.pb:null)),roe:median(rs.map(r=>r.f.roe)),
      gm:median(rs.map(r=>r.f.gm)),nim:median(rs.map(r=>r.f.nim)),npg:median(rs.map(r=>num(r.f.npg)?clamp(r.f.npg,-1,2):null)),m3:median(rs.map(r=>r.m3)),
      breadth:rs.filter(r=>r.ma50!=null&&r.px>r.ma50).length/rs.length};
    S_.score=avgS([lin(S_.npg,-.1,.25),lin(num(S_.m3)?S_.m3-ixM3:null,-.1,.1),lin(S_.breadth,.2,.7),lin(S_.pe,25,8)])??.5;
    sec[nm]=S_; }
  const all={pe:median(rows.map(r=>r.pe>0&&r.pe<60?r.pe:null)),pb:median(rows.map(r=>r.pb>0&&r.pb<15?r.pb:null)),roe:median(rows.map(r=>r.f.roe))};
  const ctx={regime,breadth,all,momS:sortedOf(rows.map(r=>r.m6x)),volS:sortedOf(rows.map(r=>r.vol)),up:m200?last>m200:null};
  for(const r of rows){ const x=score(r,r.f,sec[r.ind]||{},ctx); r.score=x.tot; r.cat=x.S; r.lb=labelOf(x.tot); }
  /* lịch sử P/E, P/B cuối tháng của chính mã, cho lần chấm sau */
  for(const r of rows){ const h=hist[r.code]=hist[r.code]||{pe:[],pb:[]}; if(r.pe>0&&r.pe<100) h.pe.push(r.pe); if(r.pb>0&&r.pb<20) h.pb.push(r.pb);
    if(h.pe.length>60) h.pe.shift(); if(h.pb.length>60) h.pb.shift(); }
  return {asOf,rows,ctx};
}

/* lợi nhuận từ giá mở cửa phiên i+1 tới giá đóng cửa phiên i+h */
function fwd(D,code,i,h){
  const P=D.px[code]; if(i+h>=D.N) return null;
  const a=P.o[i+1], b=P.c[i+h];
  return num(a)&&a>0&&num(b)&&b>0?b/a-1:null;
}
function fwdIdx(D,i,h){ if(i+h>=D.N) return null; const a=num(D.idxo[i+1])&&D.idxo[i+1]>0?D.idxo[i+1]:D.idx[i], b=D.idx[i+h]; return num(a)&&num(b)&&a>0?b/a-1:null; }

/* tương quan hạng Spearman */
function spearman(x,y){
  const n=x.length; if(n<20) return null;
  const rk=a=>{ const o=a.map((v,i)=>[v,i]).sort((p,q)=>p[0]-q[0]), r=new Array(n); let j=0;
    while(j<n){ let k=j; while(k+1<n&&o[k+1][0]===o[j][0]) k++; const m=(j+k)/2; for(let t=j;t<=k;t++) r[o[t][1]]=m; j=k+1; } return r; };
  const a=rk(x), b=rk(y), ma=(n-1)/2; let s=0,sa=0,sb=0; for(let i=0;i<n;i++){ s+=(a[i]-ma)*(b[i]-ma); sa+=(a[i]-ma)**2; sb+=(b[i]-ma)**2; }
  return sa&&sb?s/Math.sqrt(sa*sb):null;
}
/* thống kê một dãy giá trị theo tháng: bình quân, t-thống kê theo số tháng hiệu dụng, tỷ lệ tháng dương */
function stat(arr,h){
  const v=arr.filter(num); if(!v.length) return null;
  const m=mean(v), s=sd(v), ne=Math.max(1,v.length*21/h);
  return {m:r4(m),t:s?Math.round(m/(s/Math.sqrt(ne))*100)/100:null,pos:r4(v.filter(x=>x>0).length/v.length),nd:v.length};
}

/* ---------- so sánh bộ trọng số (dùng khi chỉnh trọng số): chấm lại tổng điểm từ điểm từng nhóm đã lưu, trong khoảng [from, to] ----------
   Trả về: IC bình quân, chênh lệch nhóm Mua + Tích lũy với Giảm tỷ trọng + Bán, nhóm 20% điểm cao nhất, tỷ lệ mã nhãn Mua. */
function evalWeights(D,snaps,W,h,from,to){
  const tot=r=>{ let t=0; for(const k in W) t+=(num(r.cat[k])?r.cat[k]:.5)*W[k]; return t; };
  const ic=[], sp=[], top=[], buy=[], vni=[];
  for(const s of snaps){ if(s.asOf<from||s.asOf>to) continue;
    const R=[]; for(const r of s.rows){ const x=fwd(D,r.code,s.i,h); if(x!=null) R.push([tot(r),x]); }
    if(R.length<30) continue;
    const u=mean(R.map(z=>z[1])), vi=fwdIdx(D,s.i,h);
    ic.push(spearman(R.map(z=>z[0]),R.map(z=>z[1])));
    const g=R.filter(z=>z[0]>=60), b=R.filter(z=>z[0]<45);
    if(g.length&&b.length) sp.push(mean(g.map(z=>z[1]))-mean(b.map(z=>z[1])));
    const srt=R.slice().sort((a,b)=>b[0]-a[0]).slice(0,Math.max(5,Math.floor(R.length/5))); top.push(mean(srt.map(z=>z[1]))-u);
    buy.push(R.filter(z=>z[0]>=70).length/R.length);
    const m=R.filter(z=>z[0]>=70); if(m.length&&vi!=null) vni.push(mean(m.map(z=>z[1]))-COST-vi);
  }
  return {ic:stat(ic,h),spread:stat(sp,h),top:stat(top,h),buyShare:r4(mean(buy)),buyVni:stat(vni,h)};
}
/* ---------- chạy toàn bộ ---------- */
function snapshots(D,opt){
  opt=opt||{};
  const lag=pubLags(D.fspub||{}), SR=series(D), hist={};
  /* phiên cuối mỗi tháng */
  const ends=[]; for(let i=0;i<D.N;i++){ if(i===D.N-1||D.dates[i+1].slice(0,7)!==D.dates[i].slice(0,7)) ends.push(i); }
  const snaps=[];
  for(const i of ends){ if(i<200) continue; const s=scoreAt(D,SR,i,lag,hist); if(s.rows.length>=50) snaps.push({i,...s}); if(opt.onSnap) opt.onSnap(snaps.length,ends.length); }
  return {snaps,lag};
}
function run(D,opt){
  const {snaps,lag}=snapshots(D,opt);
  const cats=WEIGHTS.map(w=>w.k);
  const out={ver:VER,H,cost:COST,liq:LIQ,labels:LABELS,missing:MISSING,lag,cats:WEIGHTS.map(w=>({k:w.k,n:w.n,w:w.w})),
    from:snaps.length?snaps[0].asOf:null,to:null,nDates:0,byLabel:{},spread:{},quint:{},ic:{},icTot:{},byGrp:{},byRegime:{},dist:{},port:null,latest:null};
  /* phân bố nhãn theo thời gian */
  out.dist=snaps.map(s=>{ const c=[0,0,0,0,0]; for(const r of s.rows) c[r.lb]++; return [s.asOf,s.rows.length,...c]; });
  for(const h of H){
    const per=LABELS.map(()=>({ex:[],exI:[],ret:[],hit:[],n:0})), spread=[], q5=[[],[],[],[],[]], icC={}, icT=[], grp={}, reg={up:LABELS.map(()=>[]),down:LABELS.map(()=>[])};
    cats.forEach(k=>icC[k]=[]);
    let used=0, lastD=null;
    for(const s of snaps){
      const R=[]; for(const r of s.rows){ const x=fwd(D,r.code,s.i,h); if(x!=null) R.push([r,x]); }
      if(R.length<30) continue;
      used++; lastD=s.asOf;
      const u=mean(R.map(z=>z[1])), vi=fwdIdx(D,s.i,h);
      const byL=LABELS.map(()=>[]); for(const [r,x] of R) byL[r.lb].push(x-u);
      byL.forEach((a,k)=>{ if(!a.length) return; const m=mean(a); per[k].ex.push(m); per[k].n+=a.length; per[k].hit.push(a.filter(x=>x>0).length/a.length);
        const rawM=mean(R.filter(z=>z[0].lb===k).map(z=>z[1])); per[k].ret.push(rawM-COST); if(vi!=null) per[k].exI.push(rawM-COST-vi);
        if(s.ctx.up!=null) reg[s.ctx.up?"up":"down"][k].push(m); });
      if(byL[0].length&&byL[4].length) spread.push(mean(byL[0])-mean(byL[4]));
      else if((byL[0].length||byL[1].length)&&(byL[3].length||byL[4].length)) spread.push(mean(byL[0].concat(byL[1]))-mean(byL[3].concat(byL[4])));
      const srt=R.slice().sort((a,b)=>a[0].score-b[0].score); for(let k=0;k<5;k++){ const a=srt.slice(Math.floor(k*srt.length/5),Math.floor((k+1)*srt.length/5)); q5[k].push(mean(a.map(z=>z[1]))-u); }
      const y=R.map(z=>z[1]); icT.push(spearman(R.map(z=>z[0].score),y));
      for(const k of cats) icC[k].push(spearman(R.map(z=>z[0].cat[k]),y));
      const G={}; for(const [r,x] of R){ const gk=r.grp==="bank"?"bank":isFin(r.grp)?"fin":r.grp==="re"?"re":"other"; (G[gk]=G[gk]||[]).push([r,x]); }
      for(const gk in G){ const a=G[gk]; if(a.length<15) continue; const o=grp[gk]=grp[gk]||{ic:[],buy:[],sell:[]};
        o.ic.push(spearman(a.map(z=>z[0].score),a.map(z=>z[1])));
        const b=a.filter(z=>z[0].lb<=1), sl=a.filter(z=>z[0].lb>=3); if(b.length) o.buy.push(mean(b.map(z=>z[1]))-u); if(sl.length) o.sell.push(mean(sl.map(z=>z[1]))-u); }
    }
    out.byLabel[h]=per.map((p,k)=>({lb:LABELS[k],n:p.n,ex:stat(p.ex,h),exI:stat(p.exI,h),ret:p.ret.length?r4(mean(p.ret)):null,hit:p.hit.length?r4(mean(p.hit)):null}));
    out.spread[h]=stat(spread,h);
    out.quint[h]=q5.map(a=>stat(a,h));
    out.icTot[h]=stat(icT,h);
    out.ic[h]={}; for(const k of cats) out.ic[h][k]=stat(icC[k],h);
    out.byGrp[h]={}; for(const gk in grp) out.byGrp[h][gk]={ic:stat(grp[gk].ic,h),buy:stat(grp[gk].buy,h),sell:stat(grp[gk].sell,h)};
    out.byRegime[h]={up:reg.up.map(a=>stat(a,h)),down:reg.down.map(a=>stat(a,h))};
    if(h===21){ out.nDates=used; out.to=lastD; }
  }
  /* danh mục giả định: cuối mỗi tháng mua đều các mã nhãn Mua (và riêng nhóm Bán), giữ tới cuối tháng sau; trừ phí theo phần danh mục thay đổi */
  const P={d:[],buy:[1],sell:[1],univ:[1],vni:[1],nb:[]}; let prevB=new Set(), prevS=new Set();
  for(let j=0;j+1<snaps.length;j++){
    const s=snaps[j], h=snaps[j+1].i-s.i, R=[]; for(const r of s.rows){ const x=fwd(D,r.code,s.i,h); if(x!=null) R.push([r,x]); }
    if(R.length<30) continue;
    const B=R.filter(z=>z[0].lb===0), Sl=R.filter(z=>z[0].lb===4), u=mean(R.map(z=>z[1])), vi=fwdIdx(D,s.i,h);
    const turn=(set,prev)=>{ if(!set.size) return 0; let n=0; for(const c of set) if(!prev.has(c)) n++; return n/set.size; };
    const bs=new Set(B.map(z=>z[0].code)), ss=new Set(Sl.map(z=>z[0].code));
    const rb=B.length?mean(B.map(z=>z[1]))-turn(bs,prevB)*COST:0, rs=Sl.length?mean(Sl.map(z=>z[1]))-turn(ss,prevS)*COST:0;
    prevB=bs; prevS=ss;
    const L=P.buy.length-1;
    P.d.push(snaps[j+1].asOf); P.nb.push(B.length);
    P.buy.push(r4(P.buy[L]*(1+rb))); P.sell.push(r4(P.sell[L]*(1+rs))); P.univ.push(r4(P.univ[L]*(1+u))); P.vni.push(r4(P.vni[L]*(1+(vi??0))));
  }
  if(snaps.length) P.d.unshift(snaps[0].asOf);
  out.port=P;
  /* điểm tái dựng ở tháng gần nhất, để trang so với điểm đang hiện (độ khớp của bản tái dựng) */
  const lastS=snaps[snaps.length-1];
  if(lastS) out.latest={asOf:lastS.asOf,s:Object.fromEntries(lastS.rows.map(r=>[r.code,r.score]))};
  return out;
}

const M={VER,H,COST,LIQ,LABELS,MISSING,labelOf,pubLags,series,fundAt,scoreAt,snapshots,evalWeights,run,spearman};
if(isNode) module.exports=M; else root.VSScoreBT=M;
})(typeof window!=="undefined"?window:globalThis);
