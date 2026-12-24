/* Kiểm thử phần bổ sung của đợt chuyển sàn: trạng thái giao dịch từng mã (trade-status.js), quy định phiên đầu, dữ liệu nghiên cứu và thanh khoản
   tách nhóm (transfer-study.js), nhóm sự kiện, dòng tiền không đổi vì nhãn sàn. Dữ liệu giả lập, không gọi mạng ngoài. */
"use strict";
const test=require("node:test"), assert=require("node:assert/strict"), fs=require("fs"), path=require("path"), os=require("os"), {pathToFileURL}=require("url"), {execFileSync}=require("child_process");
const TS=require("../trade-status.js"), X=require("../exchange.js"), E=require("../transfer-study.js"), S=require("../signals.js"), {isTradingDay,build:brief}=require("../market-brief.js");
const T=X.T[0], MV=T.codes, D22="2026-12-22", D23="2026-12-23", D24="2026-12-24", D25="2026-12-25", D28="2026-12-28", D29="2026-12-29", ROOT=path.join(__dirname,"..");
const upTo=(end,n)=>{ const a=[]; let d=Date.parse(end+"T00:00:00Z"); while(a.length<n){ const s=new Date(d).toISOString().slice(0,10); if(isTradingDay(s)) a.unshift(s); d-=864e5; } return a; };
const after=(from,n)=>{ const a=[]; let d=Date.parse(from+"T00:00:00Z"); while(a.length<n){ const s=new Date(d).toISOString().slice(0,10); if(isTradingDay(s)) a.push(s); d+=864e5; } return a; };

