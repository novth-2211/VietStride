/* VietStride: đo nguồn dữ liệu cho Giai đoạn 2D (bước 1, chỉ đọc). Không ghi vào kho của trang, không gửi khóa, không ảnh hưởng điểm hay tín hiệu.
   node tools/do-nguon-2d.js phien <HH:MM kết thúc>   trong phiên: mỗi phút một lần đọc toàn thị trường, 5 phút một lần đọc khối ngoại, bảng giá VPS, nến 1 phút
                                                      sau 14:50: 15 phút một lần xem thỏa thuận, khối ngoại, tự doanh, vốn hóa của phiên đã về chưa
   node tools/do-nguon-2d.js chot                     một lần đo sau phiên (dùng buổi tối, sáng hôm sau)
   node tools/do-nguon-2d.js tong-hop <thư mục>       gộp các tệp đo, tách phiên chuyển sàn khỏi phiên thường
   Kết quả ghi vào thư mục do-2d/: do-<ngày>.jsonl (mỗi dòng một phép đo), phut-<ngày>.jsonl (giá, khối lượng lũy kế, chỉ ghi mã có thay đổi).
   Giờ trong tệp là giờ Việt Nam. Kiểm thử: tests/do-nguon-2d.test.js */
"use strict";
const fs=require("fs"), path=require("path"), X=require("../exchange.js"), {isTradingDay}=require("../market-brief.js");
const VND="https://api-finfo.vndirect.com.vn/v4", DCH="https://dchart-api.vndirect.com.vn/dchart/history", VPS="https://bgapidatafeed.vps.com.vn/getliststockdata/", SITE="https://vietstride.pages.dev";
const UA={"User-Agent":"Mozilla/5.0 (compatible; VietStride)"}, OUT="do-2d", H=3600e3;
const num=x=>typeof x==="number"&&isFinite(x), vn=(t=Date.now())=>new Date(t+7*H).toISOString(), dayOf=t=>vn(t).slice(0,10), hms=t=>vn(t).slice(11,19);
const sec=s=>{ const a=String(s).split(":").map(Number); return a[0]*3600+(a[1]||0)*60+(a[2]||0); }, sleep=ms=>new Promise(z=>setTimeout(z,ms));
const q=(a,p)=>{ const s=a.filter(num).sort((x,y)=>x-y); if(!s.length) return null; const k=(s.length-1)*p, i=Math.floor(k); return s[i]+(s[Math.min(i+1,s.length-1)]-s[i])*(k-i); };
const pc=(a,b)=>b?Math.round(a/b*1e4)/100:null;

/* loại phiên: phiên trong đợt chuyển sàn có quy định riêng, không đại diện cho điều kiện thường */
function kind(d,T=X.T){ if(!isTradingDay(d)) return "nghi"; for(const t of T){ if(t.hs.has(d)) return "tam-ngung-chuyen-san"; if(d===t.first) return "phien-dau-san-moi"; if(d===t.last) return "phien-cuoi-san-cu"; } return "thuong"; }
/* giai đoạn trong ngày (giờ HOSE): dùng để tách độ trễ khớp lệnh liên tục với định kỳ và nghỉ trưa */
function phase(s){ s=sec(s); return s<sec("09:00")?"truoc-phien":s<sec("09:15")?"ATO":s<sec("11:30")?"lien-tuc":s<sec("13:00")?"nghi-trua":s<sec("14:30")?"lien-tuc":s<sec("14:45")?"ATC":s<sec("15:00")?"thoa-thuan-sau-gio":"sau-phien"; }

