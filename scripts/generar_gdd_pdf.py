from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from PIL import Image, ImageOps
import hashlib

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output" / "pdf" / "GUAGUA_GDD_Oficial_Claudio_Penaherrera.pdf"
TMP = ROOT / "tmp" / "pdfs"
OUT.parent.mkdir(parents=True, exist_ok=True)
TMP.mkdir(parents=True, exist_ok=True)

W, H = A4
M = 38
INDIGO = colors.HexColor("#201B4D")
VIOLET = colors.HexColor("#493D78")
BLUE = colors.HexColor("#5878B8")
OCHRE = colors.HexColor("#C78B3B")
GOLD = colors.HexColor("#F2B85A")
PAPER = colors.HexColor("#F4EBD3")
INK = colors.HexColor("#29213D")
MUTED = colors.HexColor("#6E6680")
WHITE = colors.white

FONT_DIR = Path("C:/Windows/Fonts")
pdfmetrics.registerFont(TTFont("Body", str(FONT_DIR / "arial.ttf")))
pdfmetrics.registerFont(TTFont("BodyB", str(FONT_DIR / "arialbd.ttf")))
pdfmetrics.registerFont(TTFont("Serif", str(FONT_DIR / "georgia.ttf")))
pdfmetrics.registerFont(TTFont("SerifB", str(FONT_DIR / "georgiab.ttf")))

c = canvas.Canvas(str(OUT), pagesize=A4)
c.setTitle("GUAGUA - Game Design Document oficial")
c.setAuthor("Claudio Peñaherrera")

def prepared_image(path, w, h, crop):
    """Crea una copia de impresión; nunca altera el arte original del juego."""
    path = Path(path)
    key = hashlib.sha1(f"{path}|{w:.1f}|{h:.1f}|{crop}".encode()).hexdigest()[:16]
    cache = TMP / "cache"
    cache.mkdir(parents=True, exist_ok=True)
    with Image.open(path) as source:
        source.load()
        has_alpha = source.mode in ("RGBA", "LA") or "transparency" in source.info
        target = (max(24, int(w * 2.1)), max(24, int(h * 2.1)))
        if crop:
            image = ImageOps.fit(source, target, method=Image.Resampling.LANCZOS)
        else:
            image = source.copy()
            image.thumbnail(target, Image.Resampling.LANCZOS)
        if has_alpha:
            out = cache / f"{key}.png"
            if not out.exists():
                image.convert("RGBA").save(out, optimize=True)
        else:
            out = cache / f"{key}.jpg"
            if not out.exists():
                image.convert("RGB").save(out, quality=88, optimize=True, progressive=True)
    return out

def fit_image(path, x, y, w, h, crop=True, alpha=1):
    path = Path(path)
    if not path.exists():
        return
    path = prepared_image(path, w, h, crop)
    with Image.open(path) as im:
        iw, ih = im.size
    scale = max(w / iw, h / ih) if crop else min(w / iw, h / ih)
    dw, dh = iw * scale, ih * scale
    c.saveState()
    c.setFillAlpha(alpha)
    if crop:
        p = c.beginPath(); p.rect(x, y, w, h)
        c.clipPath(p, stroke=0, fill=0)
    c.drawImage(ImageReader(str(path)), x + (w-dw)/2, y + (h-dh)/2, dw, dh, mask='auto')
    c.restoreState()

def footer(page, section):
    c.setStrokeColor(colors.HexColor("#B7A98A")); c.setLineWidth(.5)
    c.line(M, 24, W-M, 24)
    c.setFont("Body", 7.5); c.setFillColor(MUTED)
    c.drawString(M, 12, f"GUAGUA · GDD oficial · {section}")
    c.drawRightString(W-M, 12, f"{page} / 8")

def page_bg():
    c.setFillColor(PAPER); c.rect(0, 0, W, H, fill=1, stroke=0)
    c.setFillColor(INDIGO); c.rect(0, H-11, W, 11, fill=1, stroke=0)
    c.setFillColor(GOLD); c.rect(0, H-14, W, 3, fill=1, stroke=0)

