const assert=require('assert');const P=require('../scripts/parse.js');
// 1. Trang 24h (mẫu theo cấu trúc thật: mục danh sách, xuống dòng bằng <br>)
const h24=`<h2>Dự báo thời tiết biển - Đêm 15 và ngày 16/12/2026</h2><ul>
<li><img src="BVBB.jpg"><a href="#">Bắc Vịnh Bắc Bộ</a><br>Có mưa.<br>Gió đông bắc cấp 6, giật cấp 8. Sóng cao 2,0 - 3,0m.</li>
<li><img src="QTQN-DDB-Y.jpg"><a href="#">Nam Quảng Trị đến Quảng Ngãi</a><br>Có mưa rào và dông rải rác. Trong mưa dông có khả năng xảy ra lốc xoáy.<br>Tầm nhìn xa : Trên 10km, giảm xuống 4-10km trong mưa.<br>Gió đông bắc đến đông cấp 4-5. Sóng cao 2,0 - 3,0m, trong mưa dông có khả năng cao trên 3,0m.</li>
<li><a href="#">Gia Lai đến Khánh Hòa</a><br>Gió cấp 7, giật cấp 9. Sóng cao 4,0-5,0m.</li></ul>`;
const a=P.parseSea24h(h24);console.log('24h',a);
assert.equal(a.date,'2026-12-16');assert.equal(a.wind,5);assert.equal(a.gust,null);assert.equal(a.hs,3.0);assert.equal(a.hsLow,2.0);
// entity-encoded variant
const a2=P.parseSea24h(h24.replace(/ả/g,'&#7843;').replace(/ /g,'&nbsp;'));assert.equal(a2.wind,5);
// 2. PDF cảnh báo (văn bản pdf rời rạc như thật)
const w1=`Thời điểm dự báo Vùng biển ảnh hưởng Gió mạnh Độ cao sóng
Bắc Biển Đông (bao \n\ngồm đặc khu Hoàng \n\nSa) \n\nCấp 6-7, giật cấp 8-9. \n\nBiển động mạnh. \n\nĐông \n\nBắc \n4,0-6,0 Đông Bắc \n\nTừ Nam Quảng Trị \n\nđến Quảng Ngãi và\n\nVịnh Bắc Bộ, vùng \n\nbiển từ Đồng Tháp \n\nđến Cà Mau \n\nCấp 5, có lúc cấp 6, \n\ngiật cấp 7. Biển động. \n\nĐông \n\nBắc \n2,0-4,0 Đông Bắc \n\n Hình 1. Bản đồ dự báo gió mạnh
4. Cấp độ rủi ro thiên tai trên biển: cấp 2.`;
const b=P.parseWarning(w1,'x');console.log('warn1',b);
assert.equal(b.wind,6);assert.equal(b.gust,7);assert.equal(b.hs,4.0);assert.equal(b.risk,2);
const w2=`Ở trạm Lý Sơn (Quảng Ngãi) đã có gió mạnh cấp 8, giật cấp 10; trạm Cồn Cỏ cấp 6, giật cấp 7.
Vùng biển từ Nam Quảng Trị đến Quảng Ngãi có gió Đông Bắc mạnh cấp 5, có lúc cấp 6, giật cấp 7-8, biển động, sóng biển cao 2,0-3,0m. 4. Cấp độ rủi ro`;
const c=P.parseWarning(w2,'y');console.log('warn2',c);
assert.deepEqual(c.obsLySon,{wind:8,gust:10});assert.equal(c.wind,6);assert.equal(c.gust,8);assert.equal(c.hs,3.0);
// 3. Tin báo
const now=Date.parse('2026-12-16T03:00:00Z');
const rss=`<rss><channel><item><title>Tạm dừng hoạt động tuyến Sa Kỳ - Lý Sơn do biển động - Báo Quảng Ngãi</title><link>https://a</link><pubDate>Wed, 16 Dec 2026 01:00:00 GMT</pubDate></item>
<item><title>Tuyến Sa Kỳ - Lý Sơn hoạt động trở lại</title><link>https://b</link><pubDate>Tue, 15 Dec 2026 01:00:00 GMT</pubDate></item></channel></rss>`;
const n=P.parseNews(rss,now);console.log('news',n.stop);assert.equal(n.stop,true);
const n2=P.parseNews(rss.replace('16 Dec 2026 01','14 Dec 2026 01'),now);assert.equal(n2.stop,false);
console.log('ALL OK');
// 4. Vùng biển có bao gồm Quảng Ngãi
for(const [z,v] of [['Từ Nam Quảng Trị đến Quảng Ngãi',true],['Từ Khánh Hoà đến Tp. Hồ Chí Minh, phía Tây khu vực Nam Biển Đông',false],['Từ Nam Quảng Trị đến Khánh Hòa (bao gồm đặc khu Lý Sơn, đảo Cù Lao Chàm)',true],['vùng biển từ Đà Nẵng đến Khánh Hòa',true],['Vịnh Bắc Bộ',false],['Khu vực Bắc Biển Đông (bao gồm đặc khu Hoàng Sa)',false],['vùng biển từ Gia Lai đến Khánh Hòa',false]])assert.equal(P.coversQN(z),v,z);
// 5. Trang tin gió mạnh thật (nchmf 16/12/2026 10h) – Quảng Ngãi không bị ảnh hưởng
const real=`<div>TIN DỰ BÁO GIÓ MẠNH, SÓNG LỚN VÀ MƯA DÔNG TRÊN BIỂN<br>📍 Diễn biến:<br>🔹 Hiện trạng đã qua:<br>Vịnh Bắc Bộ có mưa rào và dông rải rác. Ở trạm Huyền Trân có gió Đông Bắc mạnh cấp 6; vùng biển phía Đông Bắc khu vực Bắc Biển Đông có gió Đông Bắc mạnh cấp 6, có lúc cấp 7.<br>🔹 Dự báo diễn biến gió mạnh, sóng lớn trong 24 giờ tới:<br>- Ngày và đêm 16/12: <br>+ Khu vực Bắc Biển Đông (bao gồm đặc khu Hoàng Sa): cấp 6, phía Bắc ngày có lúc cấp 7, giật cấp 8-9; biển động mạnh; sóng biển cao từ 2,0-4,0m; hướng Đông Bắc.<br>+ Vịnh Bắc Bộ: cấp 6, giật cấp 7-8; biển động; sóng biển cao từ 2,0-4,0m; hướng Đông Bắc.<br>+ Từ Khánh Hoà đến Tp. Hồ Chí Minh, phía Tây khu vực Nam Biển Đông (bao gồm phía Tây đặc khu Trường Sa):Cấp 5, có lúc cấp 6, giật cấp 7-8; biển động; hướng Đông Bắc.<br>Ngoài ra: ngày và đêm 16/12, vịnh Bắc Bộ có mưa rào và dông rải rác. Trong mưa dông có khả năng xảy ra lốc xoáy, gió giật mạnh, sóng biển cao trên 2,0m.<br>📍 Cảnh báo: ngày và đêm 17/12, vùng biển phía Bắc khu vực Bắc Biển Đông có gió Đông Bắc mạnh cấp 6, giật cấp 7-8, sóng biển cao từ 2,0-4,0m; biển động.<br>📍 Cấp độ rủi ro thiên tai: Cấp 2.<br>📍 Tin phát lúc: 10h00 ngày 16/12.<br>📍 Tin phát tiếp theo lúc: 16h00 ngày 16/12.</div>`;
const r=P.parseWarningHtml(real,2026);console.log('real warn',r.issued,r.affectsQN,r.byDate,r.risk);
assert.equal(r.affectsQN,false);assert.equal(r.issued,'2026-12-16T03:00:00.000Z');assert.equal(r.risk,2);
// 6. Cùng mẫu nhưng có vùng Quảng Ngãi + trạm Lý Sơn
const r2=P.parseWarningHtml(real.replace('+ Vịnh Bắc Bộ:','+ Từ Nam Quảng Trị đến Quảng Ngãi (bao gồm đặc khu Lý Sơn): cấp 6, có lúc cấp 7, giật cấp 8-9; biển động mạnh; sóng biển cao từ 3,0-5,0m.<br>+ Vịnh Bắc Bộ:').replace('Ở trạm Huyền Trân','Ở trạm Lý Sơn có gió mạnh cấp 6, giật cấp 8; trạm Huyền Trân'),2026);
console.log('qn warn',r2.byDate,r2.obsLySon);assert.deepEqual(r2.byDate['2026-12-16'],{wind:7,gust:9,hs:5,hsLow:3});assert.deepEqual({wind:r2.obsLySon.wind,gust:r2.obsLySon.gust},{wind:6,gust:8});
// 7. Bản tin biển 24h THẬT (HTML lấy từ nchmf ngày 16/12/2026)
const real24=`<h3>Dự báo thời tiết biển - Ngày và đêm 16/12/2026</h3><li><div class="text-weather-location fix-weather-location"><a href="#">Nam Quảng Trị đến Quảng Ngãi</a><p>
  Có mưa rào và dông rải rác. Trong mưa dông có khả năng xảy ra lốc xoáy.
  <br>
  Tầm nhìn xa : Trên 10km, giảm xuống 4-10km trong mưa.<br>
  Gió đông bắc đến đông cấp 4-5. Sóng cao 2,0 - 3,0m, trong mưa dông có khả năng cao trên 3,0m. 
</p></div></li><li><a href="#">Gia Lai đến Khánh Hòa</a><p>Gió cấp 6</p></li>`;
const a3=P.parseSea24h(real24);console.log('real24',a3.date,a3.wind,a3.hs,a3.hsLow);assert.equal(a3.date,'2026-12-16');assert.equal(a3.wind,5);assert.equal(a3.hs,3);
// 8. Tin địa phương trên báo
const rss2=`<rss><item><title>Quảng Ngãi mưa to đến rất to, vùng biển Lý Sơn gió mạnh cấp 6–7, giật cấp 8 - Báo Quảng Ngãi</title><link>x</link><pubDate>${new Date(now-3600e3).toUTCString()}</pubDate></item></rss>`;
const n3=P.parseNews(rss2,now);console.log('local',n3.local&&[n3.local.wind,n3.local.gust]);assert.equal(n3.local.wind,7);assert.equal(n3.stop,false);
console.log('ALL OK 2');
// Lịch tàu cảng Sa Kỳ (mẫu thật 17/12/2026)
{const card=(t,ship,seat,btn)=>`<div class="trip-card" style="color: "> <div class="trip-header"> <div class="trip-route"> <div class="trip-time"> <span class="time-info">${t}</span> <span class="route-time hidden-md hidden-lg"> ${ship} <div class="price">180.000đ</div> </span> </div> <div class="trip-info-logo hidden-xs hidden-sm"> ${ship} <div class="price" style="font-size: 20px">180.000đ</div> </div> </div> <div style="width: 20%;" class="fr note text-right hidden-xs hidden-sm">Vé tàu còn <strong>${seat}</strong> ghế trống</div> <div class="trip-footer"> <div class="div-choose" id="triprow_43554"><a class="btn btn-default" href="javascript:void(0);">${btn}</a></div> </div> </div>`;
 const tr=P.parseTrips(card('15:00','Super Biển Đông',111,'Mua vé tàu')+card('08:00','An Vĩnh Express 01',91,'Đã xuất cảng'));
 assert.equal(tr.length,2);assert.deepEqual(tr[0],{t:'08:00',ship:'An Vĩnh Express 01',seat:91,btn:'Đã xuất cảng',st:'gone',from:'',to:''});assert.equal(tr[1].st,'open');
 assert.deepEqual(P.parseTrips('Hiện chưa có chuyến tàu đăng ký khai thác'),[]);console.log('trips OK');}
