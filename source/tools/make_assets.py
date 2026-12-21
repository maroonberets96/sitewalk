"""Regenerates assets/logo.js and the launcher icon from assets/logo.png (made by render_logo.js).
The emblem is the block at the left-hand end of the logo. Needs PyMuPDF (fitz)."""
import base64, os, sys, fitz

here = os.path.dirname(os.path.abspath(__file__))
main = os.path.join(here, "..", "app", "src", "main")
logo = os.path.join(main, "assets", "logo.png")
if not os.path.exists(logo):
    sys.exit("Missing assets/logo.png. Run tools/render_logo.js first to render your SVG logo.")

pix = fitz.Pixmap(logo)
if pix.alpha or pix.n != 3:
    pix = fitz.Pixmap(fitz.csRGB, pix)
with open(logo, "rb") as f:
    b64 = base64.b64encode(f.read()).decode()
with open(os.path.join(main, "assets", "logo.js"), "w", encoding="ascii") as f:
    f.write(f'window.LOGO_W={pix.width};window.LOGO_H={pix.height};window.LOGO_PNG="data:image/png;base64,{b64}";\n')

w, h, s = pix.width, pix.height, pix.samples
def has_ink(x):
    return any(min(s[y * pix.stride + x * 3 + c] for c in range(3)) < 200 for y in range(h))

left = next(x for x in range(w) if has_ink(x))
right = left
while right + 1 < w and has_ink(right + 1):
    right += 1
print("emblem columns", left, right, "of", w)

size = 192
margin = 26
cw = right - left + 1
crop = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, cw, h), False)
for y in range(h):
    for x in range(cw):
        o = y * pix.stride + (left + x) * 3
        crop.set_pixel(x, y, (s[o], s[o + 1], s[o + 2]))
doc = fitz.open()
page = doc.new_page(width=size, height=size)
page.draw_rect(page.rect, color=(1, 1, 1), fill=(1, 1, 1))
page.insert_image(fitz.Rect(margin, margin, size - margin, size - margin), pixmap=crop, keep_proportion=True)
out_dir = os.path.join(main, "res", "mipmap-xxxhdpi")
os.makedirs(out_dir, exist_ok=True)
page.get_pixmap(dpi=72, alpha=False).save(os.path.join(out_dir, "ic_launcher.png"))
print("icon written")
