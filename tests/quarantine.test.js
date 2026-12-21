/* Kiểm thử Data Quarantine Engine (quarantine.js, dq.js, Giai đoạn 2B): phân loại VALID / SUSPECT / INVALID / CORRECTED / MISSING,
   dữ liệu sai đã biết không còn ảnh hưởng tới tín hiệu (signals.js), điểm vĩ mô của trang (cách tính của app.js), không điền số thay thế;
   kho theo thời điểm có lý do thay đổi, truy vấn theo thời điểm, chống ghi đè theo định danh; điểm chất lượng 5 chiều có cỡ mẫu.
   Chạy: node --test tests/ */
"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("fs"), path=require("path");
const Q=require("../quarantine.js"), D=require("../dq.js"), SG=require("../signals.js"), REG=require("../sources.json");
const MAN=require("../quarantine-manual.json");
const NOW=Date.parse("2026-12-15T10:00:00Z");
const E=id=>REG.series.find(s=>s.id===id);
const days=(from,n,f)=>{ const out=[]; let t=Date.parse(from+"T00:00:00Z"); while(out.length<n){ const d=new Date(t), w=d.getUTCDay(); if(w>=1&&w<=5) out.push([d.toISOString().slice(0,10),f(out.length)]); t+=864e5; } return out; };
/* chuỗi HRC giống dữ liệu thật: giá thứ Sáu 445–500 USD/tấn, một dòng 2026-09-22 = 6,7004 do nguồn ghép nhầm mã */
const HRC=[["2026-08-28",490],["2026-09-04",490],["2026-09-11",500],["2026-09-18",500],["2026-09-22",6.7004],["2026-10-09",495],["2026-10-16",495]];
const manOf=id=>MAN.pts.filter(p=>p.id===id);

test("Danh sách cách ly thủ công: mỗi mục có bằng chứng nguồn gốc, không có mục sửa số mà thiếu số cũ, số mới", ()=>{
  for(const p of MAN.pts){
    assert.ok(p.id&&p.k&&["INVALID","CORRECTED"].includes(p.st),JSON.stringify(p));
    assert.ok(p.ev&&p.ev.src&&p.ev.text&&p.ev.checked,"thiếu bằng chứng: "+p.id+" "+p.k);
    assert.ok(REG.series.some(s=>s.id===p.id),"chuỗi không có trong Registry: "+p.id);
    if(p.st==="CORRECTED") assert.ok(typeof p.old==="number"&&typeof p.v==="number"&&p.rule,"sửa số phải ghi số cũ, số đúng, lý do: "+p.id);
  }
  assert.ok(MAN.pts.some(p=>p.id==="com.HRC_3MM_EXPORT"&&p.k==="2026-09-22"&&p.st==="INVALID"));
  assert.ok(MAN.pts.some(p=>p.id==="nso.cpi"&&p.k==="2025-12"&&p.old===70.37&&p.v===3.48));
});

test("Phân loại: HRC 22/09/2026 = 6,7 là INVALID (đã xác minh với nguồn), các điểm khác hợp lệ", ()=>{
  const r=Q.classify(E("com.HRC_3MM_EXPORT"),HRC,{manual:manOf("com.HRC_3MM_EXPORT")});
  assert.equal(r.length,1); assert.equal(r[0].k,"2026-09-22"); assert.equal(r[0].st,"INVALID"); assert.equal(r[0].rule,"xac-minh"); assert.ok(r[0].ev);
  const r2=Q.classify(E("com.HRC_3MM_EXPORT"),HRC,{});
  assert.equal(r2.length,1); assert.equal(r2[0].rule,"khoang","không có mục thủ công thì vẫn bị bắt vì ngoài khoảng hợp lệ");
  const nan=Q.classify(E("com.HRC_3MM_EXPORT"),[["2026-09-04",490],["2026-09-11",null]],{});
  assert.equal(nan[0].st,"INVALID"); assert.equal(nan[0].rule,"so");
  const fut=Q.classify(E("nso.cpi"),[["2026-10",3],["2027-02",3.1]],{limM:"2026-12"});
  assert.equal(fut[0].rule,"tuong-lai");
});

