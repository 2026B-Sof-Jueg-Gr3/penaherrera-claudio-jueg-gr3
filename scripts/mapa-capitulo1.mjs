// Mapa general del capítulo 1 (la quebrada), al estilo de Hollow Knight: todas las salas unidas
// en un solo plano, cada una a su tamaño real y pegada a sus vecinas justo donde están los pasos.
// Dentro de cada sala se dibuja su terreno (roca, raíces, agua, espinas) en tinta.
//
// Uso:  node scripts/mapa-capitulo1.mjs
// Sale en: docs/arte/mapa_capitulo1.svg
//
// Las salas del juego se diseñaron cada una por su lado: sus aberturas no calzan como un solo
// plano (pegadas una a otra se pisarían). Como en el mapa de Hollow Knight, cada sala va a su tamaño
// real en su lugar (por altura y columna), y las une un túnel desde cada abertura real hasta la
// abertura de la sala vecina.

import fs from 'node:fs';
import path from 'node:path';
import ROOMS, { ROWS } from '../src/game/data/chapters/quebrada.js';

const OPP = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

/** Dónde va cada sala (esquina de arriba a la izquierda, en píxeles del juego). */
const POS = {
  '01': [0, 0], '02': [4440, 0], '03': [8880, 0],
  '04': [0, 1700], '05': [4440, 1700], '06': [8880, 1700],
  '07': [1500, 3400], '08': [6260, 4400], '09': [9000, 5600],
  '10': [2620, 8300], '11': [7060, 8300], '12': [11500, 8300],
  '13': [9900, 9980], '14': [14340, 9980], '15': [18780, 9980],
};
const pos = Object.fromEntries(Object.entries(POS).map(([id, [x, y]]) => [id, { x, y }]));
const ids = Object.keys(ROOMS);
const missing = ids.filter((id) => !pos[id]);
if (missing.length) throw new Error('Salas sin lugar: ' + missing.join(', '));

// Revisa que ninguna sala se pise con otra.
for (const a of ids) {
  for (const b of ids) {
    if (a >= b) continue;
    const A = { ...pos[a], w: ROOMS[a].w, h: ROOMS[a].h };
    const B = { ...pos[b], w: ROOMS[b].w, h: ROOMS[b].h };
    const ox = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x);
    const oy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y);
    if (ox > 4 && oy > 4) console.warn(`Aviso: la ${a} y la ${b} se pisan (${ox | 0} × ${oy | 0} px)`);
  }
}

// ---------------------------------------------------------------- dibujo

const S = 0.1; // 1 px del mapa = 10 px del juego
const PAD = 90;
const minX = Math.min(...ids.map((id) => pos[id].x));
const minY = Math.min(...ids.map((id) => pos[id].y));
const maxX = Math.max(...ids.map((id) => pos[id].x + ROOMS[id].w));
const maxY = Math.max(...ids.map((id) => pos[id].y + ROOMS[id].h));
const W = (maxX - minX) * S + PAD * 2 + 120; // + margen para los nombres de las alturas
const H = (maxY - minY) * S + PAD * 2 + 70;
const X = (v) => +((v - minX) * S + PAD).toFixed(1);
const Y = (v) => +((v - minY) * S + PAD + 50).toFixed(1);
const L = (v) => +(v * S).toFixed(1);

// Paleta de pergamino y tinta (como el mapa de Hollow Knight), con un tono por altura.
const INK = '#2a2236';
const PAPER = '#e8dcc2';
const ZONE = ['#f3ead2', '#ece0c6', '#e4d6bc', '#dccfb8', '#d3c4ad'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const out = [];
out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W | 0}" height="${H | 0}" viewBox="0 0 ${W | 0} ${H | 0}" font-family="Georgia, 'Times New Roman', serif">`);
out.push(`<rect width="100%" height="100%" fill="${PAPER}"/>`);
out.push(`<text x="${PAD}" y="${PAD - 20}" font-size="34" fill="${INK}" font-style="italic">Capítulo 1 · La quebrada</text>`);
out.push(`<text x="${PAD}" y="${PAD + 12}" font-size="15" fill="${INK}" opacity="0.7">15 salas unidas a escala · 1 : 10</text>`);

