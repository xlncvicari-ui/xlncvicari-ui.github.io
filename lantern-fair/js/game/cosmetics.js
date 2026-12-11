// The prize shop's catalog and how each prize is drawn. Prizes are cosmetic only, bought with tickets earned by playing,
// shown with their price before you buy (no random boxes, no real money).
// Categories: hat, shirt, pet (wear them on your caricature / avatar), cursor, trail (your pointer), effect (what bursts
// when you score), namestyle and card (how your name looks on the scorecard and leaderboard).
import { THREE, V3 } from '../core/util.js';
import { merged } from '../core/kit.js';

const P = Math.PI;
export const CATS = [
  { id: 'hat', name: 'Hats' }, { id: 'shirt', name: 'Shirts' }, { id: 'pet', name: 'Pets' },
  { id: 'cursor', name: 'Pointers' }, { id: 'trail', name: 'Trails' }, { id: 'effect', name: 'Score Effects' },
  { id: 'namestyle', name: 'Name Styles' }, { id: 'card', name: 'Title Cards' },
  { id: 'ball', name: 'Balls' }, { id: 'glove', name: 'Mitts' },
];

// theme: only sold at that fair's shop (a reason to visit every fair). free: everyone starts with it.
export const CATALOG = [
  // hats
  { id: 'hat-none', cat: 'hat', name: 'No hat', price: 0, free: true },
  { id: 'hat-paper', cat: 'hat', name: 'Paper Crown', price: 40 },
  { id: 'hat-party', cat: 'hat', name: 'Party Cone', price: 60 },
  { id: 'hat-boater', cat: 'hat', name: 'Straw Boater', price: 90 },
  { id: 'hat-beanie', cat: 'hat', name: 'Propeller Beanie', price: 120 },
  { id: 'hat-flower', cat: 'hat', name: 'Flower Crown', price: 140 },
  { id: 'hat-ears', cat: 'hat', name: 'Bunny Ears', price: 150 },
  { id: 'hat-top', cat: 'hat', name: 'Ringmaster Top Hat', price: 260 },
  { id: 'hat-captain', cat: 'hat', name: 'Captain\'s Cap', price: 180, theme: 'boardwalk' },
  { id: 'hat-witch', cat: 'hat', name: 'Moon Witch Hat', price: 180, theme: 'gothic' },
  { id: 'hat-halo', cat: 'hat', name: 'Cloud Halo', price: 180, theme: 'clouds' },
  // shirts (color + pattern)
  { id: 'shirt-plain', cat: 'shirt', name: 'Comfy Tee', price: 0, free: true, colors: ['#7fb3e8'], pattern: 'plain' },
  { id: 'shirt-stripe', cat: 'shirt', name: 'Sailor Stripes', price: 60, colors: ['#fbf8f2', '#3d6fb5'], pattern: 'stripes' },
  { id: 'shirt-dots', cat: 'shirt', name: 'Polka Dots', price: 70, colors: ['#f59bb6', '#ffffff'], pattern: 'dots' },
  { id: 'shirt-candy', cat: 'shirt', name: 'Candy Stripe', price: 90, colors: ['#ffffff', '#e5484d'], pattern: 'stripes' },
  { id: 'shirt-sweater', cat: 'shirt', name: 'Cosy Sweater', price: 110, colors: ['#c9763e', '#f0d9b5'], pattern: 'band' },
  { id: 'shirt-tiedye', cat: 'shirt', name: 'Tie-Dye', price: 160, colors: ['#ff7aa2', '#ffd166', '#7ad6cc', '#9b7fd1'], pattern: 'swirl' },
  { id: 'shirt-star', cat: 'shirt', name: 'Starry Night', price: 200, colors: ['#1e2a5a', '#ffe08a'], pattern: 'dots' },
  { id: 'shirt-hawaii', cat: 'shirt', name: 'Island Shirt', price: 150, colors: ['#2fa89a', '#ffd166'], pattern: 'dots', theme: 'boardwalk' },
  { id: 'shirt-velvet', cat: 'shirt', name: 'Velvet Waistcoat', price: 150, colors: ['#6a2c4a', '#c9a14a'], pattern: 'band', theme: 'gothic' },
  { id: 'shirt-sky', cat: 'shirt', name: 'Sky Knit', price: 150, colors: ['#9cc8f2', '#ffffff'], pattern: 'stripes', theme: 'clouds' },
  // pets
  { id: 'pet-none', cat: 'pet', name: 'No pet', price: 0, free: true },
  { id: 'pet-goldfish', cat: 'pet', name: 'Goldfish in a Bag', price: 150 },
  { id: 'pet-duck', cat: 'pet', name: 'Duckling', price: 180 },
  { id: 'pet-bunny', cat: 'pet', name: 'Bunny', price: 240 },
  { id: 'pet-cat', cat: 'pet', name: 'Kitten', price: 260 },
  { id: 'pet-owl', cat: 'pet', name: 'Little Owl', price: 300 },
  { id: 'pet-teddy', cat: 'pet', name: 'Prize Teddy', price: 400 },
  { id: 'pet-dragon', cat: 'pet', name: 'Pocket Dragon', price: 600 },
  { id: 'pet-crab', cat: 'pet', name: 'Sand Crab', price: 280, theme: 'boardwalk' },
  { id: 'pet-bat', cat: 'pet', name: 'Lantern Bat', price: 280, theme: 'gothic' },
  { id: 'pet-sheep', cat: 'pet', name: 'Cloud Sheep', price: 280, theme: 'clouds' },
  // pointer cursors (shape + color)
  { id: 'cur-dot', cat: 'cursor', name: 'Glow Dot', price: 0, free: true, shape: 'dot' },
  { id: 'cur-star', cat: 'cursor', name: 'Star', price: 30, shape: 'star' },
  { id: 'cur-heart', cat: 'cursor', name: 'Heart', price: 30, shape: 'heart' },
  { id: 'cur-paw', cat: 'cursor', name: 'Paw Print', price: 50, shape: 'paw' },
  { id: 'cur-flower', cat: 'cursor', name: 'Daisy', price: 50, shape: 'flower' },
  { id: 'cur-moon', cat: 'cursor', name: 'Crescent', price: 70, shape: 'moon' },
  { id: 'cur-note', cat: 'cursor', name: 'Music Note', price: 70, shape: 'note' },
  { id: 'cur-lantern', cat: 'cursor', name: 'Tiny Lantern', price: 120, shape: 'lantern' },
  { id: 'cur-shell', cat: 'cursor', name: 'Seashell', price: 80, shape: 'shell', theme: 'boardwalk' },
  { id: 'cur-bat', cat: 'cursor', name: 'Bat', price: 80, shape: 'bat', theme: 'gothic' },
  { id: 'cur-cloud', cat: 'cursor', name: 'Puff', price: 80, shape: 'cloud', theme: 'clouds' },
  // pointer trails
  { id: 'trail-none', cat: 'trail', name: 'No trail', price: 0, free: true },
  { id: 'trail-sparkle', cat: 'trail', name: 'Sparkles', price: 60 },
  { id: 'trail-bubbles', cat: 'trail', name: 'Bubbles', price: 80 },
  { id: 'trail-petals', cat: 'trail', name: 'Petals', price: 100 },
  { id: 'trail-stars', cat: 'trail', name: 'Stardust', price: 120 },
  { id: 'trail-rainbow', cat: 'trail', name: 'Rainbow', price: 200 },
  { id: 'trail-embers', cat: 'trail', name: 'Embers', price: 120, theme: 'gothic' },
  // score effects
  { id: 'fx-confetti', cat: 'effect', name: 'Confetti', price: 0, free: true },
  { id: 'fx-bubbles', cat: 'effect', name: 'Bubble Burst', price: 80 },
  { id: 'fx-petals', cat: 'effect', name: 'Petal Shower', price: 100 },
  { id: 'fx-stars', cat: 'effect', name: 'Shooting Stars', price: 140 },
  { id: 'fx-hearts', cat: 'effect', name: 'Hearts', price: 140 },
  { id: 'fx-fireworks', cat: 'effect', name: 'Fireworks', price: 220 },
  { id: 'fx-butterflies', cat: 'effect', name: 'Butterflies', price: 220 },
  { id: 'fx-lanterns', cat: 'effect', name: 'Sky Lanterns', price: 300 },
  // name styles
  { id: 'ns-plain', cat: 'namestyle', name: 'Plain', price: 0, free: true, fill: ['#3b3b3b'] },
  { id: 'ns-berry', cat: 'namestyle', name: 'Berry', price: 30, fill: ['#c2185b'] },
  { id: 'ns-ocean', cat: 'namestyle', name: 'Ocean Fade', price: 60, fill: ['#1e88e5', '#26c6da'] },
  { id: 'ns-sunset', cat: 'namestyle', name: 'Sunset Fade', price: 60, fill: ['#ff7043', '#ec407a'] },
  { id: 'ns-mint', cat: 'namestyle', name: 'Mint Outline', price: 80, fill: ['#ffffff'], stroke: '#2e9e83' },
  { id: 'ns-gold', cat: 'namestyle', name: 'Gold Leaf', price: 150, fill: ['#b8860b', '#ffd54f', '#b8860b'] },
  { id: 'ns-rainbow', cat: 'namestyle', name: 'Rainbow', price: 200, fill: ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa'] },
  // title cards
  { id: 'card-plain', cat: 'card', name: 'Paper Card', price: 0, free: true, bg: ['#fffaf0'], edge: '#d9c9a8' },
  { id: 'card-ticket', cat: 'card', name: 'Ticket Stub', price: 50, bg: ['#ffe0b2'], edge: '#e57373', notch: true },
  { id: 'card-mint', cat: 'card', name: 'Mint Fizz', price: 60, bg: ['#e0f7f1', '#b2ebdf'], edge: '#4db6a0' },
  { id: 'card-stripes', cat: 'card', name: 'Big Top Stripes', price: 90, bg: ['#ffffff', '#ffcdd2'], edge: '#e53935', stripes: true },
  { id: 'card-night', cat: 'card', name: 'Starry Card', price: 140, bg: ['#1a237e', '#3949ab'], edge: '#ffd54f', stars: true },
  { id: 'card-gold', cat: 'card', name: 'Gold Frame', price: 220, bg: ['#fff8e1'], edge: '#c9a14a', frame: true },
  { id: 'card-waves', cat: 'card', name: 'Sea Breeze', price: 120, bg: ['#e1f5fe', '#81d4fa'], edge: '#0288d1', waves: true, theme: 'boardwalk' },
  { id: 'card-ivy', cat: 'card', name: 'Ivy and Iron', price: 120, bg: ['#2e2a3a', '#4a3f5c'], edge: '#7cb342', ivy: true, theme: 'gothic' },
  { id: 'card-cloud', cat: 'card', name: 'Silver Lining', price: 120, bg: ['#ffffff', '#e3f2fd'], edge: '#90caf9', clouds: true, theme: 'clouds' },
  // balls you throw at every booth (2026-12-08). 'found' ones can't be bought: one lucky ball hides high up in every
  // world (fly to find it); find all four and the Comet Ball and Star Mitts are yours.
  { id: 'ball-plain', cat: 'ball', name: 'Fair Ball', price: 0, free: true },
  { id: 'ball-beach', cat: 'ball', name: 'Beach Ball', price: 90 },
  { id: 'ball-starry', cat: 'ball', name: 'Starry Ball', price: 140 },
  { id: 'ball-gold', cat: 'ball', name: 'Gold Ball', price: 320 },
  { id: 'ball-seaglass', cat: 'ball', name: 'Sea Glass Ball', price: 0, found: 'boardwalk' },
  { id: 'ball-moonstone', cat: 'ball', name: 'Moonstone Ball', price: 0, found: 'gothic' },
  { id: 'ball-cloud', cat: 'ball', name: 'Cloud Puff Ball', price: 0, found: 'clouds' },
  { id: 'ball-jupiter', cat: 'ball', name: 'Jupiter Ball', price: 0, found: 'europa' },
  { id: 'ball-mars', cat: 'ball', name: 'Red Planet Ball', price: 0, found: 'mars' },
  { id: 'ball-saturn', cat: 'ball', name: 'Ringed Ball', price: 0, found: 'titan' },
  { id: 'ball-comet', cat: 'ball', name: 'Comet Ball', price: 0, found: 'all', rare: true },
  // mitts (your hands)
  { id: 'glove-plain', cat: 'glove', name: 'Comfy Mitts', price: 0, free: true },
  { id: 'glove-stripe', cat: 'glove', name: 'Candy Mitts', price: 80, color: '#ffffff', color2: '#e5484d' },
  { id: 'glove-ice', cat: 'glove', name: 'Ice Mitts', price: 150, color: '#bfeaf5', theme: 'europa' },
  { id: 'glove-chrome', cat: 'glove', name: 'Chrome Mitts', price: 150, color: '#d8dcdf', metal: true, theme: 'mars' },
  { id: 'glove-velvet', cat: 'glove', name: 'Velvet Gloves', price: 150, color: '#8a2040', theme: 'titan' },
  { id: 'glove-gold', cat: 'glove', name: 'Gold Mitts', price: 260, color: '#f2c14e', metal: true },
  { id: 'glove-star', cat: 'glove', name: 'Star Mitts', price: 0, found: 'all', rare: true, color: '#fff2a8', glow: true },
];
export const BY_ID = Object.fromEntries(CATALOG.map(c => [c.id, c]));
export const FREE = CATALOG.filter(c => c.free).map(c => c.id);
export const DEFAULT_LOOK = { hat: 'hat-none', shirt: 'shirt-plain', pet: 'pet-none', cursor: 'cur-dot', trail: 'trail-none', effect: 'fx-confetti', namestyle: 'ns-plain', card: 'card-plain', ball: 'ball-plain', glove: 'glove-plain' };
export const SKINS = ['#f6d7c3', '#eac0a0', '#d9a27b', '#b87c55', '#8d5a3b', '#5e3a26'];
export const COLORS = ['#ff8a5b', '#3d8fd6', '#5bbf7a', '#f7c843', '#9b7fd1', '#f59bb6', '#3fb7a8', '#e5484d'];

// ------------------------------------------------------------------------------------------------ 3D builders
// All builders return one merged geometry painted with vertex colors (use material look 'vertex'), in a frame where the
// figure's feet are at y=0 and it faces +Z, sized for a 0.5 m tall caricature (scale the group for other uses).
const S = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
const C = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const T = (R, r, s = 16) => new THREE.TorusGeometry(R, r, 6, s);
const K = (r, h, s = 12) => new THREE.ConeGeometry(r, h, s);

const HEAD_Y = 0.36, HEAD_R = 0.13;   // caricature: a big head on a small body

export function hatParts(id) {
  const y = HEAD_Y + HEAD_R * 0.8;
  switch (id) {
    case 'hat-paper': return [{ geom: C(0.11, 0.11, 0.06, 8), color: '#f7c843', pos: [0, y + 0.01, 0] }, ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ geom: K(0.022, 0.05, 4), color: '#f7c843', pos: [Math.sin(i * P / 4) * 0.1, y + 0.06, Math.cos(i * P / 4) * 0.1] }))];
    case 'hat-party': return [{ geom: K(0.07, 0.2), color: '#e85d9b', pos: [0, y + 0.08, 0] }, { geom: S(0.025), color: '#ffd166', pos: [0, y + 0.19, 0] }, { geom: T(0.066, 0.008), color: '#7ad6cc', pos: [0, y, 0], rot: [P / 2, 0, 0] }];
    case 'hat-boater': return [{ geom: C(0.17, 0.17, 0.012, 20), color: '#e8cf8c', pos: [0, y - 0.01, 0] }, { geom: C(0.1, 0.105, 0.07, 18), color: '#e8cf8c', pos: [0, y + 0.03, 0] }, { geom: C(0.106, 0.106, 0.022, 18), color: '#c0392b', pos: [0, y + 0.01, 0] }];
    case 'hat-beanie': return [{ geom: new THREE.SphereGeometry(0.135, 14, 8, 0, 2 * P, 0, P / 2), color: '#3d8fd6', pos: [0, y - 0.05, 0] }, { geom: C(0.006, 0.006, 0.06, 6), color: '#555555', pos: [0, y + 0.1, 0] }, { geom: B(0.18, 0.006, 0.03), color: '#f7c843', pos: [0, y + 0.13, 0] }, { geom: B(0.03, 0.006, 0.18), color: '#e5484d', pos: [0, y + 0.13, 0] }];
    case 'hat-flower': return [{ geom: T(0.11, 0.012), color: '#5bbf7a', pos: [0, y - 0.01, 0], rot: [P / 2, 0, 0] }, ...[0, 1, 2, 3, 4, 5, 6].map(i => ({ geom: S(0.026, 8, 6), color: ['#f59bb6', '#ffffff', '#f7c843'][i % 3], pos: [Math.sin(i * 2 * P / 7) * 0.11, y, Math.cos(i * 2 * P / 7) * 0.11] }))];
    case 'hat-ears': return [-1, 1].flatMap(s => [{ geom: S(0.04, 10, 8), color: '#fbf3ee', pos: [s * 0.06, y + 0.12, 0], scale: [0.6, 2.2, 0.5], rot: [0, 0, -s * 0.2] }, { geom: S(0.025, 8, 6), color: '#f7b6c8', pos: [s * 0.062, y + 0.12, 0.015], scale: [0.6, 2.4, 0.4], rot: [0, 0, -s * 0.2] }]);
    case 'hat-top': return [{ geom: C(0.16, 0.16, 0.012, 20), color: '#222222', pos: [0, y - 0.005, 0] }, { geom: C(0.095, 0.09, 0.19, 18), color: '#222222', pos: [0, y + 0.09, 0] }, { geom: C(0.096, 0.096, 0.03, 18), color: '#c0392b', pos: [0, y + 0.025, 0] }];
    case 'hat-captain': return [{ geom: C(0.12, 0.11, 0.07, 18), color: '#ffffff', pos: [0, y + 0.02, 0] }, { geom: C(0.112, 0.112, 0.02, 18), color: '#1f3b70', pos: [0, y - 0.005, 0] }, { geom: B(0.16, 0.01, 0.08), color: '#1f3b70', pos: [0, y - 0.01, 0.1] }, { geom: S(0.02, 8, 6), color: '#f2c14e', pos: [0, y + 0.01, 0.112] }];
    case 'hat-witch': return [{ geom: C(0.18, 0.18, 0.012, 20), color: '#3a2a5a', pos: [0, y - 0.005, 0] }, { geom: K(0.1, 0.28), color: '#3a2a5a', pos: [0, y + 0.13, -0.02], rot: [-0.25, 0, 0] }, { geom: C(0.1, 0.1, 0.025, 16), color: '#c9a14a', pos: [0, y + 0.015, 0] }];
    case 'hat-halo': return [{ geom: T(0.1, 0.014, 24), color: '#fff2b0', pos: [0, y + 0.12, 0], rot: [P / 2, 0, 0], glow: true }];
    default: return [];
  }
}