test("SUSPECT: bước nhảy rồi quay lại thì chờ kiểm chứng; mức mới giữ ở kỳ sau hoặc nguồn cùng định nghĩa khớp thì hợp lệ", ()=>{
  const e=E("com.GEN1ST_BRENT_OIL");
  const spike=[["2026-12-01",80],["2026-12-02",81],["2026-12-03",120],["2026-12-04",81.5]];
  const r=Q.classify(e,spike,{}); assert.equal(r.length,1); assert.equal(r[0].st,"SUSPECT"); assert.equal(r[0].k,"2026-12-03");
  assert.equal(Q.classify(e,[["2026-12-01",80],["2026-12-02",81],["2026-12-03",120],["2026-12-04",119]],{}).length,0,"mức mới được kỳ sau xác nhận");
  const xr=Q.classify(e,spike,{xc:new Map([["2026-12-03",119.5]]),xcTol:.03});
  assert.ok(!xr.some(p=>p.k==="2026-12-03"),"nguồn cùng định nghĩa xác nhận mức 120 ngày 03/12");
  assert.deepEqual(xr.map(p=>[p.k,p.st]),[["2026-12-04","SUSPECT"]],"cú quay lại 81,5 ngày 04/12 không được nguồn nào xác nhận: chờ kiểm chứng");
  const last=Q.classify(e,[["2026-12-01",80],["2026-12-02",120]],{}); assert.equal(last[0].st,"SUSPECT","điểm cuối nhảy, chưa có kỳ sau: chờ");
  assert.match(last[0].why,/chờ kỳ sau/);
});

test("CORRECTED: số đã sửa theo nguồn gốc dùng được; nếu dữ liệu vẫn còn số sai cũ thì số đó bị cách ly, không tự thay", ()=>{
  const m=manOf("nso.cpi");
  const ok=Q.classify(E("nso.cpi"),[["2025-11",3.58],["2025-12",3.48],["2026-01",2.53]],{manual:m});
  assert.equal(ok.length,1); assert.equal(ok[0].st,"CORRECTED"); assert.equal(ok[0].old,70.37);
  const bad=Q.classify(E("nso.cpi"),[["2025-11",3.58],["2025-12",70.37],["2026-01",2.53]],{manual:m});
  assert.equal(bad[0].st,"INVALID"); assert.equal(bad[0].fix,3.48,"ghi số đúng để tra cứu nhưng không tự điền");
});

test("Không điền số thay thế: bỏ điểm bị cách ly, các điểm còn lại giữ nguyên, không thêm điểm nào", ()=>{
  const QF={pts:[{id:"com.HRC_3MM_EXPORT",k:"2026-09-22",st:"INVALID"},{id:"com.GEN1ST_BRENT_OIL",k:"2026-12-03",st:"SUSPECT"},{id:"nso.cpi",k:"2025-12",st:"INVALID"},{id:"nso.cpi",k:"2025-11",st:"CORRECTED"}]};
  const mk={s:{HRC_3MM_EXPORT:HRC,GEN1ST_BRENT_OIL:[["2026-12-02",81],["2026-12-03",120],["2026-12-04",81.5]]}};
  const c=Q.cleanMk(mk,QF);
  assert.deepEqual(c.s.HRC_3MM_EXPORT,HRC.filter(p=>p[0]!=="2026-09-22"));
  assert.deepEqual(c.s.GEN1ST_BRENT_OIL,[["2026-12-02",81],["2026-12-04",81.5]]);
  assert.equal(mk.s.HRC_3MM_EXPORT.length,HRC.length,"dữ liệu gốc không bị sửa (giữ để kiểm toán)");
  const M={com:{HRC_3MM_EXPORT:HRC.map(p=>[p[0],+p[1].toPrecision(4)])},nso:[{title:"Báo cáo tình hình kinh tế – xã hội quý IV và năm 2025",cpi:70.37,iip:9.9},{title:"Báo cáo tình hình kinh tế – xã hội tháng Mười Một và 11 tháng năm 2025",cpi:3.58}]};
  const C=Q.cleanMacro(M,QF);
  assert.equal(C.nso[0].cpi,null,"ô CPI bị cách ly để trống"); assert.equal(C.nso[0].iip,9.9,"ô khác giữ nguyên"); assert.equal(C.nso[1].cpi,3.58,"CORRECTED vẫn dùng");
  assert.equal(C.com.HRC_3MM_EXPORT.length,HRC.length-1); assert.ok(!C.com.HRC_3MM_EXPORT.some(p=>p[1]<100));
  assert.equal(M.nso[0].cpi,70.37,"bản gốc không đổi");
  assert.equal(Q.cleanMacro(M,null),M,"không có danh sách cách ly thì giữ nguyên");
});

