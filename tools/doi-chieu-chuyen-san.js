/* Đối chiếu đợt chuyển sàn với dữ liệu thật: danh sách chính thức (exchange-transfer.json) so với danh sách niêm yết của HOSE (api.hsx.vn),
   VNDirect và dữ liệu đang chạy trên trang. Chỉ đọc nguồn công khai, không gửi khóa, không ghi gì vào kho.
   Dùng: node tools/doi-chieu-chuyen-san.js [ngày yyyy-mm-dd, mặc định hôm nay giờ VN]. Mã thoát 1 nếu có sai lệch cần xử lý.
   Trước ngày chuyển: kiểm tra mọi mã vẫn ở HNX. Ngày tạm ngừng: không có khớp lệnh. Từ ngày chuyển: ở HOSE, có giá, đúng giá tham chiếu và biên độ. */
"use strict";
const X=require("../exchange.js"), SITE=(process.env.SITE_URL||"https://vietstride.pages.dev").replace(/\/$/,""), VND="https://api-finfo.vndirect.com.vn/v4";
const day=process.argv[2]||new Date(Date.now()+7*3600e3).toISOString().slice(0,10), t=X.T[0], S=new Set(t.codes), bad=[], warn=[], ok=[];
const get=async(u,n=3)=>{ for(let k=0;;k++){ try{ const r=await fetch(u,{headers:{"User-Agent":"Mozilla/5.0 (compatible; VietStride)"},signal:AbortSignal.timeout(30000)}); if(!r.ok) throw new Error("HTTP "+r.status); return await r.json(); }catch(e){ if(k>=n-1) throw e; await new Promise(z=>setTimeout(z,3000*(k+1))); } } };
const few=L=>L.slice(0,12).join(", ")+(L.length>12?"…":""), isoU=x=>new Date((+x+7*3600)*1000).toISOString().slice(0,10);
const chk=(c,good,fail,soft)=>{ if(c) ok.push(good); else (soft?warn:bad).push(fail); };
(async()=>{
  const after=day>=t.first, halt=t.hs.has(day), want=after?t.to:t.from;
  console.log(`Đối chiếu chuyển sàn ngày ${day}: ${t.codes.length} mã, sàn đúng theo lịch: ${want}${halt?" (tạm ngừng giao dịch)":""}`);
  /* 1. danh sách của HOSE */
  try{ const L=[]; for(let p=1;p<=5;p++){ const j=await get(`https://api.hsx.vn/l/api/v1/1/securities/stock?pageIndex=${p}&pageSize=500`), a=(j.data&&j.data.list)||[]; L.push(...a); if(a.length<500) break; }
    const on=new Map(L.map(x=>[x.code,x])), hit=t.codes.filter(c=>on.has(c)), traded=hit.filter(c=>{ const f=on.get(c).ftdate; return f>0&&new Date(f*1000).toISOString().slice(0,10)<=day; });
    console.log(`HOSE niêm yết ${on.size} mã, trong đó ${hit.length} mã thuộc danh sách chuyển, ${traded.length} mã có ngày giao dịch đầu tiên đến ${day}`);
    if(after){ const miss=t.codes.filter(c=>!on.has(c)), dt=hit.filter(c=>{ const f=on.get(c).ftdate; return f>0&&new Date(f*1000).toISOString().slice(0,10)!==t.first; });
      chk(!miss.length,"đủ mã trong danh sách của HOSE",`${miss.length} mã chưa có trong danh sách của HOSE: ${few(miss)}`); if(dt.length) warn.push(`${dt.length} mã HOSE ghi ngày giao dịch đầu tiên khác ${t.first}: ${few(dt)}`); }
  }catch(e){ warn.push("không đọc được danh sách của HOSE: "+e.message); }
  /* 2. VNDirect: sàn đang báo, mã ở hai sàn, giá */
  const V=(await get(VND+"/stocks?q=type:stock~status:listed~floor:HOSE,HNX,UPCOM&size=5000&fields=code,floor")).data, cnt={}, fl=new Map();
  for(const x of V){ cnt[x.floor]=(cnt[x.floor]||0)+1; (fl.get(x.code)||fl.set(x.code,[]).get(x.code)).push(x.floor); }
  console.log("VNDirect: "+Object.entries(cnt).map(([k,n])=>k+" "+n).join(", "));
  const two=[...fl].filter(([,f])=>f.length>1).map(([c])=>c), no=t.codes.filter(c=>!fl.has(c)), wrong=t.codes.filter(c=>fl.has(c)&&!fl.get(c).includes(want)), extra=[...fl].filter(([c,f])=>f.includes(t.from)&&!S.has(c)).map(([c])=>c);
  if(two.length) warn.push(`${two.length} mã VNDirect báo ở hai sàn: ${few(two)}`); if(no.length) warn.push(`${no.length} mã VNDirect chưa trả: ${few(no)}`);
  if(wrong.length) warn.push(`${wrong.length} mã VNDirect chưa đúng sàn (trang dùng lịch chính thức): ${few(wrong)}`); else ok.push("sàn trên VNDirect khớp lịch");
  if(extra.length) bad.push(`${extra.length} mã đang ở ${t.from} nhưng không có trong danh sách chuyển: ${few(extra)}`);
  const pr=async d=>new Map((await get(VND+`/stock_prices?q=type:STOCK~date:${d}&size=5000&fields=code,floor,basicPrice,ceilingPrice,floorPrice,close,nmVolume,ptVolume`)).data.map(x=>[x.code,x]));
  const P=await pr(day), Pm=t.codes.map(c=>P.get(c)).filter(Boolean), act=Pm.filter(x=>x.nmVolume>0||x.ptVolume>0);
  console.log(`Giá phiên ${day}: ${P.size} mã, nhóm chuyển sàn ${Pm.length} mã, có khớp lệnh ${act.length}`);
  if(P.size>300){
    if(halt) chk(!act.length,"không có khớp lệnh trong ngày tạm ngừng",`${act.length} mã có khớp lệnh trong ngày tạm ngừng: ${few(act.map(x=>x.code))}. Kiểm tra lịch có bị lùi không`);
    else { const L0=await pr(t.last), ref=after?t.codes.filter(c=>L0.get(c)&&L0.get(c).nmVolume>0).length:0;
      if(after&&ref) chk(act.length>=ref*.85,`${act.length} mã có khớp lệnh, phiên cuối ở ${t.from} có ${ref}`,`chỉ ${act.length} mã có khớp lệnh, phiên cuối ở ${t.from} có ${ref}`);
      if(day===t.first&&L0.size>300){ const rf=[], bd=[]; for(const x of Pm){ const c0=L0.get(x.code); if(c0&&c0.close&&x.basicPrice&&Math.abs(x.basicPrice/c0.close-1)>.002) rf.push(x.code); if(x.basicPrice&&x.ceilingPrice&&x.ceilingPrice/x.basicPrice-1>.0705) bd.push(x.code); }
        chk(!rf.length,"giá tham chiếu bằng giá đóng cửa ngày "+t.last,`${rf.length} mã có giá tham chiếu khác giá đóng cửa ngày ${t.last} (có thể do ngày không hưởng quyền): ${few(rf)}`,true);
        chk(!bd.length,"biên độ không quá 7%",`${bd.length} mã có giá trần vượt 7%: ${few(bd)}`,true); } }
  } else warn.push(`nguồn chưa có đủ giá phiên ${day}`);
  /* 3. dữ liệu trên trang */
  const U=await get(SITE+"/data/universe.json?r="+Date.now()), last=isoU(U.dates[U.dates.length-1]), us=new Map(U.stocks.map(s=>[s.c,s])), w=X.T[0].codes.filter(c=>us.has(c)&&us.get(c).f!==X.floorAt(c,last,us.get(c).f)), mi=t.codes.filter(c=>!us.has(c));
  console.log(`Trang: ${us.size} mã, phiên cuối ${last}`);
  chk(U.stocks.length===us.size,"trang không có mã trùng",`trang có ${U.stocks.length-us.size} mã trùng`); chk(!mi.length,"trang đủ 299 mã",`trang thiếu ${mi.length} mã: ${few(mi)}`); chk(!w.length,"sàn trên trang đúng lịch tại phiên cuối",`${w.length} mã sai sàn trên trang: ${few(w)}`);
  if(day<=last&&after){ const k=t.halt.map(d=>U.dates.findIndex(x=>isoU(x)===d)), z=[], lost=[]; for(const L of [...new Set(t.codes.map(c=>c[0]))]){ const H=await get(SITE+"/data/h-"+L+".json"); for(const c of t.codes){ if(c[0]!==L) continue; const h=H[c]; if(!h){ lost.push(c); continue; } if(k.some(i=>i>=0&&h.v[i-(h.s||0)]===0)) z.push(c); } }
    chk(!lost.length,"đủ lịch sử giá của nhóm chuyển sàn",`${lost.length} mã mất lịch sử giá: ${few(lost)}`); chk(!z.length,"hai ngày tạm ngừng không bị ghi khối lượng 0",`${z.length} mã bị ghi khối lượng 0 trong ngày tạm ngừng: ${few(z)}`); }
  try{ const F=await get(SITE+"/data/a/floor.json?r="+Date.now(),1); const z=after&&F.d>=t.first?t.codes.filter(c=>{ const h=F.h[c]; return !h||h[h.length-1][1]!==t.to||h[h.length-1][0]!==t.first; }):[]; console.log(`Lịch sử sàn trong kho: đến ${F.d}`); if(after&&F.d>=t.first) chk(!z.length,"kho ghi đổi sàn đúng ngày hiệu lực",`${z.length} mã ghi sai ngày đổi sàn trong kho: ${few(z)}`); }catch(e){ warn.push("kho chưa có lịch sử sàn (floor.json): "+e.message); }
  for(const x of ok) console.log("  đạt  "+x); for(const x of warn) console.log("::warning::"+x); for(const x of bad) console.log("::error::"+x);
  console.log(`Kết quả: ${ok.length} đạt, ${warn.length} cảnh báo, ${bad.length} sai lệch`); process.exitCode=bad.length?1:0;
})().catch(e=>{ console.log("::error::Đối chiếu bị lỗi: "+e.message); process.exitCode=1; });
