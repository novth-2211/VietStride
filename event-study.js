/* VietStride, Giai đoạn 2D, M9: phản ứng giá sau sự kiện, cửa sổ theo phiên (1, 5, 20, 60). Tính toán thuần + lệnh chạy, ghi a/mi/react.json.
   Hai phép đo TÁCH RIÊNG, không gộp:
   (A) Phản ứng thị trường: từ giá đóng cửa phiên liền trước tin tới giá đóng cửa phiên thứ h. Chỉ mô tả giá đã đi thế nào, KHÔNG phải lợi nhuận có thể đạt được.
   (B) Giao dịch mô phỏng: chỉ vào lệnh SAU thời điểm nhận tin, ở giá mở cửa phiên kế tiếp có thể đặt lệnh; trừ phí, thuế, trượt giá; đếm riêng trường hợp không giao dịch được.
       Hai đồng hồ nhận tin: "gd" = giờ công bố + độ trễ giả định (mức trung vị đo được ở 2C); "tn" = giờ kho của hệ thống thực sự ghi nhận tin (chỉ có từ 12/2026).
       Đồng hồ cảnh báo chưa có trong kho: để trống, không suy ra. Mua hôm nay chỉ bán được từ T+2 nên không có kết quả mô phỏng 1 phiên.
   Giá dùng: giá mở cửa, đóng cửa của kho. Kho ngày không có diễn biến khớp lệnh nên không gọi giá nào là VWAP.
   Mẫu độc lập là CỤM: cùng loại sự kiện và (cùng phiên và cùng ngành, hoặc cùng mã có cửa sổ chồng nhau, hoặc cùng một đợt chuyển sàn). Dưới 30 cụm: không nêu kết quả.
   So sánh với ba chuẩn cùng khoảng thời gian: VN-Index, trung vị ngành, và cổ phiếu thông thường (trung vị mọi mã đủ thanh khoản, trừ các mã có cùng sự kiện).
   Ý nghĩa thống kê CHỈ xét theo cổ phiếu thông thường: VN-Index tính theo vốn hóa nên vài mã rất lớn có thể kéo chỉ số, khi đó mọi loại tin đều có vẻ "kém VN-Index".
   Khoảng tin cậy 95%: lấy mẫu lại theo cụm và theo khối thời gian, dùng khoảng RỘNG hơn. So nhiều nhóm cùng lúc: Benjamini–Hochberg 10%. */
"use strict";
const MI=require("./market-intel.js"), TS=require("./trade-status.js"), X0=require("./exchange.js");
const {own,liqAt}=MI, num=x=>typeof x==="number"&&isFinite(x), rd4=x=>num(x)?+x.toFixed(4):null;
const med=a=>{ const s=Float64Array.from(a).sort(), n=s.length; return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):null; };
const H=[1,5,20,60], HS=[5,20,60], MIN_CL=30, BOOT=1000, FDR=.1;
/* giả định của phép mô phỏng, ghi kèm trong tệp kết quả */
const SIM={delayMin:35,order:100,capShare:.05,fee:.0015,tax:.001,slip:[[50000,.001],[10000,.002],[2000,.005]],exitWait:10};
const BAND={HOSE:.07,HNX:.10,UPCOM:.15};
const NAME={"go-han-che":"Gỡ cảnh báo, kiểm soát, hạn chế","rui-ro-nang":"Rủi ro nặng: hủy niêm yết, đình chỉ, kiểm soát, ý kiến kiểm toán","xu-phat":"Xử phạt, vi phạm","giai-trinh":"Giải trình biến động lợi nhuận","bctc":"Công bố báo cáo tài chính",
  "ke-hoach":"Kế hoạch kinh doanh","m-a":"Mua bán, sáp nhập, thoái vốn","pha-loang":"Phát hành thêm","co-tuc":"Cổ tức, cổ phiếu thưởng","gd-co-dong|tich-cuc":"Cổ đông lớn, nội bộ mua","gd-co-dong|tieu-cuc":"Cổ đông lớn, nội bộ bán",
  "lanh-dao-chu-chot":"Thay đổi lãnh đạo chủ chốt","lanh-dao":"Thay đổi nhân sự khác","hop-dong":"Hợp đồng, trúng thầu","backlog":"Đơn hàng, giá trị hợp đồng còn lại","chuyen-san":"Chuyển sàn HNX sang HOSE"};
