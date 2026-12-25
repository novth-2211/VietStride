/* VietStride, Giai đoạn 2D: sức mạnh tương đối (M2), luân chuyển ngành cuối ngày (M4), độ rộng (M5), trạng thái thị trường (M6). Phần tính toán thuần + lệnh chạy.
   CHỈ ĐỂ MÔ TẢ: không đọc, không sửa công thức, trọng số, điểm hay xếp hạng cổ phiếu (app.js, CTX.regime, m6x giữ nguyên).
   Nguyên tắc: số của ngày t chỉ dùng dữ liệu có ngày ≤ t; cắt dữ liệu tại t phải cho cùng kết quả (verify(), tests/market-intel.test.js).
   - Phiên của mã: ngày có bản ghi và không phải ngày tạm ngừng để chuyển sàn. Mọi cửa sổ n phiên đếm theo phiên của mã.
   - Giá điều chỉnh: chỉ dùng tỷ số giá trong cùng một mã, nên lần điều chỉnh sau t (nhân đều một hệ số) không đổi kết quả của ngày t.
   - Lịch sử gồm cả mã đã rời danh mục (a/gone.json). Phân ngành là phân ngành HIỆN TẠI áp cho quá khứ: luôn kèm cảnh báo.
   Ghi: a/mi/now.json (ngày cuối), a/mi/hist.json (chuỗi ngày), a/mi/obs.json (số tính lần đầu cho từng ngày, không sửa lại: để biết hệ thống đã thấy gì vào lúc đó). */
"use strict";
const S=require("./signals.js"), X0=require("./exchange.js");
const num=x=>typeof x==="number"&&isFinite(x), r=(x,d=4)=>num(x)?+x.toFixed(d):null;
const med=a=>{ const s=Float64Array.from(a).sort(), n=s.length; return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):null; };
const RS_N=[5,20,60,120,250], LIQ=1000, MINSEC=5, COV_N=.85, COV_W=.95;
/* ngưỡng M6: đặt trước khi xem kết quả lịch sử, không dò tìm để khớp quá khứ */
const RG={hold:3,volWin:750,volMin:250,stressVol:.9,stressB50:.3};
const EW={drop:-.03,z:-3,downShare:.8,downIx:-.015,volX:2.5,low20:.4};
const RG_NAME={tang:"Tăng",giam:"Giảm","di-ngang":"Đi ngang","cang-thang":"Căng thẳng"};

/* chuỗi theo phiên của mã: k[] vị trí trong D.dates, pos[i] vị trí ngược (−1 nếu không phải phiên của mã); tổng cộng dồn của giá và GTGD */
function own(P){
  if(P._own) return P._own; const N=P.c.length, k=[], pos=new Int32Array(N).fill(-1);
  for(let i=0;i<N;i++) if(num(P.c[i])&&!(P.hal&&P.hal.has(i))){ pos[i]=k.length; k.push(i); }
  const c=k.map(i=>P.c[i]), v=k.map(i=>P.v[i]||0), val=k.map(i=>P.val[i]||0), cc=[0], cv=[0], tr=[0]; for(let j=0;j<k.length;j++){ cc.push(cc[j]+c[j]); cv.push(cv[j]+val[j]); tr.push(tr[j]+(v[j]>0?1:0)); }
  return P._own={k,pos,c,v,val,cc,cv,tr};
}
/* đủ thanh khoản tại phiên j của mã: GTGD bình quân 60 phiên TRƯỚC đó ≥ 1 tỷ đồng (cần ít nhất 20 phiên) */
const liqAt=(O,j)=>{ const a=Math.max(0,j-60); return j-a>=20&&(O.cv[j]-O.cv[a])/(j-a)>=LIQ; };
const ma=(O,j,n)=>j>=n-1?(O.cc[j+1]-O.cc[j+1-n])/n:null;
/* giá đóng cửa so với lớn nhất, nhỏ nhất của n phiên trước (không gồm phiên j) */
function extremes(c,n){ const hi=new Array(c.length).fill(null), lo=hi.slice(), H=[], L=[];
  for(let j=0;j<c.length;j++){ if(j>=n){ hi[j]=c[H[0]]; lo[j]=c[L[0]]; } while(H.length&&c[H[H.length-1]]<=c[j]) H.pop(); H.push(j); while(L.length&&c[L[L.length-1]]>=c[j]) L.pop(); L.push(j); if(H[0]<=j-n) H.shift(); if(L[0]<=j-n) L.shift(); }
  return {hi,lo}; }

