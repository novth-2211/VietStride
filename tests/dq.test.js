/* Kiểm thử bộ máy chất lượng dữ liệu (dq.js, Giai đoạn 2A): Source Registry, Data Provenance, Freshness Engine, Latency Monitor,
   Data Validation, Cross-source Validation, Revision History, Data Quality Score, Point-in-Time Storage, chống lùi kho (guard-deploy).
   Circuit Breaker kiểm thử riêng ở tests/cb.tests.ps1 (PowerShell). Chạy: node --test tests/ */
"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("fs"), path=require("path"), os=require("os"), {spawnSync}=require("child_process");
const ROOT=path.join(__dirname,".."), D=require("../dq.js"), REG=require("../sources.json"), G=require("../guard-deploy.js");
const NOW=Date.parse("2026-12-15T10:00:00Z");   // thứ Ba, 17:00 giờ VN

function macroFx(o={}){
  return Object.assign({
    updated:"2026-12-15T09:30:00Z",
    src:{vnd:"ok 18/18",fred:"ok 3/4 (thay thế: NY Fed)",imf:"lỗi: thiếu",wb:"ok 3/3",nso:"ok 2",nsoIip:"ok 1",sbvCredit:"ok",sbvRate:"ok"},
    com:{GEN1ST_BRENT_OIL:[["2026-12-04",80],["2026-12-11",81]],USD_VND:[["2026-12-04",26050],["2026-12-11",26080]]},
    fred:{DFF:[["2026-12-04",4.1],["2026-12-11",4.12]],DGS10:[["2026-12-04",4.6],["2026-12-11",4.65]],DXY:[["2026-12-11",105.7]]},
    fsrc:{DFF:"NY Fed",DXY:"Yahoo Finance"},
    imf:{}, wb:{"NY.GDP.MKTP.KD.ZG":{"2024":7.04,"2025":8.02}}, wbPub:{"NY.GDP.MKTP.KD.ZG":"2026-12-10"},
    nso:[{d:"2026-12-03",pub:"2026-12-03T01:00:00Z",title:"Báo cáo tình hình kinh tế – xã hội tháng Mười Một và 11 tháng năm 2026",cpi:3.14,core:4.19,iip:18.6,gdp:null},
         {d:"2026-10-06",pub:"2026-10-06T02:00:00Z",title:"Báo cáo tình hình kinh tế – xã hội quý III và 9 tháng năm 2026",cpi:3.0,core:3.9,iip:9.1,gdp:7.5}],
    nsoIip:[{d:"2026-12-03",pub:"2026-12-03T01:05:00Z",url:"https://www.nso.gov.vn/du-lieu-va-so-lieu-thong-ke/2026/12/chi-so-san-xuat-cong-nghiep-thang-muoi-mot-nam-2026/",mfg:19.3,power:null,mining:null}],
    credit:[["T10/2026",12.1]], interbank:{"Qua đêm":4.5,"1 Tuần":4.7,"1 Tháng":5.1,"3 Tháng":5.4,d:"11/12/2026"},
    health:{"www.nso.gov.vn":{fail:0,kind:"",until:"",ok:"2026-12-15T09:30:00Z",err:""},"www.imf.org":{fail:3,kind:"auth",until:"2026-12-16T09:30:00Z",ok:"",err:"403 (Forbidden)"},
      "markets.newyorkfed.org":{fail:0,ok:"2026-12-15T09:30:00Z"},"api.worldbank.org":{fail:0,ok:"2026-12-15T09:30:00Z"}}
  },o);
}
const days=(from,n,f)=>{ const out=[]; let t=Date.parse(from+"T00:00:00Z"); while(out.length<n){ const d=new Date(t), w=d.getUTCDay(); if(w>=1&&w<=5) out.push([d.toISOString().slice(0,10),f(out.length)]); t+=864e5; } return out; };
const mkFx=()=>({s:{GEN1ST_BRENT_OIL:days("2026-11-16",20,i=>80+i*.05),SPOT_GOLDS:days("2026-11-16",20,i=>3700+i),USD_VND:days("2026-11-16",20,()=>26080),EFFR:days("2026-11-16",20,()=>4.11),UST10Y:days("2026-11-16",20,()=>4.62)},
  src:{},seen:{GEN1ST_BRENT_OIL:{"2026-12-11":"2026-12-12 09:00Z","2026-12-10":"2026-12-11 09:00Z"}}});
