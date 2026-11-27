import Phaser from 'phaser';
import { COLOR } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { radialTexture } from '../ui/textures.js';
import * as kitNivel00 from '../data/kits/kitNivel00.js';

// Armado de escenarios con un kit de piezas sueltas, como los escenarios de Hollow Knight
// (docs/arte/encargo_v2_piezas_y_personaje.md §2): pinturas lejanas que se mueven lento y
// piezas colocadas a distintas profundidades. La escala la fija el nivel, no la imagen.
//
// Cada capa se mueve a su velocidad respecto a la cámara (`setScrollFactor`):
//   0 = fija · 1 = con el mundo · >1 = primer plano, pasa más rápido que Inti.

const KITS = { nivel00: kitNivel00 };

export const PARALLAX_DEPTH = Object.freeze({
  FAR: 0, //          cielo y pinturas lejanas (0..20)
  MEDIUM: 30,
  NEAR: 40,
  GROUND: 50,
  BEHIND: 51, //      casa, corral, árboles cercanos: detrás de Inti
  PLAY: 52, //        piezas pisables e interactivas
  GROUND_LIP: 55.5, // borde de pasto delante de las bases y de los pies de los personajes
  PLAYER: 55,
  WATER: 56, //       el agua tapa los pies al vadear
  FOREGROUND: 70,
  ATMOSPHERE: 80,
});

/** Capas de piezas: velocidad, profundidad y tinte de lejanía (estetica.md §2, color por distancia). */
const LAYERS = {
  medio: { scroll: 0.45, depth: PARALLAX_DEPTH.MEDIUM, tint: 0xa9b3d6, alpha: 0.9 },
  cercano: { scroll: 0.75, depth: PARALLAX_DEPTH.NEAR, tint: 0xd2d3e6 },
  detras: { scroll: 1, depth: PARALLAX_DEPTH.BEHIND },
  juego: { scroll: 1, depth: PARALLAX_DEPTH.PLAY },
  orilla: { scroll: 1, depth: PARALLAX_DEPTH.WATER + 1 },
  sobreSuelo: { scroll: 1, depth: PARALLAX_DEPTH.GROUND_LIP + 0.1 }, // encima del pasto (la tierra de la chacra)
  // El bosque oscuro del final: troncos apretados en sombra, entre la capa cercana y el mundo.
  sombra: { scroll: 0.88, depth: PARALLAX_DEPTH.NEAR + 3, tint: 0x4a3c5c },
  frente: { scroll: 1.25, depth: PARALLAX_DEPTH.FOREGROUND, tint: 0x9a92b8 },
};

