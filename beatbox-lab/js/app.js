// Beatbox Lab: screens and glue. Record → analyze (worker) → take (critique, drills, overlays) · Takes · Sounds · Coach.
import { $, $$, esc, fmtDur, fmtDate, toast, busy, sheet, closeSheet, acts, freshNode } from './ui.js';
import { Mic, micPref, listMics, isHeadsetMic, playSamples, stopAll, clicks, out, decodeFile, renderPattern } from './audio.js';
import { LiveView, freqOverlay } from './viz.js';
import * as store from './store.js';
import { renderTake, kitSamples, barCells, hitSample, worstHit, centers32 } from './take.js';
import { initLibrary, renderSound, soundIndexText, findSound } from './library.js';
import { MOUTH_CSS } from './diagram.js';
import { LiveCoach, coachSystem } from './coach.js';
import { measuredText, turnText, fmtT } from './coach-rules.js';
import { render as synth, FAMILY_SYNTH } from './synth-core.js';
import { ask, saveFile, MIC_HELP } from './host.js';

const API = '/api/beatbox-lab/';
const api = (route, body) => fetch(API + route, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}).then(r => r.json()).catch(e => ({ ok: false, error: e.message }));
document.head.insertAdjacentHTML('beforeend', `<style>${MOUTH_CSS}</style>`);

let LIB = { families: [], sounds: [] }, TIPS = [], KIT = [], REFS = new Set();
const state = { tab: 'record', take: null, takeUI: null };

// ---------- worker ----------
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let wid = 0; const pending = {};
worker.onmessage = (e) => { const p = pending[e.data.id]; if (!p) return; if (e.data.progress != null && !e.data.done) return p.onProgress?.(e.data.progress, e.data.label); delete pending[e.data.id]; e.data.error ? p.reject(new Error(e.data.error)) : p.resolve(e.data); };
function work(msg, onProgress) { const id = ++wid; return new Promise((resolve, reject) => { pending[id] = { resolve, reject, onProgress }; worker.postMessage({ id, ...msg }); }); }
const styleNotes = () => store.prefs.get().styleNotes || {};
const setStyleNote = (sound, note) => { const all = { ...styleNotes() }; const k = String(sound || '').toLowerCase().trim(); if (!k) return; if (note) all[k] = note; else delete all[k]; store.prefs.set({ styleNotes: all }); };
const analyzeClip = (x, sr, kit = KIT, onProgress) => work({ mode: 'analyze', x: x.slice(0), sr, kit, styleNotes: styleNotes() }, onProgress);
const kitForAnalysis = () => KIT.map(k => ({ id: k.id, name: k.name, family: k.family, soundId: k.soundId, vec: k.vec, radius: k.radius }));

