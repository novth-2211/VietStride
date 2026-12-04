/* VietStride: kiểm định bộ tín hiệu sớm (giai đoạn 6). Phần tính toán thuần, không đụng tới trang.
   Nguyên tắc:
   - Chạy lại (replay) signals.detect cho từng phiên quá khứ, chỉ với dữ liệu có tại phiên đó. Mỗi tín hiệu chỉ tính một lần,
     ở phiên đầu tiên nó được phát hiện.
   - Vào lệnh giả định ở GIÁ MỞ CỬA PHIÊN KẾ TIẾP sau phiên phát hiện; đo đến giá đóng cửa sau 1, 5, 20, 60 phiên kể từ phiên phát hiện.
     Thiếu giá (mã ngừng giao dịch) thì bỏ mẫu, không tự điền.
   - Chuẩn so sánh: VN-Index cùng khoảng, và chỉ số ngành tự tính = bình quân lợi nhuận các mã cùng ngành có GTGD ≥ 1 tỷ/phiên
     (bình quân đều, vì kho không có số cổ phiếu lưu hành theo thời gian nên không tính được vốn hóa tại từng ngày mà không dùng số hiện tại).
   - Trừ phí: tín hiệu tích cực = mua rồi bán (2 × phí + thuế bán); tín hiệu tiêu cực = bán sớm để tránh (phí + thuế bán).
   - Kết quả theo hướng = hướng × (lợi nhuận − chuẩn) − phí. Cảnh báo sai = kết quả ≤ 0.
   - Tỷ lệ đúng chỉ kèm khoảng tin cậy 95% (Wilson) khi nhóm có từ MIN_N mẫu; điểm tín hiệu không được đổi thành xác suất khi chưa đủ mẫu.
   Trình duyệt dùng qua window.VSBacktest (cần model.js, signals.js); Node dùng qua require("./backtest.js"). */