/* ---------- M5: độ rộng ---------- */
const BK=["up","dn","fl","n20","a20","n50","a50","n200","a200","nh20","h20","l20","nh250","h250","l250","rec","miss"];
function breadth(D,XF,cur){
  const G=["all","liq","hose","hoseCu"], N=D.N, o={}; for(const g of G){ o[g]={}; for(const k of BK) o[g][k]=new Int32Array(N); }
  const moved=new Set([].concat(...XF.T.map(t=>t.codes)));
  for(const code in D.px){ const P=D.px[code], O=own(P), e20=extremes(O.c,20), e250=extremes(O.c,250), f0=cur[code]; let lastRec=-99;
    for(let i=0;i<N;i++){ const j=O.pos[i], halted=P.hal&&P.hal.has(i);
      if(j<0){ if(!halted&&i-lastRec<=5&&lastRec>=0) for(const g of ["all"]) o[g].miss[i]++; continue; } lastRec=i;          // vắng bản ghi, trong khi 5 phiên trước còn có
      const fl=XF.floorAt(code,D.dates[i],f0), gs=["all"]; if(liqAt(O,j)) gs.push("liq"); if(fl==="HOSE"){ gs.push("hose"); if(!moved.has(code)) gs.push("hoseCu"); }
      const c=O.c[j], M=[ma(O,j,20),ma(O,j,50),ma(O,j,200)], d=j>0&&O.v[j]>0?c/O.c[j-1]-1:null;
      for(const g of gs){ const q=o[g]; q.rec[i]++; if(d!=null) q[d>1e-5?"up":d<-1e-5?"dn":"fl"][i]++;
        if(M[0]!=null){ q.n20[i]++; if(c>M[0]) q.a20[i]++; } if(M[1]!=null){ q.n50[i]++; if(c>M[1]) q.a50[i]++; } if(M[2]!=null){ q.n200[i]++; if(c>M[2]) q.a200[i]++; }
        if(e20.hi[j]!=null){ q.nh20[i]++; if(c>e20.hi[j]) q.h20[i]++; if(c<e20.lo[j]) q.l20[i]++; } if(e250.hi[j]!=null){ q.nh250[i]++; if(c>e250.hi[j]) q.h250[i]++; if(c<e250.lo[j]) q.l250[i]++; } } } }
  o.cov=D.dates.map((_,i)=>{ const q=o.all, n=q.rec[i]+q.miss[i]; return n?r(q.rec[i]/n):null; });
  for(const g of G) for(const [k,a,n] of [["p20","a20","n20"],["p50","a50","n50"],["p200","a200","n200"],["ph20","h20","nh20"],["pl20","l20","nh20"],["ph250","h250","nh250"],["pl250","l250","nh250"]]) o[g][k]=D.dates.map((_,i)=>o.cov[i]>=COV_N&&o[g][n][i]>=30?r(o[g][a][i]/o[g][n][i]):null);
  for(const g of ["all","liq","hose","hoseCu"]){ let s=0; o[g].ad=D.dates.map((_,i)=>s+=o[g].up[i]-o[g].dn[i]); }
  return o;
}