const xcFx=(k=1)=>({s:{BRENT:days("2026-11-16",20,i=>(80+i*.05)*k),GOLD:days("2026-11-16",20,i=>(3700+i)*1.005),USDVND:days("2026-11-16",20,()=>25950)},src:{},seen:{}});
const inpFx=o=>Object.assign({reg:REG,macro:macroFx(),mk:mkFx(),xc:xcFx(),uni:{dates:[Date.parse("2026-12-15T00:00:00Z")/1000]},
  man:{eod:"2026-12-15",discLast:"2026-12-15",updated:"2026-12-15 09:40Z",backfill:{prices:"2026-12-03 08:44Z",disc:"2026-12-03 08:44Z"}},
  pshard:{seen:{"2026-12-02":"2026-12-03 08:44Z","2026-12-11":"2026-12-11 10:09Z","2026-12-14":"2026-12-14 08:34Z"}},
  disc:[{r:[["1","HPG","x","2026-12-14","16:17:23","HOSE","t","u","2026-12-14 09:36Z"],["2","FPT","x","2026-11-20","09:00:00","HOSE","t","u","2026-12-03 08:44Z"]]}],pit:null,state:null},o||{});

/* 1. Source Registry */
test("Registry: mỗi chuỗi đủ trường, nhóm và máy chủ có khai báo, mã không trùng, mọi nguồn miễn phí", ()=>{
  const ids=new Set(), T=new Set(["eod","bday","days","month","quarter","nextlag","poll"]);
  for(const s of REG.series){
    assert.ok(s.id&&s.name&&s.src&&s.host&&s.fresh,"thiếu trường: "+JSON.stringify(s));
    assert.ok(!ids.has(s.id),"trùng "+s.id); ids.add(s.id);
    assert.ok(REG.groups[s.grp],"nhóm lạ "+s.grp); assert.ok(REG.hosts[s.host],"máy chủ chưa khai báo "+s.host);
    assert.ok(T.has(s.fresh.t),"quy tắc độ mới lạ "+s.fresh.t);
    if(s.min!=null&&s.max!=null) assert.ok(s.min<s.max);
  }
  for(const h of Object.values(REG.hosts)) assert.equal(h.free,true,"nguồn trả phí: "+h.name);
  for(const x of REG.xs) assert.ok(ids.has(x.series),"đối chiếu cho chuỗi không có: "+x.series);
  assert.ok(REG.series.length>=50,"registry có "+REG.series.length+" chuỗi");
});

/* 2. kỳ dữ liệu chỉ đọc từ nguồn */
test("Kỳ dữ liệu: đọc từ tiêu đề, đường dẫn, nhãn của nguồn; không đọc được thì để trống", ()=>{
  assert.equal(D.periodNso("Báo cáo tình hình kinh tế – xã hội tháng Mười Một và 11 tháng năm 2026"),"2026-11");
  assert.equal(D.periodNso("Báo cáo tình hình kinh tế – xã hội quý III và 9 tháng năm 2026"),"2026-09");
  assert.equal(D.periodNso("Báo cáo tình hình kinh tế – xã hội quý IV và năm 2026"),"2026-12");
  assert.equal(D.periodNso("Báo cáo tình hình kinh tế – xã hội tháng Ba và quý I năm 2026"),"2026-03");
  assert.equal(D.periodNso("Báo cáo tình hình kinh tế – xã hội tháng Một năm 2027"),"2027-01");
  assert.equal(D.periodNso("Thông cáo báo chí"),null);
  assert.equal(D.periodIip("https://x/chi-so-san-xuat-cong-nghiep-thang-muoi-mot-nam-2026/"),"2026-11");
  assert.equal(D.periodIip("https://x/chi-so-san-xuat-cong-nghiep-thang-muoi-nam-2026/"),"2026-10");
  assert.equal(D.periodIip("https://x/chi-so-san-xuat-cong-nghiep-thang-nam-nam-2026/"),"2026-05");
  assert.equal(D.periodIip("https://x/bai-viet-khac/"),null);
  assert.equal(D.periodCredit("T10/2026"),"2026-10"); assert.equal(D.periodCredit("2026-03"),"2026-03"); assert.equal(D.periodCredit("Quý 3"),null);
});

