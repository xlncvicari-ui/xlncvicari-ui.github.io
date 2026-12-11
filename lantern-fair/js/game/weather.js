// Weather and natural moods (2026-12-10, the owner: "wind or natural phenomena that make the games act differently at
// random"). Most of the time the air is calm. Every couple of minutes something drifts in for half a minute or so and
// changes how things fly: a breeze pushes every throw a little sideways, gusts come and go, the air turns light so balls
// hang longer, or thick so they slow down. Each world has its own. You're told when one starts, you see it (leaves,
// dust, snow or mist drifting the way the wind blows), and it only touches things in the air, never you.
// Calm in campaign stages (fixed conditions) and in the headless tests.
import { V3, HEADLESS } from '../core/util.js';

// a: sideways push (m/s2) along the wind, lift: extra upward (m/s2, + makes things float), drag: extra slowing (1/s)
const MOODS = {
  earth: [
    { id: 'breeze', name: 'A sea breeze picks up', a: 0.55, look: 'leaf' },
    { id: 'gusts', name: 'Gusty! The wind comes and goes', a: 0.9, gust: true, look: 'leaf' },
    { id: 'float', name: 'The air goes light and floaty', lift: 1.4, look: 'seed' },
  ],
  europa: [
    { id: 'tide', name: 'Jupiter\'s tide tugs at everything', a: 0.45, toward: [0.7, 0, -0.6], look: 'snow' },
    { id: 'float', name: 'Ice mist: the air goes still and light', lift: 1.2, look: 'snow' },
    { id: 'gusts', name: 'Snow squalls across the ice', a: 0.8, gust: true, look: 'snow' },
  ],
  mars: [
    { id: 'dust', name: 'A dust wind blows down the canyon', a: 0.7, look: 'dust' },
    { id: 'devils', name: 'Dust devils: gusts from every side', a: 1.0, gust: true, swirl: true, look: 'dust' },
    { id: 'thin', name: 'Thin air: things fly further', drag: -0.04, lift: 0.5, look: 'dust' },
  ],
  titan: [
    { id: 'drizzle', name: 'A soft methane drizzle: thick, slow air', drag: 0.35, look: 'rain' },
    { id: 'breeze', name: 'A breeze off the lake', a: 0.5, look: 'mist' },
    { id: 'gusts', name: 'Saturn winds in gusts', a: 0.85, gust: true, look: 'mist' },
  ],
};
export const WEATHER = { CALM_MIN: 70, CALM_MAX: 150, LAST_MIN: 25, LAST_MAX: 45, FADE: 4 };
const LOOK = { leaf: ['#d89a4a', '#a8c06a', '#e8c07a'], seed: ['#ffffff', '#f4f0e0'], snow: ['#ffffff', '#dff4ff'], dust: ['#d8865a', '#c87a4a', '#e8b080'], rain: ['#c8b4a0', '#a89a8a'], mist: ['#e8e0d0', '#ffffff'] };

