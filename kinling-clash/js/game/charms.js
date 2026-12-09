// Charms you can pick up and throw. Two trays sit on your edge of the table: your party's charms (one per kinling, in
// its affinity's color) and, on wild trips, your bond charms for catching. Reach with a hand and squeeze the grip to
// pick one up; throw it onto the table. A party charm sends (or swaps in) that kinling where it lands; a bond charm that
// lands on or near a wild kinling starts the tether tug. A charm that misses rolls back to its tray.
// Without a headset: click a party card or the bond charm button instead (the charm flies by itself).
import { THREE, V3, TAU } from '../core/util.js';
import { TABLE, ARENA } from '../sim/arena.js';
import { CHARMS } from '../sim/capture.js';

const G = 9.81, GRAB_R = 0.09;
let hexGeo = null, rimGeo = null;
function geos() {
  if (hexGeo) return;
  hexGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.014, 6); hexGeo.rotateY(Math.PI / 6);
  rimGeo = new THREE.TorusGeometry(0.02, 0.0028, 6, 18); rimGeo.rotateX(Math.PI / 2);
}

export class Charm {
  constructor(tray, kind, color, data) {
    geos();
    this.tray = tray; this.kind = kind; this.data = data;
    this.group = new THREE.Group();
    this.body = new THREE.Mesh(hexGeo, new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.3, emissive: color, emissiveIntensity: 0.25 }));
    this.rim = new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.rim.position.y = 0.0075;
    this.group.add(this.body, this.rim);
    this.home = new V3(); this.state = 'rest'; this.vel = new V3(); this.hand = null; this.t = 0;
    tray.parent.add(this.group);
  }
  dispose() { this.group.parent?.remove(this.group); this.body.material.dispose(); this.rim.material.dispose(); }
}

export class CharmTray {
  // parent: table space (y = 0 is the table top). onLand(charm, x, z) returns true if the throw did something.
  constructor(game, parent, { onLand } = {}) {
    this.game = game; this.parent = parent; this.onLand = onLand; this.charms = [];
  }
  setParty(party, hp) {
    for (const c of this.charms.filter(c => c.kind === 'party')) c.dispose();
    this.charms = this.charms.filter(c => c.kind !== 'party');
    party.forEach((k, i) => {
      const c = new Charm(this, 'party', this.game.affColor(k), { idx: i, kin: k });
      c.home.set(-0.62 + i * 0.07, 0.008, TABLE.d / 2 - 0.07);
      c.group.position.copy(c.home); this.charms.push(c);
    });
    this.setHp(hp);
  }
  setHp(hp) { for (const c of this.charms) if (c.kind === 'party') { c.out = !(hp[c.data.idx] > 0); c.body.material.opacity = c.out ? 0.35 : 1; c.body.material.transparent = c.out; } }
  setBond(counts) {
    for (const c of this.charms.filter(c => c.kind === 'bond')) c.dispose();
    this.charms = this.charms.filter(c => c.kind !== 'bond');
    let i = 0;
    for (const [kind, n] of Object.entries(counts)) {
      if (!n) continue;
      const c = new Charm(this, 'bond', CHARMS[kind].color, { charm: kind, count: n });
      c.home.set(0.48 + i * 0.075, 0.008, TABLE.d / 2 - 0.07); c.group.position.copy(c.home); this.charms.push(c); i++;
    }
  }
  // Throw a charm by itself in an arc to a table spot (desktop clicks, bots).
  lob(charm, x, z, time = 0.55) {
    const from = charm.group.position.clone(), to = new V3(x, 0.008, z);
    charm.vel.set((to.x - from.x) / time, (to.y - from.y) / time + G * time / 2, (to.z - from.z) / time);
    charm.state = 'fly'; charm.t = 0;
    this.game.sfx('toss');
  }
  update(dt) {
    const hands = this.game.input.hands, local = new V3();
    for (const c of this.charms) {
      c.t += dt;
      if (c.state === 'rest') {
        c.group.position.lerp(c.home, 1 - Math.exp(-dt * 10));
        c.group.rotation.y += dt * 0.6;
        c.rim.material.color.set(c.out ? 0x555555 : 0xffffff);
        // pick up
        for (const h of hands) {
          if (!h.connected || h.held || !h.down('grip') || c.out) continue;
          this.parent.worldToLocal(local.copy(h.holdPoint()));
          if (local.distanceTo(c.group.position) < GRAB_R) { c.state = 'held'; c.hand = h; h.held = c; h.pulse(0.3, 30); this.game.sfx('pick'); break; }
        }
      } else if (c.state === 'held') {
        const h = c.hand;
        this.parent.worldToLocal(local.copy(h.holdPoint()));
        c.group.position.copy(local);
        if (h.up('grip') || !h.connected) {
          h.held = null; c.hand = null; c.thrownBy = h;
          const vw = h.tracker.velocity(this.game.input.time);
          // world velocity to table space (the table may be turned in mixed reality)
          const q = this.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
          c.vel.copy(vw).applyQuaternion(q);
          if (c.vel.length() < 0.4) { c.state = 'rest'; continue; }   // set down gently: back to the tray
          c.state = 'fly'; c.t = 0; this.game.sfx('toss');
        }
      } else if (c.state === 'fly') {
        c.vel.y -= G * dt;
        c.group.position.addScaledVector(c.vel, dt);
        c.group.rotation.x += dt * 9; c.group.rotation.z += dt * 5;
        const p = c.group.position;
        if (p.y <= 0.008 && c.vel.y < 0) {
          p.y = 0.008; c.group.rotation.set(0, 0, 0);
          const onTable = Math.abs(p.x) <= TABLE.w / 2 && Math.abs(p.z) <= TABLE.d / 2;
          const inArena = Math.abs(p.x) <= ARENA.hx && Math.abs(p.z) <= ARENA.hz;
          this.game.fx.ring(new V3(p.x, 0, p.z), c.body.material.color, 0.06, { life: 0.4 });
          this.game.sfx('land', p.clone());
          const used = onTable && inArena && this.onLand?.(c, p.x, p.z);
          c.state = 'rest';
          if (!used) this.game.fx.text('back to the tray', new V3(p.x, 0.06, p.z), { size: 0.016, color: '#c8d0e0' });
        }
        if (p.y < -1.5 || c.t > 4) c.state = 'rest';
      }
    }
  }
  dispose() { for (const c of this.charms) c.dispose(); this.charms = []; }
}
void TAU;