(function(root){
"use strict";
const isNode=typeof module==="object"&&module.exports;
const VM=isNode?require("./model.js"):root.VSModel, S=isNode?require("./signals.js"):root.VSSignals;
const {num,median}=VM;

const H=[1,5,20,60];
const COST={fee:.0015,tax:.001};
const MIN_N=100;
const LIQ=1000;
const BUCKETS=[[0,50,"dưới 50"],[50,70,"50–69"],[70,101,"từ 70"]];

/* ---------- chạy lại ----------
   Trả về các dòng gọn: [id, loại, mã hoặc tên ngành, mã trong nhóm (null nếu là mã), ngày sự kiện, ngày phát hiện, hướng, điểm, mức đã phản ánh] */
function replay(D,i0,i1,seen,onDay){
  const out=[]; seen=seen||new Set();
  for(let i=i0;i<=i1;i++){
    const res=S.detect(D,{iNow:i,look:1});
    for(const s of res.signals){
      if(seen.has(s.id)) continue; seen.add(s.id);
      out.push([s.id,s.t,s.code||s.g,s.code?null:(s.codes||[]),s.d,D.dates[i],s.dir,s.sc,s.p&&s.p.cls||null]);
    }
    if(onDay) onDay(i,out.length);
  }
  return out;
}

/* ---------- đo kết quả ---------- */
const mean=(a,s,e)=>{ let t=0,k=0; for(let i=Math.max(0,s);i<e;i++) if(num(a[i])){ t+=a[i]; k++; } return k?t/k:null; };
function liquidAt(P,i){ const m=mean(P.val,i-60,i); return m!=null&&m>=LIQ; }
function retOC(P,e,x){ const o=P.o[e], c=P.c[x]; return num(o)&&o>0&&num(c)&&P.raw[x]!=null?c/o-1:null; }
function makeBench(D){
  const memo={};
  // tổng và số mã của lợi nhuận ngành trong khoảng [mở cửa e, đóng cửa x], chỉ mã đủ thanh khoản tại phiên phát hiện e-1
  const sec=(name,e,x)=>{ const k=name+"|"+e+"|"+x; if(memo[k]) return memo[k]; let s=0,n=0;
    for(const c of D.sectors[name]||[]){ const P=D.px[c]; if(!liquidAt(P,e)) continue; const r=retOC(P,e,x); if(r!=null){ s+=r; n++; } }
    return memo[k]={s,n}; };
  return {
    vni:(e,x)=>num(D.idxo[e])&&D.idxo[e]>0&&num(D.idx[x])?D.idx[x]/D.idxo[e]-1:null,
    sector:(code,e,x,r)=>{ const nm=(D.info[code]||{}).i; if(!nm) return null; const b=sec(nm,e,x), s=b.s-(r!=null&&liquidAt(D.px[code],e)?r:0), n=b.n-(r!=null&&liquidAt(D.px[code],e)?1:0); return n>=3?s/n:null; },
    basket:(codes,e,x)=>{ let s=0,n=0; for(const c of codes){ const P=D.px[c]; if(!P||!liquidAt(P,e)) continue; const r=retOC(P,e,x); if(r!=null){ s+=r; n++; } } return n>=3?s/n:null; }
  };
}
/* rows: dòng của replay (hoặc sổ thời gian thực đã đổi về cùng dạng). Trả về từng mẫu: {row, h, r, exS, exI, net, netI} */
function outcomes(D,rows,cost){
  cost=cost||COST; const B=makeBench(D), out=[];
  for(const w of rows){
    const iDet=D.di[w[5]]; if(iDet==null) continue;
    const dir=w[6], e=iDet+1; if(!dir||e>=D.N) continue;
    const c=dir>0?2*cost.fee+cost.tax:cost.fee+cost.tax;
    for(const h of H){
      const x=iDet+h; if(x>=D.N) continue;                       // chưa đủ phiên để đo
      let r,bs;
      if(w[3]==null){ const P=D.px[w[2]]; if(!P) continue; r=retOC(P,e,x); if(r==null) continue; bs=B.sector(w[2],e,x,r); }
      else { r=B.basket(w[3],e,x); if(r==null) continue; bs=null; }
      const bi=B.vni(e,x), exI=bi!=null?r-bi:null, exS=bs!=null?r-bs:exI;
      if(exS==null) continue;
      out.push({w,h,r,exS,exI,net:dir*exS-c,netI:exI!=null?dir*exI-c:null});
    }
  }
  return out;
}
function wilson(k,n){ if(!n) return null; const z=1.96, p=k/n, d=1+z*z/n, m=(p+z*z/(2*n))/d, h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d; return [m-h,m+h]; }
function stat(list){
  const n=list.length; if(!n) return {n:0};
  const net=list.map(o=>o.net), netI=list.map(o=>o.netI).filter(num), hit=net.filter(x=>x>0).length;
  const days=new Set(list.map(o=>o.w[5])).size, r4=x=>x==null?null:Math.round(x*1e4)/1e4;
  return {n,days,hit:r4(hit/n),fa:r4(1-hit/n),ci:n>=MIN_N?wilson(hit,n).map(r4):null,
    mean:r4(net.reduce((p,x)=>p+x,0)/n),med:r4(median(net)),meanI:netI.length?r4(netI.reduce((p,x)=>p+x,0)/netI.length):null,
    raw:r4(median(list.map(o=>o.r)))};
}
/* gom theo khóa: {khóa:{h1:stat,h5:...}} */
function group(outs,keyOf){
  const g={};
  for(const o of outs){ const k=keyOf(o); if(k==null) continue; ((g[k]=g[k]||{})[o.h]=g[k][o.h]||[]).push(o); }
  const res={}; for(const k in g){ res[k]={}; for(const h of H) res[k]["h"+h]=stat(g[k][h]||[]); }
  return res;
}
const bucketOf=sc=>{ const b=BUCKETS.find(b=>sc>=b[0]&&sc<b[1]); return b?b[2]:null; };
function summarize(outs){
  return {
    all:group(outs,()=> "all"),
    type:group(outs,o=>o.w[1]+"|"+o.w[6]),
    score:group(outs,o=>o.w[1]+"|"+bucketOf(o.w[7])),
    priced:group(outs,o=>o.w[8]?o.w[1]+"|"+o.w[8]:null),
    pricedAll:group(outs,o=>o.w[8]||null)
  };
}
/* sổ thời gian thực (data/a/sig, bỏ dòng bf=1 là dòng tính lại): phiên phát hiện = phiên cuối cùng không muộn hơn ngày giờ Việt Nam của "at" */
function liveRows(D,book){
  const out=[];
  for(const s of book){
    if(s.bf||!s.at) continue;
    const vn=new Date(Date.parse(s.at.replace(" ","T").replace("Z",":00Z"))+7*3600e3).toISOString().slice(0,10);
    let lo=0,hi=D.N-1,i=-1; while(lo<=hi){ const m=(lo+hi)>>1; if(D.dates[m]<=vn){ i=m; lo=m+1; } else hi=m-1; }
    if(i<0) continue;
    out.push([s.id,s.t,s.code||s.g,s.code?null:(s.codes||[]),s.d,D.dates[i],s.dir,s.sc,s.p&&s.p.cls||null]);
  }
  return out;
}

const B={H,COST,MIN_N,BUCKETS,replay,outcomes,summarize,stat,wilson,liveRows,bucketOf};
if(isNode) module.exports=B; else root.VSBacktest=B;
})(typeof globalThis!=="undefined"?globalThis:this);
