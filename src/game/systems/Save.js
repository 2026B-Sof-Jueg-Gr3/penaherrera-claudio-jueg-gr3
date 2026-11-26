// Guardado (flujo.md §3, skill `save-systems`): una sola partida en localStorage.
// Se guarda al prender o descansar en una fogata y al empezar cada nivel.
// Si el guardado está dañado o es de otra versión, no rompe el juego: se descarta.

const KEY = 'guagua.save.v1';
const VERSION = 1;

/** Estado inicial de un viaje nuevo. */
export function newSave(level = 0) {
  return {
    version: VERSION,
    level,
    fogata: null, //            { id, x } de la última fogata, o null (inicio del nivel)
    inventory: { azadon: false, piedras: 0, lena: 0, comida: 0, plantas: {} },
    taken: [], //               ids de objetos ya recogidos (no reaparecen)
    lit: [], //                 ids de fogatas ya prendidas
    dug: [], //                 x de la tierra blanda ya cavada
    stats: { hunger: 0.75, cold: 0, tiredness: 0, life: 5 },
    story: { day: 1, step: 0 }, // Fase 7: día y paso de la historia del nivel
    savedAt: null,
  };
}

/** Lee la partida guardada, o null si no hay o está dañada. */
export function loadSave() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data?.version !== VERSION || typeof data.level !== 'number') return null;
    return { ...newSave(data.level), ...data, inventory: { ...newSave().inventory, ...data.inventory } };
  } catch {
    return null;
  }
}

export function hasSave() {
  return loadSave() !== null;
}

/** Guarda. Devuelve false si el navegador no lo permite (modo privado, almacenamiento lleno). */
export function writeSave(data) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...data, version: VERSION, savedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

export function clearSave() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // sin almacenamiento: no hay nada que borrar
  }
}