const keyOf=k=>{ const a=k.rule==="gd-co-dong"?k.rule+"|"+k.dir:k.rule; return NAME[a]?a:null; };

const addMin=(d,t,m)=>{ const x=new Date(Date.parse(d+"T"+t+"Z")+m*6e4).toISOString(); return [x.slice(0,10),x.slice(11,19)]; };
/* vị trí phiên đầu tiên của mã tại hoặc sau ngày d (strict: sau hẳn) */
function posOf(D,O,d,strict){ let lo=0,hi=O.k.length; while(lo<hi){ const m=(lo+hi)>>1, x=D.dates[O.k[m]]; if(strict?x<=d:x<d) lo=m+1; else hi=m; } return lo; }

/* rows của a/disc → danh sách sự kiện. classify: bộ phân loại của sổ sự kiện 2C (scheduler/events.js), dùng chung để không có hai bộ quy tắc */
function eventsOf(rows,classify,D,XF){
  const L=[], cnt={rows:rows.length,noKey:0,noPrice:0,dup:0,future:0}, last={}, end=D.dates[D.N-1];
  const T=rows.filter(x=>x&&x[1]&&x[3]&&/^[A-Z0-9]{3}$/.test(x[1])).slice().sort((a,b)=>(a[3]+(a[4]||"")+a[0]<b[3]+(b[4]||"")+b[0]?-1:1));
  for(const x of T){ const t=/^\d\d:\d\d/.test(x[4]||"")&&!/^00:00(:00)?$/.test(x[4])?(x[4]+":00").slice(0,8):null, c=classify({s:"vnd",code:x[1],title:x[6],pub:x[3]+"T"+(t||"12:00:00")+"+07:00"}), key=keyOf(c);
    if(!key){ cnt.noKey++; continue; } const P=D.px[x[1]]; if(!P){ cnt.noPrice++; continue; } const O=own(P), fl=XF.floorAt(x[1],x[3],D.floorCur[x[1]]), cut=fl==="UPCOM"?"15:00:00":"14:45:00";
    const p0=posOf(D,O,x[3],!!(t&&t>=cut)); if(p0>=O.k.length){ cnt.future++; continue; } if(p0<1||(Date.parse(D.dates[O.k[p0]])-Date.parse(x[3]))/864e5>30){ cnt.noPrice++; continue; }
    const q=x[1]+"|"+key; if(last[q]!=null&&p0-last[q]<5){ cnt.dup++; continue; } last[q]=p0;                                          // cùng mã, cùng loại trong 5 phiên: một sự kiện (bản đính chính, báo cáo riêng và hợp nhất)
    let g=null; const sn=String(x[8]||""); if(sn&&t){ const s=addMin(sn.slice(0,10),sn.slice(11,16)+":00",420), lag=(Date.parse(s[0]+"T"+s[1]+"Z")-Date.parse(x[3]+"T"+t+"Z"))/36e5; if(lag>=0&&lag<=72) g=s; }
    L.push({c:x[1],key,d:x[3],t,p0,i:O.k[p0],sec:(D.info[x[1]]||{}).i||null,fl,intra:!!(t&&D.dates[O.k[p0]]===x[3]&&t>"09:00:00"),rec:t?addMin(x[3],t,SIM.delayMin):[x[3],"23:59:59"],ing:g,id:x[0]}); }
  return {L,cnt};
}
/* trung vị lợi nhuận ngành từ a tới b (giá đóng cửa, hoặc mở cửa → đóng cửa), bỏ các mã trong ex */
function secBench(D){ const memo=new Map(); return (s,a,b,open,ex)=>{ if(!s) return null; const q=s+"|"+a+"|"+b+(open?"o":""); let L=memo.get(q);
  if(!L){ L=[]; for(const c of s==="*"?Object.keys(D.px):D.sectors[s]||[]){ const P=D.px[c], O=own(P), ja=O.pos[a], jb=O.pos[b]; if(ja<0||jb<0||!liqAt(O,ja)) continue; const p=open?P.o[a]:P.c[a]; if(p>0) L.push([c,P.c[b]/p-1]); } memo.set(q,L); }
  const v=[]; for(const y of L) if(!ex.has(y[0])) v.push(y[1]); return v.length>=MI_MIN?med(v):null; }; }