/** Carga en el `preload()` de la escena todas las hojas del kit del nivel. */
export function preloadLevelArt(scene, level) {
  const { SHEETS } = KITS[level.kit];
  for (const [sheet, url] of Object.entries(SHEETS)) {
    const key = textureKey(level, sheet);
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

/** Construye el escenario. Devuelve los rectángulos de colisión que salen de las piezas. */
export function buildLevelArt(scene, level) {
  registerFrames(scene, level);
  const solids = [];
  const climbs = [];

  buildFar(scene, level);
  addMist(scene, level, 0.18, PARALLAX_DEPTH.FAR + 25, 720);
  addMist(scene, level, 0.45, PARALLAX_DEPTH.MEDIUM + 5, 790);
  // Bruma al pie de las capas lejanas (como en Hollow Knight): lo de lejos se disuelve en la
  // niebla en vez de terminar en una línea. Sin ella, los árboles de la capa media parecían
  // flotar o crecer del borde de las rocas que tienen delante.
  addGroundFog(scene, PARALLAX_DEPTH.MEDIUM + 3, 660, 840, 0.95);
  addGroundFog(scene, PARALLAX_DEPTH.NEAR + 3, 760, 850, 0.55);
  buildGround(scene, level);
  for (const creek of creeksOf(level)) buildCreek(scene, level, creek);

  for (const piece of level.pieces) {
    const placed = placePiece(scene, level, piece);
    if (!placed) continue; // falta la imagen de esta pieza
    const { image, frame } = placed;
    if (piece.solid) solids.push(...pieceSolids(frame, piece, image));
    if (piece.climb) climbs.push(...climbZones(pieceSolids(frame, piece, image)[0]));
  }
  if (level.darkForest) buildDarkForest(scene, level);
  if (level.front) buildFront(scene, level);
  return { solids, climbs };
}

// ---------------------------------------------------------------- piezas

function textureKey(level, sheet) {
  return `${level.kit}-${sheet}`;
}

/** Clave de la textura de una hoja entera del kit (p. ej. un cielo). */
export function sheetTexture(level, sheet) {
  return textureKey(level, sheet);
}

/** Clave de la textura de una pieza ya aislada. */
function pieceKey(level, sheet, name) {
  return `${level.kit}-${sheet}-${name}`;
}

/**
 * Crea una textura propia para cada pieza del kit (una sola vez). Copia el recorte de la hoja
 * dejando solo los píxeles de la pieza principal (el grupo de píxeles conectados más grande del
 * recorte): cuando dos recortes se solapan, como las ramas de dos árboles vecinos, así no se
 * cuela un trozo del otro. Los recortes `auto` se ajustan al contenido de la hoja.
 */
function registerFrames(scene, level) {
  const { FRAMES } = KITS[level.kit];
  for (const [sheet, frames] of Object.entries(FRAMES)) {
    if (!scene.textures.exists(textureKey(level, sheet))) continue; // hoja opcional que no está
    const names = Object.keys(frames).filter((name) => !scene.textures.exists(pieceKey(level, sheet, name)));
    if (names.length === 0) continue;
    const source = scene.textures.get(cleanSheet(scene, level, sheet)).getSourceImage();
    let groups = null;
    for (const name of names) {
      const value = frames[name];
      if (value.auto) {
        value.rect ??= alphaBounds(source);
        scene.textures.addCanvas(pieceKey(level, sheet, name), crop(source, value.rect));
        continue;
      }
      groups ??= labelGroups(source);
      const rect = Array.isArray(value) ? value : value.rect;
      let canvas = isolate(source, groups, rect);
      if (value.fade) fadeEdges(canvas, value.fade);
      if (value.trimBottom) {
        // Se corta la parte de abajo y el recorte queda más bajo de alto (una sola vez).
        const cut = Math.round(rect[3] * value.trimBottom);
        canvas = crop(canvas, [0, 0, rect[2], rect[3] - cut]);
        value.rect = [rect[0], rect[1], rect[2], rect[3] - cut];
      }
      scene.textures.addCanvas(pieceKey(level, sheet, name), canvas);
    }
  }
}

/**
 * Hoja limpia según SHEET_OPTIONS del kit: `dehaze` quita la niebla clara semitransparente
 * pintada entre las piezas; `minAlpha` borra los halos suaves (píxeles casi transparentes).
 * Devuelve la clave de la textura a usar (la original si no hay nada que limpiar).
 */
function cleanSheet(scene, level, sheet) {
  const key = textureKey(level, sheet);
  const options = KITS[level.kit].SHEET_OPTIONS?.[sheet];
  if (!options) return key;
  const cleanKey = `${key}-limpia`;
  if (scene.textures.exists(cleanKey)) return cleanKey;
  const source = scene.textures.get(key).getSourceImage();
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = image.data;
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3];
    if (!a) continue;
    if (options.minAlpha && a < options.minAlpha) {
      px[i + 3] = 0;
      continue;
    }
    if (options.dehaze) {
      const max = Math.max(px[i], px[i + 1], px[i + 2]);
      const min = Math.min(px[i], px[i + 1], px[i + 2]);
      if (max > 150 && max - min < 40) px[i + 3] = 0;
    }
  }
  ctx.putImageData(image, 0, 0);
  scene.textures.addCanvas(cleanKey, canvas);
  return cleanKey;
}

/** Rectángulo que encierra todo lo visible de una imagen. */
function alphaBounds(source) {
  const W = source.width;
  const H = source.height;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  const px = ctx.getImageData(0, 0, W, H).data;
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (px[(y * W + x) * 4 + 3] > 40) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
  }
  return x1 < 0 ? [0, 0, W, H] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

/**
 * Desvanece los bordes de una pieza que vienen cortados en recto en la hoja (p. ej. el costado
 * y la base de una orilla). `fade`: { left, right, top, bottom } en fracciones del recorte.
 */