/* ---------- trạng thái giao dịch ---------- */
test("Đọc tiêu đề văn bản của Sở: vào, ra, duy trì, chuyển diện, nhiều quyết định trong một tiêu đề",()=>{
  const p=t=>{ const x=TS.parse(t); return x&&(x.huy?"huy":"+"+x.add.join(",")+" -"+x.del.join(",")); };
  assert.equal(p("SHS: Quyết định về việc đưa cổ phiếu vào diện cảnh báo"),"+canh-bao -");
  assert.equal(p("Quyết định về việc duy trì diện hạn chế giao dịch"),"+han-che -");
  assert.equal(p("Quyết định về việc đưa ra khỏi diện hạn chế giao dịch"),"+ -han-che");
  assert.equal(p("Quyết định về việc chuyển cổ phiếu từ diện kiểm soát sang diện hạn chế giao dịch"),"+han-che -kiem-soat");
  assert.equal(p("Quyết định về việc chuyển từ diện bị kiểm soát sang diện bị cảnh báo"),"+canh-bao -kiem-soat");
  assert.equal(p("Quyết định chuyển sang diện bị kiểm soát, duy trì cảnh báo"),"+kiem-soat,canh-bao -");
  assert.equal(p("Quyết định chuyển sang diện đình chỉ giao dịch"),"+dinh-chi -han-che");
  assert.equal(p("Quyết định về việc đưa vào diện đình chỉ giao dịch, Quyết định về việc duy trì diện hạn chế giao dịch"),"+dinh-chi,han-che -");
  assert.equal(p("Thông báo về việc giữ nguyên diện cảnh báo và kiểm soát"),"+canh-bao,kiem-soat -");
  assert.equal(p("Quyết định hủy niêm yết cổ phiếu"),"huy");
  assert.equal(p("Quyết định đưa ra khỏi diện đình chỉ giao dịch, Quyết định duy trì diện hạn chế giao dịch và Thông báo về trạng thái chứng khoán đối với cổ phiếu G20"),"+han-che -dinh-chi","\"chứng khoán đối với\" không phải \"hoán đổi\"");
  assert.equal(p("Quyết định đưa khỏi diện hạn chế giao dich và Thông báo về trạng thái chứng khoán"),"+ -han-che"); assert.equal(p("Thông báo về việc đưa cổ phiếu ra khỏi diện kiểm soát do khắc phục vi phạm CBTT"),"+ -kiem-soat");
  assert.equal(p("Thông báo về việc đưa cổ phiếu vào diện cảnh báo (ngoại trừ, chậm 4 lần, giữ nguyên hạn chế giao dịch)"),"+canh-bao,han-che -");
  for(const t of ["Quyết định đình chỉ giải quyết vụ án dân sự","Quyết định tạm đình chỉ chức vụ Giám đốc chi nhánh","Thông báo của UBCKNN về đình chỉ các kiểm toán viên ký Báo cáo kiểm toán BCTC năm 2024"]) assert.equal(p(t),null,t);
  for(const t of ["Giải trình và biện pháp khắc phục tình trạng cổ phiếu bị cảnh báo","Quyết định về việc hủy niêm yết chứng quyền","Quyết định bổ nhiệm Trưởng Ban Kiểm soát","Thông báo về việc xử lý vi phạm","Báo cáo tài chính quý 3","Thông báo lưu ý khả năng cổ phiếu bị đưa vào diện cảnh báo"]) assert.equal(p(t),null,t);
});
const row=(id,c,d,t)=>[String(id),c,"other",d,"10:00:00","HNX",t,null];
test("Hạn chế riêng của từng mã giữ nguyên qua đợt chuyển sàn, chỉ đổi khi có văn bản mới của Sở",()=>{
  const c=MV[0], b=MV[1], R=[row(1,c,"2026-04-10","Quyết định đưa vào diện hạn chế giao dịch"),row(2,c,"2026-05-10","Quyết định đưa vào diện cảnh báo"),row(3,c,"2026-12-21","Quyết định hủy niêm yết cổ phiếu do chuyển niêm yết sang HOSE"),
    row(4,b,"2026-06-01","Quyết định đưa vào diện đình chỉ giao dịch"),row(5,c,"2027-01-15","Quyết định đưa ra khỏi diện hạn chế giao dịch")], s=TS.build(R,X), st=(k,d)=>{ const x=TS.at(s,k,d); return x&&x.st.join(); };
  for(const d of [D23,D24,D25,D28,D29]){ assert.equal(st(c,d),"canh-bao,han-che",d); assert.equal(st(b,d),"dinh-chi",d); assert.ok(TS.blocked(TS.at(s,b,d))); assert.ok(!TS.at(s,c,d).huy,"hủy niêm yết để chuyển sàn không phải hủy thật"); }
  assert.equal(st(c,"2027-01-15"),"canh-bao"); assert.equal(st(c,"2026-04-09"),null); assert.equal(TS.at(s,"FPT",D28),null);
  assert.equal(TS.text(TS.at(s,c,D28)),"hạn chế giao dịch, cảnh báo");
  assert.ok(TS.at(TS.build([row(9,"ABC",D22,"Quyết định hủy niêm yết cổ phiếu")],X),"ABC",D23).huy,"mã ngoài đợt chuyển: hủy thật");
});
test("Trạng thái trái với khớp lệnh thật: bỏ đình chỉ khi mã vẫn giao dịch, giữ hạn chế; mã không giao dịch giữ nguyên",()=>{
  const s=TS.build([row(1,"AAA","2026-03-02","Quyết định đưa vào diện đình chỉ giao dịch, Quyết định duy trì diện hạn chế giao dịch"),row(2,"AAA","2026-06-01","Quyết định duy trì diện hạn chế giao dịch"),row(3,"BBB","2026-03-02","Quyết định đưa vào diện đình chỉ giao dịch"),
    row(4,"CCC","2026-03-02","Quyết định đưa vào diện đình chỉ giao dịch"),row(5,"CCC","2026-09-01","Quyết định đưa vào diện đình chỉ giao dịch")],X);
  const act={AAA:["2026-04-01","2026-04-02","2026-07-01"],BBB:["2026-03-03","2026-03-04","2026-03-05"],CCC:["2026-05-04","2026-05-05"]}, fx=TS.reconcile(s,(c,d)=>act[c].filter(x=>x>d)), st=(c,d)=>TS.at(s,c,d).st.join();
  assert.deepEqual(fx,["AAA","CCC"]); assert.deepEqual([st("AAA","2026-03-10"),st("AAA","2026-04-02"),st("AAA",D23)],["han-che,dinh-chi","han-che","han-che"]); assert.equal(st("BBB",D23),"dinh-chi"); assert.deepEqual([st("CCC","2026-06-01"),st("CCC",D23)],["","dinh-chi"]);
});
test("Phân loại phiên: không có giao dịch, tạm ngừng, đình chỉ và thiếu dữ liệu là bốn loại khác nhau",()=>{
  const dc={st:["dinh-chi"]}, f=o=>TS.session(o);
  assert.deepEqual([f({rec:0,v:0}),f({rec:null,v:0,halted:true}),f({rec:0,v:0,status:dc}),f({rec:null,v:0}),f({rec:500,v:0}),f({rec:500,v:500}),f({rec:null,v:500}),f({rec:900,v:900,halted:true}),f({rec:null,v:null,status:{st:["tam-ngung"]}})],
    ["khong-khop","tam-ngung","dinh-chi","thieu","lech","khop","khop","khop","tam-ngung"]);
});

