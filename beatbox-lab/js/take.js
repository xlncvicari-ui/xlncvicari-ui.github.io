// Beatbox Lab: one take. Scores, the full spectrogram, fixes with A/B playback, overlays and retries, your sounds,
// the patterns you played, timing charts, and the AI coach's ear.
import { $, $$, esc, fmtDur, fmtDate, toast, busy, sheet, closeSheet, acts } from './ui.js';
import { ask, saveFile } from './host.js';
import { drawTake, drawSpectra, drawEnvelopes, sparkFp, drawTiming, drawTempo, CLASS_COLORS } from './viz.js';
import { playRange, playSamples, stopAll, renderPattern, clicks, out, toWav, resample, Mic } from './audio.js';
import { posName, fmtT, noteFor, buildCritique, measuredText } from './coach-rules.js';
import { SYMBOL } from './analyze.js';
import { mean, pct, median } from './dsp.js';

const FAMS = ['kick', 'snare', 'hihat', 'cymbal', 'bass', 'tom', 'click', 'roll', 'effect', 'vocal', 'scratch', 'breath'];
const FAM_NAME = { kick: 'Kick', snare: 'Snare', hihat: 'Hi-hat', cymbal: 'Cymbal', bass: 'Bass', tom: 'Tom', click: 'Click', roll: 'Roll', effect: 'Effect', vocal: 'Vocal', scratch: 'Scratch', breath: 'Breath' };

export function centers32(spec) { const L = spec.layout, g = L.length / 32; return Array.from({ length: 32 }, (_, i) => Math.sqrt(L[Math.floor(i * g)].flo * L[Math.floor((i + 1) * g) - 1].fhi)); }

// ---------- audio helpers ----------
export function hitSample(x, sr, h, { max = 0.6 } = {}) {
  const t0 = Math.max(0, h.t - 0.004), len = Math.min(max, Math.max(0.03, Math.min(h.dur + 0.05, (h.next ?? h.t + max) - h.t)));
  const s = x.slice(Math.round(t0 * sr), Math.round((t0 + len) * sr)), f = Math.min(s.length, Math.round(sr * 0.01));
  for (let i = 0; i < f; i++) s[s.length - 1 - i] *= i / f;
  return s;
}
export function classHits(a, ci) { return a.hits.filter(h => h.cls === ci); }
export function worstHit(a, ci) {
  const c = a.classes[ci], fl = (a.flags || []).find(f => f.cls === ci && !f.out.includes('timing')); if (fl) return a.hits[fl.hit];
  let w = null, wd = -1; classHits(a, ci).forEach(h => { const d = Math.sqrt(h.vec.reduce((s, v, k) => s + (v - c.vec[k]) ** 2, 0)); if (d > wd) { wd = d; w = h; } }); return w;
}
export function kitSamples(a, x, sr) { const k = {}; a.classes.forEach(c => { k[c.idx] = hitSample(x, sr, a.hits[c.medoid]); }); return k; }
export function barCells(a, b) { const cells = Array.from({ length: 16 }, () => []); a.hits.filter(h => h.bar === b && !h.offGrid).forEach(h => cells[h.pos].push(h.cls)); return cells; }
export function barRange(a, b) { const bar = a.bars[b]; if (!bar) return null; const T = 60 / a.pulse.bpm; const t0 = bar.t0 ?? (a.hits.find(h => h.bar === b)?.grid ?? 0); return [Math.max(0, t0 - 0.02), (bar.t1 ?? t0 + 4 * T) + 0.15]; }
export function playTightBars(a, x, sr, bars, loops = 1) { stopAll(); const y = renderPattern(bars.map(b => barCells(a, b)), kitSamples(a, x, sr), sr, a.pulse.bpm, { loops }); return playSamples(y, sr); }

function classBand(a, ci) { const m = classHits(a, ci); return [m[0].fp.map((_, b) => pct(m.map(h => h.fp[b]), 0.2)), m[0].fp.map((_, b) => pct(m.map(h => h.fp[b]), 0.8))]; }