/* cách tính của app.js (thay đổi 13 tuần) và điểm vĩ mô dạng tuyến tính: số sai không còn kéo kết quả */
const wkChg=(a,w=13)=>{ if(!a||a.length<2) return null; const k=Math.max(0,a.length-1-w), x=a[a.length-1][1], y=a[k][1]; return x>0&&y>0?x/y-1:null; };
test("Trước/sau cách ly (trang): thay đổi giá HRC tính từ chuỗi đã cách ly không còn số sai", ()=>{
  const raw=HRC.slice(0,5);               // thời điểm điểm sai là điểm cuối (22/09/2026)
  const before=wkChg(raw), QF={pts:[{id:"com.HRC_3MM_EXPORT",k:"2026-09-22",st:"INVALID"}]};
  const after=wkChg(Q.cleanMacro({com:{HRC_3MM_EXPORT:raw}},QF).com.HRC_3MM_EXPORT);
  assert.ok(before<-0.98,"trước cách ly: giảm "+before); assert.ok(Math.abs(after-(500/490-1))<1e-9,"sau cách ly: "+after);
});

test("Trước/sau cách ly (tín hiệu): điểm sai ở cuối chuỗi tạo tín hiệu giả; sau cách ly không còn", ()=>{
  const ser=days("2026-01-01",230,i=>100+Math.sin(i/7)*1.5+i*0.01);
  const bad=ser.concat([["2026-12-01",1.2]]);
  const before=SG.comAt(bad,"2026-12-31"), after=SG.comAt(Q.cleanMk({s:{X:bad}},{pts:[{id:"com.X",k:"2026-12-01",st:"INVALID"}]}).s.X,"2026-12-31");
  assert.ok(before&&before.chg<-0.9,"trước: có tín hiệu giảm giả "+JSON.stringify(before));
  assert.ok(!after||after.d!=="2026-12-01","sau: không có tín hiệu từ điểm sai");
});