/* vì sao mẫu số của độ rộng chỉ có chừng đó mã: từ mọi mã còn niêm yết, loại dần. low: có đủ lịch sử nhưng GTGD bình quân dưới 1 tỷ; halLiq: đang ngừng để chuyển sàn nhưng đủ thanh khoản */
function eligible(D,i){ const o={listed:0,halted:0,halLiq:0,noRec:0,young:0,low:0,liq:0,short20:0,zero60:0}; for(const c in D.cur){ o.listed++; const P=D.px[c]; if(!P){ o.noRec++; continue; } const O=own(P), j=O.pos[i]; if(P.hal&&P.hal.has(i)){ o.halted++; let q=O.k.length-1; while(q>=0&&O.k[q]>i) q--; if(q>=0&&liqAt(O,q)) o.halLiq++; continue; } if(j<0){ o.noRec++; continue; }
    if(j<20){ o.young++; continue; } if(!liqAt(O,j)){ o.low++; const a=Math.max(0,j-60); if((O.tr[j]-O.tr[a])/(j-a)<.5) o.zero60++; continue; } o.liq++; } return o; }

/* ---------- M6: trạng thái thị trường ---------- */
function regime(D,B){
  const ix=[], N=D.N; for(let i=0;i<N;i++) if(num(D.idx[i])) ix.push(i); const c=ix.map(i=>D.idx[i]), cc=[0]; c.forEach((x,j)=>cc.push(cc[j]+x)); const M=(j,n)=>j>=n-1?(cc[j+1]-cc[j+1-n])/n:null;
  const R=c.map((x,j)=>j?x/c[j-1]-1:null), sd=(a,b)=>{ let s=0,q=0,n=0; for(let k=Math.max(1,a);k<b;k++){ s+=R[k]; q+=R[k]*R[k]; n++; } return n>1?Math.sqrt(Math.max(0,(q-s*s/n)/(n-1))):null; };
  const vol=c.map((_,j)=>j>=20?sd(j-19,j+1):null), out=[]; let cur=null, cand=null, cnt=0;
  /* thanh khoản 20 phiên so với 60 phiên trước đó, cùng một tập mã (đủ 80 phiên) */
  const L20=new Float64Array(N), L60=new Float64Array(N); for(const code in D.px){ const O=own(D.px[code]); for(let j=79;j<O.k.length;j++){ const i=O.k[j]; L20[i]+=(O.cv[j+1]-O.cv[j-19])/20; L60[i]+=(O.cv[j-19]-O.cv[j-79])/60; } }
  ix.forEach((i,j)=>{ const m50=M(j,50), m200=M(j,200), b50=B.liq.p50[i], h=[]; for(let k=Math.max(20,j-RG.volWin+1);k<=j;k++) h.push(vol[k]);
    const vp=vol[j]!=null&&h.length>=RG.volMin?h.filter(x=>x<=vol[j]).length/h.length:null, lr=L60[i]>0?L20[i]/L60[i]:null; let raw=null;
    if(m200!=null&&b50!=null&&vp!=null) raw=vp>=RG.stressVol&&(c[j]<m50||b50<RG.stressB50)?"cang-thang":c[j]>m200&&m50>m200&&b50>=.5?"tang":c[j]<m200&&m50<m200&&b50<.5?"giam":"di-ngang";
    if(raw==null){ cand=null; cnt=0; cur=null; } else { if(raw===cand) cnt++; else { cand=raw; cnt=1; } if(cnt>=RG.hold) cur=raw; }
    /* cảnh báo sớm: xét riêng từng phiên t bằng số CUỐI NGÀY (giá đóng cửa), không chờ 3 phiên, không đổi nhãn xác nhận. Không chạy trong giờ giao dịch: chỉ có sau lần cập nhật cuối ngày */
    const w=[], v60=j>=61?sd(j-60,j):null, v5=j>=65?sd(j-4,j+1):null, tr=B.all.up[i]+B.all.dn[i]+B.all.fl[i], ds=B.cov[i]>=COV_N&&tr?B.all.dn[i]/tr:null;
    if(R[j]!=null&&(R[j]<=EW.drop||(v60&&R[j]/v60<=EW.z))) w.push("roi-manh"); if(ds!=null&&ds>=EW.downShare&&R[j]<=EW.downIx) w.push("ban-dien-rong");
    if(v5&&v60&&v5/v60>=EW.volX) w.push("bien-dong-tang-vot"); if(B.liq.pl20[i]!=null&&B.liq.pl20[i]>=EW.low20) w.push("day-moi-lan-rong");
    out[i]={raw,rg:cur,k:raw&&raw!==cur?cnt:0,w,c:r(c[j],2),a200:m200?r(c[j]/m200-1):null,a50:m200?r(m50/m200-1):null,b50,vol:vol[j]!=null?r(vol[j]*Math.sqrt(250)):null,vp:r(vp,3),lr:r(lr,3),ret:r(R[j],5)}; });
  return out;
}

