/* VietStride: phần tính toán thuần, không đụng tới trang (chỉ báo kỹ thuật, thống kê, hằng số của mô hình chấm điểm,
   giá điều chỉnh và gộp nến tuần, tháng từ kho dữ liệu a/p).
   Trình duyệt dùng qua window.VSModel; script kiểm định hoặc máy chủ dùng qua require("./model.js"). */
(function(root){
"use strict";
const STYLES = {
  balanced:{trend:1,mom:1,value:1,quality:1,breakout:1},
  value:{trend:.5,mom:.5,value:2,quality:2,breakout:0},
  tech:{trend:2,mom:1.5,value:0,quality:0,breakout:2}
};
const BAND_PCT = {HOSE:.07, HNX:.10, UPCOM:.15};
const SIGDEF = {
  breakout:["buy","Phá nền"], golden:["buy","Giao cắt vàng"], macdUp:["buy","MACD cắt lên"], ma50Up:["buy","Vượt MA50"], pullback:["buy","Về hỗ trợ MA50"], rsiUp:["buy","Thoát quá bán"],
  stop:["sell","Cắt lỗ động"], breakdown:["sell","Thủng nền"], death:["sell","Giao cắt tử thần"], ma200Dn:["sell","Thủng MA200"], ma50Dn:["sell","Thủng MA50"], macdDn:["sell","MACD cắt xuống"], rsiDn:["sell","Rời quá mua"]
};

/* ---------- chỉ báo kỹ thuật ---------- */
function sma(a,n){const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n;}return o;}
function ema(a,n){const o=new Array(a.length).fill(null);const k=2/(n+1);let p=null;for(let i=0;i<a.length;i++){if(a[i]==null)continue;p=p==null?a[i]:a[i]*k+p*(1-k);o[i]=p;}return o;}
function rsi(c,n=14){const o=new Array(c.length).fill(null);let g=0,l=0;for(let i=1;i<c.length;i++){const d=c[i]-c[i-1];const up=Math.max(d,0),dn=Math.max(-d,0);if(i<=n){g+=up;l+=dn;if(i===n){g/=n;l/=n;o[i]=l===0?100:100-100/(1+g/l);}}else{g=(g*(n-1)+up)/n;l=(l*(n-1)+dn)/n;o[i]=l===0?100:100-100/(1+g/l);}}return o;}
function macd(c){const e12=ema(c,12),e26=ema(c,26);const m=c.map((_,i)=>i>=25?e12[i]-e26[i]:null);const sg=new Array(c.length).fill(null);let p=null;for(let i=25;i<c.length;i++){p=p==null?m[i]:m[i]*.2+p*.8;if(i>=33)sg[i]=p;}return{m,sig:sg,h:m.map((x,i)=>x!=null&&sg[i]!=null?x-sg[i]:null)};}
function stdev(a,n,mean){const o=new Array(a.length).fill(null);for(let i=n-1;i<a.length;i++){let s=0;for(let j=i-n+1;j<=i;j++)s+=(a[j]-mean[i])**2;o[i]=Math.sqrt(s/n);}return o;}
function atr(h,l,c,n=14){const tr=c.map((_,i)=>i===0?h[0]-l[0]:Math.max(h[i]-l[i],Math.abs(h[i]-c[i-1]),Math.abs(l[i]-c[i-1])));const o=new Array(c.length).fill(null);let p=null;for(let i=n-1;i<c.length;i++){p=i===n-1?tr.slice(0,n).reduce((a,b)=>a+b,0)/n:(p*(n-1)+tr[i])/n;o[i]=p;}return o;}
const maxOf=(a,s,e)=>{let m=-Infinity;for(let i=Math.max(0,s);i<e;i++)if(a[i]>m)m=a[i];return m;};
const minOf=(a,s,e)=>{let m=Infinity;for(let i=Math.max(0,s);i<e;i++)if(a[i]<m)m=a[i];return m;};

/* ---------- mô hình chấm điểm: trọng số, trường phái, nhóm ngành, cách định giá ---------- */
/* Chỉnh ngày 10/12/2026 theo kiểm định nhãn (scorebt.js): chỉ đổi nhóm có kết quả cùng chiều ở cả hai giai đoạn 08/2022–06/2024 và 09/2024–10/2026.
   Định giá 20 → 25 (có ích ở cả hai giai đoạn), vĩ mô 5 → 2 (ngược chiều ở cả hai), dòng tiền 5 → 3. Trọng số cũ: 20/15/20/10/5/10/5/5/2/8.
   Kiểm tra: IC và chênh lệch nhóm Mua + Tích lũy với Giảm tỷ trọng + Bán đều tăng ở cả hai giai đoạn, kỳ hạn 3, 6, 12 tháng. */
const WEIGHTS=[
  {k:"health",n:"Sức khỏe tài chính",w:20},{k:"growth",n:"Tiềm năng tăng trưởng",w:15},{k:"value",n:"Định giá",w:25},
  {k:"moat",n:"Lợi thế cạnh tranh",w:10},{k:"macro",n:"Kinh tế vĩ mô",w:2},{k:"sector",n:"Triển vọng ngành",w:10},
  {k:"tech",n:"Phân tích kỹ thuật",w:5},{k:"flow",n:"Dòng tiền",w:3},{k:"mood",n:"Tâm lý thị trường",w:2},{k:"risk",n:"Kiểm soát rủi ro",w:8}];
const METHODS=[
  {k:"graham",n:"Value Investing",who:"Benjamin Graham"},{k:"buffett",n:"Quality Investing",who:"Warren Buffett"},
  {k:"fisher",n:"Growth Investing",who:"Philip Fisher"},{k:"lynch",n:"GARP",who:"Peter Lynch"},
  {k:"canslim",n:"CANSLIM",who:"William O'Neil"},{k:"magic",n:"Magic Formula",who:"Joel Greenblatt"},
  {k:"momentum",n:"Momentum Investing",who:"Richard Driehaus"},{k:"wyckoff",n:"Wyckoff",who:"Richard Wyckoff"},
  {k:"quant",n:"Quantitative Investing",who:"Jim Simons"},{k:"macro",n:"Global Macro",who:"Ray Dalio"}];
/* Nhóm ngành và cách định giá phù hợp */
const GRP={"Ngân hàng":"bank","Dịch vụ tài chính":"broker","Bảo hiểm":"ins","Bất động sản":"re","Dịch vụ tiện ích":"util","Viễn thông":"util",
  "Công nghệ":"growth","Dịch vụ bán lẻ":"growth","Y tế":"growth","Thực phẩm & Đồ uống":"growth","Đồ dùng cá nhân và đồ gia dụng":"growth","Du lịch & Giải trí":"growth","Phương tiện truyền thông":"growth",
  "Tài nguyên":"cyc","Dầu khí":"cyc","Hóa chất":"cyc","Xây dựng & Vật liệu":"cyc","Hàng hóa và dịch vụ công nghiệp":"cyc","Ôtô & linh kiện phụ tùng":"cyc"};
const GRP_INFO={
  bank:{n:"Ngân hàng",how:"P/B hợp lý theo ROE bền vững (mô hình Gordon) và P/B so với ngành điều chỉnh theo ROE. Sức khỏe đo bằng nợ xấu, bao phủ nợ xấu, CAR, chi phí tín dụng.",m:{pbj:.5,pbr:.5}},
  broker:{n:"Chứng khoán, dịch vụ tài chính",how:"P/B so với ngành điều chỉnh theo ROE, P/E ngành và P/B hợp lý theo ROE. Sức khỏe đo bằng đòn bẩy và vốn chủ trên tài sản.",m:{pbr:.5,per:.3,pbj:.2}},
  ins:{n:"Bảo hiểm",how:"P/B và P/E so với ngành, chiết khấu cổ tức.",m:{pbr:.4,per:.4,ddm:.2}},
  re:{n:"Bất động sản",how:"P/B so với ngành điều chỉnh theo ROE (thay cho RNAV vì không có dữ liệu quỹ đất) và P/E trên lợi nhuận chuẩn hóa, vì lợi nhuận bất động sản ghi nhận theo đợt bàn giao nên rất thất thường. Nặng về nợ vay và dòng tiền kinh doanh.",m:{pbr:.6,pen:.4}},
  util:{n:"Tiện ích, viễn thông (dòng tiền ổn định)",how:"Chiết khấu cổ tức (DDM), P/E ngành và chiết khấu lợi nhuận 5 năm.",m:{ddm:.4,per:.3,dcf:.3}},
  growth:{n:"Tăng trưởng, tiêu dùng, công nghệ",how:"Chiết khấu lợi nhuận dự phóng 5 năm (DCF theo EPS), P/E hợp lý theo tăng trưởng (PEG của Peter Lynch) và P/E ngành.",m:{dcf:.4,peg:.3,per:.3}},
  cyc:{n:"Chu kỳ (nguyên vật liệu, công nghiệp, năng lượng)",how:"P/B so với ngành điều chỉnh theo ROE, P/E trên lợi nhuận chuẩn hóa theo ROE bình quân ngành (tránh định giá ở đỉnh/đáy chu kỳ) và DCF.",m:{pbr:.4,pen:.4,dcf:.2}},
  other:{n:"Khác",how:"P/E và P/B so với ngành, DCF lợi nhuận.",m:{per:.4,pbr:.3,dcf:.3}}};
const VAL_NAME={pbj:"P/B hợp lý theo ROE",pbr:"P/B ngành × ROE",per:"P/E ngành",pen:"P/E lợi nhuận chuẩn hóa",dcf:"DCF lợi nhuận 5 năm",peg:"PEG (Lynch)",ddm:"Chiết khấu cổ tức",
  peh:"P/E trung vị 5 năm của mã",pbh:"P/B trung vị 5 năm của mã",cons:"Giá mục tiêu bình quân CTCK"};
const sectorGroup=i=>GRP[i]||"other";
const isFin=g=>g==="bank"||g==="broker"||g==="ins";
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const num=x=>x!=null&&isFinite(x);
const lin=(x,a,b)=>num(x)?clamp((x-a)/(b-a),0,1):null;      // a > b: càng nhỏ càng tốt
const avgS=a=>{ const v=a.filter(num); return v.length?v.reduce((p,q)=>p+q,0)/v.length:null; };
const median=xs=>{ const v=xs.filter(num).sort((p,q)=>p-q); if(!v.length) return null; const m=v.length>>1; return v.length%2?v[m]:(v[m-1]+v[m])/2; };
const sortedOf=xs=>xs.filter(num).sort((p,q)=>p-q);
const pctOf=(s,x)=>{ if(!num(x)||!s.length) return null; let lo=0,hi=s.length; while(lo<hi){ const m=(lo+hi)>>1; if(s[m]<x) lo=m+1; else hi=m; } return lo/s.length; };
const avgRange=(a,s,e)=>{ let t=0,k=0; for(let i=Math.max(0,s);i<e;i++){ t+=a[i]; k++; } return k?t/k:null; };
const lastNum=a=>{ if(!a) return null; for(let i=a.length-1;i>=0;i--) if(num(a[i])) return a[i]; return null; };
const nums=a=>(a||[]).filter(num);
const sdOf=a=>{ const v=nums(a); if(v.length<4) return null; const m=v.reduce((p,x)=>p+x,0)/v.length; return Math.sqrt(v.reduce((p,x)=>p+(x-m)**2,0)/v.length); };
const recSide=t=>/BUY|OUTPERFORM|ACCUM|ADD|OVERWEIGHT|POSITIVE|MUA/i.test(t||"")?"buy":/SELL|UNDERPERFORM|REDUCE|UNDERWEIGHT|NEGATIVE|BÁN|BAN/i.test(t||"")?"sell":"hold";
const REC_VN={buy:"Mua / khả quan",hold:"Trung lập / nắm giữ",sell:"Bán / kém khả quan"};

/* ---------- kho dữ liệu theo thời điểm (data/a/p/<năm>-<chữ cái>.json) ---------- */
/* Giá điều chỉnh của một mã trong một tệp năm: giá gốc × (giá đóng cửa điều chỉnh ac / giá đóng cửa gốc c) của nguồn; thiếu ac thì giữ giá gốc. */
function adjusted(r){
  const n=r.c.length, o=new Array(n), h=new Array(n), l=new Array(n), c=new Array(n);
  for(let i=0;i<n;i++){ const k=num(r.ac[i])&&num(r.c[i])&&r.c[i]?r.ac[i]/r.c[i]:1; o[i]=num(r.o[i])?r.o[i]*k:null; h[i]=num(r.h[i])?r.h[i]*k:null; l[i]=num(r.l[i])?r.l[i]*k:null; c[i]=num(r.c[i])?r.c[i]*k:null; }
  return {o,h,l,c,v:r.v,val:r.val};
}
/* Khóa tuần (ngày thứ Hai) và khóa tháng của một ngày ISO */
const weekKey=d=>{ const x=new Date(d+"T00:00:00Z"), w=(x.getUTCDay()+6)%7; return new Date(x.getTime()-w*86400e3).toISOString().slice(0,10); };
const monthKey=d=>d.slice(0,7);
/* Gộp chuỗi ngày (t: ngày ISO tăng dần; s: {o,h,l,c,v,val} đã điều chỉnh) thành nến tuần ("w") hoặc tháng ("m").
   Mỗi nến mang ngày của phiên cuối cùng trong kỳ. */
function resample(t,s,mode){
  const key=mode==="m"?monthKey:weekKey, out={t:[],o:[],h:[],l:[],c:[],v:[],val:[]};
  let cur=null, j=-1;
  for(let i=0;i<t.length;i++){
    if(!num(s.c[i])) continue;
    const k=key(t[i]);
    if(k!==cur){ cur=k; j++; out.t.push(t[i]); out.o.push(num(s.o[i])?s.o[i]:s.c[i]); out.h.push(num(s.h[i])?s.h[i]:s.c[i]); out.l.push(num(s.l[i])?s.l[i]:s.c[i]); out.c.push(s.c[i]); out.v.push(s.v&&num(s.v[i])?s.v[i]:0); out.val.push(s.val&&num(s.val[i])?s.val[i]:0); continue; }
    out.t[j]=t[i]; if(num(s.h[i])&&s.h[i]>out.h[j]) out.h[j]=s.h[i]; if(num(s.l[i])&&s.l[i]<out.l[j]) out.l[j]=s.l[i]; out.c[j]=s.c[i];
    if(s.v&&num(s.v[i])) out.v[j]+=s.v[i]; if(s.val&&num(s.val[i])) out.val[j]+=s.val[i];
  }
  return out;
}

/* ---------- điều chỉnh dự phóng của các công ty chứng khoán (giá mục tiêu, khuyến nghị) ---------- */
/* rows của một mã: [[CTCK, chuyên viên, khuyến nghị, ngày báo cáo, giá lúc báo cáo, giá mục tiêu]].
   Mọi phép tính chỉ dùng báo cáo có ngày <= asOf, để kiểm định lùi không dùng dữ liệu tương lai.
   Nguồn miễn phí không có dự phóng doanh thu, EPS, lợi nhuận của CTCK, nên chỉ phân tích giá mục tiêu và khuyến nghị. */
const isoMinus=(d,n)=>new Date(Date.parse(d+"T00:00:00Z")-n*86400e3).toISOString().slice(0,10);
const REC_RANK={buy:2,hold:1,sell:0};
const CONS_DAYS=180, CONS_MIN=3;
/* Đồng thuận tại asOf: báo cáo mới nhất của mỗi CTCK trong 180 ngày; chỉ tính khi có ít nhất 3 CTCK. */
function consensusAt(rows,asOf,days=CONS_DAYS,minN=CONS_MIN){
  const from=isoMinus(asOf,days), firm={};
  for(const x of rows||[]){ if(!x[3]||x[3]>asOf||x[3]<from||!(x[5]>0)) continue; if(!firm[x[0]]||x[3]>firm[x[0]][3]) firm[x[0]]=x; }
  const L=Object.values(firm).sort((p,q)=>q[3].localeCompare(p[3])), n=L.length;
  if(n<minN) return {n,enough:false,need:minN,days,list:L};
  const t=L.map(x=>x[5]), side=L.map(x=>recSide(x[2]));
  return {n,enough:true,days,avg:t.reduce((p,x)=>p+x,0)/n,med:median(t),lo:Math.min(...t),hi:Math.max(...t),
    buy:side.filter(s=>s==="buy").length,hold:side.filter(s=>s==="hold").length,sell:side.filter(s=>s==="sell").length,last:L[0][3],list:L};
}
/* Lịch sử điều chỉnh: so mỗi báo cáo với báo cáo trước đó của cùng CTCK cho cùng mã. */
function revisionsOf(rows,asOf){
  const R=(rows||[]).filter(x=>x[3]&&x[3]<=asOf).slice().sort((p,q)=>p[3]<q[3]?-1:p[3]>q[3]?1:0);
  const last={}, ev=[];
  for(const x of R){
    const p=last[x[0]], side=recSide(x[2]), e={firm:x[0],analyst:x[1],type:x[2],side,date:x[3],px:x[4],target:x[5]};
    if(p){
      e.prevDate=p[3]; e.prevType=p[2]; e.prevTarget=p[5];
      e.chg=x[5]>0&&p[5]>0?x[5]/p[5]-1:null;
      e.dir=e.chg==null?"na":e.chg>.005?"up":e.chg<-.005?"down":"same";
      const d=REC_RANK[side]-REC_RANK[recSide(p[2])]; e.rec=d>0?"upgrade":d<0?"downgrade":"same";
    } else { e.dir="new"; e.rec="new"; }
    last[x[0]]=x; ev.push(e);
  }
  const win=days=>{ const from=isoMinus(asOf,days), E=ev.filter(e=>e.date>=from), c=k=>E.filter(e=>e.dir===k).length;
    return {days,n:E.length,up:c("up"),down:c("down"),same:c("same"),new:c("new"),recUp:E.filter(e=>e.rec==="upgrade").length,recDown:E.filter(e=>e.rec==="downgrade").length}; };
  const d30=win(30), d90=win(90), cmp=d90.up+d90.down;
  const cons=consensusAt(R,asOf), prev=consensusAt(R,isoMinus(asOf,90));
  return {events:ev.reverse(),d30,d90,cons,prev,
    trend:cons.enough&&prev.enough?cons.avg/prev.avg-1:null,     // giá mục tiêu đồng thuận so với 90 ngày trước
    net:cmp?(d90.up-d90.down)/cmp:null};                         // (nâng − hạ) / số lần đổi giá mục tiêu trong 90 ngày: là điểm, không phải xác suất
}

/* ---------- biến dẫn dắt từng ngành: [khóa, chiều tác động, mốc trung tính, biên độ] (dùng chung cho trang và bộ tín hiệu sớm) ---------- */
const DRV=[
  {n:"Hàng không",codes:["HVN","VJC","ACV","SCS","NCT","SAS","AST","SGN"],d:[["com:GEN1ST_BRENT_OIL",-1],["nso:tourist",1,10,20]]},
  {n:"Phân bón",codes:["DPM","DCM","BFC","LAS","DDV","SFG","VAF","PMB","NFC"],d:[["com:GEN1ST_N_GAS",-1],["com:GEN1ST_CORN",1]],note:"Chưa có nguồn giá urê miễn phí; dùng giá khí (chi phí đầu vào) và giá ngô (nhu cầu nông nghiệp)."},
  {n:"Cao su",codes:["GVR","PHR","DPR","TRC","DRI","BRR","TNC","RTB","HRC"],d:[["com:GEN1ST_RUB_TCM",1],["com:GEN1ST_RUB_SHAI",1],["nso:fdi",1,5,10]]},
  {n:"Mía đường",codes:["SBT","LSS","QNS","KTS","SLS"],d:[["com:GEN1ST_SUGAR11",1]]},
  {n:"Thủy sản",codes:["VHC","ANV","FMC","IDI","MPC","CMX","ACL","ABT","AAM","SPH","NGC"],d:[["nso:fish",1,3,5],["nso:exp",1,8,15],["fx:USD_VND",1]]},
  {n:"Dệt may",codes:["TCM","STK","MSH","TNG","VGT","GIL","ADS","M10","HTG","EVE","PPH","TVT","NDT","VGG","GMC","HSM","X20","MNB"],d:[["nso:exp",1,8,15],["com:GEN1ST_COTTON2",-1],["fx:USD_VND",1]]},
  {n:"Khu công nghiệp",codes:["KBC","IDC","SZC","BCM","VGC","NTC","LHG","TIP","SIP","D2D","ITA","SNZ","IJC"],d:[["nso:fdi",1,5,10],["nso:iip",1,8,6]]},
  {n:"Cảng biển, vận tải biển",codes:["GMD","VSC","SGP","PHP","CDN","HAH","DVP","PDN","VOS","VTO","PVT","VIP","TCL","SFI"],d:[["nso:exp",1,8,15],["nso:imp",1,8,15],["nso:freight",1,5,10]]},
  {n:"Ngân hàng",i4:["Ngân hàng"],d:[["credit",1],["ib",-1],["fx:USD_VND",-1],["nso:cpi",-1,4,3]]},
  {n:"Thép",i4:["Thép"],d:[["com:HRC_3MM_EXPORT",1],["com:SPOT_IRON_QINGDAO",-1],["nso:pubinv",1,10,15]]},
  {n:"Bất động sản",i4:["Đầu tư và phát triển bất động sản","Dịch vụ bất động sản"],d:[["credit",1],["ib",-1],["nso:pubinv",1,10,15],["nso:fdi",1,5,10]]},
  {n:"Xây dựng, đầu tư công",i4:["Xây dựng công trình","Vật liệu xây dựng","Xây dựng, chế tạo nhà ở"],d:[["nso:pubinv",1,10,15],["com:HRC_3MM_EXPORT",-1]]},
  {n:"Vận tải, logistics",i4:["Vận tải biển","Dịch vụ giao nhận","Dịch vụ vận tải","Vận tải xe tải","Đường sắt"],d:[["nso:exp",1,8,15],["nso:imp",1,8,15],["nso:freight",1,5,10]]},
  {n:"Dầu khí",i4:["Dầu khí tổng hợp","Khai thác và sản xuất dầu khí","Dịch vụ và Thiết bị dầu khí","Gas"],d:[["com:GEN1ST_BRENT_OIL",1],["com:GEN1ST_N_GAS",1]]},
  {n:"Bán lẻ",i4:["Bán lẻ tổng hợp","Bán lẻ thực phẩm","Bán lẻ dụng cụ gia đình","Bán lẻ dược phẩm","Cửa hàng chuyên dụng","Bán lẻ quần áo"],d:[["nso:retail",1,8,6],["nso:cpi",-1,4,3]]},
  {n:"Công nghệ",i4:["Phần mềm","Dịch vụ máy tính","Phần cứng","Thiết bị viễn thông"],d:[["fx:USD_VND",1],["fred:DGS10",-1]]},
  {n:"Điện",i4:["Điện","Điện tái tạo"],d:[["nso:power",1,8,6],["com:GEN1ST_N_GAS",-1]]},
  {n:"Du lịch, khách sạn",i4:["Du lịch","Khách sạn","Dịch vụ vui chơi giải trí","Sòng bạc","Nhà hàng & quầy bar"],d:[["nso:tourist",1,10,20],["nso:retail",1,8,6]]},
  {n:"Kim loại màu",i4:["Kim loại màu","Nhôm"],d:[["com:GEN1ST_COPPER",1],["com:GEN1ST_ALUMI",1]]},
  {n:"Thực phẩm, chăn nuôi",i4:["Sản xuất thực phẩm","Nông sản và thủy hải sản"],d:[["nso:retail",1,8,6],["com:GEN1ST_SOY_MEAL",-1],["com:GEN1ST_CORN",-1]]},
  {n:"Đồ uống, tiêu dùng",i4:["Sản xuất bia","Nước ngọt","Rượu, đồ uống có cồn","Sản phẩm gia dụng không lâu bền","Vật dụng cá nhân","Đồ may mặc, trang sức, phụ kiện"],d:[["nso:retail",1,8,6],["nso:cpi",-1,4,3]]}];
const drvGroupOf=(code,i4)=>DRV.find(g=>g.codes&&g.codes.includes(code))||DRV.find(g=>g.i4&&i4&&g.i4.includes(i4))||null;

const M={DRV,drvGroupOf,STYLES,BAND_PCT,SIGDEF,sma,ema,rsi,macd,stdev,atr,maxOf,minOf,WEIGHTS,METHODS,GRP,GRP_INFO,VAL_NAME,sectorGroup,isFin,clamp,num,lin,avgS,median,sortedOf,pctOf,avgRange,
  lastNum,nums,sdOf,recSide,REC_VN,adjusted,weekKey,monthKey,resample,isoMinus,consensusAt,revisionsOf,CONS_DAYS,CONS_MIN};
if(typeof module==="object"&&module.exports) module.exports=M; else root.VSModel=M;
})(typeof globalThis!=="undefined"?globalThis:this);
