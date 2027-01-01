/* Cấu hình chung của trang Thời tiết biển Lý Sơn – dùng cho trang chính, trang quản trị và bộ cập nhật tự động.
   Giá trị mặc định ở đây giữ đúng giao diện hiện tại. Trang quản trị lưu phần thay đổi vào site/config.json. */
(function(){
const MODULES=[
 {id:'ngay',name:'14 ngày tới',menu:'14 ngày',icon:'cal'},
 {id:'plan',name:'Lên kế hoạch chuyến đi Lý Sơn',menu:'Lên kế hoạch',icon:'route'},
 {id:'lich',name:'Lịch tàu',menu:'Lịch tàu',icon:'ticket'},
 {id:'gio',name:'Gió 3 ngày tới',menu:'Gió',icon:'wind'},
 {id:'goiy',name:'Gợi ý theo thời tiết',menu:'Gợi ý',icon:'bulb'},
 {id:'nhantin',name:'Nhận tin báo trước khi tàu nghỉ',menu:'Nhận tin',icon:'bell'},
 {id:'ghi',name:'Ghi lại thực tế',menu:'Ghi thực tế',icon:'pen'},
 {id:'kiemchung',name:'Dự báo và thực tế các ngày qua',menu:'Kiểm chứng',icon:'check'},
 {id:'bantin',name:'Bản tin của cơ quan khí tượng',menu:'Bản tin',icon:'news'},
 {id:'bando',name:'Bản đồ gió và sóng',menu:'Bản đồ',icon:'map'},
 {id:'gopy',name:'Góp ý',menu:'Góp ý',icon:'chat'}];
const WIDGETS=[
 {id:'share',name:'Nút "Chia sẻ" trên đầu trang'},
 {id:'reload',name:'Nút "Tải lại" trên đầu trang'},
 {id:'install',name:'Nút "Cài app" (đặt trang ra màn hình chính)'},
 {id:'snap',name:'Nút "Lưu ảnh" trang đang xem'},
 {id:'watermark',name:'Chữ thoitiet.lyson.vn ở góc màn hình'},
 {id:'menu',name:'Thanh mục lục dính trên đầu'},
 {id:'warnbar',name:'Dòng cảnh báo đợt tàu nghỉ sắp tới'},
 {id:'cta',name:'Nút gọi Ban Quản lý cảng khi tàu nghỉ'},
 {id:'telegram',name:'Nút kênh Telegram ở mục Nhận tin'},
 {id:'shareImage',name:'Ảnh dự báo 3 ngày khi chia sẻ'}];
const TABS=[{id:'khach',name:'Du khách'},{id:'nong',name:'Bà con trồng hành tỏi'},{id:'bien',name:'Bà con đi biển'},{id:'hang',name:'Chở hàng'}];
const DEF={
 version:1,
 modules:MODULES.map(m=>({id:m.id,on:true,title:'',menu:m.id==='gio'||m.id==='ghi'||m.id==='kiemchung'||m.id==='bantin'||m.id==='bando'?false:true})),
 widgets:Object.fromEntries(WIDGETS.map(w=>[w.id,true])),
 tabs:Object.fromEntries(TABS.map(t=>[t.id,true])),
 header:{title:'Thời tiết biển Lý Sơn',orgName:'DORI Lý Sơn',orgUrl:'https://dori.com.vn',byline:'thực hiện, gửi tặng bà con và du khách. Thông tin mang tính tham khảo.'},
 seo:{title:'Thời tiết biển Lý Sơn – Có tàu Sa Kỳ – Lý Sơn không?',description:'Hôm nay, ngày mai có tàu Sa Kỳ – Lý Sơn không? Gió, sóng, mưa, lịch tàu, thủy triều 14 ngày tới.'},
 texts:{
  ngayNote:'Số % là khả năng có tàu khách chạy trong ngày. Ngày càng xa, dự báo càng kém chính xác; từ ngày thứ 8 trở đi chỉ nên xem để tham khảo.',
  portAsk:'Hỏi giờ tàu, tình hình cảng',
  schedNote:'Đây là lịch cảng đăng ký bán vé, chưa phải xác nhận tàu chạy. Khi có cảnh báo thời tiết, cảng có thể tạm ngưng bán vé hoặc hủy chuyến sát giờ.',
  daoBeNote:'Mùa gió, cano Đảo Bé thường không bán vé trên mạng. Nếu muốn đi, xin hỏi thêm tại cảng Lý Sơn hoặc nơi lưu trú.',
  subIntro:'Bà con để lại số điện thoại, khi dự báo chuyển sang tàu nghỉ sẽ có tin nhắn báo trước để kịp đổi vé, đổi lịch.',
  subPrivacy:'Số điện thoại và email chỉ DORI dùng để báo tin thời tiết, không công khai.',
  repIntro:'Nếu bà con đang ở cảng, trên tàu hay trên đảo, xin ghi lại giúp tình hình thực tế. Chỉ cần chọn vài ô, người đi sau sẽ biết trước.',
  repPrivacy:'Họ tên và số điện thoại chỉ DORI xem, không hiện trên trang.',
  gopyAsk:'Bà con muốn trang có thêm gì, hoặc thấy chỗ nào chưa đúng?',
  seaRule:'Khi có lệnh cấm biển, làm theo thông báo của Bộ đội Biên phòng và chính quyền địa phương.'},
 footer:{title:'Thời tiết biển Lý Sơn',disclaimerLabel:'Miễn trừ trách nhiệm.',
  disclaimer:'Thông tin trên trang được tổng hợp tự động từ các nguồn công khai và mô hình dự báo, chỉ mang tính tham khảo, có thể sai lệch hoặc chậm cập nhật. Trang không phải cơ quan dự báo khí tượng thủy văn hay cơ quan quản lý cảng. Bản tin chính thức là của cơ quan khí tượng thủy văn; việc cho tàu chạy hay nghỉ do Cảng vụ Hàng hải và Ban Quản lý cảng tỉnh Quảng Ngãi quyết định. Người sử dụng tự cân nhắc khi ra quyết định; người thực hiện trang không chịu trách nhiệm về thiệt hại phát sinh từ việc sử dụng thông tin trên trang.',
  sources:'Số liệu: Trung tâm Dự báo khí tượng thủy văn quốc gia, Đài Khí tượng thủy văn Quảng Ngãi, Ban Quản lý cảng tỉnh Quảng Ngãi, các mô hình thời tiết ECMWF, GFS, ICON, GEM, JMA, UKMO (qua Open-Meteo). Bản đồ gió, sóng của Windy.',
  contact:'thực hiện và cập nhật. Nếu thấy thông tin chưa đúng, rất mong bà con góp ý qua số:'},
 contacts:{phone:'0766 722 788',portName:'Ban Quản lý cảng',portTel:'1900 571 586'},
 notice:{text:'',kind:'info',until:'',link:'',linkText:''},
 style:{theme:'auto',font:'be',fontSize:17,radius:16,primary:'#0d4a63',header1:'#0b3f56',header2:'#0d4a63',header3:'#145e7a',nav:'#0b3f56',accent:'#ffd166',go:'#11795f',warn:'#b86f00',stop:'#cc3520'},
 thresholds:{
  daoBe:{hsNo:1.3,windNo:5,hsMaybe:1.0,windMaybe:4},
  boat:{noWind:6,noWave:2.5,nearWind:5,nearWave:2.0},
  swim:{roughWave:1.5,roughWind:5,okWave:1.0,okWind:3},
  farm:{drainRain:40,sprayWind:4}},
 crop:{toi:[2,3],hanh:[1,6,7],plant:[9,10,11],stage:{1:'tỏi đang lớn, hành Tết vào thu hoạch',2:'vào vụ thu hoạch tỏi',3:'thu hoạch và phơi tỏi',4:'xong vụ tỏi, làm đất xuống giống hành',5:'hành đang lớn, cần chủ động nước tưới',6:'vụ thu hoạch hành',7:'thu hoạch hành, nắng nóng cần giữ ẩm cho ruộng',8:'nghỉ đất, chuẩn bị cát, phân cho vụ tỏi',9:'làm đất, xuống giống tỏi',10:'xuống giống tỏi, mùa mưa bão cần giữ bờ, thoát nước',11:'tỏi mới xuống giống, cần thoát nước tốt khi mưa lớn',12:'tỏi đang lớn: bón thúc, giữ ẩm vừa phải, phòng nấm khi mưa kéo dài'}},
 integrations:{
  form:{action:'https://docs.google.com/forms/d/e/1FAIpQLScGggmcD120dboe8LwW7INRooA34EukcSXdaYSwJhYhGPXoIA/formResponse',entry:'entry.1280173476',name:'entry.1162918209',phone:'entry.1560565741',gopy:'entry.1984426420'},
  telegramUrl:'',
  windy:{overlay:'wind',zoom:8,product:'ecmwf'},
  sheetUrl:'https://docs.google.com/spreadsheets/d/1vlkD7HKY6Wsxb8STARcXc811hrk2L6PhWs0S8IzXs8w/edit',
  formEditUrl:'https://docs.google.com/forms/d/1kefJu0ZMedYMRnAjVAxkgDez18WsinEqqB-anfqKJm4/edit'}};

const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
/* Gộp cấu hình đã lưu lên mặc định: thiếu thì lấy mặc định, sai kiểu thì bỏ qua */
function merge(base,over){
 if(over===undefined||over===null)return JSON.parse(JSON.stringify(base));
 if(Array.isArray(base))return Array.isArray(over)?JSON.parse(JSON.stringify(over)):JSON.parse(JSON.stringify(base));
 if(isObj(base)){const o={};for(const k of Object.keys(base))o[k]=merge(base[k],isObj(over)?over[k]:undefined);return o}
 if(typeof base==='number'){const n=Number(over);return isFinite(n)?n:base}
 if(typeof base==='boolean')return typeof over==='boolean'?over:base;
 return typeof over==='string'?over:base;
}
/* Danh sách mục: giữ thứ tự đã lưu, thêm mục mới (nếu có) vào cuối, bỏ mục không còn */
function normModules(list){
 const known=new Map(MODULES.map(m=>[m.id,m]));const seen=new Set();const out=[];
 for(const m of Array.isArray(list)?list:[]){if(!m||!known.has(m.id)||seen.has(m.id))continue;seen.add(m.id);const d=DEF.modules.find(x=>x.id===m.id);out.push({id:m.id,on:m.on!==false,title:typeof m.title==='string'?m.title:'',menu:typeof m.menu==='boolean'?m.menu:d.menu})}
 for(const d of DEF.modules)if(!seen.has(d.id))out.push({...d});return out;
}
function resolve(saved){const c=merge(DEF,saved||{});c.modules=normModules(saved&&saved.modules);
 for(const k of ['toi','hanh','plant'])c.crop[k]=(c.crop[k]||[]).map(Number).filter(x=>x>=1&&x<=12);return c}
/* Kiểm tra trước khi lưu: trả về danh sách lỗi bằng tiếng Việt */
function validate(c){const e=[];const col=/^#[0-9a-f]{6}$/i;
 for(const k of ['primary','header1','header2','header3','nav','accent','go','warn','stop'])if(!col.test(c.style[k]))e.push('Màu "'+k+'" phải có dạng #RRGGBB.');
 if(c.style.fontSize<14||c.style.fontSize>22)e.push('Cỡ chữ nên từ 14 đến 22.');
 if(c.style.radius<0||c.style.radius>30)e.push('Bo góc nên từ 0 đến 30.');
 const tel=/^[0-9 .+()-]{6,20}$/;if(!tel.test(c.contacts.phone))e.push('Số điện thoại liên hệ chưa đúng.');if(!tel.test(c.contacts.portTel))e.push('Số tổng đài cảng chưa đúng.');
 const url=u=>!u||/^https:\/\/[^\s<>"]+$/.test(u);
 for(const [n,u] of [['Trang của đơn vị',c.header.orgUrl],['Liên kết thông báo',c.notice.link],['Kênh Telegram',c.integrations.telegramUrl],['Biểu mẫu Google',c.integrations.form.action],['Google Trang tính',c.integrations.sheetUrl]])if(!url(u))e.push(n+': liên kết phải bắt đầu bằng https://');
 if(c.notice.until&&!/^\d{4}-\d{2}-\d{2}$/.test(c.notice.until))e.push('Ngày tắt thông báo phải có dạng NĂM-THÁNG-NGÀY.');
 const t=c.thresholds;if(!(t.daoBe.hsMaybe<=t.daoBe.hsNo))e.push('Đảo Bé: sóng "chưa chắc" phải nhỏ hơn sóng "nghỉ".');if(!(t.daoBe.windMaybe<=t.daoBe.windNo))e.push('Đảo Bé: gió "chưa chắc" phải nhỏ hơn gió "nghỉ".');
 if(!(t.boat.nearWind<=t.boat.noWind&&t.boat.nearWave<=t.boat.noWave))e.push('Thuyền nhỏ: mức "đi gần bờ" phải thấp hơn mức "không ra khơi".');
 if(!(t.swim.okWave<=t.swim.roughWave&&t.swim.okWind<=t.swim.roughWind))e.push('Tắm biển: mức "tắm được" phải thấp hơn mức "biển động".');
 for(let m=1;m<=12;m++)if(!String(c.crop.stage[m]||'').trim())e.push('Mùa vụ tháng '+m+' chưa có nội dung.');
 if(!c.modules.some(m=>m.on))e.push('Phải bật ít nhất một mục.');
 if(JSON.stringify(c).length>60000)e.push('Cấu hình quá dài.');
 return e;
}
/* Chỉ lưu phần khác mặc định để tệp gọn, dễ xem lịch sử */
function diff(c,b=DEF){if(Array.isArray(b)||!isObj(b))return JSON.stringify(c)===JSON.stringify(b)?undefined:c;
 const o={};for(const k of Object.keys(c)){const d=diff(c[k],b[k]);if(d!==undefined)o[k]=d}return Object.keys(o).length?o:undefined}
const api={DEF,MODULES,WIDGETS,TABS,merge,resolve,validate,diff};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof globalThis!=='undefined')globalThis.LysonCfg=api;
})();