/* 3. Data Provenance */
test("Provenance: nguồn thực dùng, kỳ, lần tải, thời điểm công bố chỉ khi nguồn có", ()=>{
  const B=D.build(inpFx(),NOW), S=B.report.series;
  assert.equal(S["fred.DFF"].prov.src,"NY Fed","chuỗi lấy từ nguồn thay thế phải ghi nguồn thay thế");
  assert.equal(S["fred.DFF"].prov.regSrc,"FRED");
  assert.equal(S["nso.cpi"].prov.per,"2026-11"); assert.equal(S["nso.cpi"].prov.pubAt,"2026-12-03T01:00:00Z");
  assert.equal(S["wb.NY.GDP.MKTP.KD.ZG"].prov.pubAt,"2026-12-10");
  assert.equal(S["fred.DGS10"].prov.pubAt,null,"FRED không có giờ công bố: không tự tạo");
  assert.equal(S["com.GEN1ST_BRENT_OIL"].prov.pubAt,null);
  assert.equal(S["nso.cpi"].prov.okAt,"2026-12-15 09:30Z");
  assert.equal(S["sbv.ib.ON"].prov.last,"2026-12-11","ngày áp dụng của NHNN dạng dd/MM/yyyy");
  const m2=macroFx({sbv:{ib:{d:"2026-12-14",r:{"Qua đêm":3.07,"1 Tuần":5.42,"3 Tháng":9}}}}); m2.src.sbvIb="ok (qua máy chủ trang)"; m2.src.sbvRate="lỗi: hết giờ chờ";
  const q=D.build(inpFx({macro:m2}),NOW).report.series;
  assert.equal(q["sbv.ib.ON"].prov.last,"2026-12-14","ưu tiên trang Lãi suất mới"); assert.equal(q["sbv.ib.ON"].prov.usingOld,false); assert.equal(q["sbv.ib.3M"].fresh.st,"ok");
  assert.equal(q["sbv.ib.1M"].fresh.st,"thieu","kỳ hạn NHNN để trống thì để trống, không lấy số khác thay");
  const st=D.build(inpFx({macro:macroFx({sstale:{"fred.DGS10":"2026-12-10"}})}),NOW).report.series["fred.DGS10"];
  assert.equal(st.prov.usingOld,true); assert.equal(st.prov.staleSince,"2026-12-10"); assert.equal(st.prov.okAt,null,"số cũ không được ghi là vừa tải");
});

/* 4. Freshness Engine theo tần suất công bố */
test("Freshness: số tháng không đổi trong kỳ vẫn còn mới; đến hạn thì chờ; quá hạn + cho phép thì cũ", ()=>{
  const R={t:"month",due:6,grace:3}, x={has:true,per:"2026-11"};
  for(let d=4;d<=31;d++){ const f=D.freshness(R,x,Date.parse(`2026-12-${String(d).padStart(2,"0")}T03:00:00Z`)); assert.equal(f.st,"ok","ngày "+d); }
  assert.equal(D.freshness(R,x,Date.parse("2027-01-07T03:00:00Z")).st,"cho");
  assert.equal(D.freshness(R,x,Date.parse("2027-01-09T03:00:00Z")).st,"cho");
  assert.equal(D.freshness(R,x,Date.parse("2027-01-10T03:00:00Z")).st,"cu");
  assert.equal(D.freshness(R,x,NOW).staleAt,"2027-01-10T00:00:00.000Z");
  assert.equal(D.freshness(R,{has:true,per:null},NOW).st,"?","không xác định kỳ thì không kết luận cũ");
});
test("Freshness: quý, ngày làm việc (có lịch nghỉ VN), số ngày, lần tải, phiên cuối ngày, thiếu số", ()=>{
  const Q={t:"quarter",due:6,grace:3};
  assert.equal(D.freshness(Q,{has:true,per:"2026-09"},Date.parse("2027-01-05T00:00:00Z")).st,"ok");
  assert.equal(D.freshness(Q,{has:true,per:"2026-09"},Date.parse("2027-01-10T00:00:00Z")).st,"cu");
  const B={t:"bday",n:3};
  assert.equal(D.freshness(B,{has:true,last:"2026-12-11"},NOW).st,"ok");     // thứ Sáu → thứ Ba: thiếu 1 ngày (thứ Hai)
  assert.equal(D.freshness(B,{has:true,last:"2026-12-08"},NOW).st,"cu");     // thiếu 9,10,11,14
  assert.equal(D.freshness(B,{has:true,last:"2026-12-09"},NOW).st,"cho");    // thiếu đúng 3
  const VN={t:"bday",n:1,vn:true}, tet=Date.parse("2027-02-12T10:00:00Z");
  assert.equal(D.bdaysBetween("2027-02-05","2027-02-12",true)<D.bdaysBetween("2027-02-05","2027-02-12",false),true,"lịch VN bỏ ngày nghỉ Tết");
  assert.ok(["ok","cho","cu"].includes(D.freshness(VN,{has:true,last:"2027-02-05"},tet).st));
  assert.equal(D.freshness({t:"days",n:10},{has:true,last:"2026-12-05"},NOW).st,"ok");
  assert.equal(D.freshness({t:"days",n:10},{has:true,last:"2026-12-01"},NOW).st,"cu");
  assert.equal(D.freshness({t:"poll",n:35},{has:true,okAt:NOW-40*864e5},NOW).st,"cu");
  assert.equal(D.freshness({t:"poll",n:35},{has:true,okAt:NOW-2*864e5},NOW).st,"ok");
  assert.equal(D.freshness({t:"nextlag",n:60},{has:true,per:"2026-10"},NOW).st,"ok");
  assert.equal(D.freshness({t:"nextlag",n:60},{has:true,per:"2026-08"},NOW).st,"cu");
  assert.equal(D.freshness({t:"eod"},{has:true,last:"2026-12-15",eod:"2026-12-15"},NOW).st,"ok");
  assert.equal(D.freshness({t:"eod"},{has:true,last:"2026-12-15",eod:"2026-12-14"},NOW).st,"cu","sau 15:15 chưa qua cổng cuối ngày");
  assert.equal(D.freshness({t:"eod"},{has:true,last:"2026-12-14"},Date.parse("2026-12-15T03:00:00Z")).st,"ok","trong giờ giao dịch phiên trước là đủ");
  assert.equal(D.freshness(B,{has:false},NOW).st,"thieu");
});

