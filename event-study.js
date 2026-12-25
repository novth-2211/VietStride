/* VietStride, Giai đoạn 2D, M9: phản ứng giá sau sự kiện, cửa sổ theo phiên (1, 5, 20, 60). Tính toán thuần + lệnh chạy, ghi a/mi/react.json.
   Phương pháp m9-2, chốt trong docs/phuong-phap-m9.md. Đổi cách tính thì PHẢI đổi METHOD.id và ghi lại trong tài liệu đó.
   Hai phép đo TÁCH RIÊNG, không gộp:
   (A) Phản ứng thị trường: từ giá đóng cửa phiên liền trước tin tới giá đóng cửa phiên thứ h. Chỉ mô tả giá đã đi thế nào, KHÔNG phải lợi nhuận có thể đạt được.
   (B) Giao dịch mô phỏng: chỉ vào lệnh SAU thời điểm nhận tin, ở giá mở cửa phiên kế tiếp có thể đặt lệnh. Luôn báo riêng lợi nhuận tuyệt đối và lợi nhuận vượt trội, mỗi loại trước và sau chi phí.
       Đối chứng của (B) cũng là giao dịch mô phỏng: cùng giờ nhận tin, cùng quy tắc vào lệnh, thời gian giữ, thanh khoản, phí, thuế, trượt giá. Không bao giờ so số sau chi phí với số trước chi phí.
       Độ trễ nhận tin là GIẢ ĐỊNH, không phải hiệu suất thực tế của VietStride. Đồng hồ "tn" = giờ kho thực sự ghi nhận tin (chỉ có từ 12/2026). Mua hôm nay chỉ bán được từ T+2 nên không có kết quả 1 phiên.
   Giá dùng: giá mở cửa, đóng cửa của kho. Kho ngày không có diễn biến khớp lệnh nên không gọi giá nào là VWAP.
   Bốn chuẩn so sánh, tính cùng lúc: nhóm đối chứng tương đồng (CHUẨN CHÍNH), cổ phiếu thông thường, trung vị ngành, VN-Index.
   Mẫu độc lập là CỤM: cùng loại sự kiện và (cùng phiên và cùng ngành, hoặc cùng mã có cửa sổ chồng nhau, hoặc cùng một đợt chuyển sàn). Dưới 30 cụm: không nêu kết quả.
   Giá trị nêu ra là trung vị các SỰ KIỆN; khoảng tin cậy 95% lấy mẫu lại theo cụm và theo khối thời gian, dùng khoảng RỘNG hơn. So nhiều nhóm cùng lúc: Benjamini–Hochberg 10%.
   Mã rời sàn trong cửa sổ: giữ lại, tính tới giá cuối cùng có được, đếm riêng. */
"use strict";
const MI=require("./market-intel.js"), TS=require("./trade-status.js"), X0=require("./exchange.js");
const {own,liqAt}=MI, num=x=>typeof x==="number"&&isFinite(x), rd4=x=>num(x)?+x.toFixed(4):null;
const med=a=>{ const s=Float64Array.from(a).sort(), n=s.length; return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):null; };
const H=[1,5,20,60], HS=[5,20,60], MIN_CL=30, BOOT=1000, FDR=.1;
/* giả định của phép mô phỏng, ghi kèm trong tệp kết quả */
const SIM={delayMin:35,order:100,capShare:.05,fee:.0015,tax:.001,slip:[[50000,.001],[10000,.002],[2000,.005]],exitWait:10};
/* nhóm đối chứng tương đồng: cùng ngành, gần nhất về vốn hóa, thanh khoản, biến động 60 phiên TRƯỚC sự kiện. Số mã luôn lẻ (5 hoặc 3) để trung vị không lệch khi lợi nhuận phân bố lệch phải */
const MATCH={k:5,min:3,scale:{cap:1.5,adv:1.5,vol:.4},caliper:1,pool:15};
/* độ nhạy theo thời điểm vào lệnh. Kho chỉ có giá ngày nên độ trễ chỉ có tác dụng khi làm đổi phiên vào lệnh */
const SENS={d0:{n:"nhận tin ngay khi công bố",delay:0},d120:{n:"trễ 120 phút",delay:120},atc:{n:"trễ 35 phút, mua giá đóng cửa cùng phiên nếu nhận tin trước 14:30",delay:35,atc:1},s1:{n:"trễ thêm 1 phiên",delay:35,extra:1},s3:{n:"trễ thêm 3 phiên",delay:35,extra:3}}, HV=[5,20];
/* kiểm định ngày ngẫu nhiên: ngưỡng đặt trước khi chạy phương pháp này. bias: 1/4 chi phí một vòng mua bán thấp nhất (0,6%) */
const PLC={seeds:20,n:4000,bias:.0015,miss:.1}, GAP=20, MIN_NB=20, MIN_COV=.7;
const METHOD={id:"m9-2",locked:"2026-12-25",primary:"mt",names:{mt:"nhóm đối chứng tương đồng",tt:"cổ phiếu thông thường",sec:"trung vị ngành",ix:"VN-Index"}};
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