function fadeEdges(canvas, fade) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const image = ctx.getImageData(0, 0, w, h);
  const ramp = (d, f) => Math.min(1, d / f);
  for (let y = 0; y < h; y += 1) {
    const fy = Math.min(fade.top ? ramp(y / h, fade.top) : 1, fade.bottom ? ramp(1 - y / h, fade.bottom) : 1);
    for (let x = 0; x < w; x += 1) {
      const fx = Math.min(fade.left ? ramp(x / w, fade.left) : 1, fade.right ? ramp(1 - x / w, fade.right) : 1);
      const k = Math.min(fx, fy);
      if (k < 1) image.data[(y * w + x) * 4 + 3] *= k * k * (3 - 2 * k); // suave (smoothstep)
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** Canvas con un recorte tal cual. */
function crop(source, [fx, fy, fw, fh]) {
  const canvas = document.createElement('canvas');
  canvas.width = fw;
  canvas.height = fh;
  canvas.getContext('2d').drawImage(source, fx, fy, fw, fh, 0, 0, fw, fh);
  return canvas;
}

/** Grupos de píxeles conectados de una hoja, a 1/4 de resolución (con 1 celda de margen). */
function labelGroups(source) {
  const W = source.width;
  const H = source.height;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  const px = ctx.getImageData(0, 0, W, H).data;
  const S = 4;
  const w = Math.ceil(W / S);
  const h = Math.ceil(H / S);
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      if (px[(y * W + x) * 4 + 3] > 60) mask[((y / S) | 0) * w + ((x / S) | 0)] = 1;
    }
  }
  const grown = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!mask[y * w + x]) continue;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const yy = y + dy;
          const xx = x + dx;
          if (yy >= 0 && yy < h && xx >= 0 && xx < w) grown[yy * w + xx] = 1;
        }
      }
    }
  }
  const label = new Int32Array(w * h);
  let next = 0;
  for (let start = 0; start < w * h; start += 1) {
    if (!grown[start] || label[start]) continue;
    next += 1;
    const stack = [start];
    label[start] = next;
    while (stack.length) {
      const p = stack.pop();
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < w * h && grown[q] && !label[q]) {
          label[q] = next;
          stack.push(q);
        }
      }
    }
  }
  return { label, mask, w, S };
}