/* 5. Data Validation */
test("Validation: ngoài khoảng, không phải số, tương lai, trùng, sai thứ tự là lỗi; bước nhảy lớn là cảnh báo", ()=>{
  const e={min:0,max:25,jumpAbs:1};
  assert.equal(D.validate(e,[["2026-12-04",4.1],["2026-12-11",4.12]],NOW).ok,true);
  assert.match(D.validate(e,[["2026-12-04",4.1],["2026-12-11",41.2]],NOW).errs.join(),/ngoài khoảng/);
  assert.match(D.validate(e,[["2026-12-04",null]],NOW).errs.join(),/không phải số/);
  assert.match(D.validate(e,[["2027-03-01",4]],NOW).errs.join(),/tương lai/);
  assert.match(D.validate(e,[["2026-12-11",4],["2026-12-04",4]],NOW).errs.join(),/tăng dần/);
  assert.match(D.validate(e,[["2026-12",4],["2026-12",4]],NOW).errs.join(),/trùng/);
  const j=D.validate(e,[["2026-12-04",4.1],["2026-12-11",5.6]],NOW); assert.equal(j.ok,true); assert.match(j.warns.join(),/bước nhảy/);
  const B=D.build(inpFx(),NOW).report.series;
  assert.match(B["nsoIip.power"].val.warns.join()+B["nsoIip.power"].fresh.st,/thieu/,"thiếu số kỳ mới nhất");
});

/* 6. Cross-source Validation */
test("Cross-source: khớp, lệch, một nguồn (nguồn thay thế trùng nguồn đối chiếu), thiếu", ()=>{
  const ctx={macro:macroFx(),mk:mkFx(),xc:xcFx()}, X=id=>REG.xs.find(x=>x.id===id);
  assert.equal(D.xcheck(X("brent"),ctx,NOW).st,"khop");
  assert.equal(D.xcheck(X("gold"),ctx,NOW).st,"khop");
  assert.equal(D.xcheck(X("brent"),{...ctx,xc:xcFx(1.1)},NOW).st,"lech");
  assert.equal(D.xcheck(X("usdvnd"),ctx,NOW).st,"khop");      // 26080 so với 25950: lệch 0,5% < 2%
  assert.equal(D.xcheck(X("dff"),ctx,NOW).st,"mot-nguon","DFF đang lấy từ NY Fed thì không coi là đã đối chiếu");
  const r=D.xcheck(X("dgs10"),ctx,NOW); assert.equal(r.st,"khop"); assert.ok(r.n>=1);
  assert.equal(D.xcheck(X("dgs10"),{...ctx,macro:macroFx({fred:{DGS10:[["2026-12-11",5.2]]}})},NOW).st,"lech");
  assert.equal(D.xcheck(X("gdp"),ctx,NOW).st,"thieu","IMF lỗi: không có số đối chiếu");
  assert.equal(D.xcheck(X("gdp"),{...ctx,macro:macroFx({imf:{NGDP_RPCH:{"2024":7.1,"2025":8.0,"2026":7.0}}})},NOW).st,"khop");
});