/* chuẩn bị chuỗi: ff = giá gần nhất tính tới từng phiên của thị trường; br[j] = phiên cuối trước khi mã vắng khỏi kho từ GAP phiên thị trường trở lên (rời sàn), tính từ phiên j */
function prep(D){ if(D._prep) return D; for(const c in D.px){ const P=D.px[c], O=own(P), N=D.N, ff=new Float64Array(N), n=O.k.length, br=new Int32Array(n).fill(1e9); let p=NaN; for(let i=0;i<N;i++){ if(O.pos[i]>=0) p=P.c[i]; ff[i]=p; }
    for(let q=n-1;q>=0;q--){ const gap=(q+1<n?O.k[q+1]:N)-O.k[q]-1; br[q]=gap>=GAP?q:q+1<n?br[q+1]:1e9; } O.ff=ff; O.br=br; } D._prep=1; return D; }
/* lợi nhuận a→b (vị trí phiên thị trường) của các mã đủ thanh khoản tại a. Mã rời sàn giữa chừng: tính tới giá cuối cùng, không bỏ ra ngoài */
function bench(D){ prep(D); const memo=new Map(); return (s,a,b,ex)=>{ if(!s) return null; const q=s+"|"+a+"|"+b; let L=memo.get(q);
  if(!L){ L=[]; for(const c of s==="*"?Object.keys(D.px):D.sectors[s]||[]){ const O=own(D.px[c]), j=O.pos[a]; if(j<0||!liqAt(O,j)) continue; L.push([c,O.ff[b]/O.ff[a]-1]); } memo.set(q,L); }
  const v=[]; for(const y of L) if(!ex.has(y[0])) v.push(y[1]); return v.length>=MI_MIN?med(v):null; }; }
const MI_MIN=5;

/* ---------- nhóm đối chứng tương đồng ---------- */
/* số cổ phiếu theo thời điểm = LNST 4 quý / EPS của quý gần nhất ĐÃ công bố; quý chưa biết ngày công bố thì lùi 45 ngày (quý 4: 90 ngày) */
function sharesOf(raw){ const o={}, Q=raw.q&&raw.q.s||{}, F=raw.fspub||{}; for(const c in Q){ const L=[]; for(const q in Q[c].np||{}){ const n=Q[c].np[q], e=(Q[c].eps||{})[q], s=n/e; if(!(s>1e5&&s<1e11)) continue; let d=String((F[c]||{})[q]||"").slice(0,10); if(!d||d<q) d=new Date(Date.parse(q)+(q.slice(5,7)==="12"?90:45)*864e5).toISOString().slice(0,10); L.push([d,s]); } if(L.length) o[c]=L.sort((a,b)=>a[0]<b[0]?-1:1); } return o; }
function feat(D,c,a){ const P=D.px[c], O=own(P), j=O.pos[a]; if(j<21||!liqAt(O,j)) return null; if(!O.lr){ const s=[0,0], q=[0,0]; for(let k=1;k<O.k.length;k++){ const x=Math.log(O.c[k]/O.c[k-1]); s.push(s[k]+x); q.push(q[k]+x*x); } O.lr=s; O.lq=q; }
  const f=Math.max(1,j-59), n=j-f+1, s=O.lr[j+1]-O.lr[f], q=O.lq[j+1]-O.lq[f], sd=Math.sqrt(Math.max(1e-8,(q-s*s/n)/(n-1))), u=Math.max(0,j-60); let sh=null; for(const x of D.sh&&D.sh[c]||[]) if(x[0]<=D.dates[a]) sh=x[1];
  return {c,adv:Math.log((O.cv[j]-O.cv[u])/(j-u)),vol:Math.log(sd),cap:sh?Math.log(sh*P.raw[a]):null,r20:j>=20?O.c[j]/O.c[j-20]-1:null}; }
/* danh sách mã tương đồng, gần nhất trước. Chỉ dùng số liệu tới phiên a (liền trước tin) */
function matcher(D){ const memo=new Map(), S=MATCH.scale; return (c,sec,a,ex)=>{ if(!sec) return []; const q=sec+"|"+a; let L=memo.get(q); if(!L){ L=(D.sectors[sec]||[]).map(x=>feat(D,x,a)).filter(Boolean); memo.set(q,L); } const me=L.find(x=>x.c===c)||feat(D,c,a); if(!me) return [];
  const o=[]; for(const x of L){ if(x.c===c||ex.has(x.c)||(me.cap!=null&&x.cap==null)) continue; let d=((x.adv-me.adv)/S.adv)**2+((x.vol-me.vol)/S.vol)**2, n=2; if(me.cap!=null){ d+=((x.cap-me.cap)/S.cap)**2; n=3; } if(d/n<=MATCH.caliper) o.push([d/n,x]); }
  return o.sort((p,r)=>p[0]-r[0]||(p[1].c<r[1].c?-1:1)).slice(0,MATCH.pool).map(x=>x[1]); }; }
