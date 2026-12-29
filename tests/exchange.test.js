/* Kiểm thử đợt chuyển sàn HNX → HOSE (exchange.js, exchange-transfer.json và các mô-đun dùng sàn). Dữ liệu giả lập, không gọi mạng ngoài.
   Mô phỏng riêng từng ngày 23, 24, 25 và 28/12/2026; nguồn chậm đổi sàn, mã ở hai sàn cùng lúc, mã chưa kịp cập nhật, lịch sử bị gián đoạn.
   Chạy: node --test tests/ */
"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("fs"), path=require("path"), os=require("os"), http=require("http"), {execFile}=require("child_process");
const D29="2026-12-29", {isTradingDay,build:brief}=require("../market-brief.js"), X=require("../exchange.js"), S=require("../signals.js"), SB=require("../scorebt.js");
const ROOT=path.join(__dirname,".."), TR=X.T[0], MV=TR.codes, D23="2026-12-23", D24="2026-12-24", D25="2026-12-25", D28="2026-12-28";
const tOf=iso=>Date.parse(iso+"T00:00:00Z")/1000;
function days(end,n){ const a=[]; let d=Date.parse(end+"T00:00:00Z"); while(a.length<n){ const s=new Date(d).toISOString().slice(0,10); if(isTradingDay(s)) a.unshift(s); d-=864e5; } return a; }

