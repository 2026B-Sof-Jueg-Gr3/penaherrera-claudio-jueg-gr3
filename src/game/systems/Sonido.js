// Sonido del juego: música andina, ambiente y efectos, todo sintetizado en el navegador
// (Web Audio), sin archivos. Sigue la skill audio-design:
//
//   · Buses: Master ← Música ← MúsicaDuck · Efectos · Ambiente · Interfaz. Cada sonido entra por
//     su bus; el volumen se maneja por bus (el valor 0..1 del ajuste se eleva al cuadrado: así el
//     cambio se oye en todo el recorrido y 0 es silencio). Ningún sonido va directo a la salida.
//   · Margen: el Master deja aire y lleva un limitador como red (no como mezcla).
//   · Agacharse la música (ducking) en un bus propio, entre Música y Master: no pisa el volumen
//     elegido por el jugador.
//   · Música adaptativa: estados (exploración, peligro, menú, escena) que cambian en la barra
//     siguiente con un fundido, y una capa de pulso (bombo y charango rasgueado) que sube con la
//     intensidad (enemigos despiertos cerca) y baja con histéresis.
//   · Efectos con variación de tono y volumen (sin el efecto «ametralladora») y con tope de voces.
//
// La música es un huayno: 2/4, escala pentatónica menor de mi (mi sol la si re), quena con
// vibrato y soplo, charango (cuerdas dobles en octava) y bombo legüero (parche y aro).
//
// Uso: Sonido.init() una vez; Sonido.musica('explora' | 'peligro' | 'menu' | 'escena' | null);
// Sonido.efecto('salto', { vol, x }); Sonido.ambiente({ viento, agua, fuego }); Sonido.attach(scene)
// para escuchar los eventos del juego ('hoe-hit', 'hurt', 'bark', 'sfx', …).

import ambienteUrl from '../../assets/audio/musica/ambiente.mp3?url';
import sala14Url from '../../assets/audio/musica/sala14.mp3?url';
import narrativa1Url from '../../assets/audio/musica/narrativa_01.mp3?url';
import narrativa2Url from '../../assets/audio/musica/narrativa_02.mp3?url';
import ladridoUrl from '../../assets/audio/efectos/ladrido.mp3?url';
import capitulo0Url from '../../assets/audio/efectos/capitulo_00.mp3?url';
import capitulo1Url from '../../assets/audio/efectos/capitulo_01.mp3?url';
import { GameAudio, mountAudioMenu } from '../ui/kitAudio/audio.js';
import '../ui/kitAudio/audio.css';


/**
 * Pistas grabadas (las que pasa el autor): suenan en vez de la música sintetizada en los estados
 * que las piden. «ambiente»: la música general (exploración y menú), recortada a 4 min de la
 * versión de 1 hora; se repite en bucle con un fundido cruzado de 6 s (sin corte audible).
 */
// sala14: «Cambio de Sonido Sala 14» (recortado a 4 min de 31); narrativa1 / narrativa2: las
// narrativas de los capítulos 0 («Narrativa 01», la apertura) y 1 («Narrativa 02», «Las malas
// lunas»).
const PISTAS = { ambiente: ambienteUrl, sala14: sala14Url, narrativa1: narrativa1Url, narrativa2: narrativa2Url };

/**
 * Efectos grabados del autor (suenan en vez del sintetizado del mismo nombre):
 *   ladrido      «Ladrido perro» (22 s con varios ladridos): al cargar se separa en ladridos
 *                sueltos y cada vez suena uno distinto (sin repetir el anterior)
 *   capitulo_00 / capitulo_01   al empezar el capítulo 0 y el 1 (≈ 6 s; la música se agacha)
 */
const GRABADOS = { ladrido: ladridoUrl, capitulo_00: capitulo0Url, capitulo_01: capitulo1Url };
/** Desde qué segundo empieza cada pista (la «Narrativa 01» trae 9 s de silencio al inicio). */
const PISTA_INICIO = { narrativa1: 9 };
const CRUCE = 6; //   segundos de fundido cruzado entre una vuelta y la siguiente
const NIVEL_PISTA = 0.55; // la pista grabada viene más fuerte que la sintetizada
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
const rand = (a, b) => a + Math.random() * (b - a);
/** Variación de tono: ± `semis` semitonos. */
const vary = (f, semis = 0.6) => f * 2 ** (rand(-semis, semis) / 12);

// Notas (MIDI). Mi menor pentatónica: E G A B D.
const E3 = 52, G3 = 55, A3 = 57, B3 = 59, D4 = 62, E4 = 64, G4 = 67, A4 = 69, B4 = 71, D5 = 74, E5 = 76, G5 = 79, A5 = 81;
const FS4 = 66, C4 = 60; // (fa# del acorde de re; do del de la menor)

/** Acordes del charango (cuatro notas, de grave a aguda). */
const ACORDES = {
  Em: [E4, G4, B4, E5],
  G: [G4, B4, D5, G5],
  D: [D4, FS4, A4, D5],
  Am: [A3, C4, E4, A4],
  B: [B3, D4 + 1, FS4, B4], // si mayor (re#): la dominante, para la tensión
};