// ---------- tabs ----------
function tab(name) {
  state.tab = name; $$('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  $$('.view').forEach(v => v.classList.add('hidden'));
  ({ record: '#v-record', takes: '#v-takes', sounds: '#v-sounds', coach: '#v-coach', take: '#v-take', sound: '#v-sound' })[name] && $(({ record: '#v-record', takes: '#v-takes', sounds: '#v-sounds', coach: '#v-coach', take: '#v-take', sound: '#v-sound' })[name]).classList.remove('hidden');
  if (name !== 'take') { state.takeUI?.destroy(); state.takeUI = null; }
  if (name === 'takes') renderTakes();
  if (name === 'coach') coachStatus();
  if (name === 'record') liveIdle();
  window.scrollTo(0, 0);
}
$$('nav.tabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));

// ---------- mic picker (Record and Coach share one choice) ----------
const HEADSET_NOTE = 'Bluetooth headset mic (AirPods included): the phone-call mode is 16 kHz with heavy processing, so hi-hats and air above 8 kHz are lost, and your earbud sound drops to call quality while it is on. Fine for talking to the coach; for takes use the laptop mic or a wired/USB mic.';
async function fillMics() {
  const list = await listMics(), cur = store.prefs.get().micId || '';
  const named = list.some(m => m.label !== 'Microphone');
  const opts = '<option value="">System default</option>' + list.filter(m => m.id && m.id !== 'default' && m.id !== 'communications').map((m, i) => `<option value="${esc(m.id)}">${esc(m.label === 'Microphone' ? 'Microphone ' + (i + 1) : m.label)}</option>`).join('');
  for (const sel of $$('.micsel')) { sel.innerHTML = opts; sel.value = list.some(m => m.id === cur) ? cur : ''; }
  const label = list.find(m => m.id === (cur || 'default'))?.label || '';
  const note = !named ? 'Tap record once (allow the mic) to see mic names.' : isHeadsetMic(label) ? HEADSET_NOTE : '';
  $('#micnote').textContent = note; $('#cmicnote').textContent = note;
  return list;
}
async function chooseMic(id) {
  store.prefs.set({ micId: id }); micPref.id = id; await fillMics();
  if (mic && !mic.recording) { live?.stop(); live = null; await mic.close(); mic = null; try { await ensureMic(); } catch (e) { toast('Mic: ' + e.message, 5000); } }
  if (coach) toast('The coach switches to this mic next session (tap End, then start again).', 4000);
}
$$('.micsel').forEach(sel => { sel.onchange = () => chooseMic(sel.value); });
$('#micrefresh').onclick = () => fillMics().then(l => toast(`${l.length} mic${l.length === 1 ? '' : 's'} found`));
navigator.mediaDevices?.addEventListener?.('devicechange', () => fillMics());

// ---------- record ----------
let mic = null, live = null, recTimer = 0, target = +(store.prefs.get().len ?? 90);
$$('#lengths .chip').forEach(c => { c.classList.toggle('on', +c.dataset.len === target); c.onclick = () => { target = +c.dataset.len; store.prefs.set({ len: target }); $$('#lengths .chip').forEach(o => o.classList.toggle('on', o === c)); }; });
$('#goal').value = store.prefs.get().goal || ''; $('#goal').onchange = (e) => store.prefs.set({ goal: e.target.value });
$('#cbpm').value = store.prefs.get().bpm || 95; $('#cbpm').onchange = (e) => store.prefs.set({ bpm: +e.target.value });
$('#countin').checked = !!store.prefs.get().countin; $('#countin').onchange = (e) => store.prefs.set({ countin: e.target.checked });
function liveIdle() { const cv = $('#livecv'); if (!live && cv) { const g = cv.getContext('2d'); const r = cv.getBoundingClientRect(); cv.width = r.width * Math.min(2, devicePixelRatio || 1); cv.height = r.height * Math.min(2, devicePixelRatio || 1); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); } }
async function ensureMic() {
  if (mic) return mic;
  mic = await new Mic().open();
  live = new LiveView($('#livecv'), mic.analyser, { onPitch: ({ hz, note, level }) => {
    $('#note').textContent = note ? note.name : '--';
    $('#hz').textContent = hz ? `${hz.toFixed(1)} Hz  ${note.cents > 0 ? '+' : ''}${note.cents}¢` : 'pitch';
    const l = $('#lvl'); l.style.height = `${Math.min(100, Math.max(0, (20 * Math.log10(level + 1e-6) + 60) / 60 * 100))}%`; l.classList.toggle('clip', level > 0.97);
    if (mic.recording) { const t = mic.elapsed(); $('#timer').textContent = fmtDur(t) + (target ? ` / ${fmtDur(target)}` : ''); $('#prog').style.width = target ? `${Math.min(100, t / target * 100)}%` : '0'; if (target && t >= target) stopRec(); if (!target && t > 900) stopRec(); }
  } });
  live.clear(); live.start();
  const st = mic.settings, warn = [st.echoCancellation && 'echo cancelling', st.noiseSuppression && 'noise suppression', st.autoGainControl && 'auto gain'].filter(Boolean);
  $('#micinfo').textContent = `${mic.label} · ${st.sampleRate ? st.sampleRate / 1000 + ' kHz from the mic' : mic.sr / 1000 + ' kHz'}` + (warn.length ? ` · this browser kept ${warn.join(', ')} on: hi-hats and dynamics may suffer` : ' · raw (no voice processing)');
  if (mic.fellBack) toast('The chosen mic was not found, so the default mic is in use.', 5000);
  await fillMics(); if (mic.headset) $('#micnote').textContent = HEADSET_NOTE;
  return mic;
}
$('#rec').onclick = async () => {
  if (mic?.recording) return stopRec();
  try { await ensureMic(); } catch (e) { $('#rechint').textContent = MIC_HELP; return toast('The mic is not on yet', 4000); }
  if ($('#countin').checked) { const bpm = +$('#cbpm').value || 95; $('#rechint').textContent = 'Count-in…'; playSamples(clicks(bpm, 4, out().sampleRate), out().sampleRate); await new Promise(r => setTimeout(r, 60000 / bpm * 4 - 60)); }
  mic.start(); $('#rec').classList.add('on'); $('#rechint').textContent = 'Recording. Tap to stop.';
};
async function stopRec() {
  if (!mic?.recording) return;
  $('#rec').classList.remove('on'); $('#rechint').textContent = 'Tap to record. Hold the mic the same way every take.'; $('#prog').style.width = '0';
  const x = await mic.stop(); const sr = mic.sr;
  if (x.length < sr * 2) return toast('Too short: record at least a few seconds.');
  await newTake(x, sr, { goal: $('#goal').value.trim() });
}
$('#file').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  try { busy('Opening ' + f.name, 0.05); const { x, sr } = await decodeFile(f); await newTake(x, sr, { name: f.name.replace(/\.[^.]+$/, ''), goal: 'Study: ' + f.name, study: true }); }
  catch (err) { busy(false); toast('Could not open that file: ' + err.message, 5000); }
};