/* một bản chụp toàn thị trường → số đo. rows: stock_prices; now: giây trong ngày; roster: Set mã của trang; ind: Map mã → ngành */
function snap(rows,now,roster,ind){
  const o={n:rows.length,kl:0,gt:0,tt:0,gttt:0}; let mx=0, have=0, noSec=0; const seen=new Set(), S={};
  for(const r of rows){ if(seen.has(r.code)) continue; seen.add(r.code); if(roster.has(r.code)) have++; const s=r.time?sec(r.time):0; if(s<=now+60&&s>mx) mx=s;
    if(r.nmVolume>0) o.kl++; o.gt+=+r.nmValue||0; if(r.ptVolume>0) o.tt++; o.gttt+=+r.ptValue||0;
    const i=ind.get(r.code); if(i) S[i]=(S[i]||0)+(+r.nmValue||0); else noSec+=+r.nmValue||0; }
  o.dup=rows.length-seen.size; o.thieu=roster.size-have; o.phu=pc(have,roster.size); o.tre=mx?now-mx:null; o.nganh=Object.keys(S).length; o.gtKhongNganh=pc(noSec,o.gt); return o;
}
/* các mã có thay đổi so với bản chụp trước: [mã, giá, KL khớp lũy kế, KL thỏa thuận lũy kế]; đếm số lùi (khối lượng lũy kế giảm là dấu hiệu nguồn sửa số) */
function delta(rows,prev){ const L=[]; let back=0; for(const r of rows){ const k=[r.close??null,+r.nmVolume||0,+r.ptVolume||0], p=prev.get(r.code); if(p&&p[0]===k[0]&&p[1]===k[1]&&p[2]===k[2]) continue; if(p&&k[1]<p[1]) back++; prev.set(r.code,k); if(p||k[1]||k[2]) L.push([r.code,...k]); } return {L,back}; }
/* so hai nguồn trên cùng một nhóm mã: tổng khối lượng lũy kế VNDirect / VPS */
function versus(vnd,vps){ let a=0,b=0,n=0,eq=0; for(const [c,y] of vps){ const x=vnd.get(c); if(!num(x)||!num(y)) continue; n++; a+=x; b+=y; if(x===y) eq++; } return {n,bang:eq,tyLe:b?Math.round(a/b*1e4)/1e4:null}; }
/* nến 1 phút: số nến, phút thiếu trong giờ khớp lệnh liên tục, tổng khối lượng */
function bars(j){ const T=(j&&j.t||[]).map(t=>hms(t*1e3).slice(0,5)), v=(j&&j.v||[]).reduce((s,x)=>s+(+x||0),0), S=new Set(T); let hole=0; for(let m=555;m<870;m++){ if(m>=690&&m<780) continue; if(!S.has(String(m/60|0).padStart(2,"0")+":"+String(m%60).padStart(2,"0"))) hole++; } return {n:T.length,dau:T[0]||null,cuoi:T[T.length-1]||null,trong:hole,kl:v}; }

async function get(u){ const t0=Date.now(); try{ const r=await fetch(u,{headers:UA,signal:AbortSignal.timeout(20000)}), s=await r.text(), ms=Date.now()-t0; if(!r.ok) return {ok:0,http:r.status,ms}; return {ok:1,ms,b:s.length,j:JSON.parse(s)}; }catch(e){ return {ok:0,http:e.name==="SyntaxError"?"json":e.name==="TimeoutError"?"timeout":"mang",ms:Date.now()-t0}; } }
const total=async p=>{ const r=await get(VND+"/"+p+"&size=1"); return r.ok&&num(r.j.totalElements)?r.j.totalElements:null; };
let day, roster, ind, last=new Map();
const put=(f,o)=>{ fs.mkdirSync(OUT,{recursive:true}); fs.appendFileSync(path.join(OUT,f+"-"+day+".jsonl"),JSON.stringify(o)+"\n"); };
const log=(k,o)=>{ const x={g:hms(),k,...o}; put("do",x); return x; };
async function init(){ day=dayOf(); const r=await get(SITE+"/data/universe.json"); if(!r.ok) throw new Error("không đọc được danh sách mã của trang"); roster=new Set(r.j.stocks.map(s=>s.c)); ind=new Map(r.j.stocks.filter(s=>s.i).map(s=>[s.c,s.i]));
  const L=r.j.stocks.filter(s=>s.x==="VN30").map(s=>s.c); mau=[...L.slice(0,30),...["SHS","PVS","IDC","CEO","MBS","BSR","ACV","VGI","MCH","OIL","DGC","NKG","HAG","TCH","PET","CTR","HHV","DBC","ANV","VCI"].filter(c=>roster.has(c)&&!L.includes(c))]; }
let mau=[];
const FLD="code,time,close,nmVolume,nmValue,ptVolume,ptValue";
async function market(){ const r=await get(`${VND}/stock_prices?q=type:STOCK~date:${day}&size=3000&fields=${FLD}`); if(!r.ok||!Array.isArray(r.j.data)) return log("thi-truong",{ok:0,ms:r.ms,http:r.http||"cau-truc",ph:phase(hms())});
  const now=sec(hms()), d=delta(r.j.data,last); if(d.L.length) put("phut",[hms(),d.L]); return log("thi-truong",{ok:1,ms:r.ms,b:r.b,ph:phase(hms()),doi:d.L.length,lui:d.back,...snap(r.j.data,now,roster,ind)}); }
