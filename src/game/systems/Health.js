import Phaser from 'phaser';

// Vida de Inti: ovillos de lana (docs/arte/encargo_hud_vida.md). Unidades sueltas, como las
// máscaras de Hollow Knight: un golpe deshace un ovillo, comer enrolla uno, descansar en la
// fogata los enrolla todos. Sin ovillos, Inti se desmaya (sin Game Over).
// Aparte de la supervivencia (hambre, frío, cansancio), que sigue igual.
//
// Eventos: 'hurt' (vida, motivo) · 'heal' (vida, antes) · 'faint' (motivo).

export const MAX_LIFE = 5;
const INVULNERABLE_MS = 1200; // tras un golpe, un momento sin recibir otro (parpadea)

export default class Health extends Phaser.Events.EventEmitter {
  constructor(life) {
    super();
    this.max = MAX_LIFE;
    this.life = Phaser.Math.Clamp(life ?? MAX_LIFE, 0, MAX_LIFE);
    this.invulnerableUntil = 0;
  }

  /** ¿Puede recibir un golpe ahora? */
  canBeHurt(now) {
    return this.life > 0 && now >= this.invulnerableUntil;
  }

  /** Un golpe. Devuelve si dolió (no, si estaba en su momento de invulnerabilidad). */
  hurt(now, reason, amount = 1) {
    if (!this.canBeHurt(now)) return false;
    this.life = Math.max(0, this.life - amount);
    this.invulnerableUntil = now + INVULNERABLE_MS;
    this.emit('hurt', this.life, reason);
    if (this.life === 0) this.emit('faint', reason);
    return true;
  }

  heal(amount = 1) {
    const before = this.life;
    this.life = Math.min(this.max, this.life + amount);
    if (this.life !== before) this.emit('heal', this.life, before);
  }

  fill() {
    this.heal(this.max);
  }
}