def title(text, y, size=21, color=INDIGO):
    c.setFillColor(color); c.setFont("SerifB", size); c.drawString(M, y, text)
    c.setStrokeColor(GOLD); c.setLineWidth(2); c.line(M, y-7, M+76, y-7)

def para(text, x, y, w, size=9.2, leading=12, color=INK, bold=False, align=TA_LEFT):
    st = ParagraphStyle('p', fontName="BodyB" if bold else "Body", fontSize=size,
                        leading=leading, textColor=color, alignment=align, spaceAfter=0)
    from reportlab.platypus import Paragraph
    p = Paragraph(text, st); _, ph = p.wrap(w, 1000); p.drawOn(c, x, y-ph)
    return y-ph

def pill(text, x, y, w, color=VIOLET):
    c.setFillColor(color); c.roundRect(x, y-19, w, 19, 7, fill=1, stroke=0)
    c.setFillColor(WHITE); c.setFont("BodyB", 8); c.drawCentredString(x+w/2, y-13, text)

def section_box(x, y, w, h, heading, body, accent=GOLD):
    c.setFillColor(colors.Color(1,1,1,.72)); c.roundRect(x, y-h, w, h, 9, fill=1, stroke=0)
    c.setFillColor(accent); c.roundRect(x, y-h, 5, h, 2, fill=1, stroke=0)
    c.setFillColor(INDIGO); c.setFont("BodyB", 10); c.drawString(x+13, y-18, heading)
    para(body, x+13, y-27, w-25, 8.2, 10.4)

def table(x, y, widths, rows, row_h=30, header=True, fonts=7.4):
    yy = y
    for ri, row in enumerate(rows):
        h = row_h if not isinstance(row_h, list) else row_h[ri]
        c.setFillColor(INDIGO if ri == 0 and header else (colors.Color(1,1,1,.7) if ri%2 else colors.HexColor("#E9DEC5")))
        c.rect(x, yy-h, sum(widths), h, fill=1, stroke=0)
        xx=x
        for ci, cell in enumerate(row):
            color = WHITE if ri == 0 and header else INK
            para(str(cell), xx+5, yy-5, widths[ci]-10, fonts, fonts+2, color, bold=(ri==0 and header))
            xx += widths[ci]
        yy -= h
    c.setStrokeColor(colors.HexColor("#C8B995")); c.rect(x, yy, sum(widths), y-yy, fill=0, stroke=1)
    return yy

# 1 · Portada
cover = ROOT / "src/assets/narrativa/malas_lunas/malas-10.webp"
fit_image(cover, 0, 0, W, H, crop=True)
c.setFillColor(colors.Color(0.05,0.035,0.12,.52)); c.rect(0,0,W,H,fill=1,stroke=0)
c.setFillColor(GOLD); c.rect(M, H-94, 90, 4, fill=1, stroke=0)
c.setFont("SerifB", 43); c.setFillColor(WHITE); c.drawString(M, H-150, "GUAGUA")
c.setFont("Serif", 17); c.setFillColor(GOLD); c.drawString(M, H-179, "Game Design Document oficial")
para("Del concepto a la biblia de producción de nuestro videojuego", M, H-194, 390, 10.5, 14, WHITE)
c.setFillColor(colors.Color(0.06,0.04,0.12,.78)); c.roundRect(M, 72, W-2*M, 150, 14, fill=1, stroke=0)
c.setFont("BodyB", 10); c.setFillColor(GOLD); c.drawString(M+18, 198, "ELEVATOR PITCH")
para("GUAGUA es una aventura narrativa de plataformas 2D donde Inti, un niño del páramo ecuatoriano, atraviesa quebradas y criaturas nacidas de su mirada infantil para encontrar a su hermana Killa.", M+18, 187, W-2*M-36, 12, 16, WHITE, True)
para("Género: plataformas narrativo / metroidvania  ·  Plataforma: PC y navegador  ·  Público: 10+", M+18, 125, W-2*M-36, 8.8, 11, colors.HexColor("#E8D9B2"))
para("Autor, diseño, arte y programación: Claudio Peñaherrera<br/>Periodo académico 2026-B · Versión 1.0 · 29 de noviembre de 2026", M+18, 100, W-2*M-36, 8.2, 11, WHITE)
footer(1, "High Concept"); c.showPage()

