"""Genera los iconos de la PWA (trofeo dorado sobre fondo oscuro). Uso: python scripts/make-icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
S = 1024  # se dibuja grande y se reduce (antialiasing)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def draw(maskable: bool) -> Image.Image:
    img = Image.new("RGB", (S, S))
    px = img.load()
    c1, c2 = (32, 24, 78), (11, 13, 23)
    for y in range(S):
        for x in range(S):
            px[x, y] = lerp(c1, c2, min(1, ((x + y) / (2 * S)) * 1.3))
    d = ImageDraw.Draw(img)
    k = 0.78 if maskable else 1.0  # zona segura para iconos "maskable"
    cx, cy = S / 2, S / 2

    def P(x, y):
        return (cx + (x - 512) * k, cy + (y - 512) * k)

    gold, gold2 = (245, 196, 81), (255, 159, 67)
    w = int(44 * k)
    # asas
    d.arc([*P(215, 300), *P(405, 520)], 90, 270, fill=gold2, width=w)
    d.arc([*P(619, 300), *P(809, 520)], 270, 90, fill=gold2, width=w)
    # copa
    d.chord([*P(330, 120), *P(694, 640)], 0, 180, fill=gold)
    d.rectangle([*P(330, 250), *P(694, 380)], fill=gold)
    # pie
    d.rectangle([*P(474, 630), *P(550, 740)], fill=gold2)
    d.rounded_rectangle([*P(380, 730), *P(644, 800)], radius=int(18 * k), fill=gold)
    # estrella
    import math
    pts = []
    for i in range(10):
        r = 80 if i % 2 == 0 else 34
        a = -math.pi / 2 + i * math.pi / 5
        pts.append(P(512 + r * math.cos(a), 400 + r * math.sin(a)))
    d.polygon(pts, fill=(32, 24, 78))
    return img


def main():
    OUT.mkdir(exist_ok=True)
    normal, mask = draw(False), draw(True)
    rounded = Image.new("L", (S, S), 0)
    ImageDraw.Draw(rounded).rounded_rectangle([0, 0, S - 1, S - 1], radius=220, fill=255)
    rgba = normal.convert("RGBA")
    rgba.putalpha(rounded)
    for size in (192, 512):
        rgba.resize((size, size), Image.LANCZOS).save(OUT / f"icon-{size}.png")
        mask.resize((size, size), Image.LANCZOS).save(OUT / f"maskable-{size}.png")
    normal.resize((180, 180), Image.LANCZOS).save(OUT / "apple-touch-icon.png")
    print("Iconos creados en", OUT)


if __name__ == "__main__":
    main()