async function newTake(x, sr, { name, goal = '', study = false } = {}) {
  busy('Reading the sound', 0);
  let res; try { res = await analyzeClip(x, sr, kitForAnalysis(), (p, l) => busy(l, p)); } catch (e) { busy(false); return toast('Analysis failed: ' + e.message, 6000); }
  busy(false);
  const a = res.a; if (a.empty) return toast('Fewer than 4 hits heard. Get closer to the mic or play louder.', 5000);
  const id = 't' + Date.now().toString(36);
  const s = { id, at: Date.now(), name: name || `Take ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`, goal, sr, dur: x.length / sr, study, critique: res.critique };
  await saveTake(s, a, res.critique); await store.put('audio', { id, sr, pcm: store.toPcm(x) });
  openTake(s, x, a, res.critique);
}
function stripA(a) { const { spec, ...rest } = a; return { ...rest, spec: { sr: spec.sr, n: spec.n, hop: spec.hop, nb: spec.nb, frames: spec.frames, fps: spec.fps, centers: spec.centers, layout: spec.layout } }; }
async function saveTake(s, a, crit) { s.a = stripA(a); s.critique = crit || s.critique; s.summary = { bpm: a.pulse.bpm, hits: a.hits.length, sounds: a.classes.length, scores: Object.fromEntries(Object.entries(a.scores).map(([k, v]) => [k, v.score])) }; await store.put('sessions', s); }

async function openTake(s, x, a, crit) {
  tab('take');
  const root = freshNode('#v-take');
  const ctx = {
    s, x, a, crit, library: LIB.sounds, api,
    back: () => tab('takes'),
    save: (a2, c2) => saveTake(s, a2 || ctx.a, c2 || s.critique),
    remove: async () => { await store.del('sessions', s.id); await store.del('audio', s.id); toast('Deleted'); tab('takes'); },
    reanalyze: async (kit) => { busy('Re-checking', 0); try { return await analyzeClip(x, s.sr, kit, (p, l) => busy(l, p)); } finally { busy(false); } },
    analyzeClip: (y, ysr, kit) => analyzeClip(y, ysr, kit),
    saveKit: (a2, xx, sr) => saveKit(a2, xx, sr),
    styleNotes, setStyleNote,
    toCoach: (a2, c2) => { state.coachTake = { a: a2, crit: c2, x, sr: s.sr, name: s.name, id: s.id }; tab('coach'); toast('The coach will start from this take'); },
  };
  state.take = ctx; state.takeUI = renderTake(root, ctx);
}
async function openStoredTake(id) {
  const s = await store.get('sessions', id), au = await store.get('audio', id); if (!s || !au) return toast('That take is missing its audio.');
  busy('Drawing the take', 0); const x = store.fromPcm(au.pcm);
  const r = await work({ mode: 'spec', x: x.slice(0), sr: au.sr }, (p, l) => busy(l, p)); busy(false);
  const a = { ...s.a, spec: r.spec }; openTake(s, x, a, s.critique);
}

// ---------- kit ----------
async function saveKit(a, x, sr) {
  let n = 0;
  for (const c of a.classes.filter(c => c.confirmed)) {
    const h = a.hits[c.medoid];
    await store.put('kit', { id: c.id, name: c.name, family: c.family, soundId: c.soundId || null, vec: c.vec, radius: c.radius, fp: c.fp, centroid: c.centroid, dur: c.dur, peakDb: c.peakDb, hz: c.hz, sr, sample: store.toPcm(hitSample(x, sr, h)), centers: centers32(a.spec), updated: Date.now(), n: c.n });
    n++;
  }
  KIT = await store.all('kit'); return n;
}
async function saveRef(sound, y, sr) {
  const res = await analyzeClip(y, sr, []);
  const a = res.a; if (a.empty) return { ok: false, error: 'Fewer than 4 hits heard. Make the sound 6-10 times, a bit louder.' };
  const c = a.classes.slice().sort((p, q) => q.n - p.n)[0], h = a.hits[c.medoid], r = a.consistency.find(r => r.cls === c.idx);
  const pcm = store.toPcm(hitSample(y, sr, h));
  const note = `${c.n} hits heard; ${r ? r.score + '% matched your typical one' : 'too few to judge consistency'}. ~${c.centroid} Hz, ${Math.round(c.dur * 1000)} ms${c.hz ? `, pitch ${c.hz.toFixed(0)} Hz` : ''}.`;
  await store.put('refs', { id: sound.id, sr, pcm, fp: c.fp, centers: centers32(a.spec), at: Date.now(), note });
  await store.put('kit', { id: sound.id, name: sound.name, family: sound.family, soundId: sound.id, vec: c.vec, radius: c.radius, fp: c.fp, centroid: c.centroid, dur: c.dur, peakDb: c.peakDb, hz: c.hz, sr, sample: pcm, centers: centers32(a.spec), updated: Date.now(), n: c.n });
  REFS.add(sound.id); KIT = await store.all('kit');
  return { ok: true, note };
}