/* Tin gió mạnh dạng đoạn văn (21/12/2026): "Từ Nam Quảng Trị đến Cà Mau …" phải tính cả Quảng Ngãi */
{const h='<div>TIN DỰ BÁO GIÓ MẠNH, SÓNG LỚN VÀ MƯA DÔNG TRÊN BIỂN</div><p>📍 1. Hiện trạng đã qua</p><p>Đặc khu Lý Sơn có gió Đông Bắc mạnh cấp 6, có lúc cấp 7, giật cấp 8. Trạm Huyền Trân có gió Đông Bắc mạnh cấp 6.</p><p>📍 2. Dự báo diễn biến trong 24 giờ tới</p><p>Trong ngày và đêm 21/12:</p><p>Vịnh Bắc Bộ: Gió Đông Bắc cấp 5, giật cấp 7–8; biển động. Sóng biển cao 1,5–3,0m.</p><p>Từ Nam Quảng Trị đến Cà Mau , khu vực Giữa Biển Đông (bao gồm đặc khu Trường Sa): Gió Đông Bắc cấp 6, có lúc cấp 7, giật cấp 8–9; biển động mạnh. Sóng biển cao 3,0–5,0m.</p><p>Tin phát lúc: 10h00 ngày 21/12</p>';
 const r=P.parseWarningHtml(h,2026);assert.equal(r.affectsQN,true);assert.deepEqual(r.byDate['2026-12-21'],{wind:7,gust:9,hs:null,hsLow:null});assert.equal(r.byDate['2026-12-22'],undefined);
 assert.equal(r.obsLySon.wind,7);assert.equal(r.obsLySon.gust,8);console.log('paragraph warn OK');}