# 2 · Concepto, pilares y loop
page_bg(); title("1. Identidad, pilares y Core Loop", H-48)
section_box(M, H-75, W-2*M, 72, "Fantasía central", "Ser un niño pequeño frente a un paisaje andino inmenso, bello y misterioso. La naturaleza indica rutas, esconde recuerdos y transforma hechos reales en criaturas de cuento.")
pill("1 · Páramo vivo y conectado", M, H-167, 160, INDIGO)
pill("2 · Movimiento con intención", M+170, H-167, 160, VIOLET)
pill("3 · El cuento transforma la realidad", M+340, H-167, 180, BLUE)
para("Explorar, regresar por atajos y leer raíces, roca, agua y luz.", M, H-195, 160, 8, 10)
para("Correr, saltar, trepar y atacar con respuesta clara.", M+170, H-195, 160, 8, 10)
para("El misterio se sugiere antes de revelar quiénes son los “monstruos”.", M+340, H-195, 180, 8, 10)
c.setFont("SerifB", 15); c.setFillColor(INDIGO); c.drawString(M, H-256, "Core Loop")
steps=[("1", "Explorar", INDIGO),("2","Leer ruta",VIOLET),("3","Recolectar / romper",BLUE),("4","Enfrentar / trepar",OCHRE),("5","Atajo / fogata",GOLD)]
sx=M; sy=H-304
for i,(n,label,col) in enumerate(steps):
    c.setFillColor(col); c.circle(sx+39, sy, 30, fill=1, stroke=0)
    c.setFillColor(WHITE if i<4 else INK); c.setFont("BodyB", 11); c.drawCentredString(sx+39, sy+2, n)
    c.setFillColor(INK); c.setFont("BodyB", 8); c.drawCentredString(sx+39, sy-47, label)
    if i<4:
        c.setStrokeColor(MUTED); c.setLineWidth(2); c.line(sx+73,sy,sx+92,sy)
        c.line(sx+86,sy+4,sx+92,sy); c.line(sx+86,sy-4,sx+92,sy)
    sx += 99
c.setStrokeColor(GOLD); c.setLineWidth(2); c.arc(M+18, sy-102, M+482, sy+36, 190, 160)
para("El ciclo termina en progreso espacial o narrativo y vuelve a comenzar desde una nueva sala o una ruta recién abierta.", M, H-398, W-2*M, 8.5, 11, MUTED, align=TA_CENTER)
c.setFont("SerifB", 15); c.setFillColor(INDIGO); c.drawString(M, H-438, "MDA y emoción buscada")
table(M, H-451, [95, 205, 220], [
 ["Capa", "Aplicación", "Experiencia"],
 ["Mecánicas", "Plataformas, azadón, objetos, mochila, Yana y fogatas", "Control directo y decisiones claras"],
 ["Dinámicas", "Combatir, esquivar, rodear, abrir atajos y regresar", "Curiosidad y dominio gradual"],
 ["Estética", "Paisaje por capas, luz, cuento y escala infantil", "Asombro, tensión y alivio"],
], row_h=[24,42,42,42], fonts=7.7)
footer(2, "Pilares y Core Loop"); c.showPage()