function petParts(id) {
  const eye = (x, y, z, r = 0.012) => ({ geom: S(r, 6, 4), color: '#222222', pos: [x, y, z] });
  switch (id) {
    case 'pet-goldfish': return [{ geom: S(0.075, 12, 10), color: '#dff3ff', pos: [0, 0.08, 0] }, { geom: S(0.03, 10, 8), color: '#ff8c2a', pos: [0, 0.07, 0], scale: [1.4, 1, 0.8] }, { geom: K(0.02, 0.03, 6), color: '#ff8c2a', pos: [-0.05, 0.07, 0], rot: [0, 0, P / 2] }, { geom: C(0.02, 0.012, 0.05, 8), color: '#dff3ff', pos: [0, 0.16, 0] }, { geom: T(0.014, 0.004, 10), color: '#e5484d', pos: [0, 0.18, 0], rot: [P / 2, 0, 0] }];
    case 'pet-duck': return [{ geom: S(0.05, 12, 8), color: '#ffd84a', pos: [0, 0.05, 0], scale: [1.1, 0.9, 1.2] }, { geom: S(0.035, 10, 8), color: '#ffd84a', pos: [0, 0.11, 0.03] }, { geom: K(0.014, 0.03, 6), color: '#ff9a2a', pos: [0, 0.105, 0.07], rot: [P / 2, 0, 0] }, eye(-0.015, 0.12, 0.058, 0.007), eye(0.015, 0.12, 0.058, 0.007)];
    case 'pet-bunny': return [{ geom: S(0.055, 12, 8), color: '#f5f0ea', pos: [0, 0.055, 0] }, { geom: S(0.042, 12, 8), color: '#f5f0ea', pos: [0, 0.12, 0.03] }, ...[-1, 1].map(s => ({ geom: S(0.016, 8, 6), color: '#f5f0ea', pos: [s * 0.018, 0.18, 0.02], scale: [0.7, 2.6, 0.6] })), eye(-0.016, 0.13, 0.065, 0.008), eye(0.016, 0.13, 0.065, 0.008), { geom: S(0.009, 6, 4), color: '#f7a0b8', pos: [0, 0.115, 0.072] }];
    case 'pet-cat': return [{ geom: S(0.055, 12, 8), color: '#f0a35e', pos: [0, 0.055, 0], scale: [1, 0.9, 1.3] }, { geom: S(0.045, 12, 8), color: '#f0a35e', pos: [0, 0.12, 0.05] }, ...[-1, 1].map(s => ({ geom: K(0.016, 0.035, 4), color: '#f0a35e', pos: [s * 0.025, 0.165, 0.05] })), eye(-0.017, 0.128, 0.09, 0.008), eye(0.017, 0.128, 0.09, 0.008), { geom: C(0.008, 0.006, 0.12, 6), color: '#f0a35e', pos: [0, 0.09, -0.08], rot: [0.9, 0, 0] }];
    case 'pet-owl': return [{ geom: S(0.065, 12, 10), color: '#9a7350', pos: [0, 0.07, 0], scale: [1, 1.15, 0.95] }, { geom: S(0.04, 10, 8), color: '#e8d2b0', pos: [0, 0.06, 0.035], scale: [1, 1.2, 0.5] }, ...[-1, 1].flatMap(s => [{ geom: S(0.02, 8, 6), color: '#ffffff', pos: [s * 0.025, 0.11, 0.05] }, eye(s * 0.025, 0.11, 0.066, 0.01), { geom: K(0.014, 0.03, 4), color: '#9a7350', pos: [s * 0.035, 0.15, 0.02] }]), { geom: K(0.008, 0.02, 4), color: '#f2a531', pos: [0, 0.095, 0.07], rot: [P, 0, 0] }];
    case 'pet-teddy': return [{ geom: S(0.06, 12, 8), color: '#b07a4a', pos: [0, 0.06, 0] }, { geom: S(0.048, 12, 8), color: '#b07a4a', pos: [0, 0.14, 0.01] }, ...[-1, 1].flatMap(s => [{ geom: S(0.018, 8, 6), color: '#b07a4a', pos: [s * 0.038, 0.18, 0] }, { geom: S(0.022, 8, 6), color: '#b07a4a', pos: [s * 0.055, 0.07, 0.02] }]), { geom: S(0.02, 8, 6), color: '#e2c09a', pos: [0, 0.13, 0.05] }, eye(-0.018, 0.155, 0.045, 0.007), eye(0.018, 0.155, 0.045, 0.007), { geom: C(0.035, 0.035, 0.012, 10), color: '#e5484d', pos: [0, 0.1, 0.01] }];
    case 'pet-dragon': return [{ geom: S(0.055, 12, 8), color: '#5bbf7a', pos: [0, 0.07, 0], scale: [1, 1, 1.3] }, { geom: S(0.042, 12, 8), color: '#5bbf7a', pos: [0, 0.14, 0.06] }, ...[-1, 1].flatMap(s => [{ geom: K(0.035, 0.07, 3), color: '#7ad6a0', pos: [s * 0.06, 0.12, -0.01], rot: [0, 0, s * 1.2] }, { geom: K(0.01, 0.03, 4), color: '#f7c843', pos: [s * 0.02, 0.185, 0.05] }]), eye(-0.016, 0.15, 0.1, 0.008), eye(0.016, 0.15, 0.1, 0.008), { geom: K(0.02, 0.09, 6), color: '#5bbf7a', pos: [0, 0.06, -0.1], rot: [-1.3, 0, 0] }];
    case 'pet-crab': return [{ geom: S(0.06, 12, 8), color: '#ef6a4c', pos: [0, 0.045, 0], scale: [1.3, 0.6, 1] }, ...[-1, 1].flatMap(s => [{ geom: S(0.025, 8, 6), color: '#ef6a4c', pos: [s * 0.09, 0.06, 0.04] }, { geom: C(0.004, 0.004, 0.04, 4), color: '#ef6a4c', pos: [s * 0.02, 0.09, 0.03] }, eye(s * 0.02, 0.11, 0.03, 0.01)])];
    case 'pet-bat': return [{ geom: S(0.04, 10, 8), color: '#3a3346', pos: [0, 0.12, 0] }, ...[-1, 1].flatMap(s => [{ geom: K(0.05, 0.09, 3), color: '#4a4058', pos: [s * 0.065, 0.12, 0], rot: [0, 0, s * P / 2] }, { geom: K(0.012, 0.03, 4), color: '#3a3346', pos: [s * 0.022, 0.165, 0] }, { geom: S(0.009, 6, 4), color: '#ffcf6a', pos: [s * 0.015, 0.128, 0.034], glow: true }]), { geom: S(0.02, 8, 6), color: '#ffb15c', pos: [0, 0.03, 0], glow: true }, { geom: C(0.002, 0.002, 0.06, 4), color: '#555555', pos: [0, 0.07, 0] }];
    case 'pet-sheep': return [...[[0, 0.07, 0], [0.04, 0.08, 0], [-0.04, 0.08, 0], [0, 0.1, 0.03], [0, 0.1, -0.03]].map(p => ({ geom: S(0.04, 10, 8), color: '#ffffff', pos: p })), { geom: S(0.028, 10, 8), color: '#4a4a55', pos: [0, 0.1, 0.065] }, eye(-0.01, 0.105, 0.09, 0.006), eye(0.01, 0.105, 0.09, 0.006)];
    default: return [];
  }
}

