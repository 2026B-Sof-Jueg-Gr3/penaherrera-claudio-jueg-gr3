// Cuadros del autor en carpetas con subcarpetas (src/assets/personajes/**): los enemigos
// (<enemigo>/fotogramas/<animación>/NN.png), la Bestia y los caminantes
// (<personaje>/<animación>/<nombre>_NN.png) y los ataques de Inti
// (inti/ataques_direccionales/<suelo|aire>/<dirección>/<personaje|efecto>/NN_nombre.png).
//
// Un «juego» de cuadros es una carpeta con sus PNG, nombrado por su ruta sin «fotogramas»:
//   'sombra_del_pajonal/embestida', 'bestia_roja/succion_y_trago',
//   'dos_caminantes/caminante_robusto_killa/caminata', 'inti/ataques_direccionales/aire/abajo/efecto'.
// Las carpetas `atlas` (las hojas completas, con fondo) no se cargan: ya vienen en cuadros sueltos.
// Si falta una carpeta, quien la usa sigue con su dibujo provisional.

const FILES = import.meta.glob('../../assets/personajes/**/*.png', { eager: true, query: '?url', import: 'default' });

/** { 'sombra_del_pajonal/embestida': [url…] } en el orden del número de cada cuadro. */
const SETS = {};
for (const [path, url] of Object.entries(FILES).sort(([a], [b]) => a.localeCompare(b))) {
  const parts = path.split('/personajes/')[1].split('/');
  parts.pop(); // el archivo
  if (parts.includes('atlas')) continue;
  const name = parts.filter((p) => p !== 'fotogramas').join('/');
  (SETS[name] ??= []).push(url);
}

const keyOf = (set, i) => `set:${set}:${i + 1}`;

/** ¿Hay cuadros para este juego? */
export function hasSet(set) {
  return Boolean(SETS[set]?.length);
}

/** Clave de textura del cuadro `n` (desde 1). */
export function setFrame(set, n = 1) {
  return keyOf(set, n - 1);
}

/** En el preload(): carga los juegos cuyo nombre empieza con alguno de los prefijos. */
export function preloadSets(scene, prefixes) {
  for (const [set, urls] of Object.entries(SETS)) {
    if (!prefixes.some((p) => set.startsWith(p))) continue;
    urls.forEach((url, i) => {
      const key = keyOf(set, i);
      if (!scene.textures.exists(key)) scene.load.image(key, url);
    });
  }
}

/**
 * Crea (una vez) la animación `key` con los cuadros de un juego. `def`: `durations` (ms por
 * cuadro; la última se repite) o `fps`, `repeat` (-1 = sin fin) y `frames` (números a usar).
 * Devuelve si existe.
 */
export function makeAnim(scene, key, set, def = {}) {
  if (scene.anims.exists(key)) return true;
  const count = SETS[set]?.length ?? 0;
  if (!count || !scene.textures.exists(keyOf(set, 0))) return false;
  const numbers = (def.frames ?? Array.from({ length: count }, (_, i) => i + 1)).filter((n) => n <= count);
  const frames = numbers.map((n, i) => {
    const frame = { key: keyOf(set, n - 1) };
    if (def.durations) frame.duration = def.durations[Math.min(i, def.durations.length - 1)];
    return frame;
  });
  scene.anims.create({ key, frames, frameRate: def.fps ?? 1, repeat: def.repeat ?? -1 });
  return true;
}

/**
 * Prepara un sprite con los cuadros del autor: crea sus animaciones (`<base>:<nombre>`), lo escala
 * para que el dibujo de `ref` (por defecto el primer cuadro de 'reposo') mida `height` px en
 * pantalla, y fija el apoyo (los pies, o el centro si vuela) y la caja de choque `body`
 * (ancho × alto en pantalla). Devuelve la escala, o 0 si faltan los cuadros (dibujo provisional).
 */
/**
 * `sink`: cuántos px de pantalla se hunden los pies bajo la línea del suelo del cuerpo (como Inti,
 * que se hunde ≈ 14 px en el pasto): sin eso, los dibujos con aire bajo las patas parecen flotar.
 */
export function setupArt(sprite, base, anims, { height, body, ref = 'reposo', center = false, sink = 0 }) {
  const scene = sprite.scene;
  if (!hasSet(`${base}/${ref}`) || !scene.textures.exists(setFrame(`${base}/${ref}`, 1))) return 0;
  for (const [name, def] of Object.entries(anims)) makeAnim(scene, `${base}:${name}`, `${base}/${def.folder ?? name}`, def);
  const m = frameMetrics(scene, setFrame(`${base}/${ref}`, 1));
  const scale = height / (m.bottom - m.top);
  sprite.setTexture(setFrame(`${base}/${ref}`, 1));
  sprite.setOrigin(m.centerX / m.width, center ? m.centerY / m.height : m.bottom / m.height).setScale(scale);
  if (sprite.body && body) {
    const bw = body.width / scale;
    const bh = body.height / scale;
    const oy = (center ? m.centerY - bh / 2 : m.bottom - bh) - sink / scale;
    sprite.body.setSize(bw, bh, false).setOffset(m.centerX - bw / 2, oy);
  }
  return scale;
}

const metrics = {};

/**
 * Medidas del dibujo en un cuadro: alto del contenido (`top`, `bottom`), ancho, y el centro de su
 * mitad baja (`centerX`, donde va el apoyo). Sirven para escalar y apoyar los pies en el suelo.
 */
export function frameMetrics(scene, textureKey) {
  if (metrics[textureKey]) return metrics[textureKey];
  const source = scene.textures.get(textureKey).getSourceImage();
  const W = source.width;
  const H = source.height;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  const px = ctx.getImageData(0, 0, W, H).data;
  let top = H;
  let bottom = -1;
  let left = W;
  let right = -1;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (px[(y * W + x) * 4 + 3] > 60) {
        if (y < top) top = y;
        bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  bottom += 1;
  let sum = 0;
  let weight = 0;
  const from = Math.round(top + (bottom - top) * 0.55);
  for (let y = from; y < bottom; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (px[(y * W + x) * 4 + 3] > 60) {
        sum += x;
        weight += 1;
      }
    }
  }
  metrics[textureKey] = { width: W, height: H, top, bottom, left, right, centerX: weight ? sum / weight : W / 2, centerY: (top + bottom) / 2 };
  return metrics[textureKey];
}