// Franja de cada altura (fila del mapa), detrás de las salas.
for (let row = 0; row < ROWS.length; row += 1) {
  const inRow = ids.filter((id) => ROOMS[id].map.row === row);
  if (!inRow.length) continue;
  const top = Math.min(...inRow.map((id) => pos[id].y));
  out.push(`<text x="${W - PAD + 10}" y="${Y(top) + 22}" font-size="15" fill="${INK}" opacity="0.55" text-anchor="end" font-style="italic">${esc(ROWS[row])}</text>`);
}

// ---------------------------------------------------------------- túneles entre salas

const DIR = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };
/** Punto medio de una abertura en el borde de la sala (en el mundo), y hacia dónde sale. */
function door(id, side, from, to) {
  const r = ROOMS[id];
  const p = pos[id];
  const mid = (from + to) / 2;
  const pt = { top: [p.x + mid, p.y], bottom: [p.x + mid, p.y + r.h], left: [p.x, p.y + mid], right: [p.x + r.w, p.y + mid] }[side];
  return { pt, dir: DIR[side], width: to - from };
}
/** La abertura de llegada en B: su salida de vuelta o, si es un paso sin vuelta, su entrada. */
function arrival(e, fromId) {
  const B = ROOMS[e.room];
  const back = B.exits.find((x) => x.room === fromId && x.side === OPP[e.side]);
  if (back) return door(e.room, back.side, back.from, back.to);
  const entry = B.entries[e.entry];
  const side = OPP[e.side];
  const c = side === 'top' || side === 'bottom' ? entry.x : entry.y - 200;
  return door(e.room, side, c - 100, c + 100);
}
// Recorridos a mano donde el túnel tiene que rodear otra sala.
// (Se recorren desde la sala que nombra primero la clave.)
const VIA = { '06>12': [[10560, 5250], [13300, 5250]] };

const tunnels = [];
const done = new Set();
for (const id of ids) {
  for (const e of ROOMS[id].exits) {
    const key = [id, e.room].sort().join('-') + e.side.length;
    if (done.has([id, e.room].sort().join('-'))) continue;
    done.add([id, e.room].sort().join('-'));
    let a = door(id, e.side, e.from, e.to);
    let b = arrival(e, id);
    if (VIA[`${e.room}>${id}`]) [a, b] = [b, a]; // el túnel con recorrido va en el sentido de su clave
    const OUT = 260;
    const pa = [a.pt[0] + a.dir[0] * OUT, a.pt[1] + a.dir[1] * OUT];
    const pb = [b.pt[0] + b.dir[0] * OUT, b.pt[1] + b.dir[1] * OUT];
    let pts;
    const v = VIA[`${id}>${e.room}`] ?? VIA[`${e.room}>${id}`];
    if (v) {
      const first = a.dir[0] === 0 ? [pa[0], v[0][1]] : [v[0][0], pa[1]];
      const last = v[v.length - 1];
      const before = b.dir[0] === 0 ? [last[0], pb[1]] : [pb[0], last[1]];
      pts = [a.pt, pa, first, ...v, before, pb, b.pt];
    } else if (a.dir[0] === 0) {
      const my = (pa[1] + pb[1]) / 2;
      pts = [a.pt, pa, [pa[0], my], [pb[0], my], pb, b.pt];
    } else {
      const mx = (pa[0] + pb[0]) / 2;
      pts = [a.pt, pa, [mx, pa[1]], [mx, pb[1]], pb, b.pt];
    }
    tunnels.push({ pts, width: Math.min(a.width, 420), oneWay: e.oneWay, shortcut: e.shortcut });
  }
}
for (const t of tunnels) {
  const d = t.pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0])} ${Y(p[1])}`).join(' ');
  const w = Math.max(7, L(t.width) * 0.8);
  out.push(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 5}" stroke-linejoin="round"/>`);
  out.push(`<path d="${d}" fill="none" stroke="${t.shortcut ? '#ead9a6' : ZONE[1]}" stroke-width="${w}" stroke-linejoin="round"/>`);
  if (t.shortcut) out.push(`<path d="${d}" fill="none" stroke="#b8862b" stroke-width="2" stroke-dasharray="5 5"/>`);
}