/* ---------- quy định phiên đầu ---------- */
test("28/12 chỉ khớp lệnh lô chẵn; từ 29/12 có thỏa thuận và lô lẻ; mã ngoài đợt chuyển không bị áp",()=>{
  const r=d=>X.rules("SHS",d);
  assert.equal(r(D23),null); for(const d of [D24,D25]) assert.deepEqual([r(d).trade,r(d).put],[false,false]);
  assert.deepEqual([r(D28).phase,r(D28).trade,r(D28).put,r(D28).odd,r(D28).lot,r(D28).maxOrder,r(D28).band],["phien-dau",true,false,false,100,500000,.07]);
  assert.deepEqual([r(D29).phase,r(D29).put,r(D29).odd],["thuong",true,true]); assert.equal(X.rules("FPT",D28),null);
});

/* ---------- dữ liệu nghiên cứu ---------- */
const HO=Array.from({length:30},(_,i)=>"H"+String(i).padStart(2,"0")), UP=Array.from({length:10},(_,i)=>"U"+String(i).padStart(2,"0")), NX=MV.slice(0,20);
function world(nPost,o={}){
  const dates=[...upTo(D23,80),D24,D25,...after(D28,nPost)], P={}, idx=new Map(dates.map((d,i)=>[d,1000+i]));
  const put=(c,k)=>{ const m=P[c]=new Map(); dates.forEach((d,i)=>{ if(T.hs.has(d)&&k==="N") return; const p=20*(1+.001*i); m.set(d,{c:p,ac:p,v:1e6,val:p*1e6/1e6,pv:k==="N"&&d===D28?0:1000}); }); };
  HO.forEach(c=>put(c,"H")); UP.forEach(c=>put(c,"U")); NX.forEach(c=>put(c,"N"));
  const stocks=[...HO.map(c=>({c,f:"HOSE",i:"Ngành A"})),...UP.map(c=>({c,f:"UPCOM",i:"Ngành A"})),...NX.map(c=>({c,f:X.floorAt(c,dates[dates.length-1],"HNX"),i:"Ngành A",fu:{mcap:1e12}}))];
  return {dates,P,idx,uni:{stocks},XF:X,status:o.status||{},at:"x"};
}
const t20=Object.assign({},T,{codes:NX,set:new Set(NX)});
test("Dữ liệu trước 5, 20, 60 phiên và sau 1, 5, 20, 60 phiên: ngày tạm ngừng không phải phiên, chưa đủ phiên thì ghi chưa xong",()=>{
  const c=NX[0], s0=E.study(world(0),t20), s1=E.study(world(1),t20), s5=E.study(world(5),t20), s60=E.study(world(60),t20);
  assert.deepEqual([s0.off[0],s0.off[s0.off.length-1],s0.dates.length],[-61,-1,61]); assert.equal(s0.dates[60],D23);
  assert.ok(!s60.dates.includes(D24)&&!s60.dates.includes(D25)); assert.equal(s60.dates[61],D28); assert.equal(s60.off[61],1); assert.equal(s60.dates.length,121);
  const done=s=>E.WIN.map(([k])=>+s.codes[c].w[k].done).join("");
  assert.deepEqual([done(s0),done(s1),done(s5),done(s60)],["1110000","1111000","1111100","1111111"]); assert.deepEqual([s5.done,s60.done],[false,true]);
  assert.equal(s0.codes[c].w.post5.ret,null,"chưa có phiên sau: để trống, không điền 0");
  for(const k of ["pre60","pre20","pre5"]) assert.deepEqual(s0.codes[c].w[k],s60.codes[c].w[k],"cửa sổ trước không đổi khi có thêm phiên sau");
  assert.equal(s60.codes[c].w.post1.restricted,1); assert.equal(s60.codes[c].w.pre5.restricted,undefined); assert.equal(s60.codes[c].d.pv[61],0); assert.equal(s60.codes[c].w.post5.valR>1,true);
  assert.equal(s60.event.rules.firstDay.methods.join(),"khop-lenh"); assert.equal(s60.codes[c].i,"Ngành A");
  assert.ok(Math.abs(s60.codes[c].w.post1.ret-((1+.001*82)/(1+.001*79)-1))<1e-4,"lợi nhuận phiên đầu tính từ giá 23/12");
  assert.ok(Math.abs(s60.codes[c].w.post5.relSec)<1e-5,"ngành đối chứng (không gồm mã chuyển sàn) đi cùng thì không có phần vượt trội"); assert.equal(s60.groups.hoseCu.n,30);
});
test("Thanh khoản tách nhóm: HOSE theo sàn tăng nhưng HOSE cũ, nhóm chuyển sàn, tập so sánh và toàn thị trường không tăng",()=>{
  const w=world(5), l=E.liquidity(w,t20), i=d=>l.t.indexOf(d), near=(a,b)=>Math.abs(a/b-1)<.02;
  assert.ok(near(l.hose.val[i(D28)]/l.hose.val[i(D23)],50/30),"sàn HOSE tăng do thêm mã");
  for(const k of ["hoseCu","chuyen","tong","upcom"]) assert.ok(near(l[k].val[i(D28)],l[k].val[i(D23)]),k);
  assert.ok(near(l.cmp.val[i(D28)],l.cmp.val[i(D23)])); assert.deepEqual([l.cmp.n,l.cmp.nChuyen],[50,20]); assert.equal(l.cmp.val[i(D24)],null); assert.equal(l.chuyen.val[i(D24)],null);
  assert.equal(l.hnxKhac.val.reduce((p,x)=>p+x,0),0); assert.deepEqual([D23,D24,D28,D29].map(d=>l.phase[i(d)]),["truoc","nghi","phien-dau","sau"]);
  assert.equal(l.chuyen.pval[i(D28)],0); assert.ok(l.chuyen.pval[i(D29)]>0); for(const j of l.t.keys()) assert.ok(near(l.hoseCu.val[j]+(l.chuyen.val[j]||0)+l.upcom.val[j],l.tong.val[j]));
  const dc=E.liquidity(world(5,{status:{[NX[0]]:[["2026-01-05",["dinh-chi"],"1","x"]]}}),t20); assert.equal(dc.cmp.nChuyen,19,"mã đình chỉ không vào tập so sánh");
});
test("Chạy cả bước trên tệp thật: ghi vào kho và manifest, giữ tệp khác; chạy lại cho cùng kết quả",()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"vs-ts-")), A=path.join(dir,"a"), w=world(2), wr=(p,o)=>{ fs.mkdirSync(path.dirname(path.join(dir,p)),{recursive:true}); fs.writeFileSync(path.join(dir,p),JSON.stringify(o)); }, rd=p=>JSON.parse(fs.readFileSync(path.join(A,p),"utf8"));
  try{
    const files={"ix.json":1,"disc/2026-04.json":1}, last=w.dates[w.dates.length-1];
    for(const y of ["2026"]){ const t=w.dates.filter(d=>d.startsWith(y)), s={}; for(const c in w.P){ const g=k=>t.map(d=>{ const x=w.P[c].get(d); return x?x[k]:null; }); s[c]={c:g("c"),ac:g("ac"),v:g("v"),val:g("val"),pv:g("pv")}; } wr("a/p/"+y+"-A.json",{t,s}); files["p/"+y+"-A.json"]=1; }
    wr("universe.json",w.uni); wr("a/ix.json",{VNINDEX:{t:w.dates,c:w.dates.map(d=>w.idx.get(d))}}); wr("a/disc/2026-04.json",{r:[row(1,NX[0],"2026-04-10","Quyết định đưa vào diện hạn chế giao dịch")]}); wr("a/manifest.json",{lastDate:last,files,status:{sig:"ok"}});
    const run=()=>execFileSync(process.execPath,[path.join(ROOT,"transfer-study.js")],{env:{...process.env,DATA_DIR:dir,VS_OFFLINE:"1"}}).toString();
    const out=run(), m=rd("manifest.json"), a=rd("xfer/"+T.id+".json"); assert.match(out,/60 phiên trước, 2 phiên sau/);
    assert.ok(["ix.json","disc/2026-04.json","p/2026-A.json","status.json","status-now.json","xfer/"+T.id+".json","xfer/"+T.id+"-liq.json"].every(f=>m.files[f]>0)); assert.equal(m.status.sig,"ok");
    assert.equal(Object.keys(a.codes).length,299); assert.deepEqual(a.codes[NX[0]].st,["han-che"]); assert.equal(rd("status-now.json").s[NX[0]][0][0],"han-che"); assert.equal(a.codes[MV[100]].w.pre60.ret,null,"mã không có giá: để trống");
    run(); const b=rd("xfer/"+T.id+".json"); a.at=b.at=0; assert.deepEqual(b,a);
  } finally{ fs.rmSync(dir,{recursive:true,force:true}); }
});

