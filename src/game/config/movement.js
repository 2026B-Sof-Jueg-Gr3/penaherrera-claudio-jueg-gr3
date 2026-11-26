// Constantes de movimiento de Inti (mecanicas.md §7), derivadas con el método de la skill
// `platformer`: se eligen altura y tiempo hasta la cima, y de ahí salen gravedad y velocidad.
//   altura h = 190 px (1.6 H) · tiempo a la cima t = 0.35 s
//   gravedad de subida g = 2h / t² ≈ 3100 px/s² · velocidad de salto v = 2h / t ≈ 1086 px/s
// Valores de partida: se ajustan jugando.

const H = 190;
const T = 0.35;

export const MOVE = Object.freeze({
  TICK_RATE: 60, //                   paso fijo de la física (main.js)

  WALK_SPEED: 240, //                 2 H/s
  RUN_SPEED: 400, //                  3.3 H/s
  GROUND_ACCEL: 4800, //              llega a correr en ≈ 0.08 s
  GROUND_DECEL: 6000, //              frena casi en seco al soltar
  AIR_CONTROL: 0.65, //               fracción de la aceleración en el aire

  JUMP_VELOCITY: -(2 * H) / T, //     ≈ -1086 (negativo = arriba)
  RISE_GRAVITY: (2 * H) / (T * T), // ≈ 3102
  FALL_GRAVITY_MULT: 1.9, //          cae más rápido de lo que sube: salto firme, no flotante
  MAX_FALL_SPEED: 1100, //            ≈ 18 px por paso: no atraviesa el suelo
  JUMP_CUT: 0.45, //                  al soltar mientras sube: salto corto
  APEX_HANG: 0.5, //                  media gravedad cerca de la cima si se mantiene el botón
  APEX_THRESHOLD: 0.3, //             "cerca de la cima": |vy| < 40 % de la velocidad de salto

  CLIMB_SPEED: 190, //                trepar: px/s arriba y abajo
  CLIMB_JUMP_X: 320, //               salto desde la pared: empuje hacia afuera
  CLIMB_JUMP_MULT: 0.8, //            y un poco menos de altura que un salto normal
  PUSH_SPEED: 130, //                 caminar empujando una piedra

  COYOTE_TICKS: 6, //                 0.1 s para saltar tras dejar un borde
  BUFFER_TICKS: 7, //                 0.12 s: un salto pulsado antes de tocar el suelo cuenta
});
