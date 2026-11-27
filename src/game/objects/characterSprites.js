import { CHARACTER_HEIGHT } from '../config/scale.js';

// Sprites animados de los personajes (Fase 6), entregados por el autor en
// src/assets/personajes/<personaje>/<animación>/NN_nombre.png: cuadros de 320 × 320, mirando
// a la derecha, todos con el mismo encuadre. El juego los voltea para la izquierda.
//
// Cada carpeta es una animación y sus cuadros van en el orden de su número. Si el autor
// regenera una carpeta con más o menos cuadros, la animación se ajusta sola. Si falta un
// personaje entero, su objeto usa la figura provisional.

const FILES = import.meta.glob('../../assets/personajes/*/*/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** Cuadros por personaje y carpeta, ordenados: { inti: { caminar: [url…] }, … } */
const ART = {};
for (const [path, url] of Object.entries(FILES).sort(([a], [b]) => a.localeCompare(b))) {
  const [character, folder] = path.split('/').slice(-3, -1);
  ((ART[character] ??= {})[folder] ??= []).push(url);
}

/**
 * Personajes: carpeta del autor, alto en pantalla (del punto más alto a los pies, medido en la
 * pose de espera) y animaciones. Cada animación: `folder` (por defecto, su nombre), `frames`
 * (números de cuadro a usar, si no son todos y en orden), `durations` (ms por cuadro; si hay
 * más cuadros que duraciones se repite la última) o `fps`, y `repeat` (-1 = sin fin).
 */
const CHARACTERS = {
  inti: {
    height: CHARACTER_HEIGHT.INTI,
    anims: {
      // Respira: quieto un rato, el poncho sube y baja.
      espera: { durations: [1500, 280, 320], repeat: -1 },
      // 4 cuadros por paso doble. A 240 px/s, 8 cuadros/s dan una zancada de ≈ 60 px por cuadro.
      caminar: { fps: 8, repeat: -1 },
      correr: { fps: 12, repeat: -1 },
      saltar: { fps: 1, repeat: 0 },
      caer: { fps: 1, repeat: 0 },
      // Golpe de azadón: preparación corta, golpe, recuperación (≈ 0.37 s).
      ataque: { folder: 'ataque_azadon', durations: [80, 150, 140], repeat: 0 },
      // Cavar en tierra blanda: levantar, bajar, recoger la tierra.
      cavar: { folder: 'trabajar_tierra', durations: [130, 170, 180], repeat: 0 },
      // Espantar: el mismo gesto, más lento y con fuerza (el golpe cae en el segundo cuadro).
      espantar: { folder: 'trabajar_tierra', durations: [200, 220, 220], repeat: 0 },
      // Agacharse (capítulo 1): inicio, descenso y agachado; se queda en el último cuadro.
      agacharse: { durations: [60, 70, 80], repeat: 0 },
      agachado: { folder: 'agacharse', frames: [3], fps: 1, repeat: 0 },
    },
  },
  wayra: {
    height: CHARACTER_HEIGHT.WAYRA,
    anims: {
      espera: { durations: [1600, 320, 700], repeat: -1 }, // neutral, respira, mueve las orejas
      caminar: { fps: 7, repeat: -1 },
      correr: { fps: 12, repeat: -1 },
      saltar: { fps: 1, repeat: 0 },
      caer: { fps: 1, repeat: 0 },
      // Pasta: baja la cabeza, arranca paja y mastica un rato (vuelve a comer y a masticar).
      pastorear: { frames: [1, 2, 3, 2, 3, 3], durations: [450, 500, 600, 500, 700, 900], repeat: -1 },
    },
  },
  // Inti montado en Wayra. `llama`: la llama se alinea con la de `wayra` (mismo tamaño, mismo
  // lugar), aunque el cuadro tenga otro tamaño o Inti dibujado al lado.
  wayra_montada: {
    llama: true,
    anims: {
      espera: { durations: [1500, 350], repeat: -1 },
      caminar: { fps: 7, repeat: -1 },
      correr: { fps: 12, repeat: -1 },
      saltar: { fps: 1, repeat: 0 },
      caer: { fps: 1, repeat: 0 },
    },
  },
  // Inti sube y baja de Wayra (hoja del autor, de montado a parado al lado). Subir es la misma
  // secuencia al revés. Se mide en el último cuadro, donde la llama está entera.
  wayra_subir: {
    llama: true,
    metricsFrame: ['bajar', 6],
    anims: {
      bajar: { durations: [110, 110, 110, 120, 130, 170], repeat: 0 },
      subir: { folder: 'bajar', frames: [6, 5, 4, 3, 2, 1], durations: [130, 120, 110, 110, 110, 140], repeat: 0 },
    },
  },
  // El ave que cruza el cielo (Lighting.js). Aletea unos cuadros y planea con las alas abiertas.
  condor: {
    height: 70, //   sin uso: el ave se escala según la distancia
    metricsFrame: ['volar', 2],
    anims: {
      volar: { fps: 7, repeat: -1 },
      planear: { folder: 'volar', frames: [2], fps: 1, repeat: 0 },
      subir: { fps: 7, repeat: -1 },
    },
  },
  // La abuelita, Mama Tránsito (hoja del autor, 2026-11-26): un poco más alta que Inti con su
  // sombrero. Camina de lado (mirando a la derecha); de pie y al hablar mira de frente.
  // Killa, la hermana (hojas del autor, 2026-11-26): correr (4), de pie, salto, caída y dos
  // gestos con el bastón (arco de luna y estrellas) para sus interludios.
  killa: {
    height: CHARACTER_HEIGHT.KILLA,
    anims: {
      espera: { fps: 1, repeat: 0 },
      correr: { fps: 10, repeat: -1 }, //   también caminar, más lento (timeScale)
      saltar: { fps: 1, repeat: 0 },
      caer: { fps: 1, repeat: 0 },
      magia_arco: { durations: [140, 120, 260, 200], repeat: 0 },
      magia_estrellas: { durations: [300, 220, 320, 400], repeat: 0 },
    },
  },
  abuelita: {
    height: Math.round(CHARACTER_HEIGHT.INTI * 1.1),
    anims: {
      espera: { frames: [1, 2], durations: [2800, 1400], repeat: -1 }, // quieta; se acomoda la manta
      caminar: { frames: [1, 2, 3, 2], fps: 5, repeat: -1 },
      hablar: { fps: 1, repeat: 0 }, //                                  señala mientras habla
    },
  },
  yana: {
    height: CHARACTER_HEIGHT.YANA,
    anims: {
      espera: { frames: [1, 2], durations: [1300, 400], repeat: -1 },
      atenta: { folder: 'espera', frames: [3], fps: 1, repeat: 0 }, //   orejas arriba: al ladrar
      caminar: { fps: 9, repeat: -1 },
      correr: { fps: 14, repeat: -1 },
      saltar: { fps: 1, repeat: 0 },
      caer: { fps: 1, repeat: 0 },
      // Olfatear: baja la cabeza, huele el suelo, avanza oliendo (y vuelve a oler).
      olfatear: { frames: [1, 2, 3, 2, 3], durations: [180, 320, 300, 320, 300], repeat: 0 },
      // Cavar: el hocico en la tierra, cuadro "oler el suelo" (aún no hay cuadros de cavar).
      cavar: { folder: 'olfatear', frames: [2], fps: 1, repeat: 0 },
    },
  },
};

/** Píxeles de pantalla que los pies se hunden en el pasto. */
export const FEET_SINK = 14;

const frameKey = (character, folder, index) => `${character}-${folder}-${index + 1}`;

/** Clave del cuadro `n` (desde 1) de una carpeta: para poses fijas. */
export function spriteFrame(character, folder, n = 1) {
  return frameKey(character, folder, n - 1);
}

/** ¿Llegaron los sprites de este personaje? Sin ellos, su objeto usa la figura provisional. */
export function hasSprites(scene, character) {
  const [folder, n] = CHARACTERS[character]?.metricsFrame ?? ['espera', 1];
  return scene.textures.exists(frameKey(character, folder, n - 1));
}

/** En el `preload()` de la escena: todos los cuadros de todos los personajes que haya. */
export function preloadCharacters(scene) {
  for (const [character, folders] of Object.entries(ART)) {
    if (!CHARACTERS[character]) continue; // enemigos, Bestia…: los carga spriteSets.js
    for (const [folder, urls] of Object.entries(folders)) {
      if (folder === 'atlas') continue; // hojas completas: no se usan
      urls.forEach((url, i) => {
        const key = frameKey(character, folder, i);
        if (!scene.textures.exists(key)) scene.load.image(key, url);
      });
    }
  }
}

/** Crea una vez las animaciones globales del personaje (las que tengan su carpeta). */
export function createAnims(scene, character) {
  for (const [name, def] of Object.entries(CHARACTERS[character].anims)) {
    const key = `${character}-${name}`;
    const folder = def.folder ?? name;
    const count = ART[character]?.[folder]?.length ?? 0;
    if (scene.anims.exists(key) || count === 0) continue;
    const numbers = (def.frames ?? Array.from({ length: count }, (_, i) => i + 1)).filter((n) => n <= count);
    const frames = numbers.map((n, i) => {
      const frame = { key: frameKey(character, folder, n - 1) };
      if (def.durations) frame.duration = def.durations[Math.min(i, def.durations.length - 1)];
      return frame;
    });
    scene.anims.create({ key, frames, frameRate: def.fps ?? 1, repeat: def.repeat });
  }
}

/** Duración total de una animación en milisegundos. */
export function animDuration(scene, character, name) {
  const anim = scene.anims.get(`${character}-${name}`);
  if (!anim) return 0;
  return anim.frames.reduce((sum, f) => sum + (f.duration || 1000 / anim.frameRate), 0);
}

const metricsCache = {};

/**
 * Medidas del dibujo en su cuadro (pose de espera, o `metricsFrame`): punto más alto, línea de
 * los pies, centro del cuerpo (de la mitad baja, sin orejas ni ala del sombrero) y la escala
 * que le da su alto en pantalla. Con ellas se fijan la escala, el punto de apoyo y la caja de
 * colisión. Para la llama también: la punta del hocico (`right`) y lo alto de las orejas
 * (`earTop`, en las columnas junto al hocico), que sirven para alinear sus otras hojas.
 */
export function spriteMetrics(scene, character) {
  if (metricsCache[character]) return metricsCache[character];
  const def = CHARACTERS[character];
  const [folder, n] = def.metricsFrame ?? ['espera', 1];
  const source = scene.textures.get(frameKey(character, folder, n - 1)).getSourceImage();
  const W = source.width;
  const H = source.height;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  const px = ctx.getImageData(0, 0, W, H).data;
  const solid = (x, y) => px[(y * W + x) * 4 + 3] > 60;
  let top = H;
  let bottom = -1;
  let right = -1;
  let left = W;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (solid(x, y)) {
        if (y < top) top = y;
        if (x > right) right = x;
        if (x < left) left = x;
        bottom = y;
      }
    }
  }
  bottom += 1;
  // Lo alto de las orejas: el primer dibujo en las columnas junto al hocico.
  const band = Math.round((bottom - top) * 0.25);
  let earTop = bottom;
  for (let y = top; y < bottom && earTop === bottom; y += 1) {
    for (let x = right - band; x <= right; x += 1) {
      if (solid(x, y)) {
        earTop = y;
        break;
      }
    }
  }
  // Centro del cuerpo: columnas con dibujo en la mitad baja de la figura.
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
  let scale = def.height / (bottom - top);
  let centerX = weight ? sum / weight : W / 2;
  if (def.llama) {
    // Misma llama que `wayra`: igual de alta (orejas a pezuñas) y el apoyo a la misma
    // distancia del hocico. Así no salta al cambiar de hoja (sola, montada, subiendo).
    const ref = spriteMetrics(scene, 'wayra');
    scale = (ref.scale * (ref.bottom - ref.earTop)) / (bottom - earTop);
    centerX = right - ((ref.right - ref.centerX) * ref.scale) / scale;
  }
  metricsCache[character] = { width: W, height: H, top, bottom, left, right, earTop, centerX, scale };
  return metricsCache[character];
}

/**
 * Prepara un sprite con física para un personaje: animaciones, escala, punto de apoyo en los
 * pies y caja de colisión de `body` (ancho × alto en pantalla), centrada en el cuerpo y
 * apoyada en los pies. Devuelve la escala.
 */
export function setupCharacterSprite(sprite, character, body) {
  const scene = sprite.scene;
  createAnims(scene, character);
  const m = spriteMetrics(scene, character);
  sprite.setOrigin(m.centerX / m.width, m.bottom / m.height).setScale(m.scale);
  const bw = body.width / m.scale;
  const bh = body.height / m.scale;
  // Los pies se dibujan FEET_SINK px por debajo de donde choca el cuerpo: así pisan dentro del
  // pasto (o del musgo de las rocas) y no parecen flotar sobre él.
  sprite.body.setSize(bw, bh).setOffset(m.centerX - bw / 2, m.bottom - bh - FEET_SINK / m.scale);
  return m.scale;
}