/* ---------- M2: sức mạnh tương đối ---------- */
function relStrength(D,i,cur){
  const o={}, memo={}, codes=Object.keys(D.px), secMed=(s,a,b,x)=>{ const q=s+"|"+a+"|"+b; let L=memo[q]; if(!L){ L=memo[q]=[]; for(const c of D.sectors[s]||[]){ const O=own(D.px[c]), ja=O.pos[a], jb=O.pos[b]; if(ja>=0&&jb>=0&&liqAt(O,jb)) L.push([c,O.c[jb]/O.c[ja]-1]); } } const v=L.filter(y=>y[0]!==x).map(y=>y[1]); return v.length>=MINSEC?med(v):null; };
  for(const c of codes){ const O=own(D.px[c]), j=O.pos[i]; if(j<0||!cur[c]) continue; const s=(D.info[c]||{}).i, e={liq:liqAt(O,j),ix:[],sec:[],pr:[]};
    for(const n of RS_N){ const a=j-n; if(a<0){ e.ix.push(null); e.sec.push(null); e.pr.push(null); continue; } const i0=O.k[a], q=O.c[j]/O.c[a], b=num(D.idx[i0])&&num(D.idx[i])?D.idx[i]/D.idx[i0]:null, m=s?secMed(s,i0,i,c):null, few=(O.tr[j+1]-O.tr[a+1])<n*.5;
      e.ix.push(few||b==null?null:r(q/b-1)); e.sec.push(few||m==null?null:r(q/(1+m)-1)); e.pr.push(null); }
    o[c]=e; }
  RS_N.forEach((_,k)=>{ const L=Object.values(o).filter(e=>e.liq&&e.ix[k]!=null), s=L.map(e=>e.ix[k]).sort((a,b)=>a-b); if(s.length<30) return; for(const e of L){ let lo=0,hi=s.length; while(lo<hi){ const m=(lo+hi)>>1; if(s[m]<e.ix[k]) lo=m+1; else hi=m; } let up=lo; while(up<s.length&&s[up]===e.ix[k]) up++; e.pr[k]=Math.round((lo+up-1)/2/(s.length-1)*100); } });
  return o;
}