// A caricature: big head, small body, the player's skin and shirt, their hat, and (beside them) their pet.
function figurineList(look = {}, skin = SKINS[1]) {
  const L = { ...DEFAULT_LOOK, ...look };
  const shirt = BY_ID[L.shirt] || BY_ID['shirt-plain'];
  const sc = shirt.colors || ['#7fb3e8'];
  const parts = [
    { geom: C(0.035, 0.035, 0.1, 8), color: '#4a5568', pos: [-0.04, 0.05, 0] }, { geom: C(0.035, 0.035, 0.1, 8), color: '#4a5568', pos: [0.04, 0.05, 0] },
    { geom: S(0.04, 8, 6), color: '#3b3b3b', pos: [-0.04, 0.01, 0.015], scale: [1, 0.5, 1.4] }, { geom: S(0.04, 8, 6), color: '#3b3b3b', pos: [0.04, 0.01, 0.015], scale: [1, 0.5, 1.4] },
    { geom: C(0.07, 0.085, 0.15, 14), color: sc[0], pos: [0, 0.17, 0] },
    { geom: S(0.07, 12, 8), color: sc[0], pos: [0, 0.24, 0], scale: [1.1, 0.5, 1] },
    ...[-1, 1].flatMap(s => [{ geom: C(0.022, 0.02, 0.12, 8), color: sc[0], pos: [s * 0.095, 0.19, 0], rot: [0, 0, s * 0.35] }, { geom: S(0.024, 8, 6), color: skin, pos: [s * 0.115, 0.13, 0.005] }]),
    { geom: S(HEAD_R, 16, 12), color: skin, pos: [0, HEAD_Y, 0] },
    { geom: S(0.016, 8, 6), color: '#2b2b2b', pos: [-0.045, HEAD_Y + 0.02, HEAD_R * 0.9] }, { geom: S(0.016, 8, 6), color: '#2b2b2b', pos: [0.045, HEAD_Y + 0.02, HEAD_R * 0.9] },
    { geom: S(0.006, 6, 4), color: '#ffffff', pos: [-0.04, HEAD_Y + 0.027, HEAD_R * 0.99] }, { geom: S(0.006, 6, 4), color: '#ffffff', pos: [0.05, HEAD_Y + 0.027, HEAD_R * 0.99] },
    { geom: new THREE.TorusGeometry(0.032, 0.007, 6, 12, P), color: '#9a4a3a', pos: [0, HEAD_Y - 0.02, HEAD_R * 0.95], rot: [0.25, 0, P] },
    { geom: S(0.02, 8, 6), color: '#f2a0a0', pos: [-0.08, HEAD_Y - 0.02, HEAD_R * 0.75] }, { geom: S(0.02, 8, 6), color: '#f2a0a0', pos: [0.08, HEAD_Y - 0.02, HEAD_R * 0.75] },
  ];
  // shirt pattern as small painted bits on the front
  if (shirt.pattern === 'stripes') for (let i = 0; i < 3; i++) parts.push({ geom: C(0.0805 - i * 0.004, 0.083 - i * 0.004, 0.018, 14, 1), color: sc[1], pos: [0, 0.12 + i * 0.045, 0] });
  else if (shirt.pattern === 'dots') for (let i = 0; i < 7; i++) parts.push({ geom: S(0.011, 6, 4), color: sc[1], pos: [Math.sin(i * 0.9) * 0.06, 0.12 + (i % 3) * 0.04, 0.072 + Math.cos(i * 0.9) * 0.005] });
  else if (shirt.pattern === 'band') parts.push({ geom: C(0.082, 0.084, 0.04, 14), color: sc[1], pos: [0, 0.16, 0] });
  else if (shirt.pattern === 'swirl') sc.slice(1).forEach((c, i) => parts.push({ geom: S(0.03, 8, 6), color: c, pos: [Math.sin(i * 2.1) * 0.05, 0.14 + i * 0.03, 0.06] }));
  // which body part each piece belongs to (the ragdolls take a visitor apart along these)
  const TAGS = ['legL', 'legR', 'legL', 'legR', 'torso', 'torso', 'armL', 'armL', 'armR', 'armR'];
  parts.forEach((q, i) => { q.tag = TAGS[i] || (i < 19 ? 'head' : 'torso'); });
  for (const h of hatParts(L.hat)) parts.push({ ...h, tag: 'head' });
  const pet = petParts(L.pet).map(p => ({ ...p, pos: [p.pos[0] + 0.2, p.pos[1], p.pos[2] + 0.05], tag: 'pet' }));
  return [...parts, ...pet];
}
export function figurine(look = {}, skin = SKINS[1]) { return merged(figurineList(look, skin)); }
// The same figure in six pieces for a ragdoll: { head, torso, armL, armR, legL, legR } geometries, each centred on its
// own pivot (FIG_PIVOTS, at scale 1, standing on y = 0). No pet.
export const FIG_PIVOTS = { head: [0, HEAD_Y, 0], torso: [0, 0.17, 0], armL: [-0.105, 0.17, 0], armR: [0.105, 0.17, 0], legL: [-0.04, 0.05, 0], legR: [0.04, 0.05, 0] };
export function figurineParts(look = {}, skin = SKINS[1]) {
  const list = figurineList(look, skin), out = {};
  for (const [tag, c] of Object.entries(FIG_PIVOTS)) {
    const mine = list.filter(q => q.tag === tag).map(q => ({ ...q, pos: [q.pos[0] - c[0], q.pos[1] - c[1], q.pos[2] - c[2]] }));
    out[tag] = merged(mine);
  }
  return out;
}