const MI_MIN=5;
/* giá trần, sàn ước tính (kho không lưu giá trần sàn quá khứ): giá tham chiếu = giá đóng cửa trước đó đã điều chỉnh; UPCoM = giá bình quân phiên trước (GTGD khớp / KL khớp) */
function limitsAt(D,P,O,j,fl){ if(j<1) return null; const b=BAND[fl]||.07, i=O.k[j], h=O.k[j-1]; let ref=P.c[h]; if(fl==="UPCOM"&&P.v[h]>0&&P.val[h]>0){ const a=P.val[h]*1000/P.v[h]*(P.c[h]/P.raw[h]); if(a>P.c[h]*.8&&a<P.c[h]*1.2) ref=a; } return {ceil:ref*(1+b*.97),floor:ref*(1-b*.97)}; }
/* mô phỏng mua sau khi nhận tin. Trả {st, r, a, b}; st: ok | cho (chưa đủ phiên) | lý do không giao dịch được */
function simulate(D,e,rec,h,XF){
  const P=D.px[e.c], O=own(P), pe=posOf(D,O,rec[0],rec[1]>="09:00:00"); if(pe>=O.k.length) return {st:"cho"}; const i=O.k[pe]; if(pe<20) return {st:"cho"};
  if((Date.parse(D.dates[i])-Date.parse(rec[0]))/864e5>30) return {st:"khong-giao-dich"};
  const cap=med(O.val.slice(pe-20,pe)); if(!(cap*SIM.capShare>=SIM.order)) return {st:"thanh-khoan"}; if(!(O.v[pe]>0)||!(P.o[i]>0)) return {st:"khong-giao-dich"};
  const fl=XF.floorAt(e.c,D.dates[i],D.floorCur[e.c]), L=limitsAt(D,P,O,pe,fl); if(P.o[i]>=L.ceil) return {st:"gia-tran"}; const sl=SIM.slip.find(x=>cap>=x[0])[1];
  for(let k=pe+h-1;k<pe+h-1+SIM.exitWait;k++){ if(k>=O.k.length) return {st:"cho"}; const x=O.k[k], f=XF.floorAt(e.c,D.dates[x],D.floorCur[e.c]), l=limitsAt(D,P,O,k,f); if(!(O.v[k]>0)||P.c[x]<=l.floor) continue;
    return {st:"ok",late:k>pe+h-1,a:i,b:x,r:P.c[x]*(1-sl-SIM.fee-SIM.tax)/(P.o[i]*(1+sl+SIM.fee))-1}; }
  return {st:"khong-ban-duoc"};
}
/* gom cụm theo cửa sổ h (hợp nhất các nhóm có liên hệ) */
function clusters(E,h){ const p=E.map((_,i)=>i), f=i=>{ while(p[i]!==i) i=p[i]=p[p[i]]; return i; }, u=(a,b)=>{ a=f(a); b=f(b); if(a!==b) p[a]=b; }, m={}, by={};
  E.forEach((e,i)=>{ const q=e.key==="chuyen-san"?"dot":e.i+"|"+(e.sec||"#"+e.c); if(m[q]!=null) u(i,m[q]); else m[q]=i; (by[e.c]=by[e.c]||[]).push(i); });
  for(const c in by){ const L=by[c].sort((a,b)=>E[a].p0-E[b].p0); for(let k=1;k<L.length;k++) if(E[L[k]].p0-E[L[k-1]].p0<h) u(L[k],L[k-1]); } return E.map((_,i)=>f(i)); }