// ---------- takes list ----------
async function renderTakes() {
  const S = (await store.all('sessions')).sort((a, b) => b.at - a.at);
  const sc = (v) => v == null ? '-' : `<span class="${v >= 80 ? 'good' : v < 50 ? 'bad' : ''}">${v}</span>`;
  $('#takelist').innerHTML = S.length ? S.map(s => `<div class="item" data-id="${s.id}"><div class="grow"><b>${esc(s.name)}</b>${s.study ? ' <span class="badge">study</span>' : ''}<div class="small dim">${fmtDate(s.at)} · ${fmtDur(s.dur)} · ${s.summary?.bpm ?? '-'} BPM · ${s.summary?.hits ?? 0} hits</div>${s.critique?.fixes?.[0] ? `<div class="small" style="margin-top:2px">Top fix: ${esc(s.critique.fixes[0].title)}</div>` : ''}</div>
    <div class="mono small" style="text-align:right">T ${sc(s.summary?.scores?.timing)}<br>C ${sc(s.summary?.scores?.consistency)}</div></div>`).join('') : '<div class="empty">No takes yet. Record one, or study a clip.</div>';
  $('#takelist').onclick = (e) => { const it = e.target.closest('[data-id]'); if (it) openStoredTake(it.dataset.id); };
  // progress across takes: the numbers that matter, oldest to newest
  if (S.length >= 2) { const last = S.slice(0, 8).reverse(); $('#takelist').insertAdjacentHTML('afterbegin', `<div class="card small" style="margin-bottom:8px"><b>Last ${last.length} takes</b><div class="mono dim" style="margin-top:4px">timing ${last.map(s => s.summary?.scores?.timing ?? '-').join(' → ')}<br>consistency ${last.map(s => s.summary?.scores?.consistency ?? '-').join(' → ')}</div><div class="tiny dim" style="margin-top:4px">Different patterns, tempos or mic spots change these too. Compare takes of the same routine.</div></div>`); }
  const D = (await store.all('notes')).filter(n => n.kind === 'drill').sort((a, b) => b.at - a.at);
  $('#drilllist').innerHTML = D.length ? D.map(d => `<div class="item" style="cursor:default"><div class="grow"><b>${esc(d.title)}</b><div class="small">${esc(d.steps)}</div>${d.pattern ? `<div class="small mono dim">${esc(d.pattern)} @ ${d.bpm || 95} BPM</div>` : ''}</div>${d.pattern ? `<button class="btn sm" data-p="${d.id}">▶</button>` : ''}<button class="btn sm ghost" data-x="${d.id}">✕</button></div>`).join('') : '<div class="small dim">The coach adds drills here during live sessions.</div>';
  $('#drilllist').onclick = async (e) => { const p = e.target.closest('[data-p]'), xx = e.target.closest('[data-x]'); if (p) { const d = D.find(z => z.id === p.dataset.p); playPatternText(d.pattern, d.bpm || 95, 2); } if (xx) { await store.del('notes', xx.dataset.x); renderTakes(); } };
  $('#kitlist').innerHTML = KIT.length ? KIT.map(k => `<button class="snd" data-k="${esc(k.id)}"><b>${esc(k.name)}</b><div class="meta">${esc(k.family)} · ~${k.centroid} Hz · ${Math.round(k.dur * 1000)} ms</div><div class="row" style="margin-top:6px"><span class="btn sm" data-kp="${esc(k.id)}">▶</span><span class="btn sm ghost" data-kd="${esc(k.id)}">Remove</span></div></button>`).join('') : '<div class="small dim">Name sounds in a take and save them, or record your version of a library sound.</div>';
  $('#kitlist').onclick = async (e) => { const p = e.target.closest('[data-kp]'), d = e.target.closest('[data-kd]'); if (p) { const k = KIT.find(z => z.id === p.dataset.kp); playSamples(store.fromPcm(k.sample), k.sr); } if (d && await ask('Remove this sound from your kit? Takes keep their names.', 'Remove')) { await store.del('kit', d.dataset.kd); KIT = await store.all('kit'); renderTakes(); } };
  const est = await store.storageEstimate(); $('#storage').textContent = `${S.length} takes · ${KIT.length} kit sounds${est ? ` · ${est.usedMB} MB on this device` : ''}`;
}
$('#export').onclick = async () => {
  const data = { app: 'beatbox-lab', at: new Date().toISOString(), sessions: (await store.all('sessions')).map(s => ({ ...s, a: { ...s.a, hits: s.a.hits.map(({ vec, ...h }) => h) } })), kit: (await store.all('kit')).map(({ sample, vec, ...k }) => k), notes: await store.all('notes') };
  const no = await saveFile(`beatbox-lab-${Date.now()}.json`, new Blob([JSON.stringify(data)], { type: 'application/json' })); if (no) toast(no, 5000);
};
$('#wipe').onclick = async () => { if (!await ask('Delete every take, recording, kit sound and drill on this device? This can\'t be undone.')) return; await store.wipeAll(); KIT = []; REFS = new Set(); toast('Everything deleted'); renderTakes(); };

