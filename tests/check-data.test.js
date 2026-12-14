/* Kiểm thử cổng chất lượng dữ liệu (check-data.js): dựng bộ dữ liệu giả, một "trang đang xuất bản" giả (máy chủ cục bộ),
   chạy check-data.js với giờ giả (VS_NOW) và kiểm tra mã thoát, thông báo, dấu đủ dữ liệu cuối ngày.
   Cổng cuối ngày phải áp dụng như nhau bất kể cách kích hoạt (schedule, workflow_dispatch của Worker, push).
   Chạy: node --test tests/ */
"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("fs"), path=require("path"), os=require("os"), http=require("http"), {execFile}=require("child_process");
const {isTradingDay}=require("../market-brief.js");
const ROOT=path.join(__dirname,"..");
const T="2026-12-14";                       // thứ Hai, ngày giao dịch
const tOf=iso=>Date.parse(iso+"T00:00:00Z")/1000-7*3600;   // isoU(tOf(iso)) = iso
function tradingDays(end,n){ const a=[]; let d=new Date(end+"T00:00:00Z"); while(a.length<n){ const s=d.toISOString().slice(0,10); if(isTradingDay(s)) a.unshift(s); d=new Date(d-864e5); } return a; }

/* bộ dữ liệu: o = tùy chọn làm hỏng */
function build(dir,o={}){
  const last=o.last||T, days=tradingDays(last,260); if(o.lastOverride) days[days.length-1]=o.lastOverride;
  const D=days.map(tOf), n=D.length;
  const stocks=[]; let i=0;
  const add=(f,k,x)=>{ for(let j=0;j<k;j++) stocks.push({c:f[0]+String(i++).padStart(4,"0"),f,x:x&&j<30?x:null}); };
  add("HOSE",400,"VN30"); add("HNX",300,null); add("UPCOM",620,null);
  const ix=k=>{ const c=Array.from({length:n},(_,j)=>1000+j+(k.length)), v=Array.from({length:n},(_,j)=>1e8+j*1000);
    if(o.ixSame===k){ c[n-1]=c[n-2]; v[n-1]=v[n-2]; } if(o.ixNoVol===k) v[n-1]=0;
    return {t:D.slice(),o:c.slice(),h:c.slice(),l:c.slice(),c,v}; };
  const U={dates:D,indices:{VNINDEX:ix("VNINDEX"),VN30:ix("VN30"),HNX:ix("HNX"),UPCOM:ix("UPCOM")},stocks};
  fs.mkdirSync(path.join(dir,"a"),{recursive:true});
  fs.writeFileSync(path.join(dir,"universe.json"),JSON.stringify(U));
  const H={}; let traded=0;
  stocks.forEach((s,j)=>{
    const c=Array(10).fill(10), v=Array(10).fill(1000);
    let live=true;
    if(o.cov!=null&&j%100>=o.cov*100) live=false;                         // độ phủ phiên cuối
    if(o.floorDead&&s.f===o.floorDead) live=false;                        // một sàn không cập nhật
    if(o.vn30Dead&&s.x==="VN30"&&j<o.vn30Dead) live=false;                // rổ VN30 thiếu
    if(!live) v[9]=0; else traded++;
    H[s.c]={o:c.slice(),h:c.slice(),l:c.slice(),c,v};
  });
  fs.writeFileSync(path.join(dir,"h-A.json"),JSON.stringify(H));
  for(const f of ["w5.json","fq.json","recs.json"]) fs.writeFileSync(path.join(dir,f),"{}");
  fs.writeFileSync(path.join(dir,"macro.json"),JSON.stringify({com:{USD_VND:25000}}));
  const A={firstDate:"2021-01-04",lastDate:o.archiveLast||days[days.length-1],updated:"x",files:{}}; if(o.eod) A.eod=o.eod;
  fs.writeFileSync(path.join(dir,"a","manifest.json"),JSON.stringify(A));
  return {traded};
}
/* "trang đang xuất bản" giả */
function serve(dir){
  return new Promise(res=>{ const s=http.createServer((q,r)=>{ const p=path.join(dir,decodeURIComponent(q.url.split("?")[0]).replace(/^\/data\//,""));
    if(fs.existsSync(p)&&fs.statSync(p).isFile()){ r.writeHead(200,{"content-type":"application/json"}); r.end(fs.readFileSync(p)); } else { r.writeHead(404); r.end(); } });
    s.listen(0,"127.0.0.1",()=>res(s)); });
}
function run(data,site,env){
  return new Promise(res=>execFile(process.execPath,[path.join(ROOT,"check-data.js")],{cwd:ROOT,env:{...process.env,DATA_DIR:data,SITE_URL:site,...env},timeout:60000},
    (err,out)=>res({code:err?err.code:0,out:String(out)})));
}
async function scenario(dataOpt,liveOpt,env){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"vs-cd-")), data=path.join(tmp,"data"), live=path.join(tmp,"live");
  build(data,dataOpt); build(live,liveOpt||{last:tradingDays(T,2)[0]});
  const s=await serve(live), site="http://127.0.0.1:"+s.address().port;
  try{ const r=await run(data,site,env); r.man=JSON.parse(fs.readFileSync(path.join(data,"a","manifest.json"),"utf8")); return r; }
  finally{ s.close(); fs.rmSync(tmp,{recursive:true,force:true}); }
}
const at=(hhmm,day=T)=>{ const [h,m]=hhmm.split(":").map(Number); return new Date(Date.parse(day+"T00:00:00Z")+((h-7)*60+m)*60e3).toISOString(); };
const PREV=tradingDays(T,2)[0];

