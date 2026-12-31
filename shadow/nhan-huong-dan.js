/* VietStride – đổi kết quả của phan-loai.js sang bộ mã trong hướng dẫn gắn nhãn (huong-dan-nhan.md), để chấm với người độc lập. Chỉ dùng khi đo, không tệp nào của trang gọi tới. */
"use strict";
const N = { bctc: "BCTC", "giai-trinh": "GIAI-TRINH", "giai-trinh-gia": "GIAI-TRINH", "ke-hoach": "KE-HOACH", "m-a": "DAU-TU", "dau-tu-von": "DAU-TU", "noi-bo": "NOI-BO", "co-dong-lon": "NOI-BO", "co-phieu-quy": "CP-QUY", "lanh-dao": "LANH-DAO", "nhan-su": "NHAN-SU", "hop-dong": "HOP-DONG", "lien-quan": "HOP-DONG", "vay-von": "VAY-VON", "trai-phieu": "TRAI-PHIEU",
  "su-dung-von": "PH-THUTIEN", esop: "PH-ESOP", "khac-phuc": "RR-KHACPHUC", "go-rui-ro": "RR-GO", "xu-phat": "XU-PHAT", "chuyen-san": "NIEM-YET", "niem-yet": "NIEM-YET", "chi-nhanh": "NIEM-YET", "kiem-toan": "QUAN-TRI", "quan-tri": "QUAN-TRI", "bao-cao-nam": "QUAN-TRI", "dai-hoi": "DAI-HOI", "chung-quyen": "KHAC", "room-ngoai": "KHAC", "nghi-quyet": "KHONG-RO", khac: "KHAC" };
const T = { "dieu-chinh": "THAY-THE" }, PH = ["phat-hanh-cp", "co-tuc", "esop"];
/* nhãn chính; tin khớp hai nhãn (cổ tức cả tiền lẫn cổ phiếu) trả mảng hai phần tử */
function nhan(r) {
  const u = r.phu || {}; if (r.nhom === "khac" && r.canDoc) return ["KHONG-RO"];
  if (r.nhom === "rui-ro") return [u.tinhTrang === "duy-tri" ? "RR-DUYTRI" : u.tinhTrang === "ha-muc" ? "RR-GO" : "RR-MOI"];
  if (r.nhom === "phat-hanh-cp") return [u.thuTien === "co" ? "PH-THUTIEN" : "PH-KHAC"];
  if (r.nhom === "co-tuc") return { "tien-mat": ["CT-TIEN"], "co-phieu": ["CT-CP"], "co-phieu-thuong": ["CT-CP"], "ca-hai": ["CT-TIEN", "CT-CP"] }[u.loai] || ["CT-KHONGRO"];
  return [N[r.nhom] || "KHAC"];
}
const trangThai = r => r.khongThucHien && r.quyetDinh === "thong-qua" && PH.includes(r.nhom) ? "HUY-BO" : (T[r.quyetDinh] || r.quyetDinh).toUpperCase();
function giaiDoan(r) {
  const q = r.quyetDinh; if (q === "khong-ap-dung") return r.buoc === "thu-tuc" || r.nhom === "dai-hoi" ? "THU-TUC" : "KHONG-AP-DUNG";
  if (q === "hoan-thanh") return "KET-QUA"; if (r.nhom === "su-dung-von" || (r.buoc === "ket-qua" && [...PH, "noi-bo", "co-dong-lon"].includes(r.nhom))) return "KET-QUA"; if (r.buoc === "thu-tuc" && q !== "chua-xac-dinh") return "THU-TUC"; if (q === "de-xuat") return "DE-XUAT"; if (q === "gia-han") return "THU-TUC";
  return q === "chua-xac-dinh" ? "CHUA-XAC-DINH" : "QUYET-DINH";
}
function chieu(r) {
  const q = r.quyetDinh, u = r.phu || {}, n = nhan(r)[0];
  if (n === "RR-MOI") return "TANG"; if (n === "RR-GO") return "GIAM"; if (n === "RR-DUYTRI") return "GIU-NGUYEN";
  if (["PH-THUTIEN", "PH-KHAC", "PH-ESOP", "CT-CP"].includes(n)) return ["huy-bo", "tam-dung", "khong-thong-qua"].includes(q) || r.khongThucHien || r.nhom === "su-dung-von" ? "KHONG-AP-DUNG" : "TANG";
  if (n === "NOI-BO") return r.dir === "tich-cuc" ? "TANG" : r.dir === "tieu-cuc" ? "GIAM" : "CHUA-RO";
  return r.chieuThayDoi === "tang" ? "TANG" : r.chieuThayDoi === "giam" ? "GIAM" : "KHONG-AP-DUNG";
}
module.exports = { nhan, giaiDoan, trangThai, chieu };
