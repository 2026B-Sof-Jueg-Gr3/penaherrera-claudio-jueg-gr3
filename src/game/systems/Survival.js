import Phaser from 'phaser';

// Supervivencia ligera (mecanicas.md §6, GDD): hambre, frío y cansancio. Sin números ni barras:
// la interfaz los dibuja como la shigra, la escarcha en el borde y la respiración de Inti.
// Si el hambre se agota o el frío llega al límite, Inti se desmaya (evento 'faint').
//
// Valores de 0 a 1. Ritmos del nivel 0, suaves: se ajustan jugando.

const RATES = {
  hungerPerSecond: 1 / 480, //        la shigra se vacía en 8 minutos
  coldDay: -1 / 60, //                de día el frío se va solo
  coldNight: 1 / 240, //              de noche llega al límite en 4 minutos
  coldStorm: 1 / 120, //              con lluvia o granizo, en 2
  coldFogata: -1 / 8, //              junto a una fogata prendida se va enseguida
  ponchoFactor: 0.4, //               el poncho deja pasar el 40 % del frío
  wayraFactor: 0.6, //                montado, la lana de Wayra abriga
  hugFactor: 0.3, //                  abrazado a Yana
  tiredRun: 1 / 9, //                 correr 9 s seguidos agota
  restWalk: 1 / 6, //                 caminando o quieto se recupera en 6 s
};

export default class Survival extends Phaser.Events.EventEmitter {
  constructor(stats) {
    super();
    this.hunger = stats?.hunger ?? 0.75; // 1 = shigra llena
    this.cold = stats?.cold ?? 0;
    this.tiredness = stats?.tiredness ?? 0;
    this.exhausted = false; //              agotado: no puede correr hasta recuperarse
    this.fainted = false;
  }

  /**
   * @param {number} dt segundos
   * @param {{time:string, weather:string, running:boolean, poncho:boolean, riding:boolean,
   *          nearFire:boolean, hugging:boolean}} ctx
   */
  update(dt, ctx) {
    if (this.fainted) return;
    this.hunger = Phaser.Math.Clamp(this.hunger - RATES.hungerPerSecond * dt, 0, 1);

    let cold;
    if (ctx.nearFire) cold = RATES.coldFogata;
    else if (ctx.weather === 'lluvia' || ctx.weather === 'granizo') cold = RATES.coldStorm;
    else if (ctx.time === 'noche') cold = RATES.coldNight;
    else cold = RATES.coldDay;
    if (cold > 0) {
      if (ctx.poncho) cold *= RATES.ponchoFactor;
      if (ctx.riding) cold *= RATES.wayraFactor;
      if (ctx.hugging) cold *= RATES.hugFactor;
    }
    this.cold = Phaser.Math.Clamp(this.cold + cold * dt, 0, 1);

    const tired = ctx.running ? RATES.tiredRun : -RATES.restWalk;
    this.tiredness = Phaser.Math.Clamp(this.tiredness + tired * dt, 0, 1);
    if (this.tiredness >= 1) this.exhausted = true;
    if (this.exhausted && this.tiredness < 0.4) this.exhausted = false;

    if (this.hunger <= 0 || this.cold >= 1) {
      this.fainted = true;
      this.emit('faint', this.hunger <= 0 ? 'hambre' : 'frio');
    }
  }

  eat(amount = 0.35) {
    this.hunger = Math.min(1, this.hunger + amount);
  }

  warmUp() {
    this.cold = 0;
  }

  snapshot() {
    return { hunger: this.hunger, cold: this.cold, tiredness: this.tiredness };
  }
}
