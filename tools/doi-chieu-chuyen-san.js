/* Đối chiếu đợt chuyển sàn với dữ liệu thật: danh sách chính thức (exchange-transfer.json) so với danh sách niêm yết của HOSE (api.hsx.vn),
   VNDirect và dữ liệu đang chạy trên trang. Chỉ đọc nguồn công khai, không gửi khóa, không ghi gì vào kho.
   Dùng: node tools/doi-chieu-chuyen-san.js [ngày yyyy-mm-dd, mặc định hôm nay giờ VN]. Mã thoát 1 nếu có sai lệch cần xử lý.
   Ghi bảng từng mã (doi-chieu-<ngày>.csv, 299 dòng) và danh sách sai lệch theo mã vào tóm tắt của lần chạy GitHub.
   Quy định phiên đầu 28/12: chỉ khớp lệnh lô chẵn, nên thiếu thỏa thuận và lô lẻ không phải lỗi; có thỏa thuận mới là bất thường. Từ 29/12 theo quy định thường.
   Trước ngày chuyển: kiểm tra mọi mã vẫn ở HNX. Ngày tạm ngừng: không có khớp lệnh. Từ ngày chuyển: ở HOSE, có giá, đúng giá tham chiếu và biên độ. */
"use strict";
const fs=require("fs"), TS=require("../trade-status.js"), X=require("../exchange.js"), SITE=(process.env.SITE_URL||"https://vietstride.pages.dev").replace(/\/$/,""), VND=process.env.VND_URL||"https://api-finfo.vndirect.com.vn/v4", HSX=process.env.HOSE_URL||"https://api.hsx.vn";   // hai biến sau chỉ dùng khi kiểm thử
const day=process.argv[2]||new Date(Date.now()+7*3600e3).toISOString().slice(0,10), t=X.T[0], S=new Set(t.codes), bad=[], warn=[], ok=[];
const get=async(u,n=3)=>{ for(let k=0;;k++){ try{ const r=await fetch(u,{headers:{"User-Agent":"Mozilla/5.0 (compatible; VietStride)"},signal:AbortSignal.timeout(30000)}); if(!r.ok) throw new Error("HTTP "+r.status); return await r.json(); }catch(e){ if(k>=n-1) throw e; await new Promise(z=>setTimeout(z,3000*(k+1))); } } };
const few=L=>L.slice(0,12).join(", ")+(L.length>12?"…":""), isoU=x=>new Date((+x+7*3600)*1000).toISOString().slice(0,10);
/* bảng từng mã: R[mã] = các cột; dev: sai lệch theo mã [mã, mức, nội dung] */
const R={}, dev=[]; for(const c of t.codes) R[c]={}; const mark=(L,lv,txt)=>{ for(const c of L) dev.push([c,lv,typeof txt==="function"?txt(c):txt]); };
const chk=(c,good,fail,soft)=>{ if(c) ok.push(good); else (soft?warn:bad).push(fail); };
(async()=>{
  const after=day>=t.first, halt=t.hs.has(day), want=after?t.to:t.from;
  console.log(`Đối chiếu chuyển sàn ngày ${day}: ${t.codes.length} mã, sàn đúng theo lịch: ${want}${halt?" (tạm ngừng giao dịch)":""}`);
  /* 1. danh sách của HOSE */
  try{ const L=[]; for(let p=1;p<=5;p++){ const j=await get(`${HSX}/l/api/v1/1/securities/stock?pageIndex=${p}&pageSize=500`), a=(j.data&&j.data.list)||[]; L.push(...a); if(a.length<500) break; }
    const on=new Map(L.map(x=>[x.code,x])), hit=t.codes.filter(c=>on.has(c)), traded=hit.filter(c=>{ const f=on.get(c).ftdate; return f>0&&new Date(f*1000).toISOString().slice(0,10)<=day; });
    console.log(`HOSE niêm yết ${on.size} mã, trong đó ${hit.length} mã thuộc danh sách chuyển, ${traded.length} mã có ngày giao dịch đầu tiên đến ${day}`);
    for(const c of hit){ const f=on.get(c).ftdate; R[c].hose=f>0?new Date(f*1000).toISOString().slice(0,10):"có"; }
    if(after){ const miss=t.codes.filter(c=>!on.has(c)), dt=hit.filter(c=>{ const f=on.get(c).ftdate; return f>0&&new Date(f*1000).toISOString().slice(0,10)!==t.first; });
      mark(miss,"sai","chưa có trong danh sách niêm yết của HOSE"); mark(dt,"luu-y",c=>"HOSE ghi ngày giao dịch đầu tiên "+R[c].hose);
      chk(!miss.length,"đủ mã trong danh sách của HOSE",`${miss.length} mã chưa có trong danh sách của HOSE: ${few(miss)}`); if(dt.length) warn.push(`${dt.length} mã HOSE ghi ngày giao dịch đầu tiên khác ${t.first}: ${few(dt)}`); }
  }catch(e){ warn.push("không đọc được danh sách của HOSE: "+e.message); }
  /* 2. VNDirect: sàn đang báo, mã ở hai sàn, giá */
  const V=(await get(VND+"/stocks?q=type:stock~status:listed~floor:HOSE,HNX,UPCOM&size=5000&fields=code,floor")).data, cnt={}, fl=new Map();
  for(const x of V){ cnt[x.floor]=(cnt[x.floor]||0)+1; (fl.get(x.code)||fl.set(x.code,[]).get(x.code)).push(x.floor); }
  console.log("VNDirect: "+Object.entries(cnt).map(([k,n])=>k+" "+n).join(", "));
  const two=[...fl].filter(([,f])=>f.length>1).map(([c])=>c), no=t.codes.filter(c=>!fl.has(c)), wrong=t.codes.filter(c=>fl.has(c)&&!fl.get(c).includes(want)), extra=[...fl].filter(([c,f])=>f.includes(t.from)&&!S.has(c)).map(([c])=>c);
  for(const c of t.codes) R[c].vnd=(fl.get(c)||[]).join("+"); mark(no,"luu-y","VNDirect chưa trả trong danh sách mã (chưa kết luận hủy niêm yết)"); mark(wrong,"luu-y",c=>`VNDirect báo sàn ${R[c].vnd}, lịch chính thức ${want}`); mark(two.filter(c=>S.has(c)),"luu-y","VNDirect báo ở hai sàn");
  if(two.length) warn.push(`${two.length} mã VNDirect báo ở hai sàn: ${few(two)}`); if(no.length) warn.push(`${no.length} mã VNDirect chưa trả: ${few(no)}`);
  if(wrong.length) warn.push(`${wrong.length} mã VNDirect chưa đúng sàn (trang dùng lịch chính thức): ${few(wrong)}`); else ok.push("sàn trên VNDirect khớp lịch");
  if(extra.length) bad.push(`${extra.length} mã đang ở ${t.from} nhưng không có trong danh sách chuyển: ${few(extra)}`);
  const pr=async d=>new Map((await get(VND+`/stock_prices?q=type:STOCK~date:${d}&size=5000&fields=code,floor,basicPrice,ceilingPrice,floorPrice,close,nmVolume,ptVolume`)).data.map(x=>[x.code,x])), SN=await get(SITE+"/data/a/status-now.json?r="+Date.now(),1).then(j=>j.s||{}).catch(()=>({}));
  const P=await pr(day), Pm=t.codes.map(c=>P.get(c)).filter(Boolean), act=Pm.filter(x=>x.nmVolume>0||x.ptVolume>0);
  console.log(`Giá phiên ${day}: ${P.size} mã, nhóm chuyển sàn ${Pm.length} mã, có khớp lệnh ${act.length}`);
  if(P.size>300){
    /* phân loại từng mã: có khớp lệnh, không ai mua bán, tạm ngừng, đình chỉ, thiếu dữ liệu */
    const LB={khop:"có khớp lệnh","khong-khop":"không ai mua bán","tam-ngung":"tạm ngừng","dinh-chi":"đình chỉ",thieu:"thiếu dữ liệu"}, n={};
    for(const c of t.codes){ const x=P.get(c), k=TS.session({rec:x?+x.nmVolume||0:null,v:x?+x.nmVolume||0:null,halted:X.halted(c,day),status:SN[c]?{st:SN[c][0]}:null}); n[k]=(n[k]||0)+1; Object.assign(R[c],{loai:LB[k],kl:x?x.nmVolume:"",tt:x?x.ptVolume:"",dong:x?x.close:"",tc:x?x.basicPrice:"",tran:x?x.ceilingPrice:"",hanche:SN[c]?TS.text({st:SN[c][0]}):""}); }
    console.log("Phân loại 299 mã: "+Object.entries(n).map(([k,v])=>LB[k]+" "+v).join(", ")); const lack=t.codes.filter(c=>R[c].loai===LB.thieu); mark(lack,"sai","không có bản ghi phiên "+day+", không có văn bản đình chỉ");
    chk(!lack.length,"mọi mã được phép giao dịch đều có bản ghi phiên",`${lack.length} mã thiếu bản ghi phiên ${day}: ${few(lack)}`,lack.length<=t.codes.length*.15);
    const ru=X.rules("SHS",day), put=Pm.filter(x=>x.ptVolume>0).map(x=>x.code);
    if(ru&&ru.phase==="phien-dau"){ mark(put,"luu-y","có thỏa thuận trong phiên đầu, trái quy định chỉ khớp lệnh"); chk(!put.length,"phiên đầu không có thỏa thuận, đúng quy định của HOSE",`${put.length} mã có thỏa thuận trong phiên đầu: ${few(put)}`,true); }
    else if(ru&&ru.phase==="thuong"){ console.log(`Thỏa thuận ngày ${day}: ${put.length} mã (VNDirect thường cập nhật khối lượng thỏa thuận muộn; 0 mã trong chiều cùng ngày chưa phải lỗi)`);
      const P1=await pr(t.first), p1=t.codes.filter(c=>P1.get(c)&&P1.get(c).ptVolume>0); mark(p1,"luu-y","nguồn ghi thỏa thuận ở phiên đầu "+t.first); chk(!p1.length,"xem lại phiên đầu: không có thỏa thuận",`${p1.length} mã có thỏa thuận ở phiên đầu ${t.first}: ${few(p1)}`,true); }
    if(halt) chk(!act.length,"không có khớp lệnh trong ngày tạm ngừng",`${act.length} mã có khớp lệnh trong ngày tạm ngừng: ${few(act.map(x=>x.code))}. Kiểm tra lịch có bị lùi không`);
    else { const L0=await pr(t.last), ref=after?t.codes.filter(c=>L0.get(c)&&L0.get(c).nmVolume>0).length:0;
      if(after&&ref) chk(act.length>=ref*.85,`${act.length} mã có khớp lệnh, phiên cuối ở ${t.from} có ${ref}`,`chỉ ${act.length} mã có khớp lệnh, phiên cuối ở ${t.from} có ${ref} (đủ bản ghi thì đây là phiên ít giao dịch, không phải thiếu dữ liệu)`,act.length>=ref*.7);
      if(day===t.first&&L0.size>300){ const rf=[], bd=[]; for(const x of Pm){ const c0=L0.get(x.code); if(c0&&c0.close&&x.basicPrice&&Math.abs(x.basicPrice/c0.close-1)>.002) rf.push(x.code); if(x.basicPrice&&x.ceilingPrice&&x.ceilingPrice/x.basicPrice-1>.0705) bd.push(x.code); }
        mark(rf,"luu-y",c=>`giá tham chiếu ${R[c].tc} khác giá đóng cửa ${L0.get(c).close} ngày ${t.last}`); mark(bd,"luu-y",c=>`giá trần ${R[c].tran} vượt 7% so với tham chiếu ${R[c].tc}`);
        chk(!rf.length,"giá tham chiếu bằng giá đóng cửa ngày "+t.last,`${rf.length} mã có giá tham chiếu khác giá đóng cửa ngày ${t.last} (có thể do ngày không hưởng quyền): ${few(rf)}`,true);
        chk(!bd.length,"biên độ không quá 7%",`${bd.length} mã có giá trần vượt 7%: ${few(bd)}`,true); } }
  } else warn.push(`nguồn chưa có đủ giá phiên ${day}`);
  /* 3. dữ liệu trên trang */
  const U=await get(SITE+"/data/universe.json?r="+Date.now()), last=isoU(U.dates[U.dates.length-1]), us=new Map(U.stocks.map(s=>[s.c,s])), w=X.T[0].codes.filter(c=>us.has(c)&&us.get(c).f!==X.floorAt(c,last,us.get(c).f)), mi=t.codes.filter(c=>!us.has(c));
  console.log(`Trang: ${us.size} mã, phiên cuối ${last}`); mark(mi,"sai","trang không có mã này"); mark(w,"sai",c=>"trang ghi sai sàn "+us.get(c).f); for(const c of t.codes) R[c].trang=us.has(c)?us.get(c).f:"";
  /* giá và khối lượng trên trang so với nguồn, từng mã */
  const di=U.dates.findIndex(x=>isoU(x)===day); if(di>=0&&P.size>300){ const pd=[], vd=[]; await Promise.all([...new Set(t.codes.map(c=>c[0]))].map(async L=>{ const H=await get(SITE+"/data/h-"+L+".json").catch(()=>null); if(!H) return;
      for(const c of t.codes){ const h=H[c], x=P.get(c); if(c[0]!==L||!h||!x||X.halted(c,day)) continue; const i=di-(h.s||0); R[c].giatrang=h.c[i]; R[c].kltrang=h.v[i]; if(x.close&&h.c[i]&&Math.abs(h.c[i]/x.close-1)>.002) pd.push(c); if((x.nmVolume>0)!==(h.v[i]>0)||(x.nmVolume>0&&Math.abs(h.v[i]/x.nmVolume-1)>.05)) vd.push(c); } }));
    mark(pd,"sai",c=>`giá đóng cửa trên trang ${R[c].giatrang}, nguồn ${R[c].dong}`); mark(vd,"luu-y",c=>`khối lượng trên trang ${R[c].kltrang}, nguồn ${R[c].kl}`);
    chk(pd.length<=3,`giá đóng cửa trên trang khớp nguồn (${t.codes.length-pd.length}/${t.codes.length} mã)`,`${pd.length} mã lệch giá đóng cửa: ${few(pd)}`); chk(!vd.length,"khối lượng trên trang khớp nguồn (lệch dưới 5%)",`${vd.length} mã lệch khối lượng: ${few(vd)}`,true); }
  chk(U.stocks.length===us.size,"trang không có mã trùng",`trang có ${U.stocks.length-us.size} mã trùng`); chk(!mi.length,"trang đủ 299 mã",`trang thiếu ${mi.length} mã: ${few(mi)}`); chk(!w.length,"sàn trên trang đúng lịch tại phiên cuối",`${w.length} mã sai sàn trên trang: ${few(w)}`);
  if(day<=last&&after){ const k=t.halt.map(d=>U.dates.findIndex(x=>isoU(x)===d)), z=[], lost=[]; for(const L of [...new Set(t.codes.map(c=>c[0]))]){ const H=await get(SITE+"/data/h-"+L+".json"); for(const c of t.codes){ if(c[0]!==L) continue; const h=H[c]; if(!h){ lost.push(c); continue; } if(k.some(i=>i>=0&&h.v[i-(h.s||0)]===0)) z.push(c); } }
    chk(!lost.length,"đủ lịch sử giá của nhóm chuyển sàn",`${lost.length} mã mất lịch sử giá: ${few(lost)}`); chk(!z.length,"hai ngày tạm ngừng không bị ghi khối lượng 0",`${z.length} mã bị ghi khối lượng 0 trong ngày tạm ngừng: ${few(z)}`); }
  try{ const F=await get(SITE+"/data/a/floor.json?r="+Date.now(),1); const z=after&&F.d>=t.first?t.codes.filter(c=>{ const h=F.h[c]; return !h||h[h.length-1][1]!==t.to||h[h.length-1][0]!==t.first; }):[]; console.log(`Lịch sử sàn trong kho: đến ${F.d}`); if(after&&F.d>=t.first) chk(!z.length,"kho ghi đổi sàn đúng ngày hiệu lực",`${z.length} mã ghi sai ngày đổi sàn trong kho: ${few(z)}`); }catch(e){ warn.push("kho chưa có lịch sử sàn (floor.json): "+e.message); }
  /* 4. sổ sự kiện 2C: tách trước, trong, sau */
  try{ const Q=await get((process.env.WORKER_URL||"https://vietstride-scheduler.nguyenminhthien221102.workers.dev")+"/stats",1), G=(Q.transfer&&Q.transfer.groups)||{}, M=(Q.transfer&&Q.transfer.latency)||{}, PH={truoc:"trước",nghi:"trong",sau:"sau"};
    for(const k in PH){ const g=G[k], l=M["mv:"+k]; console.log(`Sổ sự kiện 7 ngày, ${PH[k]} chuyển sàn: `+(g?`${g.events} tin, bỏ sót ${g.missed}, chỉ VNDirect có ${g.onlyVnd}, sai sở ${g.offHome}`+(l&&l.pubToIngest?`, độ trễ trung vị ${l.pubToIngest.med} giây (${l.pubToIngest.n} tin)`:""):"chưa có tin")); } }catch(e){ warn.push("không đọc được số đo sổ sự kiện: "+e.message); }
  /* 5. bảng từng mã và danh sách sai lệch */
  const COL=[["hose","HOSE: ngày GD đầu"],["vnd","VNDirect: sàn"],["trang","Trang: sàn"],["loai","Phân loại phiên"],["hanche","Hạn chế riêng"],["tc","Tham chiếu"],["tran","Trần"],["dong","Đóng cửa"],["giatrang","Đóng cửa trên trang"],["kl","KL khớp"],["kltrang","KL trên trang"],["tt","KL thỏa thuận"]], q=v=>{ const s=String(v==null?"":v); return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s; };
  const by={}; for(const [c,l,m] of dev) (by[c]=by[c]||[]).push((l==="sai"?"SAI: ":"lưu ý: ")+m);
  fs.writeFileSync(`doi-chieu-${day}.csv`,"\uFEFF"+["Mã",...COL.map(x=>x[1]),"Sai lệch"].join(",")+"\n"+t.codes.map(c=>[c,...COL.map(x=>R[c][x[0]]),(by[c]||[]).join("; ")].map(q).join(",")).join("\n")+"\n");
  const nb=Object.keys(by).length; console.log(`Bảng từng mã: ${t.codes.length} dòng, ${nb} mã có sai lệch hoặc lưu ý (${dev.filter(x=>x[1]==="sai").length} sai, ${dev.filter(x=>x[1]!=="sai").length} lưu ý)`);
  for(const c of Object.keys(by).slice(0,60)) console.log("  "+c+": "+by[c].join("; "));
  if(process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,`## Đối chiếu chuyển sàn ${day}\n\n${ok.length} đạt, ${warn.length} cảnh báo, ${bad.length} sai lệch chung; ${nb}/${t.codes.length} mã có sai lệch hoặc lưu ý.\n\n`+[...bad.map(x=>"- **Sai lệch:** "+x),...warn.map(x=>"- Cảnh báo: "+x)].join("\n")+(nb?"\n\n| Mã | Nội dung |\n|---|---|\n"+Object.keys(by).map(c=>`| ${c} | ${by[c].join("; ")} |`).join("\n"):"")+"\n");
  for(const x of ok) console.log("  đạt  "+x); for(const x of warn) console.log("::warning::"+x); for(const x of bad) console.log("::error::"+x);
  console.log(`Kết quả: ${ok.length} đạt, ${warn.length} cảnh báo, ${bad.length} sai lệch`); process.exitCode=bad.length?1:0;
})().catch(e=>{ console.log("::error::Đối chiếu bị lỗi: "+e.message); process.exitCode=1; });