// ---------- patterns from text (coach + drills) ----------
function kitHitsForSymbols(a, x, sr) {
  const map = {}, sym = { kick: 'B', snare: 'K', hihat: 't', cymbal: 'ts', bass: 'b~', click: 'c', tom: 'o', roll: 'r', effect: 'fx' };
  const o = out().sampleRate;
  for (const [fam, s] of Object.entries(sym)) map[s] = synth(FAMILY_SYNTH[fam], o, { gain: fam === 'hihat' ? 0.35 : 0.8 });
  KIT.forEach(k => { const s = sym[k.family]; if (s) map[s] = resampleTo(store.fromPcm(k.sample), k.sr, o); });
  if (a && x) a.classes.slice().sort((p, q) => p.n - q.n).forEach(c => { const smp = resampleTo(hitSample(x, sr, a.hits[c.medoid]), sr, o); if (sym[c.family]) map[sym[c.family]] = smp; map[c.name.replace(/^Sound /, '')] = smp; map[c.name] = smp; });
  map.P = map.K; map.Pf = map.K; map.k = map.K; map.b = map.B; map.T = map.t; map.h = map.t;
  return map;
}
function resampleTo(y, from, to) { if (from === to) return y; const r = from / to, n = Math.floor(y.length / r), z = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * r, a = Math.floor(p), f = p - a; z[i] = (y[a] || 0) * (1 - f) + (y[a + 1] || 0) * f; } return z; }
function parsePattern(text) {
  return String(text || '').split('|').map(bar => { const cells = bar.trim().split(/\s+/).filter(Boolean); while (cells.length < 16) cells.push('.'); return cells.slice(0, 16).map(c => c === '.' || c === '-' ? '.' : c.split('+')); });
}
function playPatternText(pattern, bpm, loops = 1, a = null, x = null, sr = 48000) {
  stopAll(); const o = out().sampleRate, kit = kitHitsForSymbols(a, x, sr);
  const bars = parsePattern(pattern), y = renderPattern(bars, kit, o, Math.max(50, Math.min(220, bpm || 95)), { loops: Math.max(1, Math.min(4, loops || 1)) });
  playSamples(y, o); return { bars: bars.length, seconds: +(y.length / o).toFixed(1) };
}

// ---------- coach ----------
// Every beat turn is kept (turnLog) so the coach can point at any of them, and every point it makes comes with a clip.
let coach = null, coachBusy = false, lastTurn = null, status = null, coachTurnNo = 0;
const turnLog = [];
async function coachStatus() {
  status = await api('status');
  $('#nokey').classList.toggle('hidden', !!status.hasKey || status.ok === false);
  if (status.ok === false) $('#cstate').textContent = 'The coach needs the app server (open the app from the projects site, or run node server/dev.mjs).';
  $('#cgoal').value ||= store.prefs.get().goal || '';
}
$('#keysave').onclick = async () => { const j = await api('key', { key: $('#keyin').value.trim() }); if (!j.ok) return toast(j.error || 'Key not accepted', 5000); $('#keyin').value = ''; toast('Key saved on the server'); coachStatus(); };
const line = (who, text) => { const d = document.createElement('div'); d.className = 'line ' + who; d.textContent = text; $('#clines').prepend(d); return d; };
const addCard = (html) => { const d = document.createElement('div'); d.className = 'line clip'; d.innerHTML = html; $('#clines').prepend(d); return d; };
let liveCoachLine = null;

// what to play for a turn + range
const getTurn = (n) => (n && turnLog[Math.round(n) - 1]) || lastTurn;
function turnRange(t, { bar, to_bar, start_s, end_s } = {}) {
  const B = t.a.bars, T = 60 / t.a.pulse.bpm;
  if (bar) { const b0 = B[Math.max(0, Math.round(bar) - 1)], b1 = B[Math.max(0, Math.round(to_bar || bar) - 1)] || b0; if (b0) return [Math.max(0, (b0.t0 ?? 0) - 0.05), Math.min(t.x.length / t.sr, (b1.t1 ?? (b1.t0 ?? 0) + 4 * T) + 0.2)]; }
  if (start_s != null) return [Math.max(0, start_s), Math.min(t.x.length / t.sr, end_s != null ? end_s : start_s + 4)];
  return [0, t.x.length / t.sr];
}
const playRangeOf = (t, r) => { stopAll(); playSamples(t.x.subarray(Math.round(r[0] * t.sr), Math.round(r[1] * t.sr)), t.sr); };
const playTight = (t, b0, b1 = b0) => { stopAll(); const bars = []; for (let b = b0; b <= b1; b++) bars.push(b); const y = renderPattern(bars.map(b => barCells(t.a, b)), kitSamples(t.a, t.x, t.sr), t.sr, t.a.pulse.bpm, { loops: bars.length === 1 ? 2 : 1 }); playSamples(y, t.sr); return y.length / t.sr; };
const findClass = (t, q) => { q = String(q || '').toLowerCase().trim(); if (!q) return null; const C = t.a.classes; return C.find(k => k.name.toLowerCase() === q) || C.find(k => k.name.toLowerCase().endsWith(' ' + q)) || C.find(k => k.family === q || (q.includes(k.family))) || C.find(k => k.name.toLowerCase().includes(q)) || null; };

