// Beatbox Lab: the sound library. Browse by family, low to high; open a sound for the mouth diagram (animated by phase),
// every way to make it, what it should feel like, common mistakes, drills, links, a sketch, and your own recorded version.
import { $, $$, esc, toast, acts, freshNode } from './ui.js';
import { mouthSVG, describe } from './diagram.js';
import { playSketch, playSamples, Mic } from './audio.js';
import { fromPcm } from './store.js';
import { drawSpectra } from './viz.js';

const FAM_ORDER = ['kick', 'snare', 'hihat', 'cymbal', 'bass', 'tom', 'click', 'roll', 'effect', 'vocal', 'scratch', 'breath'];
const AIR = { 'pulmonic-out': 'outward', 'pulmonic-in': 'inward', ejective: 'ejective', implosive: 'implosive', click: 'click', 'lingual-in': 'tongue suction', 'lingual-out': 'tongue push', mixed: 'mixed' };
const ladderX = (f) => Math.max(0, Math.min(100, Math.log(Math.max(30, f) / 30) / Math.log(16000 / 30) * 100));
const lvl = (n) => `<span class="lvl">${'●'.repeat(n)}<b>${'●'.repeat(5 - n)}</b></span>`;

export function soundIndexText(sounds) { return sounds.map(s => `${s.id} | ${s.name} | ${s.sbn || '-'} | ${s.family}`).join('\n'); }
export function findSound(sounds, q) {
  const k = String(q || '').toLowerCase().trim(); if (!k) return null;
  return sounds.find(s => s.id === k) || sounds.find(s => s.name.toLowerCase() === k) || sounds.find(s => (s.sbn || '').toLowerCase() === k)
    || sounds.find(s => (s.aka || []).some(a => a.toLowerCase() === k)) || sounds.find(s => (s.name + ' ' + (s.aka || []).join(' ')).toLowerCase().includes(k))
    || sounds.find(s => k.split(/\s+/).every(w => (s.name + ' ' + (s.aka || []).join(' ') + ' ' + s.id).toLowerCase().includes(w)));
}

