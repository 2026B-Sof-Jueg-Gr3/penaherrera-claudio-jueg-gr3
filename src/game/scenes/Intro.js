import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { MENU_BINDINGS } from '../config/controls.js';
import { InputController, DEVICE, DEVICE_KEY } from '../systems/Input.js';
import { FONT, TEXT_SHADOW, textStyle, applyTitleGradient, inkTransition } from '../ui/theme.js';
import { drawDiamond, drawStepMotif, drawMountainEmblem } from '../ui/ornaments.js';
import { createFireflies, createVignette } from '../ui/fireflies.js';
import { createBackdrop } from '../ui/backdrop.js';
import { createDialogBox, DIALOG, lineStyle } from '../ui/dialogBox.js';
import { padButton } from '../ui/inputIcons.js';
import { radialTexture } from '../ui/textures.js';
import introStory from '../data/stories/intro.js';
import Sonido from '../systems/Sonido.js';
import malasLunasStory from '../data/stories/malasLunas.js';

// Escena de narrativa (flujo.md F-5, intro.md). Cuenta una historia escena por escena:
// una ilustración a pantalla completa y, encima, el cuadro de diálogo de la referencia del
// autor (docs/arte/referencias/narrativa_referencia.webp) con la narración de Killa ya grande
// y las voces de los personajes. Se usa para el prólogo y cada escena no jugable del juego.
// Recibe { story: 'intro' }; las historias viven en src/game/data/stories/.

const STORIES = { intro: introStory, malasLunas: malasLunasStory };

const CX = GAME_WIDTH / 2;
const TEXT_WIDTH = DIALOG.width - DIALOG.padX * 2;

const LETTERS_PER_SECOND = 40; //  intro.md §6
const HOLD_TO_SKIP_MS = 1000; //   flujo.md F-3
const TAP_MAX_MS = 300; //         una pulsación más larga ya no avanza
const TITLE_PAGE_MS = 3600; //     la página del título avanza sola

const DEPTH = { BACKDROP: 0, FIREFLIES: 6, DIALOG: 10, UI: 14, FADE: 20 };

export default class Intro extends Phaser.Scene {
  constructor() {
    super('Intro');
  }

  init(data) {
    this.storyId = data?.story ?? 'intro';
    this.story = STORIES[this.storyId];
    this.missingImages = new Set();
    // Lista plana de pasos: cada línea de cada escena, y las páginas de título.
    this.steps = this.story.scenes.flatMap((scene, sceneIndex) =>
      scene.type === 'title' ? [{ sceneIndex }] : scene.lines.map((line) => ({ sceneIndex, line })),
    );
  }