// one card per turn: play it all, any bar, or any off hit
function turnCard(t) {
  const played = t.a.bars.filter(b => b.cells.some(c => c !== '.'));
  const offs = (t.a.flags || []).slice(0, 4);
  const styl = t.a.classes.filter(c => c.style && c.style.kind !== 'none').map(c => `${esc(c.name)}: air ${c.style.airN}/${c.style.n} (${c.style.kind === 'texture' ? 'every hit, style' : c.style.kind === 'accent' ? 'fixed spots, style' : 'comes and goes'})`);
  const d = addCard(`<div class="row between"><b>Turn ${t.n}</b><span class="tiny dim mono">${t.a.duration.toFixed(1)} s · ${Math.round(t.a.pulse.bpm)} BPM · ${t.a.hits.length} hits</span></div>
    <div class="chips" style="margin-top:6px"><button class="chip" data-p="all">▶ All</button>${played.slice(0, 16).map(b => `<button class="chip" data-p="bar" data-b="${b.bar}">▶ ${b.bar + 1}</button>`).join('')}</div>
    ${offs.length ? `<div class="chips" style="margin-top:6px">${offs.map((f, i) => `<button class="chip" data-p="off" data-i="${i}">▶ ${esc(t.a.classes[f.cls]?.name || 'hit')} ${fmtT(f.t)}</button>`).join('')}</div>` : ''}
    ${styl.length ? `<div class="tiny dim" style="margin-top:6px">Style read: ${styl.join(' · ')}</div>` : ''}
    <details style="margin-top:6px"><summary class="tiny dim">What the coach was told</summary><pre class="tiny dim" style="white-space:pre-wrap">${esc(t.text)}</pre></details>`);
  d.onclick = (e) => { const b = e.target.closest('[data-p]'); if (!b) return; if (b.dataset.p === 'all') playRangeOf(t, turnRange(t)); if (b.dataset.p === 'bar') playRangeOf(t, turnRange(t, { bar: +b.dataset.b + 1 })); if (b.dataset.p === 'off') { const f = offs[+b.dataset.i]; playRangeOf(t, [Math.max(0, f.t - 0.9), f.t + 0.9]); } };
}
// a clip the coach points at
function clipCard(t, args, r) {
  const b0 = args.bar ? Math.round(args.bar) - 1 : null, b1 = args.to_bar ? Math.round(args.to_bar) - 1 : b0, c = findClass(t, args.sound);
  const where = b0 != null ? `bar ${b0 + 1}${b1 !== b0 ? `-${b1 + 1}` : ''}` : `${fmtT(r[0])}-${fmtT(r[1])}`;
  const d = addCard(`<div class="tiny dim">Coach's clip · turn ${t.n} · ${where}</div><div style="margin:4px 0 8px"><b>${esc(args.label || 'this part')}</b></div>
    <div class="row"><button class="btn sm" data-c="yours">▶ Yours</button>${b0 != null ? '<button class="btn sm" data-c="tight">▶ Tightened</button>' : ''}${c ? `<button class="btn sm" data-c="norm">▶ Your normal ${esc(c.name)}</button><button class="btn sm" data-c="here">▶ ${esc(c.name)} here</button>` : ''}</div>`);
  d.onclick = (e) => {
    const k = e.target.closest('[data-c]')?.dataset.c; if (!k) return;
    if (k === 'yours') playRangeOf(t, r);
    if (k === 'tight') playTight(t, b0, b1);
    if (k === 'norm') { stopAll(); playSamples(hitSample(t.x, t.sr, t.a.hits[c.medoid]), t.sr); }
    if (k === 'here') { const h = t.a.hits.filter(h => h.cls === c.idx && h.t >= r[0] && h.t <= r[1]); stopAll(); h.slice(0, 6).forEach((hh, i) => playSamples(hitSample(t.x, t.sr, hh), t.sr, { at: i * 0.45 })); }
  };
  // keep it with the turn's take so it's there later in Takes
  if (t.takeId) store.get('sessions', t.takeId).then(s => { if (!s) return; (s.clips ||= []).push({ label: args.label, r, bar: b0, to_bar: b1, sound: c?.name || null, at: Date.now() }); return store.put('sessions', s); }).catch(() => {});
}