const oddMed=v=>v.length>=MATCH.k?med(v.slice(0,MATCH.k)):v.length>=MATCH.min?med(v.slice(0,MATCH.min)):null;

/* giá trần, sàn ước tính (kho không lưu giá trần sàn quá khứ): giá tham chiếu = giá đóng cửa trước đó đã điều chỉnh; UPCoM = giá bình quân phiên trước (GTGD khớp / KL khớp) */
function limitsAt(D,P,O,j,fl){ if(j<1) return null; const b=BAND[fl]||.07, i=O.k[j], h=O.k[j-1]; let ref=P.c[h]; if(fl==="UPCOM"&&P.v[h]>0&&P.val[h]>0){ const a=P.val[h]*1000/P.v[h]*(P.c[h]/P.raw[h]); if(a>P.c[h]*.8&&a<P.c[h]*1.2) ref=a; } return {ceil:ref*(1+b*.97),floor:ref*(1-b*.97)}; }
const capAt=(O,j)=>{ if(!O.m20) O.m20={}; return O.m20[j]??(O.m20[j]=med(O.val.slice(j-20,j))); };
/* mô phỏng mua sau khi nhận tin. Trả {st, r, g, a, b}; g trước chi phí, r sau chi phí; st: ok | cho (chưa đủ phiên) | lý do không giao dịch được.
   opt.extra: chờ thêm số phiên; opt.atc: nhận tin trước 14:30 thì mua ở giá đóng cửa chính phiên đó */
function simulate(D,e,rec,h,XF,opt){
  const P=D.px[e.c], O=own(P), ex=opt&&opt.extra||0; let pe=posOf(D,O,rec[0],rec[1]>="09:00:00")+ex, px="o"; if(opt&&opt.atc&&rec[1]>="09:00:00"&&rec[1]<"14:30:00"){ const p=posOf(D,O,rec[0]); if(p<O.k.length&&D.dates[O.k[p]]===rec[0]){ pe=p; px="c"; } }
  if(pe>=O.k.length) return {st:"cho"}; const i=O.k[pe]; if(pe<20) return {st:"cho"};
  if((Date.parse(D.dates[i])-Date.parse(rec[0]))/864e5>30) return {st:"khong-giao-dich"};
  const cap=capAt(O,pe); if(!(cap*SIM.capShare>=SIM.order)) return {st:"thanh-khoan"}; if(!(O.v[pe]>0)||!(P[px][i]>0)) return {st:"khong-giao-dich"};
  const fl=XF.floorAt(e.c,D.dates[i],D.floorCur[e.c]), L=limitsAt(D,P,O,pe,fl), p0=P[px][i]; if(p0>=L.ceil) return {st:"gia-tran"}; const sl=SIM.slip.find(x=>cap>=x[0])[1], dead=O.br?O.br[pe]:1e9;
  for(let k=pe+h-1;k<pe+h-1+SIM.exitWait;k++){ if(k>dead) return {st:"roi-san"}; if(k>=O.k.length) return {st:"cho"}; const x=O.k[k], f=XF.floorAt(e.c,D.dates[x],D.floorCur[e.c]), l=limitsAt(D,P,O,k,f); if(!(O.v[k]>0)||P.c[x]<=l.floor) continue;
    return {st:"ok",late:k>pe+h-1,a:i,b:x,px,g:P.c[x]/p0-1,r:P.c[x]*(1-sl-SIM.fee-SIM.tax)/(p0*(1+sl+SIM.fee))-1}; }
  return {st:"khong-ban-duoc"};
}
/* mua và giữ VN-Index trong cùng khoảng thời gian: chuẩn thụ động riêng. Sau chi phí: cùng phí, thuế, trượt giá mức thấp nhất. Chỉ số không gồm cổ tức và không mua trực tiếp được */
const passive=(D,s)=>{ const p=s.px==="c"?D.idx[s.a]:D.idxo[s.a], q=D.idx[s.b]; if(!(p>0)||!num(q)) return null; const c=SIM.slip[0][1]; return {g:q/p-1,r:q*(1-c-SIM.fee-SIM.tax)/(p*(1+c+SIM.fee))-1}; };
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
/* X: [{e, v}] → thống kê; dưới MIN_CL cụm chỉ trả số mẫu. Giá trị nêu là trung vị các sự kiện, cụm và khối thời gian chỉ dùng để tính sai số.
   est="cluster" là cách của m9-1 (trung vị các trung vị cụm), chỉ giữ cho tools/m9-diag.js: cụm chẵn lấy trung bình hai giá trị giữa nên bị đẩy lên khi lợi nhuận lệch phải */