/** Canvas del tamaño del recorte con solo los píxeles de su grupo principal. */
function isolate(source, { label, mask, w, S }, [fx, fy, fw, fh]) {
  const counts = new Map();
  for (let y = (fy / S) | 0; y < Math.ceil((fy + fh) / S); y += 1) {
    for (let x = (fx / S) | 0; x < Math.ceil((fx + fw) / S); x += 1) {
      const l = mask[y * w + x] ? label[y * w + x] : 0;
      if (l) counts.set(l, (counts.get(l) ?? 0) + 1);
    }
  }
  const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const canvas = document.createElement('canvas');
  canvas.width = fw;
  canvas.height = fh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, fx, fy, fw, fh, 0, 0, fw, fh);
  if (counts.size > 1) {
    const image = ctx.getImageData(0, 0, fw, fh);
    for (let y = 0; y < fh; y += 1) {
      for (let x = 0; x < fw; x += 1) {
        const l = label[(((fy + y) / S) | 0) * w + (((fx + x) / S) | 0)];
        if (l !== main) image.data[(y * fw + x) * 4 + 3] = 0;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  return canvas;
}

/** Datos de un recorte: rectángulo, fila del suelo firme y plataformas. */
function frameInfo(level, sheet, name) {
  const value = KITS[level.kit].FRAMES[sheet]?.[name];
  if (!value) return null;
  return Array.isArray(value) ? { rect: value } : value;
}

function placePiece(scene, level, piece) {
  const [sheet, name] = piece.f.split('.');
  if (!scene.textures.exists(pieceKey(level, sheet, name))) {
    if (import.meta.env.DEV) console.warn(`[Parallax] Falta la imagen de ${piece.f}: el nivel se arma sin ella.`);
    return null;
  }
  const frame = frameInfo(level, sheet, name);
  const layer = LAYERS[piece.layer];
  const scale = piece.s ?? (piece.w ? piece.w / frame.rect[2] : piece.h / frame.rect[3]);
  const image = scene.add
    .image(piece.x, piece.y, pieceKey(level, sheet, name))
    .setOrigin(0.5, piece.hang ? 0 : 1)
    .setScale(scale)
    .setFlipX(Boolean(piece.flip))
    .setScrollFactor(layer.scroll, 1)
    .setDepth(layer.depth);
  if (layer.tint) image.setTint(layer.tint);
  if (layer.alpha) image.setAlpha(layer.alpha);
  if (piece.name) (scene.namedPieces ??= {})[piece.name] = image; // para cambiarla luego (Journey)
  // Sombra de contacto: asienta la pieza en el suelo (no parece pegada encima).
  if (piece.shadow) {
    const shade = addContactShadow(scene, image.x, level.groundY + 4, image.displayWidth * 0.95, layer.depth - 0.05);
    image.contactShadow = shade;
  }
  return { image, frame };
}

/**
 * Sombra suave y achatada sobre el suelo, bajo una pieza (casa, chacra, fogata, rocas): sin
 * ella las cosas parecen pegadas encima del pasto. Devuelve la imagen (para ocultarla con la pieza).
 */
export function addContactShadow(scene, x, y, width, depth) {
  const key = radialTexture(scene, 'sombra-contacto', 64, COLOR.INK, 0.55);
  return scene.add
    .image(x, y, key)
    .setDisplaySize(width, Math.max(18, width * 0.09))
    .setDepth(depth);
}

/** Plataformas de una pieza pisable, en coordenadas del mundo. */
function pieceSolids(frame, piece, image) {
  const s = image.scaleX;
  const [fx, fy, fw, fh] = frame.rect;
  const left = image.x - (fw * s) / 2;
  const bottom = image.y;
  // Medidas sobre el dibujo (autoTop) y, además, las que el kit ponga a mano (p. ej. un escalón
  // en la rampa de una laja).
  const platforms = frame.autoTop ? [...autoTopPlatforms(frame, image), ...(frame.platforms ?? [])] : frame.platforms;
  if (platforms) {
    return platforms.map((p) => {
      // Plataformas en píxeles de la hoja (from/to/row) o en fracciones del recorte (fx0/fx1/fy).
      let from = p.from ?? fx + p.fx0 * fw;
      let to = p.to ?? fx + p.fx1 * fw;
      // Pieza volteada: la plataforma también (medida desde el otro borde del recorte).
      if (piece.flip) [from, to] = [fx + fw - (to - fx), fx + fw - (from - fx)];
      const row = p.row ?? fy + p.fy * fh;
      const y = bottom - (fy + fh - row) * s;
      return { x: left + (from - fx) * s, y, w: (to - from) * s, h: bottom - y };
    });
  }
  const top = bottom - (fh - (frame.top ?? 0)) * s;
  const inset = fw * s * (frame.inset ?? 0.06); // los bordes redondeados no se pisan
  return [{ x: left + inset, y: top, w: fw * s - inset * 2, h: bottom - top }];
}

/**
 * Plataforma medida sobre el dibujo (`autoTop`), para rocas y lajas de lomo irregular: se lee
 * el borde de arriba de la pieza columna por columna y se toma el tramo seguido más alto y
 * parejo (hasta `tol` del alto de la pieza por debajo de su punto más alto). Así Inti no queda
 * flotando donde la roca ya se curva hacia abajo. La altura es la del lomo en ese tramo, un
 * poco hundida (`sink`) para que los pies pisen el musgo y no la punta de las hojas.
 * `tiers`: además, los escalones más bajos de la pieza (p. ej. la laja de dos alturas), cada
 * uno buscado igual entre las columnas que quedan, si es lo bastante ancho (12 % del ancho).
 * Devuelve las plataformas en píxeles de la hoja, como las de `platforms` (sin voltear).
 */
function autoTopPlatforms(frame, image) {
  if (frame.autoTopCache) return frame.autoTopCache;
  const { tol = 0.12, sink = 0.03, tiers = 1 } = frame.autoTop === true ? {} : frame.autoTop;
  const [fx, fy, fw, fh] = frame.rect;
  const source = image.texture.getSourceImage();
  const canvas = document.createElement('canvas');
  canvas.width = fw;
  canvas.height = fh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  const px = ctx.getImageData(0, 0, fw, fh).data;
  // Borde de arriba por columna: la primera fila desde la que hay dibujo macizo varias filas
  // seguidas (6 % del alto). Así no cuentan las hojas sueltas, la paja ni los helechos que
  // asoman por encima del musgo.
  const solidRows = Math.max(3, Math.round(fh * 0.06));
  const opaque = (x, y) => px[(y * fw + x) * 4 + 3] > 140;
  const tops = new Array(fw).fill(Infinity);
  for (let x = 0; x < fw; x += 1) {
    let run = 0;
    for (let y = 0; y < fh; y += 1) {
      run = opaque(x, y) ? run + 1 : 0;
      if (run >= solidRows) {
        tops[x] = y - solidRows + 1;
        break;
      }
    }
  }
  const gap = Math.max(2, Math.round(fw * 0.02)); // se perdonan huequitos de hasta 2 % del ancho
  const free = tops.map(Number.isFinite); //        columnas aún sin plataforma
  const platforms = [];
  for (let tier = 0; tier < tiers; tier += 1) {
    const candidates = tops.filter((t, x) => free[x] && t < fh * 0.75).sort((a, b) => a - b);
    if (candidates.length === 0) break;
    // Altura de referencia: el lomo alto típico (percentil 25), no el punto más alto, que puede
    // ser una hoja o un helecho. Cuenta lo que está cerca de esa altura, por arriba o por abajo.
    const reference = candidates[Math.floor(candidates.length * 0.25)];
    const low = reference - tol * fh;
    const limit = reference + tol * fh;
    // Tramo seguido más largo cerca de esa altura.
    let best = null;
    let start = -1;
    let last = -1;
    for (let x = 0; x <= fw; x += 1) {
      if (x < fw && free[x] && tops[x] <= limit && tops[x] >= low - fh * 0.2) {
        if (start < 0 || x - last > gap) start = x;
        last = x;
        if (!best || last - start > best.to - best.from) best = { from: start, to: last };
      }
    }
    if (!best || (tier > 0 && best.to - best.from < fw * 0.12)) break;
    const run = tops.slice(best.from, best.to + 1).filter(Number.isFinite).sort((a, b) => a - b);
    const median = run[Math.floor(run.length / 2)];
    platforms.push({ from: fx + best.from, to: fx + best.to + 1, row: fy + median + sink * fh });
    // Lo que está debajo de esta plataforma ya no cuenta (ni sus bordes, un 3 % a cada lado).
    const pad = Math.round(fw * 0.03);
    for (let x = Math.max(0, best.from - pad); x <= Math.min(fw - 1, best.to + pad); x += 1) free[x] = false;
  }
  frame.autoTopCache = platforms;
  return platforms;
}

/**
 * Zonas para trepar a los dos lados de una pieza (roca con grietas): una franja pegada a cada
 * cara. `side` indica de qué lado está la pared respecto a Inti (+1: a su derecha).
 */
function climbZones({ x, y, w, h }) {
  const reach = 34;
  return [
    { x: x - reach, y, w: reach + 6, h, side: 1 },
    { x: x + w - 6, y, w: reach + 6, h, side: -1 },
  ];
}

/** Textura de una pieza del kit, para objetos que no son decorado (p. ej. la piedra que se empuja). */
export function pieceTexture(scene, level, ref) {
  registerFrames(scene, level);
  const [sheet, name] = ref.split('.');
  const key = pieceKey(level, sheet, name);
  const frame = frameInfo(level, sheet, name);
  // Recorte `auto` cuya pieza ya existe (p. ej. tras recargar el código): su medida es la de la pieza.
  if (frame?.auto && !frame.rect && scene.textures.exists(key)) {
    const img = scene.textures.get(key).getSourceImage();
    frame.rect = [0, 0, img.width, img.height];
  }
  return { key, frame };
}

// ---------------------------------------------------------------- fondo lejano

function buildFar(scene, level) {
  level.far.forEach((layer, index) => {
    const key = layer.frame ? pieceKey(level, layer.sheet, layer.frame) : textureKey(level, layer.sheet);
    const image = scene.add
      .image(0, 0, key)
      .setScrollFactor(layer.scroll, 1)
      .setDepth(PARALLAX_DEPTH.FAR + index * 10);
    if (layer.cover) {
      image.setOrigin(0, 0).setScale(Math.max(GAME_WIDTH / image.width, GAME_HEIGHT / image.height));
    } else {
      image.setOrigin(0, 1).setPosition(0, layer.bottom).setScale(layer.s);
      const needed = layer.scroll * (level.width - GAME_WIDTH) + GAME_WIDTH;
      // `repeat`: la pintura se repite en espejo (normal, volteada…) hasta cubrir lo que recorre.
      for (let x = image.displayWidth - 2, flip = true; layer.repeat && x < needed; x += image.displayWidth - 2, flip = !flip) {
        scene.add
          .image(x, layer.bottom, key)
          .setOrigin(0, 1)
          .setScale(layer.s)
          .setFlipX(flip)
          .setScrollFactor(layer.scroll, 1)
          .setDepth(image.depth);
      }
      if (!layer.repeat && image.displayWidth < needed && import.meta.env.DEV) {
        console.warn(`[Parallax] ${layer.sheet} mide ${Math.round(image.displayWidth)} px y necesita ${Math.round(needed)}`);
      }
    }
  });
}

// ---------------------------------------------------------------- suelo y quebrada

/**
 * Tramos de suelo con los bloques del kit. Los bloques del centro se alternan normales y
 * volteados: así cada unión junta un borde con su propio reflejo y no se nota la costura.
 * Encima de las bases de la casa y los objetos se vuelve a dibujar el borde de pasto.
 */
function buildGround(scene, level) {
  const g = level.ground;
  if (g.strip && scene.textures.exists(textureKey(level, g.strip))) {
    buildGroundStrip(scene, level);
    return;
  }
  const s = g.scale;
  const center = frameInfo(level, 'suelo', 'centro');
  const centerKey = pieceKey(level, 'suelo', 'centro');
  const texture = scene.textures.get(centerKey);
  const cw = center.rect[2];
  const lipRows = center.top + 22;
  if (!texture.has('borde')) texture.add('borde', 0, 0, 0, cw, lipRows);

  const centerW = cw * s;
  const placeBlock = (name, x, flip) => {
    const info = frameInfo(level, 'suelo', name);
    const top = level.groundY - info.top * s;
    // '__BASE': la imagen entera (al añadir el frame 'borde', Phaser lo tomaría por defecto).
    scene.add.image(x, top, pieceKey(level, 'suelo', name), '__BASE').setOrigin(0, 0).setScale(s).setFlipX(flip).setDepth(PARALLAX_DEPTH.GROUND);
    return info.rect[2] * s;
  };

  for (const { from, to } of g.segments) {
    const hasLeftEnd = from > 0;
    const hasRightEnd = to < level.width;
    const endW = frameInfo(level, 'suelo', 'bordeIzq').rect[2] * s;
    let x = hasLeftEnd ? from + endW * 0.85 : from;
    const stop = hasRightEnd ? to - endW * 0.85 : to;
    let flip = false;
    while (x < stop) {
      placeBlock('centro', x, flip);
      scene.add
        .image(x, level.groundY - center.top * s, centerKey, 'borde')
        .setOrigin(0, 0)
        .setScale(s)
        .setFlipX(flip)
        .setDepth(PARALLAX_DEPTH.GROUND_LIP);
      x += centerW - 2;
      flip = !flip;
    }
    if (hasLeftEnd) placeBlock('bordeIzq', from, false);
    if (hasRightEnd) placeBlock('bordeDer', to - frameInfo(level, 'suelo', 'bordeDer').rect[2] * s, false);
    // Tierra oscura bajo los bloques, hasta el borde de la pantalla.
    scene.add
      .rectangle(from, level.groundY + 60, to - from, GAME_HEIGHT - level.groundY, 0x2b2127)
      .setOrigin(0, 0)
      .setDepth(PARALLAX_DEPTH.GROUND - 1);
  }
}

/**
 * Suelo de una sola tira que empalma consigo misma (l00_suelo_tira_guia): se repite a lo
 * ancho de cada tramo, continua entre tramos (el dibujo no salta en los cortes). Su franja de
 * pasto se dibuja otra vez delante de las bases de la casa y los objetos, como con los bloques.
 * `solidRow`: fila de la tira donde se pisa · `lip`: filas [desde, hasta] del pasto.
 */
function buildGroundStrip(scene, level) {
  const { strip, scale: s, solidRow, lip, segments } = level.ground;
  const key = textureKey(level, strip);
  const texture = scene.textures.get(key);
  const { width: W, height: H } = texture.getSourceImage();
  // El pasto, como textura propia (un tileSprite con un frame recortado repite la imagen
  // entera, no el recorte: así salía una segunda franja de pasto desfasada).
  const lipKey = `${key}-pasto`;
  if (!scene.textures.exists(lipKey)) {
    scene.textures.addCanvas(lipKey, crop(texture.getSourceImage(), [0, lip[0], W, lip[1] - lip[0]]));
  }
  const top = level.groundY - solidRow * s;
  // En los cortes (no en los extremos del nivel) la tierra se dibuja un poco más allá de la
  // colisión, bajo las orillas, para que el corte recto quede tapado.
  const overhang = level.ground.overhang ?? 0;
  for (const segment of segments) {
    const from = segment.from > 0 ? segment.from - overhang : segment.from;
    const to = segment.to < level.width ? segment.to + overhang : segment.to;
    const width = to - from;
    scene.add
      .tileSprite(from, top, width / s, H, key, '__BASE')
      .setOrigin(0, 0)
      .setScale(s)
      .setTilePosition(from / s, 0)
      .setDepth(PARALLAX_DEPTH.GROUND);
    // El pasto delantero, solo sobre la parte pisable (no sobresale sobre el agua).
    scene.add
      .tileSprite(segment.from, top + lip[0] * s, (segment.to - segment.from) / s, lip[1] - lip[0], lipKey)
      .setOrigin(0, 0)
      .setScale(s)
      .setTilePosition(segment.from / s, 0)
      .setDepth(PARALLAX_DEPTH.GROUND_LIP);
    // Tierra oscura bajo la tira, hasta el borde de la pantalla.
    const bottom = top + H * s - 30;
    if (bottom < GAME_HEIGHT) {
      scene.add.rectangle(from, bottom, width, GAME_HEIGHT - bottom, 0x2b2127).setOrigin(0, 0).setDepth(PARALLAX_DEPTH.GROUND - 1);
    }
  }
}

/** Quebradas del nivel (`creeks`, o la única `creek` de antes). */
export function creeksOf(level) {
  return level.creeks ?? (level.creek ? [level.creek] : []);
}

/** Pozo de la quebrada: lecho oscuro y agua repetida a lo ancho. */
function buildCreek(scene, level, creek) {
  // El agua va entre las tierras dibujadas (que sobresalen `overhang` bajo las orillas).
  const inset = (level.ground.overhang ?? 0) - 20;
  const from = creek.from + inset;
  const to = creek.to - inset;
  const { waterY } = creek;
  // Orilla de fondo: la otra pared de la quebrada, detrás del agua, con la misma tira de suelo
  // un poco más alta y en sombra. Tapa el hueco por donde se veían las bases de los árboles y
  // plantas de las capas lejanas (parecían flotar sobre la quebrada).
  const g = level.ground;
  if (g?.strip && scene.textures.exists(textureKey(level, g.strip))) {
    const key = textureKey(level, g.strip);
    const { height: H } = scene.textures.get(key).getSourceImage();
    const top = level.groundY - g.solidRow * g.scale - 18;
    scene.add
      .tileSprite(creek.from - 40, top, (creek.to - creek.from + 80) / g.scale, H, key, '__BASE')
      .setOrigin(0, 0)
      .setScale(g.scale)
      .setTilePosition((creek.from + 300) / g.scale, 0) // otro trozo de la tira: no repite el de al lado
      .setTint(0x9a90b0)
      .setDepth(PARALLAX_DEPTH.GROUND - 1);
  }
  // Agua profunda: degradado de azul de quebrada a azul de noche bajo la superficie.
  const deep = scene.add.graphics().setDepth(PARALLAX_DEPTH.WATER - 0.5);
  deep.fillGradientStyle(0x24506e, 0x24506e, 0x10182c, 0x10182c, 0.95, 0.95, 1, 1);
  deep.fillRect(from - 20, waterY + 60, to - from + 40, GAME_HEIGHT - waterY - 60);
  const key = pieceKey(level, 'quebrada', 'agua');
  const water = frameInfo(level, 'quebrada', 'agua').rect;
  const s = 0.8;
  const stretch = 1.1; // solo la superficie; debajo, el degradado de agua profunda
  // Superficie del agua repetida exactamente a lo ancho del pozo (sin salirse sobre el suelo).
  // Corre despacio (la corriente) y, encima, una segunda capa más tenue que va un poco más
  // rápido: así el agua se mueve y no se ve como una franja pegada.
  const surface = scene.add
    .tileSprite(from - 20, waterY, to - from + 40, water[3] * stretch, key)
    .setOrigin(0, 0)
    .setTileScale(s, stretch)
    .setAlpha(0.9)
    .setDepth(PARALLAX_DEPTH.WATER);
  const shine = scene.add
    .tileSprite(from - 20, waterY + 6, to - from + 40, water[3] * stretch * 0.8, key)
    .setOrigin(0, 0)
    .setTileScale(s * 1.3, stretch * 0.8)
    .setFlipX(true)
    .setAlpha(0.25)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setDepth(PARALLAX_DEPTH.WATER + 0.1);
  const period = water[2];
  scene.tweens.add({ targets: surface, tilePositionX: { from: 0, to: period }, duration: 14000, repeat: -1 });
  scene.tweens.add({ targets: shine, tilePositionX: { from: period, to: 0 }, duration: 9000, repeat: -1 });
}

// ---------------------------------------------------------------- primer plano

/** Tira de primer plano repetida en espejo a lo ancho de lo que recorre su capa. */
function buildFront(scene, level) {
  // Una o varias tiras; cada una va delante de la anterior (la última, la más cercana).
  const strips = Array.isArray(level.front) ? level.front : [level.front];
  strips.forEach(({ sheet, scroll, s, top, offset = 0 }, index) => {
    const key = cleanSheet(scene, level, sheet); // sin halos suaves que traiga la tira
    const width = scene.textures.get(key).getSourceImage().width * s;
    const needed = scroll * (level.width - GAME_WIDTH) + GAME_WIDTH;
    for (let x = -offset, flip = false; x < needed; x += width - 2, flip = !flip) {
      scene.add
        .image(x, top, key)
        .setOrigin(0, 0)
        .setScale(s)
        .setFlipX(flip)
        .setScrollFactor(scroll, 1)
        .setDepth(PARALLAX_DEPTH.FOREGROUND + index * 0.5);
    }
  });
}

// ---------------------------------------------------------------- bosque oscuro

/**
 * Penumbra del bosque al final del nivel: un velo violeta oscuro que crece hacia la derecha
 * detrás del camino (tapa el cielo y las colinas, no a Inti ni al árbol inclinado) y una
 * niebla baja entre los troncos. Se tiñe con la hora como lo demás.
 */
function buildDarkForest(scene, level) {
  const { from, fade = 700 } = level.darkForest;
  const to = level.width;
  const bottom = level.groundY + 10;
  const shade = scene.add.graphics().setDepth(PARALLAX_DEPTH.NEAR + 2);
  // Entrada: de transparente a oscuro en `fade` px; después, oscuro parejo.
  shade.fillGradientStyle(0x150f20, 0x150f20, 0x150f20, 0x150f20, 0, 0.93, 0, 0.93);
  shade.fillRect(from, 0, fade, bottom);
  shade.fillStyle(0x150f20, 0.93);
  shade.fillRect(from + fade, 0, to - from - fade + 200, bottom);
  // Delante de los troncos oscuros, una segunda penumbra más suave y niebla al pie.
  const veil = scene.add.graphics().setDepth(PARALLAX_DEPTH.NEAR + 4);
  veil.fillGradientStyle(0x2a2038, 0x2a2038, 0x2a2038, 0x2a2038, 0, 0.45, 0, 0.45);
  veil.fillRect(from + 200, 0, fade, bottom);
  veil.fillStyle(0x2a2038, 0.45);
  veil.fillRect(from + 200 + fade, 0, to - from - fade, bottom);
  const key = radialTexture(scene, 'niebla-capas', 160, COLOR.MOON, 0.3);
  for (let x = from + 300; x < to + 200; x += 260) {
    scene.add
      .image(x, bottom - 40, key)
      .setScale(3.2, 0.7)
      .setAlpha(0.35)
      .setTint(0x8a7fae)
      .setDepth(PARALLAX_DEPTH.NEAR + 5);
  }
}

// ---------------------------------------------------------------- niebla

/**
 * Franja de bruma fija a la pantalla, de transparente (arriba, en `top`) a niebla (abajo, en
 * `bottom`), entre dos capas de profundidad. La hora del día la tiñe como al resto.
 */
function addGroundFog(scene, depth, top, bottom, strength) {
  const key = `bruma-pie-${Math.round(strength * 100)}`;
  if (!scene.textures.exists(key)) {
    const canvas = scene.textures.createCanvas(key, 4, 256);
    const ctx = canvas.getContext();
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    const c = Phaser.Display.Color.IntegerToColor(COLOR.MIST);
    gradient.addColorStop(0, `rgba(${c.red},${c.green},${c.blue},0)`);
    gradient.addColorStop(0.55, `rgba(${c.red},${c.green},${c.blue},${strength * 0.6})`);
    gradient.addColorStop(1, `rgba(${c.red},${c.green},${c.blue},${strength})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 4, 256);
    canvas.refresh();
  }
  scene.add
    .image(0, top, key)
    .setOrigin(0, 0)
    .setDisplaySize(GAME_WIDTH, bottom - top)
    .setScrollFactor(0)
    .setDepth(depth);
  // Debajo de la franja, niebla llena hasta el borde (la tapan el suelo y el primer plano).
  scene.add
    .rectangle(0, bottom - 1, GAME_WIDTH, GAME_HEIGHT - bottom + 1, COLOR.MIST, strength)
    .setOrigin(0, 0)
    .setScrollFactor(0)
    .setDepth(depth);
}

/** Bancos de niebla que pasan muy despacio a una profundidad. */
function addMist(scene, level, scroll, depth, y) {
  const key = radialTexture(scene, 'niebla-capas', 160, COLOR.MOON, 0.3);
  const rnd = new Phaser.Math.RandomDataGenerator([`niebla-${depth}`]);
  const span = scroll * (level.width - GAME_WIDTH) + GAME_WIDTH + 400; // lo que recorre esa capa
  const count = Math.ceil(span / 600);
  for (let i = 0; i < count; i += 1) {
    const puff = scene.add
      .image(rnd.between(-200, span), y + rnd.between(-30, 30), key)
      .setScale(rnd.realInRange(4, 7), rnd.realInRange(0.6, 1))
      .setAlpha(rnd.realInRange(0.35, 0.7))
      .setScrollFactor(scroll, 1)
      .setDepth(depth);
    scene.tweens.add({
      targets: puff,
      x: `+=${rnd.between(120, 260)}`,
      duration: rnd.between(18000, 30000),
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
}
