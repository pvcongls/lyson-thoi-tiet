/* Bộ đọc bản tin chính thức: trang "Thời tiết biển 24h" (nchmf), PDF "Tin dự báo gió mạnh, sóng lớn" (kttv) và tin báo chí về tuyến Sa Kỳ – Lý Sơn */
'use strict';

const ZONE=/(?:Nam\s+)?Quảng\s+Trị\s+(?:đến|-|–)\s+Quảng\s+Ngãi/i;

function decodeEntities(s){
 const named={nbsp:' ',amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",ndash:'–',mdash:'—'};
 return s.replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16)))
  .replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(+d))
  .replace(/&([a-z]+);/gi,(m,n)=>named[n.toLowerCase()]??m);
}
function htmlToText(html){
 return decodeEntities(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi,' ').replace(/<br\s*\/?>/gi,'\n').replace(/<\/(p|li|div|tr|h\d)>/gi,'\n').replace(/<[^>]+>/g,' '))
  .normalize('NFC').replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n').trim();
}
/* Thứ tự các tỉnh ven biển (sau sáp nhập 2025) để biết một vùng "từ A đến B" có bao gồm Quảng Ngãi không */
const COAST=['quảng ninh','hải phòng','ninh bình','thanh hóa','nghệ an','hà tĩnh','quảng trị','huế','đà nẵng','quảng ngãi','gia lai','đắk lắk','khánh hòa','lâm đồng','hồ chí minh','đồng tháp','vĩnh long','cần thơ','cà mau','an giang'];
const QNI=COAST.indexOf('quảng ngãi');
function coversQN(zone){
 const z=zone.normalize('NFC').toLowerCase().replace(/hoà/g,'hòa').replace(/tp\.?\s*/g,'');
 if(/lý sơn|quảng ngãi|vùng biển ven biển miền trung/.test(z))return true;
 for(const m of z.matchAll(/(?:từ\s+)?(?:nam\s+|bắc\s+)?([a-zà-ỹđ ]+?)\s+đến\s+(?:nam\s+|bắc\s+)?([a-zà-ỹđ ]+?)(?=[,;:)(.]|\s+và|\s+có|$)/g)){
  const a=COAST.findIndex(p=>m[1].trim().endsWith(p)),b=COAST.findIndex(p=>m[2].trim().startsWith(p));
  if(a>=0&&b>=0&&Math.min(a,b)<=QNI&&QNI<=Math.max(a,b))return true;
 }
 return false;
}
const stripStorms=t=>t.replace(/trong mưa dông[^.;]*[.;]?/gi,' ');
const num=s=>parseFloat(String(s).replace(',','.'));
const flat=s=>s.normalize('NFC').replace(/\s+/g,' ');