function stat(X,h,seed,est,B=BOOT){
  const o={n:X.length,cl:0}; if(!X.length) return o; const C=clusters(X.map(x=>x.e),h), T=Math.max(h,5), g={}; C.forEach((c,k)=>{ const q=g[c]=g[c]||{v:[],i:1e9}; q.v.push(X[k].v); q.i=Math.min(q.i,X[k].e.i); }); const L=Object.values(g);
  o.cl=L.length; o.nb=new Set(L.map(q=>Math.floor(q.i/T))).size; o.codes=new Set(X.map(x=>x.e.c)).size; if(o.cl<MIN_CL) return o;
  const cm=est==="cluster", v=cm?L.map(q=>med(q.v)):X.map(x=>x.v), cg=cm?v.map((_,i)=>i):C, bl=cm?L.map(q=>Math.floor(q.i/T)):X.map(x=>Math.floor(x.e.i/T)), s=v.slice().sort((a,b)=>a-b), Q=p=>s[Math.min(s.length-1,Math.floor(p*s.length))];
  o.med=rd4(med(v)); if(!B) return o; const a=boot(v,cg,seed,B), b=boot(v,bl,seed+1,B), w=b.hi-b.lo>a.hi-a.lo?b:a; o.q1=rd4(Q(.25)); o.q3=rd4(Q(.75)); o.up=rd4(v.filter(x=>x>0).length/v.length); o.ci=[rd4(w.lo),rd4(w.hi)]; o.p=rd4(Math.max(a.p,b.p)); return o; }
function bh(T){ const L=T.filter(o=>o.p!=null).sort((a,b)=>a.p-b.p); let k=-1; L.forEach((o,i)=>{ if(o.p<=(i+1)/L.length*FDR) k=i; }); L.forEach((o,i)=>o.sig=i<=k?1:0); return L.length; }

