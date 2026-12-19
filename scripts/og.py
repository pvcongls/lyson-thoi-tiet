# Vẽ ảnh xem trước khi chia sẻ (Zalo, Facebook, Messenger): site/og.png
import math, glob
from PIL import Image, ImageDraw, ImageFont
W, H = 1200, 630
im = Image.new('RGB', (W, H), (13, 74, 99)); d = ImageDraw.Draw(im)
for k, (col, y0) in enumerate([((22, 98, 128), 470), ((31, 120, 152), 520), ((44, 140, 170), 570)]):
    d.polygon([(x, y0 + 14 * math.sin(x / 70 + k)) for x in range(0, W + 10, 10)] + [(W, H), (0, H)], fill=col)
def font(sz, bold):
    pats = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'] + glob.glob('/usr/share/fonts/**/*.ttf', recursive=True)
    for p in pats:
        try: return ImageFont.truetype(p, sz)
        except Exception: pass
    return ImageFont.load_default()
d.text((70, 80), 'Thời tiết biển Lý Sơn', font=font(80, True), fill='white')
d.text((70, 205), 'Có tàu Sa Kỳ – Lý Sơn không?', font=font(50, True), fill=(255, 214, 102))
d.text((70, 280), 'Gió, sóng, mưa, lịch tàu 14 ngày tới', font=font(42, False), fill='white')
d.text((70, 345), 'Cập nhật tự động 30 phút một lần', font=font(34, False), fill=(215, 232, 238))
d.text((70, 405), 'Thực hiện và tài trợ bởi Đặc sản DORI Lý Sơn', font=font(32, True), fill='white')
im.save('site/og.png')

# Biểu tượng khi đặt trang ra màn hình điện thoại: núi Thới Lới, hải đăng, sóng
def icon(n):
    S = 512; ic = Image.new('RGB', (S, S), (13, 74, 99)); g = ImageDraw.Draw(ic)
    g.ellipse((300, 70, 420, 190), fill=(255, 209, 102))
    g.polygon([(40, 360), (140, 300), (210, 250), (255, 205), (300, 225), (360, 270), (470, 360)], fill=(232, 243, 246))
    g.rectangle((250, 150, 262, 210), fill=(232, 243, 246)); g.polygon([(244, 150), (268, 150), (264, 132), (248, 132)], fill=(255, 209, 102))
    for k, (col, y0) in enumerate([((31, 120, 152), 360), ((44, 140, 170), 410), ((60, 160, 190), 455)]):
        g.polygon([(x, y0 + 12 * math.sin(x / 40 + k)) for x in range(0, S + 8, 8)] + [(S, S), (0, S)], fill=col)
    ic.resize((n, n), Image.LANCZOS).save(f'site/icon-{n}.png')
for n in (180, 192, 512):
    icon(n)