/* ---------- M4: ngành, cuối ngày ---------- */
const NOSEC="Chưa phân ngành";
function shares(D){ const o={}, tot=new Float64Array(D.N); for(const c in D.px){ const s=(D.info[c]||{}).i||NOSEC, q=o[s]=o[s]||new Float64Array(D.N), P=D.px[c]; for(let i=0;i<D.N;i++) if(num(P.val[i])){ q[i]+=P.val[i]; tot[i]+=P.val[i]; } } return {o,tot}; }
function strength(D,s,i,n){ const L=[]; for(const c of D.sectors[s]||[]){ const O=own(D.px[c]), j=O.pos[i]; if(j<n||!liqAt(O,j)) continue; const a=O.k[j-n]; if(num(D.idx[a])&&num(D.idx[i])) L.push(O.c[j]/O.c[j-n]-D.idx[i]/D.idx[a]); } return {v:L.length>=MINSEC?med(L):null,n:L.length}; }
function sectorsAt(D,SH,i,trail=13){
  const out=[], sum=(q,a,b)=>{ let t=0; for(let k=Math.max(0,a);k<b;k++) t+=q[k]; return t; }, T5=sum(SH.tot,i-4,i+1), T60=sum(SH.tot,i-64,i-4);
  for(const s of Object.keys(SH.o).sort()){ const q=SH.o[s], e={s,sh:SH.tot[i]?r(q[i]/SH.tot[i],5):null,s5:T5?r(sum(q,i-4,i+1)/T5,5):null,s60:i>=64&&T60?r(sum(q,i-64,i-4)/T60,5):null}; e.chg=e.s60?r(e.s5/e.s60,3):null;
    let lack=0, base=0; for(const c of D.sectors[s]||[]){ const P=D.px[c]; const O=own(P); let a=0; for(let k=Math.max(0,i-60);k<i;k++) a+=P.val[k]||0; base+=a; if(!num(P.c[i])&&num(P.c[i-1])&&!(P.hal&&P.hal.has(i))) lack+=a; }
    if(s!==NOSEC&&base&&lack/base>1-COV_W){ e.lack=r(lack/base,3); e.sh=e.s5=e.chg=null; out.push(e); continue; }                 // thiếu dữ liệu mã lớn: không tính ngành này
    if(s!==NOSEC){ const a=strength(D,s,i,60), b=i>=5?strength(D,s,i-5,60):null, w5=strength(D,s,i,5); e.n=a.n; e.r5=r(w5.v); if(a.v!=null&&b&&b.v!=null){ e.x=r(a.v); e.y=r(a.v-b.v); e.q=e.x>=0?(e.y>=0?"dan-dat":"suy-yeu"):(e.y>=0?"cai-thien":"tut-lai"); }
      const rot=i>65?S.rotAt(D,s,i):null; if(rot) e.rot=rot.dir;                                                                       // tín hiệu luân chuyển sẵn có, không tạo tín hiệu thứ hai
      if(trail) e.tr=Array.from({length:trail},(_,k)=>i-5*(trail-1-k)).map(d=>{ const u=d>=5?strength(D,s,d,60):null, z=d>=5?strength(D,s,d-5,60):null; return u&&z&&u.v!=null&&z.v!=null?[r(u.v),r(u.v-z.v)]:null; }); }
    out.push(e); }
  return out;
}
/* dựng D từ kho; cut: chỉ giữ ngày ≤ cut */
function load(raw,cut){
  const f=q=>!cut?q:{t:q.t.filter(d=>d<=cut),s:q.s}, ix=raw.ix.VNINDEX, ix2=!cut?ix:{t:ix.t.filter(d=>d<=cut),c:ix.c,o:ix.o};
  const D=S.build({shards:[...raw.shards,...(raw.gone?[{t:raw.gone.t,s:Object.fromEntries(Object.entries(raw.gone.s).map(([c,x])=>[c,Object.assign({h:x.c,l:x.c},x)]))}]:[])].map(f),uni:raw.uni,ix:{VNINDEX:ix2},xf:raw.xf}); D.cur={}; for(const s of raw.uni.stocks) D.cur[s.c]=s.f; if(raw.gone) for(const c in raw.gone.f) if(!D.cur[c]&&D.px[c]) D.goneSet=(D.goneSet||new Set()).add(c);
  D.floorCur=Object.assign({},raw.gone?raw.gone.f:{},D.cur);
  /* mã không còn trong danh mục: lấy phân ngành từ sổ phân ngành (a/mi/sec.json, gone.js), trước đây để trống */
  if(raw.sec) for(const c in D.px){ if(D.info[c]) continue; const L=raw.sec.c[c], s=L&&raw.sec.n[L[L.length-1][1]]; if(s){ D.info[c]={i:s}; (D.sectors[s]=D.sectors[s]||[]).push(c); } }
  return D;
}
/* cắt dữ liệu tại từng ngày t rồi so với kết quả tính trên toàn bộ dữ liệu tại chính ngày t. Trả danh sách sai khác */
function verify(raw,D,B,R,days,XF){
  const bad=[]; let n=0; const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b), SH=shares(D);
  for(const t of days){ const i=D.di[t], C=load(raw,t), b=breadth(C,XF,C.floorCur), g=regime(C,b); if(i==null||C.di[t]!==i){ bad.push([t,"ngày"]); continue; }
    for(const k of ["all","liq","hose","hoseCu"]) for(const f of Object.keys(B[k])){ n++; if(!eq(B[k][f][i],b[k][f][i])) bad.push([t,"M5 "+k+"."+f,B[k][f][i],b[k][f][i]]); }
    n++; if(!eq(R[i],g[i])) bad.push([t,"M6",R[i],g[i]]);
    const a1=relStrength(D,i,D.floorCur), a2=relStrength(C,i,C.floorCur); for(const c in a1){ n++; if(!eq(a1[c],a2[c])) bad.push([t,"M2 "+c,a1[c],a2[c]]); }
    const s1=sectorsAt(D,SH,i,3), s2=sectorsAt(C,shares(C),i,3); s1.forEach((x,k)=>{ n++; if(!eq(x,s2[k])) bad.push([t,"M4 "+x.s,x,s2[k]]); }); }
  return {n,bad};
}
module.exports={RS_N,LIQ,RG,EW,RG_NAME,NOSEC,own,liqAt,eligible,extremes,breadth,regime,relStrength,shares,strength,sectorsAt,load,verify};

