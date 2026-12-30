// Beatbox Lab: what a measured difference most likely means in the mouth, and what to change.
// These are the instant notes (no AI, no internet). The AI coach gets the same numbers and can go deeper.
// Rules come from research/coach-playbook.md and the articulation notes in data/sounds.json.

export function posName(p) {
  const beat = Math.floor(p / 4) + 1, s = p % 4;
  return s === 0 ? `beat ${beat}` : s === 2 ? `the "and" of ${beat}` : s === 1 ? `the "e" of ${beat}` : `the "a" of ${beat}`;
}
export const fmtT = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${String(Math.floor((t % 1) * 10))}`;

const WHY = {
  kick: {
    brightUp: 'more hiss than punch. Air is leaking through the lips before the release, or the lips are buzzing',
    brightDown: 'the click at the front is missing, so it reads as a thud. Release the lips sharper',
    levelDown: 'less pressure built up behind the lips. Seal fully and let the pressure build for a split second',
    levelUp: 'pushed harder than usual. Fine as an accent, a problem if you didn\'t mean it',
    lengthUp: 'the tail rings on. Cut the air right after the pop (close the throat or stop the push)',
    lengthDown: 'choked short. Let the release finish before the next sound',
    pitch: 'the larynx or tongue moved. Keep the throat shape fixed between kicks',
  },
  snare: {
    brightUp: 'more air or tighter lips/tongue than usual, which makes it thin and spitty',
    brightDown: 'lips or tongue looser, or less air, so it lost its crack',
    levelDown: 'less air behind the closure. Usually breath running low or the sound getting lazy at speed',
    levelUp: 'a harder push than your normal snare',
    lengthUp: 'the hiss hangs on. Stop the air sooner so the snare cuts off clean',
    lengthDown: 'cut short, usually because the next sound is rushing in',
    pitch: 'the pitch of the snare body moved. Keep the tongue in the same spot',
  },
  hihat: {
    brightUp: 'teeth gap or tongue placement moved forward. Keep the tongue tip in one spot behind the teeth',
    brightDown: 'the tongue is dragging off the ridge. Snap the "t" off faster',
    levelDown: 'too soft to cut through. Hats stay quiet, but this one disappeared',
    levelUp: 'louder than your other hats. Keep hats under the kick and snare',
    lengthUp: 'the hat is turning into an open "ts". Close it off faster unless you meant an open hat',
    lengthDown: 'clipped. Fine at high speed, but check it still reads',
    pitch: 'the tongue position moved',
  },
  bass: {
    brightUp: 'the bass got buzzier/thinner: more lip or false-fold rasp than usual',
    brightDown: 'lost its edge. Keep the same lip/throat tension through the note',
    levelDown: 'running out of air. Breathe earlier in the phrase',
    levelUp: 'louder than your usual bass',
    lengthUp: 'held longer than usual',
    lengthDown: 'cut short, often because a breath was snatched',
    pitch: 'the note drifted. Hold the larynx still and keep steady air support from the belly',
  },
};
WHY.cymbal = WHY.hihat; WHY.tom = WHY.kick; WHY.click = { ...WHY.snare, brightUp: 'the tongue release point moved forward', brightDown: 'the release point moved back or the seal was weak', lengthUp: 'the click is smearing; release in one snap' };
WHY.roll = WHY.bass; WHY.vocal = WHY.bass; WHY.effect = WHY.snare; WHY.scratch = WHY.snare; WHY.breath = WHY.snare;

export function noteFor(f, cls = {}) {
  const fam = cls.family || 'snare', W = WHY[fam] || WHY.snare, where = `${cls.name || 'sound'} on ${posName(f.pos)} of bar ${f.bar + 1} (${fmtT(f.t)})`;
  const bits = [];
  if (f.out.includes('timing')) bits.push(`${Math.abs(f.ms)} ms ${f.ms > 0 ? 'late (dragging)' : 'early (rushing)'}`);
  if (f.out.includes('bright')) bits.push(`${f.brightPct > 0 ? '+' : ''}${f.brightPct}% brightness: ${f.brightPct > 0 ? W.brightUp : W.brightDown}`);
  if (f.out.includes('level')) bits.push(`${f.levelDb > 0 ? '+' : ''}${f.levelDb} dB: ${f.levelDb > 0 ? W.levelUp : W.levelDown}`);
  if (f.out.includes('length')) bits.push(`${f.lengthPct > 0 ? '+' : ''}${f.lengthPct}% length: ${f.lengthPct > 0 ? W.lengthUp : W.lengthDown}`);
  if (f.out.includes('pitch')) bits.push(`${f.cents > 0 ? '+' : ''}${f.cents} cents: ${W.pitch}`);
  return `${where}: ${bits.join('; ')}.`;
}

// The numbers as plain text, for the AI coach (live turns and the "coach's ear" critique).
export function measuredText(a, crit) {
  if (!a || a.empty) return 'No clear beatboxing found in this turn (fewer than 4 hits).';
  const C = a.classes, L = [];
  L.push(`Length ${a.duration.toFixed(1)} s, ${a.hits.length} hits, tempo ${a.pulse.bpm} BPM (start ${a.pulse.startBpm}, end ${a.pulse.endBpm}).`);
  L.push(`Timing vs their own pulse: median miss ${a.timing.medAbsMs} ms, 90% within ${a.timing.p90Ms} ms.`);
  L.push('Sounds: ' + C.map(c => { const r = a.consistency.find(r => r.cls === c.idx); return `${c.name}${c.confirmed ? '' : ` (looks like a ${c.family})`} ×${c.n}, ~${c.centroid} Hz bright${c.hz ? `, pitch ${c.hz.toFixed(0)} Hz` : ''}${r ? `, ${r.score}% consistent (±${r.levelSpreadDb} dB, ±${r.brightSpreadPct}% bright)` : ''}`; }).join('; ') + '.');
  if (a.patterns?.length) L.push('Most played bars (16 steps): ' + a.patterns.slice(0, 2).map(p => `"${p.key}" ×${p.n}`).join(', '));
  const fl = (a.flags || []).slice(0, 6); if (fl.length) L.push('Flagged hits: ' + fl.map(f => f.note).join(' '));
  if (crit?.fixes?.length) L.push('App\'s top fixes: ' + crit.fixes.slice(0, 3).map(f => `${f.title} (${f.evidence})`).join(' | '));
  return L.join('\n');
}

// One live-coach turn, written so a model that can't measure can still "see" the beat: every bar in notation.
export function turnText(a, crit, { maxBars = 12, styleNotes = {} } = {}) {
  if (!a || a.empty) return `[MEASURED] No beat found in this turn (${a?.hits?.length ?? 0} hits). If they played, it was too quiet or too far from the mic, or the turn was talking only.`;
  const C = a.classes, L = ['[MEASURED] What the app measured in this turn (exact; trust it over your ear for which sounds were played and where):'];
  L.push(`${a.duration.toFixed(1)} s, ${a.hits.length} hits, about ${Math.round(a.pulse.bpm)} BPM${a.pulse.range > 3 ? ` (drifted ${a.pulse.startBpm} → ${a.pulse.endBpm})` : ''}. Timing: typical miss ${a.timing.medAbsMs} ms against their own pulse.`);
  L.push('Sounds found: ' + C.map(c => { const r = a.consistency.find(r => r.cls === c.idx); return `${c.symbol} = ${c.name}${c.confirmed ? ` (${c.family})` : ` (sounds like a ${c.family})`} ×${c.n}${r ? `, ${r.score}% consistent` : ''}`; }).join('; ') + '.');
  const played = a.bars.filter(b => b.cells.some(x => x !== '.'));
  const styl = C.filter(c => c.style && c.style.kind !== 'none').map(c => { const st = c.style, note = styleNotes[(c.name || '').toLowerCase()];
    return `${c.name}: air after the hit on ${st.airN}/${st.n} → ${st.kind === 'texture' ? 'on nearly every hit: consistent, part of the sound (style)' : st.kind === 'accent' ? `only on ${st.airSpots.map(posName).join(', ')}: deliberate accent pattern (style)` : 'comes and goes at no fixed spot: could be loose control OR an unfinished style choice (ask, do not assume)'}${note ? ` [user says: "${note}"]` : ''}`; });
  if (styl.length) L.push('Style read (air/breath after hits): ' + styl.join('; ') + '.');
  L.push(`The beat, 16 steps per bar (. = rest, beats on steps 1, 5, 9, 13${a.bars.some(b => b.key.includes('~')) ? '; ~ after a sound = air/breath after that hit' : ''}):`);
  played.slice(0, maxBars).forEach(b => L.push(`bar ${b.bar + 1}: ${b.cells.slice(0, 8).join(' ')} | ${b.cells.slice(8).join(' ')}`));
  if (played.length > maxBars) L.push(`(${played.length - maxBars} more bars; most played: "${a.patterns[0]?.key}" ×${a.patterns[0]?.n})`);
  if (a.timing.offGrid > 3) L.push(`${a.timing.offGrid} hits fall between the 16ths (triplets, flams, rolls or talking).`);
  const fl = (a.flags || []).slice(0, 4); if (fl.length) L.push('Off hits: ' + fl.map(f => f.note).join(' '));
  if (crit?.fixes?.length) L.push('Biggest pattern-level issue: ' + crit.fixes[0].title + ' (' + crit.fixes[0].evidence + ')');
  return L.join('\n');
}

// The debrief: a few fixes that matter most, each with evidence and a drill. Patterns beat one-offs.
export function buildCritique(a, styleNotes = {}) {
  const C = a.classes, fixes = [], wins = [];
  const nm = (i) => C[i]?.name || 'sound';
  // 1) a sound that changes depending on where it falls in the bar
  a.consistency.forEach(r => {
    const c = C[r.cls]; if (!r.byPos || r.byPos.length < 2) return;
    const lo = r.byPos.reduce((m, p) => p.level < m.level ? p : m), hi = r.byPos.reduce((m, p) => p.level > m.level ? p : m);
    if (hi.level - lo.level >= 2.5) fixes.push({ kind: 'position', weight: (hi.level - lo.level) * Math.min(lo.n, hi.n), cls: r.cls,
      title: `${c.name} drops on ${posName(lo.pos)}`, evidence: `${(hi.level - lo.level).toFixed(1)} dB quieter on ${posName(lo.pos)} (${lo.n} hits) than on ${posName(hi.pos)} (${hi.n} hits).`,
      fix: `That spot usually comes right after a breath or a fast run. Set up the ${c.family === 'snare' ? 'closure' : 'sound'} a 16th early and give it the same push as ${posName(hi.pos)}.`,
      drill: `Loop one bar at 70% speed, ${posName(lo.pos)} accented, 8 times clean, then back to tempo.`, pos: lo.pos });
    const bLo = r.byPos.reduce((m, p) => p.brightPct < m.brightPct ? p : m), bHi = r.byPos.reduce((m, p) => p.brightPct > m.brightPct ? p : m);
    if (bHi.brightPct - bLo.brightPct >= 18) fixes.push({ kind: 'position', weight: (bHi.brightPct - bLo.brightPct) / 8 * Math.min(bLo.n, bHi.n), cls: r.cls,
      title: `${c.name} changes color on ${posName(bLo.pos)}`, evidence: `${Math.round(bHi.brightPct - bLo.brightPct)}% duller on ${posName(bLo.pos)} than on ${posName(bHi.pos)}.`,
      fix: `Something before ${posName(bLo.pos)} moves your tongue or lips out of position. Reset the shape on the 16th before it.`,
      drill: `Play just the two sounds before it plus this one, slowly, until all ${c.name}s sound the same.`, pos: bLo.pos });
  });
  // 2) a sound that's loose overall
  a.consistency.forEach(r => {
    const c = C[r.cls];
    if (r.score < 70 && r.n >= 6) fixes.push({ kind: 'loose', weight: (100 - r.score) / 6 * Math.log2(r.n), cls: r.cls, title: `${c.name} isn't locked in`,
      evidence: `${100 - r.score}% of ${r.n} hits drift from your normal (brightness ±${r.brightSpreadPct}%, level ±${r.levelSpreadDb} dB${r.pitchSpreadCents ? `, pitch ±${r.pitchSpreadCents} cents` : ''}).`,
      fix: `Isolate it. Find the one you like most (the target below is your most typical one), then make 16 in a row that match it.`, drill: `16 × ${c.name} on quarter notes with a click, then 8ths, then inside the pattern.` });
    else if (r.score >= 90 && r.n >= 8) wins.push(`${c.name}: ${r.score}% of ${r.n} hits match (±${r.levelSpreadDb} dB).`);
    if (r.drift.level <= -3 && r.n >= 8) fixes.push({ kind: 'fatigue', weight: -r.drift.level * 1.5, cls: r.cls, title: `${c.name} fades as the round goes on`,
      evidence: `${r.drift.level} dB from the first quarter of the take to the last.`, fix: `Usually breath or tired lips. Plan inward sounds (inward K, inward bass) as breath points and keep the kick from the same lip spot.`,
      drill: `Run the full routine length at 85% volume and watch this number; the goal is under 1.5 dB.` });
  });
  // 3) timing
  const T = a.timing;
  T.byClass.forEach(r => { if (Math.abs(r.meanMs) >= 12 && r.n >= 6) fixes.push({ kind: 'timing', weight: Math.abs(r.meanMs) / 4 * Math.log2(r.n), cls: r.cls, title: `${nm(r.cls)} sits ${r.meanMs > 0 ? 'behind' : 'ahead of'} the beat`,
    evidence: `Average ${Math.abs(r.meanMs)} ms ${r.meanMs > 0 ? 'late' : 'early'} over ${r.n} hits.`, fix: r.meanMs > 0 ? `If it's not a deliberate lay-back, start the ${nm(r.cls)} shape sooner: the setup is costing you time.` : `You're rushing into it. Let the sound before it finish.`,
    drill: `Metronome on 2 and 4 at ${Math.round(a.pulse.bpm)} BPM, play only this sound on its spots, record, check it lands within 10 ms.` }); });
  T.byPos.forEach(r => { if (Math.abs(r.meanMs) >= 15 && r.n >= 6) fixes.push({ kind: 'timing', weight: Math.abs(r.meanMs) / 5 * Math.log2(r.n), title: `${posName(r.pos)} is ${r.meanMs > 0 ? 'late' : 'early'}`,
    evidence: `Everything on ${posName(r.pos)} lands ${Math.abs(r.meanMs)} ms ${r.meanMs > 0 ? 'late' : 'early'} on average (${r.n} hits).`, fix: `Look at what comes right before it in the pattern; that transition is the slow one.`, drill: `Loop the two 16ths before ${posName(r.pos)} plus that note, slow to fast.`, pos: r.pos }); });
  if (a.pulse.range > 4) fixes.push({ kind: 'tempo', weight: a.pulse.range * 0.8, title: a.pulse.endBpm > a.pulse.startBpm ? 'You sped up' : 'You slowed down',
    evidence: `${a.pulse.startBpm} → ${a.pulse.endBpm} BPM, a ${a.pulse.range} BPM swing over the take.`, fix: `Battles are judged with the crowd hyped; speeding up is the usual sign of nerves. Feel the kick, not the hats.`, drill: `Same routine with a click on 2 and 4 only, then with no click, compare the tempo line.` });
  if (T.medAbsMs <= 9 && T.n > 30) wins.push(`Timing: half your hits land within ${T.medAbsMs} ms of your own pulse.`);
  if (a.pulse.range <= 2 && a.duration > 25) wins.push(`Tempo held steady (${a.pulse.startBpm} → ${a.pulse.endBpm} BPM).`);
  // 3b) air/breath on a sound: style or sloppiness? Only air at no fixed spot is raised, and as a question, not a verdict.
  C.forEach(c => {
    const st = c.style; if (!st || st.kind === 'none') return;
    const note = styleNotes[(c.name || '').toLowerCase()], pct = Math.round(st.share * 100);
    if (st.kind === 'texture') wins.push(`${c.name}: air after the hit on ${st.airN} of ${st.n} hits. Consistent, so it reads as part of the sound${note ? ` (you marked it: "${note}")` : ''}.`);
    else if (st.kind === 'accent') wins.push(`${c.name}: air only on ${st.airSpots.map(posName).join(', ')}, clean everywhere else. A clear accent pattern.`);
    else fixes.push({ kind: 'style', weight: 6 + Math.abs(0.5 - st.share) * -4, cls: c.idx,
      title: note ? `${c.name}: your air comes and goes` : `${c.name}: air on some hits, not others`,
      evidence: `Air after the hit on ${st.airN} of ${st.n} hits (${pct}%), at no fixed spot in the bar.${note ? ` You marked it as style ("${note}").` : ''}`,
      fix: note ? 'Keep the air, but make it a decision: on every hit, or only on fixed spots (say every snare on 4). Random air reads as sloppy to judges.'
        : 'If the air is your style, put it on every hit or on fixed spots, and mark it as style (tap the sound) so the coach stops treating it as a mistake. If it is not on purpose, stop the air right after the hit.',
      drill: `8 bars with air on every ${c.name}, then 8 with none, then air only on beat 4. Pick the one you want.` });
  });
  // 4) single hits that fell apart badly (worth a look even if they're one-offs)
  a.flags.filter(f => f.sev >= 1.8).slice(0, 3).forEach(f => {
    const c = C[f.cls] || {};
    fixes.push({ kind: 'spot', weight: f.sev * 1.2, cls: f.cls, pos: f.pos, bar: f.bar, title: `One ${c.name || 'sound'} at ${fmtT(f.t)} broke`, evidence: f.note,
      fix: 'Play it back next to your normal one. If you hear it too, loop that bar until it matches.', drill: `Loop bar ${f.bar + 1} at 80% speed, then full speed, 4 clean in a row.`, example: f });
  });
  fixes.sort((x, y) => y.weight - x.weight);
  // keep the strongest of each kind+sound so one problem doesn't fill the list
  const seen = new Set(), top = [];
  for (const f of fixes) { const k = f.kind === "spot" ? "spot:" + f.bar : f.kind + ":" + (f.cls ?? f.pos); if (seen.has(k)) continue; seen.add(k); top.push(f); if (top.length >= 5) break; }
  // attach the worst real example of each fix as a drill snippet
  top.forEach(f => {
    const ex = a.flags.find(fl => (f.cls == null || fl.cls === f.cls) && (f.pos == null || fl.pos === f.pos) && (f.kind !== 'timing' || fl.out.includes('timing')));
    if (ex) { f.example = ex; f.bar = ex.bar; }
  });
  const caution = [];
  if (a.duration < 30) caution.push('Short take: fewer than 30 s means each number rests on a handful of hits. Treat these as hints.');
  if (a.classes.some(c => !c.confirmed)) caution.push('Some sounds are still guesses. Name them (tap a sound) so the app can track them across sessions.');
  caution.push('Mic distance changes level and brightness too. Keep the mic in the same spot, or level flags may be the mic, not you.');
  return { fixes: top, wins, caution };
}
