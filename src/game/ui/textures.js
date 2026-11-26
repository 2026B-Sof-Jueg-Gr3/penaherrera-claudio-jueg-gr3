// Texturas generadas por código que comparten varias escenas.

/**
 * Círculo con degradado radial: color sólido en el centro que se desvanece hacia el borde.
 * Sirve para sombras suaves detrás de los textos y para la niebla.
 * Devuelve la clave de la textura (se crea una sola vez).
 */
export function radialTexture(scene, key, radius, color, alpha) {
  if (scene.textures.exists(key)) return key;
  const canvas = scene.textures.createCanvas(key, radius * 2, radius * 2);
  const ctx = canvas.getContext();
  const r = (color >> 16) & 255;
  const g = (color >> 8) & 255;
  const b = color & 255;
  const gradient = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
  gradient.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
  gradient.addColorStop(0.6, `rgba(${r},${g},${b},${alpha * 0.55})`);
  gradient.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, radius * 2, radius * 2);
  canvas.refresh();
  return key;
}