/** Frases de quena: [nota MIDI | null (silencio), duración en negras]. Cada una, 4 compases de 2/4. */
const FRASES = {
  explora: [
    [[B4, 1], [D5, 0.5], [E5, 0.5], [D5, 1], [B4, 1], [A4, 0.5], [B4, 0.5], [G4, 1], [E4, 2]],
    [[E5, 1.5], [D5, 0.5], [B4, 1], [A4, 1], [G4, 0.5], [A4, 0.5], [B4, 1], [null, 2]],
    [[G4, 0.5], [A4, 0.5], [B4, 1], [D5, 1], [B4, 0.5], [A4, 0.5], [G4, 1], [E4, 1.5], [null, 0.5]],
  ],
  menu: [
    [[E5, 0.5], [E5, 0.25], [D5, 0.25], [B4, 0.5], [D5, 0.5], [E5, 1], [G5, 0.5], [E5, 0.5], [D5, 0.5], [B4, 0.5], [A4, 1], [B4, 2]],
    [[B4, 0.5], [B4, 0.25], [A4, 0.25], [G4, 0.5], [A4, 0.5], [B4, 1], [D5, 0.5], [B4, 0.5], [A4, 0.5], [G4, 0.5], [E4, 1], [E4, 2]],
  ],
  peligro: [
    [[E5, 0.5], [E5, 0.5], [G5, 0.5], [E5, 0.5], [D5, 0.5], [B4, 0.5], [D5, 1], [E5, 0.5], [E5, 0.5], [A5, 0.5], [G5, 0.5], [E5, 1], [D5 + 1, 1]],
    [[B4, 0.5], [B4, 0.5], [D5, 0.5], [B4, 0.5], [A4, 0.5], [G4, 0.5], [A4, 1], [B4, 0.5], [A4, 0.5], [G4, 0.5], [FS4, 0.5], [E4, 2]],
  ],
  escena: [
    [[E5, 3], [D5, 1], [B4, 4]],
    [[G4, 2], [A4, 2], [FS4, 2], [E4, 2]],
  ],
};

/** Cada estado: tempo, compases de su ronda de acordes, y qué toca cada instrumento. */
const ESTADOS = {
  explora: { pista: 'ambiente', bpm: 78, acordes: ['Em', 'Em', 'G', 'D', 'Em', 'Am', 'Em', 'Em'], quena: 0.8, arpegio: true, bombo: 'pulso', rasgueo: 'pulso', dron: false, cadaFrase: 2 },
  menu: { pista: 'ambiente', bpm: 92, acordes: ['Em', 'G', 'D', 'Em', 'Am', 'Em', 'B', 'Em'], quena: 0.9, arpegio: false, bombo: true, rasgueo: true, dron: false, cadaFrase: 1 },
  peligro: { pista: 'ambiente', bpm: 126, acordes: ['Em', 'Em', 'D', 'Em', 'Am', 'Em', 'B', 'B'], quena: 1, arpegio: false, bombo: true, rasgueo: true, dron: false, cadaFrase: 1 },
  sala14: { pista: 'sala14' },
  narrativa1: { pista: 'narrativa1' },
  narrativa2: { pista: 'narrativa2' },
  escena: { pista: 'sala14', bpm: 60, acordes: ['Em', 'Em', 'Am', 'B'], quena: 0.7, arpegio: false, bombo: 'latido', rasgueo: false, dron: false, cadaFrase: 1 },
};

class SonidoAndino {
  constructor() {
    this.ctx = null;
    // Los volúmenes los maneja el kit de audio del autor (src/game/ui/kitAudio): general, música y
    // efectos (0–100), silenciar y restablecer; se guardan en localStorage ('guagua.audio.v1').
    this.kit = new GameAudio('guagua.audio.v1');
    // Valores iniciales del autor: música 80 %, efectos 40 % (también al «Restablecer»). Se
    // aplican una vez a quien ya tenía ajustes guardados de antes.
    this.kit.defaults = { ...this.kit.defaults, music: 80, sfx: 40 };
    try {
      if (!window.localStorage.getItem('guagua.audio.iniciales.v2')) {
        Object.assign(this.kit.state, { music: 80, sfx: 40 });
        window.localStorage.setItem('guagua.audio.v1', JSON.stringify(this.kit.state));
        window.localStorage.setItem('guagua.audio.iniciales.v2', '1');
      }
    } catch {
      /* sin almacenamiento */
    }
    this.estado = null;
    this.pendiente = undefined;
    this.intensidad = 0;
    this.voces = 0;
  }

