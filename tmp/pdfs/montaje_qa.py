from pathlib import Path
from PIL import Image, ImageOps

files = sorted(Path("tmp/pdfs").glob("gdd_v2-*.jpg"))
sheet = Image.new("RGB", (1190, 1684), (40, 35, 55))
for i, file in enumerate(files):
    page = Image.open(file).convert("RGB").resize((298, 421))
    x = (i % 2) * 595
    y = (i // 2) * 421
    sheet.paste(page, (x, y))
sheet.save("tmp/pdfs/gdd_montaje.jpg", quality=90)
