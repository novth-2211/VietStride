/* VietStride, Giai đoạn 2D: hiển thị trạng thái và độ rộng thị trường (M5, M6), luân chuyển ngành (M4), sức mạnh tương đối (M2), phản ứng giá theo sự kiện (M9).
   Chỉ đọc data/a/mi/*.json do market-intel.js, event-study.js ghi sau mỗi lần cập nhật cuối ngày. Không đọc, không sửa điểm cổ phiếu trong app.js. */
(function(){
"use strict";
const $=id=>document.getElementById(id), num=x=>typeof x==="number"&&isFinite(x), NS="http://www.w3.org/2000/svg";
const el=(t,a,...k)=>{ const e=document.createElement(t); for(const n in a||{}) if(n==="text") e.textContent=a[n]; else if(a[n]!=null) e.setAttribute(n,a[n]); e.append(...k.filter(x=>x!=null)); return e; };
const sv=(t,a,...k)=>{ const e=document.createElementNS(NS,t); for(const n in a||{}) if(n==="text") e.textContent=a[n]; else e.setAttribute(n,a[n]); e.append(...k); return e; };
const nf=(x,d)=>x.toLocaleString("vi-VN",{minimumFractionDigits:d,maximumFractionDigits:d}), pc=(x,d=1)=>num(x)?nf(x*100,d)+"%":"—", sg=(x,d=1)=>{ if(!num(x)) return "—"; const r=+(x*100).toFixed(d); return (r>0?"+":"")+nf(r===0?0:r,d)+"%"; }, cl=x=>!num(x)||Math.abs(x)<5e-5?"":x>0?"up":"down", dm=d=>d?d.slice(8,10)+"/"+d.slice(5,7)+"/"+d.slice(0,4):"—";
const kv=(k,v,s,c)=>el("div",null,el("span",{class:"label",text:k}),el("b",{class:c||"",text:v}),s?el("small",{text:s}):null), note=t=>el("p",{class:"note",style:"margin:10px 0 0",text:t});
const RG={tang:["Tăng","up"],giam:["Giảm","down"],"di-ngang":["Đi ngang","flat"],"cang-thang":["Căng thẳng","down"]};
const EW={"roi-manh":"VN-Index giảm mạnh so với phiên trước","ban-dien-rong":"bán trên diện rộng","bien-dong-tang-vot":"biến động 5 phiên tăng vọt","day-moi-lan-rong":"nhiều mã xuống đáy 20 phiên"};
const QD={"dan-dat":["Dẫn dắt","up"],"suy-yeu":["Đang suy yếu","flat"],"cai-thien":["Đang cải thiện","flat"],"tut-lai":["Tụt lại","down"]};
const get=n=>fetch("data/a/mi/"+n+".json").then(r=>r.ok?r.json():null).catch(()=>null);
let N=null, HI=null, EV=null, HH=5;

function lineChart(t,L,rg){
  const W=560,H=170,l=34,b=18,w=W-l-6,h=H-b-6,n=t.length, x=i=>l+i/(n-1)*w, y=v=>6+(1-v)*h, g=sv("svg",{viewBox:`0 0 ${W} ${H}`,style:"width:100%;height:auto;display:block",role:"img","aria-label":"Tỷ lệ cổ phiếu trên đường trung bình, "+n+" phiên"});
  for(const v of [0,.25,.5,.75,1]) g.append(sv("line",{x1:l,x2:W-6,y1:y(v),y2:y(v),stroke:"var(--line)","stroke-width":v===.5?1.4:.7}),sv("text",{x:l-5,y:y(v)+3,"text-anchor":"end","font-size":9,fill:"var(--muted)",text:v*100+"%"}));
  const C={tang:"var(--up)",giam:"var(--down)","di-ngang":"var(--ref)","cang-thang":"var(--ceil)"}; let s=0; for(let i=1;i<=n;i++) if(i===n||rg[i]!==rg[s]){ if(rg[s]) g.append(sv("rect",{x:x(s),y:H-b-2,width:Math.max(1,x(Math.min(i,n-1))-x(s)),height:5,fill:C[rg[s]]})); s=i; }
  for(const [c,a] of L){ let d="",on=false; a.forEach((v,i)=>{ if(!num(v)){ on=false; return; } d+=(on?"L":"M")+x(i).toFixed(1)+" "+y(v).toFixed(1); on=true; }); g.append(sv("path",{d,fill:"none",stroke:c,"stroke-width":1.5})); }
  for(const i of [0,Math.floor(n/2),n-1]) g.append(sv("text",{x:x(i),y:H-2,"text-anchor":i===0?"start":i===n-1?"end":"middle","font-size":9,fill:"var(--muted)",text:dm(t[i])})); return g;
}
function state(){
  const box=$("miState"); if(!box) return; if(!N||!HI){ box.replaceChildren(el("div",{class:"empty",text:"Chưa có số liệu: lần cập nhật cuối ngày tới sẽ tạo."})); return; }
  const q=N.regime||{}, b=N.breadth, L=b.liq, A=b.all, R=RG[q.rg], n=HI.t.length, k=Math.max(0,n-250), cut=a=>a.slice(k); let d=0; for(let i=n-1;i>=0&&HI.rg[i]===q.rg&&q.rg;i--) d++;
  $("miSub").textContent="phiên "+dm(N.d)+(N.prelim?" · sơ bộ, nguồn còn bổ sung đến tối":"");
  const o=[]; if(q.w&&q.w.length) o.push(el("div",{class:"warn",style:"margin:0 0 12px"},el("b",{text:q.w.length>1?"Cảnh báo sớm: căng thẳng bất thường. ":"Cảnh báo sớm. "}),"Phiên "+dm(N.d)+": "+q.w.map(x=>EW[x]||x).join(", ")+". Tính bằng số cuối ngày sau khi đóng cửa, không phải cảnh báo trong giờ giao dịch, và chưa phải đổi xu hướng."));
  if(!num(N.cov)||N.cov<.85) o.push(note("Không tính độ rộng: độ phủ dữ liệu chỉ "+pc(N.cov,0)+"."));
  const vn=q.a200;
  o.push(el("div",{class:"kv"},kv("Trạng thái đã xác nhận",R?R[0]:"Chưa đủ dữ liệu",R?"giữ "+d+" phiên"+(q.raw&&q.raw!==q.rg?"; đang nghiêng sang "+RG[q.raw][0].toLowerCase()+" ("+q.k+"/3 phiên)":""):null,R?R[1]:""),
    kv("Trên MA20",pc(L.p20,0),L.a20+"/"+L.n20+" mã",cl(L.p20-.5)),kv("Trên MA50",pc(L.p50,0),L.a50+"/"+L.n50+" mã",cl(L.p50-.5)),kv("Trên MA200",pc(L.p200,0),L.a200+"/"+L.n200+" mã",cl(L.p200-.5)),
    kv("Đỉnh / đáy mới 20 phiên",L.h20+" / "+L.l20,"trong "+L.nh20+" mã"),kv("Đỉnh / đáy mới 250 phiên",L.h250+" / "+L.l250,"trong "+L.nh250+" mã"),
    kv("Tăng / giảm",A.up+" / "+A.dn,A.fl+" mã đứng giá, có khớp lệnh"),kv("VN-Index so với MA200",sg(vn),"biến động cao hơn "+pc(q.vp,0)+" số phiên trong 3 năm",cl(vn)),kv("Thanh khoản 20 / 60 phiên",num(q.lr)?nf(q.lr,2)+" lần":"—","cùng một tập mã",cl(q.lr-1))));
  const sw=(c,t)=>el("span",null,el("i",{style:"background:"+c}),t);
  const g=N.elig; if(g) o.push(note("Vì sao chỉ "+L.rec+" mã: "+nf(g.listed,0)+" mã niêm yết, trừ "+(g.halted?nf(g.halted,0)+" mã đang ngừng để chuyển sàn ("+g.halLiq+" mã trong đó bình thường đủ thanh khoản), ":"")+nf(g.low,0)+" mã giao dịch bình quân dưới 1 tỷ đồng mỗi phiên"+(g.young+g.noRec?", "+(g.young+g.noRec)+" mã mới hoặc thiếu dữ liệu":"")+"."));
  o.push(el("div",{class:"legend",style:"margin:12px 0 4px"},sw("var(--s1)","Trên MA20"),sw("var(--s2)","Trên MA50"),sw("var(--s3)","Trên MA200")),lineChart(cut(HI.t),[["var(--s1)",cut(HI.g.liq.p20)],["var(--s2)",cut(HI.g.liq.p50)],["var(--s3)",cut(HI.g.liq.p200)]],cut(HI.rg)),
    el("div",{class:"legend",style:"margin:4px 0 0"},...[["--up","Tăng"],["--ref","Đi ngang"],["--down","Giảm"],["--ceil","Căng thẳng"]].map(([c,t])=>el("span",null,el("i",{class:"sq",style:"background:var("+c+")"}),t))),
    note("Tính trên mã có giá trị giao dịch bình quân từ 1 tỷ đồng mỗi phiên, trừ dòng tăng / giảm tính trên mọi mã. Đỉnh, đáy mới so giá đóng cửa với các phiên trước. Trạng thái chỉ đổi khi điều kiện giữ 3 phiên liền. Lịch sử gồm cả "+N.gone+" mã đã rời sàn. Chỉ để mô tả, không tính vào điểm cổ phiếu."));
  box.replaceChildren(...o);
}
function sectors(){
  const box=$("miSec"); if(!box) return; if(!N){ box.replaceChildren(el("div",{class:"empty",text:"Chưa có số liệu."})); return; }
  $("miSecSub").textContent="phiên "+dm(N.d)+(N.prelim?" · sơ bộ":""); const L=N.sectors.filter(s=>s.s!=="Chưa phân ngành"), Q=L.filter(s=>s.q).sort((a,b)=>b.x-a.x), rest=L.filter(s=>!s.q), tb=el("tbody");
  for(const s of [...Q,...rest]){ const q=s.q&&QD[s.q]; tb.append(el("tr",null,el("td",{class:"l",style:"white-space:normal;min-width:110px"},el("div",{text:s.s}),el("small",{class:"note",text:s.lack?"thiếu dữ liệu "+pc(s.lack,0)+" thanh khoản, không tính":q?s.n+" mã":"chỉ "+(s.n||0)+" mã đủ thanh khoản và đang giao dịch, không xếp hạng"})),el("td",{class:"l "+(q?q[1]:""),text:q?q[0]:"—"}),el("td",{class:"num",text:pc(s.sh)}),el("td",{class:"num "+cl(s.chg-1),text:num(s.chg)?nf(s.chg,2)+"×":"—"}),el("td",{class:"num "+cl(s.x),text:sg(s.x)}),el("td",{class:"num "+cl(s.y),text:sg(s.y)}))); }
  const u=N.sectors.find(s=>s.s==="Chưa phân ngành");
  box.replaceChildren(el("div",{class:"tbl-wrap"},el("table",null,el("thead",null,el("tr",null,...[["Ngành","l"],["Vị trí","l"],["Tỷ trọng GTGD"],["5 / 60 phiên"],["Hơn VN-Index 60 phiên"],["Đổi trong 5 phiên"]].map(([t,c])=>el("th",{class:c||"",style:"white-space:normal",text:t})))),tb)),
    note("Tỷ trọng tính trên toàn thị trường nên việc 299 mã đổi sàn không làm số này nhảy. Hơn VN-Index: trung vị các mã trong ngành trừ VN-Index. Dẫn dắt: mạnh hơn và đang mạnh lên; suy yếu: mạnh hơn nhưng đang yếu đi; cải thiện: yếu hơn nhưng đang mạnh lên. "+(u&&u.sh?"Mã chưa phân ngành chiếm "+pc(u.sh)+". ":"")+N.warn));
}
const FAIL={"thanh-khoan":"thanh khoản quá thấp","gia-tran":"mở cửa ở giá trần","khong-giao-dich":"không có giao dịch","khong-ban-duoc":"không bán được","roi-san":"rời sàn khi đang giữ"};
const tbl=(H,B)=>el("div",{class:"tbl-wrap"},el("table",null,el("thead",null,el("tr",null,...H.map(([t,c])=>el("th",{class:c||"",style:"white-space:normal",text:t})))),B)), h3=t=>el("h3",{style:"margin:18px 0 6px;font-size:.95rem",text:t}), two=(a,b)=>sg(a,2)+" → "+sg(b,2);
function events(){
  const box=$("miEv"); if(!box) return; if(!EV||EV.v!==2){ box.replaceChildren(el("div",{class:"empty",text:"Chưa có số liệu."})); return; }
  $("miEvSub").textContent="từ "+dm(EV.from)+" đến "+dm(EV.asOf)+" · phương pháp "+EV.method.id; const h=HH, min=EV.minClusters, K=Object.keys(EV.rows).filter(k=>EV.rows[k].n), P=EV.placebo.h[h], ok=EV.usable[h], a=el("tbody"), b=el("tbody"), c=el("tbody"), few=u=>u.med==null, V=Object.keys(EV.sens);
  const ST={"khong-on-dinh":"không ổn định khi bỏ tin chồng nhau","chua-kiem-duoc":"chưa đủ mẫu để bỏ tin chồng nhau"}, name=(k,s)=>el("td",{class:"l",style:"white-space:normal;min-width:min(200px,38vw);max-width:320px"},el("div",{text:EV.names[k]}),s?el("small",{class:"note",text:s}):null), no=n=>el("td",{class:"l",colspan:String(n),text:"Chưa đủ dữ liệu (cần từ "+min+" cụm độc lập)"}), td=(t,x)=>el("td",{class:"num "+(x||""),text:t});
  for(const k of K.sort((p,q)=>few(EV.rows[p].m[h])-few(EV.rows[q].m[h])||EV.rows[q].m[h].med-EV.rows[p].m[h].med)){ const r=EV.rows[k], u=r.m[h];
    a.append(el("tr",null,name(k,nf(u.cl,0)+" cụm, "+nf(u.nb||0,0)+" giai đoạn, "+nf(u.ok,0)+" tin, "+pc(u.cov,0)+" có đối chứng"+(r.susp>u.ok*.05?"; "+nf(r.susp,0)+" tin của mã đang bị đình chỉ"+(r.suspUnk?" ("+nf(r.suspUnk,0)+" chưa rõ ngày hiệu lực)":""):"")+(ST[u.stable]?"; "+ST[u.stable]:"")),...(few(u)?[no(6)]:[td(sg(u.med,2),u.firm?cl(u.med):""),td(sg(u.ci[0],1)+" … "+sg(u.ci[1],1)),td(sg(u.tt.med,2)),td(sg(u.sec.med,2)),td(sg(u.ix.med,2)),el("td",{class:"l",text:!ok?"chỉ theo dõi":u.firm?"khác biệt rõ":u.sig?"có khác biệt, chưa đủ điều kiện":"không phân biệt được"})])));
    if(h===1) continue; const g=r.gd[h], f=Object.entries(g.fail||{}).sort((x,y)=>y[1]-x[1]).map(([z,n])=>nf(n,0)+" "+FAIL[z]).join(", ");
    b.append(el("tr",null,name(k,(g.tried?"không mua, bán được "+pc(1-g.ok/g.tried,0):"")+(f?": "+f:"")),td(nf(g.ok,0)+" / "+nf(g.tried,0)),...(few(g.mt)?[no(4)]:[td(two(g.gross.med,g.net.med)),td(two(g.mt.g,g.mt.med),g.mt.sig&&ok?cl(g.mt.med):""),td(two(g.tt.g,g.tt.med)),td(two(g.ix.g,g.ix.med))])));
    if(r.se.d0&&r.se.d0[h]&&!few(g.mt)) c.append(el("tr",null,name(k),td(sg(g.mt.med,2)),...V.map(v=>td(sg(r.se[v][h].mt,2)+(v[0]==="s"?"":" ("+pc(r.se[v][h].moved,0)+")"))))); }
  const q=EV.sim, cost="phí "+pc(q.fee,2)+" mỗi chiều, thuế bán "+pc(q.tax,1)+", trượt giá "+pc(q.slip[0][1],1)+"–"+pc(q.slip[2][1],1)+" mỗi chiều", W=t=>el("div",{class:"warn",style:"margin:0 0 12px"},t);
  box.replaceChildren(...(ok?[]:[W(h===60?"Cửa sổ 60 phiên "+(P.pass?"chưa đủ số giai đoạn độc lập":"chưa qua kiểm định bằng ngày ngẫu nhiên")+". Chỉ để theo dõi, không dùng cho chấm điểm hay tín hiệu.":"Cửa sổ này chưa qua kiểm định bằng ngày ngẫu nhiên. Chỉ để theo dõi.")]),el("h3",{style:"margin:0 0 6px;font-size:.95rem",text:"Phản ứng thị trường"}),note("Từ giá đóng cửa ngay trước tin đến hết "+h+" phiên. Đây là mô tả giá đã đi thế nào, không phải lợi nhuận có thể đạt được, vì không ai mua được ở giá trước khi có tin."),
    tbl([["Loại tin","l"],["Hơn nhóm tương đồng (chuẩn chính)"],["Khoảng tin cậy 95%"],["Hơn cổ phiếu thông thường"],["Hơn ngành"],["Hơn VN-Index"],["Kết luận","l"]],a),
    note("Nhóm tương đồng: 3 hoặc 5 mã cùng ngành, gần nhất về vốn hóa, thanh khoản và biến động trước tin. Cổ phiếu thông thường: trung vị mọi mã đủ thanh khoản. VN-Index bị vài mã rất lớn kéo nên gần như loại tin nào cũng có vẻ kém VN-Index."),
    note("Kiểm định bằng "+EV.placebo.seeds+" lượt chọn ngày ngẫu nhiên không có tin: lệch bình quân "+sg(P.mt&&P.mt.avg,2)+" so với nhóm tương đồng, "+sg(P.tt&&P.tt.avg,2)+" so với cổ phiếu thông thường, ngưỡng cho phép "+pc(EV.placebo.limit.bias,2)+" → "+(P.pass?"đạt":"chưa đạt")+". Độ lệch này không được trừ vào kết quả. Phân ngành là phân ngành hiện tại."),
    h3("Giao dịch mô phỏng: mua sau khi nhận tin"),
    ...(h===1?[note("Không có kết quả 1 phiên: cổ phiếu mua hôm nay chỉ bán được từ ngày T+2.")]:[note("Giả định nhận tin "+q.delayMin+" phút sau giờ công bố; đây không phải hiệu suất thực tế của VietStride. Mua ở giá mở cửa phiên kế tiếp, bán ở giá đóng cửa phiên thứ "+h+". Mỗi ô ghi trước → sau chi phí ("+cost+"). Nhóm so sánh cũng được mô phỏng với cùng quy tắc và cùng chi phí."),
      tbl([["Loại tin","l"],["Mua bán được / đã thử"],["Lãi, lỗ tuyệt đối"],["Vượt nhóm tương đồng"],["Vượt cổ phiếu thông thường"],["Mua và giữ VN-Index"]],b),
      note("Vượt trội dương vẫn có thể là lỗ: xem cột lãi, lỗ tuyệt đối. VN-Index không gồm cổ tức và không mua trực tiếp được."),
      ...(c.children.length?[h3("Nếu mua sớm hoặc muộn hơn"),note("Phần vượt nhóm tương đồng, sau chi phí. Trong ngoặc: tỷ lệ lệnh đổi thời điểm mua so với giả định "+q.delayMin+" phút. Kho chỉ có giá ngày nên vài chục phút chênh lệch hầu như không đổi phiên mua."),tbl([["Loại tin","l"],["trễ "+q.delayMin+" phút"],...V.map(v=>[EV.sens[v].n])],c)]:[])]),
    note("Đo theo giờ hệ thống thực sự nhận tin: mới có từ 12/2026, chưa đủ mẫu. Đo theo giờ gửi cảnh báo: chưa có dữ liệu."),el("p",{class:"note",style:"margin:10px 0 0"},el("b",{text:EV.note})));
}
function rs(){
  const box=$("miRs"), c=($("dSym")||{}).textContent; if(!box) return; const e=N&&N.rs&&N.rs[c]; if(!e){ box.replaceChildren(); return; }
  const tr=(t,a,f)=>el("tr",null,el("td",{class:"l",text:t}),...a.map(f)), P=x=>el("td",{class:"num "+cl(x),text:sg(x)});
  box.replaceChildren(el("div",{style:"margin:12px 0"},el("div",{class:"label",text:"Sức mạnh tương đối, phiên "+dm(N.d)+(N.prelim?" (sơ bộ)":"")}),el("div",{class:"tbl-wrap"},el("table",null,el("thead",null,el("tr",null,el("th",{class:"l",text:"So với"}),...N.rsN.map(n=>el("th",{text:n+" phiên"})))),el("tbody",null,tr("VN-Index",e[0],P),tr("Trung vị ngành",e[1],P),tr("Hạng 0–100",e[2],x=>el("td",{class:"num",text:num(x)?x:"—"}))))),
    note(e[3]?"Hạng tính trong nhóm mã có giá trị giao dịch bình quân từ 1 tỷ đồng. Chỉ để mô tả, không tính vào điểm.":"Mã có thanh khoản thấp nên không xếp hạng. Chỉ để mô tả, không tính vào điểm.")));
}
async function start(){ [N,HI,EV]=await Promise.all(["now","hist","react"].map(get)); state(); sectors(); events(); rs(); }
function init(){ const app=$("app"); if(!app) return; let on=false; const go=()=>{ if(!on&&!app.hidden){ on=true; start(); } }; new MutationObserver(go).observe(app,{attributes:true,attributeFilter:["hidden"]}); go();
  const s=$("dSym"); if(s) new MutationObserver(rs).observe(s,{childList:true,characterData:true,subtree:true});
  const g=$("miH"); if(g) g.addEventListener("click",e=>{ const b=e.target.closest("button[data-h]"); if(!b) return; HH=+b.dataset.h; for(const x of g.children) x.setAttribute("aria-pressed",String(x===b)); events(); }); }
if(typeof document!=="undefined"){ if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init); else init(); }
})();
