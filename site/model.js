/* Tính khả năng có tàu Sa Kỳ – Lý Sơn – dùng chung cho trang web và bộ cập nhật tự động.
   Nguyên tắc: GIÓ là tiêu chí chính (quy định: cấm tàu khi gió từ cấp 6); sóng chỉ xét khi quá cao. */
(function(){
const LYSON={lat:15.38,lon:109.12}, SAKY={lat:15.205,lon:108.935};
const MPTS=[{n:'Giữa tuyến',lat:15.30,lon:109.03},{n:'Lý Sơn',lat:15.40,lon:109.20},{n:'Vùng biển QTrị–QNgãi',lat:16.10,lon:108.75}];
const BF=[0.3,1.6,3.4,5.5,8.0,10.8,13.9,17.2,20.8,24.5,28.5,32.7];
const bft=v=>{if(v==null)return null;let i=0;while(i<BF.length&&v>=BF[i])i++;return i};
const lvMs=l=>l<=0?0:BF[Math.min(l,12)-1];
/* Ngưỡng do trang quản trị chỉnh (site/config.json → thresholds) */
let CFGT={daoBe:{hsNo:1.3,windNo:5,hsMaybe:1.0,windMaybe:4}};
function setConfig(c){if(c&&c.thresholds&&c.thresholds.daoBe)CFGT={...CFGT,daoBe:{...CFGT.daoBe,...c.thresholds.daoBe}}}
const DEF_V=[
 {id:'vrsb',n:'Tàu khách',wind:6,gust:9,hs:3.0},
 {id:'hc3',n:'Tàu hàng',wind:6,gust:9,hs:3.5},
 {id:'vrsi',n:'Cano Đảo Bé',wind:6,gust:8,hs:2.0}];
const OFF_BIGWAVE=3.5, OFF_BIGWAVE_CAP=.3, P_MAX=.97;
/* Khung giờ theo lịch tàu: chuyến sáng xuất bến 7h30–8h (xét gió từ 6h đến 10h),
   chuyến chiều muộn nhất 15h, cập bến khoảng 16h (xét gió từ 12h đến 16h) */
const SLOTS=[{n:'Sáng',a:6,b:10},{n:'Chiều',a:12,b:16}], DAY={a:6,b:16};
/* Trọng số mô hình: ECMWF (mô hình Windy hiển thị mặc định) được tin hơn */
const DET=[['ecmwf_ifs',3],['ecmwf_ifs025',1],['icon_global',1],['gfs_global',1],['gem_global',1],['jma_gsm',1],['ukmo_global_deterministic_10km',1]];
const TZ='Asia/Ho_Chi_Minh', DAYS=14;
const tms=t=>new Date(t+':00+07:00').getTime();
const vnToday=(now=Date.now())=>new Date(now+7*36e5).toISOString().slice(0,10);
const phi=z=>{const t=1/(1+.2316419*Math.abs(z)),d=.3989423*Math.exp(-z*z/2),p=d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return z>0?1-p:p};
const qtl=(a,q)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*q,l=Math.floor(i);return s[l]+(s[Math.min(l+1,s.length-1)]-s[l])*(i-l)};

function urls(o={}){
 const host=k=>o.omKey?'https://customer-'+k+'.open-meteo.com':'https://'+k+'.open-meteo.com';
 const base=n=>'&timezone='+encodeURIComponent(TZ)+'&forecast_days='+n+'&wind_speed_unit=ms'+(o.omKey?'&apikey='+encodeURIComponent(o.omKey):'');
 return {
  forecast:host('api')+'/v1/forecast?latitude='+LYSON.lat+','+SAKY.lat+'&longitude='+LYSON.lon+','+SAKY.lon+'&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m&daily=uv_index_max,sunrise,sunset,weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,et0_fao_evapotranspiration,shortwave_radiation_sum'+base(16),
  models:host('api')+'/v1/forecast?latitude=15.30,15.40&longitude=109.03,109.20&hourly=wind_speed_10m,wind_gusts_10m&models='+DET.map(x=>x[0]).join(',')+base(14),
  marine:host('marine-api')+'/v1/marine?latitude='+MPTS.map(p=>p.lat).join(',')+'&longitude='+MPTS.map(p=>p.lon).join(',')+'&hourly=wave_height&models=ecmwf_wam025,ncep_gfswave025,meteofrance_wave'+base(16),
  sea:host('marine-api')+'/v1/marine?latitude=15.37&longitude=109.11&hourly=sea_level_height_msl,sea_surface_temperature'+base(8),
  ensemble:host('ensemble-api')+'/v1/ensemble?latitude=15.30,15.40&longitude=109.03,109.20&hourly=wind_speed_10m,wind_gusts_10m&models=ecmwf_ifs025,gfs025'+base(15)};
}

/* Windy Point Forecast API (khóa trả phí, giữ bí mật trên máy chủ) */
async function windyFetch(key,fetchFn){
 const post=(model,params)=>fetchFn('https://api.windy.com/api/point-forecast/v2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat:15.40,lon:109.20,model,parameters:params,levels:['surface'],key})}).then(r=>{if(!r.ok)throw new Error('Windy '+r.status);return r.json()});
 const [wv,ec]=await Promise.all([post('gfsWave',['waves']),post('ecmwf',['wind','windGust']).catch(()=>post('gfs',['wind','windGust']))]);
 const k=ts=>new Date(ts+7*36e5).toISOString().slice(0,13)+':00';
 const out={wave:{},wind:{},gust:{}};
 (wv.ts||[]).forEach((t,i)=>{const v=wv['waves_height-surface']?.[i];if(v!=null)out.wave[k(t)]=v});
 (ec.ts||[]).forEach((t,i)=>{const u=ec['wind_u-surface']?.[i],v=ec['wind_v-surface']?.[i],g=ec['gust-surface']?.[i];if(u!=null)out.wind[k(t)]=Math.hypot(u,v);if(g!=null)out.gust[k(t)]=g});
 return out;
}

function build(f,m,e,w,dm,sea){
 const F=Array.isArray(f)?f:[f], L=F[0];
 const T=L.hourly.time, N=T.length, idx={};T.forEach((t,i)=>idx[t]=i);
 const arr=()=>Array(N).fill(null);
 /* Sóng: lớn nhất giữa điểm giữa tuyến và phía Đông Lý Sơn */
 const waves={};
 if(m){(Array.isArray(m)?m:[m]).forEach((loc,pi)=>{if(pi>1)return;for(const k in loc.hourly){if(!k.startsWith('wave_height'))continue;const mod=k.slice(12)||'best';const a=loc.hourly[k];if(!a||a.every(v=>v==null))continue;
   loc.hourly.time.forEach((t,j)=>{const i=idx[t];if(i==null||a[j]==null)return;waves[mod]=waves[mod]||arr();waves[mod][i]=Math.max(waves[mod][i]??0,a[j])})}})}
 if(w&&w.wave)for(const t in w.wave){const i=idx[t];if(i==null)continue;waves.windy=waves.windy||arr();waves.windy[i]=w.wave[t]}
 /* Tổ hợp gió: giữ từng kịch bản riêng (lớn nhất của 2 điểm) để tính đúng "trong ngày có lúc đạt cấp 6" */
 const mem=[];
 const E=e?(Array.isArray(e)?e:[e]).filter(x=>x&&x.hourly):[];
 if(E.length){const ks=Object.keys(E[0].hourly).filter(k=>k.startsWith('wind_speed_10m'));
  for(const k of ks){const gk=k.replace('wind_speed_10m','wind_gusts_10m');const s=arr(),g=arr();
   E[0].hourly.time.forEach((t,j)=>{const i=idx[t];if(i==null)return;let a=null,b=null;for(const x of E){const v=x.hourly[k]?.[j],u=x.hourly[gk]?.[j];if(v!=null)a=a==null?v:Math.max(a,v);if(u!=null)b=b==null?u:Math.max(b,u)}s[i]=a;g[i]=b});
   if(s.some(v=>v!=null))mem.push({w:k.includes('ecmwf')?2:1,sc:k.includes('ecmwf')?SCALE.ens_ecmwf:SCALE.ens_gfs,s,g})}}
 /* Mô hình đơn (ECMWF HRES, ICON, GFS...) và Windy */
 const det=[];
 const DM=dm?(Array.isArray(dm)?dm:[dm]).filter(x=>x&&x.hourly):[];
 if(DM.length){for(const [mod,wt] of DET){if(!DM[0].hourly['wind_speed_10m_'+mod])continue;const s=arr(),g=arr();
   DM[0].hourly.time.forEach((t,j)=>{const i=idx[t];if(i==null)return;let a=null,b=null;for(const x of DM){const v=x.hourly['wind_speed_10m_'+mod]?.[j],u=x.hourly['wind_gusts_10m_'+mod]?.[j];if(v!=null)a=Math.max(a??0,v);if(u!=null)b=Math.max(b??0,u)}s[i]=a;g[i]=b});
   if(s.some(v=>v!=null))det.push({mod,w:wt,s,g})}}
 if(w&&w.wind&&Object.keys(w.wind).length){const s=arr(),g=arr();for(const t in w.wind){const i=idx[t];if(i!=null){s[i]=w.wind[t];g[i]=w.gust[t]??null}}det.push({mod:'windy',w:3,s,g})}
 /* Gió đại diện từng giờ (trung vị tổ hợp, hoặc dự báo thường) để vẽ biểu đồ */
 const med=arr(),p90=arr(),gmed=arr(),ec=arr();
 for(let i=0;i<N;i++){const v=mem.map(x=>x.s[i]).filter(x=>x!=null),g=mem.map(x=>x.g[i]).filter(x=>x!=null);
  med[i]=v.length?qtl(v,.5):L.hourly.wind_speed_10m[i];p90[i]=v.length?qtl(v,.9):null;gmed[i]=g.length?qtl(g,.5):L.hourly.wind_gusts_10m[i];
  const h=det.find(x=>x.mod==='ecmwf_ifs')||det[0];ec[i]=h?h.s[i]:null}
 return {T,N,L,S:F[1]||null,waves,mem,det,sea:sea||null,wind:{med,p90,gmed,ec}};
}

/* ===== Nguyên lý xuất tàu, rút ra từ 380 ngày thực tế (12/2025 – 12/2026) =====
   Đối chiếu lịch "Đã xuất cảng" của Ban Quản lý cảng tỉnh Quảng Ngãi với gió, sóng từng giờ cho thấy cảng vụ xét:
   gió buổi sáng (6h–9h), gió buổi chiều (13h–16h), gió đêm trước (17h hôm trước – 5h), độ cao sóng và hướng gió
   (gió mùa Đông Bắc nguy hiểm hơn gió Tây Nam). Hệ số dưới đây là kết quả hồi quy logistic trên dữ liệu đó;
   bộ cập nhật tự chỉnh lại hệ số khi có thêm ngày thực tế (COEF trong latest.json). */
const COEF0={b0:16.167,wM:-0.2274,wA:-0.3288,wP:-0.3068,hs:-3.2909,ne:-3.8938,n:380,from:'2025-12-02',to:'2026-12-16'};
/* Quy đổi tốc độ gió của từng mô hình về cùng thang với dữ liệu đã dùng để rút nguyên lý */
const SCALE={ecmwf_ifs:1,ecmwf_ifs025:.988,icon_global:1.228,gfs_global:.98,gem_global:1,jma_gsm:1,ukmo_global_deterministic_10km:1,ens_ecmwf:.988,ens_gfs:.98,windy:1};
/* Giờ tàu mùa này: Sa Kỳ đi 8h00 và 15h00 (lịch cảng, có thể đổi) */
const WIN={N:[0,5],M:[6,9],D:[10,12],A:[13,16],E:[17,23]};
const sig=z=>1/(1+Math.exp(-z));
/* Hệ số "gió mùa Đông Bắc": 1 khi gió thổi từ hướng Bắc – Bắc Đông Bắc, giảm dần về 0 khi lệch 90 độ */
const neOf=dir=>dir==null?0.6:Math.max(0,Math.cos((dir-345)*Math.PI/180));

function hoursOf(D,date,a,b){return D.T.map((t,i)=>t.slice(0,10)===date&&+t.slice(11,13)>=a&&+t.slice(11,13)<=b?i:-1).filter(i=>i>=0)}
const prevDate=d=>new Date(Date.parse(d+'T00:00:00Z')-864e5).toISOString().slice(0,10);

/* Các kịch bản gió: mỗi thành viên tổ hợp và mỗi mô hình đơn là một kịch bản */
function scenarios(D){
 const out=[];let we=0,wd=0;for(const x of D.mem)we+=x.w;for(const x of D.det)wd+=x.w;
 for(const x of D.mem)out.push({s:x.s,k:x.sc||1,w:(wd?.5:1)*x.w/we,det:false});
 for(const x of D.det)out.push({s:x.s,k:SCALE[x.mod]??1,w:(we?.5:1)*x.w/wd,det:true});
 if(!out.length)out.push({s:D.L.hourly.wind_speed_10m,k:1,w:1,det:true});
 return out;
}
/* Độ cao sóng lớn nhất trong khung giờ: trung vị giữa các mô hình sóng */
function hsMax(D,ix){const v=[];for(const k in D.waves){let m=null;for(const i of ix){const h=D.waves[k][i];if(h!=null)m=Math.max(m??0,h)}if(m!=null)v.push(m)}return v.length?qtl(v,.5):null}
function dirOf(D,ix){const H=D.L.hourly.wind_direction_10m;if(!H)return null;let x=0,y=0,n=0;for(const i of ix){const d=H[i];if(d==null)continue;x+=Math.cos(d*Math.PI/180);y+=Math.sin(d*Math.PI/180);n++}return n?(Math.atan2(y,x)*180/Math.PI+360)%360:null}

/* Tính cho một ngày: khả năng chuyến sáng, chuyến chiều, và ít nhất một chuyến */
function tripDay(D,date,O,now=Date.now(),C=COEF0){
 const ix={};for(const k in WIN)ix[k]=hoursOf(D,date,WIN[k][0],WIN[k][1]);
 if(!ix.M.length&&!ix.A.length)return null;
 const ixE=hoursOf(D,prevDate(date),WIN.E[0],WIN.E[1]);
 const lead=Math.max(0,(tms(date+'T06:00')-now)/864e5);
 const hsM=hsMax(D,ix.M),hsA=hsMax(D,ix.A),hsD=Math.max(hsM??0,hsA??0)||null;
 const neM=neOf(dirOf(D,ix.M)),neA=neOf(dirOf(D,ix.A.length?ix.A:ix.M));
 const mx=(s,ii,k)=>{let m=null;for(const i of ii)if(s[i]!=null)m=Math.max(m??0,s[i]*k);return m};
 let pM=0,pA=0,pY=0,W=0;const ws=[];
 for(const sc of scenarios(D)){
  const wM=mx(sc.s,ix.M,sc.k),wA=mx(sc.s,ix.A,sc.k)??wM,wN=mx(sc.s,ix.N,sc.k),wE=mx(sc.s,ixE,sc.k);
  if(wM==null&&wA==null)continue;
  const m=wM??wA,a=wA??m,pr=Math.max(wN??m,wE??wN??m);
  /* mô hình đơn: cộng thêm sai số dự báo theo số ngày */
  const blur=z=>sc.det?z/Math.sqrt(1+Math.PI*Math.pow(.86*.3*lead,2)/8):z;
  /* không có số liệu sóng (ngày xa): ước theo gió */
  const hs=hsD??(.4+.12*Math.max(m,a));
  const zDay=C.b0+C.wM*m+C.wA*a+C.wP*pr+C.hs*hs+C.ne*Math.max(neM,neA);
  /* Chuyến sáng: gió sáng là chính, gió chiều mạnh lên vẫn khiến cảng vụ dè dặt (tính một nửa) */
  const zM=C.b0+C.wM*m+C.wA*Math.max(m,(m+a)/2)+C.wP*pr+C.hs*(hsM??(.4+.12*m))+C.ne*neM;
  /* Chuyến chiều: nếu sáng gió mạnh thì chiều phải dịu hẳn mới cho chạy lại */
  const zA=C.b0+C.wM*Math.max(a,(m+a)/2)+C.wA*a+C.wP*Math.max(pr,m)+C.hs*(hsA??(.4+.12*a))+C.ne*neA;
  const qM=sig(blur(zM)),qA=sig(blur(zA)),qD=sig(blur(zDay));
  pM+=sc.w*qM;pA+=sc.w*qA;pY+=sc.w*Math.max(qD,qM,qA);W+=sc.w;ws.push([m,a,sc.w]);
 }
 if(!W)return null;
 const r={pM:pM/W,pA:pA/W,pY:pY/W,hsM,hsA,neM,why:[]};
 /* Lý do chính */
 const wq=p=>{const s=ws.slice().sort((x,y)=>Math.max(x[0],x[1])-Math.max(y[0],y[1]));let c=0;for(const [m,a,w] of s){c+=w;if(c>=p*W)return Math.max(m,a)}return 0};
 const wMed=wq(.5);
 if(r.pY<.7){if((hsD??0)>=2)r.why.push('sóng lớn');if(wMed>=9)r.why.push('gió mạnh');if(r.neM>.7&&wMed>=7)r.why.push('gió mùa Đông Bắc');if(!r.why.length)r.why.push('gió');}
 /* Bản tin chính thức và thực tế đo được */
 const o=O&&O.byDate&&O.byDate[date],pA0=r.pA;let capA=false;
 if(o){
  if(o.stop){r.pM=r.pA=r.pY=0;r.why.unshift(o.why||'có lệnh cấm tàu')}
  else if(o.wind!=null&&o.wind>=6){capA=true;r.pM=Math.min(r.pM,.15);r.pA=Math.min(r.pA,.15);r.pY=Math.min(r.pY,.2);r.why.unshift('bản tin chính thức: gió cấp '+o.wind)}
  else if(o.windA!=null&&o.windA>=6){r.pA=Math.min(r.pA,.15);r.pY=Math.min(r.pY,Math.max(r.pM,.2));r.why.unshift('bản tin chính thức: chiều gió cấp '+o.windA)}
  if(!o.stop&&!(o.wind>=6)&&o.hsLow!=null&&o.hsLow>=OFF_BIGWAVE){r.pM=Math.min(r.pM,OFF_BIGWAVE_CAP);r.pA=Math.min(r.pA,OFF_BIGWAVE_CAP);r.pY=Math.min(r.pY,OFF_BIGWAVE_CAP);r.why.unshift('bản tin chính thức: sóng '+o.hsLow+'–'+o.hs+' m')}}
 const ob=O&&O.obs;
 if(ob&&ob.wind!=null&&ob.wind>=6){const t0=tms(date+'T06:00');if(ob.t>=t0-12*36e5&&ob.t<=t0+10*36e5){r.pM=Math.min(r.pM,.1);r.pY=Math.min(r.pY,Math.max(r.pA,.1));r.why.unshift('gió thực đo ở Lý Sơn cấp '+ob.wind)}}
 /* Lịch cảng: chuyến đã xuất cảng là chắc chắn; quá giờ mà chưa xuất cảng là đã nghỉ */
 const tr=O&&O.trips&&O.trips[date];
 if(tr&&tr.sk){const L=tr.sk,h=t=>+t.slice(0,2)+(+t.slice(3,5))/60,nowH=(now-tms(date+'T00:00'))/36e5;
  const mt=L.filter(x=>h(x.t)<=10.5),at=L.filter(x=>h(x.t)>=12.9);
  const goneM=mt.some(x=>x.st==='gone')||L.some(x=>x.st==='gone'&&h(x.t)<12.9),goneA=at.some(x=>x.st==='gone');
  if(goneM){r.pM=1;r.pY=1;r.actualM=true}
  else if(nowH>12.5&&(mt.length||!L.length)){r.pM=0;r.actualM=false}
  /* Sáng tàu đã chạy dù bản tin báo gió cấp 6 (thường là "cấp 5, có lúc cấp 6" cho cả vùng biển):
     bản tin không còn là lý do để hạ chuyến chiều, trừ khi mô hình cho chiều gió mạnh lên rõ */
  if(goneM&&!goneA&&capA){let sm=0,sa=0,sw=0;for(const [m,a,w] of ws){sm+=m*w;sa+=a*w;sw+=w}
   if(sw&&sa/sw<=sm/sw+1.5){r.pA=Math.max(r.pA,Math.min(pA0,.9));r.why=r.why.filter(x=>!/^bản tin chính thức: gió cấp/.test(x));r.why.unshift('sáng tàu vẫn chạy dù bản tin báo gió cấp '+o.wind+', chiều gió không mạnh hơn sáng')}}
  if(goneA){r.pA=1;r.pY=1;r.actualA=true}
  else if(nowH>16.5&&(at.length||!L.length)){r.pA=0;r.actualA=false;if(!goneM)r.pY=0}
  /* Cảng để lịch nhưng chưa mở bán vé vì cảnh báo thời tiết: gần như chắc chắn nghỉ */
  const holdM=mt.length>0&&mt.every(x=>x.st==='hold'),holdA=at.length>0&&at.every(x=>x.st==='hold');
  if(holdM&&!goneM){r.pM=Math.min(r.pM,.1);r.why.unshift('cảng chưa mở bán vé vì cảnh báo thời tiết')}
  if(holdA&&!goneA){r.pA=Math.min(r.pA,.1);if(!holdM)r.why.unshift('cảng chưa mở bán vé chuyến chiều vì cảnh báo thời tiết')}
  if(holdM&&holdA)r.pY=Math.min(r.pY,.1);
  /* Quá giờ chạy mà chưa thấy xuất cảng: chuyến chưa mở bán thì sau 20 phút coi là không chạy;
     chuyến có bán vé mà khả năng thấp thì sau 1,5 giờ coi là không chạy; còn lại chờ đến trưa, chiều như cũ */
  const fM=mt.length?Math.min(...mt.map(x=>h(x.t))):null,fA=at.length?Math.min(...at.map(x=>h(x.t))):null;
  if(!goneM&&r.actualM==null&&fM!=null&&((holdM&&nowH>fM+.33)||(r.pM<.25&&nowH>fM+1.5))){r.pM=0;r.actualM=false}
  if(!goneA&&r.actualA==null&&fA!=null&&((holdA&&nowH>fA+.33)||(r.pA<.25&&nowH>fA+1.5))){r.pA=0;r.actualA=false;if(!goneM)r.pY=Math.min(r.pY,r.pM)}
  /* Lịch cảng trống cả ngày: qua giờ chuyến mà vẫn không có chuyến nào thì coi như nghỉ, không để "chờ cảng báo" */
  if(!L.length){if(nowH>8.5&&r.actualM==null){r.pM=0;r.actualM=false}if(nowH>13&&r.actualA==null){r.pA=0;r.actualA=false;if(!goneM)r.pY=0}}
  if(!L.length&&nowH>6&&nowH<24&&!goneM){r.pM=Math.min(r.pM,.1);r.pA=Math.min(r.pA,.15);r.pY=Math.min(r.pY,.15);r.why.unshift('lịch cảng hôm nay không có chuyến')}
 }
 for(const k of ['pM','pA','pY'])r[k]=Math.min(r[k],r[k]===1?1:P_MAX);
 r.pY=Math.max(r.pY,r.pM,r.pA);
 return r;
}

/* Gió đại diện từng giờ (trung vị có trọng số của mọi kịch bản) để vẽ biểu đồ */
function windHourly(D){
 const sc=scenarios(D);
 return D.T.map((_,i)=>{const pts=[];for(const x of sc){const v=x.s[i];if(v!=null)pts.push([v*x.k,x.w])}
  if(!pts.length)return null;pts.sort((a,b)=>a[0]-b[0]);const tot=pts.reduce((s,x)=>s+x[1],0);let c=0;for(const [v,w] of pts){c+=w;if(c>=tot/2)return v}return pts[pts.length-1][0]});
}
/* Gió đại diện của một ngày: gộp tất cả kịch bản (một nửa trọng số cho tổ hợp, một nửa cho các mô hình đơn) */
function dayWind(D,date,a,b){
 const ix=hoursOf(D,date,a,b);
 const pts=[];for(const sc of scenarios(D)){let m=null;for(const i of ix)if(sc.s[i]!=null)m=Math.max(m??0,sc.s[i]*sc.k);if(m!=null)pts.push([m,sc.w])}
 if(!pts.length)return null;pts.sort((x,y)=>x[0]-y[0]);const tot=pts.reduce((s,x)=>s+x[1],0);
 const q=p=>{let c=0;for(const [v,w] of pts){c+=w;if(c>=p*tot)return v}return pts[pts.length-1][0]};
 return {med:q(.5),lo:q(.15),hi:q(.85)};
}

/* Bảng theo ngày. Ba loại tàu: tàu khách (theo nguyên lý trên), tàu hàng (không hơn tàu khách),
   cano ra Đảo Bé (luôn thấp hơn tàu khách vì tàu nhỏ, vùng biển hở) */
function dayTable(D,V,O,now=Date.now()){
 const td=vnToday(now),C=(O&&O.coef&&O.coef.b0!=null)?O.coef:COEF0;
 const dates=[...new Set(D.T.map(t=>t.slice(0,10)))].filter(d=>d>=td).slice(0,DAYS);
 return dates.map((date,k)=>{
  const r=tripDay(D,date,O,now,C)||{pM:null,pA:null,pY:null,why:[]};
  /* Đảo Bé: cano nhỏ – xét như gió mạnh hơn 1,5 m/s và sóng cao hơn 0,3 m, rồi không vượt 85% tàu khách */
  const rb=tripDay(D,date,{...O,trips:null},now,{...C,b0:C.b0+C.wM*1.5+C.wA*1.5+C.hs*.3})||r;
  const dbF=(own,base)=>base==null?null:Math.min(own??base,base*.85);
  const mk=(v,pm,pa,py,why)=>({v,p:py,why,sl:[{n:'Sáng',p:pm},{n:'Chiều',p:pa}]});
  /* Cano Đảo Bé chạy buổi sáng và về trong ngày: chỉ xét cả ngày chạy hay nghỉ */
  let pdb=dbF(Math.min(rb.pM??1,rb.pY??1),Math.min(r.pM??r.pY,r.pY));
  /* Bến Đảo Bé là bãi ngang, hở hướng Bắc – Đông: sóng ngoài khơi từ 1,3 m hoặc gió cấp 5 thì cano không cập được;
     sóng từ 1,0 m, hoặc gió cấp 4 thổi hướng Bắc – Đông, thì chưa chắc. Xét giờ cano chạy 6h–11h. */
  const dbh=hoursOf(D,date,6,11);let dbWhy=r.why;
  if(pdb!=null&&dbh.length){
   const hsDb=Math.max(0,...dbh.flatMap(i=>Object.keys(D.waves).map(m=>D.waves[m][i])).filter(x=>x!=null));
   const wDb=dayWind(D,date,6,11),lvDb=wDb?bft(wDb.med):null;
   const dirs=dbh.map(i=>D.L.hourly.wind_direction_10m?D.L.hourly.wind_direction_10m[i]:null).filter(x=>x!=null);
   const exp=dirs.length&&dirs.filter(x=>x>=330||x<=120).length/dirs.length>=.5;
   const T=CFGT.daoBe,cap=(hsDb>=T.hsNo||(lvDb??0)>=T.windNo)?.08:(hsDb>=T.hsMaybe||((lvDb??0)>=T.windMaybe&&exp))?.45:1;
   if(cap<1){pdb=Math.min(pdb,cap);dbWhy=[hsDb>=T.hsMaybe?'sóng vào bến Đảo Bé':'gió Bắc – Đông thổi thẳng vào bến Đảo Bé',...r.why.filter(x=>x!=='sóng lớn')]}
  }
  const vs=V.map(v=>v.id==='vrsi'?mk(v,pdb,pdb,pdb,dbWhy)
   :v.id==='hc3'?(()=>{/* Tàu hàng: Lý Sơn vào Sa Kỳ thường chỉ chạy sáng; Sa Kỳ ra Lý Sơn chạy sáng hoặc chiều tùy điều kiện */
    const vao=r.pM==null?null:r.pM*.97,ra=r.pM==null&&r.pA==null?null:Math.max(r.pM??0,r.pA??0)*.97;
    const o=mk(v,vao,ra,ra,r.why);o.cargo=true;o.sl=[{n:'Lý Sơn vào Sa Kỳ (sáng)',p:vao},{n:'Sa Kỳ ra Lý Sơn (sáng hoặc chiều)',p:ra}];return o})()
   :mk(v,r.pM,r.pA,r.pY,r.why));
  const hi=D.T.map((t,i)=>t.slice(0,10)===date?i:-1).filter(i=>i>=0);
  const dhi=hi.filter(i=>{const h=+D.T[i].slice(11,13);return h>=DAY.a&&h<=DAY.b});
  const hs=dhi.flatMap(i=>Object.keys(D.waves).map(m=>D.waves[m][i])).filter(x=>x!=null);
  const dw=dayWind(D,date,DAY.a,DAY.b);
  return {date,k,vs,hi,di:D.L.daily.time.indexOf(date),far:k>=7,actualM:r.actualM,actualA:r.actualA,
   wind:dw&&dw.med,windLo:dw&&dw.lo,windHi:dw&&dw.hi,hs:hs.length?[Math.min(...hs),Math.max(...hs)]:null};
 });
}

/* Biển cho du khách: thủy triều, nhiệt độ nước */
function seaDay(S,date){
 if(!S||!S.hourly)return null;const T=S.hourly.time,h=S.hourly.sea_level_height_msl,t=S.hourly.sea_surface_temperature;
 const ix=T.map((x,i)=>x.slice(0,10)===date?i:-1).filter(i=>i>=0);if(!ix.length)return null;
 const hi=[],lo=[];for(const i of ix){if(i<1||i>=T.length-1||h[i]==null||h[i-1]==null||h[i+1]==null)continue;if(h[i]>=h[i-1]&&h[i]>h[i+1])hi.push(+T[i].slice(11,13));if(h[i]<=h[i-1]&&h[i]<h[i+1])lo.push(+T[i].slice(11,13))}
 const ts=ix.map(i=>t[i]).filter(x=>x!=null);const hv=ix.map(i=>h[i]).filter(x=>x!=null);
 return {hi,lo,sst:ts.length?ts.reduce((a,b)=>a+b,0)/ts.length:null,range:hv.length?Math.max(...hv)-Math.min(...hv):null};
}

/* Chữ cho người dùng */
const WINDWORD=l=>l==null?'':l<=3?'gió nhẹ':l<=4?'gió vừa':l===5?'gió khá mạnh':l===6?'gió mạnh':'gió rất mạnh';
const STATUS=p=>p==null?{k:'n',t:'Chưa rõ'}:p>=.7?{k:'g',t:'CÓ TÀU'}:p>=.4?{k:'w',t:'CHƯA CHẮC'}:{k:'s',t:'TÀU NGHỈ'};
/* Trạng thái của cả ngày dựa trên chuyến sáng, chuyến chiều và khả năng có ít nhất một chuyến */
function dayStatus(r){
 const a=r.sl[0].p,b=r.sl[1].p,y=r.p??Math.max(a??0,b??0);
 if(r.cargo){if(a==null&&b==null)return {k:'n',t:'CHƯA RÕ',s:'chưa rõ',sh:'Chưa rõ'};
  if((a??0)>=.7&&(b??0)>=.7)return {k:'g',t:'CHẠY',s:'chạy',sh:'Chạy'};
  if((b??0)<.3)return {k:'s',t:'NGHỈ',s:'nghỉ',sh:'Nghỉ'};
  if((a??0)<.4&&(b??0)>=.6)return {k:'w',t:'RA ĐẢO ĐƯỢC, VÀO BỜ KHÓ',s:'ra đảo được, vào bờ khó',sh:'Vào bờ khó'};
  return {k:'w',t:'CHƯA CHẮC',s:'chưa chắc',sh:'Chưa chắc'}}
 if(a==null&&b==null)return {k:'n',t:'CHƯA RÕ',s:'chưa rõ',sh:'Chưa rõ'};
 if((a??0)>=.7&&(b??0)>=.7)return {k:'g',t:'CÓ TÀU',s:'có tàu',sh:'Có tàu'};
 if(y<.3)return {k:'s',t:'TÀU NGHỈ',s:'nghỉ',sh:'Tàu nghỉ'};
 /* Luôn nói rõ cả hai chuyến để người xem không phải hỏi lại "còn chuyến kia thì sao?" */
 const W=p=>p==null?'chưa rõ':p>=.7?'có tàu':p>=.4?'chưa chắc':p>=.3?'khó có tàu':'nghỉ',S=p=>p==null?'chưa rõ':p>=.7?'có':p>=.4?'chưa chắc':p>=.3?'khó':'nghỉ';
 if(W(a)===W(b))return {k:'w',t:'CHƯA CHẮC CÓ TÀU',s:'chưa chắc có tàu',sh:'Chưa chắc'};
 const s='sáng '+W(a)+', chiều '+W(b);
 return {k:'w',t:s.toUpperCase(),s,sh:'Sáng '+S(a)+', chiều '+S(b)};
}
const dn=d=>{const x=new Date(d+'T12:00:00Z');return ['Chủ nhật','Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7'][x.getUTCDay()]+' '+x.getUTCDate()+'/'+(x.getUTCMonth()+1)};

function narrative(D,DT,O,src){
 const g=(d,id)=>d.vs.find(x=>x.v.id===id);
 const lines=[];
 if(src&&src.warning&&src.warning.storm&&src.warning.affectsQN)lines.push('Có bão hoặc áp thấp nhiệt đới ảnh hưởng vùng biển Quảng Ngãi. Tàu thuyền không ra khơi.');
 DT.slice(0,2).forEach((d,k)=>{const s=g(d,'vrsb');const st=dayStatus(s);const lv=bft(d.wind);
  let t=(k?'Ngày mai':'Hôm nay')+': '+(st.k==='g'?'tàu khách chạy bình thường':st.k==='s'?'tàu khách nhiều khả năng nghỉ':'tàu khách '+st.s)+'.';
  const r0=s.why&&s.why[0];if(st.k!=='g'&&r0&&r0!=='gió'&&r0!=='sóng')t+=' Lý do: '+r0+'.';
  else if(st.k!=='g'&&r0==='sóng')t+=' Lý do: sóng lớn.';
  if(lv!=null)t+=' Gió mạnh nhất ban ngày khoảng cấp '+lv+'.';
  lines.push(t)});
 const bad=DT.filter(d=>d.k>=1&&g(d,'vrsb').p!=null&&g(d,'vrsb').p<.4);
 if(bad.length){const f=bad[0];const run=[];for(const x of DT){if(x.date<f.date)continue;const q=g(x,'vrsb').p;if(q!=null&&q<.4)run.push(x.date);else break}
  lines.push('Sắp có đợt gió mạnh: '+(run.length>1?'từ '+dn(run[0])+' đến '+dn(run[run.length-1]):dn(f.date))+' tàu nhiều khả năng nghỉ. Nên đi lại, chở hàng trước '+dn(f.date)+'.');}
 return lines;
}

const api={setConfig,windHourly,COEF0,SCALE,WIN,tripDay,seaDay,neOf,sig,narrative,dayStatus,dayWind,STATUS,WINDWORD,dn,OFF_BIGWAVE,P_MAX,LYSON,SAKY,MPTS,BF,bft,lvMs,DEF_V,SLOTS,DAY,DET,TZ,DAYS,tms,vnToday,phi,qtl,urls,windyFetch,build,dayTable};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof globalThis!=='undefined')globalThis.LysonModel=api;
})();
