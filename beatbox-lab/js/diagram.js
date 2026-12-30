// Beatbox Lab: side view of the mouth and throat (facing left) drawn from a "phase" in sounds.json:
//   { label, lips, tongueTip, tongueBody, velum, larynx, folds, air, note }
// plus a top view of the vocal folds (bottom right) that vibrates slow / fast / creaky.
// Every state is also written out in words under the drawing, so it never relies on the picture alone.

const BODY = {
  neutral: [[168, 118], [120, 108], [78, 116]], 'front-high': [[170, 124], [118, 86], [80, 95]], 'back-high': [[160, 95], [120, 106], [80, 118]],
  'back-closed': [[158, 87], [122, 100], [80, 118]], low: [[172, 134], [120, 131], [78, 131]], bunched: [[162, 104], [122, 92], [84, 108]],
};
const TIP = { down: [51, 127], teeth: [49, 109], alveolar: [55, 101], postalveolar: [68, 91], retroflex: [76, 88], lips: [33, 115], lateral: [55, 101] };
const WORDS = {
  lips: { closed: 'lips together', open: 'lips apart', rounded: 'lips rounded forward', spread: 'lips spread wide', pressed: 'lips pressed hard together', buzz: 'lips buzzing', inrolled: 'lips rolled in over the teeth', corner: 'air out of the side of the lips' },
  tongueTip: { down: 'tip resting behind the lower teeth', teeth: 'tip on the back of the upper teeth', alveolar: 'tip on the ridge behind the upper teeth', postalveolar: 'tip just behind the ridge', retroflex: 'tip curled up and back', lips: 'tip forward between the lips', lateral: 'tip on the ridge, air around the sides' },
  tongueBody: { neutral: 'tongue body relaxed', 'front-high': 'front of the tongue raised to the hard palate', 'back-high': 'back of the tongue raised', 'back-closed': 'back of the tongue sealed against the soft palate', low: 'tongue low and flat', bunched: 'tongue bunched up in the middle' },
  velum: { closed: 'soft palate up (no air through the nose)', open: 'soft palate down (air through the nose)' },
  larynx: { low: 'larynx low', neutral: 'larynx at rest', high: 'larynx pushed up' },
  folds: { off: 'vocal folds open, not vibrating', slow: 'vocal folds vibrating slowly (low note)', fast: 'vocal folds vibrating fast (high note)', creak: 'vocal folds creaking (rough, slow pulses)', whisper: 'folds almost closed, whispery air', closed: 'vocal folds shut tight (air held)', 'false-folds': 'false folds (above the real ones) rattling' },
  air: { out: 'air pushed out', in: 'air pulled in', trapped: 'air pressure held behind the seal', none: 'no airflow' },
};
export const describe = (p) => ['lips', 'tongueTip', 'tongueBody', 'velum', 'larynx', 'folds', 'air'].map(k => WORDS[k][p[k]]).filter(Boolean);

function spline(pts) { // Catmull-Rom -> cubic bezier
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return d;
}

function lips(state) {
  const st = state || 'open';
  let ux = 0, uy = 112, ly = 120;                       // x shift, bottom of upper lip, top of lower lip
  if (st === 'open') { uy = 107; ly = 124; }
  if (st === 'closed' || st === 'pressed' || st === 'buzz' || st === 'corner') { uy = 115; ly = 115; }
  if (st === 'rounded') { ux = -6; uy = 113; ly = 117; }
  if (st === 'spread') { ux = 3; uy = 111; ly = 119; }
  if (st === 'inrolled') { ux = 6; uy = 115; ly = 115; }
  const t = st === 'pressed' ? 2 : st === 'spread' ? -2 : 0, x = (v) => v + ux;
  const upper = `M${x(45)},92 C${x(36) - t},91 ${x(28) - t},97 ${x(28) - t},103 C${x(28) - t},${uy - 3} ${x(30)},${uy} ${x(34)},${uy} L${x(47)},${uy} C${x(47)},104 ${x(47)},98 ${x(45)},92 Z`;
  const lower = `M${x(34)},${ly} L${x(47)},${ly} C${x(48)},126 ${x(48)},132 ${x(46)},137 C${x(40)},139 ${x(31) - t},136 ${x(29) - t},130 C${x(28) - t},${ly + 6} ${x(30)},${ly} ${x(34)},${ly} Z`;
  let extra = '';
  if (st === 'buzz') extra = `<path class="vib" d="M${x(22)},109 l-4,3 4,3 -4,3 4,3" />`;
  if (st === 'pressed') extra = `<path class="press" d="M${x(23)},106 l5,4 M${x(23)},124 l5,-4" />`;
  if (st === 'corner') extra = `<ellipse class="gap" cx="${x(31)}" cy="115" rx="4" ry="2" /><text class="tag hot" x="2" y="150">side of lips</text>`;
  if (st === 'inrolled') extra = `<path class="press" d="M${x(30)},111 q5,-5 10,0 M${x(30)},119 q5,5 10,0" />`;
  return `<path class="lip" d="${upper}"/><path class="lip" d="${lower}"/>${extra}`;
}

