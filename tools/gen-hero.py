# 產生首頁主視覺與子頁背景帶的原創圖（光點＋流動的程式碼數字），不使用外部素材
# 用法：python3 tools/gen-hero.py   輸出到 apps/web/public/img/
import math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance

OUT = os.path.join(os.path.dirname(__file__), '..', 'apps', 'web', 'public', 'img')
os.makedirs(OUT, exist_ok=True)
W, H = 1920, 720
MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'


def hexc(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def background(c1, c2, c3):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    t = (x / W * 0.75 + y / H * 0.25)
    a, b, c = (np.array(hexc(k), np.float32) for k in (c1, c2, c3))
    img = np.where(t[..., None] < 0.5, a + (b - a) * (t[..., None] / 0.5), b + (c - b) * ((t[..., None] - 0.5) / 0.5))
    # 右上一團光
    d = np.sqrt((x - W * 0.72) ** 2 + (y - H * 0.35) ** 2) / (W * 0.55)
    img = img + np.clip(1 - d, 0, 1)[..., None] ** 2 * 60
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGB')


def bokeh(base, colors, n, seed, rmin, rmax, blur):
    rnd = random.Random(seed)
    layer = Image.new('RGBA', base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(n):
        # 光點集中在右半邊、沿著一條斜帶
        u = rnd.random()
        cx = W * (0.35 + 0.65 * u) + rnd.gauss(0, 90)
        cy = H * (0.9 - 0.8 * u) + rnd.gauss(0, 110)
        r = rnd.uniform(rmin, rmax)
        col = hexc(rnd.choice(colors))
        a = rnd.randint(60, 170)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col + (a,))
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    return Image.alpha_composite(base.convert('RGBA'), layer)


def code_streams(base, color, seed):
    rnd = random.Random(seed)
    layer = Image.new('RGBA', base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for k in range(9):
        # 一條從右下往右上彎的數字流
        x0 = W * (0.42 + k * 0.06) + rnd.uniform(-30, 30)
        size = rnd.randint(14, 30)
        font = ImageFont.truetype(MONO, size)
        bend = rnd.uniform(0.25, 0.6)
        steps = int(H / (size * 0.95)) + 4
        for i in range(steps):
            t = i / steps
            y = H * (1.05 - t * 1.15)
            x = x0 + math.sin(t * math.pi * bend) * 260 + t * 120
            ch = rnd.choice('01001101010110>_{}#;')
            a = int(40 + 180 * (math.sin(t * math.pi) ** 1.5) * rnd.uniform(0.5, 1))
            d.text((x, y), ch, font=font, fill=hexc(color) + (a,))
    glow = layer.filter(ImageFilter.GaussianBlur(4))
    out = Image.alpha_composite(base, glow)
    return Image.alpha_composite(out, layer)


def make(name, bg, dots, code, seed):
    img = background(*bg)
    img = bokeh(img, dots, 60, seed, 30, 110, 24)       # 遠處大光暈
    img = code_streams(img, code, seed + 1)
    img = bokeh(img, dots, 140, seed + 2, 4, 22, 3)     # 近處小光點
    img = img.convert('RGB')
    img.save(os.path.join(OUT, name + '.webp'), quality=82, method=6)
    img.save(os.path.join(OUT, name + '.jpg'), quality=80, optimize=True, progressive=True)
    return img


s1 = make('hero-1', ('#14112B', '#2A1650', '#0E2742'), ['#C24BFF', '#FF4FD8', '#3EB6D2', '#7B5CFF'], '#7FE3F5', 7)
s2 = make('hero-2', ('#0B1C2C', '#123A52', '#1A2440'), ['#3EB6D2', '#45BFBD', '#5B8CFF', '#B7F0FF'], '#9FF0E0', 21)
s3 = make('hero-3', ('#1E1426', '#3A1838', '#232A33'), ['#DD4B39', '#FF7A59', '#C24BFF', '#FFC2B3'], '#FFD2C2', 33)

# 子頁背景帶：灰階、壓暗（對應原稿子頁上方的黑白照片）
band = ImageEnhance.Brightness(ImageEnhance.Color(s2).enhance(0.0)).enhance(0.55).resize((1920, 520), Image.LANCZOS)
band.save(os.path.join(OUT, 'band.webp'), quality=78, method=6)
band.save(os.path.join(OUT, 'band.jpg'), quality=76, optimize=True, progressive=True)
for f in sorted(os.listdir(OUT)):
    print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')
