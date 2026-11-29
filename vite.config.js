import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  // Rutas relativas: el juego compilado funciona en cualquier carpeta o hosting estático.
  base: './',
  server: {
    port: 5173,
    // En Windows, al copiar imágenes grandes el archivo queda bloqueado un instante y el
    // vigilante nativo de Vite se caía (EBUSY) aunque esperara a que terminara la escritura.
    // Revisar los archivos por sondeo no usa ese vigilante y no se cae.
    watch: { usePolling: true, interval: 400, awaitWriteFinish: { stabilityThreshold: 600, pollInterval: 100 } },
  },
  build: {
    // Phaser ocupa ~1.2 MB por sí solo; se separa para que el aviso de tamaño no tape errores reales.
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      // La raíz publica la landing y /jugar/ conserva el videojuego completo.
      input: {
        landing: resolve(projectRoot, 'index.html'),
        jugar: resolve(projectRoot, 'jugar/index.html'),
      },
      output: { manualChunks: { phaser: ['phaser'] } },
    },
  },
});