// ---------- the screen ----------
export function renderTake(root, ctx) {
  const { s, x } = ctx; let a = ctx.a; const sr = s.sr;
  let crit = ctx.crit || buildCritique(a, ctx.styleNotes?.() || {});
  const view = { t0: 0, t1: Math.min(a.duration, 12) }; let sel = null, playhead = null, raf = 0, zoomAll = false;
  const draw = () => { const cv = $('#takecv', root); if (cv) drawTake(cv, a, view, { selected: sel, playhead, range: ctx.range }); };
  const follow = (startT, startedAt, dur) => { cancelAnimationFrame(raf); const c = out(); const tick = () => { const t = startT + (c.currentTime - startedAt); if (t > startT + dur) { playhead = null; draw(); return; } playhead = t; if (!zoomAll && (t > view.t1 - 0.5 || t < view.t0)) { const w = view.t1 - view.t0; view.t0 = Math.max(0, t - 1); view.t1 = view.t0 + w; syncScrub(); } draw(); raf = requestAnimationFrame(tick); }; tick(); };
  const play = (t0, t1) => { const p = playRange(x, sr, t0, t1); follow(t0, p.startedAt, p.dur); };
  const syncScrub = () => { const r = $('#scrub', root); if (r) { r.max = Math.max(0, a.duration - (view.t1 - view.t0)); r.value = view.t0; } };
  const show = () => {
    const S = a.scores, C = a.classes;
    root.innerHTML = `
    <div class="row between"><button class="btn ghost sm" data-act="back">← Takes</button><span class="small dim mono">${fmtDate(s.at)} · ${fmtDur(a.duration)} · ${a.pulse.bpm} BPM · ${a.hits.length} hits</span></div>
    <input type="text" id="tname" value="${esc(s.name)}" style="font-size:20px;font-weight:700;border:0;background:none;padding:8px 0">
    ${s.goal ? `<div class="small dim">Goal: ${esc(s.goal)}</div>` : ''}
    <div class="scores" style="margin-top:12px">${[['timing', 'Timing'], ['tempo', 'Tempo'], ['consistency', 'Consistency'], ['separation', 'Separation'], ['stamina', 'Stamina']].map(([k, n]) => `<div class="score"><div class="v ${S[k].score >= 80 ? 'good' : S[k].score < 50 ? 'bad' : ''}">${S[k].score}</div><div class="k">${n}</div><div class="sub">${esc(S[k].value)}</div></div>`).join('')}</div>
    <h2>The take</h2>
    <div class="take"><canvas id="takecv"></canvas></div>
    <input type="range" id="scrub" class="scrub" min="0" step="0.05">
    <div class="row"><button class="btn sm" data-act="playview">▶ Play this part</button><button class="btn sm ghost" data-act="stop">■</button><span class="grow"></span><button class="btn sm ghost" data-act="zoom">${zoomAll ? '8 s view' : 'Whole take'}</button></div>
    <div class="small dim" id="hitinfo" style="min-height:20px;margin-top:6px">Tap a hit to hear it. Red rings are flagged hits. Cyan lines are pitch.</div>
    <h2>Fix these first</h2>
    ${crit.fixes.length ? crit.fixes.map((f, i) => `<div class="card fix stack"><h3>${esc(f.title)}</h3><div class="ev">${esc(f.evidence)}</div><div class="do">${esc(f.fix)}</div><div class="drill">Drill: ${esc(f.drill)}</div>
      <div class="row">${f.bar != null ? `<button class="btn sm" data-act="yours" data-i="${i}">▶ Yours</button><button class="btn sm" data-act="target" data-i="${i}">▶ Target</button>` : ''}${f.cls != null ? `<button class="btn sm" data-act="overlay" data-i="${i}">Overlay</button>` : ''}${f.kind === 'style' ? `<button class="btn sm" data-act="isstyle" data-i="${i}">It's my style</button>` : ''}<button class="btn sm primary" data-act="retry" data-i="${i}">Retry</button></div></div>`).join('') : '<div class="card dim">Nothing stood out against your own normal. Push the tempo or try a harder pattern.</div>'}
    ${(s.clips || []).length ? `<h2>The coach's clips</h2>${s.clips.map((c, i) => `<div class="card" style="margin-bottom:8px"><div><b>${esc(c.label)}</b> <span class="tiny dim">${c.bar != null ? `bar ${c.bar + 1}${c.to_bar != null && c.to_bar !== c.bar ? '-' + (c.to_bar + 1) : ''}` : fmtT(c.r[0])}</span></div><div class="row" style="margin-top:6px"><button class="btn sm" data-act="clip" data-i="${i}">▶ Yours</button>${c.bar != null ? `<button class="btn sm" data-act="cliptight" data-i="${i}">▶ Tightened</button>` : ''}</div></div>`).join('')}` : ''}
    ${crit.wins.length ? `<h2>Holding up</h2><ul class="wins">${crit.wins.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    <div class="caution">${crit.caution.map(esc).join(' ')}</div>
    <h2>Your sounds in this take</h2>
    <div class="kit">${C.map(c => { const r = a.consistency.find(r => r.cls === c.idx); return `<button class="snd" data-act="cls" data-c="${c.idx}"><span class="dot" style="background:${CLASS_COLORS[c.idx % CLASS_COLORS.length]}"></span><b>${esc(c.name)}</b> <span class="badge">${esc(c.symbol)}</span>
      <div class="meta">${c.confirmed ? FAM_NAME[c.family] : `<span class="guess">looks like a ${FAM_NAME[c.family]?.toLowerCase()}?</span>`} · ×${c.n}${r ? ` · ${r.score}%` : ''}</div><canvas data-fp="${c.idx}"></canvas></button>`; }).join('')}</div>
    <div class="small dim" style="margin-top:6px">Tap a sound to name it, hear your normal vs your worst one, merge two that are really one, or save it to your kit.</div>
    <h2>What you played</h2>
    ${a.patterns.length ? a.patterns.slice(0, 4).map((p, i) => `<div class="card" style="margin-bottom:8px"><div class="row between"><span class="small dim">×${p.n} bars (bar ${p.bars.slice(0, 6).map(b => b + 1).join(', ')}${p.bars.length > 6 ? '…' : ''})</span><span><button class="btn sm" data-act="patyours" data-i="${i}">▶ Yours</button> <button class="btn sm" data-act="pattight" data-i="${i}">▶ Tightened</button></span></div>
      <div class="pat">${p.key.split(' ').map((c, k) => `<span class="${k % 4 === 0 ? 'beat' : ''} ${c === '.' ? 'e' : ''}">${esc(c)}</span>`).join('')}</div></div>`).join('') : '<div class="dim small">No repeating bars found.</div>'}
    <h2>Timing</h2>
    <div class="small dim">Average miss on each 16th of the bar (up = early, down = late).</div>
    <div class="chart"><canvas id="timcv"></canvas></div>
    <div class="small dim" style="margin-top:10px">Tempo over the take</div>
    <div class="chart" style="height:80px"><canvas id="tempocv"></canvas></div>
    <table class="cmp" style="margin-top:8px"><tr><th>Sound</th><th>avg</th><th>typical miss</th><th>hits</th></tr>${a.timing.byClass.map(r => `<tr><td>${esc(C[r.cls]?.name)}</td><td>${r.meanMs > 0 ? '+' : ''}${r.meanMs} ms</td><td>${r.medAbsMs} ms</td><td>${r.n}</td></tr>`).join('')}</table>
    <h2>Coach's ear</h2>
    <div id="ai">${s.ai ? aiHtml(s.ai) : `<div class="small dim" style="margin-bottom:8px">Sends this take (up to 3 minutes, 16 kHz) and the numbers to the AI coach for a listen. It hears groove, character and musicality the numbers can't.</div><button class="btn" data-act="ai">Ask the coach to listen</button>`}</div>
    <h2>Take</h2>
    <div class="row"><button class="btn sm" data-act="kit">Save named sounds to my kit</button><button class="btn sm" data-act="coach">Talk it through with the coach</button><button class="btn sm ghost" data-act="wav">Download WAV</button><button class="btn sm ghost" data-act="del">Delete take</button></div>`;
    C.forEach(c => { const cv = root.querySelector(`canvas[data-fp="${c.idx}"]`); if (cv) sparkFp(cv, c.fp, CLASS_COLORS[c.idx % CLASS_COLORS.length]); });
    drawTiming($('#timcv', root), a.timing.byPos); drawTempo($('#tempocv', root), a.pulse.curve, a.pulse.bpm);
    if (zoomAll) { view.t0 = 0; view.t1 = a.duration; }
    syncScrub(); draw();
    $('#scrub', root).oninput = (e) => { const w = view.t1 - view.t0; view.t0 = +e.target.value; view.t1 = view.t0 + w; draw(); };
    $('#tname', root).onchange = (e) => { s.name = e.target.value.trim() || s.name; ctx.save(); };
    const cv = $('#takecv', root);
    cv.onclick = (e) => {
      const r = cv.getBoundingClientRect(), t = view.t0 + (e.clientX - r.left) / r.width * (view.t1 - view.t0);
      let best = null, bd = 0.06 * (view.t1 - view.t0) / 8; a.hits.forEach(h => { const d = Math.abs(h.t - t); if (d < bd) { bd = d; best = h; } });
      if (best) { sel = best.i; const c = a.classes[best.cls], fl = a.flags.find(f => f.hit === best.i); $('#hitinfo', root).innerHTML = `<b>${esc(c.name)}</b> · ${posName(best.pos)} of bar ${best.bar + 1} · ${best.dev > 0 ? '+' : ''}${(best.dev * 1000).toFixed(0)} ms · ${best.centroid} Hz · ${best.peakDb} dB${best.hz ? ` · ${best.hz} Hz pitch` : ''}${fl ? `<br><span class="bad">${esc(fl.note)}</span>` : ''}`; playSamples(hitSample(x, sr, best), sr); draw(); }
      else play(t, Math.min(a.duration, t + 4));
    };
  };

  acts(root, {
    back: () => ctx.back(),
    stop: () => { stopAll(); cancelAnimationFrame(raf); playhead = null; draw(); },
    playview: () => play(view.t0, view.t1),
    zoom: () => { zoomAll = !zoomAll; if (!zoomAll) { view.t0 = 0; view.t1 = Math.min(a.duration, 8); } show(); },
    yours: (d) => { const f = crit.fixes[d.i], r = barRange(a, f.bar); if (r) { ctx.range = r; view.t0 = Math.max(0, r[0] - 1); view.t1 = view.t0 + Math.max(8, r[1] - r[0] + 2); syncScrub(); play(r[0], r[1]); } },
    target: (d) => { const f = crit.fixes[d.i]; playTightBars(a, x, sr, [f.bar], 2); toast('Your own typical hits, placed exactly on the beat (2×)'); },
    overlay: (d) => overlaySheet(crit.fixes[d.i]),
    retry: (d) => retrySheet(crit.fixes[d.i]),
    cls: (d) => classSheet(+d.c),
    isstyle: (d) => { const c = a.classes[crit.fixes[d.i].cls]; ctx.setStyleNote?.(c.name, 'air after the hit is on purpose'); relabel(); toast(`Noted: the air on ${c.name} is style. The coach will coach its consistency, not remove it.`); },
    clip: (d) => { const c = s.clips[d.i]; play(c.r[0], c.r[1]); },
    cliptight: (d) => { const c = s.clips[d.i], bars = []; for (let b = c.bar; b <= (c.to_bar ?? c.bar); b++) bars.push(b); playTightBars(a, x, sr, bars, bars.length === 1 ? 2 : 1); },
    patyours: (d) => { const p = a.patterns[d.i], r = barRange(a, p.bars[0]); if (r) play(r[0], r[1]); },
    pattight: (d) => { playTightBars(a, x, sr, [a.patterns[d.i].bars[0]], 2); },
    ai: () => askAI(),
    kit: () => ctx.saveKit(a, x, sr).then(n => toast(n ? `Saved ${n} sound${n > 1 ? 's' : ''} to your kit` : 'Name a sound first (tap it above)')),
    coach: () => ctx.toCoach(a, crit),
    wav: async () => { const no = await saveFile(`${s.name.replace(/[^\w-]+/g, '_')}.wav`, toWav(x, sr)); if (no) toast(no, 5000); },
    del: async () => { if (await ask('Delete this take and its audio? This can\'t be undone.')) ctx.remove(); },
  });

  function relabel() { a.classes.forEach(c => { c.symbol = SYMBOL[c.family] || '?'; }); a.flags.forEach(f => { f.note = noteFor(f, a.classes[f.cls]); }); crit = buildCritique(a, ctx.styleNotes?.() || {}); s.critique = crit; ctx.save(a, crit); show(); }

  function classSheet(ci) {
    const c = a.classes[ci], lib = ctx.library.filter(l => l.family === c.family), others = a.classes.filter(o => o.idx !== ci);
    const r = a.consistency.find(r => r.cls === ci);
    sheet(`<h3>${esc(c.name)}</h3><div class="small dim">${c.n} hits · ~${c.centroid} Hz · ${Math.round(c.dur * 1000)} ms · ${c.peakDb} dB${c.hz ? ` · pitch ${c.hz.toFixed(0)} Hz` : ''}${r ? ` · ${r.score}% consistent` : ''}</div>
      <div class="row" style="margin:12px 0"><button class="btn sm" data-act="typ">▶ Your normal</button><button class="btn sm" data-act="worst">▶ Most different</button><button class="btn sm" data-act="all">▶ 8 in a row</button></div>
      <div class="overlay"><canvas id="ovcv"></canvas></div>
      <div class="legend"><span><i style="background:${CLASS_COLORS[ci % 10]}"></i>your normal (band = middle 60%)</span><span><i style="background:#ff4d6d"></i>most different</span></div>
      <h2>Name it</h2>
      <div class="row"><input type="text" id="cn" value="${esc(c.confirmed ? c.name : '')}" placeholder="e.g. Inward K, PF snare, Kick 808" class="grow" style="width:auto">
      <select id="cf" style="width:auto">${FAMS.map(f => `<option value="${f}" ${f === c.family ? 'selected' : ''}>${FAM_NAME[f]}</option>`).join('')}</select></div>
      <select id="cl" style="margin-top:8px"><option value="">Link to a library sound (optional)</option>${ctx.library.filter(l => l.family === c.family || l.id === c.soundId).map(l => `<option value="${l.id}" ${l.id === c.soundId ? 'selected' : ''}>${esc(l.name)}${l.sbn ? ` (${esc(l.sbn)})` : ''}</option>`).join('')}</select>
      <input type="text" id="cstyle" value="${esc((ctx.styleNotes?.() || {})[(c.name || '').toLowerCase()] || '')}" placeholder="Style note: e.g. air after the hit is on purpose" style="margin-top:8px">
      <div class="tiny dim" style="margin-top:4px">${c.style && c.style.kind !== 'none' ? `Air after the hit on ${c.style.airN} of ${c.style.n} hits (${c.style.kind === 'texture' ? 'nearly every hit' : c.style.kind === 'accent' ? 'only on fixed spots' : 'comes and goes'}). ` : ''}A style note tells the app and the coach this texture is deliberate.</div>
      <button class="btn primary wide" data-act="name" style="margin-top:10px">Save</button>
      ${others.length ? `<h2>Really the same sound as…</h2><div class="row">${others.map(o => `<button class="btn sm" data-act="merge" data-o="${o.idx}">${esc(o.name)}</button>`).join('')}</div><div class="small dim" style="margin-top:6px">Merging re-checks the whole take with the two treated as one.</div>` : ''}`,
      { onOpen: (b) => {
        const w = worstHit(a, ci);
        drawSpectra($('#ovcv', b), [{ fp: c.fp, color: CLASS_COLORS[ci % 10], band: classBand(a, ci), width: 2.5 }, ...(w ? [{ fp: w.fp, color: '#ff4d6d', dash: true }] : [])], centers32(a.spec));
        $('#cf', b).onchange = (e) => { const fam = e.target.value; $('#cl', b).innerHTML = `<option value="">Link to a library sound (optional)</option>` + ctx.library.filter(l => l.family === fam).map(l => `<option value="${l.id}">${esc(l.name)}${l.sbn ? ` (${esc(l.sbn)})` : ''}</option>`).join(''); };
        acts(b, {
          typ: () => playSamples(hitSample(x, sr, a.hits[c.medoid]), sr),
          worst: () => { const w2 = worstHit(a, ci); if (w2) playSamples(hitSample(x, sr, w2), sr); },
          all: () => { const m = classHits(a, ci).slice(0, 8), T = 60 / a.pulse.bpm / 2; stopAll(); m.forEach((h, k) => playSamples(hitSample(x, sr, h, { max: T * 0.95 }), sr, { at: k * T })); },
          name: () => {
            const nm = $('#cn', b).value.trim(), lid = $('#cl', b).value, libS = ctx.library.find(l => l.id === lid);
            const oldName = c.name; c.name = nm || libS?.name || c.name; c.family = $('#cf', b).value; c.soundId = lid || null; c.confirmed = true;
            const sn = $('#cstyle', b).value.trim(); if (oldName !== c.name) ctx.setStyleNote?.(oldName, ''); ctx.setStyleNote?.(c.name, sn);
            c.id = (lid || c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 40);
            closeSheet(); relabel(); toast(`Named ${c.name}. "Save named sounds to my kit" makes future takes recognise it.`);
          },
          merge: async (dd) => {
            const o = a.classes[+dd.o]; closeSheet();
            const kit = a.classes.filter(k => k.idx !== o.idx).map(k => {
              if (k.idx !== ci) return { id: k.id, name: k.name, family: k.family, soundId: k.soundId, vec: k.vec, radius: k.radius, provisional: !k.confirmed };
              const mem = [...classHits(a, ci), ...classHits(a, o.idx)], vec = mem[0].vec.map((_, dIdx) => median(mem.map(h => h.vec[dIdx])));
              const rad = median(mem.map(h => Math.sqrt(h.vec.reduce((s2, v, kk) => s2 + (v - vec[kk]) ** 2, 0))));
              return { id: k.id, name: k.name, family: k.family, soundId: k.soundId, vec, radius: rad * 1.3, provisional: !k.confirmed };
            });
            const res = await ctx.reanalyze(kit); a = res.a; crit = res.critique; ctx.a = a; s.critique = crit; ctx.save(a, crit); show(); toast('Merged and re-checked');
          },
        });
      } });
  }

  function overlaySheet(f, retry = null) {
    const ci = f.cls, c = a.classes[ci], ex = f.example ? a.hits[f.example.hit] : worstHit(a, ci);
    sheet(`<h3>${esc(c.name)}: your normal vs ${retry ? 'your retry' : 'the off one'}</h3>
      <div class="small dim">Spectrum shape: where the energy sits, low (left) to high (right). The shaded band is where your normal ${esc(c.name)} lands 60% of the time.</div>
      <div class="overlay" style="margin-top:8px"><canvas id="ovcv"></canvas></div>
      <div class="legend"><span><i style="background:${CLASS_COLORS[ci % 10]}"></i>your normal</span>${ex ? '<span><i style="background:#ff4d6d"></i>the off one</span>' : ''}${retry ? '<span><i style="background:#c6ff3d"></i>retry</span>' : ''}</div>
      <div class="small dim" style="margin-top:12px">Loudness over the sound (attack → tail)</div>
      <div class="overlay" style="height:110px"><canvas id="envcv"></canvas></div>
      ${cmpTable(c, ex, retry)}
      <div class="row" style="margin-top:12px"><button class="btn sm" data-act="n">▶ Normal</button>${ex ? '<button class="btn sm" data-act="o">▶ Off one</button>' : ''}${retry ? '<button class="btn sm" data-act="r">▶ Retry</button>' : ''}<span class="grow"></span><button class="btn sm primary" data-act="again">Retry</button></div>`,
      { onOpen: (b) => {
        const curves = [{ fp: c.fp, color: CLASS_COLORS[ci % 10], band: classBand(a, ci), width: 2.5 }]; if (ex) curves.push({ fp: ex.fp, color: '#ff4d6d', dash: true }); if (retry) curves.push({ fp: retry.fp, color: '#c6ff3d', width: 2.5 });
        drawSpectra($('#ovcv', b), curves, centers32(a.spec));
        const norm = a.hits[c.medoid].env; const ec = [{ env: norm, color: CLASS_COLORS[ci % 10], width: 2.5 }]; if (ex) ec.push({ env: ex.env, color: '#ff4d6d', dash: true }); if (retry) ec.push({ env: retry.env, color: '#c6ff3d' });
        drawEnvelopes($('#envcv', b), ec);
        acts(b, { n: () => playSamples(hitSample(x, sr, a.hits[c.medoid]), sr), o: () => ex && playSamples(hitSample(x, sr, ex), sr), r: () => retry && playSamples(retry.sample, retry.sr), again: () => retrySheet(f) });
      } });
  }

  function cmpTable(c, ex, retry) {
    const row = (lbl, nv, ev, rv, fmt, good) => `<tr><td>${lbl}</td><td>${fmt(nv)}</td>${ex ? `<td class="${good(ev, nv) ? '' : 'bad'}">${fmt(ev)}</td>` : ''}${retry ? `<td class="${good(rv, nv) ? 'good' : 'bad'}">${fmt(rv)}</td>` : ''}</tr>`;
    const pctOk = (v, n, tol) => Math.abs(v / n - 1) <= tol;
    return `<table class="cmp" style="margin-top:12px"><tr><th></th><th>normal</th>${ex ? '<th>off one</th>' : ''}${retry ? '<th>retry</th>' : ''}</tr>
      ${row('Brightness', c.centroid, ex?.centroid, retry?.centroid, v => v ? `${Math.round(v)} Hz` : '-', (v, n) => v && pctOk(v, n, 0.14))}
      ${row('Level', c.peakDb, ex?.peakDb, retry?.peakDb, v => v != null ? `${(+v).toFixed(1)} dB` : '-', (v, n) => v != null && Math.abs(v - n) <= 3)}
      ${row('Length', c.dur * 1000, ex?.dur * 1000, retry?.dur * 1000, v => v ? `${Math.round(v)} ms` : '-', (v, n) => v && pctOk(v, n, 0.3))}
      ${c.hz ? row('Pitch', c.hz, ex?.hz, retry?.hz, v => v ? `${(+v).toFixed(0)} Hz` : '-', (v, n) => v && Math.abs(1200 * Math.log2(v / n)) <= 50) : ''}
      ${retry?.timing != null ? `<tr><td>Timing (typical miss)</td><td>${a.timing.medAbsMs} ms</td>${ex ? '<td></td>' : ''}<td class="${retry.timing <= a.timing.medAbsMs ? 'good' : 'bad'}">${retry.timing} ms</td></tr>` : ''}</table>`;
  }

  function retrySheet(f) {
    const ci = f.cls, c = ci != null ? a.classes[ci] : null, bpm = Math.round(a.pulse.bpm);
    let mic = null, recording = false, tmr = 0;
    sheet(`<h3>Retry: ${esc(f.title)}</h3><div class="small dim">${esc(f.drill)}</div>
      <div class="row" style="margin:12px 0">${f.bar != null ? '<button class="btn sm" data-act="t">▶ Hear the target</button>' : ''}${c ? '<button class="btn sm" data-act="n">▶ Your normal ' + esc(c.name) + '</button>' : ''}</div>
      <label class="small dim row" style="gap:6px"><input type="checkbox" id="rci" checked> 1-bar count-in at ${bpm} BPM (use earbuds so the click stays out of the mic)</label>
      <button class="recbtn" data-act="rec" id="rrec"><i></i></button><div class="center small dim" id="rst">Tap, play it a few times, tap to stop (up to 20 s).</div><div id="rres"></div>`,
      { close: () => { clearTimeout(tmr); if (mic) mic.close(); },
        onOpen: (b) => acts(b, {
          t: () => playTightBars(a, x, sr, [f.bar], 2),
          n: () => playSamples(hitSample(x, sr, a.hits[c.medoid]), sr),
          rec: async () => {
            if (!recording) {
              mic = mic || await new Mic().open().catch(e => { toast('Mic: ' + e.message); return null; }); if (!mic) return;
              if ($('#rci', b).checked) { const ck = clicks(bpm, 4, out().sampleRate); playSamples(ck, out().sampleRate); await new Promise(r => setTimeout(r, 60000 / bpm * 4 - 80)); }
              mic.start(); recording = true; $('#rrec', b).classList.add('on'); $('#rst', b).textContent = 'Recording…';
              tmr = setTimeout(() => recording && $('#rrec', b).click(), 20000);
            } else {
              clearTimeout(tmr); recording = false; $('#rrec', b).classList.remove('on');
              const y = await mic.stop(); const ysr = mic.sr; $('#rst', b).textContent = 'Checking…';
              const kit = a.classes.map(k => ({ id: k.id, name: k.name, family: k.family, vec: k.vec, radius: k.radius, provisional: !k.confirmed }));
              const res = await ctx.analyzeClip(y, ysr, kit);
              const ra = res.a; if (ra.empty) { $('#rst', b).textContent = 'Not enough hits heard. Try again a bit louder or longer.'; return; }
              const rc = c ? ra.classes.find(k => k.name === c.name) : null;
              const out2 = { timing: ra.timing?.medAbsMs ?? null, sr: ysr };
              if (rc) { const m = ra.hits.filter(h => h.cls === rc.idx); Object.assign(out2, { centroid: rc.centroid, peakDb: rc.peakDb, dur: rc.dur, hz: rc.hz, fp: rc.fp, env: ra.hits[rc.medoid].env, sample: hitSample(y, ysr, ra.hits[rc.medoid]), n: m.length, cons: ra.consistency.find(r => r.cls === rc.idx)?.score }); }
              (s.retries ||= []).push({ at: Date.now(), fix: f.title, ...Object.fromEntries(Object.entries(out2).filter(([k]) => k !== 'sample')) }); ctx.save();
              const verdict = !rc ? `Couldn't find ${c ? esc(c.name) : 'the sound'} in the retry. ${ra.classes.map(k => esc(k.name)).join(', ')} heard.` :
                `${rc.n || out2.n}× ${esc(c.name)}, ${out2.cons ?? '-'}% consistent this time; typical timing miss ${out2.timing ?? '-'} ms (take: ${a.timing.medAbsMs} ms).`;
              $('#rst', b).textContent = 'Done. Tap to go again.';
              $('#rres', b).innerHTML = `<div class="card" style="margin-top:10px"><div>${verdict}</div>${rc ? '<button class="btn sm" data-act="ov" style="margin-top:8px">Overlay vs your normal</button>' : ''}</div>`;
              const ov = $('[data-act="ov"]', b); if (ov) ov.onclick = (e) => { e.stopPropagation(); mic?.close(); mic = null; overlaySheet(f, out2); };
            }
          },
        }) });
  }

  async function askAI() {
    const box = $('#ai', root); box.innerHTML = '<div class="small dim">Listening… (up to a minute)</div>';
    try {
      const lim = Math.min(x.length, Math.round(180 * sr)), y = resample(x.subarray(0, lim), sr, 16000);
      const blob = toWav(y, 16000), b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
      const measured = measuredText(a, crit) + (x.length > lim ? `\n(Only the first 180 s of a ${a.duration.toFixed(0)} s take is attached; the numbers cover all of it.)` : '');
      const j = await ctx.api('critique', { wav: b64, measured, goal: s.goal });
      if (!j.ok) throw new Error(j.error === 'no-key' ? 'Add a Gemini key on the Coach tab first.' : j.error);
      s.ai = j; ctx.save(); box.innerHTML = aiHtml(j);
    } catch (e) { box.innerHTML = `<div class="bad small">${esc(e.message)}</div><button class="btn sm" data-act="ai" style="margin-top:8px">Try again</button>`; }
  }

  show();
  window.addEventListener('resize', draw);
  return { destroy: () => { cancelAnimationFrame(raf); window.removeEventListener('resize', draw); stopAll(); } };
}

function aiHtml(j) {
  return `<div class="card stack"><h3>${esc(j.headline)}</h3>${j.heard ? `<div class="dim">${esc(j.heard)}</div>` : ''}
    ${(j.strengths || []).length ? `<div><b class="small">Working</b><ul class="wins">${j.strengths.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
    ${(j.fixes || []).map(f => `<div class="fix card"><b>${esc(f.title)}</b>${f.at_s != null ? ` <span class="badge">${fmtT(f.at_s)}</span>` : ''}${f.what_you_did ? `<div class="ev">${esc(f.what_you_did)}</div>` : ''}<div class="do">${esc(f.do_this)}</div>${f.drill ? `<div class="drill">Drill: ${esc(f.drill)}</div>` : ''}</div>`).join('')}
    ${j.battle_note ? `<div><b class="small">How a judge hears it</b><div>${esc(j.battle_note)}</div></div>` : ''}
    <div><b class="small">Next session</b><div>${esc(j.next_session)}</div></div><div class="tiny dim">${esc(j.model || '')}</div></div>`;
}