  /** Carga las ilustraciones que existan. Las que faltan usan el fondo provisional. */
  preload() {
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file) => this.missingImages.add(file.key));
    for (const scene of this.story.scenes) {
      if (scene.path && !this.textures.exists(scene.key)) this.load.image(scene.key, scene.path);
    }
  }

  create() {
    // La música de la narrativa: «Narrativa 01» la apertura (capítulo 0), «Narrativa 02» las
    // malas lunas (capítulo 1).
    Sonido.musica(this.storyId === 'malasLunas' ? 'narrativa2' : 'narrativa1');
    this.busy = true;
    this.step = 0;
    this.sceneIndex = -1;
    this.holding = false;
    this.controls = new InputController(this, MENU_BINDINGS);

    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLOR.INK).setOrigin(0);
    this.illustrationLayer = this.add.container(0, 0).setDepth(DEPTH.BACKDROP);
    createFireflies(this, { count: 6, depth: DEPTH.FIREFLIES, zones: [[0.01, 0.12], [0.88, 0.99]], topY: GAME_HEIGHT * 0.5 });
    createVignette(this, { strength: 0.55, depth: DEPTH.FIREFLIES - 1 });

    this.dialog = createDialogBox(this, DEPTH.DIALOG);
    this.createHint();

    this.skipRing = this.add.graphics().setDepth(DEPTH.UI);
    this.fade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLOR.INK).setOrigin(0).setDepth(DEPTH.FADE).setAlpha(0);

    this.input.on('pointerdown', () => {
      if (!this.busy) this.advance();
    });

    this.showStep(0);
    inkTransition(this, {
      mode: 'reveal',
      duration: 800,
      onDone: () => {
        this.busy = false;
      },
    });
  }

  // ---------------------------------------------------------------- ayuda "Enter Continuar"

  createHint() {
    this.hint = this.add.container(0, 0).setDepth(DEPTH.UI);
    this.renderHint();
    this.registry.events.on(`changedata-${DEVICE_KEY}`, this.renderHint, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.registry.events.off(`changedata-${DEVICE_KEY}`, this.renderHint, this);
    });
  }

  /** Arriba a la derecha: tecla con borde + "Continuar", y debajo cómo saltar. */
  renderHint() {
    this.hint.removeAll(true);
    const gamepad = this.registry.get(DEVICE_KEY) === DEVICE.GAMEPAD;
    const right = GAME_WIDTH - 50;
    const y = 52;

    const label = this.add.text(right, y, 'Continuar', textStyle({ fontSize: '34px' })).setOrigin(1, 0.5).setShadow(...TEXT_SHADOW);
    this.hint.add(label);
    const keyRight = right - label.width - 18;

    if (gamepad) {
      const button = padButton(this, 'A').setPosition(keyRight - 26, y).setScale(0.85);
      this.hint.add(button);
    } else {
      const keyText = this.add.text(keyRight - 14, y, 'Enter', textStyle({ fontSize: '30px' })).setOrigin(1, 0.5);
      const box = this.add.graphics();
      box.fillStyle(COLOR.INK, 0.75);
      box.fillRoundedRect(keyRight - keyText.width - 28, y - 24, keyText.width + 28, 48, 8);
      box.lineStyle(2.5, COLOR.CREAM, 0.95);
      box.strokeRoundedRect(keyRight - keyText.width - 28, y - 24, keyText.width + 28, 48, 8);
      this.hint.add([box, keyText]);
    }

    this.skipText = this.add
      .text(right, y + 46, gamepad ? 'Mantén Ⓐ para saltar' : 'Mantén Enter para saltar', textStyle({ fontSize: '24px', fontStyle: 'italic' }))
      .setOrigin(1, 0.5)
      .setAlpha(0.6)
      .setShadow(...TEXT_SHADOW);
    this.hint.add(this.skipText);
  }

  // ---------------------------------------------------------------- escenas y líneas

  showStep(index) {
    this.step = index;
    const { sceneIndex, line } = this.steps[index];
    const scene = this.story.scenes[sceneIndex];
    if (sceneIndex !== this.sceneIndex) {
      this.sceneIndex = sceneIndex;
      this.renderScene(scene);
    }
    if (line) this.startLine(line);
  }

  renderScene(scene) {
    this.illustrationLayer.removeAll(true);
    this.time.removeAllEvents();

    if (scene.type === 'title') {
      // Tarjeta de título de un capítulo: su sonido («capitulo 00» o «capitulo 01», del autor).
      const cap = /Capítulo ([01])/.exec(scene.text ?? '');
      if (cap) Sonido.efecto(cap[1] === '0' ? 'capitulo_00' : 'capitulo_01');
      this.dialog.setVisible(false);
      this.typing = false;
      this.renderTitle(scene);
      // Avanza sola: a la página siguiente, o termina si el título es la última (como en el
      // prólogo). Una historia puede empezar con su título («Las malas lunas»).
      this.time.delayedCall(TITLE_PAGE_MS, () => {
        if (!this.busy) this.advance();
      });
      return;
    }

    this.dialog.setVisible(true);
    this.illustrationLayer.add(this.illustration(scene));
  }

  /** La ilustración final si existe; si no, el fondo provisional del ambiente. */
  illustration(scene) {
    const ready = scene.key && this.textures.exists(scene.key) && !this.missingImages.has(scene.key);
    if (!ready) return createBackdrop(this, scene.mood, scene.scene, this.sceneIndex + 1);

    const image = this.add.image(CX, GAME_HEIGHT / 2, scene.key);
    const cover = Math.max(GAME_WIDTH / image.width, GAME_HEIGHT / image.height);
    image.setScale(cover * 1.02);
    this.tweens.add({ targets: image, scale: cover * 1.08, x: CX - 24, duration: 20000, ease: 'Sine.easeInOut' });
    return scene.grade ? this.applyGrade(image, scene.grade) : image;
  }

  /**
   * Cambia la luz de una ilustración sin redibujarla.
   * 'noche-niebla': atardecer → noche azul, estrellas tenues y bancos de niebla que bajan.
   */
  applyGrade(image, grade) {
    const layer = this.add.container(0, 0, [image]);
    if (grade !== 'noche-niebla') return layer;

    image.setTint(0x5b6aa6, 0x5b6aa6, 0x3c4680, 0x3c4680);
    layer.add(this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLOR.NIGHT, 0.38).setOrigin(0));

    // Ventana encendida de la casa (en la ilustración está a la derecha, sobre la loma).
    const windowLight = this.add
      .image(GAME_WIDTH * 0.81, GAME_HEIGHT * 0.43, radialTexture(this, 'luz-ventana-noche', 60, COLOR.ORANGE, 0.75))
      .setBlendMode(Phaser.BlendModes.ADD);
    layer.add(windowLight);
    this.tweens.add({ targets: windowLight, alpha: 0.7, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // Niebla que baja del cerro y avanza hacia la casa.
    const mist = radialTexture(this, 'niebla-noche', 160, COLOR.MIST, 0.26);
    for (let i = 0; i < 9; i += 1) {
      const puff = this.add
        .image(Phaser.Math.Between(-200, GAME_WIDTH), Phaser.Math.Between(GAME_HEIGHT * 0.25, GAME_HEIGHT * 0.7), mist)
        .setScale(Phaser.Math.FloatBetween(4, 7), Phaser.Math.FloatBetween(1, 1.6))
        .setAlpha(0.85);
      layer.add(puff);
      this.tweens.add({
        targets: puff,
        x: `+=${Phaser.Math.Between(180, 320)}`,
        y: `+=${Phaser.Math.Between(40, 90)}`,
        duration: Phaser.Math.Between(16000, 24000),
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
      });
    }
    return layer;
  }

  /** Página del título: la misma cabecera del menú, centrada. */
  renderTitle(scene) {
    const cy = GAME_HEIGHT / 2 - 40;
    const g = this.add.graphics();
    drawMountainEmblem(g, CX, cy - 150, 1);

    const title = this.add
      .text(CX, cy, scene.title, textStyle({ fontFamily: FONT.TITLE, fontSize: '176px' }))
      .setLetterSpacing(8)
      .setOrigin(0.5)
      .setShadow(0, 6, CSS.INK, 16, false, true);
    applyTitleGradient(title);

    const half = title.width / 2;
    drawStepMotif(g, CX - half - 34, cy - 3, -1, 1.6);
    drawStepMotif(g, CX + half + 34, cy - 3, 1, 1.6);
    g.lineStyle(2.5, COLOR.CREAM, 0.95);
    g.lineBetween(CX - 200, cy + 97, CX - 30, cy + 97);
    g.lineBetween(CX + 30, cy + 97, CX + 200, cy + 97);
    drawDiamond(g, CX, cy + 101, 22);

    const chapter = this.add
      .text(CX, cy + 185, scene.text, textStyle({ fontSize: '48px', fontStyle: 'italic', color: CSS.GOLD }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW);

    for (const item of [g, title, chapter]) item.setAlpha(0);
    this.illustrationLayer.add([g, title, chapter]);
    this.tweens.add({ targets: [g, title], alpha: 1, duration: 900 });
    this.tweens.add({ targets: chapter, alpha: 1, duration: 900, delay: 700 });
  }

  // ---------------------------------------------------------------- texto letra por letra

  startLine(line) {
    const body = this.dialog.body;
    this.dialog.setSpeaker(line.speaker ?? null);
    this.dialog.setContinue(false);
    body.setStyle(lineStyle(!line.speaker));
    body.setShadow(...TEXT_SHADOW);

    // Cortes de línea calculados con el texto completo para que las palabras no salten.
    body.setWordWrapWidth(TEXT_WIDTH, true);
    const lines = body.getWrappedText(line.text);
    body.setWordWrapWidth(null);
    this.fullText = lines.join('\n');
    body.setText('');
    this.shown = 0;
    this.typing = true;
  }

  finishTyping() {
    this.typing = false;
    this.dialog.body.setText(this.fullText);
    this.dialog.setContinue(true);
  }

  // ---------------------------------------------------------------- entrada

  update(time, delta) {
    if (this.typing) {
      this.shown += (LETTERS_PER_SECOND * delta) / 1000;
      this.dialog.body.setText(this.fullText.slice(0, Math.floor(this.shown)));
      if (this.shown >= this.fullText.length) this.finishTyping();
    }

    if (this.busy) return;

    if (this.controls.justPressed('confirm')) {
      this.holding = true;
      this.holdStart = time;
    }
    if (!this.holding) return;

    const held = time - this.holdStart;
    if (!this.controls.isDown('confirm')) {
      this.holding = false;
      this.drawSkipRing(0);
      if (held < TAP_MAX_MS) this.advance();
    } else if (held > 250) {
      const progress = Math.min(1, (held - 250) / (HOLD_TO_SKIP_MS - 250));
      this.drawSkipRing(progress);
      if (progress >= 1) {
        this.holding = false;
        this.finish();
      }
    }
  }

  /** Círculo dorado junto a "Mantén para saltar" mientras se mantiene la tecla. */
  drawSkipRing(progress) {
    this.skipRing.clear();
    if (progress <= 0) return;
    const x = this.skipText.x - this.skipText.width - 30;
    const y = this.skipText.y;
    this.skipRing.lineStyle(4, COLOR.CREAM, 0.25);
    this.skipRing.strokeCircle(x, y, 14);
    this.skipRing.lineStyle(4, COLOR.GOLD, 1);
    this.skipRing.beginPath();
    this.skipRing.arc(x, y, 14, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2, false);
    this.skipRing.strokePath();
  }

  advance() {
    if (this.typing) {
      this.finishTyping();
      return;
    }
    const next = this.step + 1;
    if (next >= this.steps.length) {
      this.finish();
      return;
    }
    // Misma ilustración: solo cambia el texto. Escena nueva: fundido a tinta.
    if (this.steps[next].sceneIndex === this.sceneIndex) this.showStep(next);
    else this.changeScene(next);
  }

  changeScene(index) {
    this.busy = true;
    this.typing = false;
    this.tweens.add({
      targets: this.fade,
      alpha: 1,
      duration: 300,
      ease: 'Sine.easeIn',
      onComplete: () => {
        this.dialog.body.setText('');
        this.showStep(index);
        this.tweens.add({
          targets: this.fade,
          alpha: 0,
          duration: 450,
          ease: 'Sine.easeOut',
          onComplete: () => {
            this.busy = false;
          },
        });
      },
    });
  }

  finish() {
    this.busy = true;
    this.typing = false;
    this.drawSkipRing(0);
    const { next } = this.story;
    const target = this.scene.manager.keys[next.scene] ? next : next.fallback;
    inkTransition(this, {
      mode: 'cover',
      duration: 1000,
      onDone: () => this.scene.start(target.scene, target.data),
    });
  }
}
