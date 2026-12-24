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
const api={MIN,missing,of,text};
if(typeof module==="object"&&module.exports) module.exports=api; else root.VSCov=api;
})(typeof globalThis!=="undefined"?globalThis:this);