async function side(){
  const ph=phase(hms()), [f,v,...B]=await Promise.all([get(`${VND}/foreigns?q=type:STOCK~tradingDate:${day}&size=3000&fields=code,buyVol,sellVol,buyVal,sellVal`),get(VPS+mau.join(",")),...["VNINDEX","FPT","HPG","SSI","VGI","SHS"].map(c=>{ const n=Date.now()/1e3|0; return get(`${DCH}?resolution=1&symbol=${c}&from=${n-1800}&to=${n+60}`).then(r=>[c,r]); })]);
  const F=f.ok&&Array.isArray(f.j.data)?f.j.data:null, V=v.ok&&Array.isArray(v.j)?v.j:null;
  log("khoi-ngoai",F?{ok:1,ph,ms:f.ms,n:F.length,co:F.filter(x=>x.buyVol>0||x.sellVol>0).length,mua:F.reduce((s,x)=>s+(+x.buyVal||0),0),ban:F.reduce((s,x)=>s+(+x.sellVal||0),0)}:{ok:0,ph,ms:f.ms,http:f.http});
  if(V){ const lot=new Map(V.map(x=>[x.sym,(+x.lot||0)*10])), fb=new Map(V.map(x=>[x.sym,((+x.fBVol||0)+(+x.fSVolume||0))*10])); log("vps",{ok:1,ph,ms:v.ms,n:V.length,khop:versus(new Map([...last].map(([c,k])=>[c,k[1]])),lot),ngoai:F?versus(new Map(F.map(x=>[x.code,(+x.buyVol||0)+(+x.sellVol||0)])),fb):null,tt:V.filter(x=>+x.ptVol>0).length}); } else log("vps",{ok:0,ph,ms:v.ms,http:v.http});
  for(const [c,r] of B){ const T=r.ok&&r.j.t||[]; log("nen",{ma:c,ok:r.ok,ph,ms:r.ms,http:r.http,n:T.length,tre:T.length?Math.round(Date.now()/1e3-T[T.length-1]):null}); } }
/* sau phiên: số của phiên d đã về đến đâu (đo nhiều lần để biết về lúc nào) */
async function after(d){
  const [p,ptN,fr,td,mc,ff]=await Promise.all([get(`${VND}/stock_prices?q=type:STOCK~date:${d}&size=3000&fields=${FLD}`),total(`stock_prices?q=type:STOCK~date:${d}~ptVolume:gt:0`),get(`${VND}/foreigns?q=type:STOCK~tradingDate:${d}&size=3000&fields=code,buyVal,sellVal`),get(`${VND}/proprietary_trading?q=type:STOCK~date:${d}&size=3000`),total(`ratios?q=itemCode:51003~reportDate:${d}`),total(`ratios?q=itemCode:57066~reportDate:gte:2026-09-30`)]);
  const P=p.ok&&p.j.data||[], F=fr.ok&&fr.j.data||[], T=td.ok&&td.j.data||[], sum=(L,k)=>Math.round(L.reduce((s,x)=>s+(+x[k]||0),0)), M=new Set(X.T.flatMap(t=>t.codes));
  return log("sau-phien",{phien:d,ma:P.length,kl:P.filter(x=>x.nmVolume>0).length,gt:sum(P,"nmValue"),tt:ptN,gttt:sum(P,"ptValue"),ttNhom:P.filter(x=>M.has(x.code)&&x.ptVolume>0).length,ngoai:F.filter(x=>x.buyVal>0||x.sellVal>0).length,ngoaiMua:sum(F,"buyVal"),ngoaiBan:sum(F,"sellVal"),tuDoanh:T.length,tdMua:sum(T,"buyingVal"),tdBan:sum(T,"sellingVal"),vonHoa:mc,freeFloat:ff});
}
/* đối chiếu nến 1 phút của cả phiên với khối lượng ngày, trên nhóm mã mẫu */
async function candles(d){ const f=Date.parse(d+"T00:00:00Z")/1e3, p=await get(`${VND}/stock_prices?q=type:STOCK~date:${d}~code:${mau.join(",")}&size=200&fields=code,nmVolume`), V=new Map((p.ok&&p.j.data||[]).map(x=>[x.code,x.nmVolume])), t0=Date.now(), R=[]; let err=0;
  for(let i=0;i<mau.length;i+=5) for(const [c,r] of await Promise.all(mau.slice(i,i+5).map(c=>get(`${DCH}?resolution=1&symbol=${c}&from=${f}&to=${f+86399}`).then(r=>[c,r])))){ if(!r.ok){ err++; continue; } const b=bars(r.j), v=V.get(c); R.push([c,b.n,b.dau,b.cuoi,b.trong,v?Math.round(b.kl/v*1e4)/1e4:null,r.b]); }
  log("nen-ca-phien",{phien:d,ma:R.length,loi:err,giay:Math.round((Date.now()-t0)/100)/10,khop1:R.filter(x=>num(x[5])&&Math.abs(x[5]-1)<=.01).length,co:R.filter(x=>num(x[5])).length,ct:R}); }
