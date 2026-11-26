import { defineConfig } from 'vite';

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
      output: { manualChunks: { phaser: ['phaser'] } },
    },
  },
});