const rng=s=>()=>{ s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const hash=s=>{ let h=2166136261; for(const c of s) h=Math.imul(h^c.charCodeAt(0),16777619); return h|0; };
/* khoảng tin cậy và p hai phía của trung vị, lấy mẫu lại theo nhóm (cụm riêng lẻ hoặc khối thời gian) */
function boot(v,grp,seed,B=BOOT){ const n=v.length, ord=Array.from(v,(_,i)=>i).sort((a,b)=>v[a]-v[b]), rank=new Int32Array(n), S=ord.map(i=>v[i]); ord.forEach((i,k)=>rank[i]=k); const G={}; grp.forEach((g,i)=>(G[g]=G[g]||[]).push(rank[i])); const K=Object.values(G), R=rng(seed), out=new Float64Array(B), W=new Int32Array(n); let le=0,ge=0;
  for(let b=0;b<B;b++){ W.fill(0); let t=0; for(let k=0;k<K.length;k++){ const g=K[Math.floor(R()*K.length)]; for(const x of g) W[x]++; t+=g.length; } let s=0,k=0; while(s+W[k]<t/2) s+=W[k++]; let m=S[k]; if(s+W[k]===t/2){ let q=k+1; while(q<n&&!W[q]) q++; if(q<n) m=(m+S[q])/2; } out[b]=m; if(m<=0) le++; if(m>=0) ge++; }
  out.sort(); return {lo:out[Math.floor(B*.025)],hi:out[Math.ceil(B*.975)-1],p:Math.min(1,2*(Math.min(le,ge)+1)/(B+1)),k:K.length}; }
/* X: [{e, v}] → thống kê theo cụm; dưới MIN_CL cụm chỉ trả số mẫu */
function stat(X,h,seed){
  const o={n:X.length,cl:0}; if(!X.length) return o; const C=clusters(X.map(x=>x.e),h), g={}; C.forEach((c,k)=>{ const q=g[c]=g[c]||{v:[],i:1e9}; q.v.push(X[k].v); q.i=Math.min(q.i,X[k].e.i); }); const L=Object.values(g), v=L.map(q=>med(q.v)), bl=L.map(q=>Math.floor(q.i/Math.max(h,5)));
  o.cl=L.length; o.nb=new Set(bl).size; o.codes=new Set(X.map(x=>x.e.c)).size; if(o.cl<MIN_CL) return o; const s=v.slice().sort((a,b)=>a-b), Q=p=>s[Math.min(s.length-1,Math.floor(p*s.length))];
  const a=boot(v,v.map((_,i)=>i),seed), b=boot(v,bl,seed+1), w=b.hi-b.lo>a.hi-a.lo?b:a; o.med=rd4(med(v)); o.q1=rd4(Q(.25)); o.q3=rd4(Q(.75)); o.up=rd4(v.filter(x=>x>0).length/v.length); o.ci=[rd4(w.lo),rd4(w.hi)]; o.p=rd4(Math.max(a.p,b.p)); return o; }
function bh(T){ const L=T.filter(o=>o.p!=null).sort((a,b)=>a.p-b.p); let k=-1; L.forEach((o,i)=>{ if(o.p<=(i+1)/L.length*FDR) k=i; }); L.forEach((o,i)=>o.sig=i<=k?1:0); return L.length; }

/* từng sự kiện: kết quả thô, dùng cho thống kê và cho kiểm thử cắt dữ liệu */
function measure(D,E,XF,status){
  const B=secBench(D), same={}, by={}; for(const e of E){ (same[e.key+"|"+e.i]=same[e.key+"|"+e.i]||new Set()).add(e.c); (by[e.c]=by[e.c]||[]).push(e); }
  const first=new Set(XF.T.map(t=>t.first)), move={}; for(const t of XF.T) for(const c of t.codes) move[c]=t.first; const idx=D.idx, ido=D.idxo;
  return E.map(e=>{ const P=D.px[e.c], O=own(P), ex=same[e.key+"|"+e.i], o={e,liq:liqAt(O,e.p0),m:{},gd:{},tn:{}}, a=O.k[e.p0-1], st=status?TS.at(status,e.c,D.dates[e.i]):null; o.susp=TS.blocked(st)?(st.eff?1:2):0;
    for(const h of H){ const j=e.p0+h-1; if(j>=O.k.length){ o.m[h]={st:"cho"}; continue; } const b=O.k[j], F=move[e.c]; let q;
      if(O.tr[j+1]-O.tr[e.p0]===0) q={st:"khong-giao-dich"}; else if(e.key!=="chuyen-san"&&F&&D.dates[a]<F&&D.dates[b]>=F) q={st:"qua-chuyen-san"};
      else { const r=P.c[b]/P.c[a]-1, ix=num(idx[a])&&num(idx[b])?idx[b]/idx[a]-1:null, s=B(e.sec,a,b,false,ex), k=B("*",a,b,false,ex); q={st:"ok",r,ix:ix==null?null:r-ix,sec:s==null?null:r-s,mk:k==null?null:r-k}; }
      q.ov=by[e.c].some(x=>x!==e&&Math.abs(x.p0-e.p0)<h)?1:0; o.m[h]=q; }
    for(const [k,rec] of [["gd",e.rec],["tn",e.ing]]) for(const h of HS){ if(!rec){ o[k][h]=null; continue; } const s=simulate(D,e,rec,h,XF); if(s.st==="ok"){ const ix=ido[s.a]>0&&num(idx[s.b])?idx[s.b]/ido[s.a]-1:null; s.ix=ix==null?null:s.r-ix; const z=B("*",s.a,s.b,true,ex); s.mk=z==null?null:s.r-z; } o[k][h]=s; }
    return o; });
}
function summarize(M){
  const out={}, T=[]; for(const key of Object.keys(NAME)){ const L=M.filter(o=>o.e.key===key), Q=L.filter(o=>o.liq), o=out[key]={n:L.length,thin:L.length-Q.length,susp:L.filter(x=>x.susp).length,suspUnk:L.filter(x=>x.susp===2).length,intra:Q.filter(x=>x.e.intra).length,noTime:Q.filter(x=>!x.e.t).length,m:{},gd:{},tn:{}};
    for(const h of H){ const R=Q.map(x=>[x,x.m[h]]), ok=R.filter(x=>x[1].st==="ok"&&x[1].mk!=null), s=hash(key+h), u=o.m[h]=stat(ok.map(x=>({e:x[0].e,v:x[1].mk})),h,s); T.push(u);
      const y=stat(ok.filter(x=>x[1].ix!=null).map(x=>({e:x[0].e,v:x[1].ix})),h,s+3); u.ix={med:y.med,ci:y.ci}; u.raw=stat(ok.map(x=>({e:x[0].e,v:x[1].r})),h,s+5).med??null;
      u.wait=R.filter(x=>x[1].st==="cho").length; u.none=R.filter(x=>x[1].st==="khong-giao-dich").length; u.cross=R.filter(x=>x[1].st==="qua-chuyen-san").length;
      const c=stat(ok.filter(x=>x[1].sec!=null).map(x=>({e:x[0].e,v:x[1].sec})),h,s+7); u.sec={cl:c.cl,med:c.med,ci:c.ci}; const z=stat(ok.filter(x=>!x[1].ov).map(x=>({e:x[0].e,v:x[1].mk})),h,s+13); u.nov={cl:z.cl,med:z.med,ci:z.ci};
      u.stable=u.med==null?null:z.med==null?"chua-kiem-duoc":Math.sign(z.med)===Math.sign(u.med)?"on-dinh":"khong-on-dinh"; }
    for(const k of ["gd","tn"]) for(const h of HS){ const R=Q.map(x=>[x,x[k][h]]).filter(x=>x[1]&&x[1].st!=="cho"), ok=R.filter(x=>x[1].st==="ok"&&x[1].mk!=null), u=o[k][h]=stat(ok.map(x=>({e:x[0].e,v:x[1].mk})),h,hash(key+k+h)); T.push(u); u.tried=R.length; u.late=ok.filter(x=>x[1].late).length; u.fail={}; for(const x of R) if(x[1].st!=="ok") u.fail[x[1].st]=(u.fail[x[1].st]||0)+1; const w=stat(ok.map(x=>({e:x[0].e,v:x[1].r})),h,1); u.net=w.med??null; u.ix=stat(ok.filter(x=>x[1].ix!=null).map(x=>({e:x[0].e,v:x[1].ix})),h,1).med??null; }
  }
  const tests=bh(T); return {rows:out,tests,sig:T.filter(o=>o.sig).length};
}
/* giả dược: 4.000 ngày ngẫu nhiên của các mã đủ thanh khoản, không gắn với tin nào. Kết quả phải quanh 0; phần lệch là sai số nền của phương pháp, luôn hiện cạnh bảng */
function placebo(D,XF,from,N=4000){ const R=rng(7), cs=Object.keys(D.px).filter(c=>own(D.px[c]).k.length>=100), Z=[]; for(let t=0;Z.length<N&&t<N*60;t++){ const c=cs[Math.floor(R()*cs.length)], O=own(D.px[c]), p0=60+Math.floor(R()*(O.k.length-61)), i=O.k[p0]; if(D.dates[i]<from||!liqAt(O,p0)) continue;
    Z.push({c,key:"co-tuc",d:D.dates[i],t:"08:00:00",p0,i,sec:(D.info[c]||{}).i||null,fl:XF.floorAt(c,D.dates[i],D.floorCur[c]),intra:false,rec:[D.dates[i],"08:35:00"],ing:null,id:"z"+Z.length}); }
  const q=summarize(measure(D,Z,XF,null)).rows["co-tuc"].m, o={}; for(const h of H) o[h]={cl:q[h].cl,med:q[h].med??null,ci:q[h].ci||[null,null],ix:q[h].ix.med??null}; return o; }
module.exports={placebo,H,HS,MIN_CL,SIM,NAME,keyOf,posOf,eventsOf,simulate,limitsAt,clusters,boot,stat,bh,measure,summarize};

if(require.main===module) (async()=>{
  const fs=require("fs"), path=require("path"), DIR=process.env.DATA_DIR||path.join(__dirname,"data"), A=path.join(DIR,"a"), J=f=>JSON.parse(fs.readFileSync(f,"utf8").replace(/^\uFEFF/,"")), rd=p=>J(path.join(A,p)), has=p=>fs.existsSync(path.join(A,p)), t0=Date.now();
  const {classify}=await import("./scheduler/events.js"), man=rd("manifest.json"), F=Object.keys(man.files), uni=J(path.join(DIR,"universe.json")), XF=X0.create({transfers:X0.T},has("floor.json")?rd("floor.json"):{h:X0.H});
  const raw={shards:F.filter(f=>/^p\//.test(f)&&has(f)).map(rd),gone:has("gone.json")?rd("gone.json"):null,uni,ix:rd("ix.json"),xf:XF}, D=MI.load(raw), rows=[].concat(...F.filter(f=>/^disc\//.test(f)&&has(f)).map(f=>rd(f).r||[])), status=has("status.json")?rd("status.json").s:null;
  const {L:E,cnt}=eventsOf(rows,classify,D,XF), M=measure(D,E,XF,status), S=summarize(M), at=new Date().toISOString().slice(0,16).replace("T"," ")+"Z";
  const plc=placebo(D,XF,rows.reduce((m,x)=>x[3]&&x[3]<m?x[3]:m,"9999"));
  const o={v:1,at,placebo:plc,asOf:D.dates[D.N-1],from:rows.reduce((m,x)=>x[3]&&x[3]<m?x[3]:m,"9999"),events:E.length,cnt,minClusters:MIN_CL,tests:S.tests,sig:S.sig,sim:SIM,names:NAME,rows:S.rows,alertClock:"chưa có: kho chưa lưu giờ cảnh báo của từng tin",
    note:"Đây là thống kê mô tả quá khứ. Từ 30 mẫu trở lên chỉ đủ để hiển thị, không phải bằng chứng chắc chắn về hiệu quả đầu tư."};
  const f=path.join(A,"mi/react.json"); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,JSON.stringify(o)); man.files["mi/react.json"]=fs.statSync(f).size; (man.status=man.status||{}).react="ok: "+at; fs.writeFileSync(path.join(A,"manifest.json"),JSON.stringify(man));
  if(process.env.VERIFY){ let n=0; const bad=[]; for(const q of [.45,.7,.9]){ const t=D.dates[Math.floor(D.N*q)], C=MI.load(raw,t), R=rows.filter(x=>x[3]<=t), Z=measure(C,eventsOf(R,classify,C,XF).L,XF,status), by=new Map(M.map(x=>[x.e.id,x]));
      /* kết quả đã chốt tại t phải y hệt khi có thêm dữ liệu sau t; cờ chồng lấn có thể đổi vì phụ thuộc sự kiện sau đó */
      for(const z of Z){ const x=by.get(z.e.id); for(const k of ["m","gd","tn"]) for(const h in z[k]){ const a=z[k][h], b=x&&x[k][h]; if(!a||a.st==="cho") continue; n++; const g=y=>JSON.stringify(Object.assign({},y,{ov:0})); if(!b||g(a)!==g(b)) bad.push([t,z.e.id,z.e.c,k,h,a,b]); } } }
    let early=0; for(const x of M) for(const k of ["gd","tn"]) for(const h of HS){ const s=x[k][h], rec=k==="gd"?x.e.rec:x.e.ing; if(s&&s.st==="ok"&&!(D.dates[s.a]>rec[0]||(D.dates[s.a]===rec[0]&&rec[1]<"09:00:00"))) early++; }
    console.log(`Cắt dữ liệu tại 3 ngày: so ${n} kết quả đã chốt, sai khác ${bad.length}; lệnh mô phỏng vào trước khi nhận tin: ${early}`); for(const b of bad.slice(0,8)) console.log("  "+JSON.stringify(b)); if(bad.length||early) process.exitCode=1;
    /* 30 sự kiện để tính tay */
    const R=M.filter(x=>x.liq&&x.gd[5]&&x.gd[5].st==="ok"&&x.m[5].st==="ok"); console.log("Mẫu tính tay: mã | loại | công bố | phiên gốc, giá | phiên 5, giá | phản ứng 5 | vào lệnh, giá mở cửa | bán, giá | kết quả ròng"); for(let k=0;k<30&&R.length;k++){ const x=R[Math.floor(k*R.length/30)], P=D.px[x.e.c], O=own(P), a=O.k[x.e.p0-1], b=O.k[x.e.p0+4], s=x.gd[5]; console.log(["MAU",x.e.c,x.e.key,x.e.d+" "+x.e.t,D.dates[a],P.c[a].toFixed(4),D.dates[b],P.c[b].toFixed(4),x.m[5].r.toFixed(5),D.dates[s.a],P.o[s.a].toFixed(4),D.dates[s.b],P.c[s.b].toFixed(4),s.r.toFixed(5)].join(" | ")); } }
  for(const h of H) console.log(`GIA-DUOC ${h} phiên: ${plc[h].cl} cụm, so cổ phiếu thông thường ${(plc[h].med*100).toFixed(2)}% [${plc[h].ci.map(x=>(x*100).toFixed(2))}], so VN-Index ${(plc[h].ix*100).toFixed(2)}%`);
  console.log(`Phản ứng giá: ${rows.length} công bố, ${E.length} sự kiện (${JSON.stringify(cnt)}); ${S.tests} phép so, ${S.sig} còn ý nghĩa sau hiệu chỉnh; ${Math.round(man.files["mi/react.json"]/1024)} KB, ${Math.round((Date.now()-t0)/1000)} giây`);
  for(const k in S.rows){ const x=S.rows[k]; console.log(["BANG",k,x.n,...H.map(h=>{ const u=x.m[h]; return `${h}p: ${u.cl} cụm/${u.nb||0} khối ${u.med==null?"—":(u.med*100).toFixed(2)+"% ["+u.ci.map(y=>(y*100).toFixed(2))+"]"+(u.sig?"*":"")+" vni "+(u.ix.med*100).toFixed(2)+" nganh "+(u.sec.med*100).toFixed(2)+" "+u.stable}`; }),...HS.map(h=>{ const u=x.gd[h]; return `MP${h}: ${u.n}/${u.tried} ${u.med==null?"—":(u.med*100).toFixed(2)+"%"+(u.sig?"*":"")} ${JSON.stringify(u.fail)}`; })].join(" | ")); }
})().catch(e=>{ console.log("::warning::Phản ứng giá theo sự kiện: "+e.stack); process.exit(1); });