/* độ sâu lịch sử, mỗi buổi tối một lần */
async function depth(){ const D=["2018-06-15","2020-06-15","2022-06-15","2024-06-14","2026-06-15"], o={}; for(const d of D){ const Q=d.slice(0,4)+"-06-30", a=await Promise.all([total(`stock_prices?q=type:STOCK~date:${d}`),total(`foreigns?q=type:STOCK~tradingDate:${d}`),total(`proprietary_trading?q=type:STOCK~date:${d}`),total(`ratios?q=itemCode:51003~reportDate:${d}`),total(`ratios?q=itemCode:57066~reportDate:${Q}`)]); o[d]={gia:a[0],ngoai:a[1],tuDoanh:a[2],vonHoa:a[3],freeFloat:a[4]}; } log("do-sau",{o}); }
const prevDay=d=>{ for(let t=Date.parse(d)-864e5;;t-=864e5){ const x=new Date(t).toISOString().slice(0,10); if(isTradingDay(x)) return x; } };

async function runSession(end){
  await init(); const k=kind(day); console.log(`Đo nguồn 2D ngày ${day} (${k}), đến ${end}`); if(k==="nghi"){ console.log("Không phải ngày giao dịch: bỏ qua"); return; }
  log("bat-dau",{loai:k,ma:roster.size}); if(sec(hms())<sec("09:00")){ await after(prevDay(day)); }
  let nSide=0, nAfter=0, doneBars=false;
  while(sec(hms())<sec(end)){ const s=sec(hms()), t0=Date.now(), ph=phase(hms());
    if(s<sec("08:58")||ph==="nghi-trua"&&s>sec("11:35")&&s<sec("12:58")){ await sleep(Math.min(60000,Math.max(1000,(sec(end)-s)*1e3))); continue; }
    if(s<=sec("15:06")){ await market(); if(Date.now()>=nSide){ nSide=Date.now()+300e3; await side(); } }
    if(s>=sec("14:50")&&Date.now()>=nAfter){ nAfter=Date.now()+900e3; await after(day); }
    if(s>=sec("15:10")&&!doneBars){ doneBars=true; await candles(day); }
    await sleep(Math.max(1000,(s<=sec("15:06")?60000:120000)-(Date.now()-t0))); }
}
async function runOnce(){ await init(); if(isTradingDay(day)&&sec(hms())>=sec("15:00")) await after(day); await after(prevDay(day)); await depth(); }

/* gộp: L = các dòng đo của một ngày. Số đo theo ngày; phiên có quy định riêng để ở nhóm khác, không gộp vào phiên thường */
function daily(d,L){ const g=k=>L.filter(x=>x.k===k), M=g("thi-truong"), C=M.filter(x=>x.ok&&(x.ph==="lien-tuc"||x.ph==="ATC")), N=g("nen").filter(x=>x.ma!=="SHS"), nc=N.filter(x=>x.ok&&x.ph==="lien-tuc"), V=g("vps").filter(x=>x.ok&&x.ph==="lien-tuc"), F=g("khoi-ngoai"), B=g("nen-ca-phien").filter(x=>x.phien===d)[0]||null;
  const tyLe=V.map(x=>x.khop&&x.khop.tyLe).filter(num), ng=V.map(x=>x.ngoai&&x.ngoai.tyLe).filter(num);
  return {d,loai:kind(d),doc:M.length,loi:M.filter(x=>!x.ok).length,phuMin:q(M.filter(x=>x.ok).map(x=>x.phu),0),tre50:q(C.map(x=>x.tre),.5),tre95:q(C.map(x=>x.tre),.95),tre99:q(C.map(x=>x.tre),.99),ms50:q(M.map(x=>x.ms),.5),ms99:q(M.map(x=>x.ms),.99),ms95:q(M.map(x=>x.ms),.95),lui:M.reduce((s,x)=>s+(x.lui||0),0),kb:q(M.map(x=>x.b),.5),nganhThieu:q(M.map(x=>x.gtKhongNganh),1),vpsKhop:q(tyLe,.5),vpsNgoai:q(ng,.5),ngoaiDoc:F.length,ngoaiLoi:F.filter(x=>!x.ok).length,nenLoi:N.filter(x=>!x.ok).length,nenDoc:N.length,nenTre50:q(nc.map(x=>x.tre),.5),nenTre95:q(nc.map(x=>x.tre),.95),nenTre99:q(nc.map(x=>x.tre),.99),nen:B&&{ma:B.ma,co:B.co,khop1:B.khop1,giay:B.giay}}; }