/* 7. Revision History và Point-in-Time Storage */
test("PIT: lưu mọi phiên bản theo thời điểm thấy; nguồn sửa số thì thêm phiên bản và ghi sổ sửa; không xóa kỳ cũ", ()=>{
  const S1=D.extract(macroFx(),mkFx()); const a=D.pitUpdate(null,S1,"2026-12-15 09:30Z");
  assert.ok(a.added>0); assert.equal(a.rev.length,0); assert.equal(a.pit.since["nso.cpi"],"2026-12-15 09:30Z");
  assert.deepEqual(a.pit.s["nso.cpi"]["2026-11"],[[3.14,"2026-12-15 09:30Z"]]);
  assert.equal(a.pit.pub["nso.cpi"]["2026-11"],"2026-12-03T01:00:00Z");
  const m2=macroFx({nso:[{d:"2027-01-06",pub:"2027-01-06T01:00:00Z",title:"Báo cáo tình hình kinh tế – xã hội quý IV và năm 2026",cpi:3.3,core:4.1,iip:10,gdp:8.1},
    {d:"2026-12-03",pub:"2026-12-03T01:00:00Z",title:"Báo cáo tình hình kinh tế – xã hội tháng Mười Một và 11 tháng năm 2026",cpi:3.2,core:4.19,iip:18.6}],
    wb:{"NY.GDP.MKTP.KD.ZG":{"2025":8.02}}});
  const b=D.pitUpdate(JSON.parse(JSON.stringify(a.pit)),D.extract(m2,mkFx()),"2027-01-06 09:30Z");
  assert.deepEqual(b.pit.s["nso.cpi"]["2026-11"],[[3.14,"2026-12-15 09:30Z"],[3.2,"2027-01-06 09:30Z"]],"giữ số cũ và thêm số đã sửa");
  assert.ok(b.rev.some(r=>r[2]==="nso.cpi"&&r[4]==="2026-11"&&r[5]===3.14&&r[6]===3.2));
  assert.ok(b.pit.s["wb.NY.GDP.MKTP.KD.ZG"]["2024"],"nguồn bỏ kỳ cũ khỏi cửa sổ thì kho vẫn giữ");
  assert.ok(D.pitStats(b.pit).points>D.pitStats(a.pit).points);
  const c=D.pitUpdate(JSON.parse(JSON.stringify(b.pit)),D.extract(macroFx({sstale:{"fred.DGS10":"2026-12-10"},fred:{DGS10:[["2026-12-11",9.9]]}}),mkFx()),"2027-01-07 09:30Z");
  assert.ok(!c.rev.some(r=>r[2]==="fred.DGS10"),"số cũ đang giữ lại không được ghi như số mới");
});

/* 8. Latency Monitor */
test("Latency: đo giá cuối ngày, công bố thông tin, vĩ mô; bỏ các điểm nạp lùi", ()=>{
  const B=D.build(inpFx(),NOW), L=B.report.latency;
  assert.equal(L.px.n,2,"bỏ phiên ghi lúc nạp lùi"); assert.ok(Math.abs(L.px.med-1.36)<0.01,"trung vị "+L.px.med);
  assert.ok(Math.abs(L.px.p95-2.15)<0.01);
  assert.equal(L.disc.n,1); assert.ok(Math.abs(L.disc.med-(9*60+36-(16*60+17-7*60)))<1,"16:17:23 giờ VN công bố, 09:36Z ghi nhận");
  assert.equal(L.macroData.n,0,"lần nạp đầu không tính độ trễ");
  const p1=D.pitUpdate(null,D.extract(macroFx(),mkFx()),"2026-12-15 09:30Z").pit;
  const m2=macroFx({nso:[{d:"2027-01-06",pub:"2027-01-06T01:00:00Z",title:"Báo cáo tình hình kinh tế – xã hội tháng Mười Hai và năm 2026",cpi:3.3}]});
  const B2=D.build(inpFx({macro:m2,pit:p1}),Date.parse("2027-01-06T10:00:00Z")).report.latency;
  assert.ok(B2.macroPub.n>=1); assert.ok(B2.macroPub.med>0&&B2.macroPub.med<24);
  assert.ok(B2.macroData.n>=1);
});

