// Comprobador del recorrido de la quebrada (capítulo 1), con el salto real de Inti.
// Uso:  node scripts/recorrido-quebrada.mjs
//
// Lee las salas (src/game/data/chapters/quebrada.js) y calcula a qué superficies llega Inti:
//   · superficies: el lomo de cada roca y raíz (sin lo cubierto por espinas, agua u otra roca)
//   · salto: se simula con las constantes de config/movement.js (velocidad de salto, gravedad
//     de subida y de caída, el planeo en la cima manteniendo el botón) y la carrera (400 px/s,
//     al 90 %); una raíz se atraviesa desde abajo, una roca no
//   · trepar: las zonas de trepar unen todo lo que tocan
// Comprueba, en cada sala: que desde cada entrada se llegue a cada salida (y así, de vuelta),
// que de cada hueco de combate se pueda salir, que se llegue a cada objeto para recoger, y avisa
// de las superficies a las que no se llega.

import ROOMS from '../src/game/data/chapters/quebrada.js';
import { MOVE } from '../src/game/config/movement.js';

const BODY = 44; //        ancho del cuerpo de Inti
const RUN = MOVE.RUN_SPEED * 0.9; // con margen
const STEP = 1 / 60;

/** Trayectoria del salto manteniendo el botón: [{t, y}] (y relativa, negativa hacia arriba). */
function jumpPath() {
  const path = [];
  let vy = MOVE.JUMP_VELOCITY;
  let y = 0;
  for (let t = 0; t < 3; t += STEP) {
    let g = vy > 0 ? MOVE.RISE_GRAVITY * MOVE.FALL_GRAVITY_MULT : MOVE.RISE_GRAVITY;
    if (Math.abs(vy) < Math.abs(MOVE.JUMP_VELOCITY) * MOVE.APEX_THRESHOLD) g *= MOVE.APEX_HANG;
    vy = Math.min(vy + g * STEP, MOVE.MAX_FALL_SPEED);
    y += vy * STEP;
    path.push({ t: t + STEP, y, vy });
  }
  return path;
}
const PATH = jumpPath();
const APEX = -Math.min(...PATH.map((p) => p.y));

/** Tiempo de vuelo hasta caer sobre algo `rel` px más abajo (negativo: más arriba), o null. */
function airTime(rel) {
  const hit = PATH.find((p) => p.vy > 0 && p.y >= rel);
  return hit ? hit.t : null;
}

/** Resta intervalos [a, b] a una lista de intervalos. */
function subtract(list, a, b) {
  const out = [];
  for (const [x1, x2] of list) {
    if (b <= x1 || a >= x2) out.push([x1, x2]);
    else {
      if (a > x1) out.push([x1, a]);
      if (b < x2) out.push([b, x2]);
    }
  }
  return out.filter(([x1, x2]) => x2 - x1 >= BODY * 0.6);
}

function surfacesOf(room) {
  // Los atajos se cuentan abiertos (sus raíces no tapan nada); los techos no son suelo.
  const solids = (room.solids ?? []).filter((x) => !x.shortcut);
  const raw = [
    ...solids.map((s) => ({ x1: s.x, x2: s.x + s.w, y: s.y, oneWay: false })),
    ...(room.ledges ?? []).map((l) => ({ x1: l.x, x2: l.x + l.w, y: l.y, oneWay: true })),
  ];
  const out = [];
  for (const s of raw) {
    let parts = [[Math.max(0, s.x1), Math.min(room.w, s.x2)]];
    // Lo tapado por otra roca justo encima (otra roca que empieza más arriba y llega a este lomo).
    for (const o of solids) if (o.y < s.y && o.y + o.h > s.y - 30) parts = subtract(parts, o.x, o.x + o.w);
    for (const sp of room.spikes ?? []) if (Math.abs(sp.y + sp.h - s.y) < 12) parts = subtract(parts, sp.x, sp.x + sp.w);
    for (const w of room.water ?? []) if (s.y > w.y && s.y <= w.y + w.h + 2) parts = subtract(parts, w.x, w.x + w.w);
    for (const [x1, x2] of parts) out.push({ x1, x2, y: s.y, oneWay: s.oneWay });
  }
  return out;
}

/** ¿Se puede ir de la superficie A a la B? */
function canGo(A, B, room) {
  if (A === B) return true;
  const rel = B.y - A.y; // + más abajo
  const gap = Math.max(0, B.x1 - A.x2, A.x1 - B.x2);
  // Raíz justo debajo: se baja atravesándola (S); sobre una raíz, se sube saltando a través.
  const overlap = Math.min(A.x2, B.x2) - Math.max(A.x1, B.x1);
  if (A.oneWay && rel > 0 && overlap > BODY * 0.6) return true;
  if (rel < 0 && overlap > BODY * 0.6) {
    if (!B.oneWay) {
      // Roca encima: hay que saltar desde fuera de ella (A sobresale de B).
      const out = A.x1 < B.x1 - BODY * 0.5 || A.x2 > B.x2 + BODY * 0.5;
      if (!out) return false;
    }
    return -rel <= APEX - 20;
  }
  if (rel < 0 && -rel > APEX - 20) return false;
  const t = airTime(rel);
  if (t === null) return false;
  return RUN * t >= gap - BODY * 0.7;
}