/* lúc số của phiên d về đủ: lần đo đầu tiên đạt ≥ 99% giá trị cuối cùng thấy được (và lần cuối phải cách đó ít nhất một lần đo) */
function arrival(d,A){ const L=A.filter(x=>x.phien===d).sort((a,b)=>a.at<b.at?-1:1), o={}; if(!L.length) return o; for(const [k,f] of [["thỏa thuận (mã)","tt"],["thỏa thuận (giá trị)","gttt"],["thỏa thuận nhóm chuyển sàn (mã)","ttNhom"],["khối ngoại (giá trị mua)","ngoaiMua"],["tự doanh (mã)","tuDoanh"],["vốn hóa (mã)","vonHoa"],["khớp lệnh (giá trị)","gt"]]){ const V=L.filter(x=>num(x[f])); if(!V.length) continue; const z=V[V.length-1][f], i=V.findIndex(x=>z>0?x[f]>=z*.99&&x[f]<=z*1.01:x[f]===z); o[k]={cuoi:z,luc:z>0?V[i].at:null,truoc:i>0?V[i-1].at:null,lan:V.length,on:i<V.length-1}; } return o; }
function report(files){ const D={}, A=[]; for(const [name,txt] of files){ const m=/do-(\d{4}-\d\d-\d\d)\.jsonl$/.exec(name); if(!m) continue; const L=txt.split("\n").filter(Boolean).map(s=>JSON.parse(s)); (D[m[1]]=D[m[1]]||[]).push(...L); for(const x of L) if(x.k==="sau-phien") A.push({...x,at:m[1]+" "+x.g}); }
  const days=Object.keys(D).sort().map(d=>daily(d,D[d])).filter(x=>x.loai!=="nghi"), ph=[...new Set(A.map(x=>x.phien))].sort(), dep=Object.values(D).flat().filter(x=>x.k==="do-sau").pop(); return {days,arrive:Object.fromEntries(ph.map(p=>[p,{loai:kind(p),...arrival(p,A)}])),depth:dep?dep.o:null,thuong:days.filter(x=>x.loai==="thuong"&&x.doc>=150).length}; }
function md(R){ const f=(x,d=1)=>num(x)?String(+x.toFixed(d)).replace(".",","):"–", o=["# Khảo sát nguồn 2D","",`Số phiên thường đã đo đủ: **${R.thuong}/5**. Phiên trong đợt chuyển sàn để riêng, không gộp.`,"","| Ngày | Loại phiên | Lần đọc | Lỗi | Độ phủ thấp nhất | Trễ P50 / P95 / P99 (giây) | Thời gian tải P50 / P95 / P99 (ms) | KL so với VPS | Ngoại so với VPS | Nến: trễ P50 / P95 / P99 | Nến khớp KL ngày ±1% |","|---|---|---|---|---|---|---|---|---|---|---|"];
  for(const x of R.days) o.push(`| ${x.d} | ${x.loai} | ${x.doc} | ${x.loi} | ${f(x.phuMin,2)}% | ${f(x.tre50,0)} / ${f(x.tre95,0)} / ${f(x.tre99,0)} | ${f(x.ms50,0)} / ${f(x.ms95,0)} / ${f(x.ms99,0)} | ${f(x.vpsKhop,4)} | ${f(x.vpsNgoai,4)} | ${f(x.nenTre50,0)} / ${f(x.nenTre95,0)} / ${f(x.nenTre99,0)} | ${x.nen?x.nen.khop1+"/"+x.nen.co:"–"} |`);
  o.push("","## Số sau phiên về lúc nào","","| Phiên | Loại | Dữ liệu | Giá trị cuối | Về đủ trước | Lần đo liền trước còn thiếu | Đã ổn định |","|---|---|---|---|---|---|---|"); for(const p in R.arrive){ const {loai,...a}=R.arrive[p]; for(const k in a) o.push(`| ${p} | ${loai} | ${k} | ${f(a[k].cuoi,0)} | ${a[k].luc||"chưa có"} | ${a[k].truoc||"–"} | ${a[k].on?"có":"chưa rõ"} |`); }
  if(R.depth){ o.push("","## Độ sâu lịch sử (số mã có bản ghi)","","| Ngày | Giá | Khối ngoại | Tự doanh | Vốn hóa | Free-float (cuối quý) |","|---|---|---|---|---|---|"); for(const d in R.depth){ const x=R.depth[d]; o.push(`| ${d} | ${x.gia??"–"} | ${x.ngoai??"–"} | ${x.tuDoanh??"–"} | ${x.vonHoa??"–"} | ${x.freeFloat??"–"} |`); } }
  return o.join("\n")+"\n"; }
