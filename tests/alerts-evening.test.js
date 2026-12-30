/* Bản tin tối 20:30 (alerts-run.js): chạy cả tệp với mạng và máy gửi thư giả, không gửi gì ra ngoài. */
"use strict";
const test=require("node:test"), assert=require("node:assert"), fs=require("fs"), os=require("os"), path=require("path"), {execFileSync}=require("child_process");
const ROOT=path.join(__dirname,"..");
const MOCK=`const fs=require("fs"),M=require("module"),F=process.env.MOCK_FILE,rd=()=>JSON.parse(fs.readFileSync(F,"utf8")),wr=x=>fs.writeFileSync(F,JSON.stringify(x));
const L=M._load; M._load=function(n,...a){ if(n==="nodemailer") return {createTransport:()=>({sendMail:async m=>{ const d=rd(); d.mails.push({subject:m.subject,text:m.text,html:m.html}); wr(d); }})}; return L.call(this,n,...a); };
global.fetch=async(u,o={})=>{ u=String(u); const d=rd(), J=x=>({ok:true,status:200,json:async()=>x});
  if(u.includes("/api/events?ack=1")){ const b=JSON.parse(o.body); d.acks.push(...b.items.map(x=>x.eid)); wr(d); return J({ok:1}); }
  if(u.includes("/api/events")) return J(d.feed);
  if(u.includes("/api/alert")){ if(o.method==="PUT"){ d.state=JSON.parse(o.body).state; wr(d); return J({ok:1}); } return J({watch:{stars:["WWW"],hold:{}},state:d.state}); }
  if(u.includes("universe.json")) return J({stocks:[["AAA",5e11],["BBB",5e12],["WWW",5e11]].map(([c,m])=>({c,fu:{mcap:m}}))});
  return {ok:false,status:404,json:async()=>null}; };`;
const ev=(id,code,prio)=>({id,code,prio,type:"pha-loang",title:"Tin "+id,ver:1,t:{pub:"2026-12-29T11:00:00Z",ingest:"2026-12-29T11:00:30Z"},sources:[{src:"hose",name:"HOSE",id}]});
function env(items,state){ const dir=fs.mkdtempSync(path.join(os.tmpdir(),"vs-")), f=path.join(dir,"d.json"), m=path.join(dir,"m.js"); fs.writeFileSync(m,MOCK);
  fs.writeFileSync(f,JSON.stringify({mails:[],acks:[],state:state||{},feed:{items,pending:items.map(x=>({id:x.id,ver:1}))}}));
  return at=>{ const d=JSON.parse(fs.readFileSync(f)); const t=new Date(Date.parse(at+":00Z")-7*3600e3).toISOString(); d.feed.at=t; d.feed.health={lastTick:t}; d.mails=[]; fs.writeFileSync(f,JSON.stringify(d));
    execFileSync(process.execPath,["-r",m,"alerts-run.js","--at="+at],{cwd:ROOT,env:{PATH:process.env.PATH,MOCK_FILE:f,ALERT_TOKEN:"x",SMTP_USER:"a@b",SMTP_PASS:"x"}}); return JSON.parse(fs.readFileSync(f)); }; }
const done=d=>({day:{[d]:{n:0,morning:1,digest:1}}});
const toi=d=>d.mails.filter(m=>/bản tin tối/.test(m.subject));

test("20:29 chưa gửi, 20:30 gửi đúng tin P1 đang chờ, sau đó không gửi lại",()=>{
  const run=env([ev("p1nho","AAA","P1"),ev("p2nho","AAA","P2"),ev("p3nho","AAA","P3")],done("2026-12-29"));
  assert.equal(run("2026-12-29T20:29").mails.length,0);
  const d=run("2026-12-29T20:30"); assert.equal(d.mails.length,1); assert.match(d.mails[0].subject,/bản tin tối 29\/12\/2026 · 1 tin/); assert.match(d.mails[0].text,/p1nho/); assert.doesNotMatch(d.mails[0].text,/p2nho|p3nho/);
  assert.match(d.mails[0].html,/công bố sau bản tổng kết/); assert.deepEqual(d.acks,["p1nho"]);
  assert.deepEqual(d.state.queue.map(a=>a.ev.eid).sort(),["p2nho","p3nho"]);          // P2, P3 vẫn chờ bản tin sáng
  assert.equal(run("2026-12-29T21:00").mails.length,0);
  const s=run("2026-12-30T08:00"); assert.equal(s.mails.length,1); assert.doesNotMatch(s.mails[0].text,/p1nho/); assert.match(s.mails[0].text,/p2nho/);
});
test("mã lớn và mã theo dõi vẫn gửi ngay, không lặp trong bản tin tối",()=>{
  const d=env([ev("lon","BBB","P1"),ev("theodoi","WWW","P1"),ev("nho","AAA","P1")],done("2026-12-29"))("2026-12-29T20:30");
  assert.equal(d.mails.length,2); const [a]=d.mails.filter(m=>!/bản tin tối/.test(m.subject)); assert.match(a.text,/lon/); assert.match(a.text,/theodoi/); assert.doesNotMatch(toi(d)[0].text,/Tin lon|theodoi/);
  assert.deepEqual(d.acks.sort(),["lon","nho","theodoi"]);
});
test("không có tin P1 chờ thì không gửi; tin đến sau 20:30 vẫn được gửi một lần trong tối đó",()=>{
  assert.equal(env([ev("p2","AAA","P2")],done("2026-12-29"))("2026-12-29T20:30").mails.length,0);
  assert.equal(toi(env([ev("muon","AAA","P1")],done("2026-12-29"))("2026-12-29T22:00")).length,1);
});
test("cuối tuần và ngày nghỉ lễ không gửi bản tin tối",()=>{
  for(const d of ["2026-12-26","2027-01-01"]) assert.equal(env([ev("x","AAA","P1")],done(d))(d+"T20:30").mails.length,0,d);
});
test("bộ hẹn giờ gọi đúng một lượt lúc 20:30 ngày thường",async()=>{
  const src=fs.readFileSync(path.join(ROOT,"scheduler/worker.js"),"utf8"), fn=new Function("date",src.match(/export function jobsAt\(date\) \{([\s\S]*?)\n\}\n/)[1]);
  const n=s=>fn(new Date(s)).filter(j=>j.wf==="alerts.yml").length;
  assert.equal(n("2026-12-30T13:30:00Z"),1); assert.equal(n("2026-12-30T13:15:00Z"),0); assert.equal(n("2026-12-30T14:30:00Z"),0); assert.equal(n("2026-12-30T14:00:00Z"),1); assert.equal(n("2026-12-26T13:30:00Z"),0);
});