/* Đọc cấp gió, giật, sóng từ một đoạn văn mô tả vùng biển */
function parseConditions(seg){
 const t=flat(seg);
 const gusts=[...t.matchAll(/giật\s+(?:mạnh\s+)?cấp\s*(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?/gi)].map(m=>+(m[2]||m[1]));
 const noGust=t.replace(/giật\s+(?:mạnh\s+)?cấp\s*\d{1,2}(?:\s*[-–]\s*\d{1,2})?/gi,' ');
 const winds=[...noGust.matchAll(/cấp\s*(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?/gi)].map(m=>+(m[2]||m[1])).filter(x=>x<=17);
 const rng=[...t.matchAll(/(\d+[,.]\d+)\s*(?:[-–]|đến)\s*(\d+[,.]\d+)\s*m?/gi)].map(m=>[num(m[1]),num(m[2])])
  .concat([...t.matchAll(/(?:trên|cao)\s+(\d+[,.]\d+)\s*m/gi)].map(m=>[num(m[1]),num(m[1])]))
  .filter(r=>r[1]>0&&r[1]<20);
 const top=rng.length?rng.reduce((a,r)=>r[1]>a[1]?r:a):null;
 const storm=/\b(bão|áp thấp nhiệt đới)\b/i.test(t);
 return {wind:winds.length?Math.max(...winds):null,gust:gusts.length?Math.max(...gusts):null,hs:top?top[1]:null,hsLow:top?top[0]:null,storm};
}

/* Trang nchmf "Thời tiết biển 24h": tiêu đề "Dự báo thời tiết biển - Đêm 15 và ngày 16/12/2026" */
function parseSea24h(html){
 const text=htmlToText(html);
 const hd=text.match(/Dự báo thời tiết biển[^\n]*?(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
 const date=hd?`${hd[3]}-${hd[2].padStart(2,'0')}-${hd[1].padStart(2,'0')}`:null;
 const zm=ZONE.exec(text);
 if(!zm)return {ok:false,date,reason:'không thấy vùng Quảng Trị – Quảng Ngãi'};
 let seg=text.slice(zm.index,zm.index+700);
 const end=seg.search(/Sóng\s+cao[^.\n]*[.\n]/i);
 if(end>=0){const m=seg.slice(end).match(/Sóng\s+cao[^.\n]*/i);seg=seg.slice(0,end+m[0].length)}
 let clean=flat(seg.replace(/\(.*?\)/g,' ').replace(/trong mưa dông[^.]*\./gi,'.'));
 /* Tiêu đề "Đêm 21 và ngày 22": cụm "đêm có lúc cấp 7" là gió đêm trước ngày dự báo, không tính vào ban ngày */
 const nm=clean.match(/,?\s*(?:ban\s+)?đêm\s+(?:có\s+lúc\s+)?cấp\s*(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?/i);
 const nightWind=nm?+(nm[2]||nm[1]):null;if(nm)clean=clean.replace(nm[0],'');
 /* "Từ chiều…", "Từ đêm…": phần sau chỉ áp cho chuyến chiều, hoặc cho đêm nay (ảnh hưởng ngày mai) */
 const sp=clean.match(/(?:\bTừ\s+|(?:^|[.;]\s*))(chiều tối|chiều|trưa|tối|đêm)(?:\s+nay|\s+mai)?\s+(?:gió|có|biển|sóng|tăng|chuyển|mạnh|vùng)/i);
 let c=parseConditions(clean),later=null;
 if(sp&&sp.index>0){
  const before=parseConditions(clean.slice(0,sp.index)),after=parseConditions(clean.slice(sp.index));
  if(before.wind!=null&&after.wind!=null){
   const when=sp[1].toLowerCase(),night=/tối|đêm/.test(when);
   if(before.hs==null&&after.hs!=null){before.hs=after.hsLow;before.hsLow=after.hsLow}
   later={when,night,...after};c={...before,storm:before.storm||after.storm};
  }
 }
 return {ok:c.wind!=null||c.hs!=null,date,...c,nightWind,later,title:hd?flat(hd[0]):null,text:flat(seg).slice(0,400)};
}

/* PDF "Tin dự báo gió mạnh, sóng lớn và mưa dông trên biển" (đã chuyển thành văn bản) */
function parseWarning(txt,issued){
 const t=txt.normalize('NFC');
 const hits=[];const re=new RegExp(ZONE.source,'gi');let m;
 const BOUND=/(Vùng biển|Khu vực|Bắc Biển Đông|Giữa Biển Đông|Nam Biển Đông|Ngoài ra|Hình\s*1|Vịnh Bắc Bộ|vịnh Thái Lan|\n\s*\d\.\s+[A-ZĐ]|\s\d\.\s+(?:Cấp độ|Dự báo))/;
 while((m=re.exec(t))){
  let seg=t.slice(m.index,m.index+420);
  const c1=seg.search(/cấp\s*\d/i);
  if(c1<0)continue;
  const rest=seg.slice(c1+5),b=rest.search(BOUND);
  if(b>=0)seg=seg.slice(0,c1+5+b);
  const sent=seg.split(/\.\s+(?=[A-ZĐ])/)[0]+'.';
  hits.push({...parseConditions(seg.length>sent.length&&/sóng biển cao/i.test(sent)?sent:seg),text:flat(seg).slice(0,300)});
 }
 const obs=[...t.matchAll(/trạm\s+Lý\s+Sơn[^.;]*?(?:gió[^.;]*?)?cấp\s*(\d{1,2})(?:[^.;]*?giật\s+cấp\s*(\d{1,2}))?/gi)].map(x=>({wind:+x[1],gust:x[2]?+x[2]:null}));
 const ok=hits.some(h=>h.wind!=null||h.hs!=null);
 const pick=k=>{const v=hits.map(h=>h[k]).filter(x=>x!=null);return v.length?Math.max(...v):null};
 const risk=t.match(/Cấp độ rủi ro thiên tai trên biển[^.\n]*?cấp\s*(\d)/i);
 return {ok,issued,wind:pick('wind'),gust:pick('gust'),hs:pick('hs'),hsLow:pick('hsLow'),storm:hits.some(h=>h.storm)||/TIN\s+BÃO|ÁP THẤP NHIỆT ĐỚI/.test(t),
  risk:risk?+risk[1]:null,obsLySon:obs.length?obs[0]:null,text:hits.map(h=>h.text).join(' … ').slice(0,600)};
}

/* Trang tin "TIN DỰ BÁO GIÓ MẠNH, SÓNG LỚN..." của nchmf (văn bản HTML, cập nhật 04h, 10h, 16h) */
function parseWarningHtml(html,year){
 const t=htmlToText(html);
 const st=t.indexOf('TIN DỰ BÁO GIÓ MẠNH');if(st<0)return {ok:false,reason:'không thấy nội dung tin'};
 const body=t.slice(st,t.indexOf('Tin phát tiếp theo',st)>0?t.indexOf('Tin phát tiếp theo',st)+60:st+6000);
 const iss=body.match(/Tin phát lúc:\s*(\d{1,2})h(\d{2})\s*ngày\s*(\d{1,2})\/(\d{1,2})/i);
 const y=year||new Date().getUTCFullYear();
 const issued=iss?new Date(Date.UTC(y,+iss[4]-1,+iss[3],+iss[1]-7,+iss[2])).toISOString():null;
 const byDate={};let cur=null;const zones=[];
 const dOf=s=>{const ds=[...s.matchAll(/(\d{1,2})\/(\d{1,2})/g)];if(!ds.length)return null;const l=ds[ds.length-1];return `${y}-${l[2].padStart(2,'0')}-${l[1].padStart(2,'0')}`};
 const add=(date,zone,c,kind)=>{zones.push({date,zone:zone.slice(0,120),kind,...c});if(!date||(c.wind==null&&c.hs==null))return;const o=byDate[date]||(byDate[date]={wind:null,gust:null,hs:null,hsLow:null});for(const k of ['wind','gust','hs','hsLow'])if(c[k]!=null)o[k]=Math.max(o[k]??0,c[k])};
 for(const raw of body.split(/\n/)){const line=raw.trim();if(!line)continue;
  if(/^-\s*(Ngày|Đêm)/i.test(line)){cur=dOf(line);continue}
  if(/^\+/.test(line)){const k=line.indexOf(':');const zone=k>0?line.slice(1,k):line.slice(1);const cond=k>0?line.slice(k+1):line;
   if(coversQN(zone))add(cur,zone,parseConditions(stripStorms(cond)),'bảng');continue}
  if(/^(📍\s*)?(Cảnh báo|Ngoài ra)/i.test(line)||/Cảnh báo:|Ngoài ra:/.test(line)){
   const d=dOf(line.split(/[,;]/)[0]+' '+(line.match(/ngày và đêm \d{1,2}\/\d{1,2}|đêm \d{1,2}\/\d{1,2}|ngày \d{1,2}\/\d{1,2}/i)||[''])[0])||cur;
   for(const cl of stripStorms(line).split(/;|\.\s/)){const zm=cl.match(/vùng biển[^,]*?(?=\s+có\s)|khu vực[^,]*?(?=\s+có\s)/i);if(zm&&coversQN(zm[0])&&/cấp\s*\d/i.test(cl))add(d,zm[0],parseConditions(cl),'cảnh báo')}}
 }
 /* Dạng đoạn văn: "Trong ngày và đêm 21/12: Vịnh Bắc Bộ: …. Từ Nam Quảng Trị đến Cà Mau, …: Gió … cấp 6, có lúc cấp 7, giật cấp 8–9; … Sóng biển cao 3,0–5,0m." */
 if(!Object.keys(byDate).length){
  const fc=body.search(/Dự báo diễn biến/i);const tb=flat(fc>=0?body.slice(fc):body);
  const cut=tb.search(/Ngoài ra/i);const txt=cut>0?tb.slice(0,cut):tb;
  const hd=[...txt.matchAll(/(ngày và đêm|ngày|đêm)\s+(\d{1,2})\/(\d{1,2})\s*:/gi)];
  hd.forEach((h,i)=>{const chunk=txt.slice(h.index+h[0].length,i+1<hd.length?hd[i+1].index:undefined);
   const d0=`${y}-${h[3].padStart(2,'0')}-${h[2].padStart(2,'0')}`,d1=new Date(Date.parse(d0+'T00:00:00Z')+864e5).toISOString().slice(0,10);
   const parts=[];for(const sen of chunk.split(/\.\s+(?=[A-ZĐ])/)){const k=sen.indexOf(':');if(k>0&&k<260&&!/^\s*(Sóng|Gió|Tầm nhìn)/i.test(sen))parts.push([sen.slice(0,k),sen.slice(k+1)]);else if(parts.length)parts[parts.length-1][1]+='. '+sen}
   for(const [zone,cond] of parts){if(!coversQN(zone)||!/cấp\s*\d/i.test(cond))continue;const c=parseConditions(stripStorms(cond));
    /* Vùng gộp cả ngoài khơi (Giữa, Nam Biển Đông): sóng là của cả vùng rộng, không lấy làm sóng ở Lý Sơn */
    if(/Biển Đông/i.test(zone)){c.hs=null;c.hsLow=null}
    if(/^đêm/i.test(h[1]))add(d1,zone,c,'đoạn (đêm '+h[2]+'/'+h[3]+')');else add(d0,zone,c,'đoạn')}
  });
 }
 /* Dạng bảng: "Ngày và đêm 19/12 …", "Đêm 19/12 Từ Nam Quảng Trị đến Quảng Ngãi … cấp 6-7" */
 if(!Object.keys(byDate).length){
  const fc=body.search(/Dự báo diễn biến/i);const tb=fc>=0?body.slice(fc):body;
  const cut=tb.search(/Ngoài ra/i);const tbl=flat(cut>0?tb.slice(0,cut):tb);
  const hd=[...tbl.matchAll(/(Ngày và đêm|Ngày|Đêm)\s+(\d{1,2})\/(\d{1,2})/g)];
  hd.forEach((h,i)=>{const chunk=tbl.slice(h.index+h[0].length,i+1<hd.length?hd[i+1].index:undefined);
   const d0=`${y}-${h[3].padStart(2,'0')}-${h[2].padStart(2,'0')}`,d1=new Date(Date.parse(d0+'T00:00:00Z')+864e5).toISOString().slice(0,10);
   const zm=chunk.match(/(?:Từ\s+)?(?:Nam\s+|Bắc\s+)?[A-ZĐ][a-zà-ỹđ]+(?:\s+[A-ZĐ][a-zà-ỹđ]+)*\s+đến\s+(?:Nam\s+|Bắc\s+)?[A-ZĐ][a-zà-ỹđ]+(?:\s+[A-ZĐ][a-zà-ỹđ]+)*|đặc khu Lý Sơn|Quảng Ngãi/);
   if(!zm||!coversQN(zm[0]))return;
   let s=chunk.slice(zm.index+zm[0].length);const wv=s.match(/\d+[,.]\d+\s*[-–]\s*\d+[,.]\d+/);if(wv)s=s.slice(0,wv.index+wv[0].length);else s=s.slice(0,220);
   if(!/cấp\s*\d/i.test(s))return;const c=parseConditions(stripStorms(s));
   if(/^Đêm/.test(h[1]))add(d1,zm[0],c,'bảng (đêm '+h[2]+'/'+h[3]+')');else add(d0,zm[0],c,'bảng')
  });
 }
 /* Gió thực đo "Hiện trạng đã qua": lấy cả câu về Lý Sơn, tính cả "có lúc cấp 7" */
 const obs=[...flat(body).matchAll(/(?:trạm|đặc khu)\s+Lý\s+Sơn[^.;]*?cấp\s*\d[^.;]*/gi)].map(x=>{const c=parseConditions(x[0]);return {wind:c.wind,gust:c.gust,text:x[0].trim()}}).filter(x=>x.wind!=null);
 const risk=body.match(/Cấp độ rủi ro thiên tai[^.\n]*?cấp\s*(\d)/i);
 const storm=/TIN BÃO|ÁP THẤP NHIỆT ĐỚI|\bbão\b/i.test(body)&&zones.some(z=>/bão/i.test(z.zone+' '))||false;
 return {ok:true,issued,byDate,zones,affectsQN:Object.keys(byDate).length>0,storm,risk:risk?+risk[1]:null,obsLySon:obs[0]||null,text:flat(body).slice(0,900)};
}

/* Google News RSS: tin tạm dừng / hoạt động trở lại tuyến Sa Kỳ – Lý Sơn */
function parseNews(xml,now=Date.now()){
 const items=[...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(x=>{
  const g=tag=>{const m=x[1].match(new RegExp('<'+tag+'[^>]*>([\\s\\S]*?)</'+tag+'>'));return m?decodeEntities(m[1].replace(/<!\[CDATA\[|\]\]>/g,'')).trim():''};
  return {title:g('title').normalize('NFC'),link:g('link'),t:Date.parse(g('pubDate'))};
 }).filter(i=>i.t&&/Sa\s*Kỳ|Lý\s*Sơn/i.test(i.title));
 const STOP=/tạm\s*(dừng|ngừng)|dừng\s*(hoạt động|xuất bến|chạy)|cấm\s*(biển|tàu)|không\s*(thể\s*)?xuất\s*bến|ngưng/i;
 const GO=/hoạt động trở lại|nối lại|xuất bến trở lại|chạy lại|thông tuyến/i;
 const recent=items.filter(i=>now-i.t<48*36e5).sort((a,b)=>b.t-a.t);
 const lastStop=recent.find(i=>STOP.test(i.title)&&!GO.test(i.title)),lastGo=recent.find(i=>GO.test(i.title));
 const stop=!!lastStop&&(!lastGo||lastStop.t>lastGo.t)&&now-lastStop.t<30*36e5;
 const local=recent.filter(i=>now-i.t<20*36e5&&/(vùng biển|biển)\s+(Quảng Ngãi|Lý Sơn)|Lý Sơn.*cấp\s*\d|Quảng Ngãi.*gió.*cấp/i.test(i.title)&&/cấp\s*\d/i.test(i.title)).map(i=>({...i,...parseConditions(stripStorms(i.title))}));
 return {stop,lastStop:lastStop||null,lastGo:lastGo||null,count:recent.length,local:local[0]||null};
}


/* Dự báo hằng ngày của Đài KTTV tỉnh Quảng Ngãi, đăng trên baoquangngai.vn ("Thời tiết ngày dd/mm"): lấy đoạn "Đặc khu Lý Sơn" */
function parseQNDaily(html,title,year){
 const t=htmlToText(html).normalize('NFC');
 const m=(title||'').match(/Thời tiết ngày\s*(\d{1,2})\/(\d{1,2})/i);if(!m)return {ok:false,reason:'không thấy ngày'};
 const date=year+'-'+String(+m[2]).padStart(2,'0')+'-'+String(+m[1]).padStart(2,'0');
 const k=t.search(/Đặc khu Lý Sơn\s*:/i);if(k<0)return {ok:false,date,reason:'không thấy đoạn Lý Sơn'};
 let seg=t.slice(k).replace(/^Đặc khu Lý Sơn\s*:\s*/i,'');const e=seg.search(/Cảnh báo\s*:|Khu vực\s|\n\s*\n/);if(e>0)seg=seg.slice(0,e);
 seg=seg.trim().slice(0,400);
 const s2=seg.replace(/\d+\s*°C|\d+\s*[-–]\s*\d+\s*%/g,' ');
 /* Có tách đêm/ngày thì gió ban ngày lấy theo phần "ngày", phần "đêm" ghi riêng */
 const dn=s2.match(/đêm\s+(cấp[^;]*);\s*ngày\s+(cấp[^;.]*)/i);
 const c=dn?parseConditions(dn[2]):parseConditions(s2),cn=dn?parseConditions(dn[1]):null;
 const tm=seg.match(/thấp nhất\s*(\d+)[^\d]+cao nhất\s*(\d+)/i);
 return {ok:c.wind!=null,date,text:seg,wind:c.wind,gust:c.gust,nightWind:cn?cn.wind:null,nightGust:cn?cn.gust:null,tmin:tm?+tm[1]:null,tmax:tm?+tm[2]:null};
}

/* Lịch tàu của Ban Quản lý cảng tỉnh Quảng Ngãi (cangsaky.com.vn): mỗi chuyến là một "trip-card" */
function parseTrips(html){
 const out=[];if(!html)return out;
 const cards=html.split(/<div class="trip-card"/).slice(1);
 for(const c of cards){
  const t=(c.match(/class="time-info">\s*(\d{1,2}:\d{2})/)||[])[1];if(!t)continue;
  const ship=flat(decodeEntities(((c.match(/class="trip-info-logo[^"]*">([\s\S]*?)<div/)||[])[1]||'').replace(/<[^>]+>/g,' '))).trim();
  const seat=+((c.match(/Vé tàu còn\s*<strong>(\d+)<\/strong>/)||[])[1]??NaN);
  const btn=flat(decodeEntities(((c.match(/class="div-choose"[^>]*>([\s\S]*?)<\/div>/)||[])[1]||'').replace(/<[^>]+>/g,' '))).trim();
  /* Điểm đi, điểm đến ghi trên thẻ chuyến (dùng để chốt đúng tuyến) */
  const ends=[...c.matchAll(/class="route-one[^"]*">([^<]*)</g)].map(m=>flat(decodeEntities(m[1])).trim());
  /* Cảng chưa mở bán vì cảnh báo thời tiết: nút vẫn ghi "Mua vé" nhưng bấm vào chỉ hiện thông báo */
  const hold=/cảnh báo thời tiết|chưa mở bán/i.test(decodeEntities(c));
  const st=/xuất cảng|xuất bến|đã chạy/i.test(btn)?'gone':/hủy|huỷ|tạm dừng|ngưng|dừng/i.test(btn)?'cancel':hold?'hold':/mua vé|đặt vé/i.test(btn)?'open':btn?'other':'unknown';
  out.push({t,ship,seat:isNaN(seat)?null:seat,btn:hold?'Chưa mở bán vé (cảnh báo thời tiết)':btn.slice(0,80),st,from:ends[0]||'',to:ends[1]||''});
 }
 return out.sort((a,b)=>a.t.localeCompare(b.t));
}

module.exports={parseQNDaily,parseTrips,coversQN,parseWarningHtml,htmlToText,parseConditions,parseSea24h,parseWarning,parseNews,decodeEntities};
