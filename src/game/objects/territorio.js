// El territorio de un enemigo (capítulo 1), como en Hollow Knight: un bloque del mapa del que no
// sale. Dentro pasea, descansa o duerme; solo ataca cuando Inti entra en él. Si Inti sale,
// el enemigo se queda en el borde mirándolo y vuelve a lo suyo.
//
// En los datos de la sala (data/chapters/quebrada.js), cada enemigo lleva `zona`:
//   { x1, x2 }            de dónde a dónde anda (los del suelo: su repisa o su tramo de suelo)
//   { x1, x2, y1, y2 }    el rectángulo donde vuela (el aleteo) o hasta dónde mira hacia arriba
// Sin y1/y2, un enemigo de suelo mira desde 300 px sobre su suelo hasta un poco por debajo.

/** El territorio de una definición de enemigo (con valores por defecto). */
export function zoneOf(def) {
  const z = def.zona ?? {};
  const y = def.y ?? 860;
  return {
    x1: z.x1 ?? def.from ?? def.x - 300,
    x2: z.x2 ?? def.to ?? def.x + 300,
    y1: z.y1 ?? y - 300,
    y2: z.y2 ?? y + 40,
  };
}

/** ¿El punto (x, y) está dentro del territorio (con `margin` px de holgura)? */
export function inZone(zone, x, y, margin = 0) {
  return x >= zone.x1 - margin && x <= zone.x2 + margin && y >= zone.y1 - margin && y <= zone.y2 + margin;
}

/** ¿Inti (sus pies y su centro) está dentro del territorio? */
export function intiInZone(zone, inti, margin = 0) {
  const b = inti.body;
  if (!b) return inZone(zone, inti.x, inti.y, margin);
  return inZone(zone, inti.x, b.bottom, margin) || inZone(zone, inti.x, b.center.y, margin);
}

/** Un punto al azar dentro del territorio (para pasear o volar). */
export function randomIn(zone, pad = 40) {
  const x = zone.x1 + pad + Math.random() * Math.max(0, zone.x2 - zone.x1 - pad * 2);
  const y = zone.y1 + pad + Math.random() * Math.max(0, zone.y2 - zone.y1 - pad * 2);
  return { x, y };
}

/** Mantiene un cuerpo dentro del territorio en x (y en y, si vuela): no sale nunca. */
export function keepInside(sprite, zone, { vertical = false } = {}) {
  const b = sprite.body;
  // Se corre el cuerpo (que es el que manda en la física) y el dibujo con él.
  const shift = (dx, dy) => {
    b.x += dx;
    b.y += dy;
    sprite.x += dx;
    sprite.y += dy;
  };
  if (sprite.x < zone.x1) {
    shift(zone.x1 - sprite.x, 0);
    if (b.velocity.x < 0) b.setVelocityX(0);
  } else if (sprite.x > zone.x2) {
    shift(zone.x2 - sprite.x, 0);
    if (b.velocity.x > 0) b.setVelocityX(0);
  }
  if (!vertical) return;
  if (sprite.y < zone.y1) {
    shift(0, zone.y1 - sprite.y);
    if (b.velocity.y < 0) b.setVelocityY(0);
  } else if (sprite.y > zone.y2) {
    shift(0, zone.y2 - sprite.y);
    if (b.velocity.y > 0) b.setVelocityY(0);
  }
}