for(const ev of ["schedule","workflow_dispatch","push"]){
  test(`dữ liệu đủ cuối ngày, kích hoạt ${ev}: đạt và ghi dấu eod`,async()=>{
    const r=await scenario({},null,{CHECK_MODE:"data",VS_NOW:at("16:00"),GITHUB_EVENT_NAME:ev});
    assert.equal(r.code,0,r.out); assert.equal(r.man.eod,T); assert.match(r.out,/Cổng cuối ngày .*đạt/);
  });
  test(`nguồn chưa cập nhật phiên hôm nay, kích hoạt ${ev}: chặn xuất bản`,async()=>{
    const r=await scenario({last:PREV},{last:PREV},{CHECK_MODE:"data",VS_NOW:at("15:35"),GITHUB_EVENT_NAME:ev});
    assert.equal(r.code,1,r.out); assert.match(r.out,/chưa có phiên hôm nay/);
  });
}
test("độ phủ khớp lệnh 50%: chặn",async()=>{
  const r=await scenario({cov:.5},null,{CHECK_MODE:"data",VS_NOW:at("16:00")});
  assert.equal(r.code,1,r.out); assert.match(r.out,/mã có khớp lệnh phiên hôm nay/);
});
test("độ phủ 90%: đạt",async()=>{
  const r=await scenario({cov:.9},null,{CHECK_MODE:"data",VS_NOW:at("16:00")});
  assert.equal(r.code,0,r.out); assert.equal(r.man.eod,T);
});
test("một sàn (HNX) không cập nhật dù tổng độ phủ ≥ 85%: chặn",async()=>{
  const r=await scenario({floorDead:"HNX"},null,{CHECK_MODE:"data",VS_NOW:at("16:00")});
  assert.equal(r.code,1,r.out); assert.match(r.out,/sàn HNX/);
});
test("chỉ số VN-Index trùng hệt phiên trước: chặn",async()=>{
  const r=await scenario({ixSame:"VNINDEX"},null,{CHECK_MODE:"data",VS_NOW:at("16:00")});
  assert.equal(r.code,1,r.out); assert.match(r.out,/VNINDEX: phiên hôm nay trùng hệt/);
});
test("chỉ số HNX khối lượng 0: chặn",async()=>{
  const r=await scenario({ixNoVol:"HNX"},null,{CHECK_MODE:"data",VS_NOW:at("16:00")});
  assert.equal(r.code,1,r.out); assert.match(r.out,/HNX: khối lượng/);
});
test("rổ VN30 thiếu 10 mã: chặn",async()=>{
  const r=await scenario({vn30Dead:10},null,{CHECK_MODE:"data",VS_NOW:at("16:00")});
  assert.equal(r.code,1,r.out); assert.match(r.out,/rổ VN30/);
});
test("kho chưa ghi phiên hôm nay: chặn",async()=>{
  const r=await scenario({archiveLast:PREV},null,{CHECK_MODE:"data",VS_NOW:at("16:00")});
  assert.equal(r.code,1,r.out); assert.match(r.out,/kho dữ liệu đến/);
});
test("trước 15:15 (đang giao dịch): không áp cổng cuối ngày, không ghi eod",async()=>{
  const r=await scenario({cov:.6},null,{CHECK_MODE:"data",VS_NOW:at("11:00")});
  assert.equal(r.code,0,r.out); assert.equal(r.man.eod,undefined); assert.match(r.out,/trước 15:15/);
});
test("phiên cuối rơi vào chủ nhật: chặn",async()=>{
  const r=await scenario({lastOverride:"2026-12-13",archiveLast:"2026-12-13"},{lastOverride:"2026-12-13",archiveLast:"2026-12-13"},{CHECK_MODE:"data",VS_NOW:at("10:00","2026-12-15")});
  assert.equal(r.code,1,r.out); assert.match(r.out,/không phải ngày giao dịch/);
});
test("chế độ chép (chỉ đổi giao diện): trùng bản đang xuất bản thì đạt và giữ eod của bản đó",async()=>{
  const r=await scenario({eod:T},{eod:T},{CHECK_MODE:"copy",VS_NOW:at("17:00")});
  assert.equal(r.code,0,r.out); assert.equal(r.man.eod,T); assert.match(r.out,/không áp dụng/);
});
test("chế độ chép không được tự ghi dấu eod mới",async()=>{
  const r=await scenario({},{},{CHECK_MODE:"copy",VS_NOW:at("17:00")});
  assert.equal(r.code,0,r.out); assert.equal(r.man.eod,undefined);
});
test("chế độ chép nhưng dữ liệu cũ hơn bản đang xuất bản: chặn",async()=>{
  const r=await scenario({last:PREV},{},{CHECK_MODE:"copy",VS_NOW:at("17:00")});
  assert.equal(r.code,1,r.out); assert.match(r.out,/cũ hơn bản đang xuất bản|chế độ chép dữ liệu nhưng/);
});
test("dữ liệu mới cũ hơn bản đang xuất bản (chế độ tải): chặn",async()=>{
  const r=await scenario({last:PREV},{},{CHECK_MODE:"data",VS_NOW:at("12:00")});
  assert.equal(r.code,1,r.out); assert.match(r.out,/cũ hơn bản đang xuất bản/);
});