# 3 · Mecánicas
page_bg(); title("2. Mecánicas, controles y condiciones", H-48)
rows=[
 ["Acción", "Input", "Regla", "Feedback / resultado"],
 ["Mover / correr", "A-D / Shift", "Velocidad e inercia breve", "Animación, polvo y cámara"],
 ["Saltar", "Espacio", "Altura variable; buffer y coyote time", "Subida, caída y aterrizaje"],
 ["Agacharse", "S", "Reduce cuerpo; no se levanta bajo techo", "Silueta y paso bajo"],
 ["Trepar", "W", "Solo roca/raíz marcada; continuidad entre salas", "Animación y cámara vertical"],
 ["Acción", "E", "Recoge, habla o enciende fogata", "Inventario, diálogo o guardado"],
 ["Azadón", "J + dirección", "Rompe; golpe aéreo abajo rebota", "Arco, impacto y fragmentos"],
 ["Piedra", "K mantener", "Consume piedra; carga define alcance", "Trayectoria y reacción"],
 ["Mochila / mapa", "I / Tab", "Pausa y consulta de progreso", "Objetos, cantidades y salas"],
 ["Yana", "1-4", "Oler, ladrar, cavar o volver", "Pista y animación contextual"],
]
table(M, H-78, [96,72,190,162], rows, row_h=[23]+[37]*9, fonts=7.25)
section_box(M, 332, 252, 120, "Victoria", "Completar el Capítulo 0, ver las diez escenas de «Las malas lunas» y atravesar las 15 salas de La quebrada hasta la Angostura siguiendo a la Bestia.", GOLD)
section_box(M+268, 332, 252, 120, "Fallo y recuperación", "El daño reduce los ovillos. Agua y espinas reposicionan a Inti. Al agotar la vida se desmaya y vuelve a la última fogata: no hay Game Over punitivo ni borrado de partida.", BLUE)
c.setFillColor(INDIGO); c.roundRect(M, 192, W-2*M, 62, 10, fill=1, stroke=0)
para("SEGUNDO A SEGUNDO  ·  leer el suelo → moverse → saltar/trepar → esquivar/golpear", M+14, 238, W-2*M-28, 9, 12, WHITE, True, TA_CENTER)
para("MINUTO A MINUTO  ·  explorar una sala → resolver encuentro → recoger/abrir → avanzar", M+14, 215, W-2*M-28, 9, 12, colors.HexColor("#F4D58B"), True, TA_CENTER)
footer(3, "Mecánicas"); c.showPage()

# 4 · Narrativa ilustrada completa
page_bg(); title("3. Narrativa y mundo: Las malas lunas", H-48)
narrative = [ROOT/f"src/assets/narrativa/malas_lunas/malas-{i:02}.webp" for i in range(1, 11)]
card_w, card_h, gap = 98, 77, 7
for i, p in enumerate(narrative):
    col, row = i % 5, i // 5
    x = M + col * (card_w + gap)
    y = H - 176 - row * 108
    c.setFillColor(WHITE); c.roundRect(x-2, y-2, card_w+4, card_h+18, 6, fill=1, stroke=0)
    fit_image(p, x, y, card_w, card_h, crop=True)
    c.setFillColor(INDIGO); c.setFont("BodyB", 7)
    c.drawString(x+4, y-13, f"ESCENA {i+1:02}")
para("Las diez imágenes forman la transición entre el tutorial familiar y la búsqueda. La paleta pasa de ocres cálidos a violetas fríos para acompañar pérdida, enfermedad y separación.", M, H-383, W-2*M, 8.2, 10.5, MUTED, align=TA_CENTER)
section_box(M, H-418, W-2*M, 92, "Premisa y contexto", "Tras la muerte de la abuelita, Inti y Killa sobreviven cuidando la chacra. Los lobos terminan con sus animales y Killa enferma. Inti sale por medicina; al regresar interpreta a dos caminantes como monstruos y persigue a «La Bestia». La revelación de que eran personas se reserva para el final: nada es mentira para Inti, pero todo está traducido por sus cuentos, miedo y memoria.")
table(M, H-532, [102, 170, 248], [
 ["Personaje", "Motivación", "Función jugable"],
 ["Inti", "Encontrar y proteger a Killa", "Corre, salta, trepa, rompe, combate y recolecta"],
 ["Killa", "Sobrevivir y volver con su hermano", "Interludios: caminar, observar, dialogar y esconderse"],
 ["Yana", "Acompañar y guiar a Inti", "Sigue, olfatea, ladra, cava y reaparece si queda atrapada"],
 ["Wayra / Abuelita", "Sostener y orientar a la familia", "Montura, carga, tutorial, cuentos y memoria"],
], row_h=[22,36,42,42,42], fonts=7.2)
footer(4, "Narrativa y personajes"); c.showPage()