/* từng sự kiện: kết quả thô, dùng cho thống kê và cho kiểm thử cắt dữ liệu. opt.sim=false: chỉ phản ứng thị trường (giả dược) */
function measure(D,E,XF,status,opt={}){
  prep(D); const B=bench(D), MC=matcher(D), same={}, by={}; for(const e of E){ (same[e.key+"|"+e.i]=same[e.key+"|"+e.i]||new Set()).add(e.c); (by[e.c]=by[e.c]||[]).push(e); }
  const move={}; for(const t of XF.T) for(const c of t.codes) move[c]=t.first; const idx=D.idx, NO=new Set(), all=Object.keys(D.px), mk=new Map();
  /* cổ phiếu thông thường, mô phỏng cùng quy tắc: mọi mã đủ thanh khoản, vào ở phiên đầu tiên của mã từ phiên a */
  const mkSim=(a,h,o,ex)=>{ const q=a+"|"+h+"|"+(o.atc?1:0); let L=mk.get(q); if(!L){ L=[]; const rec=[D.dates[a],o.atc?"10:00:00":"08:00:00"]; for(const c of all){ const O=own(D.px[c]), j=O.pos[a]; if(j<20||!liqAt(O,j)) continue; const s=simulate(D,{c},rec,h,XF,o.atc?{atc:1}:null); if(s.st==="ok") L.push([c,s.g,s.r]); } mk.set(q,L); }
    const g=[], r=[]; for(const x of L) if(!ex.has(x[0])){ g.push(x[1]); r.push(x[2]); } return g.length>=MI_MIN?{g:med(g),r:med(r)}:null; };
  const run=(e,rec,h,o,ctl,ex)=>{ const s=simulate(D,e,rec,h,XF,o); if(s.st!=="ok") return s; const G=[], R=[]; s.ct=0; for(const x of ctl){ if(G.length>=MATCH.k) break; s.ct++; const z=simulate(D,x,rec,h,XF,o); if(z.st==="ok"){ G.push(z.g); R.push(z.r); } }
    s.cf=s.ct-G.length; const mg=oddMed(G); s.mt=mg==null?null:[s.g-mg,s.r-oddMed(R)]; const m=mkSim(s.a,h,{atc:s.px==="c"},ex); s.tt=m?[s.g-m.g,s.r-m.r]:null; const v=passive(D,s); s.ix=v?[v.g,v.r]:null; return s; };
  return E.map(e=>{ const P=D.px[e.c], O=own(P), ex=same[e.key+"|"+e.i]||NO, a=O.k[e.p0-1], o={e,liq:liqAt(O,e.p0),m:{},gd:{},tn:{},se:{}}, st=status?TS.at(status,e.c,D.dates[e.i]):null; o.susp=TS.blocked(st)?(st.eff?1:2):0;
    const ctl=o.liq?MC(e.c,e.sec,a,ex):[]; o.nc=ctl.length; if(opt.keep) o.ctl=ctl.map(x=>x.c); if(ctl.length&&opt.balance) o.bal=[feat(D,e.c,a),ctl.slice(0,ctl.length>=MATCH.k?MATCH.k:MATCH.min)];
    for(const h of H){ const j=e.p0+h-1, q0=O.br[e.p0-1], F=move[e.c]; let q, x=j, b, left=0; if(q0===e.p0-1){ o.m[h]={st:"khong-giao-dich"}; continue; } if(q0<j){ x=q0; b=a+h; left=1; if(b>=D.N){ o.m[h]={st:"cho"}; continue; } } else { if(j>=O.k.length){ o.m[h]={st:"cho"}; continue; } b=O.k[j]; }
      if(!left&&O.tr[x+1]-O.tr[e.p0]===0) q={st:"khong-giao-dich"}; else if(e.key!=="chuyen-san"&&F&&D.dates[a]<F&&D.dates[b]>=F) q={st:"qua-chuyen-san"};
      else { const r=O.c[x]/P.c[a]-1, ix=num(idx[a])&&num(idx[b])?idx[b]/idx[a]-1:null, s=B(e.sec,a,b,ex), k=B("*",a,b,ex), t=oddMed(ctl.map(y=>{ const z=own(D.px[y.c]).ff; return z[b]/z[a]-1; })); q={st:"ok",r,ix:ix==null?null:r-ix,sec:s==null?null:r-s,tt:k==null?null:r-k,mt:t==null?null:r-t}; if(left) q.left=1; }
      q.ov=by[e.c].some(y=>y!==e&&Math.abs(y.p0-e.p0)<h)?1:0; o.m[h]=q; }
    if(opt.sim===false||!o.liq) return o;
    for(const [k,rec] of [["gd",e.rec],["tn",e.ing]]) for(const h of HS) o[k][h]=rec?run(e,rec,h,null,ctl,ex):null;
    if(opt.sens!==false) for(const v in SENS){ const c=SENS[v], rec=e.t?addMin(e.d,e.t,c.delay):e.rec, t={}; for(const h of HV) t[h]=run(e,rec,h,c.extra||c.atc?c:null,ctl,ex); o.se[v]=t; }
    return o; });
}
const M0=(X,h)=>stat(X,h,1,null,0).med??null;
function summarize(M,opt={}){
  const out={}, T=[], cnt=(R,s)=>R.filter(x=>x[1].st===s).length; for(const key of opt.keys||Object.keys(NAME)){ const L=M.filter(o=>o.e.key===key), Q=L.filter(o=>o.liq), o=out[key]={n:L.length,thin:L.length-Q.length,susp:L.filter(x=>x.susp).length,suspUnk:L.filter(x=>x.susp===2).length,intra:Q.filter(x=>x.e.intra).length,noTime:Q.filter(x=>!x.e.t).length,m:{},gd:{},tn:{},se:{}};
    for(const h of H){ const R=Q.map(x=>[x,x.m[h]]), ok=R.filter(x=>x[1].st==="ok"), s=hash(key+h), S=(f,k,B)=>stat(ok.filter(x=>x[1][f]!=null).map(x=>({e:x[0].e,v:x[1][f]})),h,s+k,null,B), u=o.m[h]=S("mt",0); T.push(u);
      u.ok=ok.length; u.cov=ok.length?rd4(u.n/ok.length):null; for(const [f,k] of [["tt",3],["sec",7],["ix",11]]){ const y=S(f,k,400); u[f]={n:y.n,cl:y.cl,med:y.med,ci:y.ci}; } u.raw=M0(ok.map(x=>({e:x[0].e,v:x[1].r})),h);
      u.wait=cnt(R,"cho"); u.none=cnt(R,"khong-giao-dich"); u.cross=cnt(R,"qua-chuyen-san"); u.left=ok.filter(x=>x[1].left).length;
      const z=stat(ok.filter(x=>!x[1].ov&&x[1].mt!=null).map(x=>({e:x[0].e,v:x[1].mt})),h,s+13,null,0); u.nov={cl:z.cl,med:z.med};
      u.stable=u.med==null?null:z.med==null?"chua-kiem-duoc":Math.sign(z.med)===Math.sign(u.med)?"on-dinh":"khong-on-dinh"; }
    const trade=(R,h,s,full)=>{ R=R.filter(x=>x[1]&&x[1].st!=="cho"); const ok=R.filter(x=>x[1].st==="ok"), W=(f,i,k,B)=>stat(ok.filter(x=>x[1][f]!=null).map(x=>({e:x[0].e,v:i==null?x[1][f]:x[1][f][i]})),h,s+k,null,B), a=W("mt",1,0,full?BOOT:0), u={tried:R.length,ok:ok.length,n:a.n,cl:a.cl,nb:a.nb,fail:{}}; for(const x of R) if(x[1].st!=="ok") u.fail[x[1].st]=(u.fail[x[1].st]||0)+1;
      const A=W("r",null,2,full?400:0), av=(f,i)=>{ const v=ok.filter(x=>x[1][f]!=null).map(x=>i==null?x[1][f]:x[1][f][i]); return a.cl>=MIN_CL&&v.length?rd4(v.reduce((p,x)=>p+x,0)/v.length):null; }; u.net={med:A.med??null,ci:A.ci||null,avg:av("r")}; u.gross={med:W("g",null,0,0).med??null,avg:av("g")};
      u.mt={g:W("mt",0,0,0).med??null,med:a.med??null,ci:a.ci||null,p:a.p,avg:av("mt",1)}; const k=W("tt",1,4,full?400:0); u.tt={g:W("tt",0,0,0).med??null,med:k.med??null,ci:k.ci||null}; u.ix={g:W("ix",0,0,0).med??null,med:W("ix",1,0,0).med??null}; u.ixx=stat(ok.filter(x=>x[1].ix).map(x=>({e:x[0].e,v:x[1].r-x[1].ix[1]})),h,1,null,0).med??null;
      u.late=ok.filter(x=>x[1].late).length; const ct=ok.reduce((p,x)=>p+(x[1].ct||0),0); u.cfail=ct?rd4(ok.reduce((p,x)=>p+(x[1].cf||0),0)/ct):null; return u; };
    if(opt.sim===false) continue;
    for(const k of ["gd","tn"]) for(const h of HS){ const u=o[k][h]=trade(Q.map(x=>[x,x[k][h]]),h,hash(key+k+h),true); T.push(u.mt); }
    for(const v in SENS){ o.se[v]={}; for(const h of HV){ const R=Q.map(x=>[x,x.se[v]&&x.se[v][h],x.gd[h]]), u=trade(R,h,1,false), c=R.filter(x=>x[1]&&x[2]&&x[1].st==="ok"&&x[2].st==="ok"); o.se[v][h]={ok:u.ok,tried:u.tried,cl:u.cl,net:u.net.med,mt:u.mt.med,tt:u.tt.med,moved:c.length?rd4(c.filter(x=>x[1].a!==x[2].a||x[1].px!==x[2].px).length/c.length):null}; } }
  }
  const tests=bh(T); return {rows:out,tests,sig:T.filter(o=>o.sig).length};
}
/* giả dược: ngày ngẫu nhiên của các mã đủ thanh khoản, không gắn với tin nào; chọn đều trên mọi cặp (mã, phiên) đủ điều kiện */
function pairs(D,from){ const L=[]; for(const c in D.px){ const O=own(D.px[c]); for(let p=60;p<O.k.length;p++) if(D.dates[O.k[p]]>=from&&liqAt(O,p)) L.push([c,p]); } return L; }
function fake(D,XF,c,p0,k){ const i=own(D.px[c]).k[p0]; return {c,key:"co-tuc",d:D.dates[i],t:"08:00:00",p0,i,sec:(D.info[c]||{}).i||null,fl:XF.floorAt(c,D.dates[i],D.floorCur[c]),intra:false,rec:[D.dates[i],"08:35:00"],ing:null,id:"z"+k}; }
function placebo(D,XF,from,opt={}){ const N=opt.n||PLC.n, L=opt.pairs||pairs(D,from), o={}; for(const h of H) o[h]={mt:[],tt:[],sec:[],ix:[]}; if(!L.length) return null;
  for(let s=0;s<(opt.seeds||PLC.seeds);s++){ const R=rng(101+s*7919), Z=[]; for(let k=0;k<N;k++){ const x=L[Math.floor(R()*L.length)]; Z.push(fake(D,XF,x[0],x[1],k)); } const M=measure(D,Z,XF,null,{sim:false});
    for(const h of H) for(const f of ["mt","tt","sec","ix"]) o[h][f].push(stat(M.filter(x=>x.m[h].st==="ok"&&x.m[h][f]!=null).map(x=>({e:x.e,v:x.m[h][f]})),h,s,null,f==="mt"||f==="tt"?300:0)); }
  const r={seeds:opt.seeds||PLC.seeds,n:N,limit:PLC,h:{}}; for(const h of H){ const q=r.h[h]={}; for(const f of ["mt","tt","sec","ix"]){ const X=o[h][f].filter(x=>x.med!=null), v=X.map(x=>x.med).sort((a,b)=>a-b); if(!v.length){ q[f]=null; continue; } q[f]={avg:rd4(v.reduce((a,b)=>a+b,0)/v.length),lo:v[0],hi:v[v.length-1]}; if(X[0].ci) q[f].miss=rd4(X.filter(x=>x.ci[0]>0||x.ci[1]<0).length/X.length); }
    /* đạt khi CẢ hai chuẩn cổ phiếu đều: lệch bình quân không quá ngưỡng, và tỷ lệ khoảng tin cậy không chứa 0 không quá ngưỡng */
    q.pass=["mt","tt"].every(f=>q[f]&&Math.abs(q[f].avg)<=PLC.bias&&q[f].miss<=PLC.miss)?1:0; } return r; }