/* Bản tin biển 24h "Đêm 21 và ngày 22": "đêm có lúc cấp 7" không tính vào ban ngày 22 */
{const h='<p>DỰ BÁO THỜI TIẾT BIỂN - ĐÊM 21 VÀ NGÀY 22/12/2026</p><p>NAM QUẢNG TRỊ ĐẾN QUẢNG NGÃI</p><p>Có mưa rào và dông rải rác.</p><p>Gió đông bắc cấp 5. Riêng phía Nam cấp 6, đêm có lúc cấp 7, giật cấp 8-9, biển động mạnh. Sóng cao 2,0 - 4,0m, trong mưa dông có khả năng cao trên 4,0m</p>';
 const r=P.parseSea24h(h);assert.equal(r.date,'2026-12-22');assert.equal(r.wind,6);assert.equal(r.nightWind,7);assert.equal(r.gust,9);assert.equal(r.hs,4);console.log('sea24h night OK');}
/* Đài KTTV Quảng Ngãi: "đêm cấp 6, có lúc cấp 7, giật cấp 8; ngày cấp 6, giật cấp 7" */
{const r=P.parseQNDaily('<p>Đặc khu Lý Sơn: Nhiều mây. Nhiệt độ thấp nhất 22°C, cao nhất 25°C; gió đông bắc đêm cấp 6, có lúc cấp 7, giật cấp 8; ngày cấp 6, giật cấp 7; độ ẩm thấp nhất 83–88%.</p>','Thời tiết ngày 21/12: x',2026);
 assert.equal(r.wind,6);assert.equal(r.gust,7);assert.equal(r.nightWind,7);assert.equal(r.nightGust,8);console.log('qn daily OK');}
/* Chuyến chưa mở bán vì cảnh báo thời tiết (26/12/2026), có điểm đi, điểm đến */
{const h='<div class="trip-card" x><span class="time-info">08:00</span><div class="route-two"><div class="route-one">Sa Kỳ</div><div class="route-one text-right">Lý Sơn</div></div><div class="trip-info-logo hidden-xs hidden-sm"> Super Biển Đông <div class="price">180.000đ</div></div>Vé tàu còn <strong>139</strong> ghế trống<div class="div-choose" id="t"><div class="btn" onclick="alert(\'THÔNG BÁO Do có cảnh báo thời tiết, chuyến tàu này chưa mở bán vé trước.\');">Mua vé tàu</div></div></div>';
 const r=P.parseTrips(h)[0];assert.equal(r.st,'hold');assert.equal(r.from,'Sa Kỳ');assert.equal(r.to,'Lý Sơn');console.log('hold OK');}
