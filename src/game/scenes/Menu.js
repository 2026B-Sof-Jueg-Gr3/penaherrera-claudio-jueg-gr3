import Phaser from 'phaser';
import Sonido from '../systems/Sonido.js';
import { addMusicButton } from '../ui/botonMusica.js';
import { AUTOR, APOYO_IA, SONIDO, HERRAMIENTAS } from '../data/creditos.js';
import { COLOR, CSS } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT, TEXT_SIZE } from '../config/scale.js';
import { MENU_BINDINGS } from '../config/controls.js';
import { InputController, DEVICE, DEVICE_KEY } from '../systems/Input.js';
import { FONT, textStyle, inkTransition } from '../ui/theme.js';
import { createFireflies, createLightRays, createVignette } from '../ui/fireflies.js';
import { radialTexture } from '../ui/textures.js';
import { hasSave, loadSave, clearSave } from '../systems/Save.js';
import {
  drawDiamond,
  drawSeparator,
  drawStepMotif,
  drawMountainEmblem,
  drawOptionFrame,
} from '../ui/ornaments.js';

// Menú principal y créditos sobre la ilustración (referencia del autor:
// docs/arte/referencias/menu_referencia.webp). El título y las opciones forman una columna
// a la derecha del centro; la ilustración ocupa toda la pantalla.

const VIEW = Object.freeze({ MENU: 'menu', CREDITS: 'credits' });

/** Centro de la columna del título y las opciones (medido sobre la referencia). */
const COLUMN_X = 1180;

/** "Continuar" solo aparece cuando existe una partida guardada (flujo.md §3). */
function hasSavedGame() {
  return hasSave();
}

const ALL_OPTIONS = [
  { id: 'newGame', label: 'Nueva Partida', scene: 'Intro', pendingStep: '1.4' },
  { id: 'continue', label: 'Continuar', visible: hasSavedGame, scene: 'Game' },
  { id: 'controls', label: 'Controles', scene: 'Controls', pendingStep: '1.3' },
  { id: 'credits', label: 'Créditos' },
];

const HINTS = {
  [DEVICE.KEYBOARD]: { menu: '↑ ↓  Elegir      Enter  Confirmar', credits: 'Esc  Volver' },
  [DEVICE.GAMEPAD]: { menu: 'Stick  Elegir      Ⓐ  Confirmar', credits: 'Ⓑ  Volver' },
};

// Los créditos salen de data/creditos.js (los mismos que al final del juego).
const CREDITS_TEXT = [
  AUTOR.rol,
  AUTOR.nombre,
  '',
  APOYO_IA.rol,
  APOYO_IA.nombre,
  '',
  'Música y efectos de sonido',
  ...SONIDO.map((c) => `${c.tipo}: ${c.obra} — ${c.autor}`),
  '',
  ...HERRAMIENTAS,
].join('\n');