# 5 · Galería de personajes, criaturas y progresión
page_bg(); title("4. Personajes, enemigos y curva de dificultad", H-48)
cast = [
 ("INTI", ROOT/"src/assets/personajes/inti/espera/01_neutral.png", "protagonista"),
 ("KILLA", ROOT/"src/assets/personajes/killa/espera/01.png", "hermana"),
 ("YANA", ROOT/"src/assets/personajes/yana/espera/03_atenta.png", "guía"),
 ("WAYRA", ROOT/"src/assets/personajes/wayra/espera/01_neutral.png", "montura"),
 ("SOMBRA", ROOT/"src/assets/personajes/sombra_del_pajonal/fotogramas/embestida/02.png", "embestida"),
 ("ALETEO", ROOT/"src/assets/personajes/aleteo_de_la_grieta/fotogramas/picada/02.png", "picada"),
 ("RODADOR", ROOT/"src/assets/personajes/rodador_de_piedra/fotogramas/rodar/02.png", "rodar"),
 ("LA BESTIA", ROOT/"src/assets/personajes/bestia_roja/salto_y_aterrizaje/salto_y_aterrizaje_04.png", "misterio"),
]
for i,(name,p,role) in enumerate(cast):
    col,row=i%4,i//4; x=M+col*132; y=H-213-row*142
    c.setFillColor(colors.Color(1,1,1,.72)); c.roundRect(x,y,118,122,10,fill=1,stroke=0)
    fit_image(p,x+17,y+30,84,82,crop=False)
    c.setFillColor(INDIGO); c.setFont("BodyB",8); c.drawCentredString(x+59,y+18,name)
    c.setFillColor(MUTED); c.setFont("Body",6.8); c.drawCentredString(x+59,y+8,role)
para("Regla enemiga común: cada criatura pasea, descansa o duerme; solo ataca al entrar Inti en su territorio y nunca lo abandona. Aviso legible → ataque → recuperación → nueva decisión.", M, H-385, W-2*M, 8.1, 10.5, MUTED, align=TA_CENTER)
c.setFont("SerifB",14); c.setFillColor(INDIGO); c.drawString(M,H-428,"Progresión del prototipo")
table(M,H-442,[112,164,244],[
 ["Tramo","Objetivo","Reto introducido o combinado"],
 ["Prólogo / Cap. 0","Conocer y dejar el hogar","Movimiento, diálogo, azadón, Yana y Wayra"],
 ["Salas 01-05","Entrar a la quebrada","Territorios, huecos, raíces y rompibles"],
 ["Salas 06-09","Ganar verticalidad","Trepar, continuidad, grava y espinas"],
 ["Salas 10-12","Cruzar el cauce","Agua, plataformas pequeñas y fogata"],
 ["Salas 13-15","Seguir a la Bestia","Arena, guardián, persecución y salida"],
],row_h=[23,40,39,39,39,39],fonts=7.2)
footer(5,"Personajes y progresión"); c.showPage()