/* ---------- lịch chính thức và sàn theo ngày ---------- */
test("Lịch chuyển sàn: 299 mã không trùng, ngày hợp lệ và liền nhau",()=>{
  assert.equal(MV.length,299); assert.equal(new Set(MV).size,299); assert.ok(MV.every(c=>/^[A-Z0-9]{3}$/.test(c)));
  assert.deepEqual([TR.from,TR.to,TR.last,...TR.halt,TR.first],["HNX","HOSE",D23,D24,D25,D28]);
  assert.deepEqual(days(D28,4),[D23,D24,D25,D28],"bốn ngày giao dịch liên tiếp theo lịch của Sở");
  assert.ok(["SHS","PVS","IDC","CEO","MBS"].every(c=>MV.includes(c)));
});
test("Sàn theo ngày hiệu lực: không ghi đè HNX trong quá khứ thành HOSE; mã khác không đổi",()=>{
  assert.deepEqual([D23,D24,D25,D28,"2027-01-04"].map(d=>X.floorAt("SHS",d,"HNX")),["HNX","HNX","HNX","HOSE","HOSE"]);
  assert.deepEqual(["2024-05-10",D23,D28].map(d=>X.floorAt("SHS",d,"HOSE")),["HNX","HNX","HOSE"],"nguồn đã đổi sang HOSE, quá khứ vẫn là HNX");
  assert.equal(X.floorAt("FPT","2024-01-02","HOSE"),"HOSE"); assert.equal(X.floorAt("ACV",D28,"UPCOM"),"UPCOM");
  assert.deepEqual([X.floorAt("SHB","2021-10-08","HOSE"),X.floorAt("SHB","2021-10-11","HOSE")],["HNX","HOSE"],"đổi sàn trước đây giữ đúng ngày hiệu lực");
  assert.deepEqual([X.floorAt("BSR","2025-01-16","HOSE"),X.floorAt("BSR","2025-01-17","HOSE")],["UPCOM","HOSE"]);
  for(const c in X.H){ const h=X.H[c]; for(let i=1;i<h.length;i++){ assert.ok(h[i][0]>h[i-1][0],c); assert.notEqual(h[i][1],h[i-1][1],c); } }
  assert.equal(MV.filter(c=>X.H[c]&&X.H[c][X.H[c].length-1][1]!=="HNX").length,0,"mã trong danh sách đang ở HNX theo lịch sử sàn");
});
test("Nguồn báo sàn chậm hoặc sớm: dùng lịch chính thức và ghi nhận lệch",()=>{
  assert.deepEqual(X.effective("SHS","HNX",D28),{f:"HOSE",st:"late"}); assert.deepEqual(X.effective("SHS","HOSE",D25),{f:"HNX",st:"early"});
  assert.deepEqual(X.effective("SHS","HOSE",D28),{f:"HOSE",st:""}); assert.deepEqual(X.effective("SHS","HNX",D23),{f:"HNX",st:""});
  assert.deepEqual(X.effective("SHS","UPCOM","2027-05-01"),{f:"UPCOM",st:""},"về sau chuyển tiếp sang sàn khác: theo nguồn");
  assert.deepEqual([D23,D24,D25,D28].map(d=>X.halted("SHS",d)),[false,true,true,false]); assert.equal(X.halted("FPT",D24),false);
  assert.deepEqual([D23,D24,D28].map(d=>X.indexOn("HNX",d)),[true,false,false]); assert.ok(X.indexOn("UPCOM",D28)&&X.indexOn("VNINDEX",D28)&&X.indexOn("VN30",D28));
  assert.deepEqual([D23,D24,D28].map(d=>X.period("SHS",d)),["truoc","nghi","sau"]); assert.equal(X.period("FPT",D28),"");
});
test("Thông báo thủ tục chuyển sàn tách khỏi rủi ro thật",()=>{
  const n=(t,c="SHS",d=D23)=>X.notice(c,t,d);
  assert.equal(n("Thông báo về việc chuyển niêm yết cổ phiếu từ HNX sang HOSE"),"ro");
  assert.equal(n("Quyết định hủy niêm yết cổ phiếu do chuyển sàn sang Sở GDCK Thành phố Hồ Chí Minh"),"ro");
  assert.equal(n("Tạm ngừng giao dịch cổ phiếu để chuyển giao theo Thông tư 139/2025/TT-BTC"),"ro");
  assert.equal(n("Quyết định hủy niêm yết cổ phiếu"),"ngo"); assert.equal(n("Thông báo ngày giao dịch cuối cùng"),"ngo");
  assert.equal(n("Quyết định đình chỉ giao dịch cổ phiếu"),""); assert.equal(n("Quyết định hủy niêm yết bắt buộc do vi phạm công bố thông tin"),"");
  assert.equal(n("Quyết định hủy niêm yết cổ phiếu","FPT"),"","mã ngoài danh sách"); assert.equal(n("Quyết định hủy niêm yết cổ phiếu","SHS","2027-03-01"),"","ngoài thời gian chuyển giao");
  assert.equal(n("Báo cáo tài chính quý 4 năm 2026"),""); assert.equal(n("Nghị quyết HĐQT về việc chuyển nhượng cổ phần công ty con tại Hà Nội"),"");
});