export class Weather {
  constructor(game) {
    this.game = game;
    this.realm = game.theme.realm || 'earth';
    this.mood = null; this.k = 0; this.t = 0;
    this.next = WEATHER.CALM_MIN * 0.5 + Math.random() * 40;
    this.dir = new V3(1, 0, 0); this.gustK = 1; this._spawn = 0;
    this._pre = dt => this._push(dt);
    game.phys.preStep.add(this._pre);
  }
  get on() { const g = this.game; return !HEADLESS && g.profiles?.global?.weather !== false && !g.round?.campaign; }
  update(dt) {
    if (!this.on) { this.mood = null; this.k = 0; return; }
    this.t += dt;
    if (!this.mood) {
      this.next -= dt;
      if (this.next <= 0) this.start();
    } else {
      this.left -= dt;
      this.k = Math.min(1, this.k + dt / WEATHER.FADE);
      if (this.left <= 0) this.k = Math.max(0, this.k - 2 * dt / WEATHER.FADE);
      if (this.left <= 0 && this.k <= 0) { this.mood = null; this.next = WEATHER.CALM_MIN + Math.random() * (WEATHER.CALM_MAX - WEATHER.CALM_MIN); this.game.fx?.say?.('The air is calm again', this._front()); }
      // gusts: a slow swell and fall; swirls: the direction wanders
      const m = this.mood;
      if (m?.gust) this.gustK = 0.35 + 0.65 * Math.max(0, Math.sin(this.t * 0.9) * Math.sin(this.t * 0.37 + 1));
      if (m?.swirl) this.dir.set(Math.cos(this.t * 0.25), 0, Math.sin(this.t * 0.25));
      this._particles(dt);
    }
  }
  start(id = null) {
    const list = MOODS[this.realm] || MOODS.earth;
    const m = (id && list.find(x => x.id === id)) || list[Math.floor(Math.random() * list.length)];
    this.mood = m; this.k = 0; this.left = WEATHER.LAST_MIN + Math.random() * (WEATHER.LAST_MAX - WEATHER.LAST_MIN); this.gustK = 1;
    if (m.toward) this.dir.set(...m.toward).normalize(); else { const a = Math.random() * Math.PI * 2; this.dir.set(Math.cos(a), 0, Math.sin(a)); }
    const g = this.game;
    g.fx?.say?.(m.name, this._front());
    g.audio?.play('whoosh', { strength: 0.5 });
  }
  _front() { const r = this.game.rig; return r.head().add(r.forward().multiplyScalar(1.6)).add(new V3(0, 0.25, 0)); }
  // before every physics step: nudge everything that's flying (a booth's throws and loose toys)
  _push(dt) {
    const m = this.mood; if (!m || this.k <= 0) return;
    const g = this.game, b = g.round?.state === 'playing' ? g.round.booth : null;
    const k = this.k * (m.gust ? this.gustK : 1);
    const ax = (m.a || 0) * k * this.dir.x, az = (m.a || 0) * k * this.dir.z, ay = (m.lift || 0) * k, drag = (m.drag || 0) * k;
    const push = it => {
      if (it.state !== 'flying' || !it.body || it.tool) return;
      const mass = it.body.mass(); if (!(mass > 0)) return;
      let ix = ax * mass * dt, iy = ay * mass * dt, iz = az * mass * dt;
      if (drag) { const v = it.body.linvel(); ix -= v.x * drag * mass * dt; iy -= v.y * drag * mass * dt; iz -= v.z * drag * mass * dt; }
      it.body.applyImpulse({ x: ix, y: iy, z: iz }, true);
    };
    if (b) for (const it of b.items) push(it);
    for (const it of g.toys?.list || []) push(it);
  }
  // you see the wind: a few leaves, seeds, flakes or motes drifting past you the way it blows
  _particles(dt) {
    const g = this.game, fx = g.fx; if (!fx?.add) return;
    this._spawn -= dt; if (this._spawn > 0) return;
    this._spawn = 0.12 / Math.max(0.2, this.k);
    const m = this.mood, cols = LOOK[m.look] || LOOK.leaf, head = g.rig.head(), k = this.k * (m.gust ? this.gustK : 1);
    const sp = 0.6 + (m.a || 0.3) * 2.2 * k, up = m.lift ? 0.25 : m.look === 'rain' ? -1.6 : m.look === 'snow' ? -0.35 : 0;
    const from = head.clone().addScaledVector(this.dir, -6).add(new V3((Math.random() - 0.5) * 10, -1 + Math.random() * 3, (Math.random() - 0.5) * 10));
    fx.add({ pos: from, vel: this.dir.clone().multiplyScalar(sp).add(new V3(0, up, 0)), life: 6, size: m.look === 'dust' ? 0.05 : 0.035, color: cols[Math.floor(Math.random() * cols.length)], shape: m.look === 'leaf' ? 'petal' : 'dot', drag: 0, spin: 2, wobble: 0.3, alpha: m.look === 'mist' || m.look === 'dust' ? 0.45 : 0.85 });
  }
  dispose() { this.game.phys.preStep.delete(this._pre); }
}