export default class Menu extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  /** @param {{select?: string}} data  opción a dejar elegida al volver de otra pantalla */
  create(data) {
    // Solo en desarrollo: ?nivel=0&hora=noche&clima=niebla&x=1500 abre el nivel directamente
    // (para revisar la luz y el clima sin recorrer el menú).
    const params = new URLSearchParams(window.location.search);
    if (import.meta.env.DEV && params.has('nivel') && !this.registry.get('debugJumped')) {
      this.registry.set('debugJumped', true);
      this.scene.start('Game', {
        level: Number(params.get('nivel')),
        debug: { time: params.get('hora'), weather: params.get('clima'), x: Number(params.get('x')) || null, story: params.get('historia') === '1' },
      });
      return;
    }
    // Solo en desarrollo: ?sala=04 abre el capítulo 1 (la quebrada, por salas) en esa sala;
    // ?sala=nueva empieza la prueba desde la entrada, sin lo guardado.
    if (import.meta.env.DEV && params.has('sala') && !this.registry.get('debugJumped')) {
      this.registry.set('debugJumped', true);
      const sala = params.get('sala');
      this.scene.start('Quebrada', sala === 'nueva' ? { fresh: true } : { room: sala.padStart(2, '0') });
      return;
    }
    Sonido.musica('menu');
    Sonido.ambiente({ viento: 0.4 });
    this.options = ALL_OPTIONS.filter((option) => !option.visible || option.visible());
    this.view = VIEW.MENU;
    this.busy = true; // hasta que termine la entrada de tinta
    this.selected = Math.max(0, this.options.findIndex((option) => option.id === data?.select));

    this.controls = new InputController(this, MENU_BINDINGS);

    this.createBackground();
    this.createAtmosphere();
    addMusicButton(this, GAME_WIDTH - 70, 70); // volumen de la música
    this.createTitle();
    this.menuGroup = this.createOptions();
    this.creditsGroup = this.createCredits();
    this.hint = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 48, '', textStyle({ fontSize: `${TEXT_SIZE.HINT}px`, color: CSS.CREAM }))
      .setOrigin(0.5)
      .setAlpha(0.85)
      .setShadow(0, 2, CSS.INK, 10, true, true);
    // Franja oscura difusa detrás de la ayuda de controles, para que se lea sobre el primer plano.
    this.add
      .image(GAME_WIDTH / 2, GAME_HEIGHT - 48, this.radialTexture('menu-sombra', 620, COLOR.INK, 0.62))
      .setScale(1.6, 0.18);
    this.hint.setDepth(1);

    this.creditsGroup.setVisible(false).setAlpha(0);
    this.select(this.selected);
    this.updateHint();

    this.registry.events.on(`changedata-${DEVICE_KEY}`, this.updateHint, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.registry.events.off(`changedata-${DEVICE_KEY}`, this.updateHint, this);
    });

    inkTransition(this, {
      mode: 'reveal',
      duration: 900,
      onDone: () => {
        this.busy = false;
      },
    });
  }

  // ---------------------------------------------------------------- fondo y ambiente

  createBackground() {
    const bg = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'menu-fondo');
    const cover = Math.max(GAME_WIDTH / bg.width, GAME_HEIGHT / bg.height);
    bg.setScale(cover * 1.03);

    // Acercamiento muy lento para que la ilustración no se sienta quieta.
    this.tweens.add({
      targets: bg,
      scale: cover * 1.08,
      x: GAME_WIDTH / 2 - 24,
      duration: 32000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Sombra suave detrás de la columna del menú para que se lea sobre cualquier fondo.
    this.add.image(COLUMN_X, 470, this.radialTexture('menu-sombra', 620, COLOR.INK, 0.62)).setScale(1.9, 1.75);
  }

  /** Niebla que pasa despacio y luciérnagas cálidas (estetica.md §6). */
  createAtmosphere() {
    const mist = this.radialTexture('niebla', 160, COLOR.MIST, 0.32);
    this.add.particles(0, 0, mist, {
      x: { min: -300, max: GAME_WIDTH },
      y: { min: GAME_HEIGHT * 0.55, max: GAME_HEIGHT + 60 },
      lifespan: 26000,
      speedX: { min: 8, max: 22 },
      scale: { min: 2.5, max: 5 },
      alpha: { start: 0, end: 0, ease: (t) => Math.sin(t * Math.PI) * 0.9 },
      frequency: 900,
      advance: 26000,
    });

    // Viñeta primero, para que las luces queden por encima y brillen.
    createVignette(this, { strength: 0.7 });

    // Luz de luna que entra en diagonal desde arriba a la derecha.
    createLightRays(this, { x: GAME_WIDTH * 0.86, y: -40, angle: 122, count: 4 });

    // Pocas luciérnagas, solo donde hay vegetación: el pajonal de la izquierda (junto a Inti)
    // y las flores de abajo a la derecha. Se apagan antes de llegar a media pantalla.
    createFireflies(this, {
      count: 11,
      zones: [
        [0.02, 0.34],
        [0.8, 0.98],
      ],
      topY: GAME_HEIGHT * 0.55,
    });
  }

  /** Textura circular con degradado (ver ui/textures.js). */
  radialTexture(key, radius, color, alpha) {
    return radialTexture(this, key, radius, color, alpha);
  }

  // ---------------------------------------------------------------- título

  createTitle() {
    const g = this.add.graphics();
    drawMountainEmblem(g, COLUMN_X, 105, 1);

    const title = this.add
      .text(COLUMN_X, 225, 'GUAGUA', textStyle({ fontFamily: FONT.TITLE, fontSize: '176px' }))
      .setLetterSpacing(8)
      .setOrigin(0.5)
      .setShadow(0, 6, CSS.INK, 16, false, true);

    // Relleno degradado: crema claro arriba, dorado abajo.
    const gradient = title.context.createLinearGradient(0, 0, 0, title.height);
    gradient.addColorStop(0.15, '#FFF4E0');
    gradient.addColorStop(0.6, CSS.CREAM);
    gradient.addColorStop(1, CSS.GOLD);
    title.setFill(gradient);

    if (this.game.renderer.type === Phaser.WEBGL) title.postFX.addGlow(COLOR.GOLD, 1.2, 0, false, 0.1, 14);

    const half = title.width / 2;
    drawStepMotif(g, COLUMN_X - half - 34, 222, -1, 1.6);
    drawStepMotif(g, COLUMN_X + half + 34, 222, 1, 1.6);

    // Línea bajo el título con rombo central.
    g.lineStyle(2.5, COLOR.CREAM, 0.95);
    g.lineBetween(COLUMN_X - 200, 322, COLUMN_X - 30, 322);
    g.lineBetween(COLUMN_X + 30, 322, COLUMN_X + 200, 322);
    g.lineStyle(1.5, COLOR.CREAM, 0.6);
    g.lineBetween(COLUMN_X - 170, 331, COLUMN_X - 30, 331);
    g.lineBetween(COLUMN_X + 30, 331, COLUMN_X + 170, 331);
    drawDiamond(g, COLUMN_X, 326, 22);
  }

  // ---------------------------------------------------------------- opciones

  createOptions() {
    const group = this.add.container(0, 0);
    const top = 470;
    const step = 74;
    const last = top + step * (this.options.length - 1);

    const lines = this.add.graphics();
    drawSeparator(lines, COLUMN_X, top - 70, 120);
    drawSeparator(lines, COLUMN_X, last + 68, 120);
    group.add(lines);

    this.frame = this.add.graphics();
    group.add(this.frame);

    this.optionTexts = this.options.map((option, index) => {
      const text = this.add
        .text(COLUMN_X, top + index * step, option.label, textStyle({ fontSize: '46px', color: CSS.CREAM }))
        .setOrigin(0.5)
        .setShadow(0, 3, CSS.INK, 8, true, true)
        .setInteractive({ useHandCursor: true });
      text.on('pointerover', () => {
        if (this.view === VIEW.MENU && !this.busy) this.select(index);
      });
      text.on('pointerdown', () => {
        if (this.view !== VIEW.MENU || this.busy) return;
        this.select(index);
        this.confirm();
      });
      group.add(text);
      return text;
    });

    this.toast = this.add
      .text(COLUMN_X, last + 125, '', textStyle({ fontSize: `${TEXT_SIZE.HINT}px`, fontStyle: 'italic', color: CSS.GOLD }))
      .setOrigin(0.5)
      .setShadow(0, 2, CSS.INK, 6, true, true)
      .setAlpha(0);
    group.add(this.toast);

    return group;
  }

  createCredits() {
    const group = this.add.container(0, 0);
    const lines = this.add.graphics();
    drawSeparator(lines, COLUMN_X, 400, 120);
    group.add(lines);
    group.add(
      this.add
        .text(COLUMN_X, 455, 'Créditos', textStyle({ fontFamily: FONT.TITLE, fontSize: '56px', color: CSS.GOLD }))
        .setOrigin(0.5)
        .setShadow(0, 3, CSS.INK, 8, true, true),
    );
    // (Largo: letra más chica, con ajuste de línea, desde arriba, sobre un panel oscuro que lo
    // separa de la ilustración.)
    const text = this.add
      .text(COLUMN_X, 520, CREDITS_TEXT, textStyle({ fontSize: '22px', color: CSS.CREAM, align: 'center', lineSpacing: 3, wordWrap: { width: 1180 } }))
      .setOrigin(0.5, 0)
      .setShadow(0, 2, CSS.INK, 6, true, true);
    const panel = this.add.graphics();
    panel.fillStyle(COLOR.INK, 0.62).fillRoundedRect(COLUMN_X - 640, 500, 1280, text.height + 40, 14);
    panel.lineStyle(1, COLOR.GOLD ?? 0xc9a46a, 0.35).strokeRoundedRect(COLUMN_X - 640, 500, 1280, text.height + 40, 14);
    group.add(panel);
    group.add(text);
    return group;
  }

  // ---------------------------------------------------------------- entrada

  update() {
    if (this.busy) return;

    if (this.view === VIEW.CREDITS) {
      if (this.controls.justPressed('back') || this.controls.justPressed('confirm')) this.switchView(VIEW.MENU);
      return;
    }

    if (this.controls.justPressed('up')) this.select(Phaser.Math.Wrap(this.selected - 1, 0, this.options.length));
    else if (this.controls.justPressed('down')) this.select(Phaser.Math.Wrap(this.selected + 1, 0, this.options.length));
    else if (this.controls.justPressed('confirm')) this.confirm();
  }

  select(index) {
    if (this.selected !== index) Sonido.efecto('menu_mover');
    this.selected = index;
    this.optionTexts.forEach((text, i) => text.setColor(i === index ? '#FFF4E0' : CSS.CREAM).setAlpha(i === index ? 1 : 0.85));
    this.frame.clear();
    drawOptionFrame(this.frame, COLUMN_X, this.optionTexts[index].y, 430, 64);
  }

  confirm() {
    const option = this.options[this.selected];
    // Continuar y Nueva partida: la campana de piedra; lo demás, el toque corto.
    Sonido.efecto(option.id === 'continue' || option.id === 'newGame' ? 'menu_comenzar' : 'ui_ok');
    if (option.id === 'continue') {
      const save = loadSave();
      this.busy = true;
      // Desde el capítulo 1, la partida sigue en la quebrada (por salas), donde quedó Inti.
      const go = (save?.level ?? 0) >= 1 ? () => this.scene.start('Quebrada', {}) : () => this.scene.start('Game', { level: save?.level ?? 0, continue: true });
      inkTransition(this, { mode: 'cover', duration: 500, onDone: go });
      return;
    }
    // Nueva partida con un viaje guardado: se pide confirmar (flujo.md §3).
    if (option.id === 'newGame' && hasSave()) {
      if (!this.confirmNew || this.time.now - this.confirmNew > 3000) {
        this.confirmNew = this.time.now;
        this.showToast('¿Empezar de nuevo? Se perderá el viaje guardado. Confirma otra vez.');
        return;
      }
      clearSave();
    }
    if (option.id === 'credits') {
      this.switchView(VIEW.CREDITS);
      return;
    }
    if (option.scene && this.scene.manager.keys[option.scene]) {
      this.busy = true;
      inkTransition(this, {
        mode: 'cover',
        duration: 500,
        onDone: () => this.scene.start(option.scene, { returnTo: 'Menu' }),
      });
      return;
    }
    // Pantallas que aún no existen en este paso de la Fase 1.
    this.showToast(`«${option.label}» se construye en el paso ${option.pendingStep}.`);
  }

  /** Cambio suave entre las opciones y los créditos; el título se queda. */
  switchView(view) {
    this.busy = true;
    const from = view === VIEW.CREDITS ? this.menuGroup : this.creditsGroup;
    const to = view === VIEW.CREDITS ? this.creditsGroup : this.menuGroup;
    this.tweens.add({
      targets: from,
      alpha: 0,
      duration: 200,
      onComplete: () => {
        from.setVisible(false);
        this.view = view;
        this.updateHint();
        to.setVisible(true);
        this.tweens.add({
          targets: to,
          alpha: 1,
          duration: 260,
          onComplete: () => {
            this.busy = false;
          },
        });
      },
    });
  }

  updateHint() {
    const device = this.registry.get(DEVICE_KEY) ?? DEVICE.KEYBOARD;
    this.hint.setText(HINTS[device][this.view]);
  }

  showToast(message) {
    this.toast.setText(message).setAlpha(1);
    this.tweens.killTweensOf(this.toast);
    this.tweens.add({ targets: this.toast, alpha: 0, delay: 1800, duration: 500 });
  }
}