  /** Crea el contexto y los buses. El navegador lo deja sonar tras el primer toque o tecla. */
  init() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const gain = (v, to) => {
      const g = ctx.createGain();
      g.gain.value = v;
      if (to) g.connect(to);
      return g;
    };
    // Master: margen (0.8) y limitador (red de seguridad contra el recorte).
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    limiter.connect(ctx.destination);
    this.bus = {};
    this.bus.master = gain(0.8, limiter);
    this.bus.duck = gain(1, this.bus.master); //   el agachado, aparte del volumen del jugador
    // Música (volumen del jugador, del kit) → fundido (cambios de estado) → agachado → master.
    // (El fundido antes se hacía sobre el bus de música y lo dejaba en 1: tras silenciar, al
    // cambiar de pantalla la música volvía a sonar.)
    this.bus.fundido = gain(1, this.bus.duck);
    this.bus.musica = gain(1, this.bus.fundido);
    this.bus.efectos = gain(1, this.bus.master);
    this.bus.ambiente = gain(1, this.bus.master);
    this.bus.interfaz = gain(1, this.bus.master);
    // Capa de pulso de la música (sube con la intensidad).
    this.bus.pulso = gain(0, this.bus.musica);
    // Reverberación corta compartida (la quebrada: piedra y eco).
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.2, 2.5);
    this.bus.eco = gain(0.32, this.bus.master);
    this.reverb.connect(this.bus.eco);
    this.noise = this.noiseBuffer(2);
    // El kit le da a cada canal su volumen efectivo (general × canal, 0..1); aquí se eleva al
    // cuadrado (skill audio-design: así el cambio se oye en todo el recorrido) y va a su bus. Los
    // efectos, el ambiente y la interfaz siguen al canal de efectos.
    const aplicar = (buses) => (v) => {
      for (const b of buses) this.bus[b].gain.setTargetAtTime(v * v, ctx.currentTime, 0.05);
      for (const fn of this.oyentes ?? []) fn();
    };
    this.kit.register(aplicar(['musica']), 'music');
    this.kit.register(aplicar(['efectos', 'ambiente', 'interfaz']), 'sfx');

    // Desbloqueo: el navegador suspende el audio hasta que el jugador toca o pulsa algo.
    const resume = () => {
      if (ctx.state !== 'running') ctx.resume();
    };
    window.addEventListener('pointerdown', resume, { passive: true });
    window.addEventListener('keydown', resume);
    // M: silenciar / activar el sonido (el del kit: no cambia los niveles guardados).
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyM' || e.repeat || this.menuAbierto()) return;
      this.kit.mute();
    });
    // El panel de sonido del kit, sobre el juego (lo abre el botón ♪ del HUD y del menú).
    const host = document.getElementById('game');
    if (host) {
      this.toggle = document.createElement('button'); // (el kit pide un botón; el visible es el ♪ del juego)
      this.toggle.hidden = true;
      host.append(this.toggle);
      // Los íconos están en public/audio_kit/ (la raíz del sitio) y el juego vive en /jugar/:
      // se sube un nivel desde la página, igual que el fondo del menú (Preload.js). Con
      // BASE_URL ('./') se buscaban en /jugar/audio_kit/ y en GitHub Pages salían rotos.
      const iconos = new URL('../audio_kit/', window.location.href).href;
      this.menu = mountAudioMenu(host, this.kit, { assets: iconos, toggle: this.toggle });
    }
    // Reloj de la música: programa las notas un poco por delante (no depende de los fotogramas).
    this.timer = window.setInterval(() => this.tick(), 30);
    this.buffers = {};
    for (const name of Object.keys(PISTAS)) this.cargarPista(name);
    this.grabados = {};
    for (const name of Object.keys(GRABADOS)) this.cargarGrabado(name);
  }

  // ------------------------------------------------------------------ volumen

  /** Abre o cierra el panel de sonido del kit. */
  toggleMenu() {
    this.init();
    this.menu?.open(this.menu.root.querySelector('.audio-panel').hidden);
  }

  /** ¿Está abierto el panel? (mientras tanto, el juego no debería leer las teclas). */
  menuAbierto() {
    return Boolean(this.menu && !this.menu.root.querySelector('.audio-panel').hidden);
  }

  /** Avisa cuando cambian los volúmenes (el botón ♪ redibuja su estado). Devuelve cómo quitarlo. */
  onChange(fn) {
    (this.oyentes ??= new Set()).add(fn);
    return () => this.oyentes.delete(fn);
  }

  /** Estado del kit: { master, music, sfx, muted } (0–100). */
  get niveles() {
    return this.kit.state;
  }

  /** Agacha la música un momento (golpes fuertes, rugidos): -9 dB y vuelve en 0.6 s. */
  duck(seconds = 0.5) {
    if (!this.ctx) return;
    const g = this.bus.duck.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.35, t, 0.03);
    g.setTargetAtTime(1, t + seconds, 0.25);
  }

  // ------------------------------------------------------------------ piezas de síntesis

  noiseBuffer(seconds) {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  /** Respuesta de una sala de piedra (ruido que se apaga). */
  impulse(seconds, decay) {
    const ctx = this.ctx;
    const len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c += 1) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
    }
    return buf;
  }

  /** Fuente de ruido (desde un punto al azar del búfer). */
  noiseSrc(t, dur) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.start(t, rand(0, 1.5));
    src.stop(t + dur + 0.05);
    return src;
  }

  /** Envolvente: sube en `a`, se queda en `peak` y cae en `r` (exponencial). */
  env(g, t, peak, a, hold, r) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.setValueAtTime(Math.max(peak, 0.0002), t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
  }

  /** Conecta a un bus y, si `eco`, también a la reverberación. */
  out(node, bus, eco = 0) {
    node.connect(this.bus[bus]);
    if (eco > 0) {
      const send = this.ctx.createGain();
      send.gain.value = eco;
      node.connect(send);
      send.connect(this.reverb);
    }
  }

  // Instrumentos ----------------------------------------------------------------

  /** Quena: soplo y tono con vibrato que entra tarde (como al sostener la nota). */
  quena(t, f, dur, vel = 0.5, bus = 'musica') {
    const ctx = this.ctx;
    const amp = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    lp.connect(amp);
    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = f;
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = f * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.12;
    o1.connect(lp);
    o2.connect(g2).connect(lp);
    // Vibrato desde los 0.18 s.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.4;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(0, t + 0.18);
    depth.gain.linearRampToValueAtTime(f * 0.012, t + 0.45);
    lfo.connect(depth);
    depth.connect(o1.frequency);
    depth.connect(o2.frequency);
    // Soplo: ruido filtrado alrededor de la nota (fuerte al empezar).
    const breath = this.noiseSrc(t, dur + 0.2);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 2.2;
    bp.Q.value = 1.2;
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.exponentialRampToValueAtTime(0.09 * vel, t + 0.03);
    bg.gain.exponentialRampToValueAtTime(0.018 * vel, t + 0.15);
    bg.gain.setValueAtTime(0.018 * vel, t + dur);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
    breath.connect(bp).connect(bg).connect(amp);
    this.env(amp, t, 0.22 * vel, 0.06, Math.max(0.01, dur - 0.1), 0.18);
    this.out(amp, bus, 0.55);
    for (const o of [o1, o2, lfo]) {
      o.start(t);
      o.stop(t + dur + 0.4);
    }
  }

  /** Charango: cuerda pulsada (doble, en octava) con el brillo que se apaga. */
  charango(t, f, vel = 0.4, bus = 'musica', largo = 0.9) {
    const ctx = this.ctx;
    const amp = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    lp.frequency.setValueAtTime(5200, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + 0.35);
    lp.connect(amp);
    for (const [mult, det, g] of [[1, 0, 0.5], [1, 4, 0.35], [2, -3, 0.18]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f * mult;
      o.detune.value = det;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(t + largo + 0.1);
    }
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(0.16 * vel, t + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + largo);
    this.out(amp, bus, 0.3);
  }

  /** Rasgueo del charango: las cuatro cuerdas casi a la vez (hacia abajo o hacia arriba). */
  rasgueo(t, acorde, vel, abajo = true, bus = 'musica') {
    const notas = abajo ? acorde : [...acorde].reverse();
    notas.forEach((m, i) => this.charango(t + i * 0.014, midi(m), vel * (abajo ? 1 : 0.75), bus, 0.55));
  }

  /** Bombo legüero: parche grave (golpe al centro) o aro (golpe seco al borde). */
  bombo(t, fuerte = true, bus = 'musica', vel = 1) {
    const ctx = this.ctx;
    if (fuerte) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(115, t);
      o.frequency.exponentialRampToValueAtTime(46, t + 0.2);
      const g = ctx.createGain();
      this.env(g, t, 0.75 * vel, 0.004, 0.02, 0.42);
      o.connect(g);
      this.out(g, bus, 0.25);
      o.start(t);
      o.stop(t + 0.5);
    }
    // El cuero (y el aro, más seco y agudo).
    const n = this.noiseSrc(t, 0.2);
    const f = ctx.createBiquadFilter();
    f.type = fuerte ? 'lowpass' : 'bandpass';
    f.frequency.value = fuerte ? 700 : 2600;
    f.Q.value = fuerte ? 0.7 : 1.4;
    const g = ctx.createGain();
    this.env(g, t, (fuerte ? 0.3 : 0.22) * vel, 0.002, 0.005, fuerte ? 0.12 : 0.06);
    n.connect(f).connect(g);
    this.out(g, bus, 0.2);
  }

  /** Dron grave (la quebrada que respira): mi y si graves, con un filtro que se mueve lento. */
  startDron() {
    if (this.dron || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(0.09, t + 2);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    lp.Q.value = 4;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lg = ctx.createGain();
    lg.gain.value = 160;
    lfo.connect(lg).connect(lp.frequency);
    const oscs = [midi(E3 - 12), midi(B3 - 12), midi(E3)].map((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = i * 5 - 5;
      o.connect(lp);
      o.start(t);
      return o;
    });
    lp.connect(amp);
    this.out(amp, 'musica', 0.4);
    lfo.start(t);
    this.dron = { amp, oscs: [...oscs, lfo] };
  }

  stopDron() {
    if (!this.dron) return;
    const { amp, oscs } = this.dron;
    const t = this.ctx.currentTime;
    amp.gain.setTargetAtTime(0.0001, t, 0.6);
    for (const o of oscs) o.stop(t + 3);
    this.dron = null;
  }

  // ------------------------------------------------------------------ música

  /** Cambia el estado de la música (en el compás siguiente, con un fundido). null: silencio. */
  musica(estado) {
    this.init();
    if (!this.ctx || estado === this.estado || estado === this.pendiente) return;
    this.pendiente = estado;
  }

  /** Intensidad 0..1 (enemigos cerca): sube rápido, baja despacio (histéresis). */
  setIntensidad(v) {
    if (!this.ctx) return;
    const target = v > this.intensidad ? v : Math.max(v, this.intensidad - 0.004);
    this.intensidad = target;
    const pulso = this.estado && ESTADOS[this.estado].bombo === 'pulso' ? Math.min(1, target * 1.4) : 1;
    this.bus.pulso.gain.setTargetAtTime(pulso, this.ctx.currentTime, 0.4);
  }

  // ------------------------------------------------------------------ pistas grabadas

  /** Descarga y decodifica una pista (una vez). Si ya tocaba, empieza a sonar. */
  async cargarPista(name) {
    try {
      const data = await (await fetch(PISTAS[name])).arrayBuffer();
      this.buffers[name] = await this.ctx.decodeAudioData(data);
      if (this.estado && ESTADOS[this.estado].pista === name) this.startPista(name, this.ctx.currentTime + 0.1);
    } catch {
      /* sin la pista: sigue la música sintetizada */
    }
  }

  /** Carga un efecto grabado; el ladrido se separa en ladridos sueltos. */
  async cargarGrabado(name) {
    try {
      const data = await (await fetch(GRABADOS[name])).arrayBuffer();
      const buf = await this.ctx.decodeAudioData(data);
      this.grabados[name] = { buf, partes: name === 'ladrido' ? cortes(buf) : [[0, buf.duration]] };
    } catch {
      /* sin el archivo: sigue el sonido sintetizado */
    }
  }

  /** Toca un efecto grabado (una de sus partes, distinta de la anterior). */
  tocarGrabado(name, vol, bus) {
    const g = this.grabados[name];
    const partes = g.partes.length ? g.partes : [[0, g.buf.duration]];
    let i = Math.floor(Math.random() * partes.length);
    if (partes.length > 1 && i === g.ultima) i = (i + 1) % partes.length;
    g.ultima = i;
    const [desde, hasta] = partes[i];
    const src = this.ctx.createBufferSource();
    src.buffer = g.buf;
    src.playbackRate.value = name === 'ladrido' ? rand(0.95, 1.05) : 1; // (un poco de variación)
    const amp = this.ctx.createGain();
    amp.gain.value = vol;
    src.connect(amp);
    this.out(amp, bus, name === 'ladrido' ? 0.15 : 0);
    const t = this.ctx.currentTime + 0.005;
    src.start(t, desde, hasta - desde);
  }

  startPista(name, t) {
    if (this.pista?.name === name) return;
    this.stopPista(t);
    if (!this.buffers?.[name]) return; // aún cargando: empieza al terminar de cargar
    this.pista = { name, next: t, first: true, gains: [] };
  }

  stopPista(t = this.ctx.currentTime) {
    if (!this.pista) return;
    for (const { g, src } of this.pista.gains) {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0.0001, t, 0.5);
      src.stop(t + 3);
    }
    this.pista = null;
  }

  /** Programa la vuelta siguiente de la pista antes de que termine la actual (fundido cruzado). */
  tickPista(now) {
    const p = this.pista;
    if (!p) return;
    const buf = this.buffers[p.name];
    while (p.next < now + 1) {
      const t = p.next;
      const inicio = PISTA_INICIO[p.name] ?? 0;
      const dur = buf.duration - inicio;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      const fadeIn = p.first ? 2 : CRUCE;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(NIVEL_PISTA, t + fadeIn);
      g.gain.setValueAtTime(NIVEL_PISTA, t + dur - CRUCE);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      src.connect(g).connect(this.bus.musica);
      src.start(t, inicio);
      src.stop(t + dur + 0.1);
      p.gains = [...p.gains.filter((x) => x.end > now), { g, src, end: t + dur }];
      p.first = false;
      p.next = t + dur - CRUCE;
    }
  }

  /** Reloj: programa los compases que entran en la ventana de 0.15 s por delante. */
  tick() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    this.tickPista(now);
    if (this.nextBar === undefined || this.nextBar < now - 0.5) this.nextBar = now + 0.05;
    while (this.nextBar < now + 0.15) this.scheduleBar(this.nextBar);
  }

  /** Un compás de 2/4 del estado actual (y el cambio de estado, al empezar el compás). */
  scheduleBar(t) {
    if (this.pendiente !== undefined) {
      // Fundido: la música baja, cambia y vuelve a subir.
      const g = this.bus.fundido.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(0.0001, Math.max(this.ctx.currentTime, t - 0.4), 0.12);
      g.setTargetAtTime(1, t + 0.05, 0.3);
      this.estado = this.pendiente;
      this.pendiente = undefined;
      this.bar = 0;
      this.frase = null;
      if (this.estado && ESTADOS[this.estado].dron) this.startDron();
      else this.stopDron();
      // La pista grabada (si el estado la pide) en vez de los instrumentos sintetizados.
      const pista = this.estado && ESTADOS[this.estado].pista;
      if (pista && this.buffers?.[pista]) this.startPista(pista, t);
      else if (!pista) this.stopPista(t);
      this.bus.pulso.gain.setValueAtTime(this.estado && ESTADOS[this.estado].bombo === 'pulso' ? Math.min(1, this.intensidad * 1.4) : 1, t);
    }
    const st = this.estado && ESTADOS[this.estado];
    // (Por pedido del autor, toda la música es su pista: los instrumentos andinos sintetizados ya
    // no suenan, ni mientras la pista carga.)
    if (!st || st.pista) {
      // Sin música, o suena la pista grabada: el reloj sigue para el próximo cambio.
      this.nextBar = t + 0.5;
      return;
    }
    const beat = 60 / st.bpm;
    const bar = this.bar ?? 0;
    const acorde = ACORDES[st.acordes[bar % st.acordes.length]];

    // Bombo (huayno: largo-corto-corto) — en la capa de pulso cuando es exploración.
    const bBus = st.bombo === 'pulso' ? 'pulso' : 'musica';
    if (st.bombo === 'latido') {
      this.bombo(t, true, 'musica', 0.7);
      this.bombo(t + beat * 0.35, true, 'musica', 0.45);
    } else if (st.bombo) {
      this.bombo(t, true, bBus);
      this.bombo(t + beat, false, bBus, 0.8);
      this.bombo(t + beat * 1.5, false, bBus, 0.7);
    }
    // Charango: rasgueo del huayno (abajo · abajo-arriba) o arpegio suave.
    if (st.rasgueo) {
      const rBus = st.rasgueo === 'pulso' ? 'pulso' : 'musica';
      this.rasgueo(t, acorde, 0.55, true, rBus);
      this.rasgueo(t + beat, acorde, 0.45, true, rBus);
      this.rasgueo(t + beat * 1.5, acorde, 0.4, false, rBus);
    }
    if (st.arpegio) {
      [0, 1, 2, 3].forEach((i) => this.charango(t + i * beat * 0.5, midi(acorde[[0, 2, 1, 3][i]]), 0.32, 'musica', 1.1));
    }
    // Quena: una frase de 4 compases; en exploración, una sí y una no (deja respirar).
    if (bar % 4 === 0) {
      const ronda = Math.floor(bar / 4);
      const toca = ronda % st.cadaFrase === 0;
      const frases = FRASES[this.estado];
      this.frase = toca ? frases[(ronda / st.cadaFrase) % frases.length | 0] : null;
      this.fraseT = t;
      if (this.frase) {
        let x = t;
        for (const [m, dur] of this.frase) {
          if (m !== null) this.quena(x, midi(m), dur * beat * 0.95, st.quena);
          x += dur * beat;
        }
      }
    }
    this.bar = bar + 1;
    this.nextBar = t + beat * 2;
  }

  /** Remate corto (el arena se cierra, se abre un atajo, huye el jefe…). */
  remate(tipo) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    if (tipo === 'peligro') {
      this.bombo(t, true, 'efectos', 1);
      this.bombo(t + 0.18, true, 'efectos', 0.8);
      this.rasgueo(t, ACORDES.B, 0.8, true, 'efectos');
      this.duck(0.8);
    } else if (tipo === 'victoria') {
      [E4, G4, B4, E5, G5].forEach((m, i) => this.charango(t + i * 0.09, midi(m), 0.6, 'efectos', 1.2));
      this.quena(t + 0.45, midi(E5), 1.2, 0.8, 'efectos');
    } else if (tipo === 'atajo') {
      [B4, D5, E5].forEach((m, i) => this.charango(t + i * 0.11, midi(m), 0.55, 'efectos', 1));
    }
  }

  // ------------------------------------------------------------------ ambiente

  /** Ambiente de la sala: viento (siempre suave), agua (pozas, cascada) y fuego (fogata). */
  ambiente({ viento = 0.5, agua = 0, fuego = 0 } = {}) {
    this.init();
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (!this.amb) {
      const make = (type, freq, q) => {
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(f).connect(g);
        this.out(g, 'ambiente');
        src.start();
        return { f, g };
      };
      const viento = make('bandpass', 520, 0.9);
      // El viento sube y baja (ráfagas lentas) y cambia de tono con cada ráfaga.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lg = ctx.createGain();
      lg.gain.value = 260;
      lfo.connect(lg).connect(viento.f.frequency);
      lfo.start();
      // Rumor grave del valle y silbido agudo entre las rocas (con su propio vaivén).
      const rumor = make('lowpass', 220, 0.7);
      const silbido = make('bandpass', 1700, 9);
      const lfo2 = ctx.createOscillator();
      lfo2.frequency.value = 0.05;
      const lg2 = ctx.createGain();
      lg2.gain.value = 500;
      lfo2.connect(lg2).connect(silbido.f.frequency);
      lfo2.start();
      // Ráfagas: el volumen de todo el viento respira (0.6 a 1).
      const rafaga = ctx.createOscillator();
      rafaga.frequency.value = 0.13;
      const rg = ctx.createGain();
      rg.gain.value = 0.4;
      this.vientoMaestro = ctx.createGain();
      this.vientoMaestro.gain.value = 0.6;
      rafaga.connect(rg).connect(this.vientoMaestro.gain);
      rafaga.start();
      for (const capa of [viento, rumor, silbido]) {
        capa.g.disconnect();
        capa.g.connect(this.vientoMaestro);
      }
      this.out(this.vientoMaestro, 'ambiente', 0.15);
      this.vientoCapas = { rumor, silbido };
      const agua = make('lowpass', 900, 0.5);
      const burbujas = make('bandpass', 1900, 3);
      this.amb = { viento, agua, burbujas, fuego: 0 };
    }
    this.amb.viento.g.gain.setTargetAtTime(0.12 * viento, t, 1);
    this.vientoCapas.rumor.g.gain.setTargetAtTime(0.18 * viento, t, 1);
    this.vientoCapas.silbido.g.gain.setTargetAtTime(0.025 * viento, t, 1);
    this.amb.agua.g.gain.setTargetAtTime(0.16 * agua, t, 1);
    this.amb.burbujas.g.gain.setTargetAtTime(0.035 * agua, t, 1);
    this.amb.fuego = fuego;
  }

  /** Chasquidos del fuego (cada fotograma, con la cercanía 0..1 a la fogata). */
  fuegoCerca(cerca) {
    if (!this.ctx || cerca <= 0.02 || Math.random() > 0.12 * cerca) return;
    const t = this.ctx.currentTime;
    const n = this.noiseSrc(t, 0.06);
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = rand(1500, 4000);
    const g = this.ctx.createGain();
    this.env(g, t, rand(0.05, 0.18) * cerca, 0.001, 0.005, rand(0.02, 0.06));
    n.connect(f).connect(g);
    this.out(g, 'ambiente');
  }

  // ------------------------------------------------------------------ efectos

  /** Un efecto por nombre. opts: { vol } (0..1+). Con tope de voces a la vez. */
  efecto(name, { vol = 1 } = {}) {
    this.init();
    const fx = EFECTOS[name];
    if (!this.ctx || this.ctx.state !== 'running' || this.voces > 24) return;
    if (this.grabados?.[name]) {
      // El grabado del autor. Los de inicio de capítulo agachan la música mientras suenan.
      const capitulo = name.startsWith('capitulo');
      if (capitulo) this.duck(this.grabados[name].buf.duration);
      this.tocarGrabado(name, vol * (capitulo ? 0.9 : 0.8), 'efectos');
      return;
    }
    if (!fx) return;
    this.voces += 1;
    window.setTimeout(() => (this.voces -= 1), 400);
    fx(this, this.ctx.currentTime + 0.005, vol * rand(0.85, 1.05));
  }

  /** Escucha los eventos de una escena del juego. */
  attach(scene) {
    this.init();
    const on = (event, fn) => {
      scene.events.on(event, fn);
      scene.events.once('shutdown', () => scene.events.off(event, fn));
    };
    on('sfx', (name, opts) => this.efecto(name, opts));
    on('hoe-hit', (hit) => {
      // (Los enemigos marcan el golpe como acertado antes que este oyente.)
      this.efecto('azadon');
      if (hit?.landed) this.efecto('golpe');
    });
    on('hurt', (hit = {}) => {
      if (hit.reason === 'caida') return;
      this.efecto('dolor');
      this.duck(0.4);
    });
    on('bark', () => this.efecto('ladrido'));
    on('scare', () => this.efecto('espanto'));
    on('stone-hit', () => this.efecto('golpe', { vol: 0.7 }));
    on('inventory-changed', () => this.efecto('recoger'));
    on('yana-dug', () => this.efecto('escarbar'));
    on('spit', () => this.efecto('escupida'));
  }
}