/* ---------- ngày công bố và ngày hiệu lực ---------- */
test("Ngày hiệu lực: đọc đúng câu của Sở; không ghi, sai định dạng hoặc quá xa ngày công bố thì để trống",()=>{
  const f=(t,p="2026-04-08")=>TS.effective(t,p);
  assert.equal(f("<p>Sở Giao dịch Chứng khoán TP.HCM công bố Quyết định về việc đưa cổ phiếu vào diện cảnh báo (do LNST chưa phân phối âm) kể từ ngày 14/04/2026 như sau:</p>"),"2026-04-14");
  assert.equal(f("kể từ ngày&nbsp;9/4/2026&nbsp;như sau"),"2026-04-09"); assert.equal(f("Quyết định số 12 ngày 01/04/2026 về việc giữ nguyên diện cảnh báo"),null);
  assert.equal(f("kể từ ngày 31/02/2026"),null); assert.equal(f("kể từ ngày 14/04/2027"),null); assert.equal(f("<div class=\"news-content\"></div>"),null); assert.equal(f(null),null);
});
test("Công bố khác hiệu lực: chưa tới ngày hiệu lực thì trạng thái cũ còn áp dụng, ghi rõ văn bản sắp có hiệu lực",()=>{
  const c="AAA", s=TS.build([row(1,c,"2026-03-02","Quyết định đưa vào diện cảnh báo"),row(2,c,"2026-04-08","Quyết định chuyển từ diện cảnh báo sang diện kiểm soát"),row(3,"BBB","2026-04-08","Quyết định đưa vào diện đình chỉ giao dịch")],X);
  assert.equal(TS.applyEff(s,{2:"2026-04-14",3:"2026-04-14",1:0}),2);
  const a=TS.at(s,c,"2026-04-10"), b=TS.at(s,c,"2026-04-14"); assert.deepEqual([a.st.join(),a.since,a.eff,a.next.st.join(),a.next.eff],["canh-bao","2026-03-02",null,"kiem-soat","2026-04-14"]);
  assert.deepEqual([b.st.join(),b.since,b.pub,b.eff,b.next],["kiem-soat","2026-04-14","2026-04-08","2026-04-14",undefined]);
  const d=TS.at(s,"BBB","2026-04-10"); assert.equal(TS.blocked(d),false,"mã vẫn giao dịch tới ngày hiệu lực"); assert.equal(TS.blocked(TS.at(s,"BBB","2026-04-14")),true); assert.equal(TS.at(s,"BBB","2026-04-07"),null);
  assert.equal(TS.session({rec:null,v:0,status:d}),"thieu","chưa đình chỉ mà thiếu bản ghi vẫn là thiếu dữ liệu");
});
test("Đối chiếu với khớp lệnh: đã biết ngày hiệu lực thì xét ngay từ ngày đó, không chờ 14 ngày",()=>{
  const mk=()=>TS.build([row(1,"AAA","2026-04-08","Quyết định đưa vào diện đình chỉ giao dịch")],X), days=["2026-04-10","2026-04-13","2026-04-15","2026-04-16"], f=(c,d)=>days.filter(x=>x>d);
  const a=mk(), b=mk(); TS.applyEff(b,{1:"2026-04-14"}); assert.deepEqual([TS.reconcile(a,f),TS.reconcile(b,f)],[[],["AAA"]]);
});
test("Đọc ngày hiệu lực theo lô: mỗi văn bản hỏi một lần, nguồn lỗi thì giữ phần đã đọc và hỏi lại lần sau",async()=>{
  const S={}; for(let i=0;i<150;i++) S["C"+i]=[["2026-04-08",["canh-bao"],String(1000+i),"x"]]; const F={}; let k=0;
  const get=async L=>{ if(++k===2) throw new Error("HTTP 503"); return L.map(id=>({newsId:id,newsContent:+id%2?"kể từ ngày 14/04/2026":""})); };
  const a=await E.readEff(S,F,get); assert.deepEqual([a.asked,a.read,a.err],[150,100,"HTTP 503"]); const b=await E.readEff(S,F,get); assert.deepEqual([b.asked,b.read,b.err],[50,50,null]); assert.equal((await E.readEff(S,F,get)).asked,0);
  assert.equal(Object.values(F).filter(Boolean).length,75);
});