/* dq.js: lập danh sách cách ly trên cả lịch sử a/mk, giữ thời điểm bắt đầu, chuyển điểm đã hết sang resolved */
function inp(o){
  const macro=Object.assign({updated:"2026-12-15T09:30:00Z",src:{vnd:"ok",nso:"ok 2",nsoIip:"ok 1"},
    com:{HRC_3MM_EXPORT:HRC.map(p=>[p[0],+p[1].toPrecision(4)])},fred:{},imf:{},wb:{},
    nso:[{d:"2026-01-05",pub:"2026-01-05T07:59:34Z",title:"Báo cáo tình hình kinh tế – xã hội quý IV và năm 2025",cpi:70.37,iip:9.9},
         {d:"2025-12-06",pub:"2025-12-06T01:53:27Z",title:"Báo cáo tình hình kinh tế – xã hội tháng Mười Một và 11 tháng năm 2025",cpi:3.58,iip:10.8}],
    nsoIip:[],health:{}},o&&o.macro);
  return Object.assign({reg:REG,manual:MAN,mk:{s:{HRC_3MM_EXPORT:HRC}},xc:{s:{}},uni:{dates:[]},man:{},pshard:null,disc:[],pit:null,qPrev:null,state:null},o||{},{macro});
}
test("dq.js: cách ly HRC và CPI 70,37; kiểm tra hợp lệ chạy trên dữ liệu đã cách ly; since giữ qua các lần chạy", ()=>{
  const B=D.build(inp(),NOW), QR=B.quarantine;
  assert.ok(QR.pts.some(p=>p.id==="com.HRC_3MM_EXPORT"&&p.k==="2026-09-22"&&p.st==="INVALID"));
  assert.ok(QR.pts.some(p=>p.id==="nso.cpi"&&p.k==="2025-12"&&p.st==="INVALID"&&p.fix===3.48),"số sai cũ còn trong dữ liệu: cách ly");
  const S=B.report.series;
  assert.equal(S["com.HRC_3MM_EXPORT"].val.errs.length,0,"số sai đã bị cách ly nên không còn lỗi khoảng hợp lệ"); assert.match(S["com.HRC_3MM_EXPORT"].val.q,/INVALID 1/);
  assert.equal(S["nso.cpi"].prov.per,"2025-11","kỳ mới nhất dùng được là 11/2025: không lấy số sai, không điền 3,48");
  assert.ok(B.report.overall.quarantine.INVALID>=2);
  const t1=QR.pts.find(p=>p.id==="com.HRC_3MM_EXPORT").since;
  const B2=D.build(inp({qPrev:QR}),NOW+3600e3); assert.equal(B2.quarantine.pts.find(p=>p.id==="com.HRC_3MM_EXPORT").since,t1,"giữ thời điểm bắt đầu cách ly");
  /* nguồn đã sửa (bộ đọc mới đọc 3,48): điểm sai hết bị cách ly, chuyển sang resolved, số mới là CORRECTED */
  const m3=inp({qPrev:B2.quarantine}).macro; m3.nso[0].cpi=3.48;
  const B3=D.build(inp({macro:m3,qPrev:B2.quarantine}),NOW+7200e3);
  assert.ok(B3.quarantine.pts.some(p=>p.id==="nso.cpi"&&p.k==="2025-12"&&p.st==="CORRECTED"));
  assert.ok(B3.quarantine.resolved.some(p=>p.id==="nso.cpi"&&p.k==="2025-12"&&p.st==="INVALID"));
  assert.equal(B3.report.series["nso.cpi"].prov.per,"2025-12");
});
test("dq.js: kỳ thiếu số (MISSING) được ghi rõ, không điền", ()=>{
  const B=D.build(inp({macro:{nsoIip:[{d:"2026-12-03",pub:"2026-12-03T01:05:00Z",url:"https://x/chi-so-san-xuat-cong-nghiep-thang-muoi-mot-nam-2026/",mfg:19.3,power:null,mining:null}],src:{nsoIip:"ok 1"}}}),NOW);
  assert.deepEqual(B.quarantine.series["nsoIip.power"].missing,["2026-11"]);
  assert.equal(B.report.series["nsoIip.power"].n,0);
});