/* ---------- cổng chất lượng: bốn ngày ---------- */
function data(dir,last,o={}){
  const L=days(last,260), T=L.map(tOf), n=L.length, stocks=[], H={}, rnd=k=>((k*7919)%100);
  const add=(c,f,extra)=>stocks.push(Object.assign({c,f},extra));
  for(let i=0;i<412;i++) add("H"+String(i).padStart(4,"0"),"HOSE",i<30?{x:"VN30"}:{});
  MV.forEach((c,i)=>{ if(o.miss&&i<o.miss) return; const src=o.late&&last>=D28?"HNX":last>=D28?"HOSE":"HNX", f=o.rawFloor?src:X.effective(c,src,last).f; add(c,f,src!==f?{fs:src}:{}); if(o.dup&&i<o.dup) add(c,f); });
  for(let i=0;i<804;i++) add("U"+String(i).padStart(4,"0"),"UPCOM");
  const ix=k=>{ let t=T.slice(); if(k==="HNX"&&!o.hnxStale) t=t.filter((_,j)=>L[j]<=D23); const c=t.map((_,j)=>1000+j+k.length), v=t.map((_,j)=>1e8+j*1000);
    if(o.ixSame===k){ c[c.length-1]=c[c.length-2]; v[v.length-1]=v[v.length-2]; } return {t,o:c,h:c,l:c,c,v}; };
  const indices={VNINDEX:ix("VNINDEX"),VN30:ix("VN30"),HNX:ix("HNX"),UPCOM:ix("UPCOM")}; if(o.noHnxIx) delete indices.HNX;
  fs.mkdirSync(path.join(dir,"a"),{recursive:true}); fs.writeFileSync(path.join(dir,"universe.json"),JSON.stringify({dates:T,indices,stocks:o.away?stocks.map((s,i)=>i>=500&&i<500+o.away?Object.assign({},s,{ms:last}):s):stocks}));
  const RC={}, ST={};
  stocks.forEach((s,j)=>{ const m=12, c=Array(m).fill(10), v=Array(m).fill(1000), dd=L.slice(-m), mvd=MV.includes(s.c);
    if(s.f==="UPCOM"&&rnd(j)<45) v.fill(0);                                        // UPCoM: nhiều mã không khớp lệnh, giống thực tế
    dd.forEach((d,k)=>{ if(mvd&&TR.halt.includes(d)) v[k]=o.haltZero?0:null; });
    if((o.dead==="chuyen"&&mvd)||(o.dead&&o.dead===s.f&&!mvd)) v[m-1]=0;
    if(o.gap&&mvd) for(let k=m-5;k<m-1;k++) if(v[k]>0&&rnd(j)<o.gap) v[k]=0;       // lịch sử gần đây bị thiếu phiên
    /* kho a/p và trạng thái: quiet = có phiên nhưng không ai mua bán; lost = nguồn không có bản ghi; lag = nguồn có khớp lệnh, bảng giá chưa có; susp = đang đình chỉ */
    const g=mvd?"chuyen":s.f, k=mvd?MV.indexOf(s.c):+s.c.slice(1), hit=x=>x&&x[0]===g&&(k*37)%100<x[1]; let q=v[m-1];
    if(hit(o.quiet)) q=v[m-1]=0; if(hit(o.lag)){ q=v[m-1]||1000; v[m-1]=0; } if(hit(o.lost)){ q=null; v[m-1]=0; }
    if(o.susp&&mvd&&k<o.susp){ v.fill(0); q=null; ST[s.c]=[["2026-05-04",["dinh-chi"],"1","Quyết định đình chỉ giao dịch"]]; }
    if(o.noRec&&mvd&&k<o.noRec) q=null; RC[s.c]={v:[q]};
    H[s.c]={o:c,h:c,l:c,c,v}; });
  if(o.rec){ fs.mkdirSync(path.join(dir,"a","p"),{recursive:true}); fs.writeFileSync(path.join(dir,"a","p",last.slice(0,4)+"-A.json"),JSON.stringify({t:[last],s:RC})); fs.writeFileSync(path.join(dir,"a","status.json"),JSON.stringify({s:ST})); }
  fs.writeFileSync(path.join(dir,"h-A.json"),JSON.stringify(H));
  for(const f of ["w5.json","fq.json","recs.json"]) fs.writeFileSync(path.join(dir,f),"{}");
  fs.writeFileSync(path.join(dir,"macro.json"),JSON.stringify({com:{USD_VND:1}}));
  fs.writeFileSync(path.join(dir,"a","manifest.json"),JSON.stringify({firstDate:"2021-01-04",lastDate:last,files:{}}));
}
const serve=dir=>new Promise(res=>{ const s=http.createServer((q,r)=>{ const p=path.join(dir,q.url.split("?")[0].replace(/^\/data\//,"")); if(fs.existsSync(p)){ r.writeHead(200); r.end(fs.readFileSync(p)); } else { r.writeHead(404); r.end(); } }); s.listen(0,"127.0.0.1",()=>res(s)); });
async function gate(last,o,env){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"vs-xf-")), a=path.join(tmp,"data"), b=path.join(tmp,"live");
  data(a,last,o); data(b,days(last,2)[0]); const s=await serve(b);
  try{ return await new Promise(res=>execFile(process.execPath,[path.join(ROOT,"check-data.js")],{cwd:ROOT,timeout:60000,env:{...process.env,DATA_DIR:a,SITE_URL:"http://127.0.0.1:"+s.address().port,CHECK_MODE:"data",VS_NOW:last+"T09:00:00Z",...env}},(e,out)=>{
    let eod=null; try{ eod=JSON.parse(fs.readFileSync(path.join(a,"a","manifest.json"),"utf8")).eod; }catch(x){} res({code:e?e.code:0,out:String(out),eod}); })); }
  finally{ s.close(); fs.rmSync(tmp,{recursive:true,force:true}); }
}
for(const [d,rx] of [[D23,/HNX 299\/299/],[D24,/299 mã, không tính vào độ phủ/],[D25,/299 mã, không tính vào độ phủ/],[D28,/HOSE 711\/711.*nhóm mã chuyển sàn 299\/299/]])
  test(`Cổng cuối ngày ${d}: đạt và ghi dấu đủ dữ liệu`,async()=>{ const r=await gate(d); assert.equal(r.code,0,r.out); assert.equal(r.eod,d); assert.match(r.out,rx); assert.doesNotMatch(r.out,/Cảnh báo:.*chuyển sàn/); });
test("28/12: nguồn không còn trả HNX-Index vẫn đạt; HNX-Index bị ghi thêm điểm sau ngày dừng thì chặn",async()=>{
  const [a,b]=await Promise.all([gate(D28,{noHnxIx:true}),gate(D28,{hnxStale:true})]);
  assert.equal(a.code,0,a.out); assert.equal(b.code,1,b.out); assert.match(b.out,/HNX đã dừng nhưng vẫn có điểm ngày 2026-12-28/);
});
test("Cổng vẫn chặn lỗi thật trong đợt chuyển sàn",async()=>{
  const [h24,u25,m28,h28,ix,v23]=await Promise.all([gate(D24,{dead:"HOSE"}),gate(D25,{dead:"UPCOM"}),gate(D28,{dead:"chuyen"}),gate(D28,{dead:"HOSE"}),gate(D28,{ixSame:"VNINDEX"}),gate(D23,{dead:"chuyen"})]);
  for(const [r,rx] of [[h24,/sàn HOSE/],[u25,/sàn UPCOM/],[m28,/nhóm mã chuyển sàn/],[h28,/sàn HOSE/],[ix,/VNINDEX: phiên hôm nay trùng hệt/],[v23,/sàn HNX/]]){ assert.equal(r.code,1,r.out); assert.match(r.out,rx); }
});
test("28/12: nguồn chậm đổi sàn thì cảnh báo, sàn đã sửa vẫn đạt; để sai sàn thì chặn",async()=>{
  const [a,b]=await Promise.all([gate(D28,{late:true}),gate(D28,{late:true,rawFloor:true})]);
  assert.equal(a.code,0,a.out); assert.match(a.out,/báo chậm 299/); assert.match(a.out,/kiểm tra lịch chuyển sàn có bị lùi không/);
  assert.equal(b.code,1,b.out); assert.match(b.out,/đang mang sai sàn/);
});
test("28/12: thiếu vài mã thì cảnh báo, thiếu hơn 10% thì chặn; mã trùng chỉ tính một lần; lịch sử gián đoạn không làm sai cổng",async()=>{
  const [few,many,dup,gap,zero]=await Promise.all([gate(D28,{miss:5}),gate(D28,{miss:40}),gate(D28,{dup:20}),gate(D28,{gap:30}),gate(D28,{haltZero:true})]);
  assert.equal(few.code,0,few.out); assert.match(few.out,/thiếu 5 mã chuyển sàn/);
  assert.equal(many.code,1,many.out); assert.match(many.out,/thiếu 40\/299/);
  assert.equal(dup.code,0,dup.out); assert.match(dup.out,/20 mã trùng/); assert.match(dup.out,/HOSE 711\/711/);
  assert.equal(gap.code,0,gap.out); assert.equal(zero.code,0,zero.out); assert.match(zero.out,/HOSE 711\/711/);
});

/* ---------- cổng: tách danh mục, độ phủ dữ liệu và hoạt động khớp lệnh ---------- */
for(const d of [D23,D24,D25,D28,D29])
  test(`Phân loại phiên ${d}: đủ dữ liệu thì đạt, ngày tạm ngừng không tính là thiếu`,async()=>{ const r=await gate(d,{rec:true}); assert.equal(r.code,0,r.out); assert.equal(r.eod,d);
    const halt=TR.halt.includes(d); assert.match(r.out,halt?/nhóm mã chuyển sàn: 0 có khớp lệnh, 0 không ai mua bán, 299 tạm ngừng, 0 đình chỉ, 0 thiếu dữ liệu/:/nhóm mã chuyển sàn: 299 có khớp lệnh, 0 không ai mua bán, 0 tạm ngừng, 0 đình chỉ, 0 thiếu dữ liệu/);
    if(d>D23) assert.match(r.out,/Danh mục chuyển sàn: 299\/299 mã/); });
test("Phiên ít giao dịch khác với thiếu dữ liệu: 20% mã không ai mua bán thì cảnh báo và vẫn đạt; cùng số đó nhưng không có bản ghi thì chặn",async()=>{
  const [quiet,lost,lag,strict]=await Promise.all([gate(D28,{rec:true,quiet:["chuyen",20]}),gate(D28,{rec:true,lost:["chuyen",20]}),gate(D28,{rec:true,lag:["chuyen",20]}),gate(D28,{quiet:["chuyen",20]})]);
  assert.equal(quiet.code,0,quiet.out); assert.match(quiet.out,/phiên ít giao dịch, không phải thiếu dữ liệu/); assert.equal(quiet.eod,D28);
  assert.equal(lost.code,1,lost.out); assert.match(lost.out,/độ phủ dữ liệu nhóm mã chuyển sàn/); assert.match(lost.out,/không có bản ghi/);
  assert.equal(lag.code,1,lag.out); assert.match(lag.out,/nguồn có khớp lệnh, bảng giá chưa có/);
  assert.equal(strict.code,1,strict.out); assert.match(strict.out,/dùng ngưỡng chặt 85%/);
});
test("Ngưỡng 85% vẫn chặn HOSE; nhóm ít giao dịch xuống dưới 70% vẫn chặn dù đủ bản ghi",async()=>{
  const [h,x,u]=await Promise.all([gate(D29,{rec:true,quiet:["HOSE",40]}),gate(D28,{rec:true,quiet:["chuyen",40]}),gate(D23,{rec:true,quiet:["chuyen",20]})]);
  assert.equal(h.code,1,h.out); assert.match(h.out,/sàn HOSE/); assert.equal(x.code,1,x.out); assert.match(x.out,/nhóm mã chuyển sàn/);
  assert.equal(u.code,0,u.out); assert.match(u.out,/Cảnh báo: sàn HNX/);
});
test("Mã đình chỉ không tính vào mẫu số độ phủ; không có văn bản đình chỉ mà không có bản ghi thì là thiếu dữ liệu",async()=>{
  const [s,n]=await Promise.all([gate(D28,{rec:true,susp:60}),gate(D28,{rec:true,lost:["chuyen",20]})]);
  assert.equal(s.code,0,s.out); assert.match(s.out,/nhóm mã chuyển sàn: 239 có khớp lệnh, 0 không ai mua bán, 0 tạm ngừng, 60 đình chỉ, 0 thiếu dữ liệu; độ phủ mã đủ điều kiện 239\/239/); assert.equal(n.code,1);
});
test("Mã vắng khỏi nguồn: cảnh báo vắng, không kết luận hủy niêm yết, không chặn",async()=>{
  const r=await gate(D28,{rec:true,away:3}); assert.equal(r.code,0,r.out); assert.match(r.out,/3 mã vắng khỏi danh sách của nguồn, chưa có bằng chứng hủy niêm yết/);
});

/* ---------- tín hiệu ---------- */
const HO=Array.from({length:40},(_,i)=>"H"+String(i).padStart(2,"0")), NX=MV.slice(0,40);
function raw(last,o={}){
  const L=days(last,140), s={}, all=[...HO,...NX];
  all.forEach((c,j)=>{ const mv=NX.includes(c), r={o:[],h:[],l:[],c:[],ac:[],v:[],val:[],pe:[]};
    L.forEach((d,k)=>{ const halt=mv&&TR.halt.includes(d), p=20+Math.sin((k+j)/6)*.6, v=1e6*(1+.15*Math.sin(k*1.7+j)); const spike=o.spike===c&&d===o.spikeDay, px=spike?p*1.065:p;
      if(halt&&!o.zeroRows){ for(const f in r) r[f].push(null); return; }
      const q=halt?0:v*(spike?6:1)*(o.lag&&!mv?5:1); r.o.push(p); r.h.push(px*1.01); r.l.push(p*.99); r.c.push(px); r.ac.push(px); r.v.push(q); r.val.push(q*px/1e3); r.pe.push(10); });
    s[c]=r; });
  return {xf:o.xf,shards:[{t:L,s}],uni:{stocks:all.map(c=>({c,f:o.floor||(NX.includes(c)?X.floorAt(c,last,"HNX"):"HOSE"),i:NX.includes(c)?"Ngành A":"Ngành B",i4:"x",fu:{mcap:1e13}}))},ix:{VNINDEX:{t:L,o:L.map(()=>1000),c:L.map(d=>o.lag&&d>=D24?1040:1000)}},disc:o.disc?[{r:o.disc}]:[]};
}
const sig=(last,o,opt)=>S.detect(S.build(raw(last,o)),opt);
test("Tín hiệu 23, 24, 25, 28/12: không có tín hiệu nào chỉ do đổi sàn hoặc do hai ngày tạm ngừng",()=>{
  for(const d of [D23,D24,D25,D28,"2026-12-29","2027-01-05"]) for(const zeroRows of [false,true]){
    for(const lag of [false,true]){ const r=sig(d,{zeroRows,lag},{look:3}); assert.deepEqual(r.signals.map(s=>s.id),[],d+" "+zeroRows+" "+lag); } }
});
test("Đối chứng: nếu coi hai ngày tạm ngừng là phiên khối lượng 0 thì sinh tín hiệu giả",()=>{
  const none=X.create({transfers:[]},null), r=[D24,D25,D28].flatMap(d=>sig(d,{zeroRows:true,lag:true,xf:none},{look:1}).signals);
  assert.ok(r.some(s=>s.t==="rot"),"luân chuyển ngành giả: "+r.map(s=>s.id).join(" "));
});
test("28/12: biến động thật của mã vừa chuyển vẫn phát hiện được, so với phiên 23/12; không phụ thuộc nhãn sàn",()=>{
  const c=NX[3], a=sig(D28,{spike:c,spikeDay:D28},{look:1}).signals, v=a.find(s=>s.id==="vol|"+c+"|"+D28);
  assert.ok(v,a.map(s=>s.id).join(" ")); assert.ok(v.x.r>.04&&v.x.vr>4);
  for(const floor of ["HOSE","HNX"]) assert.deepEqual(sig(D28,{spike:c,spikeDay:D28,floor},{look:1}).signals,a);
});
test("Công bố chuyển sàn không thành tín hiệu rủi ro; đình chỉ thật vẫn là rủi ro",()=>{
  const row=(id,c,t)=>[id,c,"other",D23,"","",t,null], disc=[row("1",NX[0],NX[0]+": Quyết định hủy niêm yết cổ phiếu để chuyển sang HOSE"),row("2",NX[1],NX[1]+": Tạm ngừng giao dịch cổ phiếu"),row("3",NX[2],NX[2]+": Quyết định đình chỉ giao dịch cổ phiếu"),row("4",HO[0],HO[0]+": Quyết định hủy niêm yết cổ phiếu")];
  assert.deepEqual(sig(D23,{disc},{look:1}).signals.filter(s=>s.t==="risk").map(s=>s.code).sort(),[NX[2],HO[0]].sort());
});
test("Kho tín hiệu: ngày ngừng giữ giá để đo lợi nhuận, không có giá mở cửa để vào lệnh; mã không chuyển sàn không đổi",()=>{
  const A=S.build(raw(D28)), i24=A.di[D24], P=A.px[NX[0]], Q=A.px[HO[0]];
  assert.equal(P.c[i24],P.c[i24-1]); assert.equal(P.o[i24],null); assert.equal(P.v[i24],null); assert.deepEqual([...P.hal],[i24,i24+1]); assert.equal(Q.hal,undefined);
  const early=raw(D23), B=S.build(early), C=S.build(Object.assign({},early,{xf:X.create({transfers:[]},null)}));
  assert.deepEqual(JSON.stringify(B.px),JSON.stringify(C.px),"dữ liệu trước ngày chuyển không đổi, kết quả kiểm định cũ giữ nguyên");
  assert.ok(SB.VER);
});

/* ---------- bản tin thị trường ---------- */
async function mb(last,o={}){
  const L=days(last,60), T=L.map(tOf), H={}, stocks=[];
  const add=(c,f,v)=>{ stocks.push({c,f,i:"N"+(stocks.length%7),fu:{mcap:1e13}}); H[c]={s:0,o:[],h:[],l:[],c:[],v:[]}; L.forEach((d,k)=>{ const h=X.halted(c,d); H[c].c.push(10+(k%2)*.1); H[c].v.push(h?null:v); }); };
  for(let i=0;i<50;i++) add("H"+i,"HOSE",1e6); MV.slice(0,30).forEach(c=>add(c,o.src||X.effective(c,"HNX",last).f,1e6)); for(let i=0;i<20;i++) add("U"+i,"UPCOM",1e6);
  const ix=t=>({t,o:t.map(()=>1000),h:t.map(()=>1001),l:t.map(()=>999),c:t.map((_,k)=>1000+k),v:t.map(()=>1e8)});
  const uni={dates:T,shards:["A"],stocks,indices:{VNINDEX:ix(T),VN30:ix(T),HNX:ix(T.filter((_,k)=>L[k]<=D23)),UPCOM:ix(T)}};
  const get=async u=>/h-A\.json/.test(u)?H:/foreigns/.test(u)?{data:[{code:MV[0],floor:"HNX",netVal:5e9,buyVal:5e9,sellVal:0},{code:"H1",floor:"HOSE",netVal:1e9,buyVal:1e9,sellVal:0}]}:/floor\.json/.test(u)?null:/cov\.json/.test(u)&&o.cov?o.cov:(()=>{ throw new Error("không có mạng"); })();
  return brief({kind:o.kind||"post",uni,get,SITE:"x",W:new Set(),hold:{},today:o.today||last,getText:async()=>""});
}
test("Bản tin 23/12: đủ ba sàn; 24–25/12: không tính mã tạm ngừng, không báo thanh khoản sụt; 28/12: gộp vào HOSE, bình quân cùng nhóm mã",async()=>{
  const [a,b,c,d]=await Promise.all([mb(D23),mb(D24),mb(D25),mb(D28)]);
  assert.match(a.text,/3 sàn/); assert.match(a.text,/HNX: (30|0) tăng/); assert.match(a.text,/HNX-Index/);
  for(const x of [b,c]){ assert.match(x.text,/2 sàn/); assert.doesNotMatch(x.text,/HNX-Index|HNX: \d/); assert.match(x.text,/30 cổ phiếu HNX tạm ngừng giao dịch để chuyển sang HOSE/); assert.match(x.text,/bình quân 20 phiên [01]%/); }
  assert.match(d.text,/HOSE: (80|0) tăng/); assert.doesNotMatch(d.text,/HNX: \d|HNX-Index/); assert.match(d.text,/bình quân 20 phiên [01]%/); assert.match(d.text,/được tính vào VN-Index/);
});
test("Bản tin khi danh mục thiếu mã: thiếu ít thì ghi chú, thiếu quá ngưỡng thì không nêu chỉ tiêu bị ảnh hưởng",async()=>{
  const c=(n,d=D29)=>({v:1,d,away:[],gone:[],lost:Array.from({length:n},(_,i)=>"H"+i)}), [ok,few,many,old]=await Promise.all([mb(D29),mb(D29,{cov:c(1)}),mb(D29,{cov:c(12)}),mb(D29,{cov:c(12,D28)})]);
  assert.match(ok.text,/bình quân 20 phiên/); assert.doesNotMatch(ok.text,/Thiếu dữ liệu|Không tính/); assert.equal(old.text,ok.text,"mã thiếu của phiên khác không áp dụng cho phiên này");
  assert.match(few.text,/Thiếu dữ liệu 1 mã \(H0\)/); assert.match(few.text,/bình quân 20 phiên/); assert.match(few.text,/Kéo VN-Index/);
  assert.match(many.text,/Không tính so sánh thanh khoản/); assert.doesNotMatch(many.text,/hơn bình quân 20 phiên|Kéo VN-Index \(/);
});
test("Bản tin 28/12 khi nguồn chưa đổi sàn: vẫn đúng HOSE; bản tin sáng 24/12 và 28/12 nêu sự kiện chuyển sàn",async()=>{
  const [a,m24,m28]=await Promise.all([mb(D28,{src:"HNX"}),mb(D23,{kind:"pre",today:D24}),mb(D25,{kind:"pre",today:D28})]);
  assert.match(a.text,/HOSE: (80|0) tăng/); assert.match(m24.text,/299 cổ phiếu HNX: tạm ngừng giao dịch/); assert.match(m28.text,/phiên đầu tiên trên HOSE/);
});
/* Lịch nghỉ giao dịch: nguồn là thông báo của HOSE (năm 2027 đăng 11/12/2026). Lịch sai làm cổng cuối ngày đòi số của phiên không có, hoặc bỏ qua một phiên thật */
test("Lịch giao dịch: ngày nghỉ 2026 và 2027 đúng thông báo của HOSE",()=>{ const {HOLIDAYS}=require("../market-brief.js"), of=y=>[...HOLIDAYS].filter(d=>d.startsWith(y)).sort();
  assert.deepEqual(of("2026"),["2026-01-01","2026-01-02","2026-02-16","2026-02-17","2026-02-18","2026-02-19","2026-02-20","2026-04-27","2026-04-30","2026-05-01","2026-08-31","2026-09-01","2026-09-02","2026-11-24"]);
  assert.deepEqual(of("2027"),["2027-01-01","2027-02-04","2027-02-05","2027-02-08","2027-02-09","2027-02-10","2027-04-16","2027-04-30","2027-05-03","2027-07-27","2027-09-02","2027-09-03","2027-11-24"]);
  for(const d of ["2027-02-11","2027-02-12","2027-02-03","2027-01-04"]) assert.equal(isTradingDay(d),true,d+" là phiên thật"); for(const d of HOLIDAYS) assert.equal(isTradingDay(d),false); });
