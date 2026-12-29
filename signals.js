/* VietStride: bộ tín hiệu sớm (giai đoạn 4). Phần tính toán thuần, không đụng tới trang.
   - Chỉ dùng dữ liệu có tại thời điểm xét (asOf): giá đến phiên asOf, công bố thông tin, khuyến nghị, sự kiện quyền có ngày ≤ asOf,
     số liệu quý chỉ dùng khi đã có ngày công bố báo cáo tài chính ≤ asOf. Nhờ vậy giai đoạn 6 chạy lại được cho mọi ngày trong quá khứ.
   - "Điểm" 0–100 là độ mạnh của tín hiệu theo quy tắc, CHƯA hiệu chỉnh, không phải xác suất.
   - Không mặc định tin tốt là giá tăng: mỗi tín hiệu có hướng của bản thân thông tin, còn giá đã phản ứng tới đâu được đánh giá riêng.
   Trình duyệt dùng qua window.VSSignals (cần nạp model.js trước); Node dùng qua require("./signals.js"). */
(function(root){
"use strict";
const VM=(typeof module==="object"&&module.exports)?require("./model.js"):root.VSModel;
const {DRV,drvGroupOf,clamp,num,median,sortedOf,pctOf,isoMinus,revisionsOf,consensusAt}=VM;
const XD=(typeof module==="object"&&module.exports)?require("./exchange.js"):root.VSExchange;   // lịch chuyển sàn, ngày tạm ngừng để chuyển

const VER="s2";                       // phiên bản bộ quy tắc, ghi vào từng tín hiệu để kiểm định theo phiên bản
const EV_DAYS=10;                     // tin, khuyến nghị, sự kiện: xét trong 10 ngày lịch gần nhất (sổ tín hiệu tự bỏ trùng theo mã định danh)
const LIQ=1000;                       // thanh khoản tối thiểu: GTGD bình quân 1 tỷ đồng/phiên (đơn vị kho: triệu đồng)
const TYPES={
  flow:{n:"Dòng tiền bất thường",d:"GTGD 5 phiên từ 1,8 lần bình quân 60 phiên trước đó, kèm vị trí đóng cửa trong biên độ phiên (dòng tiền Chaikin 5 phiên)."},
  vol:{n:"Khối lượng bất thường",d:"Khối lượng một phiên từ 3 lần bình quân 20 phiên và 2 lần bình quân 60 phiên; phân loại bứt phá, thủng nền, hấp thụ."},
  rot:{n:"Luân chuyển ngành",d:"Tỷ trọng GTGD của ngành trong 5 phiên so với 60 phiên trước đó, cùng mức vượt trội của trung vị giá ngành so với VN-Index."},
  rev:{n:"Thay đổi dự phóng",d:"CTCK nâng hoặc hạ giá mục tiêu từ 5%, đổi khuyến nghị, hoặc báo cáo mới lệch từ 10% so với đồng thuận của các CTCK khác. Thêm: báo cáo PDF nâng hoặc hạ dự phóng LNST, LNTT, EPS năm nay hoặc năm sau từ 5%, hoặc KQKD thấp, cao hơn dự phóng của CTCK."},
  policy:{n:"Chính sách",d:"Cần đọc văn bản chính sách bằng AI, chưa tự động hóa.",pending:true},
  com:{n:"Giá nguyên vật liệu",d:"Biến động 20 phiên của hàng hóa, tỷ giá vượt 1,5 độ lệch chuẩn của chính nó trong một năm; gán cho ngành theo chiều tác động."},
  sd:{n:"Cung cầu ngành",d:"Khi đa số doanh nghiệp trong ngành đã công bố quý: trung vị biên lợi nhuận gộp và doanh thu 4 quý gần nhất so với cùng kỳ cùng cải thiện hoặc cùng xấu đi."},
  deal:{n:"Hợp đồng lớn, backlog",d:"Công bố thông tin có ký hợp đồng, trúng thầu, đơn hàng. Chưa đánh giá được quy mô so với doanh thu (cần AI đọc văn bản)."},
  cat:{n:"Chất xúc tác",d:"Lợi nhuận 4 quý gần nhất tăng hoặc giảm vượt xu hướng, có lãi trở lại, cổ tức tiền cao, người nội bộ đăng ký mua, phát hành thêm."},
  risk:{n:"Rủi ro mới",d:"Bị đưa vào diện cảnh báo, kiểm soát, đình chỉ; ý kiến kiểm toán ngoại trừ; chậm nộp báo cáo; xử phạt; người nội bộ đăng ký bán; lợi nhuận 4 quý gần nhất chuyển lỗ; đòn bẩy tăng mạnh."}
};
const PRICED={
  chua:{n:"Chưa phản ánh",d:"Giá chưa đi theo hướng của thông tin so với ngành và VN-Index."},
  dang:{n:"Đang phản ánh",d:"Giá đã đi một phần theo hướng thông tin, hoặc khối lượng đã tăng trước khi có tin."},
  da:{n:"Đã phản ánh",d:"Giá đã vượt ngành từ 15%, hoặc từ 8% khi định giá đã ở vùng cao (hoặc thấp với tin xấu)."},
  nguoc:{n:"Phản ứng ngược chiều",d:"Giá đi ngược hướng thông tin từ 5% so với ngành: thị trường đang đánh giá khác."}
};

/* ---------- dựng dữ liệu ---------- */
const isoOfUnix=t=>new Date((+t+7*3600)*1000).toISOString().slice(0,10);
/* raw = {shards:[{t,s}] (tệp a/p), uni (universe.json), q, recs, ev, disc:[{r}], mk, fspub, ix (a/ix.json), xf (lịch chuyển sàn, mặc định exchange.js)} */
function build(raw){
  const ds=new Set(); for(const sh of raw.shards) for(const d of sh.t) ds.add(d);
  const dates=[...ds].sort(), N=dates.length, di={}; dates.forEach((d,i)=>di[d]=i);
  const px={}, mk=()=>new Array(N).fill(null);
  for(const sh of raw.shards){
    const ix=sh.t.map(d=>di[d]);
    for(const code in sh.s){
      const r=sh.s[code]; let P=px[code];
      if(!P) P=px[code]={o:mk(),c:mk(),h:mk(),l:mk(),raw:mk(),v:mk(),val:mk(),pe:mk()};
      for(let j=0;j<ix.length;j++){
        const i=ix[j], c=r.c[j]; if(!num(c)||!(c>0)) continue;
        const f=r.ac&&num(r.ac[j])?r.ac[j]/c:1;
        P.c[i]=c*f; P.raw[i]=c; P.o[i]=num(r.o[j])&&r.o[j]>0?r.o[j]*f:null; P.h[i]=num(r.h[j])?r.h[j]*f:c*f; P.l[i]=num(r.l[j])?r.l[j]*f:c*f;
        P.v[i]=num(r.v[j])?r.v[j]:0; P.val[i]=num(r.val[j])?r.val[j]:0; P.pe[i]=r.pe&&num(r.pe[j])?r.pe[j]:null;
      }
    }
  }
  /* Mã tạm ngừng để chuyển sàn: ngày ngừng không phải phiên của mã đó. Giá giữ giá đóng cửa trước đó (để đo lợi nhuận qua đoạn ngừng),
     khối lượng, GTGD, giá mở cửa để trống (không vào lệnh được, không tính là thanh khoản bằng 0). hal: các vị trí ngừng. */
  const X=raw.xf||XD||null;
  if(X) for(const t of X.T) for(const code of t.codes){ const P=px[code]; if(!P) continue;
    for(const d of t.halt||[]){ const i=di[d]; if(i==null||P.v[i]>0) continue; let k=i-1; while(k>=0&&!num(P.c[k])) k--; if(k<0) continue;
      (P.hal=P.hal||new Set()).add(i); P.c[i]=P.c[k]; P.raw[i]=P.raw[k]; P.o[i]=P.h[i]=P.l[i]=P.v[i]=P.val[i]=null; P.pe[i]=P.pe[k]; } }
  const info={};
  for(const s of (raw.uni&&raw.uni.stocks)||[]) info[s.c]={n:s.n,f:s.f,i:s.i,i4:s.i4,mcap:s.fu&&s.fu.mcap};
  const idx=mk(), I=raw.uni&&raw.uni.indices&&raw.uni.indices.VNINDEX;
  const idxo=mk(), V=raw.ix&&raw.ix.VNINDEX;                    // VN-Index 5 năm trong kho (a/ix.json); thiếu thì dùng 1 năm trong universe.json
  if(V) V.t.forEach((d,j)=>{ const i=di[d]; if(i!=null&&num(V.c[j])){ idx[i]=V.c[j]; idxo[i]=num(V.o[j])?V.o[j]:null; } });
  else if(I) I.t.forEach((t,j)=>{ const i=di[isoOfUnix(t)]; if(i!=null&&num(I.c[j])){ idx[i]=I.c[j]; idxo[i]=num(I.o[j])?I.o[j]:null; } });
  const recs={};
  for(const x of (raw.recs&&raw.recs.r)||[]) (recs[x[0]]=recs[x[0]]||[]).push([x[1],x[2],x[3],x[4],x[5],x[6]]);
  const disc=[]; for(const f of raw.disc||[]) for(const x of f.r||[]) if(x[3]) disc.push(x);
  disc.sort((p,q)=>p[3]<q[3]?-1:p[3]>q[3]?1:0);                 // sắp theo ngày để tìm nhanh cửa sổ ngày
  const sectors={}; for(const c in info){ const k=info[c].i; if(k&&px[c]) (sectors[k]=sectors[k]||[]).push(c); }
  const fcr={}; for(const e of (raw.fcr&&raw.fcr.e)||[]) if(e&&e.c&&e.dir) (fcr[e.c]=fcr[e.c]||[]).push(e);   // thay đổi dự phóng từ báo cáo PDF (fc-run.js)
  return {dates,di,N,px,info,idx,idxo,recs,disc,sectors,q:(raw.q&&raw.q.s)||{},ev:raw.ev||{},mk:(raw.mk&&raw.mk.s)||{},fspub:raw.fspub||{},fcr:fcr,X};
}

/* ---------- tiện ích chuỗi giá ---------- */
const mean=(a,s,e)=>{ let t=0,k=0; for(let i=Math.max(0,s);i<e;i++) if(num(a[i])){ t+=a[i]; k++; } return k?t/k:null; };
const sum=(a,s,e)=>{ let t=0; for(let i=Math.max(0,s);i<e;i++) if(num(a[i])) t+=a[i]; return t; };
const ret=(c,a,b)=>a>=0&&num(c[a])&&num(c[b])&&c[a]>0?c[b]/c[a]-1:null;
const liquid=(P,i)=>{ const m=mean(P.val,i-60,i); return m!=null&&m>=LIQ; };
/* chuỗi của mã sau khi bỏ các ngày tạm ngừng để chuyển sàn, và vị trí của phiên i trong chuỗi đó; null nếu i là ngày ngừng */
function live(P,i){
  if(!P.hal) return {P,i}; if(P.hal.has(i)) return null;
  if(!P._lv){ const keep=[], pos={}; for(let k=0;k<P.c.length;k++) if(!P.hal.has(k)){ pos[k]=keep.length; keep.push(k); }
    const Q={}; for(const f of ["o","c","h","l","raw","v","val","pe"]) Q[f]=keep.map(k=>P[f][k]); P._lv={Q,pos}; }
  return {P:P._lv.Q,i:P._lv.pos[i]};
}
const prevLive=(P,i)=>{ let k=i-1; if(P.hal) while(k>=0&&P.hal.has(k)) k--; return k; };
/* tổng trong [s,e), quy về đủ số phiên khi mã có ngày tạm ngừng để chuyển sàn trong khoảng đó (không coi ngày ngừng là 0) */
const sumLive=(P,a,s,e)=>{ const t=sum(a,s,e); if(!P.hal) return t; let h=0; for(const k of P.hal) if(k>=s&&k<e) h++; const n=e-Math.max(0,s); return h&&n>h?t*n/(n-h):t; };
const lastIdx=(D,iso)=>{ let lo=0,hi=D.N-1,r=-1; while(lo<=hi){ const m=(lo+hi)>>1; if(D.dates[m]<=iso){ r=m; lo=m+1; } else hi=m-1; } return r; };
const r2=x=>num(x)?Math.round(x*1e4)/1e4:null;
const sc=x=>Math.round(clamp(x,0,100));
const vn=x=>String(x).replace(".",",");
const LN4="Lợi nhuận 4 quý gần nhất ";
/* Sổ tín hiệu trước 29/12/2026 ghi "Lợi nhuận quý", "Quý ... chuyển sang lỗ", "Quý ... có lãi trở lại" cho số cộng dồn 4 quý. Sổ giữ nguyên; chỉ đổi tên khi hiển thị. */
const relabel=ti=>String(ti).replace(/^Quý (\d\/\d{4})(?=: trung vị biên gộp ngành )/,"4 quý gần nhất (đến quý $1)").replace(/^Lợi nhuận quý (\d\/\d{4}) (?=tăng|giảm)/,LN4+"(đến quý $1) ").replace(/^Quý (\d\/\d{4}) (?=chuyển sang lỗ|có lãi trở lại)/,LN4+"(đến quý $1) ");
const qMinus4=q=>(+q.slice(0,4)-1)+q.slice(4);
const qPrev=q=>{ const y=+q.slice(0,4), m=+q.slice(5,7); return m===3?(y-1)+"-12-31":y+"-"+["","","","","","","03-31","","","06-30","","","09-30"][m]; };
function secRet(D,sec,a,b,except){
  const L=[]; for(const c of D.sectors[sec]||[]){ if(c===except) continue; const P=D.px[c]; if(!liquid(P,a)) continue; const r=ret(P.c,a,b); if(r!=null) L.push(r); }
  return L.length>=3?median(L):null;
}

/* ---------- mức đã phản ánh vào giá ----------
   Xét từ 20 phiên trước sự kiện đến phiên asOf: lợi nhuận vượt trội so với trung vị ngành (thiếu ngành thì so với VN-Index),
   khối lượng 5 phiên trước sự kiện so với 60 phiên trước đó (rò rỉ thông tin), vị trí P/E trong lịch sử có được, khoảng cách tới giá mục tiêu đồng thuận. */
function pricedIn(D,code,iEv,iNow,dir){
  const P=D.px[code]; if(!P) return null;
  const i0=Math.max(0,iEv-20), r=ret(P.c,i0,iNow), ri=ret(D.idx,i0,iNow), info=D.info[code]||{};
  const rs=info.i?secRet(D,info.i,i0,iNow,code):null;
  const exI=r!=null&&ri!=null?r-ri:null, exS=r!=null&&rs!=null?r-rs:null, ex=exS!=null?exS:exI;
  const v5=mean(P.v,iEv-5,iEv), v60=mean(P.v,iEv-65,iEv-5), leak=v5!=null&&v60?v5/v60:null;
  const pes=[]; for(let i=0;i<=iNow;i++) if(num(P.pe[i])&&P.pe[i]>0) pes.push(P.pe[i]);
  const peNow=num(P.pe[iNow])&&P.pe[iNow]>0?P.pe[iNow]:null;
  const peP=peNow!=null&&pes.length>=120?pctOf(sortedOf(pes),peNow):null;
  const cons=D.recs[code]?consensusAt(D.recs[code],D.dates[iNow]):null;
  const gapT=cons&&cons.enough&&P.raw[iNow]?cons.avg/P.raw[iNow]-1:null;
  const o={r:r2(r),exI:r2(exI),exS:r2(exS),leak:r2(leak),peP:r2(peP),gapT:r2(gapT),px:P.raw[iNow],pxD:D.dates[iNow],idx:D.idx[iNow]};
  o.cls=classify(dir,ex,leak,peP,gapT);
  return o;
}
function classify(dir,ex,leak,peP,gapT){
  if(!dir||ex==null) return null;
  const m=dir*ex, hot=dir>0?(peP!=null&&peP>=.8)||(gapT!=null&&gapT<=.05):(peP!=null&&peP<=.2)||(gapT!=null&&gapT>=.3);
  if(m<=-.05) return "nguoc";
  if(m>=.15||(m>=.08&&hot)) return "da";
  if(m>=.04||(leak!=null&&leak>=1.8)) return "dang";
  return "chua";
}
function pricedGroup(D,codes,iEv,iNow,dir){
  const i0=Math.max(0,iEv-20), L=[];
  for(const c of codes){ const P=D.px[c]; if(!P||!liquid(P,i0)) continue; const r=ret(P.c,i0,iNow); if(r!=null) L.push(r); }
  const r=L.length>=3?median(L):null, ri=ret(D.idx,i0,iNow), ex=r!=null&&ri!=null?r-ri:null;
  return {r:r2(r),exI:r2(ex),n:L.length,idx:D.idx[iNow],pxD:D.dates[iNow],cls:classify(dir,ex,null,null,null)};
}

/* ---------- 1, 2: dòng tiền và khối lượng ---------- */
function flowAt(P,i){
  const V=live(P,i); if(!V) return null; P=V.P; i=V.i;
  if(i<70||!num(P.c[i])) return null;
  const a60=mean(P.val,i-65,i-4); if(a60==null||a60<LIQ) return null;
  const s5=sum(P.val,i-4,i+1), r5=s5/(5*a60); if(r5<1.8) return null;
  let mf=0,vv=0; for(let k=i-4;k<=i;k++){ const h=P.h[k],l=P.l[k],c=P.c[k]; if(!num(c)||!(h>l)) continue; mf+=((2*c-h-l)/(h-l))*P.val[k]; vv+=P.val[k]; }
  const cmf=vv?mf/vv:0, r=ret(P.c,i-5,i);
  const dir=cmf>=.15&&r>0?1:cmf<=-.15&&r<0?-1:0;
  return dir?{dir,r5,cmf,r}:null;
}
function volAt(P,i){
  const V=live(P,i); if(!V) return null; P=V.P; i=V.i;
  if(i<65||!num(P.c[i])) return null;
  const a20=mean(P.v,i-20,i), a60=mean(P.v,i-60,i), vr=a20?P.v[i]/a20:0;
  if(!(vr>=3&&P.v[i]>=2*a60)) return null;
  const l20=mean(P.val,i-20,i); if(l20==null||l20<LIQ) return null;
  let hi=-Infinity,lo=Infinity; for(let k=i-20;k<i;k++){ if(num(P.h[k])) hi=Math.max(hi,P.h[k]); if(num(P.l[k])) lo=Math.min(lo,P.l[k]); }
  const r=ret(P.c,i-1,i); if(r==null) return null;
  let kind,dir;
  if(P.c[i]>hi&&r>0){ kind="bứt phá đỉnh 20 phiên"; dir=1; }
  else if(P.c[i]<lo&&r<0){ kind="thủng đáy 20 phiên"; dir=-1; }
  else if(Math.abs(r)<.02){ kind="giá đi ngang, có thể đang hấp thụ hoặc phân phối"; dir=0; }
  else { kind=r>0?"tăng mạnh":"giảm mạnh"; dir=r>0?1:-1; }
  return {dir,vr,r,kind,brk:Math.abs(dir)===1&&/đỉnh|đáy/.test(kind)};
}

/* ---------- 3: luân chuyển ngành ---------- */
function rotAt(D,sec,i){
  if(i<70) return null;
  let s5=0,s60=0,t5=0,t60=0; const top=[];
  const TT=D._tot||(D._tot={});                                  // tổng GTGD toàn thị trường theo phiên, tính một lần
  if(!TT[i]){ let a5=0,a60=0; for(const c in D.px){ const P=D.px[c]; a5+=sumLive(P,P.val,i-4,i+1); a60+=sumLive(P,P.val,i-64,i-4); } TT[i]=[a5,a60]; }
  t5=TT[i][0]; t60=TT[i][1];
  const L=[]; let lack=0;                                         // GTGD bình quân của mã mất bản ghi đúng phiên i (hôm trước còn): ngành thiếu quá 5% thì không kết luận
  for(const c of D.sectors[sec]||[]){ const P=D.px[c]; if(!liquid(P,i-4)) continue; const a=sumLive(P,P.val,i-4,i+1), b=sumLive(P,P.val,i-64,i-4); s5+=a; s60+=b; if(!num(P.c[i])&&num(P.c[i-1])&&!(P.hal&&P.hal.has(i))) lack+=b; const r=ret(P.c,i-5,i); if(r!=null) L.push(r); top.push([c,a]); }
  if(L.length<5||!t5||!t60||!s60||lack>s60*.05) return null;
  const ratio=(s5/t5)/(s60/t60), rs=median(L)-(ret(D.idx,i-5,i)??0);
  const dir=ratio>=1.3&&rs>=.01?1:ratio>=1.3&&rs<=-.01?-1:ratio<=.7&&rs<=-.01?-1:0;
  return dir?{dir,ratio,rs,share:s5/t5,n:L.length,top:top.sort((p,q)=>q[1]-p[1]).slice(0,6).map(x=>x[0])}:null;
}

/* ---------- 6: giá nguyên vật liệu, tỷ giá ---------- */
function comAt(series,asOf){
  const a=(series||[]).filter(p=>p[0]<=asOf&&num(p[1])&&p[1]>0); if(a.length<140) return null;
  const ch=[]; for(let k=20;k<a.length;k++) ch.push(a[k][1]/a[k-20][1]-1);
  const z=k=>{ const h=ch.slice(Math.max(0,k-250),k); if(h.length<100) return null; const m=h.reduce((p,x)=>p+x,0)/h.length, sd=Math.sqrt(h.reduce((p,x)=>p+(x-m)**2,0)/h.length); return sd?(ch[k]-m)/sd:null; };
  const k=ch.length-1, zn=z(k), zp=z(k-1);
  if(zn==null||Math.abs(zn)<1.5||(zp!=null&&Math.abs(zp)>=1.5&&Math.sign(zp)===Math.sign(zn))) return null;
  return {z:zn,chg:ch[k],d:a[a.length-1][0],v:a[a.length-1][1]};
}
const COM_N={GEN1ST_BRENT_OIL:"Dầu Brent",GEN1ST_WTI_OIL:"Dầu WTI",GEN1ST_N_GAS:"Khí tự nhiên",HRC_3MM_EXPORT:"Thép cuộn cán nóng xuất khẩu",GEN1ST_TIO:"Quặng sắt (SGX)",SPOT_IRON_QINGDAO:"Quặng sắt Thanh Đảo",SPOT_GOLDS:"Vàng",GEN1ST_RUB_TCM:"Cao su Tocom",GEN1ST_RUB_SHAI:"Cao su Thượng Hải",GEN1ST_SUGAR11:"Đường thô số 11",GEN1ST_COTTON2:"Bông",GEN1ST_COFF_C:"Cà phê arabica",GEN1ST_COPPER:"Đồng",GEN1ST_ALUMI:"Nhôm",GEN1ST_SOY_MEAL:"Khô đậu tương",GEN1ST_CORN:"Ngô",USD_VND:"Tỷ giá USD/VND",CNY_VND:"Tỷ giá CNY/VND",DXY:"Chỉ số đô la Mỹ (DXY)",UST10Y:"Lợi suất TPCP Mỹ 10 năm"};

/* ---------- 8, 10: tin công bố (lọc theo từ khóa tiêu đề) ---------- */
const RX_DEAL=/trúng thầu|gói thầu|đơn hàng|hợp đồng (EPC|thi công|xây lắp|cung cấp|cung ứng|mua bán|xuất khẩu|thuê|chuyển nhượng|tổng thầu|nguyên tắc|khung)|ký (kết )?hợp đồng/i;
const RX_DEAL_NO=/kiểm toán|soát xét|ngân hàng|cho vay|vay vốn|ủy quyền|hạn mức|tín dụng|bảo lãnh|liên quan|nội bộ|lao động|tư vấn|đại lý phát hành|lưu ký|trái phiếu/i;
const RX_RISK=[
  [/(đưa|chuyển)[^,;]{0,40}diện (bị )?(cảnh báo|kiểm soát|kiểm soát đặc biệt|hạn chế giao dịch)|đình chỉ giao dịch|tạm ngừng giao dịch|hủy (bỏ )?niêm yết|hủy đăng ký giao dịch/i,"Bị cảnh báo, kiểm soát, đình chỉ hoặc hủy niêm yết",70],
  [/ngoại trừ|từ chối (đưa ra )?ý kiến|không (thể )?đưa ra ý kiến|hoạt động liên tục/i,"Ý kiến kiểm toán có vấn đề",65],
  [/chậm nộp|chậm công bố báo cáo tài chính|không nộp báo cáo/i,"Chậm nộp báo cáo",45],
  [/xử phạt|vi phạm hành chính|khởi tố|bắt (tạm )?giam|truy tố|phong tỏa|cưỡng chế/i,"Xử phạt, pháp lý",60]
];
const RX_RISK_NO=/ra khỏi diện|duy trì|giải trình|khắc phục|chứng quyền|trái phiếu|nhắc nhở/i;
const RX_INS=/đăng ký (mua|bán) ([\d.,]+) ?CP/i;

/* ---------- bộ dò chính ----------
   D: kết quả build; opt.iNow: phiên xét (mặc định phiên cuối); opt.look: số phiên gần nhất xét cho tín hiệu thị trường (để bù ngày bị lỡ). */
function detect(D,opt={}){
  const iNow=opt.iNow??D.N-1, asOf=D.dates[iNow], look=opt.look||1, from=isoMinus(asOf,EV_DAYS), out=[];
  const add=(s,pr)=>{ if(s.code&&!liquid(D.px[s.code],iNow+1)) return; s.p=pr; s.v=VER; out.push(s); };   // mã thanh khoản dưới 1 tỷ/phiên: bỏ qua
  /* 1, 2 */
  for(const code in D.px){
    if(!D.info[code]) continue;
    const P=D.px[code];
    for(let i=Math.max(0,iNow-look+1);i<=iNow;i++){
      const f=flowAt(P,i);
      if(f&&!flowAt(P,prevLive(P,i))) add({id:"flow|"+code+"|"+D.dates[i],t:"flow",code,d:D.dates[i],dir:f.dir,
        sc:sc(35+15*Math.min(f.r5-1.8,2)+60*Math.abs(f.cmf)),
        ti:(f.dir>0?"Tiền vào mạnh 5 phiên":"Tiền rút mạnh 5 phiên")+": GTGD gấp "+f.r5.toFixed(1).replace(".",",")+" lần bình quân, đóng cửa "+(f.dir>0?"gần đỉnh":"gần đáy")+" phiên",
        x:{r5:r2(f.r5),cmf:r2(f.cmf),r:r2(f.r)}},pricedIn(D,code,i,iNow,f.dir));
      const v=volAt(P,i);
      if(v) add({id:"vol|"+code+"|"+D.dates[i],t:"vol",code,d:D.dates[i],dir:v.dir,
        sc:sc(30+12*Math.min(v.vr-3,4)+(v.brk?15:0)),
        ti:"Khối lượng gấp "+v.vr.toFixed(1).replace(".",",")+" lần bình quân 20 phiên, "+v.kind+" ("+(v.r>=0?"+":"")+(v.r*100).toFixed(1).replace(".",",")+"%)",
        x:{vr:r2(v.vr),r:r2(v.r)}},v.dir?pricedIn(D,code,i,iNow,v.dir):null);
    }
  }
  /* 3 */
  for(const sec in D.sectors){
    for(let i=Math.max(0,iNow-look+1);i<=iNow;i++){
      const r=rotAt(D,sec,i); if(!r) continue;
      const p=rotAt(D,sec,i-1); if(p&&p.dir===r.dir) continue;
      add({id:"rot|"+sec+"|"+D.dates[i],t:"rot",g:sec,codes:r.top,d:D.dates[i],dir:r.dir,
        sc:sc(35+60*Math.min(Math.abs(r.ratio-1)-.3,.7)+300*Math.min(Math.abs(r.rs),.1)),
        ti:(r.dir>0?"Dòng tiền đổ vào ngành":"Dòng tiền rời ngành")+": tỷ trọng GTGD gấp "+r.ratio.toFixed(2).replace(".",",")+" lần, trung vị giá ngành "+(r.rs>=0?"hơn":"kém")+" VN-Index "+Math.abs(r.rs*100).toFixed(1).replace(".",",")+" điểm % trong 5 phiên",
        x:{ratio:r2(r.ratio),rs:r2(r.rs),share:r2(r.share),n:r.n}},pricedGroup(D,D.sectors[sec],i,iNow,r.dir));
    }
  }
  /* 4 */
  for(const code in D.recs){
    if(!D.info[code]||!D.px[code]) continue;
    const rows=D.recs[code].filter(x=>x[3]<=asOf);
    for(const e of revisionsOf(rows,asOf).events){
      if(e.date<from) break;
      const iEv=lastIdx(D,e.date); if(iEv<0) continue;
      let dir=0,why="",s=0;
      if(e.dir==="up"||e.dir==="down"){
        if(Math.abs(e.chg)>=.05){ dir=Math.sign(e.chg); s=40+200*Math.min(Math.abs(e.chg),.3); why=(dir>0?"nâng":"hạ")+" giá mục tiêu "+Math.abs(e.chg*100).toFixed(0)+"% ("+vn(e.prevTarget)+" → "+vn(e.target)+")"; }
        if(e.rec==="upgrade"||e.rec==="downgrade"){ const d2=e.rec==="upgrade"?1:-1; if(!dir){ dir=d2; s=45; why=(d2>0?"nâng":"hạ")+" khuyến nghị lên "+e.type; } else if(d2===dir){ s+=15; why+=", "+(d2>0?"nâng":"hạ")+" khuyến nghị"; } }
      }
      if(!dir){
        const others=rows.filter(x=>x[0]!==e.firm), cons=consensusAt(others,isoMinus(e.date,1));
        if(cons.enough&&e.target>0){ const g=e.target/cons.avg-1; if(Math.abs(g)>=.1){ dir=Math.sign(g); s=35+150*Math.min(Math.abs(g),.3); why="mục tiêu "+vn(e.target)+" "+(g>0?"cao":"thấp")+" hơn đồng thuận "+cons.n+" CTCK khác "+Math.abs(g*100).toFixed(0)+"%"; } }
      }
      if(!dir) continue;
      add({id:"rev|"+code+"|"+e.firm+"|"+e.date,t:"rev",code,d:e.date,dir,sc:sc(s),ti:e.firm+" "+why,
        x:{firm:e.firm,type:e.type,target:e.target,prev:e.prevTarget??null,chg:r2(e.chg)}},pricedIn(D,code,iEv,iNow,dir));
    }
  }
  /* 4b: báo cáo PDF của CTCK: nâng, hạ dự phóng lợi nhuận; KQKD lệch dự phóng (giá mục tiêu đã có ở mục 4) */
  const MN={np:"LNST",pbt:"LNTT",eps:"EPS",rev:"doanh thu"};
  for(const code in D.fcr||{}){
    if(!D.info[code]||!D.px[code]) continue;
    for(const e of D.fcr[code]){
      if(e.d<from||e.d>asOf) continue;
      const iEv=lastIdx(D,e.d); if(iEv<0) continue;
      let s=0, why="";
      if(e.m&&e.m[7]==="v"&&e.m[0]!=="rev"&&Math.abs(e.m[4])>=.05&&Math.sign(e.m[4])===e.dir){   // chỉ dự phóng đã xác minh (fc-verify.js), số chưa xác minh không tính điểm
        s=45+200*Math.min(Math.abs(e.m[4]),.3);
        why=(e.dir>0?"nâng":"hạ")+" dự phóng "+MN[e.m[0]]+" "+e.m[1]+" "+Math.round(Math.abs(e.m[4])*100)+"% ("+Math.round(e.m[2]).toLocaleString("vi-VN")+" → "+Math.round(e.m[3]).toLocaleString("vi-VN")+(e.m[0]==="eps"?" đồng)":" tỷ)");
      } else if(e.ev&&e.ev===e.dir){ s=40; why="KQKD "+(e.ev>0?"cao":"thấp")+" hơn dự phóng"; }
      if(!s) continue;
      add({id:"rev|"+code+"|pdf|"+e.br+"|"+e.d+"|"+e.id,t:"rev",code,d:e.d,dir:e.dir,sc:sc(s),ti:e.br+" "+why,
        src:e.u?{url:e.u+(e.m&&e.m[5]?"#page="+e.m[5]:""),name:"Báo cáo PDF của "+e.br}:undefined,
        x:{firm:e.br,pdf:1,m:e.m||null,ev:e.ev??null}},pricedIn(D,code,iEv,iNow,e.dir));
    }
  }
  /* 6 */
  for(const id in D.mk){
    const m=comAt(D.mk[id],asOf); if(!m||m.d<from) continue;
    const iEv=lastIdx(D,m.d); if(iEv<0) continue;
    for(const g of DRV){
      const spec=g.d.find(x=>x[0]==="com:"+id||x[0]==="fx:"+id); if(!spec) continue;
      const codes=g.codes||Object.keys(D.info).filter(c=>g.i4&&g.i4.includes(D.info[c].i4)&&D.px[c]);
      const dir=spec[1]*Math.sign(m.chg);
      add({id:"com|"+g.n+"|"+id+"|"+m.d,t:"com",g:g.n,codes,d:m.d,dir,sc:sc(35+25*Math.min(Math.abs(m.z)-1.5,2)),
        ti:(COM_N[id]||id)+" "+(m.chg>=0?"tăng":"giảm")+" "+Math.abs(m.chg*100).toFixed(1).replace(".",",")+"% trong 20 phiên ("+m.z.toFixed(1).replace(".",",")+" độ lệch chuẩn), tác động "+(spec[1]>0?"thuận":"nghịch")+" với ngành",
        x:{s:id,chg:r2(m.chg),z:r2(m.z),v:m.v}},pricedGroup(D,codes,iEv,iNow,dir));
    }
  }
  /* 7: doanh thu (mã 52016) và biên gộp (mã 53006) của VNDirect đều là số 4 quý gần nhất, không phải riêng quý */
  const byI4={}; for(const c in D.info){ const k=D.info[c].i4; if(k&&D.q[c]) (byI4[k]=byI4[k]||[]).push(c); }
  for(const k in byI4){
    const qs={}; for(const c of byI4[k]){ const fp=D.fspub[c]||{}; for(const q in fp) if(fp[q].slice(0,10)<=asOf) (qs[q]=qs[q]||[]).push([c,fp[q].slice(0,10)]); }
    const Q=Object.keys(qs).sort().pop(); if(!Q) continue;
    const pub=qs[Q].sort((p,q)=>p[1]<q[1]?-1:1), need=Math.max(4,Math.ceil(byI4[k].length/2)); if(pub.length<need) continue;
    const dEv=pub[need-1][1]; if(dEv<from) continue;
    const rg=[],gd=[],codes=[];
    for(const [c] of pub){ const s=D.q[c], Qp=qMinus4(Q); codes.push(c);
      if(s.rev&&s.rev[Q]>0&&s.rev[Qp]>0) rg.push(s.rev[Q]/s.rev[Qp]-1);
      if(s.gm&&num(s.gm[Q])&&num(s.gm[Qp])&&s.gm[Q]!==0&&s.gm[Qp]!==0) gd.push(s.gm[Q]-s.gm[Qp]); }
    if(rg.length<4||gd.length<4) continue;
    const mr=median(rg), mg=median(gd), up=gd.filter(x=>x>0).length/gd.length;
    const dir=mg>=.02&&mr>=.05&&up>=.6?1:mg<=-.02&&mr<=0&&up<=.4?-1:0; if(!dir) continue;
    const iEv=lastIdx(D,dEv); if(iEv<0) continue;
    add({id:"sd|"+k+"|"+Q,t:"sd",g:k,codes,d:dEv,dir,sc:sc(35+500*Math.min(Math.abs(mg),.06)+60*Math.min(Math.abs(mr),.3)),
      ti:"4 quý gần nhất (đến quý "+Q.slice(5,7)/3+"/"+Q.slice(0,4)+"): trung vị biên gộp ngành "+(mg>=0?"tăng":"giảm")+" "+Math.abs(mg*100).toFixed(1).replace(".",",")+" điểm %, doanh thu "+(mr>=0?"+":"")+(mr*100).toFixed(0)+"% so với cùng kỳ ("+pub.length+"/"+byI4[k].length+" doanh nghiệp đã công bố)",
      x:{q:Q,mg:r2(mg),mr:r2(mr),up:r2(up),n:pub.length,of:byI4[k].length}},pricedGroup(D,codes,iEv,iNow,dir));
  }
  /* 9a, 10: lợi nhuận 4 quý gần nhất (np = mã 52015 của VNDirect, cộng dồn 4 quý, không phải riêng quý) và đòn bẩy */
  for(const code in D.q){
    if(!D.info[code]||!D.px[code]) continue;
    const fp=D.fspub[code]||{}, Q=Object.keys(fp).filter(q=>fp[q].slice(0,10)<=asOf).sort().pop(); if(!Q) continue;
    const dEv=fp[Q].slice(0,10); if(dEv<from) continue;
    const iEv=lastIdx(D,dEv); if(iEv<0) continue;
    const s=D.q[code], np=s.np||{}, Qp=qMinus4(Q), a=np[Q], b=np[Qp];
    if(num(a)&&num(b)){
      if(b>0&&Math.max(Math.abs(a),b)>=20e9){
        const g=a/b-1, base=[]; let q=Q; for(let k=0;k<4;k++){ q=qPrev(q); const x=np[q],y=np[qMinus4(q)]; if(num(x)&&y>0) base.push(x/y-1); }
        const bm=base.length>=2?median(base):0;
        if(a<0) add({id:"risk|"+code+"|lo|"+Q,t:"risk",code,d:dEv,dir:-1,sc:65,ti:LN4+"(đến quý "+Q.slice(5,7)/3+"/"+Q.slice(0,4)+") chuyển sang lỗ "+(a/1e9).toFixed(0)+" tỷ (cùng kỳ lãi "+(b/1e9).toFixed(0)+" tỷ)",x:{q:Q,np:a,np4:b}},pricedIn(D,code,iEv,iNow,-1));
        else if(Math.abs(g)>=.3&&Math.abs(g-bm)>=.25&&Math.sign(g)===Math.sign(g-bm))
          add({id:"cat|"+code+"|lnq|"+Q,t:"cat",code,d:dEv,dir:Math.sign(g),sc:sc(30+20*Math.min(Math.abs(g),2)/2+30*Math.min(Math.abs(g-bm),1)),
            ti:LN4+"(đến quý "+Q.slice(5,7)/3+"/"+Q.slice(0,4)+") "+(g>0?"tăng":"giảm")+" "+Math.abs(g*100).toFixed(0)+"% so với cùng kỳ, xu hướng 4 quý trước "+(bm>=0?"+":"")+(bm*100).toFixed(0)+"%",
            x:{q:Q,g:r2(g),base:r2(bm),np:a}},pricedIn(D,code,iEv,iNow,Math.sign(g)));
      } else if(b<=0&&a>=10e9) add({id:"cat|"+code+"|lai|"+Q,t:"cat",code,d:dEv,dir:1,sc:55,ti:LN4+"(đến quý "+Q.slice(5,7)/3+"/"+Q.slice(0,4)+") có lãi trở lại "+(a/1e9).toFixed(0)+" tỷ (cùng kỳ "+(b/1e9).toFixed(0)+" tỷ)",x:{q:Q,np:a,np4:b}},pricedIn(D,code,iEv,iNow,1));
    }
    const de=s.de||{}, isF=/Ngân hàng|Dịch vụ tài chính|Bảo hiểm/.test(D.info[code].i||"");
    if(!isF&&num(de[Q])&&num(de[Qp])&&de[Q]>=1.5&&de[Q]-de[Qp]>=.5)
      add({id:"risk|"+code+"|de|"+Q,t:"risk",code,d:dEv,dir:-1,sc:sc(40+20*Math.min(de[Q]-de[Qp],2)),ti:"Nợ vay trên vốn chủ tăng từ "+de[Qp].toFixed(2).replace(".",",")+" lên "+de[Q].toFixed(2).replace(".",",")+" lần so với cùng kỳ",x:{q:Q,de:de[Q],de4:de[Qp]}},pricedIn(D,code,iEv,iNow,-1));
  }
  /* 9b: sự kiện quyền mới công bố */
  for(const code in D.ev){
    if(!D.info[code]||!D.px[code]) continue;
    for(const e of D.ev[code]){
      const dd=e[8]; if(!dd||dd<from||dd>asOf) continue;
      const iEv=lastIdx(D,dd); if(iEv<0) continue;
      const px=D.px[code].raw[iEv], typ=e[2];
      if(typ==="DIVIDEND"&&num(e[6])&&px){ const y=e[6]/(px*1000); if(y<.03) continue;
        add({id:"cat|"+code+"|ev|"+e[0],t:"cat",code,d:dd,dir:1,sc:sc(30+400*Math.min(y,.1)),ti:"Cổ tức tiền "+e[6]+" đ/cp, bằng "+(y*100).toFixed(1).replace(".",",")+"% thị giá"+(e[9]?", ngày GDKHQ "+e[9]:""),x:{ev:typ,div:e[6],y:r2(y)}},pricedIn(D,code,iEv,iNow,1)); }
      else if(typ==="ISSUE"||typ==="STOCKDIV"||typ==="KINDDIV")
        add({id:"cat|"+code+"|ev|"+e[0],t:"cat",code,d:dd,dir:0,sc:25,ti:e[3]+": "+(e[4]||""),x:{ev:typ,ratio:e[5]}},null);
    }
  }
  /* 8, 9c, 10: tin công bố */
  let k0=0,k1=D.disc.length; while(k0<k1){ const m=(k0+k1)>>1; if(D.disc[m][3]<from) k0=m+1; else k1=m; }
  for(let k=k0;k<D.disc.length&&D.disc[k][3]<=asOf;k++){
    const x=D.disc[k], d=x[3];
    const t=x[6]||"", codes=String(x[1]||"").split(/[,;\s]+/).filter(c=>D.info[c]&&D.px[c]&&!(D.X&&D.X.notice(c,t,d))); if(!codes.length) continue;   // bỏ thông báo thủ tục chuyển sàn (hủy niêm yết HNX, tạm ngừng để chuyển): không phải rủi ro của doanh nghiệp
    const iEv=lastIdx(D,d); if(iEv<0) continue;
    const src={id:x[0],url:x[7]||null,ty:x[2]};
    for(const code of codes){
      const m=x[2]==="investor_trans_register"&&t.match(RX_INS);
      if(m){
        const q=+m[2].replace(/[.,]/g,""), P=D.px[code], sh=D.info[code].mcap&&P.raw[iNow]?D.info[code].mcap/(P.raw[iNow]*1000):null, w=sh?q/sh:null;
        if(w==null||w<.003) continue;
        const buy=/mua/i.test(m[1]);
        add({id:(buy?"cat|":"risk|")+code+"|"+x[0],t:buy?"cat":"risk",code,d,dir:buy?1:-1,sc:sc(30+1500*Math.min(w,.04)),ti:"Người nội bộ, người liên quan đăng ký "+(buy?"mua":"bán")+" "+m[2]+" CP ("+(w*100).toFixed(2).replace(".",",")+"% số cổ phiếu)",x:{w:r2(w)},src},pricedIn(D,code,iEv,iNow,buy?1:-1));
        continue;
      }
      if(!RX_RISK_NO.test(t)){ const r=RX_RISK.find(z=>z[0].test(t)); if(r){ add({id:"risk|"+code+"|"+x[0],t:"risk",code,d,dir:-1,sc:r[2],ti:r[1]+": "+t.replace(/^[A-Z0-9]+:\s*/,""),x:{},src},pricedIn(D,code,iEv,iNow,-1)); continue; } }
      if(RX_DEAL.test(t)&&!RX_DEAL_NO.test(t)) add({id:"deal|"+code+"|"+x[0],t:"deal",code,d,dir:0,sc:35,ti:t.replace(/^[A-Z0-9]+:\s*/,""),x:{ai:true},src},null);
    }
  }
  for(const s of out) if(s.p===undefined) s.p=null;
  return {asOf,ver:VER,n:out.length,signals:out.sort((p,q)=>q.sc-p.sc)};
}

const S={VER,TYPES,PRICED,COM_N,EV_DAYS,RX_RISK,RX_RISK_NO,RX_DEAL,RX_DEAL_NO,build,detect,relabel,pricedIn,classify,isoOfUnix,comAt,flowAt,volAt,rotAt};
if(typeof module==="object"&&module.exports) module.exports=S; else root.VSSignals=S;
})(typeof globalThis!=="undefined"?globalThis:this);