/* PIT */
test("PIT: lý do từng phiên bản; sửa lỗi bộ đọc khác nguồn sửa số; đổi nguồn; lịch sử nạp lùi", ()=>{
  const S1=D.extract(inp().macro,null), a=D.pitUpdate(null,S1,"2026-12-15 02:54Z",{manual:MAN});
  assert.deepEqual(a.pit.m["nso.cpi"]["2025-12"],[["Cục Thống kê","nap-lui"]]);
  const m2=inp().macro; m2.nso[0].cpi=3.48; m2.nsoParser="2B-2026-12-15";
  const b=D.pitUpdate(JSON.parse(JSON.stringify(a.pit)),D.extract(m2,null),"2026-12-16 02:00Z",{manual:MAN});
  assert.deepEqual(b.pit.s["nso.cpi"]["2025-12"],[[70.37,"2026-12-15 02:54Z"],[3.48,"2026-12-16 02:00Z"]],"giữ phiên bản sai để kiểm toán");
  assert.equal(b.pit.m["nso.cpi"]["2025-12"][1][1],"loi-bo-doc"); assert.equal(b.rev[0][7],"loi-bo-doc");
  assert.equal(b.pit.parser.nso,"2B-2026-12-15");
  const m3=JSON.parse(JSON.stringify(m2)); m3.nso[1].cpi=3.6;            // lần sau, cùng bộ đọc: nguồn sửa số
  const c=D.pitUpdate(JSON.parse(JSON.stringify(b.pit)),D.extract(m3,null),"2026-12-17 02:00Z",{manual:MAN});
  assert.equal(c.pit.m["nso.cpi"]["2025-11"][1][1],"nguon-sua");
  const f1={fred:{DGS10:[["2026-12-11",4.15]]},fsrc:{DGS10:"FRED"},src:{}}, f2={fred:{DGS10:[["2026-12-11",4.16]]},fsrc:{DGS10:"US Treasury"},src:{}};
  const p1=D.pitUpdate(null,D.extract(f1,null),"2026-12-15 02:00Z").pit, p2=D.pitUpdate(p1,D.extract(f2,null),"2026-12-16 02:00Z");
  assert.equal(p2.pit.m["fred.DGS10"]["2026-12-11"][1][1],"doi-nguon");
  /* sửa lý do cho phiên bản cũ của 2A (nến Yahoo chưa chốt) */
  const old={v:1,since:{"fred.USD":"2026-12-15 02:54Z"},s:{"fred.USD":{"2026-12-15":[[105.9,"2026-12-15 02:54Z"],[106,"2026-12-15 03:09Z"]]}},pub:{}};
  const mm=D.pitMeta(old,[{id:"fred.USD",k:"2026-12-15",why:"chua-chot"}]);
  assert.deepEqual(mm.m["fred.USD"]["2026-12-15"].map(x=>x[1]),["chua-chot","chua-chot"]);
});
test("PIT: truy vấn theo thời điểm chỉ thấy số hệ thống đã biết lúc đó; lịch sử nạp lùi không được coi là đã biết từ trước", ()=>{
  const pit={s:{"nso.cpi":{"2025-11":[[3.58,"2026-12-15 02:54Z"]],"2025-12":[[70.37,"2026-12-15 02:54Z"],[3.48,"2026-12-16 02:00Z"]]}}};
  assert.deepEqual(D.pitAsOf(pit,"nso.cpi","2026-06-30 00:00Z"),{},"kỳ 11/2025 nạp ngày 15/12/2026: lúc 30/06/2026 hệ thống chưa biết");
  assert.deepEqual(D.pitAsOf(pit,"nso.cpi","2026-12-15 12:00Z"),{"2025-11":3.58,"2025-12":70.37});
  assert.deepEqual(D.pitAsOf(pit,"nso.cpi","2026-12-16 03:00Z"),{"2025-11":3.58,"2025-12":3.48});
});
test("PIT: chống ghi đè theo định danh bản ghi, không chỉ theo tổng số điểm", ()=>{
  const old={s:{a:{"2026-01":[[1,"t1"]],"2026-02":[[2,"t1"]]}}};
  assert.deepEqual(D.pitCompare(old,{s:{a:{"2026-01":[[1,"t1"]],"2026-02":[[2,"t1"],[2.1,"t2"]]}}}),[]);
  /* cùng tổng số điểm (3) nhưng mất kỳ 2026-01 và thêm kỳ khác: theo tổng số điểm thì không phát hiện */
  const swap={s:{a:{"2026-02":[[2,"t1"]],"2026-03":[[3,"t2"]],"2026-04":[[4,"t2"]]}}};
  assert.equal(D.pitStats(swap).points>=D.pitStats(old).points,true);
  assert.match(D.pitCompare(old,swap).join(),/mất kỳ a 2026-01/);
  assert.match(D.pitCompare(old,{s:{a:{"2026-01":[[9,"t1"]],"2026-02":[[2,"t1"]]}}}).join(),/bị sửa/);
  assert.match(D.pitCompare(old,{s:{}}).join(),/mất chuỗi a/);
});