/**
 * Separa una grabación con varios golpes (los ladridos) en partes: ventanas de 10 ms con su
 * volumen; una parte es un tramo que pasa del 22 % del pico (juntando huecos de menos de 0.12 s),
 * con un poco de aire antes y después.
 */
function cortes(buf) {
  const d = buf.getChannelData(0);
  const win = Math.round(buf.sampleRate * 0.01);
  const env = [];
  for (let i = 0; i < d.length; i += win) {
    let sum = 0;
    for (let j = i; j < Math.min(i + win, d.length); j += 1) sum += d[j] * d[j];
    env.push(Math.sqrt(sum / win));
  }
  const peak = Math.max(...env);
  const umbral = peak * 0.22;
  const partes = [];
  let ini = -1;
  let ultimo = -1;
  env.forEach((v, k) => {
    if (v >= umbral) {
      if (ini < 0 || k - ultimo > 12) {
        if (ini >= 0) partes.push([ini, ultimo]);
        ini = k;
      }
      ultimo = k;
    }
  });
  if (ini >= 0) partes.push([ini, ultimo]);
  return partes
    .filter(([a, b]) => b - a >= 8) // al menos 80 ms
    .map(([a, b]) => [Math.max(0, a * 0.01 - 0.03), Math.min(buf.duration, b * 0.01 + 0.15)]);
}