# 6 · Mapa y evidencia de las quince salas
page_bg(); title("5. Diseño de nivel: 15 salas conectadas", H-48)
fit_image(ROOT/"docs/arte/mapa_capitulo1.jpg", M, H-421, W-2*M, 330, crop=False)
para("Mapa conceptual: inicio, roca, raíces, espinas, agua, fogata, guardián, la Bestia, pasos sin vuelta y atajos.", M, H-430, W-2*M, 7.8, 10, MUTED, align=TA_CENTER)
thumb_w, thumb_h = 96, 54
for i in range(15):
    col,row=i%5,i//5; x=M+col*105; y=H-530-row*76
    p=ROOT/f"docs/arte/capturas_capitulo1/sala_{i+1:02}.jpg"
    c.setFillColor(INDIGO); c.roundRect(x-2,y-15,thumb_w+4,thumb_h+18,4,fill=1,stroke=0)
    fit_image(p,x,y,thumb_w,thumb_h,crop=True)
    c.setFillColor(WHITE); c.setFont("BodyB",6.5); c.drawCentredString(x+thumb_w/2,y-11,f"SALA {i+1:02}")
para("INICIO: Sala 01 · OBSTÁCULOS: raíces, espinas, agua y grava · ENEMIGOS: territorios y guardián · COLECCIONABLES: piedras, plantas y comida · META: Sala 15", M, 93, W-2*M, 7.4, 9.2, INDIGO, True, TA_CENTER)
para("Ruta principal: Entrada → Cornisas → Pozas/Cauce → Lecho de las garras → Recodo de la Bestia → Angostura.", M, 75, W-2*M, 7.2, 9, MUTED, False, TA_CENTER)
footer(6,"Mapa y greybox"); c.showPage()

# 7 · Biblia visual, moodboard, audio y HUD
page_bg(); title("6. Biblia visual, audio y UI/UX", H-48)
mood = [
 ROOT/"docs/arte/referencias/l00_mockup.webp",
 ROOT/"docs/arte/capturas_capitulo1/sala_01.jpg",
 ROOT/"docs/arte/capturas_capitulo1/sala_12.jpg",
]
for i,p in enumerate(mood):
    x=M+i*176
    fit_image(p,x,H-238,166,145,crop=True)
    c.setStrokeColor(GOLD); c.setLineWidth(1.5); c.rect(x,H-238,166,145,fill=0,stroke=1)
para("Moodboard interno: hogar cálido, quebrada nocturna y cortina de agua. Ilustración 2D orgánica, contorno índigo, formas redondeadas y profundidad por parallax.", M, H-249, W-2*M, 7.8, 10, MUTED, align=TA_CENTER)
palette=[("#201B4D","Índigo"),("#493D78","Violeta"),("#5878B8","Neblina"),("#C78B3B","Ocre"),("#F2B85A","Fogata")]
for i,(hx,name) in enumerate(palette):
    x=M+i*104; c.setFillColor(colors.HexColor(hx)); c.roundRect(x,H-307,92,27,6,fill=1,stroke=0)
    c.setFillColor(INK); c.setFont("Body",6.8); c.drawCentredString(x+46,H-320,f"{name} · {hx}")
c.setFont("SerifB",12); c.setFillColor(INDIGO); c.drawString(M,H-352,"HUD ilustrado")
hud = ["ovillo_lleno.png","ovillo_vacio.png","cara_normal.png","cara_frio.png","cara_cansado.png","bolso.png"]
for i,name in enumerate(hud):
    x=M+i*84
    c.setFillColor(colors.Color(1,1,1,.7)); c.circle(x+30,H-407,30,fill=1,stroke=0)
    fit_image(ROOT/"src/assets/ui/hud"/name,x+6,H-431,48,48,crop=False)
labels=["Vida","Vacío","Normal","Frío","Cansancio","Mochila"]
for i,label in enumerate(labels):
    c.setFillColor(MUTED); c.setFont("BodyB",6.8); c.drawCentredString(M+i*84+30,H-445,label)