export function mouthSVG(p = {}, { id = 'm' + Math.random().toString(36).slice(2, 7) } = {}) {
  const body = BODY[p.tongueBody] || BODY.neutral, tip = TIP[p.tongueTip] || TIP.down;
  let [B, M, F] = body;
  if (p.tongueTip === 'retroflex') F = [F[0] + 8, F[1] + 6];
  if (p.tongueTip === 'lips') F = [Math.max(58, F[0] - 16), F[1] + 2];
  const lh = { low: 12, neutral: 0, high: -14 }[p.larynx] ?? 0;
  const root = [176, 166 + lh * 0.4];
  const tongue = spline([root, B, M, F, tip]) + ` C${tip[0] + 3},${tip[1] + 12} 58,136 72,142 C90,150 120,156 150,157 C166,158 174,${162 + lh * 0.4} ${root[0]},${root[1]} Z`;
  const velum = p.velum === 'open' ? 'M148,79 C160,82 168,96 166,112 C161,114 156,104 152,92 Z' : 'M148,79 C164,78 182,82 191,90 C186,95 172,92 156,89 Z';
  const air = p.air || 'none', folds = p.folds || 'off';
  const flow = `M188,262 C188,${226 + lh} 188,${190 + lh} 185,150 C183,118 176,98 150,94 C118,90 84,100 58,110 C46,114 34,115 14,115`;
  const nose = 'M182,96 C180,74 160,66 120,64 C84,64 54,72 26,84';
  const fOpen = { off: 10, slow: 5, fast: 2.5, creak: 4, whisper: 3, closed: 0, 'false-folds': 3 }[folds];
  const vibCls = { slow: 'v-slow', fast: 'v-fast', creak: 'v-creak', 'false-folds': 'v-slow' }[folds] || '';
  return `<svg viewBox="0 0 320 262" class="mouth" role="img" aria-label="${describe(p).join(', ')}">
  <defs><marker id="${id}a" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="arrowhead"/></marker></defs>
  <path class="skin" d="M64,6 C52,20 46,36 44,50 C40,58 22,68 19,76 C18,82 26,86 34,87 C38,88 44,90 45,92 L47,137 C44,142 40,146 41,152 C44,164 54,172 70,175 C100,178 126,177 146,186 L150,262 L234,262 C236,230 250,200 258,160 C266,110 262,60 240,32 C214,6 150,-4 64,6 Z"/>
  <path class="airway" d="M44,100 L52,99 C64,88 86,80 118,77 L148,79 C168,77 186,74 191,70 L196,196 C196,${206 + lh} 196,${216 + lh} 194,262 L182,262 L182,${214 + lh} C180,${196 + lh} 178,176 176,166 C170,158 160,158 150,157 L72,142 C58,136 48,132 44,128 Z"/>
  <path class="airway" d="M36,86 C50,78 70,70 100,66 C130,63 165,62 190,64 L191,70 C186,74 168,77 148,79 L118,77 C90,78 66,86 52,99 Z"/>
  <text class="tag" x="96" y="60">nose</text>
  <path class="palate" d="M50,99 C64,88 86,80 118,77 L148,79" /><text class="tag" x="80" y="74">hard palate</text>
  <path class="velum" d="${velum}"/><text class="tag" x="${p.velum === 'open' ? 170 : 148}" y="${p.velum === 'open' ? 118 : 74}">soft palate</text>
  <path class="wall" d="M191,68 C194,110 196,150 196,196"/>
  <path class="teeth" d="M48,97 L53,98 L54,112 L50,113 Z M49,118 L54,118 L53,131 L49,131 Z"/>
  <path class="tongue" d="${tongue}"/><text class="tag dark" x="104" y="138">tongue</text>
  <path class="epi" d="M178,${166 + lh * 0.6} C172,${158 + lh * 0.6} 172,${150 + lh * 0.6} 176,${144 + lh * 0.6}"/>
  ${lips(p.lips)}
  <g transform="translate(0,${lh})"><path class="larynx" d="M176,184 L200,184 L198,212 L178,212 Z"/><path class="foldline" d="M178,196 L198,196"/><text class="tag" x="204" y="200">larynx</text></g>
  ${p.larynx === 'high' ? `<path class="move" d="M212,${214 + lh} v-16" marker-end="url(#${id}a)"/>` : p.larynx === 'low' ? `<path class="move" d="M212,${188 + lh} v16" marker-end="url(#${id}a)"/>` : ''}
  ${air === 'out' || air === 'in' ? `<path class="air ${air}" d="${flow}" marker-${air === 'out' ? 'end' : 'start'}="url(#${id}a)"/>` : ''}
  ${air === 'trapped' ? `<g class="pressure"><circle cx="64" cy="112" r="2.2"/><circle cx="74" cy="118" r="2.2"/><circle cx="66" cy="123" r="2.2"/></g>` : ''}
  ${p.velum === 'open' && (air === 'out' || air === 'in') ? `<path class="air nose ${air}" d="${nose}" marker-${air === 'out' ? 'end' : 'start'}="url(#${id}a)"/>` : ''}
  ${p.tongueTip === 'lateral' ? `<text class="tag hot" x="58" y="156">air past the side of the tongue</text>` : ''}
  <g transform="translate(286,222)" class="vf">
    <circle r="24" class="vfbg"/><text class="tag" x="0" y="-29" text-anchor="middle">vocal folds</text>
    <g class="${vibCls}"><path class="fold" d="M0,-16 L${-fOpen},14"/></g><g class="${vibCls} rev"><path class="fold" d="M0,-16 L${fOpen},14"/></g>
    ${folds === 'false-folds' ? `<g class="v-fast"><path class="fold false" d="M-6,-16 L-14,14"/></g><g class="v-fast rev"><path class="fold false" d="M6,-16 L14,14"/></g>` : ''}
    ${folds === 'whisper' ? `<path class="gap" d="M-3,12 L0,4 L3,12 z"/>` : ''}
  </g>
</svg>`;
}