/* 9. Data Quality Score */
test("Score: 0–100, chuỗi thiếu số 0 điểm, chuỗi quá hạn thấp hơn chuỗi còn mới, có điểm nhóm và máy chủ", ()=>{
  const R=D.build(inpFx(),NOW).report;
  for(const r of Object.values(R.series)){ assert.ok(r.score>=0&&r.score<=100,r.id+" "+r.score); }
  assert.equal(R.series["imf.NGDP_RPCH"].score,0);
  const old=D.build(inpFx({macro:macroFx({fred:{DGS2:[["2026-11-20",4.0]],DFF:[["2026-12-11",4.12]],DGS10:[["2026-12-11",4.65]]}})}),NOW).report.series;
  assert.equal(old["fred.DGS2"].fresh.st,"cu"); assert.ok(old["fred.DGS2"].score<old["fred.DGS10"].score);
  assert.ok(R.overall.score>0&&R.overall.score<100); assert.ok(R.groups.nso.score>0);
  assert.equal(R.hosts["www.imf.org"].kind,"auth"); assert.equal(R.hosts["www.imf.org"].uptime,0);
  assert.equal(R.hosts["www.nso.gov.vn"].uptime,1);
});
test("Score độc lập với điểm cổ phiếu: bộ chấm điểm và tín hiệu không đọc dữ liệu chất lượng", ()=>{
  for(const f of ["model.js","signals.js","run-signals.js","backtest.js","scorebt.js"]){
    const s=fs.readFileSync(path.join(ROOT,f),"utf8");
    assert.ok(!/dq\/|dq\.js|sources\.json|pit\//.test(s),f+" đọc dữ liệu chất lượng");
  }
  const s=fs.readFileSync(path.join(ROOT,"signals.js"),"utf8"); assert.ok(!/\bxc\b/.test(s),"chuỗi đối chiếu xc không được vào tín hiệu");
});

/* 10. Chạy thật trên thư mục giả lập: ghi kho, cập nhật manifest, chạy lại, chế độ chỉ đổi giao diện, kho hỏng */
function fixtureDir(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dq-")), A=path.join(dir,"a"); fs.mkdirSync(path.join(A,"p"),{recursive:true}); fs.mkdirSync(path.join(A,"disc"));
  const I=inpFx(), w=(f,o)=>fs.writeFileSync(path.join(dir,f),JSON.stringify(o));
  w("macro.json",I.macro); w("universe.json",I.uni); w("a/mk.json",I.mk); w("a/xc.json",I.xc); w("a/p/2026-A.json",I.pshard); w("a/disc/2026-12.json",I.disc[0]);
  w("a/manifest.json",Object.assign({v:1,lastDate:"2026-12-15",files:{"mk.json":1,"xc.json":1,"p/2026-A.json":1,"disc/2026-12.json":1}},I.man));
  return dir;
}
const run=(dir,now,env)=>spawnSync(process.execPath,[path.join(ROOT,"dq.js")],{env:Object.assign({},process.env,{DATA_DIR:dir,VS_NOW:now},env||{}),encoding:"utf8"});
test("Chạy thật: ghi báo cáo, kho theo thời điểm, trạng thái và khai báo trong manifest để lần sau được chép lại", ()=>{
  const dir=fixtureDir(), r=run(dir,"2026-12-15T10:00:00Z"); assert.equal(r.status,0,r.stderr+r.stdout);
  assert.match(r.stdout,/Chất lượng dữ liệu: \d+\/100/); assert.match(r.stdout,/Đối chiếu nguồn:/); assert.match(r.stdout,/Độ trễ/);
  const man=JSON.parse(fs.readFileSync(path.join(dir,"a/manifest.json"),"utf8"));
  for(const f of ["pit/macro.json","dq/report.json","dq/state.json"]) assert.ok(man.files[f]>0,"manifest thiếu "+f);
  assert.ok(man.pit.points>0); assert.ok(man.dq.score>0);
  const rep=JSON.parse(fs.readFileSync(path.join(dir,"a/dq/report.json"),"utf8"));
  assert.equal(Object.keys(rep.series).length,REG.series.length,"báo cáo đủ mọi chuỗi trong Registry");
  /* lần 2: nguồn sửa CPI tháng 11 và có kỳ tháng 12 */
  const m=JSON.parse(fs.readFileSync(path.join(dir,"macro.json"),"utf8")); m.updated="2027-01-06T09:30:00Z";
  m.nso.unshift({d:"2027-01-06",pub:"2027-01-06T01:00:00Z",title:"Báo cáo tình hình kinh tế – xã hội quý IV và năm 2026",cpi:3.3,core:4.1,iip:10,gdp:8.1}); m.nso[1].cpi=3.2;
  m.health["www.nso.gov.vn"].ok="2027-01-06T09:30:00Z"; fs.writeFileSync(path.join(dir,"macro.json"),JSON.stringify(m));
  const r2=run(dir,"2027-01-06T10:00:00Z"); assert.equal(r2.status,0,r2.stderr+r2.stdout);
  const man2=JSON.parse(fs.readFileSync(path.join(dir,"a/manifest.json"),"utf8"));
  assert.ok(man2.pit.points>man.pit.points); assert.ok(man2.pit.rev>=1);
  const rv=JSON.parse(fs.readFileSync(path.join(dir,"a/rev/2027.json"),"utf8")); assert.ok(rv.r.some(x=>x[1]==="vi-mo-pit"&&x[2]==="nso.cpi"));
  assert.ok(man2.files["rev/2027.json"]>0);
  const st=JSON.parse(fs.readFileSync(path.join(dir,"a/dq/state.json"),"utf8")); assert.equal(st.hosts["www.nso.gov.vn"],"11");
  /* chạy lại trên cùng macro.json: không đếm trùng lần chạy của máy chủ, không thêm phiên bản */
  const r3=run(dir,"2027-01-06T11:00:00Z"); assert.equal(r3.status,0);
  const man3=JSON.parse(fs.readFileSync(path.join(dir,"a/manifest.json"),"utf8")); assert.equal(man3.pit.points,man2.pit.points);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,"a/dq/state.json"),"utf8")).hosts["www.nso.gov.vn"],"11");
  /* chế độ chỉ đổi giao diện: không đổi tệp nào */
  const before=fs.readFileSync(path.join(dir,"a/pit/macro.json"),"utf8"), mb=fs.readFileSync(path.join(dir,"a/manifest.json"),"utf8");
  const r4=run(dir,"2027-01-07T10:00:00Z",{DQ_MODE:"copy"}); assert.equal(r4.status,0); assert.match(r4.stdout,/giữ nguyên/);
  assert.equal(fs.readFileSync(path.join(dir,"a/pit/macro.json"),"utf8"),before); assert.equal(fs.readFileSync(path.join(dir,"a/manifest.json"),"utf8"),mb);
  /* kho đã khai báo trong manifest nhưng không đọc được: dừng, không ghi đè */
  fs.unlinkSync(path.join(dir,"a/pit/macro.json"));
  const r5=run(dir,"2027-01-07T10:00:00Z"); assert.notEqual(r5.status,0); assert.match(r5.stderr,/thiếu/);
  assert.ok(!fs.existsSync(path.join(dir,"a/pit/macro.json")),"không tạo kho rỗng đè lên");
});

/* 11. Chống lùi kho theo thời điểm khi xuất bản (guard-deploy.js) */
test("Chống ghi đè: kho theo thời điểm vĩ mô giảm hoặc mất thì không xuất bản", ()=>{
  const live={id:"1.1",lastDate:"2026-12-15",files:100,pit:500}, ok={...live,pit:520};
  assert.deepEqual(G.compare({id:"1.1"},live,ok),[]);
  assert.match(G.compare({id:"1.1"},live,{...live,pit:400}).join(),/a\/pit/);
  assert.match(G.compare({id:"1.1"},live,{...live,pit:null}).join(),/a\/pit/);
  assert.deepEqual(G.compare({id:"1.1"},{...live,pit:null},{...live,pit:null}),[],"bản đang xuất bản chưa có kho thì không chặn");
  assert.equal(G.snap({files:{},pit:{points:7}},null,null).pit,7);
});