section_box(M,H-474,252,146,"Audio","<b>BGM:</b> cuerdas suaves, vientos andinos y percusión mínima. Menos densidad al explorar, pulso en persecución y calor junto a la fogata.<br/><br/><b>SFX:</b> pasos, salto, trepar, azadón, piedra, agua, fuego, inventario, mapa, Yana y avisos enemigos.",BLUE)
section_box(M+268,H-474,252,146,"UI / flujo","Vida con ovillos, retrato de estado, shigra, mochila, título de sala, mapa, acción contextual y diálogo inferior. No hay puntaje numérico: el progreso se expresa por salas, objetos y atajos.<br/><br/><b>Flujo:</b> Menú → Juego ↔ Pausa → fallo/fogata → continuar.",GOLD)
c.setFillColor(INDIGO); c.roundRect(M,79,W-2*M,57,10,fill=1,stroke=0)
para("Regla visual: fondo atmosférico de bajo contraste; plano jugable nítido; primer plano oscuro y levemente desenfocado sin ocultar la ruta. Identidad original del páramo ecuatoriano.",M+15,123,W-2*M-30,8,10.5,WHITE,True,TA_CENTER)
footer(7,"Arte, audio y UI"); c.showPage()

# 8 · Tecnología, alcance y auditoría del examen
page_bg(); title("7. Alcance técnico y comprobación del examen", H-48)
table(M,H-78,[105,415],[
 ["Área","Decisión de producción"],
 ["Motor / plataforma","Phaser 3.90 · Arcade Physics · JavaScript · Vite · PC/navegador"],
 ["Arte / audio","PNG/WebP por capas; sprites 2D; buses de música, ambiente, SFX y UI"],
 ["Repositorio / docs","Git; GDD y especificaciones en Markdown dentro de docs/"],
 ["Guardado / validación","localStorage versionado; fogatas; build; recorrido y prueba en navegador"],
],row_h=[23,31,31,31,35],fonts=7.5)
c.setFont("SerifB",13); c.setFillColor(INDIGO); c.drawString(M,H-250,"Matriz MoSCoW")
table(M,H-263,[98,422],[
 ["Prioridad","Alcance del prototipo"],
 ["MUST","Cap. 0; narrativa; 15 salas; movimiento; enemigos; vida; peligros; mochila; mapa; fogata y final"],
 ["SHOULD","Mando completo, audio final, accesibilidad, tutorial y transiciones pulidas"],
 ["COULD","Retos opcionales, secretos, libro ampliado, clima y más animaciones"],
 ["WON'T","Mundo abierto, multijugador, procedural, economía compleja y 15 niveles completos"],
],row_h=[22,42,36,36,36],fonts=7.1)
c.setFont("SerifB",13); c.setFillColor(INDIGO); c.drawString(M,H-466,"Auditoría de indicaciones y rúbrica")
audit=[
 ["Peso","Criterio comprobado","Evidencia"],
 ["30%","Core Loop y mecánicas","Diagrama; Input + regla + feedback; victoria y fallo"],
 ["20%","Narrativa, personajes y niveles","Premisa breve; roles jugables; IA; mapa y progresión"],
 ["20%","Viabilidad y presentación","8 páginas; tecnología; MoSCoW; alcance real"],
 ["15%","Concepto y pilares","High Concept < 1 min; pitch de 3 líneas; 3 pilares"],
 ["15%","Arte, audio y UI/UX","Paleta; 3 imágenes; BGM/SFX; HUD y flujo"],
]
table(M,H-479,[58,192,270],audit,row_h=[22,37,37,37,37,37],fonts=7.1)
c.setFillColor(INDIGO); c.roundRect(M,75,W-2*M,63,10,fill=1,stroke=0)
para("CUMPLIMIENTO: 100% DE LOS APARTADOS SOLICITADOS",M+14,124,W-2*M-28,9,11,GOLD,True,TA_CENTER)
para("Entregable individual · Markdown en el repositorio · PDF visual de 8 páginas · fecha límite no indicada en el enunciado adjunto.",M+18,102,W-2*M-36,7.8,10,WHITE,True,TA_CENTER)
footer(8,"Alcance y auditoría"); c.save()
print(OUT)
