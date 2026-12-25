/* VietStride: độ phủ của danh mục mã đối với từng chỉ tiêu thị trường. Khi danh mục thiếu mã thì cảnh báo; chỉ tiêu nào bị ảnh hưởng quá ngưỡng thì KHÔNG tính.
   Mã thiếu gồm: (1) vắng khỏi danh sách của nguồn (away), (2) thuộc danh sách chuyển sàn nhưng trang không có (gone), (3) thiếu dữ liệu đúng phiên d (lost).
   Không tính là thiếu: mã không ai mua bán, tạm ngừng để chuyển sàn, bị đình chỉ (trade-status.js phân loại; check-data.js ghi a/cov.json).
   Ngưỡng: đếm theo số mã (độ rộng) từ 85%, cùng ngưỡng cổng dữ liệu; theo trọng số (thanh khoản, vốn hóa) từ 95%, vì thiếu một mã lớn làm lệch nhiều hơn thiếu một mã nhỏ.
   Trọng số lấy từ số liệu trước đó của chính mã (GTGD bình quân, vốn hóa), nên vẫn biết phần bị thiếu lớn bao nhiêu.
   Không dùng để đổi điểm hay trọng số chấm điểm. Node: require; trình duyệt: VSCov. Kiểm thử: tests/coverage.test.js */
(function(root){
"use strict";
const MIN={n:.85,w:.95};
/* cov: a/cov.json; day: phiên đang hiển thị; traded(mã): mã đã có khớp lệnh ở phiên đang hiển thị (dữ liệu trực tiếp) */
function missing(cov,day,traded){
  const S=new Set(); if(!cov) return S;
  for(const c of [...(cov.away||[]),...(cov.gone||[])]) if(!(traded&&traded(c))) S.add(c);
  if(cov.d===day) for(const c of cov.lost||[]) S.add(c);
  return S;
}
/* codes: các mã phải có của chỉ tiêu; w(mã): trọng số, bỏ trống = đếm mỗi mã một đơn vị */
function of(codes,miss,w){
  let all=0,ok=0,n=0; const L=[];
  for(const c of codes){ n++; const m=miss.has(c), x=w?w(c):1; if(m) L.push(c); if(!(typeof x==="number"&&isFinite(x)&&x>0)) continue; all+=x; if(!m) ok+=x; }
  const r=!n?0:all?ok/all:L.length?0:1; return {n,miss:L,r,ok:n>0&&r>=(w?MIN.w:MIN.n)};
}
const vnp=x=>(Math.floor(x*1000)/10).toFixed(1).replace(".",",")+"%";
const names=L=>L.slice(0,8).join(", ")+(L.length>8?" và "+(L.length-8)+" mã khác":"");
/* câu cảnh báo; chuỗi rỗng khi đủ mã */
const text=(o,what)=>!o.miss.length?"":o.ok?`Thiếu dữ liệu ${o.miss.length} mã (${names(o.miss)}); độ phủ ${vnp(o.r)}, vẫn đủ để tính ${what}.`:`Không tính ${what}: thiếu dữ liệu ${o.miss.length} mã (${names(o.miss)}), độ phủ chỉ ${vnp(o.r)}.`;
/* câu nhận xét tỷ lệ mã trên MA50, MA200: áp dụng cùng ngưỡng độ phủ. o: độ phủ của nhóm mã thanh khoản; a50, a200: tỷ lệ 0–1 hoặc null */
const pc0=x=>Math.round(x*100)+"%";
function maText(o,a50,a200){ if(!o.ok) return text(o,"tỷ lệ cổ phiếu trên MA50, MA200"); if(a50==null) return null; return pc0(a50)+" cổ phiếu thanh khoản nằm trên MA50"+(a200!=null?", "+pc0(a200)+" trên MA200":"")+(a50>.6?": sức khỏe thị trường tốt.":a50<.4?": số đông cổ phiếu còn yếu.":".")+(o.miss.length?" "+text(o,"tỷ lệ này"):""); }
const api={MIN,missing,of,text,maText};
if(typeof module==="object"&&module.exports) module.exports=api; else root.VSCov=api;
})(typeof globalThis!=="undefined"?globalThis:this);
