"""Genera los iconos de la PWA (un cromo con un trofeo). Uso: python scripts/make-icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
S = 1024  # se dibuja grande y se reduce (antialiasing)


AMARILLO, AZUL, TINTA, BLANCO = (255, 207, 26), (39, 67, 227), (23, 27, 82), (255, 255, 255)


def draw(maskable: bool) -> Image.Image:
    """Un cromo blanco, algo girado, con un trofeo sobre fondo azul."""
    k = 0.8 if maskable else 1.0  # zona segura para iconos "maskable"
    cromo = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(cromo)
    d.rounded_rectangle([222, 112, 802, 912], radius=56, fill=BLANCO)
    d.rounded_rectangle([272, 162, 752, 862], radius=26, fill=AZUL)
    # asas, copa y pie
    d.arc([318, 320, 456, 500], 90, 270, fill=AMARILLO, width=36)
    d.arc([568, 320, 706, 500], 270, 90, fill=AMARILLO, width=36)
    d.chord([386, 170, 638, 620], 0, 180, fill=AMARILLO)
    d.rectangle([386, 290, 638, 396], fill=AMARILLO)
    d.rectangle([482, 600, 542, 700], fill=AMARILLO)
    d.rounded_rectangle([402, 692, 622, 756], radius=16, fill=AMARILLO)
    cromo = cromo.rotate(7, Image.BICUBIC)
    sombra = Image.new("RGBA", (S, S), TINTA + (0,))
    sombra.putalpha(cromo.getchannel("A").point(lambda a: a * 55 // 255))
    capa = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    capa.paste(sombra, (0, 18), sombra)
    capa.alpha_composite(cromo)
    n = int(S * k)
    capa = capa.resize((n, n), Image.LANCZOS)
    img = Image.new("RGB", (S, S), AMARILLO)
    img.paste(capa, ((S - n) // 2, (S - n) // 2), capa)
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
