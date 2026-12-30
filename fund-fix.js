/* Chỉnh chỉ số tài chính trước khi xuất bản (chạy sau archive.ps1, trước dq.js). Không đổi công thức chấm điểm.
   1. Bỏ số cũ: ratios/latest trả giá trị gần nhất CÓ dữ liệu của từng chỉ tiêu; chỉ tiêu có kỳ cũ hơn EPS mới nhất của mã thì bỏ, ghi kỳ vào fu.old.
   2. Số cổ phiếu: EPS và BVPS của nguồn chia cho số cổ phiếu cuối quý, còn giá đã giảm theo tỷ lệ chia. Khi số cổ phiếu hiện tại
      (vốn hóa / giá cùng ngày) nhiều hơn quá 2%, quy đổi:
        EPS  = lợi nhuận 4 quý / số cổ phiếu hiện tại
        BVPS = (vốn chủ + tiền thu từ quyền mua) / (cổ phiếu cuối quý + cổ phiếu thưởng, cổ tức cổ phiếu, quyền mua)
      Cổ phiếu tăng thêm mà không thấy sự kiện (phát hành riêng lẻ, ESOP): chỉ quy đổi EPS, giữ BVPS vì không biết số tiền thu về.
      Tăng quá 2 lần mà không có sự kiện chứng minh: không sửa, chỉ ghi fu.sc.q để kiểm tay. Số cổ phiếu hiện tại ít hơn: không sửa.
   Dữ liệu vào: fu.d (kỳ của từng chỉ tiêu, do fetch-data.ps1 ghi). Không còn fu.d nghĩa là đã xử lý, chạy lại không đổi gì. */
"use strict";
const fs=require("fs"), path=require("path");
const num=x=>typeof x==="number"&&isFinite(x), r5=x=>+x.toPrecision(5);
const STALE=["npg","npg3","npgq","payout","rg","rg3","cfor","roe","de","ncash","nm","gm"];
const TYPES=new Set(["STOCKDIV","KINDDIV","ISSUE","CONVERT"]);
const back=(iso,n)=>new Date(Date.parse(iso)-n*864e5).toISOString().slice(0,10);

function dropStale(fu){
  const d=fu.d||{}, base=d.eps; if(!base) return 0; const old={};
  for(const k of STALE) if(k in fu&&d[k]&&d[k]<base){ old[k]=d[k]; delete fu[k]; }
  const n=Object.keys(old).length; if(n){ fu.old=old; if(old.roe) fu.fsDate=base; } return n;
}
/* sự kiện → {n: số cổ phiếu, cash: tiền thu, ex}; Ne: số cổ phiếu cuối quý */
function toEv(e,Ne){
  if(!TYPES.has(e[2])||!e[9]) return null;
  const n=num(e[7])&&e[7]>0?e[7]:num(e[5])&&e[5]>0?e[5]/100*Ne:0; if(!n) return null;
  const m=/giá\s*([\d.,]+)\s*đ/.exec(e[4]||""), p=e[2]==="ISSUE"&&m?+m[1].replace(/[.,]/g,""):0;
  return {n,cash:n*p,ex:e[9],t:e[2],noPrice:e[2]==="CONVERT"||(e[2]==="ISSUE"&&!p)};
}
function subset(L,target,tol){
  let best=null; const m=Math.min(L.length,10);
  for(let b=1;b<1<<m;b++){ const S=L.slice(0,m).filter((_,i)=>b>>i&1), s=S.reduce((a,e)=>a+e.n,0), gap=Math.abs(target-s); if(s<=target+tol&&(!best||gap<best.gap)) best={S,s,gap}; }
  return best;
}
/* px: giá (đồng) cùng ngày với vốn hóa, đã điều chỉnh tới phiên cuối; last: phiên cuối.
   noisy: UPCoM khi chưa có giá tham chiếu phiên sau. Nguồn tính vốn hóa UPCoM theo giá bình quân, bảng giá chỉ có giá đóng cửa, nên số cổ phiếu suy ra lệch vài phần trăm:
   nới sai số khi khớp với sự kiện rồi dùng đúng số lượng của sự kiện; không có sự kiện thì chỉ sửa khi tăng từ 10%. */
