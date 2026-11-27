// Guías de dibujo de la quebrada (capítulo 1): una imagen SVG por sala, a escala real, con todo
// lo que el arte tiene que respetar: la roca que se pisa, raíces, espinas, agua, grava, zonas de
// trepar, salidas, entradas, la fogata, lo que se rompe, lo que se recoge y los territorios.
// Sirve de plantilla para pintar encima cada capa (docs/arte/kit_capitulo1_quebrada.md).
//
// Uso:  node scripts/guias-quebrada.mjs
// Sale en: docs/arte/guias_quebrada/sala_XX.svg (y mapa.svg con todas juntas)

import fs from 'node:fs';
import path from 'node:path';
import ROOMS from '../src/game/data/chapters/quebrada.js';

const OUT = path.resolve('docs/arte/guias_quebrada');
const SCREEN = { w: 1920, h: 1080 };
// Color de fondo por altura (fila del mapa): de más luz arriba a más oscuro abajo.
const ROW = ['#cfd6e6', '#b9bfd6', '#a2a5c2', '#8e95ae', '#7a7690'];
const ROW_NAME = ['Borde', 'Cornisas', 'Pared media', 'Cauce', 'Fondo'];
const C = {
  roca: '#3b3346',
  atajo: '#c8792e',
  raiz: '#b5652a',
  espinas: '#d23c3c',
  agua: '#4f8fd6',
  grava: '#c9a76b',
  trepar: '#f2c230',
  salida: '#2fa84f',
  rompe: '#8a5a2b',
  objeto: '#f6e7a1',
  zona: '#7d4fb3',
  texto: '#1d1726',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rect = (r, fill, extra = '') => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${fill}" ${extra}/>`;
const text = (x, y, s, size = 34, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-family="Georgia, serif" ${/\bfill="/.test(extra) ? '' : `fill="${C.texto}"`} ${extra}>${esc(s)}</text>`;

/** Una sala entera, en coordenadas del juego (1 unidad = 1 px del mundo). */
function roomSvg(id, room, { standalone = true } = {}) {
  const { w, h } = room;
  const parts = [];
  parts.push(rect({ x: 0, y: 0, w, h }, ROW[room.map.row]));

  // Cuadrícula de pantallas (1920 × 1080): así se ve qué entra en cada encuadre.
  for (let x = 0; x < w; x += SCREEN.w) {
    for (let y = 0; y < h; y += SCREEN.h) {
      parts.push(`<rect x="${x}" y="${y}" width="${SCREEN.w}" height="${SCREEN.h}" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="4" stroke-dasharray="30 20"/>`);
      parts.push(text(x + 20, y + 44, `pantalla ${x / SCREEN.w + 1}·${y / SCREEN.h + 1}`, 30, 'fill-opacity="0.45"'));
    }
  }

  // Territorios de los enemigos (detrás de todo, muy suaves).
  for (const e of room.enemies ?? []) {
    const z = e.zone ?? e.zona;
    if (!z) continue;
    parts.push(`<rect x="${z.x1}" y="${z.y1}" width="${z.x2 - z.x1}" height="${z.y2 - z.y1}" fill="${C.zona}" fill-opacity="0.10" stroke="${C.zona}" stroke-opacity="0.5" stroke-width="3" stroke-dasharray="12 10"/>`);
    parts.push(text(z.x1 + 12, z.y1 + 34, `territorio · ${e.kind ?? e.type}${e.boss ? ' (jefe)' : ''}`, 26, `fill="${C.zona}"`));
  }

  for (const g of room.gravel ?? []) parts.push(rect(g, C.grava, 'fill-opacity="0.35"'));
  for (const s of room.solids) parts.push(rect(s, s.shortcut ? C.atajo : C.roca, s.shortcut ? 'stroke="#000" stroke-dasharray="16 10" stroke-width="4"' : ''));
  for (const l of room.ledges ?? []) parts.push(rect({ x: l.x, y: l.y, w: l.w, h: 22 }, C.raiz));
  for (const s of room.spikes ?? []) parts.push(rect(s, C.espinas));
  for (const a of room.water ?? []) parts.push(rect(a, C.agua, 'fill-opacity="0.75"'));
  for (const c of room.climbs ?? []) parts.push(rect(c, 'none', `stroke="${C.trepar}" stroke-width="6" stroke-dasharray="14 8"`));
  if (room.curtain) parts.push(rect(room.curtain, C.agua, 'fill-opacity="0.3"'));

  for (const b of room.breakables ?? []) {
    parts.push(rect(b, C.rompe, 'fill-opacity="0.75" stroke="#000" stroke-width="3" stroke-dasharray="8 6"'));
    parts.push(text(b.x, b.y - 12, `se rompe: ${b.kind}`, 26));
  }
  for (const k of room.knots ?? []) {
    parts.push(`<circle cx="${k.x}" cy="${k.y - 40}" r="26" fill="${C.atajo}" stroke="#000" stroke-width="3"/>`);
    parts.push(text(k.x + 34, k.y - 30, 'raíz que se suelta (E)', 26));
  }
  for (const it of room.items ?? []) {
    parts.push(`<polygon points="${it.x},${it.y - 70} ${it.x + 18},${it.y - 48} ${it.x},${it.y - 26} ${it.x - 18},${it.y - 48}" fill="${C.objeto}" stroke="#000" stroke-width="3"/>`);
    parts.push(text(it.x + 24, it.y - 40, it.name ?? it.type, 24));
  }
  if (room.fogata) {
    const f = room.fogata;
    parts.push(`<path d="M${f.x - 40},${f.y} L${f.x},${f.y - 90} L${f.x + 40},${f.y} Z" fill="#e07a2e" stroke="#000" stroke-width="3"/>`);
    parts.push(text(f.x + 50, f.y - 40, 'fogata', 28));
  }

  // Salidas: barras verdes sobre el borde, con la sala a la que llevan.
  for (const e of room.exits) {
    const len = e.to - e.from;
    const tag = `${e.oneWay ? '(sin vuelta) ' : ''}${e.shortcut ? '(atajo) ' : ''}→ sala ${e.room}`;
    if (e.side === 'left') parts.push(rect({ x: 0, y: e.from, w: 24, h: len }, C.salida), text(34, e.from + len / 2, tag, 30));
    if (e.side === 'right') parts.push(rect({ x: w - 24, y: e.from, w: 24, h: len }, C.salida), text(w - 34, e.from + len / 2, tag, 30, 'text-anchor="end"'));
    if (e.side === 'top') parts.push(rect({ x: e.from, y: 0, w: len, h: 24 }, C.salida), text(e.from + 10, 64, tag, 30));
    if (e.side === 'bottom') parts.push(rect({ x: e.from, y: h - 24, w: len, h: 24 }, C.salida), text(e.from + 10, h - 36, tag, 30));
  }

  // Entradas, con una silueta de Inti a escala (44 × 120) en la primera.
  Object.entries(room.entries).forEach(([name, p], i) => {
    if (i === 0) parts.push(rect({ x: p.x - 22, y: p.y - 120, w: 44, h: 120 }, '#e8c547', 'stroke="#000" stroke-width="3"'), text(p.x + 30, p.y - 128, 'Inti (120 px)', 24));
    parts.push(`<circle cx="${p.x}" cy="${p.y}" r="10" fill="#fff" stroke="#000" stroke-width="3"/>`);
    parts.push(text(p.x + 14, p.y - 14, `entrada «${name}»`, 22, 'fill-opacity="0.8"'));
  });

  for (const l of room.labels ?? []) {
    l.text.split('\n').forEach((line, i) => parts.push(text(l.x, l.y + i * 36, line, 30, 'font-style="italic" fill-opacity="0.85" text-anchor="middle"')));
  }

  const body = parts.join('\n');
  if (!standalone) return body;
  const head = 230;
  const scale = 0.25;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${(h + head) * scale}" viewBox="0 ${-head} ${w} ${h + head}">
<rect x="0" y="${-head}" width="${w}" height="${head}" fill="#f4efe4"/>
${text(30, -150, `Sala ${id} · ${room.name} · ${w} × ${h} px · altura: ${ROW_NAME[room.map.row]}`, 64, 'font-weight="bold"')}
${legend(30, -70)}
${body}
</svg>`;
}

function legend(x, y) {
  const items = [
    ['roca (se pisa)', C.roca], ['raíz (se atraviesa)', C.raiz], ['espinas', C.espinas], ['agua', C.agua],
    ['grava', C.grava], ['trepar', C.trepar], ['salida', C.salida], ['se rompe', C.rompe], ['atajo', C.atajo],
    ['se recoge', C.objeto], ['territorio', C.zona],
  ];
  return items
    .map(([name, color], i) => {
      const ix = x + i * 330;
      return `<rect x="${ix}" y="${y - 30}" width="40" height="40" fill="${color}" stroke="#000" stroke-width="2"/>${text(ix + 52, y, name, 30)}`;
    })
    .join('');
}

/** Todas las salas en su sitio del mapa (columna × fila), a escala. */
function mapSvg() {
  const CELL = { w: 4200, h: 3600 };
  const ids = Object.keys(ROOMS);
  const cols = Math.max(...ids.map((id) => ROOMS[id].map.col)) + 1;
  const rows = Math.max(...ids.map((id) => ROOMS[id].map.row)) + 1;
  const W = cols * CELL.w;
  const H = rows * CELL.h;
  const groups = ids.map((id) => {
    const r = ROOMS[id];
    const x = r.map.col * CELL.w + 180;
    const y = r.map.row * CELL.h + 260;
    return `<g transform="translate(${x},${y})">${text(0, -60, `${id} · ${r.name}`, 110, 'font-weight="bold"')}${roomSvg(id, r, { standalone: false })}</g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W / 10}" height="${H / 10}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#f4efe4"/>
${groups.join('\n')}
</svg>`;
}

fs.mkdirSync(OUT, { recursive: true });
for (const [id, room] of Object.entries(ROOMS)) {
  fs.writeFileSync(path.join(OUT, `sala_${id}.svg`), roomSvg(id, room));
}
fs.writeFileSync(path.join(OUT, 'mapa.svg'), mapSvg());
console.log(`Guías escritas en ${path.relative(process.cwd(), OUT)} (${Object.keys(ROOMS).length} salas y el mapa).`);