if(require.main===module){
  const fs=require("fs"), path=require("path"), DIR=process.env.DATA_DIR||path.join(__dirname,"data"), A=path.join(DIR,"a"), J=f=>JSON.parse(fs.readFileSync(f,"utf8").replace(/^\uFEFF/,"")), rd=p=>J(path.join(A,p)), has=p=>fs.existsSync(path.join(A,p)), t0=Date.now();
  const man=rd("manifest.json"), uni=J(path.join(DIR,"universe.json")), XF=X0.create({transfers:X0.T},has("floor.json")?rd("floor.json"):{h:X0.H});
  const raw={shards:Object.keys(man.files).filter(f=>/^p\//.test(f)&&has(f)).map(rd),gone:has("gone.json")?rd("gone.json"):null,sec:has("mi/sec.json")?rd("mi/sec.json"):null,uni,ix:rd("ix.json"),xf:XF};
  const D=load(raw), B=breadth(D,XF,D.floorCur), R=regime(D,B), i=D.N-1, d=D.dates[i], at=new Date(), vn=new Date(+at+7*36e5).toISOString(), SH=shares(D), sec=sectorsAt(D,SH,i), rs=relStrength(D,i,D.cur);
  const prelim=vn.slice(0,10)===d&&vn.slice(11,16)<"21:00", wr=(p,o)=>{ const f=path.join(A,p); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,JSON.stringify(o)); man.files[p]=fs.statSync(f).size; };
  const warnSec="Lịch sử ngành dùng phân ngành hiện tại, không phải phân ngành tại thời điểm đó.", ats=at.toISOString().slice(0,16).replace("T"," ")+"Z", g={}; for(const k of ["all","liq","hose","hoseCu"]) g[k]=Object.fromEntries([...BK,"p20","p50","p200","ph20","pl20","ph250","pl250"].map(f=>[f,B[k][f][i]]));
  const rsN={}; for(const c in rs){ const e=rs[c]; if(e.ix.some(x=>x!=null)) rsN[c]=[e.ix,e.sec,e.pr,e.liq?1:0]; }
  wr("mi/now.json",{v:1,d,at:ats,prelim,cov:B.cov[i],gone:D.goneSet?D.goneSet.size:0,breadth:g,elig:eligible(D,i),alertBasis:"cuoi-ngay",regime:R[i]||null,sectors:sec,rsN:RS_N,rs:rsN,rules:{RG,EW,LIQ,MINSEC},warn:warnSec});
  const names=Object.keys(SH.o).sort(), pick=k=>Object.fromEntries(["up","dn","fl","p20","p50","p200","h20","l20","h250","l250","ad","rec"].map(f=>[f,Array.from(B[k][f])]));
  wr("mi/hist.json",{v:1,at:ats,t:D.dates,cov:B.cov,g:{all:pick("all"),liq:pick("liq"),hoseCu:pick("hoseCu")},rg:R.length?D.dates.map((_,k)=>R[k]?R[k].rg:null):[],w:Object.fromEntries(D.dates.map((q,k)=>[q,R[k]?R[k].w:[]]).filter(x=>x[1].length)),vp:D.dates.map((_,k)=>R[k]?R[k].vp:null),lr:D.dates.map((_,k)=>R[k]?R[k].lr:null),ix:D.idx.map(x=>r(x,2)),sec:names,sh:names.map(s=>D.dates.map((_,k)=>SH.tot[k]?r(SH.o[s][k]/SH.tot[k],4):null)),warn:warnSec,gone:D.goneSet?D.goneSet.size:0});
  const obs=has("mi/obs.json")?rd("mi/obs.json"):{v:1,note:"Số tính lần đầu cho từng ngày, không sửa lại khi nguồn bổ sung sau. prelim: tính trước 21:00 cùng ngày.",d:{}}; if(!obs.d[d]) obs.d[d]={at:ats,prelim,up:g.all.up,dn:g.all.dn,fl:g.all.fl,p20:g.liq.p20,p50:g.liq.p50,p200:g.liq.p200,rg:R[i]&&R[i].rg,raw:R[i]&&R[i].raw,w:R[i]?R[i].w:[],sh:Object.fromEntries(sec.map(x=>[x.s,x.sh]))}; wr("mi/obs.json",obs);
  if(process.env.VERIFY){ const T=[]; for(let k=300;k<D.N;k+=Math.floor((D.N-300)/(+process.env.VERIFY))) T.push(D.dates[k]); if(!T.includes(d)) T.push(d); const q=verify(raw,D,B,R,T,XF); console.log(`Cắt dữ liệu tại ${T.length} ngày (${T.join(", ")}): so ${q.n} giá trị, sai khác ${q.bad.length}`); for(const b of q.bad.slice(0,10)) console.log("  "+JSON.stringify(b)); if(q.bad.length) process.exitCode=1; }
  (man.status=man.status||{}).mi="ok: "+ats; fs.writeFileSync(path.join(A,"manifest.json"),JSON.stringify(man));
  for(let k=Math.max(0,i-3);k<=i;k++) console.log("MAU-SO "+D.dates[k]+" "+JSON.stringify(eligible(D,k))+" đáy 20 phiên: "+B.liq.l20[k]+"/"+B.liq.nh20[k]+" mã đủ thanh khoản, "+B.all.l20[k]+"/"+B.all.nh20[k]+" mọi mã");
  const cnt={}; R.forEach(x=>{ if(x&&x.rg) cnt[x.rg]=(cnt[x.rg]||0)+1; }); const nw=R.filter(x=>x&&x.w.length).length;
  console.log(`Thị trường ${d}${prelim?" (sơ bộ)":""}: ${Object.keys(D.px).length} mã trong lịch sử (${D.goneSet?D.goneSet.size:0} đã rời danh mục), độ phủ ${B.cov[i]}; tăng ${g.all.up}, giảm ${g.all.dn}; trên MA20/50/200 ${g.liq.p20}/${g.liq.p50}/${g.liq.p200}; trạng thái ${R[i]&&R[i].rg} (thô ${R[i]&&R[i].raw}), cảnh báo sớm [${R[i]?R[i].w:""}]`);
  console.log(`Trạng thái theo phiên: ${JSON.stringify(cnt)}; ${nw} phiên có cảnh báo sớm; độ phủ thấp nhất ${Math.min(...B.cov.slice(6))}; RS ${Object.keys(rsN).length} mã; ${sec.length} nhóm ngành, tổng tỷ trọng ${r(sec.reduce((p,x)=>p+(x.sh||0),0),4)}; tệp ${["now","hist","obs"].map(k=>k+" "+Math.round(man.files["mi/"+k+".json"]/1024)+" KB").join(", ")}; ${Math.round((Date.now()-t0)/1000)} giây`);
}