module.exports={METHOD,MATCH,SENS,PLC,placebo,pairs,fake,prep,sharesOf,feat,matcher,oddMed,passive,rng,H,HS,HV,MIN_CL,MIN_NB,MIN_COV,SIM,NAME,keyOf,posOf,eventsOf,simulate,limitsAt,clusters,boot,stat,bh,measure,summarize,loadAll};

/* đọc kho → dữ liệu dùng chung cho lệnh chạy và công cụ chẩn đoán */
async function loadAll(DIR){
  const fs=require("fs"), path=require("path"), A=path.join(DIR,"a"), J=f=>JSON.parse(fs.readFileSync(f,"utf8").replace(/^\uFEFF/,"")), rd=p=>J(path.join(A,p)), has=p=>fs.existsSync(path.join(A,p)), opt=p=>has(p)?rd(p):null;
  const {classify}=await import("./scheduler/events.js"), man=rd("manifest.json"), F=Object.keys(man.files), uni=J(path.join(DIR,"universe.json")), XF=X0.create({transfers:X0.T},opt("floor.json")||{h:X0.H});
  const raw={shards:F.filter(f=>/^p\//.test(f)&&has(f)).map(rd),gone:opt("gone.json"),sec:opt("mi/sec.json"),uni,ix:rd("ix.json"),xf:XF}, sh=sharesOf({q:opt("q.json"),fspub:opt("fspub.json")}), load=cut=>{ const D=MI.load(raw,cut); D.sh=sh; return prep(D); };
  const rows=[].concat(...F.filter(f=>/^disc\//.test(f)&&has(f)).map(f=>rd(f).r||[])), from=rows.reduce((m,x)=>x[3]&&x[3]<m?x[3]:m,"9999"), st=opt("status.json"); return {A,man,raw,XF,D:load(),load,rows,from,classify,status:st&&st.s};
}
if(require.main===module) (async()=>{
  const fs=require("fs"), path=require("path"), t0=Date.now(), DIR=process.env.DATA_DIR||path.join(__dirname,"data"), {A,man,XF,D,load,rows,from,classify,status}=await loadAll(DIR);
  const {L:E,cnt}=eventsOf(rows,classify,D,XF), M=measure(D,E,XF,status,{keep:!!process.env.VERIFY}), S=summarize(M), at=new Date().toISOString().slice(0,16).replace("T"," ")+"Z", t1=Date.now(), plc=placebo(D,XF,from), t2=Date.now();
  /* kết luận: chuẩn chính có ý nghĩa sau hiệu chỉnh, cùng chiều với cổ phiếu thông thường, đủ giai đoạn, đủ độ phủ đối chứng, ổn định, và cửa sổ đã qua kiểm định ngày ngẫu nhiên */
  for(const k in S.rows) for(const h of H){ const u=S.rows[k].m[h]; u.firm=u.sig&&u.tt.med!=null&&Math.sign(u.tt.med)===Math.sign(u.med)&&u.nb>=MIN_NB&&u.cov>=MIN_COV&&u.stable!=="khong-on-dinh"&&plc.h[h].pass?1:0; }
  const o={v:2,at,method:Object.assign({match:MATCH,placebo:PLC,minNb:MIN_NB,minCov:MIN_COV,gap:GAP,boot:BOOT,fdr:FDR},METHOD),usable:Object.fromEntries(H.map(h=>[h,h!==60&&plc.h[h].pass?1:0])),placebo:plc,asOf:D.dates[D.N-1],from,events:E.length,afterLock:E.filter(e=>e.d>METHOD.locked).length,cnt,minClusters:MIN_CL,tests:S.tests,sig:S.sig,sim:SIM,sens:SENS,names:NAME,rows:S.rows,alertClock:"chưa có: kho chưa lưu giờ cảnh báo của từng tin",
    note:"Đây là thống kê mô tả quá khứ, không phải bằng chứng về hiệu quả đầu tư và không phải hiệu suất thực tế của VietStride."};
  const f=path.join(A,"mi/react.json"); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,JSON.stringify(o)); man.files["mi/react.json"]=fs.statSync(f).size; (man.status=man.status||{}).react="ok: "+at; fs.writeFileSync(path.join(A,"manifest.json"),JSON.stringify(man));
  if(process.env.VERIFY) fs.writeFileSync(path.join(DIR,"m9-raw.json"),JSON.stringify(M.filter(x=>x.liq).map(x=>({id:x.e.id,c:x.e.c,key:x.e.key,d:x.e.d,t:x.e.t,rec:x.e.rec,p0:x.e.p0,i:x.e.i,sec:x.e.sec,ctl:x.ctl,m:x.m,gd:x.gd}))));   // cho tools/m9-check.js
  if(process.env.VERIFY){ let n=0; const bad=[]; for(const q of [.45,.7,.9]){ const t=D.dates[Math.floor(D.N*q)], C=load(t), R=rows.filter(x=>x[3]<=t), Z=measure(C,eventsOf(R,classify,C,XF).L,XF,status), by=new Map(M.map(x=>[x.e.id,x]));
      /* kết quả đã chốt tại t phải y hệt khi có thêm dữ liệu sau t; cờ chồng lấn có thể đổi vì phụ thuộc sự kiện sau đó. Đối chứng mô phỏng chỉ so khi mọi lệnh đối chứng đã đóng tại t */
      for(const z of Z){ const x=by.get(z.e.id), P=[]; for(const k of ["m","gd","tn"]) for(const h in z[k]) P.push([k+h,z[k][h],x&&x[k][h],+h]); for(const v in z.se) for(const h in z.se[v]) P.push(["se."+v+h,z.se[v][h],x&&x.se[v]&&x.se[v][h],+h]);
        for(const [k,a,b,h] of P){ if(!a||a.st==="cho") continue; n++; const open=a.a!=null&&a.b+SIM.exitWait+h>=C.N, g=y=>JSON.stringify(Object.assign({},y,{ov:0},open?{mt:0,tt:0,ct:0,cf:0}:{})); if(!b||g(a)!==g(b)) bad.push([t,z.e.id,z.e.c,k,a,b]); } } }
    let early=0; for(const x of M) for(const k of ["gd","tn"]) for(const h of HS){ const s=x[k][h], rec=k==="gd"?x.e.rec:x.e.ing; if(s&&s.st==="ok"&&!(D.dates[s.a]>rec[0]||(D.dates[s.a]===rec[0]&&rec[1]<"09:00:00"))) early++; }
    console.log(`Cắt dữ liệu tại 3 ngày: so ${n} kết quả đã chốt, sai khác ${bad.length}; lệnh mô phỏng vào trước khi nhận tin: ${early}`); for(const b of bad.slice(0,8)) console.log("  "+JSON.stringify(b)); if(bad.length||early) process.exitCode=1; }
  const pp=x=>x==null?"—":(x*100).toFixed(2)+"%"; for(const h of H) console.log(`GIA-DUOC ${h} phiên, ${plc.seeds} hạt giống: `+["mt","tt","sec","ix"].map(f=>{ const q=plc.h[h][f]; return f+" "+(q?pp(q.avg)+" ["+pp(q.lo)+", "+pp(q.hi)+"]"+(q.miss!=null?" loại 0: "+pp(q.miss):""):"—"); }).join(" | ")+" → "+(plc.h[h].pass?"đạt":"CHƯA đạt"));
  console.log(`Phản ứng giá (${METHOD.id}): ${rows.length} công bố, ${E.length} sự kiện (${JSON.stringify(cnt)}); ${S.tests} phép so, ${S.sig} còn ý nghĩa sau hiệu chỉnh; ${Math.round(man.files["mi/react.json"]/1024)} KB; đo ${Math.round((t1-t0)/1000)} giây, giả dược ${Math.round((t2-t1)/1000)} giây`);
  for(const k in S.rows){ const x=S.rows[k]; for(const h of H){ const u=x.m[h]; console.log(["PU",k,h,"tin "+u.ok,"cụm "+u.cl,"khối "+(u.nb||0),"phủ "+pp(u.cov),"CHÍNH "+pp(u.med)+(u.ci?" ["+u.ci.map(pp)+"]":"")+(u.firm?"**":u.sig?"*":""),"thông thường "+pp(u.tt.med),"ngành "+pp(u.sec.med),"vni "+pp(u.ix.med),"rời sàn "+u.left,u.stable].join(" | ")); }
    for(const h of HS){ const u=x.gd[h]; console.log(["MP",k,h,`${u.ok}/${u.tried}`,"tuyệt đối "+pp(u.gross.med)+" → "+pp(u.net.med)+" (bq "+pp(u.net.avg)+")","so tương đồng "+pp(u.mt.g)+" → "+pp(u.mt.med)+(u.mt.ci?" ["+u.mt.ci.map(pp)+"]":"")+(u.mt.sig?"*":""),"so thông thường "+pp(u.tt.g)+" → "+pp(u.tt.med),"VNI "+pp(u.ix.g)+" → "+pp(u.ix.med),"đối chứng loại "+pp(u.cfail),JSON.stringify(u.fail)].join(" | ")); }
    for(const h of HV) console.log(["DN",k,h,"d35 "+pp(x.gd[h].net.med)+"/"+pp(x.gd[h].mt.med),...Object.keys(SENS).map(v=>v+" "+pp(x.se[v][h].net)+"/"+pp(x.se[v][h].mt)+" đổi "+pp(x.se[v][h].moved))].join(" | ")); }
})().catch(e=>{ console.log("::warning::Phản ứng giá theo sự kiện: "+e.stack); process.exit(1); });
