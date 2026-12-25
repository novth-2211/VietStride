"use strict";
const test=require("node:test"), assert=require("node:assert/strict"), C=require("../coverage.js"), S=require("../signals.js");
test("Độ phủ: mã vắng, mã thiếu trong danh sách chuyển sàn, mã thiếu dữ liệu đúng phiên; mã đã khớp lệnh trực tiếp thì không còn thiếu",()=>{
  const cov={d:"2026-12-28",away:["AAA"],gone:["BBB"],lost:["CCC"]};
  assert.deepEqual([...C.missing(cov,"2026-12-28")].sort(),["AAA","BBB","CCC"]); assert.deepEqual([...C.missing(cov,"2026-12-29")].sort(),["AAA","BBB"],"mã thiếu của phiên cũ không áp cho phiên mới");
  assert.deepEqual([...C.missing(cov,"2026-12-29",c=>c==="AAA")],["BBB"]); assert.equal(C.missing(null,"2026-12-29").size,0);
});
test("Độ phủ theo số mã 85%, theo trọng số 95%: thiếu một mã lớn thì không tính, thiếu nhiều mã nhỏ vẫn tính được",()=>{
  const L=Array.from({length:100},(_,i)=>"M"+i), w=c=>c==="M0"?1000:1, big=new Set(["M0"]), small=new Set(L.slice(1,15));
  assert.equal(C.of(L,big).ok,true); assert.equal(C.of(L,big,w).ok,false); assert.equal(C.of(L,small,w).ok,true); assert.equal(C.of(L,new Set(L.slice(0,15))).ok,true); assert.equal(C.of(L,new Set(L.slice(0,16))).ok,false);
  assert.equal(C.of([],big).ok,false); assert.equal(C.of(L,new Set(),()=>null).ok,true,"không có trọng số nhưng đủ mã"); assert.equal(C.of(["M0"],big,()=>null).ok,false,"thiếu mã và không biết trọng số: không tính");
});
test("Câu cảnh báo: đủ mã thì trống; thiếu ít thì ghi độ phủ; thiếu nhiều thì nói rõ là không tính",()=>{
  const L=Array.from({length:20},(_,i)=>"M"+i); assert.equal(C.text(C.of(L,new Set()),"độ rộng"),"");
  assert.match(C.text(C.of(L,new Set(["M1"])),"độ rộng"),/^Thiếu dữ liệu 1 mã \(M1\); độ phủ 95,0%, vẫn đủ/); assert.match(C.text(C.of(L,new Set(L.slice(0,10))),"độ rộng"),/^Không tính độ rộng: .*và 2 mã khác.*50,0%/);
});
test("Luân chuyển ngành: mã lớn mất bản ghi đúng phiên thì không kết luận; đủ bản ghi thì phát hiện như cũ",()=>{
  const t=[]; for(let d=Date.parse("2026-01-05");t.length<100;d+=864e5){ const w=new Date(d).getUTCDay(); if(w&&w<6) t.push(new Date(d).toISOString().slice(0,10)); }
  const mk=lost=>{ const s={}, n=t.length; for(let k=0;k<20;k++){ const c="S"+String(k).padStart(2,"0"), A=k<8, f=i=>A&&i>=n-5?2+.0*i:1; s[c]={o:[],h:[],l:[],c:[],ac:[],v:[],val:[]}; for(let i=0;i<n;i++){ const p=20*(A&&i>=n-5?1+.01*(i-n+6):1), z=lost&&k===0&&i===n-1; for(const q of ["o","h","l","c","ac"]) s[c][q].push(z?null:p); s[c].v.push(z?null:1e6); s[c].val.push(z?null:20000*f(i)*(k===0?5:1)); } }
    return S.build({shards:[{t,s}],uni:{stocks:Object.keys(s).map((c,k)=>({c,f:"HOSE",i:k<8?"A":"B"}))},ix:{VNINDEX:{t,c:t.map(()=>1000),o:t.map(()=>1000)}},xf:{T:[]}}); };
  const a=S.rotAt(mk(false),"A",99), b=S.rotAt(mk(true),"A",99); assert.ok(a&&a.dir===1,JSON.stringify(a)); assert.equal(b,null);
});
test("Câu nhận xét MA50: thiếu mã quá ngưỡng thì không nêu tỷ lệ; đủ thì nêu; thiếu số MA200 không ghi thành 0%",()=>{
  const L=Array.from({length:100},(_,i)=>"M"+i), bad=C.of(L,new Set(L.slice(0,20))), few=C.of(L,new Set(L.slice(0,3))), ok=C.of(L,new Set());
  const t=C.maText(bad,.3,.2); assert.match(t,/^Không tính tỷ lệ cổ phiếu trên MA50/); assert.doesNotMatch(t,/30%|yếu/);
  assert.equal(C.maText(ok,.3,.2),"30% cổ phiếu thanh khoản nằm trên MA50, 20% trên MA200: số đông cổ phiếu còn yếu."); assert.doesNotMatch(C.maText(ok,.5,null),/MA200/); assert.match(C.maText(few,.5,.5),/Thiếu dữ liệu 3 mã/); assert.equal(C.maText(ok,null,null),null);
});