/* điểm chất lượng 5 chiều */
test("Điểm chất lượng: 5 chiều có cỡ mẫu; 1–2 lần tải thành công không thành 100% ổn định; tách khỏi điểm cổ phiếu", ()=>{
  const B=D.build(inp({state:{v:1,hosts:{"www.nso.gov.vn":"1"},series:{}}}),NOW).report, r=B.series["nso.cpi"];
  for(const k of ["acc","fresh","cov","stab","speed"]) assert.ok(k in r.dim,"thiếu chiều "+k);
  assert.ok(r.dim.stab.v<1&&r.dim.stab.n>=1,"ổn định "+JSON.stringify(r.dim.stab));
  const one=(1+1)/(1+2); assert.ok(Math.abs(D.build(inp({state:{v:1,hosts:{"www.nso.gov.vn":""},series:{}},macro:{health:{"www.nso.gov.vn":{fail:0,ok:"2026-12-15T09:30:00Z"}}}}),NOW).report.series["nso.cpi"].dim.stab.v-one)<1e-9);
  assert.ok(typeof B.overall.onTime.share==="number"&&B.overall.onTime.target===0.95);
  assert.ok(B.hosts["www.nso.gov.vn"].series>0&&"onTime" in B.hosts["www.nso.gov.vn"]&&"status" in B.hosts["www.nso.gov.vn"]);
  assert.equal(D.coverage(E("nso.cpi"),[["2026-09",1],["2026-11",1]],NOW).v,2/3,"thiếu 10/2026");
  const s=fs.readFileSync(path.join(__dirname,"..","model.js"),"utf8"); assert.ok(!/quarantine|dq\//.test(s),"model.js không đọc dữ liệu chất lượng");
});
test("Đối chiếu nguồn: ghi rõ cùng định nghĩa hay chỉ kiểm tra độ hợp lý; FOMC so với biên mục tiêu NY Fed", ()=>{
  for(const x of REG.xs) assert.ok(x.def==="cung"||x.def==="khac",x.id);
  assert.equal(REG.xs.find(x=>x.id==="dgs10").def,"khac","^TNX (CBOE) khác phương pháp CMT");
  assert.ok(!REG.series.some(s=>s.id==="fred.USD"),"không gộp DXY với chỉ số USD rộng");
  assert.ok(REG.series.some(s=>s.id==="usd.DXY")&&REG.series.some(s=>s.id==="fred.DTWEXBGS"));
  const X=REG.xs.find(x=>x.id==="fomc"), M={fomc:[["2026-12-10",4,4.25,25]],nyTarget:{d:"2026-12-11",lo:4,hi:4.25,effr:4.14}};
  assert.equal(D.xcheck(X,{macro:M},NOW).st,"khop");
  assert.equal(D.xcheck(X,{macro:{...M,nyTarget:{d:"2026-12-11",lo:3.75,hi:4,effr:3.9}}},NOW).st,"lech");
  assert.equal(D.xcheck(X,{macro:{...M,nyTarget:{d:"2026-12-09",lo:3.75,hi:4}}},NOW).st,"thieu","số NY Fed trước ngày quyết định: chưa đối chiếu");
});
test("Chống ghi đè khi xuất bản (guard-deploy.js): kho theo thời điểm so theo định danh bản ghi", ()=>{
  const G=require("../guard-deploy.js");
  const live={s:{"nso.cpi":{"2025-12":[[70.37,"2026-12-15 02:54Z"]]}}};
  assert.deepEqual(G.pitDiff(live,{s:{"nso.cpi":{"2025-12":[[70.37,"2026-12-15 02:54Z"],[3.48,"2026-12-16 02:00Z"]]}}}),[],"thêm phiên bản sửa: đạt");
  assert.match(G.pitDiff(live,{s:{"nso.cpi":{"2025-12":[[3.48,"2026-12-16 02:00Z"]]}}}).join(),/bị sửa/,"ghi đè số cũ bằng số đã sửa: chặn");
  assert.match(G.pitDiff(live,{s:{"nso.cpi":{"2025-11":[[3.58,"t"]],"2026-01":[[2.53,"t"]]}}}).join(),/mất kỳ/,"tổng số điểm tăng nhưng mất kỳ: chặn");
});
test("Ổn định tính theo chính chuỗi (đi đường nào cũng được nếu cùng định nghĩa); tốc độ chỉ tính kỳ mới thật", ()=>{
  const st={v:1,hosts:{"fred.stlouisfed.org":"000000"},series:{}};
  const m1=inp().macro; m1.fred={DFF:[["2026-12-10",4.14],["2026-12-11",4.14]]}; m1.fsrc={DFF:"NY Fed"};
  let B=D.build(inp({macro:m1,state:st}),NOW);
  const m2=JSON.parse(JSON.stringify(m1)); m2.updated="2026-12-15T10:30:00Z";
  B=D.build(inp({macro:m2,state:B.state}),NOW+3600e3);
  const s=B.report.series["fred.DFF"].dim.stab;
  assert.equal(B.state.series["fred.DFF"].runs,"11"); assert.equal(s.n,2); assert.ok(Math.abs(s.v-3/4)<1e-9,"(2+1)/(2+2): FRED lỗi nhưng số NY Fed cùng định nghĩa vẫn có");
  assert.equal(s.hostUp,0,"tình trạng máy chủ FRED vẫn ghi riêng");
  assert.equal(B.report.hosts["fred.stlouisfed.org"].ok,0);
  const pit={since:{a:"2026-01-01 00:00Z"},s:{a:{"2026-10":[[1,"2026-11-05 00:00Z"]],"2026-06":[[1,"2026-12-15 00:00Z"]]}},pub:{a:{"2026-10":"2026-11-04 00:00Z","2026-06":"2026-07-05 00:00Z"}},
    m:{a:{"2026-10":[["x","moi"]],"2026-06":[["x","loi-bo-doc"]]}}};
  const L=D.latency({man:{},disc:[],mk:null,pshard:null,pitNew:pit},NOW);
  assert.equal(L.macroPub.n,1,"kỳ điền lại do sửa bộ đọc không tính là chậm công bố"); assert.equal(L.macroPub.med,24);
});

test("Không có đường đọc dữ liệu vĩ mô, hàng hóa bỏ qua cách ly: mọi nơi đọc macro.json, a/mk.json đều qua quarantine.js và dừng khi thiếu danh sách", ()=>{
  const ROOT=path.join(__dirname,".."), skip=new Set(["dq.js","quarantine.js","guard-deploy.js","check-data.js"]);   // dq.js lập danh sách; guard, check-data chỉ kiểm tệp
  const files=fs.readdirSync(ROOT).filter(f=>/\.js$/.test(f)&&!skip.has(f)).concat(fs.readdirSync(path.join(ROOT,"functions","api")).filter(f=>/\.js$/.test(f)).map(f=>"functions/api/"+f));
  const RD=/["'](?:\/?data\/)?(?:a\/)?(?:macro|mk)(?:\.json)?["']|"macro",|rd\("mk\.json"\)|\/data\/macro\.json/;
  const readers=files.filter(f=>RD.test(fs.readFileSync(path.join(ROOT,f),"utf8").replace(/\{k:"macro"/g,"")));
  assert.deepEqual(readers.sort(),["app.js","market-brief.js","run-signals.js"],"có nơi mới đọc dữ liệu vĩ mô: phải qua quarantine.js");
  const src=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
  assert.match(src("app.js"),/QMISS=!!\(MACRO&&!\(QF&&Array\.isArray\(QF\.pts\)/); assert.match(src("app.js"),/VSQuarantine\.cleanMacro\(MACRO,QF\)/);
  assert.match(src("market-brief.js"),/throw new Error\("không đọc được danh sách cách ly/); assert.match(src("market-brief.js"),/QZ\.cleanMacro\(/);
  assert.match(src("run-signals.js"),/Thiếu data\/a\/quarantine\.json hợp lệ/); assert.match(src("run-signals.js"),/mk:mkClean/);
  // backtest.js, scorebt.js, signals.js không tự đọc tệp: chỉ nhận dữ liệu đã làm sạch qua run-signals.js
  for(const f of ["backtest.js","scorebt.js","signals.js","model.js","fc-run.js"]) assert.doesNotMatch(src(f),/readFileSync\([^)]*(macro|mk)\.json/,f);
});

test("Kho theo thời điểm: tách số khả dụng thật tại từng thời điểm với số đã làm sạch hồi tố", ()=>{
  const pit={s:{"nso.cpi":{"2025-11":[[3.58,"2025-12-06 03:00Z"]],"2025-12":[[70.37,"2026-01-05 03:00Z"],[3.48,"2026-12-15 08:00Z"]]},
                 "com.HRC_3MM_EXPORT":{"2026-09-22":[[6.7004,"2026-09-23 10:00Z"]],"2026-09-18":[[500,"2026-09-19 10:00Z"]]}},
             m:{"nso.cpi":{"2025-11":[["NSO","moi"]],"2025-12":[["NSO","moi"],["NSO","loi-bo-doc"]]}}};
  const QF={pts:[{id:"nso.cpi",k:"2025-12",st:"CORRECTED",old:70.37,v:3.48},{id:"com.HRC_3MM_EXPORT",k:"2026-09-22",st:"INVALID",v:6.7004}]};
  // khả dụng thật: giữa ngày 05/01 và 15/12/2026 hệ thống chỉ có 70,37
  assert.equal(D.pitAsOf(pit,"nso.cpi","2026-06-01 00:00Z")["2025-12"],70.37);
  assert.equal(D.pitAsOf(pit,"nso.cpi","2026-12-16 00:00Z")["2025-12"],3.48);
  assert.equal(D.pitAsOf(pit,"nso.cpi","2026-01-01 00:00Z")["2025-12"],undefined,"chưa công bố thì chưa có");
  // làm sạch hồi tố: luôn là số đúng, bỏ điểm INVALID, không điền số khác
  assert.equal(D.pitClean(pit,"nso.cpi",QF)["2025-12"],3.48);
  const h=D.pitClean(pit,"com.HRC_3MM_EXPORT",QF); assert.equal(h["2026-09-22"],undefined); assert.equal(h["2026-09-18"],500);
  assert.equal(D.pitAsOf(pit,"com.HRC_3MM_EXPORT","2026-10-01 00:00Z")["2026-09-22"],6.7004,"khả dụng thật vẫn ghi số sai đã có");
  const v=D.pitVersions(pit,"nso.cpi","2025-12",QF);
  assert.deepEqual(v.map(x=>[x.v,x.why,x.now,x.latest]),[[70.37,"moi","so-cu-da-sua",false],[3.48,"loi-bo-doc","hop-le",true]]);
  assert.equal(D.pitVersions(pit,"com.HRC_3MM_EXPORT","2026-09-22",QF)[0].now,"cach-ly-INVALID");
});
