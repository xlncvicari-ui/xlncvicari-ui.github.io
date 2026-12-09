// Catching a wild kinling: the TETHER TUG. Our own capture, made for hands in VR.
// You throw a bond charm at a wild kinling. When it lands, a thread of light runs from the charm to your hand. Squeeze
// the trigger and hold on: the kinling tugs away in bursts. The thread's TENSION is its pull plus yours (how far you
// draw your hand back toward you, up to about 25 cm). Keep the tension in the glowing band and the bond fills up.
//   too tight (above the band for a moment): the charm cracks and it breaks free
//   too slack (below the band too long):     it slips the thread
// So: pull when it rests, give when it tugs. Weaker kinlings (low health, slowed by a status) fill faster; rarer ones
// tug harder, more often, and the band is narrower. Better charms widen the band and fill faster.
import { RARITY } from '../data/affinities.js';
import { BY_SPECIES } from '../data/roster.js';
import { rng } from './rng.js';

export const CHARMS = {
  bond:    { name: 'Bond Charm',    need: 1.0, band: 1.0, color: '#7ad8c8', desc: 'The everyday charm.' },
  kindred: { name: 'Kindred Charm', need: 0.8, band: 1.2, color: '#ff9ad0', desc: 'Fills faster and holds a wider band.' },
  star:    { name: 'Star Charm',    need: 0.6, band: 1.45, color: '#ffcf4a', desc: 'For the ones you only see once.' },
};
export const TUG = { lo: 0.42, hi: 0.72, mid: 0.57, snapAt: 0.9, snapSec: 0.55, slackAt: 0.22, slackSec: 1.6, handPull: 0.25 };

export class Tug {
  // wild: the kinling; hpFrac 0..1; slowed: it has a status that slows it; charm: CHARMS key
  constructor({ wild, hpFrac = 1, slowed = false, charm = 'bond', seed = 1 }) {
    const sp = BY_SPECIES[wild.species], rar = RARITY[sp.rarity], c = CHARMS[charm] || CHARMS.bond;
    this.r = rng(seed);
    this.need = rar.captureSec * (0.45 + 0.85 * hpFrac) * (slowed ? 0.85 : 1) * (wild.gilded ? 1.15 : 1) * c.need;
    const rank = ['common', 'uncommon', 'rare', 'epic', 'mythic'].indexOf(sp.rarity);
    const half = (TUG.hi - TUG.lo) / 2 * c.band * (1 - rank * 0.035);
    this.lo = TUG.mid - half; this.hi = TUG.mid + half;
    this.strength = (0.5 + rank * 0.1) * (0.6 + 0.7 * hpFrac);   // how hard its tugs are
    this.every = [1.5 - rank * 0.15, 0.6];                           // seconds between tugs: mean, spread
    this.phase = this.r() * 6.28; this.progress = 0; this.tension = 0.3; this.creature = 0.2; this.state = 'tugging';
    this.strain = 0; this.slack = 0; this.t = 0;
    this.nextTug = 0.4 + this.r() * 0.5; this.tugT = 0; this.tugLen = 0.5; this.tugPeak = 0;
  }
  // playerPull: 0..1 (0 = hand where it was when you squeezed, 1 = drawn back TUG.handPull metres or more)
  update(dt, playerPull) {
    if (this.state !== 'tugging') return this.state;
    this.t += dt;
    // the kinling's pull: a resting sway plus sudden tugs
    this.nextTug -= dt;
    if (this.nextTug <= 0) {
      this.tugT = 0; this.tugLen = 0.35 + this.r() * 0.45; this.tugPeak = this.strength * (0.7 + this.r() * 0.6);
      this.nextTug = this.every[0] + (this.r() - 0.5) * 2 * this.every[1] + this.tugLen;
    }
    let tug = 0;
    if (this.tugT < this.tugLen) { this.tugT += dt; tug = this.tugPeak * Math.sin(Math.PI * Math.min(1, this.tugT / this.tugLen)); }
    // its resting pull wanders slowly (so a hand held still drifts out of the band), tugs come on top
    const wander = 0.5 + 0.3 * Math.sin(this.t * 0.9 + this.phase) + 0.2 * Math.sin(this.t * 2.3 + this.phase * 2.1);
    // capped below the snap point: if you give it all the slack, a tug can cost you progress but never snaps the charm
    this.creature = Math.min(TUG.snapAt - 0.06, 0.05 + 0.4 * wander + tug);
    const p = Math.max(0, Math.min(1, playerPull));
    // tension follows the sum with a little lag (the thread stretches)
    const target = this.creature + p * 0.62;
    this.tension += (target - this.tension) * Math.min(1, dt * 10);
    const inBand = this.tension >= this.lo && this.tension <= this.hi;
    if (inBand) { this.progress += dt / this.need; this.strain = Math.max(0, this.strain - dt); this.slack = Math.max(0, this.slack - dt * 2); }
    else if (this.tension > this.hi) {
      this.progress -= dt / this.need * 0.8;
      if (this.tension > TUG.snapAt) this.strain += dt; else this.strain = Math.max(0, this.strain - dt * 0.5);
    } else {
      this.progress -= dt / this.need * 0.6;
      if (this.tension < TUG.slackAt) this.slack += dt; else this.slack = Math.max(0, this.slack - dt * 0.5);
    }
    this.progress = Math.max(0, this.progress);
    if (this.progress >= 1) this.state = 'caught';
    else if (this.strain >= TUG.snapSec) this.state = 'snapped';
    else if (this.slack >= TUG.slackSec) this.state = 'slipped';
    return this.state;
  }
  get inBand() { return this.tension >= this.lo && this.tension <= this.hi; }
}

// After a failed tug, does it run away? Rarer ones are skittish.
export function fleeChance(species) { return [0.08, 0.12, 0.2, 0.3, 0.4][['common', 'uncommon', 'rare', 'epic', 'mythic'].indexOf(BY_SPECIES[species].rarity)]; }
