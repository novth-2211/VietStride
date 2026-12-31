/* Kiểm thử fund-fix.js: bỏ số cũ, quy đổi EPS và BVPS. Số liệu lấy từ mã thật ngày 29/12/2026, không gọi mạng. */
"use strict";
const test=require("node:test"), assert=require("node:assert/strict"), F=require("../fund-fix.js");
const Q="2026-09-30", L="2026-12-30", near=(a,b,t=.005)=>assert.ok(Math.abs(a/b-1)<t,`${a} khác ${b}`);
const ev=(t,n,ex,note="",r=null)=>["x","g",t,"",note,r,null,n,ex,ex,null,""];
const mk=o=>Object.assign({d:{eps:Q,mcap:"2026-12-29"},fsDate:Q},o);
test("Cổ tức cổ phiếu 50% (TCB): P/E, P/B theo số cổ phiếu mới",()=>{
  const fu=mk({mcap:192922.8e9,np:28640e9,eps:4041.6,bvps:26300,pb:192922.8e9/(26300*7086.24e6)}), px=192922.8e9/(7086.24e6*1.5);
  F.fixShares(fu,px,[ev("STOCKDIV",3543120207,"2026-10-29")],L); near(px/fu.eps,6.74); near(fu.bvps,26300/1.5); assert.equal(fu.sc.eps,4041.6);
});
test("Quyền mua (MSB): BVPS cộng tiền thu về; nguồn đã cộng thì không cộng lần hai",()=>{
  const E=46857e9, mcap=73242e9, e=[ev("ISSUE",936e6,"2026-12-08","Phát hành 936,000,000 cp cho CĐHH, giá 10000 đ/cp")], b=()=>mk({mcap,np:6265.3e9,eps:1673.4,bvps:12515});
  const a=Object.assign(b(),{pb:mcap/E}); F.fixShares(a,15650,e,L); near(a.bvps,(E+9360e9)/4680e6);
  const c=Object.assign(b(),{pb:mcap/(E+9360e9)}); F.fixShares(c,15650,e,L); near(c.bvps,(E+9360e9)/4680e6);
});
test("Phát hành riêng lẻ không rõ tiền thu: chỉ quy đổi EPS; quá 2 lần thì không sửa; ít cổ phiếu hơn thì không sửa",()=>{
  const g=k=>mk({mcap:100e6*k*1e4,np:100e9,eps:1000,bvps:12000,pb:1});
  const a=g(1.5); F.fixShares(a,1e4,[],L); near(a.eps,1000/1.5); assert.equal(a.bvps,12000);
  const b=g(12); F.fixShares(b,1e4,[],L); assert.equal(b.eps,1000); assert.equal(b.sc.q,1);
  for(const k of [.75,1,1.015]){ const c=g(k); assert.equal(F.fixShares(c,1e4,[],L),null); assert.equal(c.eps,1000); assert.ok(!c.sc); }
});
test("Sự kiện chưa tới ngày hoặc đã nằm trong số cổ phiếu cuối quý thì không dùng",()=>{
  const g=()=>mk({mcap:150e6*1e4,np:100e9,eps:1000,bvps:12000,pb:1.25});
  const a=g(); F.fixShares(a,1e4,[ev("STOCKDIV",50e6,"2027-01-05")],L); assert.equal(a.bvps,12000);
  const b=g(); F.fixShares(b,1e4,[ev("STOCKDIV",9e6,"2026-05-25")],L); assert.equal(b.bvps,12000);
});
test("Lỗ 4 quý: EPS âm vẫn quy đổi đúng dấu",()=>{ const a=mk({mcap:150e6*1e4,np:-100e9,eps:-1000,bvps:9000,pb:1}); F.fixShares(a,1e4,[],L); near(a.eps,-1000/1.5); });
test("Bỏ số của quý cũ, giữ số cùng kỳ, ROE cũ thì sửa ngày BCTC",()=>{
  const fu={npg:-23.8,npg3:-6.8,rg:.2,roe:.1,fsDate:"2023-12-31",ar:1,d:{eps:Q,npg:"2023-12-31",npg3:"2023-12-31",rg:Q,roe:"2023-12-31"}};
  assert.equal(F.dropStale(fu),3); assert.ok(!("npg" in fu)&&!("roe" in fu)); assert.equal(fu.rg,.2); assert.equal(fu.ar,1); assert.equal(fu.fsDate,Q); assert.equal(fu.old.npg,"2023-12-31");
});
test("Giá cùng ngày vốn hóa: cộng lại cổ tức tiền chốt sau đó; chạy lại lần hai không đổi",()=>{
  const dates=["2026-12-28","2026-12-29","2026-12-30"], h={s:0,c:[10,9.5,9.6]}, dv=["x","g","DIVIDEND","","",5,500,null,"2026-12-20","2026-12-30",null,""];
  assert.equal(F.priceAt(h,dates,"2026-12-29",[dv]).px,10000); assert.equal(F.priceAt(h,dates,"2026-12-29",[dv],9.3).px,9800); assert.equal(F.priceAt(h,dates,"2026-12-30",[dv],9.3).px,9600);
  const U={dates:dates.map(x=>Date.parse(x)/1000),stocks:[{c:"ABC",fu:mk({mcap:150e6*1e4,np:100e9,eps:1000,bvps:12000,pb:1})}]}, sh=()=>({ABC:h});
  assert.deepEqual(F.run(U,sh,{ABC:[dv]}).fixed,["ABC"]); const t=JSON.stringify(U); F.run(U,sh,{ABC:[dv]}); assert.equal(JSON.stringify(U),t);
});
test("UPCoM chưa có giá tham chiếu: khớp sự kiện thì dùng đúng số lượng, lệch nhỏ không có sự kiện thì bỏ qua",()=>{
  const g=k=>mk({mcap:100e6*k*1e4,np:100e9,eps:1000,bvps:12000,pb:100e6*k*1e4/1200e9});
  const a=g(1.45); F.fixShares(a,1e4,[ev("KINDDIV",50e6,"2026-10-14")],L,true); near(a.eps,1000/1.5,1e-4); near(a.bvps,8000,1e-4);
  const b=g(1.06); assert.equal(F.fixShares(b,1e4,[],L,true),null);
});
