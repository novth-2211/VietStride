/* Kiểm toán chỉ tiêu tài chính (chỉ đọc): lấy dữ liệu gốc của VNDirect để đối chiếu lại các chỉ tiêu trang đang dùng.
   Chạy trên GitHub Actions; kết quả nén in ra log giữa hai dòng BEGIN và END. Không ghi vào kho, không dùng khóa, không xuất bản.
   PHAN=tham-do: vài mã, đủ mọi trường, để biết tên chỉ tiêu và cấu trúc báo cáo tài chính.
   PHAN=nhom-tai-chinh: ngân hàng (mẫu 101–103), chứng khoán (89–91), bảo hiểm (411–413), các dòng chính 8 quý.
   PHAN=toan-kho: mọi mã, chỉ số mới nhất kèm ngày báo cáo của từng chỉ số; các dòng chính của BCTC 8 quý để tính lại; loại mẫu BCTC của nhóm tài chính. */
/* PHAN=von-lich-su: vốn hóa 51003 mọi mã, mọi phiên trong khoảng TU..DEN (kiểm số cổ phiếu có đúng thời điểm không); 8 mã lệch lấy từ 2015. */
"use strict";
const zlib=require("zlib"), V="https://api-finfo.vndirect.com.vn/v4", UA={headers:{"User-Agent":"Mozilla/5.0 (compatible; VietStride)","Accept":"application/json"}};
const ITEMS="51003,51006,51007,51012,51023,51030,51033,51055,52001,52002,52005,52015,52016,52021,53006,53007,53023,53030,53031,53032,53034,53035,53038,53041,53043,53044,53047,53048,53049,53051,53053,53060,54018,55001,55002,56006,56007,57012,57016,57017,57031,57050,57052,57066";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let err=0; async function get(p){ for(let k=0;k<4;k++){ try{ const r=await fetch(V+p,Object.assign({signal:AbortSignal.timeout(60000)},UA)); if(r.ok) return (await r.json()).data||[]; console.log("HTTP",r.status,p.slice(0,160)); if(r.status===404||r.status===400) break; }catch(e){ console.log("lỗi",e.message,p.slice(0,120)); } await sleep(1500*(k+1)); } err++; return []; }
const out=(n,o)=>{ const b=zlib.gzipSync(JSON.stringify(o),{level:9}).toString("base64"); console.log("BEGIN "+n+" "+b.length); for(let i=0;i<b.length;i+=8000) console.log("D|"+b.slice(i,i+8000)); console.log("END "+n); };
const G8=["TCR","TYA","MSB","VBB","TPC","KKC","NAP","NAF"];
async function thamDo(){
  const R={}; for(const c of ["HPG","VCB","SSI","BVH","KBC"]){ R[c]={lat:await get(`/ratios/latest?filter=itemCode:${ITEMS}&where=code:${c}&order=reportDate&size=200`),hist:await get(`/ratios?q=code:${c}~itemCode:${ITEMS}~reportDate:gte:2026-06-30&size=3000&fields=code,itemCode,value,reportDate`),m:{},s:{}};
    for(const t of [1,2,3]){ R[c].m[t]=await get(`/financial_models?sort=displayOrder:asc&q=codeList:${c}~modelType:${t}&size=500`); R[c].s[t]=await get(`/financial_statements?q=code:${c}~reportType:QUARTER~modelType:${t}~fiscalDate:gte:2026-06-30&size=2000`); } }
  out("thamdo",R);
  const g={}; for(const c of G8) g[c]={cap:await get(`/ratios?q=code:${c}~itemCode:51003~reportDate:gte:2025-06-01&size=600&fields=value,reportDate`),st:await get(`/stocks?q=code:${c}`),all:await get(`/ratios/latest?where=code:${c}&order=reportDate&size=500`),bs:await get(`/financial_statements?q=code:${c}~reportType:QUARTER~modelType:1~fiscalDate:gte:2024-12-31&size=5000&fields=itemCode,numericValue,fiscalDate,modifiedDate`)};
  out("tammma",g);
}
async function nhomTaiChinh(){
  const S={}, jobs=[], IT={101:"12700,14000,14240,412100,412200,412000,413300,411200,411400,411500,412300,411600",102:"421900,421701,422900,23000",89:"12700,14000,14240,11000,13100,11100,11200,13110,13340",90:"21001,23100,23000",91:"32000",103:"32000",411:"12700,14000,14240,11000,13100,11100,11200,13110,13340",412:"21001,23100,23000",413:"32000"};
  for(const d of ["2024-12-31","2025-03-31","2025-06-30","2025-09-30","2025-12-31","2026-03-31","2026-06-30","2026-09-30"]) for(const t in IT) jobs.push(async()=>{ for(const r of await get(`/financial_statements?q=itemCode:${IT[t]}~reportType:QUARTER~modelType:${t}~fiscalDate:${d}&size=5000&fields=code,itemCode,numericValue`)) (((S[r.code]=S[r.code]||{t:+t})[r.itemCode]=S[r.code][r.itemCode]||{}))[d]=r.numericValue; });
  const run=async()=>{ while(jobs.length) await jobs.shift()(); }; await Promise.all([1,2,3,4].map(run)); console.log("mã nhóm tài chính",Object.keys(S).length); out("nhomtc",S);
}
async function toanKho(){
  const codes=(await (await fetch("https://vietstride.pages.dev/data/universe.json",UA)).json()).stocks.map(s=>s.c), jobs=[], L={}, S={}, X={}, F={};
  for(let b=0;b<codes.length;b+=40) jobs.push(async()=>{ for(const r of await get(`/ratios/latest?filter=itemCode:${ITEMS}&where=code:${codes.slice(b,b+40).join(",")}&order=reportDate&fields=code,itemCode,value,reportDate&size=5000`)) if(r.value!=null) (L[r.code]=L[r.code]||{})[r.itemCode]=[r.value,r.reportDate]; });
  /* 1: cân đối kế toán, 2: kết quả kinh doanh, 3: lưu chuyển tiền tệ (doanh nghiệp thường) */
  const IT={1:"11000,11100,11200,12700,13000,13100,13110,13340,14000,14110,14140,14240",2:"21001,23100,23003,23000",3:"32000"};
  for(const d of ["2024-12-31","2025-03-31","2025-06-30","2025-09-30","2025-12-31","2026-03-31","2026-06-30","2026-09-30"]) for(const t in IT) for(const it of IT[t].split(",")) jobs.push(async()=>{ const R=await get(`/financial_statements?q=itemCode:${it}~reportType:QUARTER~modelType:${t}~fiscalDate:${d}&size=5000&fields=code,numericValue`); if(R.length>=5000) console.log("CẮT BỚT",d,it); for(const r of R) ((S[r.code]=S[r.code]||{})[it]=S[r.code][it]||{})[d]=r.numericValue; });
  for(const c of ["VCB","MSB","SSI","BVH","BMI"]) jobs.push(async()=>{ const R=await get(`/financial_statements?q=code:${c}~reportType:QUARTER~fiscalDate:2026-06-30&size=3000&fields=itemCode,modelType,numericValue`); const t=[...new Set(R.map(x=>x.modelType))]; X[c]={t,s:R}; for(const m of t) F[m]=F[m]||(await get(`/financial_models?sort=displayOrder:asc&q=codeList:${c}~modelType:${m}&size=500&fields=itemCode,itemVnName,displayLevel,modelTypeName,companyForm`)); });
  const run=async()=>{ while(jobs.length) await jobs.shift()(); }; await Promise.all([1,2,3,4,5,6].map(run));
  console.log("mã",codes.length,"có chỉ số",Object.keys(L).length,"có BCTC",Object.keys(S).length); out("chiso",L); out("bctc",S); out("taichinh",{X,F});
}
async function vonLichSu(){
  const T=process.env.TU, E=process.env.DEN, days=[...new Set((await get(`/vnmarket_prices?q=code:VNINDEX~date:gte:${T}~date:lte:${E}&size=1000&fields=date`)).map(x=>x.date))].sort(), M={}, jobs=days.map((d,i)=>async()=>{ const R=await get(`/ratios?q=itemCode:51003~reportDate:${d}&size=3000&fields=code,value`); if(R.length>=3000) console.log("CẮT BỚT",d); for(const r of R) if(r.value>0&&/^[A-Z0-9]{3}$/.test(r.code)) (M[r.code]=M[r.code]||{})[i]=+r.value.toPrecision(7); });
  const run=async()=>{ while(jobs.length) await jobs.shift()(); }; await Promise.all([1,2,3,4].map(run)); console.log("phiên",days.length,"mã",Object.keys(M).length); out("von-"+T,{days,M});
  if(E>="2026-12"){ const g={}; for(const c of G8) g[c]={cap:await get(`/ratios?q=code:${c}~itemCode:51003&size=5000&sort=reportDate:desc&fields=value,reportDate`),px:await get(`/stock_prices?q=code:${c}~date:gte:2014-01-01&size=5000&sort=date:desc&fields=date,close,average,basicPrice`),eps:await get(`/ratios?q=code:${c}~itemCode:53007,52015,51023&size=1000&fields=itemCode,value,reportDate`),ev:await get(`/events?q=code:${c}~locale:VN&size=1000`),st:await get(`/stocks?q=code:${c}`)}; out("tammma2",{g,mau:await get(`/ratios?q=code:HPG~itemCode:51003~reportDate:2025-06-02`)}); }
}
(async()=>{ if(process.env.PHAN==="von-lich-su") await vonLichSu(); else if(process.env.PHAN==="toan-kho") await toanKho(); else if(process.env.PHAN==="nhom-tai-chinh") await nhomTaiChinh(); else if((process.env.PHAN||"tham-do")==="tham-do") await thamDo(); console.log("Yêu cầu lỗi:",err); })().catch(e=>{ console.log("::error::"+e.stack); process.exit(1); });
