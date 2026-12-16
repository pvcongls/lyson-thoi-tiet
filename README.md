# Thời tiết biển Lý Sơn – hệ thống tự động

Trang web dự báo khả năng xuất tàu Sa Kỳ – Lý Sơn, mưa gió trên đảo, gợi ý nông nghiệp, logistics, du lịch. Toàn bộ chạy tự động, không cần nhập tay.

## Hệ thống làm gì (30 phút một lần)

| Bước | Nguồn | Ghi chú |
|---|---|---|
| Gió tổ hợp | Open-Meteo: ECMWF IFS 51 thành viên + GFS | Xác suất gió dưới ngưỡng |
| Sóng | Open-Meteo Marine: ECMWF WAM, GFS-Wave, Météo-France | Giữa tuyến + Đông Lý Sơn + vùng QTrị–QNgãi |
| Windy (tùy chọn) | Windy Point Forecast API (gfsWave, gfs) | Cần khóa Professional 990 €/năm |
| Bản tin biển 24h | nchmf.gov.vn – vùng Nam Quảng Trị đến Quảng Ngãi | Gió, giật, sóng |
| Tin gió mạnh sóng lớn | Trang tin nchmf (tìm từ trang chủ), dự phòng bằng PDF kttv.gov.vn | 04h, 10h, 16h; kèm gió thực đo trạm Lý Sơn |
| Đài KTTV Quảng Ngãi | Tin dự báo biển Quảng Ngãi / Lý Sơn đăng trên báo (Google News) | Nguồn mà quy định của tỉnh viện dẫn |
| Tình trạng tuyến | Tin báo chí (Google News) về tạm dừng / hoạt động trở lại | Có tin dừng ⇒ xác suất hôm nay = 0 |

Kết quả: `site/data/latest.json` → trang web; `state/history.json` → bảng kiểm chứng; cảnh báo Telegram khi xác suất đổi mức (đi / không chắc / dừng), khi có tin dừng hoặc chạy lại, và bản tin 5h sáng, 17h chiều.

## Cài đặt (một lần, khoảng 15 phút)

1. Tạo tài khoản GitHub (miễn phí), tạo kho mới, ví dụ `lyson-thoi-tiet`, để **Public** (GitHub Pages miễn phí cần kho công khai).
2. Tải toàn bộ thư mục này lên kho (nút *Add file → Upload files*, kéo cả thư mục, gồm cả `.github`).
3. Vào **Settings → Pages → Source: GitHub Actions**.
4. Vào **Actions**, bấm *Enable* nếu được hỏi, chọn "Cập nhật thời tiết Lý Sơn" → *Run workflow*. Sau 2–3 phút trang chạy tại `https://<tên-tài-khoản>.github.io/lyson-thoi-tiet/`.
5. (Tùy chọn) **Settings → Secrets and variables → Actions**:
   - Secrets: `WINDY_KEY` (khóa Windy API), `OM_KEY` (khóa Open-Meteo thương mại), `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID`.
   - Variables: `SITE_URL` = địa chỉ trang, để tin Telegram có đường link.
6. (Tùy chọn) Tên miền riêng, ví dụ `thoitiet.dori.com.vn`: thêm bản ghi CNAME trỏ về `<tên-tài-khoản>.github.io`, rồi nhập tên miền ở Settings → Pages.

### Tạo bot Telegram
Nhắn `@BotFather` → `/newbot` → lấy token. Thêm bot vào nhóm nhận tin, nhắn một tin bất kỳ, mở `https://api.telegram.org/bot<TOKEN>/getUpdates` để lấy `chat.id`.

## Ngưỡng dừng tàu

Sửa trong `site/model.js` (mảng `DEF_V`). Người xem cũng chỉnh được trên trang, nhưng chỉ áp dụng cho máy của họ. Ngưỡng hiện là tạm, ghi rõ căn cứ, chờ văn bản chính thức của Quảng Ngãi và cấp đăng kiểm từng tàu.

Quy tắc đối chiếu (hàm `hourProb` trong `site/model.js`), theo quy định đang áp dụng ở Quảng Ngãi:
- Bản tin chính thức (nchmf, Đài KTTV Quảng Ngãi) có gió **từ cấp 6** ở vùng biển Quảng Ngãi ⇒ xác suất tối đa 5% (Sở Xây dựng: cấm tàu khách khi gió cấp 6 trở lên; Cảng vụ Hàng hải: không cho rời cảng khi gió trên cấp 5; UBND tỉnh: cấm khi vùng biển có gió mạnh từ cấp 6).
- Dưới cấp 6 tàu gần như luôn được xuất bến. Chỉ hạ xác suất trong trường hợp đặc biệt: bản tin có sóng từ 3,5 m trở lên (`OFF_BIGWAVE`, tối đa 30%), mô hình cho sóng trên tuyến vượt ngưỡng của từng loại tàu, hoặc bão/áp thấp nhiệt đới gần.
- Bão / áp thấp nhiệt đới ảnh hưởng vùng biển Quảng Ngãi, hoặc báo chí đưa tin tạm dừng tuyến ⇒ 0%.
- Trạm Lý Sơn đo được gió từ cấp 6 ⇒ tối đa 5% trong 6 giờ.
- Sóng trong bản tin là của cả vùng (gồm ngoài khơi) nên chỉ hiển thị; sóng trên tuyến lấy từ 3 mô hình sóng.

Sau 2–4 tuần, xem bảng "Kiểm chứng dự báo" trên trang để chỉnh ngưỡng sóng, giật và `OFF_BIGWAVE` cho sát thực tế.

## Kiểm thử
`npm ci && npm test` kiểm tra bộ đọc bản tin bằng văn bản mẫu theo đúng cấu trúc bản tin thật.

## Giới hạn
- Open-Meteo miễn phí chỉ cho mục đích phi thương mại; dùng kinh doanh nên mua gói và đặt `OM_KEY`.
- Lịch chạy của GitHub có thể trễ 5–15 phút lúc đông.
- Nếu nchmf/kttv đổi cấu trúc trang, phần bản tin chính thức sẽ báo lỗi ở dòng trạng thái; phần mô hình vẫn chạy.
- Tình trạng tuyến lấy từ báo chí nên có thể chậm vài giờ so với thông báo tại cảng.