// ------------------------------------------------------------------ catálogo de efectos
// Cada uno: (sonido, tiempo, volumen). Con variación de tono y de volumen en cada toque.

/** Ruido filtrado con envolvente (la base de los golpes, pasos y soplos). */
function burst(s, t, { type = 'lowpass', freq = 1000, q = 0.8, peak = 0.3, a = 0.002, hold = 0.01, r = 0.1, sweep = null, bus = 'efectos', eco = 0.1 }) {
  const f = s.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + a + hold + r);
  f.Q.value = q;
  const g = s.ctx.createGain();
  s.env(g, t, peak, a, hold, r);
  s.noiseSrc(t, a + hold + r).connect(f).connect(g);
  s.out(g, bus, eco);
}

/** Tono con barrido (gritos, aullidos, campanitas). */
function tone(s, t, { type = 'sine', from, to = from, peak = 0.2, a = 0.01, hold = 0.05, r = 0.2, bus = 'efectos', eco = 0.2, vib = 0 }) {
  const o = s.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + a + hold + r);
  if (vib) {
    const l = s.ctx.createOscillator();
    l.frequency.value = vib;
    const lg = s.ctx.createGain();
    lg.gain.value = from * 0.04;
    l.connect(lg).connect(o.frequency);
    l.start(t);
    l.stop(t + a + hold + r + 0.05);
  }
  const g = s.ctx.createGain();
  s.env(g, t, peak, a, hold, r);
  o.connect(g);
  s.out(g, bus, eco);
  o.start(t);
  o.stop(t + a + hold + r + 0.05);
}