/* ---------- công cụ đối chiếu từng mã ---------- */
async function recon(day,o={}){
  const http=require("http"), {execFile}=require("child_process"), L=[...upTo(D23,3),D24,D25,D28,D29].filter(d=>d<=day), hs=d=>T.hs.has(d), code=u=>decodeURIComponent(u), price=(c,d)=>10+(c.charCodeAt(1)%7);
  const px=d=>[...MV.filter(c=>!hs(d)&&!(o.lost||[]).includes(c)).map(c=>({code:c,floor:d>=D28?"HOSE":"HNX",basicPrice:price(c)+((o.ref||[]).includes(c)&&d===D28?1:0),ceilingPrice:(price(c)+((o.ref||[]).includes(c)&&d===D28?1:0))*1.07,floorPrice:1,close:price(c),nmVolume:(o.quiet||[]).includes(c)?0:1000,ptVolume:(o.put||[]).includes(c)&&d===D28||d===D29?500:0})),...HO.concat(Array.from({length:300},(_,i)=>"Z"+i)).map(c=>({code:c,floor:"HOSE",close:10,nmVolume:1,ptVolume:0}))];
  const site=(p)=>{ if(/universe/.test(p)) return {dates:L.map(d=>Date.parse(d+"T00:00:00Z")/1000),stocks:MV.map(c=>({c,f:X.floorAt(c,day,"HNX")}))};
    if(/status-now/.test(p)) return {s:{[MV[5]]:[["dinh-chi"],"2026-01-05","1"]}}; if(/floor\.json/.test(p)) return {d:day,h:day>=D28?Object.fromEntries(MV.map(c=>[c,[["2021-01-29","HNX"],[D28,"HOSE"]]])):{}};
    const m=p.match(/h-(.)\.json/); if(m) return Object.fromEntries(MV.filter(c=>c[0]===m[1]).map(c=>[c,{s:0,c:L.map(d=>price(c)+((o.web||[]).includes(c)?1:0)),v:L.map(d=>hs(d)?null:(o.quiet||[]).includes(c)?0:1000)}])); return null; };
  const srv=http.createServer((q,r)=>{ const u=code(q.url), d=(u.match(/date:([\d-]+)/)||[])[1]; let j=null;
    if(u.includes("/securities/stock")) j={data:{list:MV.concat(HO).map(c=>({code:c,ftdate:MV.includes(c)?Date.parse(D28+"T00:00:00Z")/1000:1e9}))}}; else if(u.includes("/stock_prices")) j={data:px(d)}; else if(u.includes("/stocks")) j={data:MV.map(c=>({code:c,floor:day>=D28&&!(o.late||[]).includes(c)?"HOSE":"HNX"}))}; else if(u.endsWith("/stats")) j={transfer:{groups:{sau:{events:3,missed:0,onlyVnd:1,offHome:0}},latency:{}}}; else j=site(u);
    r.writeHead(j?200:404,{"Content-Type":"application/json"}); r.end(JSON.stringify(j)); });
  await new Promise(z=>srv.listen(0,"127.0.0.1",z)); const b="http://127.0.0.1:"+srv.address().port, cwd=fs.mkdtempSync(path.join(os.tmpdir(),"vs-dc-"));
  try{ return await new Promise(z=>execFile(process.execPath,[path.join(ROOT,"tools","doi-chieu-chuyen-san.js"),day],{cwd,timeout:60000,env:{...process.env,SITE_URL:b,VND_URL:b,HOSE_URL:b,WORKER_URL:b,GITHUB_STEP_SUMMARY:path.join(cwd,"sum.md")}},(e,out)=>z({code:e?e.code:0,out:String(out),csv:fs.readFileSync(path.join(cwd,"doi-chieu-"+day+".csv"),"utf8"),sum:fs.readFileSync(path.join(cwd,"sum.md"),"utf8")}))); }
  finally{ srv.close(); fs.rmSync(cwd,{recursive:true,force:true}); }
}
test("Đối chiếu từng mã 23, 24, 25, 28, 29/12: dữ liệu đúng thì không có sai lệch, đủ 299 dòng",async()=>{
  const R=await Promise.all([D23,D24,D25,D28,D29].map(d=>recon(d))); R.forEach((r,i)=>{ assert.equal(r.code,0,r.out); assert.match(r.out,/0 cảnh báo, 0 sai lệch/,r.out); assert.equal(r.csv.trim().split("\n").length,300); assert.match(r.out,/299 dòng, 0 mã có sai lệch/); });
  assert.match(R[1].out,/tạm ngừng 299/); assert.match(R[3].out,/phiên đầu không có thỏa thuận, đúng quy định/); assert.match(R[4].out,/Thỏa thuận ngày 2026-12-29: 299 mã/); assert.match(R[3].out,/sau chuyển sàn: 3 tin/);
});
test("Đối chiếu 28/12 có lỗi: liệt kê đúng từng mã và lý do; mã không ai mua bán không phải sai lệch",async()=>{
  const r=await recon(D28,{lost:[MV[5],MV[7]],quiet:MV.slice(20,60),ref:[MV[8]],put:[MV[9]],web:[MV[10],MV[11],MV[12],MV[13]],late:[MV[14]]}), line=c=>r.csv.split("\n").find(l=>l.startsWith(c+","));
  assert.equal(r.code,1,r.out); assert.match(line(MV[7]),/SAI: không có bản ghi phiên/); assert.match(line(MV[5]),/đình chỉ/); assert.doesNotMatch(line(MV[5]),/SAI/); assert.match(line(MV[20]),/không ai mua bán/); assert.doesNotMatch(line(MV[20]),/SAI|lưu ý/);
  assert.match(line(MV[8]),/giá tham chiếu/); assert.match(line(MV[9]),/có thỏa thuận trong phiên đầu/); assert.match(line(MV[10]),/SAI: giá đóng cửa trên trang/); assert.match(line(MV[14]),/VNDirect báo sàn HNX/); assert.match(r.sum,new RegExp("\\| "+MV[7]+" \\|"));
});