$('#turn').onclick = async () => {
  if (coachBusy) return;
  if (!coach) return startCoach();
  if (!coach.myTurn) { coach.turnStart(); return; }
  coachBusy = true; $('#cstate').textContent = 'Measuring your turn…';
  await coach.turnEnd(measureTurn);
  coachBusy = false;
};
async function measureTurn(x, sr) {
  {
    if (x.length < sr * 1.5) return '[MEASURED] Turn too short to measure (under 1.5 s).';
    let r; try { r = await analyzeClip(x, sr, kitForAnalysis()); } catch (e) { console.error('turn analysis', e); return ''; }
    if (r.a.empty) return turnText(r.a);
    const t = { n: turnLog.length + 1, a: r.a, crit: r.critique, x, sr, takeId: null };
    t.text = turnText(r.a, r.critique, { styleNotes: styleNotes() }).replace('[MEASURED]', `[MEASURED] Turn ${t.n}.`);
    turnLog.push(t); lastTurn = t;
    // every beat turn is also kept as a take, so it can be opened in Takes (full critique, the coach's clips) later
    if (r.a.hits.length >= 12) { coachTurnNo++; const id = 't' + Date.now().toString(36), s = { id, at: Date.now(), name: `Coach turn ${t.n} · ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`, goal: $('#cgoal').value.trim(), sr, dur: x.length / sr, coach: true };
      t.takeId = id; saveTake(s, r.a, r.critique).then(() => store.put('audio', { id, sr, pcm: store.toPcm(x) })).catch(e => console.error(e)); }
    turnCard(t);
    return t.text;
  }
}
async function startCoach() {
  if (!status?.hasKey) { await coachStatus(); if (!status?.hasKey) return toast('Add a Gemini key first'); }
  coachBusy = true; $('#cstate').textContent = 'Connecting…';
  const brain = await api('brain'); const goal = $('#cgoal').value.trim(); store.prefs.set({ goal });
  const from = state.coachTake; if (from) { const t = { n: turnLog.length + 1, a: from.a, crit: from.crit, x: from.x, sr: from.sr, takeId: from.id || null }; t.text = turnText(from.a, from.crit, { styleNotes: styleNotes() }); turnLog.push(t); lastTurn = t; turnCard(t); }
  const sys = coachSystem({ playbook: brain.text || '', soundIndex: soundIndexText(LIB.sounds), kit: KIT.map(k => `${k.name} (${k.family})`).join(', '), goal, styleNotes: styleNotes(), lastSession: from ? `Turn 1 is their take "${from.name}":\n` + lastTurn.text : '' });
  const m = new Mic();
  coach = new LiveCoach({ getToken: async () => { const j = await api('token', {}); if (!j.ok) throw new Error(j.error); return j.token; }, mic: m, system: sys, onTool: coachTool, log: (s) => console.log(s),
    onEvent: (e) => {
      if (e.type === 'ready') { $('#turnlbl').innerHTML = 'Your<br>turn'; $('#cstate').textContent = 'Tap the circle when you\'re ready to talk or play.'; }
      if (e.type === 'myturn') { $('#turn').classList.toggle('mine', e.on); $('#turnlbl').innerHTML = e.on ? 'Hand to<br>coach' : 'Your<br>turn'; $('#cstate').textContent = e.on ? 'Listening. Talk, play, or both. Tap when done.' : 'Coach is thinking…'; if (!e.on && e.heard) line('you', e.heard); }
      if (e.type === 'speaking') { $('#turn').classList.toggle('coach', e.on); if (e.on) $('#cstate').textContent = 'Coach is talking. Tap to cut in.'; }
      if (e.type === 'saying') { liveCoachLine ||= line('coach', ''); liveCoachLine.textContent = e.text; }
      if (e.type === 'line' || e.type === 'done') { liveCoachLine = null; if (e.type === 'done' && !coach?.myTurn) $('#cstate').textContent = 'Your turn when ready.'; }
      if (e.type === 'tool' && e.name !== 'cite_clip') line('tool', `↳ ${({ play_take: 'playing your take', play_pattern: 'playing a pattern', play_hit: 'playing your sound', show_sound: 'opening a sound', add_drill: 'saving a drill', save_style_note: 'noting your style' })[e.name] || e.name}${e.args?.pattern ? ': ' + e.args.pattern : e.args?.query ? ': ' + e.args.query : e.args?.note ? ': ' + e.args.sound + ' = ' + e.args.note : e.args?.which ? ' (' + e.args.which + ')' : ''}`);
      if (e.type === 'error') { $('#cstate').textContent = '⚠ ' + e.message; }
    } });
  try { await coach.start(); }
  catch (e) { coach = null; coachBusy = false; $('#cstate').textContent = '⚠ ' + e.message; return; }
  coachBusy = false;
  coach.hello(from ? `(The user opened the session from their take "${from.name}" (turn 1). Greet them in one line, ask what style they're going for with it, then give the single most important point with a cite_clip.)` : `(Session start. Goal: ${goal || 'not given'}. Greet them in one short line, ask what style they're going for, and ask them to show you.)`);
  state.coachTake = null;
}
async function coachTool(name, args) {
  const t = getTurn(args.turn);
  if (name === 'cite_clip') {
    if (!t) return { ok: false, error: 'No turn recorded yet.' };
    const r = turnRange(t, args); clipCard(t, args, r);
    if (args.play) { playRangeOf(t, r); await wait(r[1] - r[0]); }
    return { ok: true, shown: `clip "${args.label}" (turn ${t.n}, ${(r[1] - r[0]).toFixed(1)} s) with buttons for their version${args.bar ? ' and the tightened version' : ''}`, played: !!args.play };
  }
  if (name === 'save_style_note') {
    setStyleNote(args.sound, args.note);
    return { ok: true, saved: `${args.sound}: ${args.note}`, effect: 'The app will treat this texture as deliberate from now on (no more "fix" flags for it).' };
  }
  if (name === 'play_take') {
    if (!t) return { ok: false, error: 'No take recorded yet. Ask the user to play first.' };
    const bar = args.bar ? Math.max(0, Math.round(args.bar) - 1) : null;
    if (args.which === 'tightened') { const secs = bar != null ? playTight(t, bar) : playTight(t, 0, Math.min(7, t.a.bars.length - 1)); await wait(secs); return { ok: true, played: `tightened ${bar != null ? 'bar ' + (bar + 1) + ' twice' : 'the first bars'}, using their own typical hits on the grid` }; }
    const r = turnRange(t, { bar: bar != null ? bar + 1 : null }); const r2 = bar != null ? r : [0, Math.min(r[1], 20)];
    playRangeOf(t, r2); await wait(r2[1] - r2[0]); return { ok: true, played: `turn ${t.n} as played, ${(r2[1] - r2[0]).toFixed(1)} s` };
  }
  if (name === 'play_hit') {
    if (!t) return { ok: false, error: 'No take yet.' };
    const c = findClass(t, args.sound) || t.a.classes[0];
    const typ = hitSample(t.x, t.sr, t.a.hits[c.medoid]), w = worstHit(t.a, c.idx), ws = w ? hitSample(t.x, t.sr, w) : null;
    stopAll(); if (args.which === 'worst' && ws) playSamples(ws, t.sr); else { playSamples(typ, t.sr); if (args.which === 'both' && ws) playSamples(ws, t.sr, { at: 0.7 }); }
    await wait(1.4); return { ok: true, played: `${c.name} ${args.which || 'typical'}`, worst_at_s: w?.t };
  }
  if (name === 'play_pattern') { const r = playPatternText(args.pattern, args.bpm, args.loops || 2, t?.a, t?.x, t?.sr); await wait(r.seconds); return { ok: true, played: `${r.bars} bar(s) ×${args.loops || 2} at ${args.bpm} BPM, ${r.seconds} s, built from the user's own sounds where they have them` }; }
  if (name === 'show_sound') {
    const s = findSound(LIB.sounds, args.query); if (!s) return { ok: false, error: 'not in the library', ids: LIB.sounds.slice(0, 40).map(z => z.id) };
    $('#csound').innerHTML = `<div class="card" style="margin:10px 0"><div class="row between"><b>${esc(s.name)} ${s.sbn ? `<span class="badge acc">${esc(s.sbn)}</span>` : ''}</b><button class="btn sm" id="csopen">Open</button></div><div class="small dim">${esc(s.summary || '')}</div></div>`;
    $('#csopen').onclick = () => openSound(s.id);
    const ref = await store.get('refs', s.id); if (ref) playSamples(store.fromPcm(ref.pcm), ref.sr); else (await import('./audio.js')).playSketch(s);
    return { ok: true, shown: s.name, played: ref ? 'their own recorded version' : 'a synthesized sketch (rough, not a real beatboxer)', steps: s.methods?.[0]?.steps?.slice(0, 5) };
  }
  if (name === 'add_drill') { await store.put('notes', { id: 'd' + Date.now(), kind: 'drill', at: Date.now(), title: args.title, steps: args.steps, pattern: args.pattern || '', bpm: args.bpm || 0 }); return { ok: true }; }
  return { ok: false, error: 'unknown tool' };
}
const wait = (s) => new Promise(r => setTimeout(r, Math.min(20, s) * 1000 + 150));
$('#csend').onclick = () => { const v = $('#ctext').value.trim(); if (!v || !coach) return; coach.say(v); line('you', v); $('#ctext').value = ''; };
$('#ctext').onkeydown = (e) => { if (e.key === 'Enter') $('#csend').click(); };
$('#cend').onclick = () => { if (!coach) return; const turns = coach.turns; coach.end(); coach.mic.close(); coach = null; $('#turnlbl').innerHTML = 'Start<br>session'; $('#turn').classList.remove('mine', 'coach'); $('#cstate').textContent = 'Session ended.'; if (turns.length) store.put('notes', { id: 'c' + Date.now(), kind: 'chat', at: Date.now(), turns }); };

