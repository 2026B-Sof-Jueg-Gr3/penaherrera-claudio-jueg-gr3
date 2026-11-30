// Prepara la carpeta del juego para itch.io a partir de la compilación (npm run build → dist/).
//
// En itch.io el juego se abre desde el index.html de la raíz, pero en dist/ la raíz es la landing
// y el juego vive en jugar/. Por eso se copia dist/ entera a itch_build/ y:
//   - el index.html de la raíz se cambia por uno que entra directo a ./jugar/
//     (el juego carga sus recursos con ../, así que tienen que seguir en la raíz);
//   - en jugar/index.html se oculta el botón «volver al sitio», que en itch.io no tiene sentido.
//
// Uso: node scripts/preparar-itch.mjs   (lo usa también .github/workflows/itch.yml)

import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
const OUT = path.resolve('itch_build');

if (!fs.existsSync(path.join(DIST, 'jugar', 'index.html'))) {
  console.error('No hay compilación: primero ejecuta npm run build.');
  process.exit(1);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(DIST, OUT, { recursive: true });

fs.writeFileSync(
  path.join(OUT, 'index.html'),
  `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>GUAGUA</title>
<meta http-equiv="refresh" content="0; url=./jugar/index.html" />
<style>html,body{margin:0;height:100%;background:#0b0a14}</style>
</head>
<body><script>location.replace('./jugar/index.html');</script></body>
</html>
`,
);

const juego = path.join(OUT, 'jugar', 'index.html');
const html = fs.readFileSync(juego, 'utf8');
fs.writeFileSync(juego, html.replace('</head>', '<style>.back-to-site{display:none!important}</style></head>'));

// El PDF del GDD solo lo usa la landing: no hace falta dentro del juego.
fs.rmSync(path.join(OUT, 'GUAGUA_GDD_Oficial_Claudio_Penaherrera.pdf'), { force: true });

const archivos = fs.readdirSync(OUT, { recursive: true }).filter((f) => fs.statSync(path.join(OUT, f)).isFile()).length;
console.log(`Listo: itch_build/ con ${archivos} archivos.`);
