import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { textStyle, TEXT_SHADOW } from '../ui/theme.js';
import { radialTexture } from '../ui/textures.js';
import { DEVICE, DEVICE_KEY } from './Input.js';

// Botón de Acción (mecanicas.md §1–2): un solo botón para recoger, comer, prender la fogata y
// descansar en ella. Sobre el objeto más cercano aparece el botón que hay que pulsar y qué hace.
// Cada objeto es { id, x, y, radius, label() , act() , visible }.

const RANGE = 110;

export default class Interactions {
  /** @param {Phaser.Scene} scene @param {import('../objects/Player.js').default} player */
  constructor(scene, player) {
    this.scene = scene;
    this.player = player;
    this.items = [];
    this.current = null;

    this.prompt = scene.add.container(0, 0).setDepth(190).setVisible(false);
    this.promptBox = scene.add.graphics();
    this.promptKey = scene.add.text(0, 0, 'E', textStyle({ fontSize: '26px', fontStyle: 'bold', color: CSS.INK })).setOrigin(0.5);
    this.promptText = scene.add
      .text(0, 0, '', textStyle({ fontSize: '28px', color: CSS.CREAM }))
      .setOrigin(0, 0.5)
      .setShadow(...TEXT_SHADOW);
    this.prompt.add([this.promptBox, this.promptKey, this.promptText]);
  }

  add(item) {
    this.items.push({ radius: RANGE, visible: true, ...item });
    return item;
  }

  remove(id) {
    this.items = this.items.filter((item) => item.id !== id);
    if (this.current?.id === id) this.current = null;
  }

  /** Cada fotograma: elige el objeto más cercano, dibuja su aviso y responde a Acción. */
  update() {
    const p = this.player;
    if (p.riding || p.climbing) {
      this.show(null);
      return;
    }
    let best = null;
    let bestD = Infinity;
    for (const item of this.items) {
      if (!item.visible || (item.enabled && !item.enabled())) continue;
      const d = Math.hypot(item.x - p.x, (item.y - p.y) * 0.6);
      if (d < item.radius && d < bestD) {
        best = item;
        bestD = d;
      }
    }
    this.show(best);
    if (best && p.controls.justPressed('action')) best.act();
  }

  show(item) {
    this.current = item;
    if (!item) {
      this.prompt.setVisible(false);
      return;
    }
    const label = typeof item.label === 'function' ? item.label() : item.label;
    const pad = this.scene.registry.get(DEVICE_KEY) === DEVICE.GAMEPAD;
    this.promptKey.setText(pad ? 'B' : 'E');
    this.promptText.setText(label);
    const w = 40;
    this.promptBox.clear();
    this.promptBox.fillStyle(pad ? COLOR.ANDEAN_RED : 0xfff4e0, 1).fillRoundedRect(-w / 2, -w / 2, w, w, pad ? 20 : 8);
    this.promptBox.lineStyle(3, COLOR.INK, 1).strokeRoundedRect(-w / 2, -w / 2, w, w, pad ? 20 : 8);
    this.promptKey.setColor(pad ? CSS.CREAM : CSS.INK);
    this.promptText.setX(w / 2 + 10);
    const total = w + 10 + this.promptText.width;
    const bob = Math.sin(this.scene.time.now / 220) * 4; // flota suavemente
    this.prompt.setPosition(item.x - total / 2 + w / 2, (item.promptY ?? item.y - 130) + bob);
    this.prompt.setVisible(true);
  }

  /** Brillo que sube al recoger algo. */
  sparkle(x, y, color = COLOR.GOLD) {
    const glow = this.scene.add
      .image(x, y, radialTexture(this.scene, `brillo-${color}`, 30, color, 0.9))
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(60);
    this.scene.tweens.add({ targets: glow, y: y - 90, scale: 2.4, alpha: 0, duration: 900, onComplete: () => glow.destroy() });
  }
}