// Las salas: fondo, terreno en tinta y contorno (abierto en cada salida).
for (const id of ids) {
  const r = ROOMS[id];
  const p = pos[id];
  const x = X(p.x);
  const y = Y(p.y);
  const w = L(r.w);
  const h = L(r.h);
  out.push(`<g>`);
  out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${ZONE[r.map.row] ?? ZONE[0]}"/>`);
  const clip = `c${id}`;
  out.push(`<clipPath id="${clip}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath><g clip-path="url(#${clip})">`);
  for (const wtr of r.water ?? []) out.push(`<rect x="${X(p.x + wtr.x)}" y="${Y(p.y + wtr.y)}" width="${L(wtr.w)}" height="${L(wtr.h)}" fill="#7d9fc4" opacity="0.8"/>`);
  for (const g of r.gravel ?? []) out.push(`<rect x="${X(p.x + g.x)}" y="${Y(p.y + g.y)}" width="${L(g.w)}" height="${L(g.h)}" fill="#b49b72" opacity="0.25"/>`);
  for (const s of r.solids) {
    if (s.shortcut) continue;
    out.push(`<rect x="${X(p.x + s.x)}" y="${Y(p.y + s.y)}" width="${L(s.w)}" height="${L(s.h)}" rx="1.5" fill="${INK}" opacity="0.82"/>`);
  }
  for (const l of r.ledges ?? []) out.push(`<rect x="${X(p.x + l.x)}" y="${Y(p.y + l.y)}" width="${L(l.w)}" height="2.4" fill="#8a5a2b"/>`);
  for (const s of r.spikes ?? []) out.push(`<rect x="${X(p.x + s.x)}" y="${Y(p.y + s.y) - 1}" width="${L(s.w)}" height="${Math.max(2.5, L(s.h))}" fill="#b0303a"/>`);
  out.push(`</g>`);

  // Contorno de la sala con los huecos de sus salidas.
  const sides = {
    top: [[p.x, p.y], [p.x + r.w, p.y], 'x'],
    bottom: [[p.x, p.y + r.h], [p.x + r.w, p.y + r.h], 'x'],
    left: [[p.x, p.y], [p.x, p.y + r.h], 'y'],
    right: [[p.x + r.w, p.y], [p.x + r.w, p.y + r.h], 'y'],
  };
  for (const [side, [a, b, axis]] of Object.entries(sides)) {
    const base = axis === 'x' ? p.x : p.y;
    const len = axis === 'x' ? r.w : r.h;
    const gaps = r.exits.filter((e) => e.side === side).map((e) => [Math.max(0, e.from), Math.min(len, e.to)]).sort((m, n) => m[0] - n[0]);
    let start = 0;
    const segs = [];
    for (const [g0, g1] of gaps) {
      if (g0 > start) segs.push([start, g0]);
      start = Math.max(start, g1);
    }
    if (start < len) segs.push([start, len]);
    for (const [s0, s1] of segs) {
      const p0 = axis === 'x' ? [base + s0, a[1]] : [a[0], base + s0];
      const p1 = axis === 'x' ? [base + s1, b[1]] : [b[0], base + s1];
      out.push(`<line x1="${X(p0[0])}" y1="${Y(p0[1])}" x2="${X(p1[0])}" y2="${Y(p1[1])}" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`);
    }
  }

  // Marcas: fogata, la Bestia, el jefe, el final.
  const mark = (mx, my, sym, color) => out.push(`<text x="${mx}" y="${my}" font-size="22" text-anchor="middle" fill="${color}">${sym}</text>`);
  if (r.fogata) mark(X(p.x + r.fogata.x), Y(p.y + r.fogata.y) - 6, '♨', '#c0601c');
  if (r.event === 'bestia') mark(x + w / 2, y + h * 0.42, '✦', '#a12b2b');
  if (r.event === 'fin') mark(x + w - 26, y + h * 0.42, '⚑', '#a12b2b');
  if ((r.enemies ?? []).some((e) => e.boss)) mark(x + w * 0.75, y + h * 0.42, '☠', '#a12b2b');

  // Nombre de la sala, arriba a la izquierda, sobre una etiqueta de papel.
  const label = `${id} · ${r.name}`;
  const lw = label.length * 7.3 + 14;
  out.push(`<rect x="${x + 6}" y="${y + 6}" width="${lw}" height="22" rx="3" fill="${PAPER}" opacity="0.92" stroke="${INK}" stroke-width="0.8"/>`);
  out.push(`<text x="${x + 13}" y="${y + 22}" font-size="14" fill="${INK}">${esc(label)}</text>`);
  out.push(`</g>`);
}

