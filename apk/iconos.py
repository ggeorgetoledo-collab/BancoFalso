"""Genera el ícono y la pantalla de carga de BancoEstafo para Android (se ejecuta una vez; los PNG quedan en apk/res)."""
from PIL import Image, ImageDraw
import os
BG, BG_DK, INK, WHITE, YEL, ACC = (15,122,92), (10,82,64), (26,26,34), (255,255,255), (255,207,51), (224,83,31)
OUT = os.path.join(os.path.dirname(__file__), "res")

def card(d, cx, cy, w):
    """Tarjeta blanca con banda amarilla, chip y ondas de pago sin contacto."""
    h = w*0.64; x0, y0 = cx - w/2, cy - h/2; lw = max(2, int(w*0.035))
    d.rounded_rectangle([x0, y0, x0+w, y0+h], radius=w*0.09, fill=WHITE, outline=INK, width=lw)
    d.rectangle([x0+lw, y0+h*0.22, x0+w-lw, y0+h*0.40], fill=YEL)
    d.rounded_rectangle([x0+w*0.10, y0+h*0.54, x0+w*0.30, y0+h*0.80], radius=w*0.03, fill=(230,190,90), outline=INK, width=max(1, lw//2))
    for k in range(3):
        r = w*(0.10 + 0.08*k); ox, oy = x0+w*0.62, y0+h*0.67
        d.arc([ox-r, oy-r, ox+r, oy+r], start=-50, end=50, fill=ACC if k==0 else INK, width=max(2, int(w*0.04)))

def draw(size, shape):
    S = size*4; im = Image.new("RGBA", (S, S), (0,0,0,0)); d = ImageDraw.Draw(im)
    if shape == "square": d.rounded_rectangle([S*0.04, S*0.04, S*0.96, S*0.96], radius=S*0.2, fill=BG)
    elif shape == "round": d.ellipse([S*0.02, S*0.02, S*0.98, S*0.98], fill=BG)
    if shape == "fg": card(d, S/2, S/2, S*0.50)
    else: card(d, S/2, S/2, S*0.70 if shape == "square" else S*0.64)
    return im.resize((size, size), Image.LANCZOS)

dens = {"mdpi":1, "hdpi":1.5, "xhdpi":2, "xxhdpi":3, "xxxhdpi":4}
for n, k in dens.items():
    p = os.path.join(OUT, f"mipmap-{n}"); os.makedirs(p, exist_ok=True)
    draw(int(48*k), "square").save(os.path.join(p, "ic_launcher.png"))
    draw(int(48*k), "round").save(os.path.join(p, "ic_launcher_round.png"))
    draw(int(108*k), "fg").save(os.path.join(p, "ic_launcher_foreground.png"))

def splash(w, h):
    im = Image.new("RGB", (w*2, h*2), BG); d = ImageDraw.Draw(im); m = min(w, h)*2
    card(d, w, h, m*0.40)
    return im.resize((w, h), Image.LANCZOS)
sizes = {"land-mdpi":(480,320), "land-hdpi":(800,480), "land-xhdpi":(1280,720), "land-xxhdpi":(1600,960), "land-xxxhdpi":(1920,1280),
         "port-mdpi":(320,480), "port-hdpi":(480,800), "port-xhdpi":(720,1280), "port-xxhdpi":(960,1600), "port-xxxhdpi":(1280,1920), "":(480,320)}
for n, (w, h) in sizes.items():
    p = os.path.join(OUT, "drawable" + ("-" + n if n else "")); os.makedirs(p, exist_ok=True)
    splash(w, h).save(os.path.join(p, "splash.png"), optimize=True)

os.makedirs(os.path.join(OUT, "values"), exist_ok=True)
open(os.path.join(OUT, "values", "ic_launcher_background.xml"), "w").write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0F7A5C</color>\n</resources>\n')
print("listo")