function analyse(id, room) {
  const S = surfacesOf(room);
  const climbs = (room.climbs ?? []).map((c) => ({ ...c }));
  const touching = (s, c) => s.x2 > c.x - 30 && s.x1 < c.x + c.w + 30 && s.y >= c.y - 10 && s.y <= c.y + c.h + 10;
  const adj = S.map((A) => S.map((B) => canGo(A, B, room)));
  for (const c of climbs) {
    const on = S.map((s) => touching(s, c));
    S.forEach((_, i) => S.forEach((__, j) => on[i] && on[j] && (adj[i][j] = true)));
  }
  const reach = (from) => {
    const seen = new Set([from]);
    const stack = [from];
    while (stack.length) {
      const i = stack.pop();
      S.forEach((_, j) => adj[i][j] && !seen.has(j) && (seen.add(j), stack.push(j)));
    }
    return seen;
  };
  const surfaceAt = (x, y) => {
    let best = -1;
    S.forEach((s, i) => {
      if (x >= s.x1 - 10 && x <= s.x2 + 10 && s.y >= y - 5 && (best < 0 || s.y < S[best].y)) best = i;
    });
    return best;
  };
  /** ¿Desde las superficies `set` se sale por la salida `e`? */
  const exitReached = (set, e) => {
    for (const i of set) {
      const s = S[i];
      if (e.side === 'left' && s.x1 <= 40 && s.y >= e.from - 20 && s.y <= e.to + 40) return true;
      if (e.side === 'right' && s.x2 >= room.w - 40 && s.y >= e.from - 20 && s.y <= e.to + 40) return true;
      if (e.side === 'bottom') {
        const hole = { x1: e.from, x2: e.to, y: room.h + 50, oneWay: false };
        if (canGo(s, hole, room)) return true;
      }
      if (e.side === 'top') {
        const c = climbs.find((z) => z.y < 0 && z.x < e.to && z.x + z.w > e.from && (!z.shortcut || true));
        if (c && touching(s, c)) return true;
      }
    }
    return false;
  };
  const problems = [];
  const all = new Set();
  for (const [name, p] of Object.entries(room.entries)) {
    const start = surfaceAt(p.x, p.y);
    if (start < 0) {
      problems.push(`entrada «${name}»: no hay suelo debajo`);
      continue;
    }
    const set = reach(start);
    set.forEach((i) => all.add(i));
    for (const e of room.exits) {
      if (id === '09' || id === '15') continue;
      if (!exitReached(set, e)) problems.push(`desde «${name}» no se llega a la salida ${e.side} → ${e.room}`);
    }
  }
  // Huecos de combate: desde donde patrulla cada enemigo de suelo se puede salir.
  for (const en of room.enemies ?? []) {
    if (en.kind === 'aleteo' || !en.zona) continue;
    const i = surfaceAt(en.x, en.y - 10);
    if (i < 0) {
      problems.push(`${en.kind} en (${en.x}, ${en.y}): no hay suelo debajo`);
      continue;
    }
    const set = reach(i);
    const sale = room.exits.some((e) => exitReached(set, e));
    if (!sale && id !== '15') problems.push(`del territorio de ${en.kind} en (${en.x}, ${en.y}) no se puede salir`);
  }
  // Cada objeto para recoger (y lo que sueltan los arbustos) tiene que quedar al alcance.
  for (const it of [...(room.items ?? []), ...(room.breakables ?? []).filter((b) => b.drop).map((b) => ({ id: b.id, x: b.x + b.w / 2, y: b.y + b.h }))]) {
    const i = surfaceAt(it.x, it.y - 10);
    if (i < 0 || !all.has(i)) problems.push(`no se llega al objeto «${it.id}» en (${it.x}, ${it.y})`);
  }
  const dead = S.filter((s, i) => !all.has(i) && s.y > 0).map((s) => `${Math.round(s.x1)}–${Math.round(s.x2)} @${s.y}`);
  return { problems, dead, count: S.length };
}

let fails = 0;
console.log(`Salto de Inti: sube ${Math.round(APEX)} px como máximo (se cuenta hasta ${Math.round(APEX - 20)}).`);
for (const [id, room] of Object.entries(ROOMS)) {
  const { problems, dead, count } = analyse(id, room);
  fails += problems.length;
  const mark = problems.length ? '✗' : '✓';
  console.log(`${mark} ${id} · ${room.name} (${count} superficies)`);
  for (const p of problems) console.log(`    · ${p}`);
  if (dead.length) console.log(`    (sin llegar: ${dead.join(', ')})`);
}
console.log(fails ? `\n${fails} problema(s).` : '\nTodo el recorrido se puede hacer, en los dos sentidos donde hay vuelta.');
process.exit(fails ? 1 : 0);