const EFECTOS = {
  // Inti
  salto: (s, t, v) => burst(s, t, { type: 'bandpass', freq: vary(600), sweep: 1600, q: 1.2, peak: 0.12 * v, a: 0.01, hold: 0.02, r: 0.12 }),
  aterrizaje: (s, t, v) => {
    burst(s, t, { freq: vary(380), peak: 0.32 * v, r: 0.12 });
    tone(s, t, { from: 90, to: 50, peak: 0.2 * v, a: 0.002, hold: 0, r: 0.12, eco: 0 });
  },
  paso: (s, t, v) => {
    s.pie = !s.pie; // izquierdo / derecho: tonos un poco distintos
    const base = s.pie ? 1 : 0.88;
    burst(s, t, { type: 'lowpass', freq: vary(420 * base, 2), q: 0.8, peak: 0.13 * v, a: 0.002, hold: 0.005, r: 0.07, eco: 0 }); // golpe sordo del pie
    burst(s, t + 0.012, { type: 'bandpass', freq: vary(2600 * base, 3), q: 0.9, peak: 0.05 * v, a: 0.003, hold: 0.01, r: 0.06, eco: 0 }); // grava que cruje
    if (Math.random() < 0.35) burst(s, t + rand(0.03, 0.06), { type: 'highpass', freq: 4200, q: 0.7, peak: 0.02 * v, r: 0.03, eco: 0 }); // piedrita
  },
  trepar: (s, t, v) => burst(s, t, { type: 'bandpass', freq: vary(2400, 2), q: 2, peak: 0.05 * v, a: 0.01, r: 0.08, eco: 0 }),
  azadon: (s, t, v) => burst(s, t, { type: 'bandpass', freq: vary(900), sweep: 2600, q: 2, peak: 0.13 * v, a: 0.02, hold: 0.02, r: 0.1 }),
  golpe: (s, t, v) => {
    // Golpe de azadón que acierta: chasquido seco, cuerpo grave y un poco de eco de la quebrada.
    burst(s, t, { type: 'highpass', freq: vary(2400), q: 0.8, peak: 0.22 * v, a: 0.001, hold: 0.004, r: 0.04 });
    burst(s, t, { freq: vary(900), peak: 0.38 * v, r: 0.1, eco: 0.25 });
    tone(s, t, { type: 'triangle', from: vary(190), to: 60, peak: 0.3 * v, a: 0.002, hold: 0, r: 0.16 });
    s.duck(0.15);
  },
  // El enemigo vencido: golpe final, su forma se deshace en un soplo y queda un brillo que sube.
  derrota: (s, t, v) => {
    tone(s, t, { type: 'sine', from: 140, to: 45, peak: 0.45 * v, a: 0.003, hold: 0.03, r: 0.35, eco: 0.3 });
    burst(s, t + 0.05, { type: 'bandpass', freq: 1800, sweep: 300, q: 1.2, peak: 0.22 * v, a: 0.02, hold: 0.1, r: 0.7, eco: 0.6 });
    [E5, G5, B4 + 12, E5 + 12].forEach((m, i) => tone(s, t + 0.25 + i * 0.09, { from: midi(m), peak: 0.05 * v, a: 0.005, hold: 0.02, r: 0.6, eco: 0.8 }));
    s.duck(0.6);
  },
  piedra: (s, t, v) => burst(s, t, { type: 'bandpass', freq: vary(1800), sweep: 700, q: 3, peak: 0.1 * v, a: 0.01, r: 0.25 }),
  dolor: (s, t, v) => {
    tone(s, t, { type: 'triangle', from: vary(520), to: 300, peak: 0.16 * v, a: 0.005, hold: 0.04, r: 0.2 });
    burst(s, t, { freq: 500, peak: 0.25 * v, r: 0.12 });
  },
  desmayo: (s, t, v) => [E5, D5, B4, G4, E4].forEach((m, i) => s.quena(t + i * 0.28, midi(m), 0.3, 0.6 * v, 'efectos')),
  // Cosas del mundo
  recoger: (s, t, v) => [E5, G5, B4 + 12].forEach((m, i) => s.charango(t + i * 0.07, midi(m), 0.55 * v, 'efectos', 0.7)),
  comer: (s, t, v) => [0, 0.12, 0.24].forEach((d) => burst(s, t + d, { type: 'bandpass', freq: vary(900, 3), q: 2, peak: 0.12 * v, r: 0.06 })),
  agua: (s, t, v) => {
    burst(s, t, { freq: 2200, sweep: 500, peak: 0.35 * v, a: 0.005, hold: 0.04, r: 0.35, eco: 0.3 });
    for (let i = 0; i < 4; i += 1) tone(s, t + 0.05 + i * rand(0.04, 0.09), { from: rand(600, 1300), to: rand(1300, 2200), peak: 0.05 * v, a: 0.002, hold: 0, r: 0.05 });
  },
  romper: (s, t, v) => [0, 0.05, 0.11].forEach((d, i) => burst(s, t + d, { type: 'highpass', freq: vary(1600 - i * 300), q: 1, peak: 0.28 * v, r: 0.07 })),
  atajo: (s, t, v) => {
    burst(s, t, { freq: 300, sweep: 120, peak: 0.35 * v, a: 0.05, hold: 0.2, r: 0.7, eco: 0.4 });
    s.remate('atajo');
  },
  fogata: (s, t, v) => [E4, B4, E5, G5].forEach((m, i) => s.charango(t + i * 0.12, midi(m), 0.5 * v, 'efectos', 1.4)),
  // Yana y Wayra
  ladrido: (s, t, v) => [0, 0.16].forEach((d) => {
    tone(s, t + d, { type: 'sawtooth', from: vary(620), to: 380, peak: 0.12 * v, a: 0.005, hold: 0.02, r: 0.08 });
    burst(s, t + d, { type: 'bandpass', freq: 900, q: 1.5, peak: 0.12 * v, r: 0.07 });
  }),
  espanto: (s, t, v) => burst(s, t, { freq: 250, sweep: 90, peak: 0.4 * v, a: 0.003, hold: 0.03, r: 0.3, eco: 0.3 }),
  escarbar: (s, t, v) => [0, 0.1, 0.2].forEach((d) => burst(s, t + d, { type: 'bandpass', freq: vary(1100, 3), q: 1, peak: 0.1 * v, r: 0.06 })),
  escupida: (s, t, v) => burst(s, t, { type: 'bandpass', freq: 1500, sweep: 400, q: 2, peak: 0.15 * v, r: 0.15 }),
  silbido: (s, t, v) => {
    // Dos notas silbadas (como llama un pastor): sube y baja.
    tone(s, t, { from: vary(1500, 0.3), to: 2100, peak: 0.08 * v, a: 0.03, hold: 0.12, r: 0.12, vib: 7 });
    tone(s, t + 0.32, { from: 2100, to: 1400, peak: 0.08 * v, a: 0.03, hold: 0.18, r: 0.2, vib: 7 });
  },
  // Enemigos
  sombra_herida: (s, t, v) => tone(s, t, { type: 'sawtooth', from: vary(260), to: 150, peak: 0.12 * v, a: 0.01, hold: 0.05, r: 0.2, vib: 18 }),
  aleteo_herido: (s, t, v) => tone(s, t, { type: 'square', from: vary(1500), to: 2300, peak: 0.06 * v, a: 0.005, hold: 0.04, r: 0.12, vib: 30 }),
  rodador_herido: (s, t, v) => [0, 0.06].forEach((d) => burst(s, t + d, { type: 'bandpass', freq: vary(700), q: 4, peak: 0.25 * v, r: 0.08 })),
  aullido: (s, t, v) => {
    tone(s, t, { type: 'sawtooth', from: 330, to: 520, peak: 0.08 * v, a: 0.15, hold: 0.25, r: 0.6, eco: 0.6, vib: 6 });
    tone(s, t, { type: 'sine', from: 660, to: 1040, peak: 0.06 * v, a: 0.15, hold: 0.25, r: 0.6, eco: 0.6, vib: 6 });
  },
  rugido: (s, t, v) => {
    burst(s, t, { freq: 600, sweep: 160, q: 2, peak: 0.45 * v, a: 0.05, hold: 0.4, r: 0.6, eco: 0.5 });
    tone(s, t, { type: 'sawtooth', from: 110, to: 60, peak: 0.25 * v, a: 0.05, hold: 0.4, r: 0.6, eco: 0.4, vib: 9 });
    s.duck(1.2);
  },
  raices: (s, t, v) => {
    burst(s, t, { freq: 220, sweep: 80, peak: 0.5 * v, a: 0.05, hold: 0.25, r: 0.5, eco: 0.4 });
    s.remate('peligro');
  },
  victoria: (s) => s.remate('victoria'),
  // Interfaz
  ui: (s, t, v) => s.charango(t, midi(B4), 0.35 * v, 'interfaz', 0.35),
  // Menú (sonidos propios, apagados y con eco de piedra): mover la elección es un golpe suave
  // de piedra con un soplo; empezar o continuar, una campana grave de piedra que se abre en eco,
  // con la quena lejos.
  menu_mover: (s, t, v) => {
    tone(s, t, { from: vary(330, 0.2), to: 300, peak: 0.09 * v, a: 0.003, hold: 0, r: 0.35, bus: 'interfaz', eco: 0.7 });
    tone(s, t, { from: 990, to: 940, peak: 0.025 * v, a: 0.003, hold: 0, r: 0.2, bus: 'interfaz', eco: 0.7 });
    burst(s, t, { type: 'bandpass', freq: 2600, q: 1.5, peak: 0.03 * v, a: 0.01, r: 0.12, bus: 'interfaz', eco: 0.5 });
  },
  menu_comenzar: (s, t, v) => {
    // Campana de piedra: parciales inarmónicos que se apagan a distinto ritmo.
    for (const [mult, p, r] of [[1, 0.2, 2.4], [2.76, 0.07, 1.4], [5.4, 0.03, 0.8], [0.5, 0.12, 2.8]]) {
      tone(s, t, { from: midi(E3) * mult, peak: p * v, a: 0.004, hold: 0.02, r, bus: 'interfaz', eco: 0.9 });
    }
    burst(s, t, { freq: 900, sweep: 200, peak: 0.12 * v, a: 0.2, hold: 0.3, r: 1.2, bus: 'interfaz', eco: 0.8 });
    s.quena(t + 0.5, midi(B4), 1.4, 0.45 * v, 'interfaz');
    s.duck(1.6);
  },
  ui_ok: (s, t, v) => [B4, E5].forEach((m, i) => s.charango(t + i * 0.06, midi(m), 0.4 * v, 'interfaz', 0.5)),
};

/** El sonido del juego (uno solo). */
const Sonido = new SonidoAndino();
export default Sonido;
