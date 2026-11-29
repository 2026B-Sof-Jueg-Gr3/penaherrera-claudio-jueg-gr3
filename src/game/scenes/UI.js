import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { textStyle, TEXT_SHADOW } from '../ui/theme.js';
import { radialTexture } from '../ui/textures.js';
import { addMusicButton } from '../ui/botonMusica.js';

// Interfaz del juego encima del nivel (flujo.md §2, estetica.md §7). Sin barras ni números:
//   - arriba a la izquierda, el medallón con la cara de Inti (normal, con frío o cansado) y la
//     vida en ovillos de lana (docs/arte/encargo_hud_vida.md): un golpe deshace uno;
//   - abajo a la izquierda, el bolso, que se vacía con el hambre;
//   - la escarcha cubre los bordes de la pantalla con el frío;
//   - lo que Inti lleva (piedras, leña, plantas) como pequeños dibujos con su cantidad;
//   - avisos breves ("No tienes piedras", "Partida guardada").
// La respiración por el cansancio se dibuja junto a Inti, en el nivel.

// Piezas del HUD del autor (src/assets/ui/hud/), recortadas de sus hojas.
const HUD_ART = import.meta.glob('../../assets/ui/hud/*.png', { eager: true, query: '?url', import: 'default' });
const hud = (name) => `hud-${name}`;

const LIFE = { x: 214, y: 112, step: 64, ballHeight: 56 }; // fila de ovillos
const MEDAL = { x: 116, y: 112, size: 156 }; //                medallón
const BAG = { x: 104, y: GAME_HEIGHT - 104, height: 132 }; //   bolso

/** Rectángulo con dibujo de una imagen (alfa > 40), y su tamaño total. */
function alphaBox(source) {
  const { width, height } = source;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  const px = ctx.getImageData(0, 0, width, height).data;
  let x0 = width;
  let y0 = height;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (px[(y * width + x) * 4 + 3] > 40) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = y;
      }
    }
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, width, height };
}

export default class UI extends Phaser.Scene {
  constructor() {
    super('UI');
  }

  preload() {
    for (const [path, url] of Object.entries(HUD_ART)) {
      const key = hud(path.split('/').pop().replace('.png', ''));
      if (!this.textures.exists(key)) this.load.image(key, url);
    }
  }

  init(data) {
    this.gameScene = data.gameScene;
  }

  create() {
    this.createFrost();
    this.hasHud = this.textures.exists(hud('ovillo_lleno'));
    if (this.hasHud) {
      this.createMedallion();
      this.createLife();
      this.createBag();
    } else {
      this.createShigra(); // sin el arte del autor, la shigra provisional
    }
    this.createInventory();
    this.createTask();
    // Volumen de la música (arriba a la derecha): cada clic lo baja un paso.
    addMusicButton(this, GAME_WIDTH - 70, 70);
    this.toast = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 150, '', textStyle({ fontSize: '32px', fontStyle: 'italic' }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW)
      .setAlpha(0);
    this.gameScene.events.on('toast', this.showToast, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.gameScene.events.off('toast', this.showToast, this));
  }

  // ---------------------------------------------------------------- escarcha