// ---------- sounds ----------
let lib = null;
async function openSound(id) { const s = LIB.sounds.find(z => z.id === id); if (!s) return; tab('sound'); await renderSound('#v-sound', s, { back: () => tab('sounds'), getRef: (sid) => store.get('refs', sid), saveRef, hasRef: (sid) => REFS.has(sid) }); }

// ---------- boot ----------
(async () => {
  const [d, t] = await Promise.all([fetch('data/sounds.json').then(r => r.json()).catch(() => null), fetch('data/tips.json').then(r => r.json()).catch(() => null)]);
  if (d?.sounds) LIB = d; TIPS = t?.tips || [];
  KIT = await store.all('kit').catch(() => []); REFS = new Set((await store.all('refs').catch(() => [])).map(r => r.id));
  lib = initLibrary({ data: LIB, tips: TIPS, open: openSound, hasRef: (id) => REFS.has(id) });
  $('#hdr').textContent = `${LIB.sounds.length} sounds · ${KIT.length} in kit`;
  liveIdle(); freqOverlay($('#flabels'));
  micPref.id = store.prefs.get().micId || ''; fillMics();
  // dev hook for tests: window.__bl.newTake(x, sr)
  window.__bl = { newTake, analyzeClip, openStoredTake, playPatternText, state, measureTurn, coachTool, turnLog };
})();