export function initLibrary(ctx) {
  const { data, tips } = ctx; let fam = 'all', q = '', level = 0, air = '';
  const fams = [{ id: 'all', name: 'All' }, ...FAM_ORDER.map(id => data.families.find(f => f.id === id) || null).filter(Boolean)];
  $('#fams').innerHTML = fams.map(f => `<button class="chip ${f.id === 'all' ? 'on' : ''}" data-f="${f.id}">${esc(f.name)}</button>`).join('');
  $('#fams').onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; fam = b.dataset.f; $$('#fams .chip').forEach(c => c.classList.toggle('on', c === b)); list(); };
  $('#q').oninput = (e) => { q = e.target.value.toLowerCase(); list(); };
  $('#lvlf').onchange = (e) => { level = +e.target.value; list(); };
  $('#airf').onchange = (e) => { air = e.target.value; list(); };
  $$('[data-seg]').forEach(b => b.onclick = () => { $$('[data-seg]').forEach(c => c.classList.toggle('on', c === b)); $('#seg-lib').classList.toggle('hidden', b.dataset.seg !== 'lib'); $('#seg-tips').classList.toggle('hidden', b.dataset.seg !== 'tips'); });
  function list() {
    let L = data.sounds.filter(s => (fam === 'all' || s.family === fam) && (!air || s.airflow === air) && (!level || (level === 1 ? s.level <= 2 : level === 3 ? s.level >= 3 && s.level <= 4 : s.level >= 5)));
    if (q) L = L.filter(s => (s.name + ' ' + (s.aka || []).join(' ') + ' ' + (s.sbn || '') + ' ' + s.family + ' ' + (s.summary || '')).toLowerCase().includes(q));
    const mid = (s) => s.bandHz ? Math.sqrt(s.bandHz[0] * s.bandHz[1]) : 500;
    L.sort((a, b) => (fam === 'all' ? FAM_ORDER.indexOf(a.family) - FAM_ORDER.indexOf(b.family) : 0) || mid(a) - mid(b));
    let lastFam = '';
    $('#soundlist').innerHTML = L.length ? L.map(s => {
      const head = fam === 'all' && s.family !== lastFam ? `<h2>${esc(data.families.find(f => f.id === s.family)?.name || s.family)}</h2>` : ''; lastFam = s.family;
      const [lo, hi] = s.bandHz || [200, 2000];
      return `${head}<div class="item" data-s="${s.id}"><div class="grow"><div><b>${esc(s.name)}</b> ${s.sbn ? `<span class="badge acc">${esc(s.sbn)}</span>` : ''} ${ctx.hasRef(s.id) ? '<span class="badge">mine</span>' : ''}</div>
        <div class="small dim">${esc(s.summary || '')}</div><div class="tiny dim" style="margin-top:3px">${lvl(s.level || 1)} · ${AIR[s.airflow] || s.airflow || ''} · ${s.register}</div></div>
        <div class="ladder" title="${lo}-${hi} Hz"><i style="left:${ladderX(lo)}%;right:${100 - ladderX(hi)}%"></i></div></div>`;
    }).join('') : '<div class="empty">No sounds match.</div>';
  }
  $('#soundlist').onclick = (e) => { const it = e.target.closest('[data-s]'); if (it) ctx.open(it.dataset.s); };
  // tips
  const topics = ['all', ...new Set((tips || []).map(t => t.topic))];
  let topic = 'all';
  $('#tiptopics').innerHTML = topics.map(t => `<button class="chip ${t === 'all' ? 'on' : ''}" data-t="${t}">${esc(t)}</button>`).join('');
  $('#tiptopics').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; topic = b.dataset.t; $$('#tiptopics .chip').forEach(c => c.classList.toggle('on', c === b)); tipList(); };
  function tipList() { const T = (tips || []).filter(t => topic === 'all' || t.topic === topic).sort((a, b) => (a.level || 1) - (b.level || 1)); $('#tiplist').innerHTML = T.map(t => `<div class="item" style="cursor:default"><div><div>${esc(t.tip)}</div><div class="small dim">${esc(t.why || '')}</div><div class="tiny dim">${esc(t.topic)} · ${lvl(t.level || 1)}</div></div></div>`).join('') || '<div class="empty">Tips are still being written.</div>'; }
  list(); tipList();
  return { list };
}

