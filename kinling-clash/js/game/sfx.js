// Game sounds on top of the borrowed synth (js/core/audio.js, from Lantern Fair): every move's affinity has its own
// little voice, made in code like the rest (no sound files).
import { Audio } from '../core/audio.js';

const midi = m => 440 * Math.pow(2, (m - 69) / 12);

export class Sfx extends Audio {
  play(name, opts = {}) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.voices > this.maxVoices) return;
    const k = Math.max(0.05, Math.min(1, opts.strength ?? 0.6)), t = c.currentTime + 0.005, r = Math.random;
    const own = n => this._out(opts.pos, 1);
    switch (name) {
      case 'send': { const o = own(); this._noise(o, t, 0.25, { vol: 0.18, type: 'bandpass', f: 800, f2: 3000, q: 1 }); [0, 7, 12].forEach((s, i) => this._bell(o, midi(76 + s), t + 0.08 + i * 0.05, 0.6, 0.1)); return; }
      case 'recall': { const o = own(); this._noise(o, t, 0.3, { vol: 0.14, type: 'bandpass', f: 3000, f2: 600, q: 1 }); return; }
      case 'charge': { const o = own(); this._tone(o, 300, t, 0.3, { vol: 0.06 * k, f2: 700, type: 'triangle' }); return; }
      case 'swipe': { const o = own(); this._noise(o, t, 0.08, { vol: 0.12 * k, type: 'bandpass', f: 1800, f2: 900, q: 1.5 }); return; }
      case 'hit': { const o = own(); this._tone(o, 180 + r() * 40, t, 0.09, { vol: 0.3 * k, f2: 90 }); this._noise(o, t, 0.04, { vol: 0.15 * k, f: 2500 }); return; }
      case 'hitBig': { const o = own(); this._tone(o, 120, t, 0.2, { vol: 0.4, f2: 50 }); this._noise(o, t, 0.12, { vol: 0.3, f: 3500, f2: 600 }); this._bell(o, 1400, t, 0.3, 0.06); return; }
      case 'whiff': { const o = own(); this._noise(o, t, 0.12, { vol: 0.08, type: 'bandpass', f: 1200, f2: 2400, q: 2 }); return; }
      case 'faint': { const o = own(); [67, 64, 60].forEach((m, i) => this._tone(o, midi(m), t + i * 0.12, 0.25, { vol: 0.1, type: 'triangle' })); return; }
      case 'heal': { const o = own(); [72, 76, 79, 84].forEach((m, i) => this._bell(o, midi(m), t + i * 0.06, 0.7, 0.07)); return; }
      case 'toss': return super.play('whoosh', { ...opts, strength: 0.4 });
      case 'land': return super.play('wood', { ...opts, strength: 0.4 });
      case 'thud': return super.play('thunk', opts);
      case 'blink': return super.play('teleport', opts);
      case 'tug': { const o = own(); this._tone(o, 90 + k * 160, t, 0.12, { vol: 0.05 + k * 0.08, type: 'sawtooth', f2: 70 + k * 120 }); return; }
      case 'caught': return super.play('ace', opts);
      case 'snap': { const o = own(); this._noise(o, t, 0.2, { vol: 0.4, type: 'highpass', f: 2000 }); this._bell(o, 2400, t, 0.4, 0.1, [1, 1.47, 2.13]); return; }
      case 'win': return super.play('cheer', opts);
      case 'lose': return super.play('buzzer', opts);
      case 'rustle': { const o = own(); this._noise(o, t, 0.35, { vol: 0.12, type: 'bandpass', f: 2500, q: 0.8, attack: 0.05 }); return; }
      case 'spot': { const o = own(); this._bell(o, midi(88), t, 0.4, 0.1); this._bell(o, midi(93), t + 0.08, 0.5, 0.1); return; }
    }
    if (name.startsWith('cast-')) {
      const aff = name.slice(5), o = own();
      switch (aff) {
        case 'ember': this._noise(o, t, 0.45, { vol: 0.25 * k, f: 700, f2: 2500, attack: 0.03 }); this._tone(o, 110, t, 0.3, { vol: 0.12, f2: 70 }); break;
        case 'tide': super.play('splash', { ...opts, strength: 0.5 * k }); break;
        case 'bloom': [0, 5, 9].forEach((s, i) => this._tone(o, midi(67 + s), t + i * 0.04, 0.25, { vol: 0.08, type: 'triangle' })); this._noise(o, t, 0.2, { vol: 0.08, type: 'bandpass', f: 4000 }); break;
        case 'gale': this._noise(o, t, 0.55, { vol: 0.25 * k, type: 'bandpass', f: 400, f2: 2200, q: 1.1, attack: 0.08 }); break;
        case 'stone': this._tone(o, 70, t, 0.35, { vol: 0.35, f2: 40 }); this._noise(o, t, 0.25, { vol: 0.2, f: 500 }); break;
        case 'volt': this._tone(o, 1600, t, 0.18, { vol: 0.07, type: 'square', f2: 300 }); this._noise(o, t, 0.15, { vol: 0.12, type: 'highpass', f: 4000 }); break;
        case 'frost': this._bell(o, 2600 + r() * 400, t, 0.5, 0.08, [1, 1.47, 2.13, 2.9]); this._noise(o, t, 0.3, { vol: 0.08, type: 'highpass', f: 5000 }); break;
        case 'shade': this._tone(o, 90, t, 0.6, { vol: 0.18, type: 'sine', f2: 55, attack: 0.1 }); this._tone(o, 93, t, 0.6, { vol: 0.12, type: 'sine', f2: 57, attack: 0.1 }); break;
        case 'lumen': [79, 83, 86, 91].forEach((m, i) => this._bell(o, midi(m), t + i * 0.03, 0.9, 0.07)); break;
        case 'echo': for (let i = 0; i < 4; i++) this._tone(o, 520, t + i * 0.09, 0.08, { vol: 0.12 * Math.pow(0.6, i), type: 'triangle' }); break;
        case 'rift': this._tone(o, 220, t, 0.7, { vol: 0.1, f2: 880, type: 'sine', attack: 0.05 }); this._tone(o, 330, t, 0.7, { vol: 0.08, f2: 110, type: 'sine', attack: 0.05 }); break;
        default: this._tone(o, 600, t, 0.1, { vol: 0.1 });
      }
      return;
    }
    return super.play(name, opts);
  }
}
