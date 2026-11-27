# Ataques direccionales de Inti

Cada dirección tiene dos capas. Reproduce los tres PNG de `personaje` y
`efecto` en orden numérico, en la misma posición. El azadón está dibujado
en el personaje y la estela dorada es una capa independiente.

- Preparación e inicio → golpe y barrido → recuperación y disipación.
- Punto de anclaje de los PNG nuevos de 512 × 512 px, medido desde la
  esquina superior izquierda: (256, 390). El fotograma de espera original
  de 320 × 320 px usa como referencia (140, 298). Mantén la misma escala.
- `aire/abajo` es el golpe vertical durante un salto o una caída. La hoja
  del azadón queda debajo de los pies en el segundo fotograma.
- Las direcciones hacia la izquierda se obtuvieron por espejo.
- Los PNG de estas carpetas son recursos visuales. El rebote al acertar
  con el golpe aéreo hacia abajo y la detección de impacto se implementan
  en el controlador del juego. El fotograma 02 sirve para activar la zona
  de impacto. Aplica un impulso ascendente al acertar en un objetivo que
  admita el rebote.

Como punto de partida, usa 55 ms para preparar, 65 ms para golpear y 90 ms
para recuperar. Ajusta esos tiempos a la sensación del juego.