export async function renderSound(rootSel, s, ctx) {
  const root = freshNode(rootSel);
  let m = 0, ph = 0, auto = null;
  const ref = await ctx.getRef(s.id);
  const methods = s.methods?.length ? s.methods : [{ name: 'Basic', steps: [], phases: [] }];
  const draw = () => {
    const meth = methods[m], phases = meth.phases?.length ? meth.phases : [{}];
    const p = phases[ph % phases.length];
    $('#diag', root).innerHTML = mouthSVG(p);
    $('#words', root).innerHTML = describe(p).map(w => `<li>${esc(w)}</li>`).join('');
    $$('.phases button', root).forEach((b, i) => b.classList.toggle('primary', i === ph % phases.length));
  };
  const body = () => {
    const meth = methods[m], phases = meth.phases?.length ? meth.phases : [{}];
    root.innerHTML = `<div class="row between"><button class="btn ghost sm" data-act="back">← Sounds</button><span class="tiny dim">${lvl(s.level || 1)} · ${AIR[s.airflow] || ''}</span></div>
      <h1>${esc(s.name)} ${s.sbn ? `<span class="badge acc" style="font-size:14px;vertical-align:4px">${esc(s.sbn)}</span>` : ''}</h1>
      ${s.aka?.length ? `<div class="small dim">also: ${s.aka.map(esc).join(', ')}</div>` : ''}
      <p>${esc(s.summary || '')}</p>
      <div class="row"><button class="btn" data-act="sketch">▶ Sketch</button>${ref ? '<button class="btn" data-act="mine">▶ My version</button>' : ''}<button class="btn primary" data-act="rec">${ref ? 'Re-record mine' : 'Record my version'}</button></div>
      <div class="tiny dim" style="margin-top:6px">The sketch is made in code to give the rough shape of the sound, not a real beatboxer. Use the links below for the real thing, then record yours.</div>
      ${methods.length > 1 ? `<div class="tabbar">${methods.map((mm, i) => `<button class="${i === m ? 'on' : ''}" data-act="meth" data-i="${i}">${esc(mm.name)}</button>`).join('')}</div>` : '<div style="height:12px"></div>'}
      <div class="diagram"><div id="diag"></div></div>
      ${phases.length > 1 ? `<div class="phases">${phases.map((p, i) => `<button class="btn sm" data-act="ph" data-i="${i}">${i + 1}. ${esc(p.label || 'Step')}</button>`).join('')}<button class="btn sm ghost" data-act="auto" style="flex:0 0 auto">${auto ? '❚❚' : '▶'}</button></div>` : ''}
      <ul class="words" id="words"></ul>
      ${meth.steps?.length ? `<h2>How</h2><ol class="steps">${meth.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
      ${meth.feel ? `<div class="card small"><b>Feels right when</b> ${esc(meth.feel)}</div>` : ''}
      ${s.mistakes?.length ? `<h2>When it goes wrong</h2>${s.mistakes.map(x => `<div class="mistake"><div><b>You hear</b>${esc(x.sign)}</div><div><b class="ok">Change</b>${esc(x.fix)}</div></div>`).join('')}` : ''}
      ${s.drills?.length ? `<h2>Drills</h2><ul class="steps">${s.drills.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
      ${s.acoustics ? `<h2>On the spectrogram</h2><div class="small">${esc(s.acoustics)}</div>${s.bandHz ? `<div class="small dim mono" style="margin-top:4px">most energy ${s.bandHz[0]}–${s.bandHz[1]} Hz</div>` : ''}` : ''}
      ${ref?.fp ? `<h2>Your version</h2><div class="overlay" style="height:150px"><canvas id="refcv"></canvas></div><div class="small dim">${esc(ref.note || '')}</div>` : ''}
      ${s.artists?.length ? `<h2>Known for it</h2><div class="small">${s.artists.map(esc).join(', ')}</div>` : ''}
      ${s.refs?.length ? `<h2>Learn from</h2>${s.refs.map(r => `<div><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a></div>`).join('')}` : ''}
      <div id="recbox"></div>`;
    draw();
    if (ref?.fp && ref.centers) drawSpectra($('#refcv', root), [{ fp: ref.fp, color: '#c6ff3d', width: 2.5 }], ref.centers);
  };
  acts(root, {
    back: () => { clearInterval(auto); ctx.back(); },
    sketch: () => playSketch(s),
    mine: () => ref && playSamples(fromPcm(ref.pcm), ref.sr),
    meth: (d) => { m = +d.i; ph = 0; body(); },
    ph: (d) => { ph = +d.i; draw(); },
    auto: () => { if (auto) { clearInterval(auto); auto = null; } else auto = setInterval(() => { ph++; draw(); }, 1100); body(); },
    rec: () => recordMine(),
  });
  body();
  const phs = methods[0].phases || []; if (phs.length > 1) { auto = setInterval(() => { if (!document.body.contains(root) || root.classList.contains('hidden')) return clearInterval(auto); ph++; draw(); }, 1100); }

  async function recordMine() {
    const box = $('#recbox', root);
    box.innerHTML = `<div class="card stack" style="margin-top:16px"><b>Record your ${esc(s.name)}</b><div class="small dim">Make the sound 6-10 times with short gaps. The app keeps your most typical one as your reference and adds it to your kit.</div><button class="recbtn" id="mrec"><i></i></button><div class="center small dim" id="mst">Tap to start</div></div>`;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    let mic = null, on = false;
    $('#mrec', box).onclick = async () => {
      if (!on) { mic = await new Mic().open().catch(e => { toast('Mic: ' + e.message); return null; }); if (!mic) return; mic.start(); on = true; $('#mrec', box).classList.add('on'); $('#mst', box).textContent = 'Recording… tap to stop'; return; }
      on = false; $('#mrec', box).classList.remove('on'); const y = await mic.stop(); const ysr = mic.sr; mic.close(); $('#mst', box).textContent = 'Checking…';
      const r = await ctx.saveRef(s, y, ysr);
      if (!r.ok) { $('#mst', box).textContent = r.error; return; }
      toast(`Saved. ${r.note}`); renderSound(rootSel, s, ctx);
    };
  }
}