/* ---------- dòng tiền ---------- */
async function morn(last,src){
  const L=upTo(last,60), tm=L.map(d=>Date.parse(d+"T00:00:00Z")/1000), H={}, stocks=[], codes=[...Array.from({length:40},(_,i)=>["H"+i,"HOSE"]),...MV.slice(0,30).map(c=>[c,src||X.floorAt(c,last,"HNX")])];
  codes.forEach(([c,f],j)=>{ stocks.push({c,f,i:"N"+(j%7),fu:{mcap:1e13}}); H[c]={s:0,o:[],h:[],l:[],c:[],v:[]}; L.forEach((d,k)=>{ H[c].c.push(10+(k%2)*.1); H[c].v.push(X.halted(c,d)?null:1e6); }); });
  const ix=()=>({t:tm,o:tm.map(()=>1000),h:tm.map(()=>1001),l:tm.map(()=>999),c:tm.map((_,k)=>1000+k),v:tm.map(()=>1e8)});
  const get=async u=>/h-A\.json/.test(u)?H:/foreigns/.test(u)?{data:[{code:MV[0],floor:src||"HOSE",netVal:-5e9,buyVal:0,sellVal:5e9},{code:"H1",floor:"HOSE",netVal:1e9,buyVal:1e9,sellVal:0}]}:(()=>{ throw new Error("không có mạng"); })();
  return (await brief({kind:"morning",uni:{dates:tm,shards:["A"],stocks,indices:{VNINDEX:ix(),VN30:ix(),HNX:ix(),UPCOM:ix()}},get,SITE:"x",W:new Set(),hold:{},today:after(last,2)[1],getText:async()=>""})).text;
}
test("Khối ngoại sau chuyển sàn: ghi riêng HOSE cũ và nhóm chuyển sàn, nhãn sàn chậm của nguồn không đổi kết quả",async()=>{
  const [a,b,c]=await Promise.all([morn(D28),morn(D28,"HNX"),morn(D23)]), f=s=>(s.match(/Khối ngoại[^.]*trên HOSE[^.]*\./)||[""])[0];
  assert.match(f(a),/nhóm chuyển từ HNX bán ròng.*HOSE cũ mua ròng/); assert.equal(f(a),f(b)); assert.doesNotMatch(f(c),/nhóm chuyển từ HNX/); assert.notEqual(f(c),"");
});
test("Thanh khoản, độ rộng, sức mạnh ngành: chỉ đổi nhãn sàn thì bộ tín hiệu cho kết quả giống hệt",()=>{
  const all=[...HO,...NX], mk=(last,lab)=>{ const L=upTo(last,140), s={}; all.forEach((c,j)=>{ const r=s[c]={o:[],h:[],l:[],c:[],ac:[],v:[],val:[],pe:[]}; L.forEach((d,k)=>{ if(X.halted(c,d)){ for(const f in r) r[f].push(null); return; } const p=20+Math.sin((k+j)/6)*.6, q=1e6*(1+.15*Math.sin(k*1.7+j)); for(const f of ["o","h","l","c","ac"]) r[f].push(p); r.v.push(q); r.val.push(q*p/1e3); r.pe.push(10); }); });
    return S.detect(S.build({shards:[{t:L,s}],uni:{stocks:all.map(c=>({c,f:HO.includes(c)?"HOSE":lab,i:"Ngành "+(all.indexOf(c)%3),i4:"x",fu:{mcap:1e13}}))},ix:{VNINDEX:{t:L,o:L.map(()=>1000),c:L.map(()=>1000)}}}),{look:3}).signals; };
  for(const d of [D23,D24,D25,D28,D29]){ assert.deepEqual(mk(d,"HNX"),mk(d,"HOSE"),d); assert.deepEqual(mk(d,"HOSE").map(s=>s.id),[],d); }
});

/* ---------- nhóm sự kiện ---------- */
test("Nhóm sự kiện chuyển sàn: đủ mốc, gắn tin theo giai đoạn, phiên đầu có hạn chế ghi riêng, tin ngoài nhóm không gắn",async()=>{
  const G=await import(pathToFileURL(path.join(ROOT,"scheduler","events.js")).href), g=G.GROUPS[0], at=d=>Date.parse(d+"T03:00:00Z");
  assert.equal(g.codes.length,299); assert.deepEqual(g.milestones.map(m=>[m.d,m.k]),[[D23,"phien-cuoi"],[D24,"tam-ngung"],[D25,"tam-ngung"],[D28,"phien-dau"],[D29,"quy-dinh-thuong"]]); assert.ok(g.milestones[3].restricted);
  assert.deepEqual([D23,D24,D28,D29,"2027-06-01","2026-11-01"].map(d=>{ const x=G.groupOf("SHS",at(d)); return x&&x.phase; }),["truoc","nghi","phien-dau","sau",null,null]); assert.equal(G.groupOf("FPT",at(D28)),null); assert.equal(G.groupOf(null,at(D28)),null);
});