export const MOUTH_CSS = `
.mouth { width: 100%; height: auto; display: block; }
.mouth .skin { fill: #1a1c21; stroke: #3a3f48; stroke-width: 1.5; }
.mouth .airway { fill: #07080a; }
.mouth .epi { fill: none; stroke: #b08aa0; stroke-width: 3; stroke-linecap: round; }
.mouth .tag.dark { fill: #4a1420; }
.mouth .palate, .mouth .wall { fill: none; stroke: #6b7280; stroke-width: 3; stroke-linecap: round; }
.mouth .velum { fill: #8a6a7a; stroke: #b08aa0; stroke-width: 1.2; }
.mouth .teeth { fill: #e8e6df; }
.mouth .tongue { fill: #d9506b; stroke: #ff8aa0; stroke-width: 1.2; }
.mouth .lip { fill: #c8606e; stroke: #ff9aa8; stroke-width: 1.2; }
.mouth .larynx { fill: #2a2e35; stroke: #6b7280; }
.mouth .foldline { stroke: #c6ff3d; stroke-width: 2; }
.mouth .air { fill: none; stroke: #7CF9FF; stroke-width: 2.4; stroke-dasharray: 6 6; animation: flow 0.9s linear infinite; }
.mouth .air.in { animation-direction: reverse; }
.mouth .arrowhead { fill: #7CF9FF; }
.mouth .move { stroke: #c6ff3d; stroke-width: 2; fill: none; }
.mouth .pressure circle { fill: #F0E442; animation: pulse 0.6s ease-in-out infinite alternate; }
.mouth .vib, .mouth .press { fill: none; stroke: #F0E442; stroke-width: 1.6; }
.mouth .gap { fill: none; stroke: #7CF9FF; stroke-width: 1.4; stroke-dasharray: 2 2; }
.mouth .tag { fill: #8b93a1; font: 8.5px ui-monospace, monospace; }
.mouth .tag.hot { fill: #7CF9FF; }
.mouth .note { fill: #e9eef5; font: 10px system-ui, sans-serif; }
.mouth .vfbg { fill: #101215; stroke: #2b2f36; }
.mouth .fold { stroke: #e9c7a0; stroke-width: 4; stroke-linecap: round; }
.mouth .fold.false { stroke: #9c7b5b; stroke-width: 3; }
.mouth .v-slow { animation: vib 0.22s ease-in-out infinite alternate; transform-origin: 0 -18px; }
.mouth .v-fast { animation: vib 0.07s linear infinite alternate; transform-origin: 0 -18px; }
.mouth .v-creak { animation: creak 0.5s steps(3) infinite; transform-origin: 0 -18px; }
.mouth .rev { animation-direction: alternate-reverse; }
@keyframes flow { to { stroke-dashoffset: -24; } }
@keyframes pulse { to { opacity: .35; } }
@keyframes vib { from { transform: rotate(-4deg); } to { transform: rotate(4deg); } }
@keyframes creak { 0% { transform: rotate(-6deg); } 40% { transform: rotate(3deg); } 70% { transform: rotate(-2deg); } 100% { transform: rotate(5deg); } }
@media (prefers-reduced-motion: reduce) { .mouth * { animation: none !important; } }
`;