// Just the head with its hat (online avatars): centred on the head, facing -Z like a camera.
export function headGeometry(look = {}, skin = SKINS[1]) {
  const L = { ...DEFAULT_LOOK, ...look };
  const parts = [
    { geom: S(HEAD_R, 16, 12), color: skin, pos: [0, HEAD_Y, 0] },
    { geom: S(0.016, 8, 6), color: '#2b2b2b', pos: [-0.045, HEAD_Y + 0.02, HEAD_R * 0.9] }, { geom: S(0.016, 8, 6), color: '#2b2b2b', pos: [0.045, HEAD_Y + 0.02, HEAD_R * 0.9] },
    { geom: new THREE.TorusGeometry(0.032, 0.007, 6, 12, P), color: '#9a4a3a', pos: [0, HEAD_Y - 0.02, HEAD_R * 0.95], rot: [0.25, 0, P] },
    { geom: S(0.02, 8, 6), color: '#f2a0a0', pos: [-0.08, HEAD_Y - 0.02, HEAD_R * 0.75] }, { geom: S(0.02, 8, 6), color: '#f2a0a0', pos: [0.08, HEAD_Y - 0.02, HEAD_R * 0.75] },
    ...hatParts(L.hat),
  ];
  const g = merged(parts);
  g.translate(0, -HEAD_Y, 0); g.rotateY(P); g.scale(0.85, 0.85, 0.85);
  return g;
}
// A small body under an online avatar's head, in their shirt.
export function bodyGeometry(look = {}) {
  const shirt = BY_ID[{ ...DEFAULT_LOOK, ...look }.shirt] || BY_ID['shirt-plain'], sc = shirt.colors || ['#7fb3e8'];
  return merged([{ geom: C(0.13, 0.16, 0.45, 14), color: sc[0], pos: [0, -0.42, 0] }, { geom: S(0.13, 12, 8), color: sc[0], pos: [0, -0.2, 0], scale: [1.15, 0.5, 1] }, ...(sc[1] ? [{ geom: C(0.142, 0.15, 0.06, 14), color: sc[1], pos: [0, -0.4, 0] }] : [])]);
}

// A pet alone (it follows you round the fair and sits on the counter while you play).
export function petGeometry(id) { const p = petParts(id); return p.length ? merged(p) : null; }