  createFrost() {
    const key = 'escarcha';
    if (!this.textures.exists(key)) {
      const w = 960;
      const h = 540;
      const canvas = this.textures.createCanvas(key, w, h);
      const ctx = canvas.getContext();
      const gradient = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.62);
      gradient.addColorStop(0, 'rgba(220,236,255,0)');
      gradient.addColorStop(0.7, 'rgba(200,222,250,0.35)');
      gradient.addColorStop(1, 'rgba(235,245,255,0.95)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      // Cristales de hielo finos, pegados a los bordes (sutiles: la escarcha es sobre todo el borde blanco).
      const rnd = new Phaser.Math.RandomDataGenerator(['escarcha']);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 0.8;
      for (let i = 0; i < 90; i += 1) {
        const edge = rnd.between(0, 3);
        const x = edge === 0 ? rnd.between(0, 50) : edge === 1 ? rnd.between(w - 50, w) : rnd.between(0, w);
        const y = edge === 2 ? rnd.between(0, 40) : edge === 3 ? rnd.between(h - 40, h) : rnd.between(0, h);
        const len = rnd.between(4, 12);
        for (let k = 0; k < 3; k += 1) {
          const a = (k / 3) * Math.PI + rnd.realInRange(0, 0.5);
          ctx.beginPath();
          ctx.moveTo(x - Math.cos(a) * len, y - Math.sin(a) * len);
          ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
          ctx.stroke();
        }
      }
      canvas.refresh();
    }
    this.frost = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key).setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setAlpha(0);
  }

  // ---------------------------------------------------------------- medallón

  /** Marco tejido con la cara de Inti; la cara cambia con su estado. */
  createMedallion() {
    const frame = this.textures.get(hud('medallon_marco')).getSourceImage();
    const inner = MEDAL.size * 0.4; // radio del hueco del marco
    this.medal = this.add.container(MEDAL.x, MEDAL.y);
    const back = this.add.circle(0, 0, inner, COLOR.INK, 0.88);
    // La cara, centrada en el hueco como un retrato: se mide el dibujo de la cara normal (las
    // tres están alineadas por la bufanda) y se escala para que la cabeza llene el hueco.
    const box = alphaBox(this.textures.get(hud('cara_normal')).getSourceImage());
    this.faceScale = (inner * 2.15) / box.h;
    this.face = this.add
      .image(0, inner * 0.06, hud('cara_normal'))
      .setOrigin((box.x + box.w * 0.5) / box.width, (box.y + box.h * 0.52) / box.height)
      .setScale(this.faceScale);
    // Lo que sobra (pelo, la nube del aliento) se recorta con el círculo del hueco.
    const maskShape = this.make.graphics({}, false);
    maskShape.fillStyle(0xffffff, 1).fillCircle(MEDAL.x, MEDAL.y, inner + 2);
    this.face.setMask(maskShape.createGeometryMask());
    const ring = this.add.image(0, 0, hud('medallon_marco')).setScale(MEDAL.size / frame.width);
    this.medal.add([back, this.face, ring]);
    this.faceState = 'normal';
  }

  /** normal · frio · cansado, según la supervivencia. */
  drawFace(s) {
    let state = 'normal';
    if (s.cold > 0.5) state = 'frio';
    else if (s.exhausted || s.tiredness > 0.6) state = 'cansado';
    if (state === this.faceState) return;
    this.faceState = state;
    this.face.setTexture(hud(`cara_${state}`));
    this.tweens.add({ targets: this.face, scaleY: { from: this.faceScale * 0.92, to: this.faceScale }, duration: 160, ease: 'Back.easeOut' });
  }

  // ---------------------------------------------------------------- vida

  /** Ovillos de lana sobre una tira tejida. */
  createLife() {
    const health = this.gameScene.health;
    const max = health?.max ?? 5;
    const strip = this.textures.get(hud('tira')).getSourceImage();
    const width = LIFE.step * max + 28;
    this.add
      .image(LIFE.x - 18, LIFE.y + 4, hud('tira'))
      .setOrigin(0, 0.5)
      .setDisplaySize(width, (width / strip.width) * strip.height * 0.42)
      .setAlpha(0.95);
    // Cada cuadro de ovillo comparte la franja de la hoja: la bola ocupa la parte de arriba.
    const ball = this.textures.get(hud('ovillo_lleno')).getSourceImage();
    this.ballScale = LIFE.ballHeight / (ball.width * 0.98);
    this.balls = Array.from({ length: max }, (_, i) =>
      this.add
        .image(LIFE.x + i * LIFE.step, LIFE.y, hud('ovillo_lleno'))
        .setOrigin(0, 0.42)
        .setScale(this.ballScale),
    );
    this.glowKey = radialTexture(this, 'brillo-ovillo', 40, COLOR.GOLD, 0.9);
    this.shownLife = health?.life ?? max;
    this.balls.forEach((b, i) => b.setTexture(hud(i < this.shownLife ? 'ovillo_lleno' : 'ovillo_vacio')));

    if (!health) return;
    const onHurt = (life) => this.loseBalls(life);
    const onHeal = (life) => this.gainBalls(life);
    health.on('hurt', onHurt);
    health.on('heal', onHeal);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      health.off('hurt', onHurt);
      health.off('heal', onHeal);
    });
  }

  /** El ovillo se deshace: tres cuadros del hilo soltándose y queda el aro vacío. */
  loseBalls(life) {
    // Solo los ovillos que existen (la vida puede bajar de 0 o pasar de los dibujados): un ovillo
    // que no existe rompía el temporizador y con él todo el juego.
    for (let i = Math.max(0, life); i < Math.min(this.shownLife, this.balls.length); i += 1) {
      const b = this.balls[i];
      if (!b) continue;
      ['ovillo_deshacer_1', 'ovillo_deshacer_2', 'ovillo_deshacer_3'].forEach((frame, k) => {
        this.time.delayedCall(k * 90, () => b.active && b.setTexture(hud(frame)));
      });
      this.time.delayedCall(300, () => {
        if (!b.active) return;
        b.setTexture(hud('ovillo_vacio')).setAlpha(0);
        this.tweens.add({ targets: b, alpha: 1, duration: 260 });
      });
    }
    this.shownLife = life;
    this.tweens.add({ targets: this.medal, x: MEDAL.x + 6, duration: 50, yoyo: true, repeat: 3 });
  }

  /** El ovillo se vuelve a enrollar: el cuadro "remendado" con un brillo y queda lleno. */
  gainBalls(life) {
    for (let i = Math.max(0, this.shownLife); i < Math.min(life, this.balls.length); i += 1) {
      const b = this.balls[i];
      const delay = (i - this.shownLife) * 120;
      this.time.delayedCall(delay, () => {
        if (!b?.active) return;
        b.setTexture(hud('ovillo_curado')).setScale(this.ballScale * 0.6);
        this.tweens.add({ targets: b, scale: this.ballScale, duration: 260, ease: 'Back.easeOut' });
        const glow = this.add
          .image(b.x + LIFE.ballHeight / 2, LIFE.y, this.glowKey)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.9);
        this.tweens.add({ targets: glow, scale: 2.2, alpha: 0, duration: 500, onComplete: () => glow.destroy() });
      });
      this.time.delayedCall(delay + 420, () => b.setTexture(hud('ovillo_lleno')));
    }
    this.shownLife = life;
  }

  /** Con un solo ovillo, ese late para avisar. */
  drawLife() {
    const first = this.balls[0];
    if (this.shownLife !== 1) {
      if (this.wasLow) first.setScale(this.ballScale);
      this.wasLow = false;
      return;
    }
    this.wasLow = true;
    first.setScale(this.ballScale * (1 + Math.sin(this.time.now / 160) * 0.07));
  }

  // ---------------------------------------------------------------- bolso

  /** Bolso abajo a la izquierda: apagado cuando está vacío; el color sube con la comida. */
  createBag() {
    const src = this.textures.get(hud('bolso')).getSourceImage();
    const scale = BAG.height / src.height;
    this.bagSize = { w: src.width, h: src.height };
    this.bagEmpty = this.add.image(BAG.x, BAG.y, hud('bolso')).setScale(scale).setTint(0x4a3f58).setAlpha(0.85);
    this.bagFull = this.add.image(BAG.x, BAG.y, hud('bolso')).setScale(scale);
    this.bagGlow = this.add.image(BAG.x, BAG.y, hud('bolso_brillo')).setScale(scale).setAlpha(0);
    this.lastHunger = null;
  }

  drawBag(hunger) {
    const { w, h } = this.bagSize;
    const filled = Math.round(h * hunger);
    this.bagFull.setCrop(0, h - filled, w, filled);
    // Comió: el bolso brilla un momento.
    if (this.lastHunger !== null && hunger > this.lastHunger + 0.01) {
      this.tweens.killTweensOf(this.bagGlow);
      this.bagGlow.setAlpha(1);
      this.tweens.add({ targets: this.bagGlow, alpha: 0, duration: 900, delay: 200 });
    }
    this.lastHunger = hunger;
    // Casi vacío: tiembla un poco para llamar la atención.
    const angle = hunger < 0.2 ? Math.sin(this.time.now / 90) * 4 : 0;
    [this.bagEmpty, this.bagFull, this.bagGlow].forEach((img) => img.setAngle(angle));
  }

  // ---------------------------------------------------------------- shigra (provisional)

  /** Bolsa tejida abajo a la izquierda; su contenido (papas) baja con el hambre. */
  createShigra() {
    const x = 110;
    const y = GAME_HEIGHT - 110;
    this.shigra = this.add.container(x, y);
    const bag = this.add.graphics();
    bag.fillStyle(0x7a4a2e, 1);
    bag.fillRoundedRect(-52, -44, 104, 96, 30);
    bag.lineStyle(4, COLOR.INK, 1);
    bag.strokeRoundedRect(-52, -44, 104, 96, 30);
    // Franjas tejidas.
    [COLOR.ANDEAN_RED, COLOR.GOLD, COLOR.TURQUOISE].forEach((c, i) => {
      bag.fillStyle(c, 1);
      bag.fillRect(-50, -18 + i * 22, 100, 8);
    });
    // Asa.
    bag.lineStyle(6, 0x7a4a2e, 1);
    bag.beginPath();
    bag.arc(0, -44, 34, Math.PI, 0, false);
    bag.strokePath();
    this.fill = this.add.graphics();
    this.shigra.add([bag, this.fill]);
  }

  drawShigra(hunger) {
    this.fill.clear();
    // Papas asomando por arriba: tantas como comida quede.
    const count = Math.ceil(hunger * 5);
    for (let i = 0; i < count; i += 1) {
      this.fill.fillStyle(0xc89a5a, 1);
      this.fill.fillEllipse(-34 + i * 17, -48 + (i % 2) * 6, 22, 16);
      this.fill.lineStyle(2, COLOR.INK, 1);
      this.fill.strokeEllipse(-34 + i * 17, -48 + (i % 2) * 6, 22, 16);
    }
    // Shigra casi vacía: tiembla un poco para llamar la atención.
    this.shigra.setAngle(hunger < 0.2 ? Math.sin(this.time.now / 90) * 4 : 0);
  }

  // ---------------------------------------------------------------- tarea del día (Fase 7)

  /** La tarea pendiente, bajo los ovillos: un rombo dorado y el texto en crema. */
  createTask() {
    const x = 60;
    const y = 216;
    this.taskMark = this.add.graphics({ x: x + 10, y: y + 18 });
    this.taskMark.fillStyle(COLOR.GOLD, 1).fillPoints([{ x: 0, y: -9 }, { x: 8, y: 0 }, { x: 0, y: 9 }, { x: -8, y: 0 }], true);
    this.taskText = this.add
      .text(x + 30, y, '', textStyle({ fontSize: '30px', fontStyle: 'italic', wordWrap: { width: 760 } }))
      .setShadow(...TEXT_SHADOW);
    this.taskGroup = [this.taskMark, this.taskText];
    this.taskGroup.forEach((o) => o.setAlpha(0));
    this.shownTask = null;
    const game = this.gameScene;
    const onDone = () => this.completeTask();
    game.events.on('story-task-done', onDone);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => game.events.off('story-task-done', onDone));
  }

  drawTask() {
    const text = this.gameScene.story?.taskText ?? null;
    if (text === this.shownTask || this.taskClosing) return;
    this.shownTask = text;
    this.tweens.killTweensOf(this.taskGroup);
    if (!text) {
      this.taskGroup.forEach((o) => o.setAlpha(0));
      return;
    }
    this.taskText.setText(text).setColor(CSS.CREAM);
    this.tweens.add({ targets: this.taskGroup, alpha: 1, duration: 500 });
  }

  /** Tarea cumplida: se pone dorada un momento y se va. */
  completeTask() {
    if (!this.shownTask) return;
    this.taskClosing = true;
    this.taskText.setColor(CSS.GOLD);
    this.tweens.killTweensOf(this.taskGroup);
    this.tweens.add({
      targets: this.taskGroup,
      alpha: 0,
      delay: 700,
      duration: 500,
      onComplete: () => {
        this.taskClosing = false;
        this.shownTask = null;
      },
    });
  }

  // ---------------------------------------------------------------- lo que lleva

  createInventory() {
    this.items = this.add.text(200, GAME_HEIGHT - 120, '', textStyle({ fontSize: '30px', lineSpacing: 6 }));
    this.items.setShadow(...TEXT_SHADOW);
  }

  drawInventory(inv) {
    const plants = Object.entries(inv.plantas ?? {})
      .filter(([, n]) => n > 0)
      .map(([name, n]) => `${name} × ${n}`);
    const lines = [];
    if (inv.piedras) lines.push(`Piedras × ${inv.piedras}`);
    if (inv.lena) lines.push(`Leña × ${inv.lena}`);
    if (plants.length) lines.push(plants.join('   '));
    this.items.setText(lines.join('\n'));
  }

  // ---------------------------------------------------------------- cada fotograma

  update() {
    const game = this.gameScene;
    if (!game.survival) return;
    const s = game.survival;
    this.frost.setAlpha(Phaser.Math.Clamp((s.cold - 0.15) / 0.85, 0, 1));
    if (this.hasHud) {
      this.drawFace(s);
      this.drawLife();
      this.drawBag(s.hunger);
    } else {
      this.drawShigra(s.hunger);
    }
    this.drawInventory(game.inventory);
    this.drawTask();
  }

  showToast(text) {
    this.toast.setText(text).setAlpha(1);
    this.tweens.killTweensOf(this.toast);
    this.tweens.add({ targets: this.toast, alpha: 0, delay: 1600, duration: 500 });
  }
}