// Pasos especiales: sin vuelta (flecha roja) y atajos (punteado dorado), sobre la abertura.
for (const id of ids) {
  const r = ROOMS[id];
  const p = pos[id];
  for (const e of r.exits) {
    if (!e.oneWay && !e.shortcut) continue;
    if (e.shortcut && id > e.room) continue; // el atajo se dibuja una sola vez
    const mid = (e.from + e.to) / 2;
    const pt = {
      top: [p.x + mid, p.y],
      bottom: [p.x + mid, p.y + r.h],
      left: [p.x, p.y + mid],
      right: [p.x + r.w, p.y + mid],
    }[e.side];
    const d = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[e.side];
    const cx = X(pt[0]);
    const cy = Y(pt[1]);
    if (e.oneWay) {
      const tx = cx + d[0] * 16;
      const ty = cy + d[1] * 16;
      out.push(`<line x1="${cx - d[0] * 16}" y1="${cy - d[1] * 16}" x2="${tx}" y2="${ty}" stroke="#a12b2b" stroke-width="3"/>`);
      out.push(`<polygon points="${tx + d[0] * 8},${ty + d[1] * 8} ${tx - d[1] * 7},${ty + d[0] * 7} ${tx + d[1] * 7},${ty - d[0] * 7}" fill="#a12b2b"/>`);
    } else {
      out.push(`<circle cx="${cx}" cy="${cy}" r="9" fill="none" stroke="#b8862b" stroke-width="2.4" stroke-dasharray="3 3"/>`);
    }
  }
}

// Leyenda.
const ly = H - 34;
const items = [
  [`<rect x="0" y="-10" width="22" height="12" fill="${INK}" opacity="0.82"/>`, 'roca'],
  ['<rect x="0" y="-6" width="22" height="3" fill="#8a5a2b"/>', 'raíz (se atraviesa)'],
  ['<rect x="0" y="-7" width="22" height="5" fill="#b0303a"/>', 'espinas'],
  ['<rect x="0" y="-10" width="22" height="12" fill="#7d9fc4"/>', 'agua'],
  ['<polygon points="0,-9 0,1 14,-4" fill="#a12b2b"/>', 'sin vuelta'],
  ['<circle cx="10" cy="-4" r="8" fill="none" stroke="#b8862b" stroke-width="2.4" stroke-dasharray="3 3"/>', 'atajo'],
  ['<text x="10" y="2" font-size="20" text-anchor="middle" fill="#c0601c">♨</text>', 'fogata'],
  ['<text x="10" y="2" font-size="20" text-anchor="middle" fill="#a12b2b">☠</text>', 'jefe'],
  ['<text x="10" y="2" font-size="20" text-anchor="middle" fill="#a12b2b">✦</text>', 'la Bestia'],
];
let lx = PAD;
for (const [shape, name] of items) {
  out.push(`<g transform="translate(${lx},${ly})">${shape}<text x="30" y="0" font-size="15" fill="${INK}">${esc(name)}</text></g>`);
  lx += 30 + name.length * 8 + 34;
}
out.push('</svg>');

const file = path.resolve('docs/arte/mapa_capitulo1.svg');
fs.writeFileSync(file, out.join('\n'));
console.log(`Mapa: ${path.relative(process.cwd(), file)} (${W | 0} × ${H | 0})`);
for (const id of ids) console.log(id, pos[id].x, pos[id].y);