/* điều tra độ trễ: phân loại từng lần đọc trễ trên 120 giây trong giờ khớp lệnh (liên tục, ATC). Không loại lần đọc nào; số gốc luôn đi trước số tính lại */
function lag(L){ const M=L.filter(x=>x.k==="thi-truong"&&x.ok&&x.tre!=null).sort((a,b)=>a.g<b.g?-1:1), T13=sec("13:00"), h=x=>new Date(x*1e3).toISOString().slice(11,19); let hi=0; const R=[];
  for(const x of M){ const now=sec(x.g), src=now-x.tre, cu=src<hi; hi=Math.max(hi,src); if(x.ph!=="lien-tuc"&&x.ph!=="ATC") continue; const f=s=>now>=T13&&s<T13-60?now-T13:now-s;
    R.push({g:x.g,ph:x.ph,tre:x.tre,src:h(src),hi:h(hi),tach:f(src),giu:f(hi),doi:x.doi,lui:x.lui,n:x.n,kl:x.kl,gt:x.gt,ms:x.ms,vi:x.tre<=120?"":cu?"ban-cu":now>=T13&&src<T13-60?"nghi-trua":"nguon-chua-cap-nhat"}); }
  const S=k=>{ const a=R.map(x=>x[k]); return {p50:q(a,.5),p95:q(a,.95),p99:q(a,.99),max:q(a,1),tren120:a.filter(x=>x>120).length}; }, dem={}; for(const x of R) if(x.vi) dem[x.vi]=(dem[x.vi]||0)+1;
  return {n:R.length,goc:S("tre"),tach:S("tach"),giu:S("giu"),sang:q(R.filter(x=>x.g<"12").map(x=>x.tre),.95),chieu:q(R.filter(x=>x.g>"12").map(x=>x.tre),.95),dem,ds:R.filter(x=>x.vi)}; }
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);

module.exports={lag,kind,phase,snap,delta,versus,bars,daily,arrival,report,md,sec};
if(require.main===module) (async()=>{ const [m,a]=process.argv.slice(2);
  if(m==="phien") await runSession(a||"11:35"); else if(m==="chot") await runOnce(); else if(m!=="tong-hop") throw new Error("chế độ: phien, chot, tong-hop");
  const dir=m==="tong-hop"?a:OUT, F=fs.existsSync(dir)?walk(dir).filter(f=>/do-\d{4}-\d\d-\d\d\.jsonl$/.test(f)).map(f=>[f,fs.readFileSync(f,"utf8")]):[], t=md(report(F)); console.log(t); if(process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,t);
  if(m==="tong-hop"){ const D={}; for(const [n,x] of F){ const d=/do-(\d{4}-\d\d-\d\d)\.jsonl$/.exec(n)[1]; (D[d]=D[d]||[]).push(...x.split("\n").filter(Boolean).map(z=>JSON.parse(z))); }
    for(const d of Object.keys(D).sort()){ const r=lag(D[d]); if(!r.n) continue; const {ds,...o}=r; console.log("TRE "+JSON.stringify({d,loai:kind(d),...o})); for(const x of ds) console.log("TRE-DONG "+[d,...Object.values(x)].join(",")); } }
  for(const f of fs.existsSync(OUT)?fs.readdirSync(OUT):[]) console.log(f+": "+Math.round(fs.statSync(path.join(OUT,f)).size/1024)+" KB, nén "+Math.round(require("zlib").gzipSync(fs.readFileSync(path.join(OUT,f))).length/1024)+" KB");
})().catch(e=>{ console.log("::error::"+e.message); process.exit(1); });