function fixShares(fu,px,evs,last,noisy){
  const fd=(fu.d&&fu.d.eps)||fu.fsDate; if(!fd||!(px>0)||!(fu.mcap>0)||!num(fu.np)||!fu.eps) return null;
  let N=fu.mcap/px; const Ne=fu.np/fu.eps, add=N-Ne; if(!(Ne>0)||N/Ne<=1.02) return null;
  const all=(evs||[]).map(e=>toEv(e,Ne)).filter(e=>e&&e.ex<=last).sort((a,b)=>a.ex<b.ex?1:-1), tol=N*(noisy?.08:.01);
  let hit=subset(all.filter(e=>e.ex>fd),add,tol);
  if(!hit||hit.gap>tol){ const h2=subset(all.filter(e=>e.ex>back(fd,300)),add,tol); if(h2&&h2.gap<=tol) hit=h2; }   // chốt quyền trước cuối quý nhưng cổ phiếu ghi nhận sau: chỉ nhận khi khớp đủ số lượng
  if(noisy){ if(hit&&hit.gap<=tol){ N=Ne+hit.s; hit.gap=0; } else if(N/Ne<1.1) return null; }
  if(N/Ne<=1.02) return null;
  const k=N/Ne, rest=hit?hit.gap/N:1;
  if(k>2&&rest>.2) return fu.sc={k:r5(k),q:1};
  const sc=fu.sc={k:r5(k),eps:fu.eps}; fu.eps=r5(fu.np/N);
  if(hit&&!hit.S.some(e=>e.noPrice)&&fu.bvps>0&&fu.pb>0){
    const Eq=fu.bvps*Ne, Ep=fu.mcap/fu.pb, cash=hit.S.reduce((a,e)=>a+e.cash,0);   // Ep: vốn chủ nguồn dùng cho P/B, có mã đã cộng tiền quyền mua hoặc trừ cổ tức tiền
    const E=Ep+(cash>0&&Ep<=Eq*1.01?cash:0);
    sc.bvps=fu.bvps; fu.bvps=r5(E/(Ne+hit.s));
  }
  if(rest>.01) sc.p=1;   // còn phần cổ phiếu tăng thêm chưa rõ nguồn
  return sc;
}
/* giá (đồng) cùng ngày với vốn hóa, đã trừ quyền tới phiên cuối. Phiên cuối ngay sau ngày tính vốn hóa: dùng giá tham chiếu của phiên cuối (UPCoM là giá bình quân
   phiên trước, đúng giá nguồn dùng); còn lại dùng giá đóng cửa. Cộng lại cổ tức tiền chốt sau ngày tính vốn hóa vì cổ tức không đổi số cổ phiếu. */
function priceAt(h,dates,day,evs,ref){
  const n=dates.length, last=dates[n-1], div=(evs||[]).reduce((a,e)=>a+(e[2]==="DIVIDEND"&&e[9]>day&&e[9]<=last&&num(e[6])?e[6]:0),0);
  if(ref>0&&day===dates[n-2]) return {px:ref*1000+div,ref:true};
  let i=n-1; while(i>=0&&dates[i]>day) i--;
  const j=i-(h&&h.s||0); if(!h||!h.c||i<0||!(h.c[j]>0)) return {px:null};
  return {px:h.c[j]*1000+div,ref:false};
}
function run(U,shard,ev,man={}){
  const dates=U.dates.map(t=>new Date(t*1000).toISOString().slice(0,10)), last=dates[dates.length-1], R={stale:0,fixed:[],ask:[],skip:0};
  for(const s of U.stocks){ const fu=s.fu; if(!fu||!fu.d) continue;
    if(dropStale(fu)) R.stale++;
    if(ev){ const L=[...(ev[s.c]||[]),...(man[s.c]||[])], P=priceAt((shard(s.c[0])||{})[s.c],dates,fu.d.mcap||last,L,U.bandDate===last&&s.b?s.b[0]:null), sc=fixShares(fu,P.px,L,last,s.f==="UPCOM"&&!P.ref);
      if(sc) (sc.q?R.ask:R.fixed).push(s.c); }
    delete fu.d;
  }
  return R;
}
module.exports={dropStale,fixShares,priceAt,run,STALE};

if(require.main===module){
  const DIR=process.env.DATA_DIR||path.join(__dirname,"data"), rd=p=>JSON.parse(fs.readFileSync(p,"utf8").replace(/^\uFEFF/,"")), C={};
  const f=path.join(DIR,"universe.json"), U=rd(f), evf=path.join(DIR,"a","ev.json");
  if(!U.stocks.some(s=>s.fu&&s.fu.d)) console.log("Chỉ số tài chính: đã xử lý từ lần tải trước");
  else {
    let ev=null; try{ ev=rd(evf); }catch(e){ console.log("::warning::Không đọc được sự kiện doanh nghiệp: chỉ bỏ số cũ, chưa quy đổi EPS và BVPS"); }
    const R=run(U,k=>k in C?C[k]:C[k]=(()=>{ try{ return rd(path.join(DIR,`h-${k}.json`)); }catch(e){ return null; } })(),ev,rd(path.join(__dirname,"share-events-manual.json")).ev);
    fs.writeFileSync(f,JSON.stringify(U));
    console.log(`Chỉ số tài chính: bỏ số cũ ở ${R.stale} mã; quy đổi số cổ phiếu ${R.fixed.length} mã; cần kiểm tay ${R.ask.length} mã: ${R.ask.join(", ")}`);
  }
}
