/* Nhãn M9-3 lấy từ bộ phân loại mới (shadow/phan-loai.js). Thuần logic, CHỈ dùng cho công cụ chuẩn bị M9-3; không tệp nào của trang gọi tới.
   Một tin → {k: nhóm M9-3 hoặc null, doi: thay đổi sau công bố hoặc null, phu: các nhóm trọng yếu khác nằm trong cùng tiêu đề}. Bản nháp, chưa khóa. */
"use strict";
const {phanLoai,norm,VER}=require("../shadow/phan-loai.js"), XF=require("../exchange.js"), MAP="nhap-4";
const NAME={"R1":"Rủi ro mới hoặc nâng mức","C1":"Cổ tức tiền mặt","C2":"Cổ tức cổ phiếu, cổ phiếu thưởng","D1":"Phát hành thu tiền, kế hoạch",
  "tt-duy-tri":"Rủi ro: duy trì","tt-khac-phuc":"Rủi ro: giải trình, khắc phục","tt-go":"Gỡ hoặc hạ mức xử lý","tt-esop":"ESOP","tt-ket-qua":"Kết quả phát hành, chia cổ phiếu","tt-thu-tuc":"Thủ tục của đợt đã công bố","tt-ct-khong-ro":"Cổ tức không rõ loại","tt-lanh-dao":"Chủ tịch, tổng giám đốc",
  "tt-bctc":"Báo cáo tài chính","tt-ke-hoach":"Kế hoạch kinh doanh","tt-m-a":"Chào mua, sáp nhập","tt-doi":"Hủy, dừng hoặc đổi phương án sau công bố"};
/* thứ tự nhóm trọng yếu khi một tin có nhiều nội dung */
const NANG=["R1","D1","C2","C1","tt-m-a","tt-bctc","tt-ke-hoach","tt-lanh-dao","tt-go"];
/* thay đổi sau công bố. Thứ tự: hủy/dừng, đổi nội dung, gia hạn */
function thayDoi(t){ return /(không thông qua|chưa thông qua|hủy (bỏ )?(phương án|kế hoạch|việc|đợt|nghị quyết|chào bán|phát hành|chi trả|trả cổ tức|tạm ứng|thực hiện|ngày|danh sách)|tạm dừng|tạm hoãn|(?<!\p{L})hoãn|dừng (việc |triển khai |thực hiện |đợt )*(phát hành|chào bán|chi trả|trả cổ tức|phương án|triển khai)|không (triển khai|thực hiện|tiếp tục))/u.test(t)?"huy-dung":/(điều chỉnh|thay đổi|sửa đổi|thay thế|bổ sung).{0,40}(phương án|tỷ lệ|giá (chào bán|phát hành)|khối lượng|số lượng (cổ phiếu )?(chào bán|phát hành)|mức chi trả|kế hoạch (chào bán|phát hành)|nghị quyết)/.test(t)?"doi-phuong-an":/gia hạn|lùi (thời gian|ngày)|(điều chỉnh|thay đổi) (thời gian|ngày|lịch|thời điểm)/.test(t)?"doi-lich":null; }
function nhom(p){ const u=p.phu||{}, b=p.buoc; if(p.taiSan!=="co-phieu"&&p.nhom!=="rui-ro") return null; switch(p.nhom){
  case "rui-ro": return u.tinhTrang==="moi"||u.tinhTrang==="nang-muc"?"R1":u.tinhTrang==="duy-tri"?"tt-duy-tri":u.tinhTrang==="ha-muc"?"tt-go":null;
  case "khac-phuc": return "tt-khac-phuc"; case "go-rui-ro": return "tt-go"; case "esop": return b==="ket-qua"||b==="su-dung-von"?"tt-ket-qua":"tt-esop";
  case "phat-hanh-cp": return b==="ket-qua"||b==="su-dung-von"?"tt-ket-qua":u.thuTien==="co"?"D1":null;
  case "co-tuc": return b==="ket-qua"?"tt-ket-qua":u.loai==="tien-mat"?"C1":u.loai==="co-phieu"||u.loai==="co-phieu-thuong"?"C2":u.loai==="ca-hai"?"C2":"tt-ct-khong-ro";
  case "lanh-dao": return "tt-lanh-dao"; case "bctc": return "tt-bctc"; case "ke-hoach": return "tt-ke-hoach"; case "m-a": return "tt-m-a"; } return null; }
function nhan(code,title,day){ const o={chuyenSan:!!XF.notice(code,title,day)}, raw=String(title).replace(/^[A-Z0-9]{3,12}\s*:\s*/,""), p=phanLoai({code,title:raw,pub:day},o), t=norm(raw); let k=nhom(p); const CO=["R1","C1","C2","D1","tt-esop","tt-ct-khong-ro"].includes(k), q0=p.quyetDinh; let doi=CO?thayDoi(t):null;
  /* trạng thái quyết định của bộ phân loại 2.2 bổ sung cho cách dò chữ ở trên: "rút hồ sơ", "tạm ngừng", "hủy các nghị quyết". "dừng xem xét hồ sơ" bộ 2.2 chưa nhận nên dò riêng */
  if(CO&&k!=="R1"){ if(["huy-bo","tam-dung","khong-thong-qua"].includes(q0)&&doi!=="doi-lich"||(q0==="thong-qua"&&p.khongThucHien)||/dừng xem xét hồ sơ/.test(t)) doi="huy-dung"; else if(!doi&&(/đính chính|cải chính/.test(t)||/(điều chỉnh|thay đổi nội dung|thay thế).{0,20}(thông báo|báo cáo|tb )/.test(t))) doi="dinh-chinh"; else if(!doi&&q0==="thay-the") doi="doi-phuong-an"; }
  if((k==="C2"||k==="D1")&&!doi&&(q0==="hoan-thanh"||/sau (khi )?(hoàn thành |hoàn tất )?phát hành/.test(t))) k="tt-ket-qua";
  /* công văn, giấy phép của cơ quan quản lý cho đợt đã công bố: bước thủ tục, không phải tin mới */
  if((k==="C1"||k==="C2"||k==="D1")&&!doi&&p.buoc==="thu-tuc") k="tt-thu-tuc";
  const phu=new Set(); if(p.phu&&p.nhom==="co-tuc"&&p.phu.loai==="ca-hai") phu.add("C1"); for(const s of raw.split(/;|,| và | \+ /)){ if(s.trim().length<12) continue; const q=nhom(phanLoai({code,title:s.trim(),pub:day},o)); if(q&&q!==k&&NANG.includes(q)) phu.add(q); }
  if(k==="tt-duy-tri"&&phu.has("R1")){ k="R1"; phu.delete("R1"); }                                   // vừa duy trì diện cũ vừa bị thêm diện mới: là tin mới
  if(doi&&(k!=="R1"||doi==="doi-lich")) k="tt-doi"; return {k,doi,phu:[...phu],v:p.v,nhom:p.nhom,bac:(p.phu||{}).bac||null}; }
module.exports={nhan,NAME,NANG,VER,MAP,thayDoi};
