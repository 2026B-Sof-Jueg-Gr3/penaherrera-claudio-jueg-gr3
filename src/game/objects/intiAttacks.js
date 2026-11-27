import { preloadSets, makeAnim, hasSet, setFrame, frameMetrics } from './spriteSets.js';
import { spriteMetrics } from './characterSprites.js';

// Los ataques del azadón en ocho direcciones (cuadros del autor, 2026-11-26):
// src/assets/personajes/inti/ataques_direccionales/<suelo|aire>/<dirección>/<personaje|efecto>/.
// Cada dirección tiene tres cuadros del personaje (preparación, golpe, recuperación) y tres del
// efecto (inicio, barrido, disipación), alineados en el mismo cuadro de 512 px: el efecto se pone
// encima del personaje, en el mismo lugar.

/** Dirección → vector (x, y) del golpe, en pantalla (y hacia abajo). */
export const DIRS = {
  derecha: [1, 0],
  izquierda: [-1, 0],
  arriba: [0, -1],
  abajo: [0, 1],
  arriba_derecha: [0.72, -0.72],
  arriba_izquierda: [-0.72, -0.72],
  abajo_derecha: [0.72, 0.72],
  abajo_izquierda: [-0.72, 0.72],
};

/** ms por cuadro: preparación corta, golpe, recuperación. El golpe «llega» al empezar el 2.º. */
export const ATTACK_DURATIONS = [60, 110, 150];

const folder = (place, dir, layer) => `inti/ataques_direccionales/${place}/${dir}/${layer}`;

export function preloadIntiAttacks(scene) {
  preloadSets(scene, ['inti/ataques_direccionales']);
}

export function hasIntiAttacks() {
  return hasSet(folder('suelo', 'derecha', 'personaje'));
}

/**
 * Animaciones (personaje y efecto) de un ataque, con el apoyo y la escala para que el dibujo
 * quede donde está Inti: los pies en el mismo punto y el mismo tamaño que su pose de espera.
 * Devuelve null si faltan esos cuadros.
 */
export function attackAnims(scene, place, dir) {
  const person = `inti-atq-${place}-${dir}`;
  const fx = `${person}-fx`;
  const ok =
    makeAnim(scene, person, folder(place, dir, 'personaje'), { durations: ATTACK_DURATIONS, repeat: 0 }) &&
    makeAnim(scene, fx, folder(place, dir, 'efecto'), { durations: ATTACK_DURATIONS, repeat: 0 });
  if (!ok) return null;
  // Escala: el alto de Inti (del sombrero a los pies) en el golpe hacia adelante, contra su espera.
  const inti = spriteMetrics(scene, 'inti');
  const ref = frameMetrics(scene, setFrame(folder('suelo', 'derecha', 'personaje'), 2));
  const scale = (inti.scale * (inti.bottom - inti.top)) / (ref.bottom - ref.top);
  // Apoyo: los pies y el centro del cuerpo, medidos en la preparación del golpe hacia adelante
  // (en todos los cuadros Inti está en el mismo lugar; hacia abajo, lo más bajo es el azadón).
  const m = frameMetrics(scene, setFrame(folder('suelo', 'derecha', 'personaje'), 1));
  return { person, fx, scale, originX: m.centerX / m.width, originY: m.bottom / m.height };
}
