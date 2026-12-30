// Beatbox Lab: the live coach (Gemini Live). You tap to take your turn, talk and/or beatbox, tap again to hand over.
// Why tap instead of automatic turn-taking: a voice model hears a beat as "someone talking" and would cut in mid-pattern.
// While it's your turn the app records at full quality and measures the take; when you hand over, the coach gets
// the audio (it hears it) AND the app's numbers (it can't measure 8 ms by ear). It demonstrates with your own sounds
// through tools, because a speaking voice can't beatbox properly.
import { LiveSession } from '../core/live.js';
import { toBase64Pcm16 } from '../core/audio.js';
import { Downsampler16k } from './audio.js';

export const COACH_TOOLS = [
  { name: 'play_take', description: 'Play back the user\'s last turn. which="as_played" plays it exactly; "tightened" rebuilds it from their own most typical hits placed exactly on the beat (what it should sound like). Optional bar (1-based) plays just that bar; optional turn (1-based) picks an earlier turn.', parameters: { type: 'OBJECT', properties: { which: { type: 'STRING', enum: ['as_played', 'tightened'] }, bar: { type: 'NUMBER' }, turn: { type: 'NUMBER' } }, required: ['which'] } },
  { name: 'play_pattern', description: 'Play a beat built from the user\'s own recorded sounds (or sketches if they have none). Pattern: 16 steps per bar in beatbox notation separated by spaces, bars separated by |, "." is a rest. Symbols: B kick, K snare, t hi-hat, ts open hat, b~ bass, c click, o tom, r roll, fx effect, or a sound letter like A/B/C from the take. Example: "B . t . K . t . B B t . K . t ."', parameters: { type: 'OBJECT', properties: { pattern: { type: 'STRING' }, bpm: { type: 'NUMBER' }, loops: { type: 'NUMBER' } }, required: ['pattern', 'bpm'] } },
  { name: 'play_hit', description: 'Play one of the user\'s sounds from their last take: which="typical" (their normal version) or "worst" (the one most different from normal), or "both" (normal then worst).', parameters: { type: 'OBJECT', properties: { sound: { type: 'STRING', description: 'name or letter of the sound, e.g. "Sound B" or "snare"' }, which: { type: 'STRING', enum: ['typical', 'worst', 'both'] }, turn: { type: 'NUMBER' } }, required: ['sound'] } },
  { name: 'cite_clip', description: 'Put a playable clip of the exact part of their routine you are talking about on their screen (their recording, and the same bars tightened, and their normal vs this version of a sound). CALL THIS EVERY TIME you critique or praise a specific spot, before you talk about it, so they can hear and compare it themselves. Give bar numbers from [MEASURED] (bar, or bar to to_bar) or seconds (start_s, end_s).', parameters: { type: 'OBJECT', properties: { label: { type: 'STRING', description: 'your point in under 10 words, e.g. "snare on 4 loses its crack"' }, turn: { type: 'NUMBER' }, bar: { type: 'NUMBER' }, to_bar: { type: 'NUMBER' }, start_s: { type: 'NUMBER' }, end_s: { type: 'NUMBER' }, sound: { type: 'STRING', description: 'the sound this is about, if any' }, play: { type: 'BOOLEAN', description: 'also play it now' } }, required: ['label'] } },
  { name: 'save_style_note', description: 'Remember that a texture on one of their sounds is deliberate style (e.g. air after the snare, a rasp on the bass), so neither you nor the app treats it as a mistake again. Call it when the user tells you something is on purpose.', parameters: { type: 'OBJECT', properties: { sound: { type: 'STRING', description: 'the sound name as in [MEASURED], e.g. "Sound B" or "Inward K"' }, note: { type: 'STRING', description: 'what is deliberate, in their words' } }, required: ['sound', 'note'] } },
  { name: 'show_sound', description: 'Open a sound from the library on the user\'s screen (mouth diagram, steps, sketch) and play its sample. Use for teaching a new sound or a different way to make one.', parameters: { type: 'OBJECT', properties: { query: { type: 'STRING', description: 'sound id, name or notation, e.g. "inward k snare"' } }, required: ['query'] } },
  { name: 'add_drill', description: 'Save a drill to the user\'s list so they can do it after the chat.', parameters: { type: 'OBJECT', properties: { title: { type: 'STRING' }, steps: { type: 'STRING' }, pattern: { type: 'STRING' }, bpm: { type: 'NUMBER' } }, required: ['title', 'steps'] } },
];

export function coachSystem({ playbook = '', soundIndex = '', kit = '', goal = '', lastSession = '', styleNotes = {} }) {
  return `You are the user's beatbox coach. The user competes in battles at the Grand Beatbox Battle level. Talk like a top coach in their corner: direct, specific, short. No beginner talk, no hype, no filler praise.

How this session works:
- The user taps to take a turn. In a turn they may talk, beatbox, or both. They tap again to hand it to you.
- After each turn you get a block starting "[MEASURED]": the app's exact read of any beatboxing in that turn, measured from the full-quality recording. It lists the sounds it found, every bar in 16-step beatbox notation, tempo, timing in milliseconds, consistency, and off hits.
- Your own hearing of beatbox through this audio link is unreliable: kicks and basses can sound like clicks, and hi-hats get blurred. For WHICH sounds were played and WHERE in the bar, always go by [MEASURED], not your ear. Never tell the user a sound was missing if [MEASURED] shows it. Use your ear for character, groove, musicality and what they're going for.
- Read the bars before you answer. Name the pattern back to them in plain words (e.g. "kick on 1 and the and of 2, snare on 2 and 4, 8th-note hats") so they know you heard it right, then coach.
- Sound names like "Sound A" are the app's groups; "sounds like a kick" is a guess from the spectrum. If a guess looks wrong for what they said they played, trust what they said.
- If [MEASURED] says no beat was found, say so and ask them to play again closer to the mic. Don't guess.
- Clips: whenever you point at a spot in their routine (good or bad), call cite_clip first with the bar(s) and a short label, so they get a button to hear exactly that part and compare it with the tightened version. One clip per point. Refer to it as "the clip" when you talk.
- Style is theirs. Air or breath after a hit, rasp, buzz, a smeared snare, a loose tail: these can be deliberate texture. Read the "Style read" line in [MEASURED] and their style notes before you judge a sound's texture:
  - consistent (on nearly every hit, or only on fixed spots) = treat it as style. Coach how well it's placed and how consistent it is. Never tell them to clean it up.
  - comes and goes at no fixed spot = ASK once whether it's on purpose before giving any fix. If they say it's style, call save_style_note, then coach consistency (put it on every hit or on chosen spots), not removal.
  - only coach a "cleaner" sound when they say they want clean, or when the texture costs them (masks the next hit, kills the timing).
- What they're going for beats your taste. If you don't know the style they want, ask.
- If a turn has talking, answer that first. Ask what they're going for if you don't know yet.
- Speak in 1-4 short sentences per reply unless they ask for more. Name the exact spot ("the snare on 4 in bar 3"), the likely cause in the mouth (lips, tongue tip, tongue body, soft palate, larynx, airflow), and one change to try.
- Never try to beatbox with your voice. To show how something should sound, CALL A TOOL: play_take (their take tightened, or one bar), play_hit (their normal vs worst version of a sound), play_pattern (a beat made from their own sounds), show_sound (open a library sound with diagram and sample). Say what to listen for before you play it.
- End most replies with what to try next, then let them take the turn.
- Battle judging cares about musicality, technicality, originality, and stage control. Connect advice to that when it helps.

The user's goal today: ${goal || '(ask them)'}
${lastSession ? `\nTheir last analyzed take:\n${lastSession}\n` : ''}
${kit ? `\nTheir named sounds:\n${kit}\n` : ''}${Object.keys(styleNotes).length ? `\nTheir style notes (deliberate; never "fix" these):\n${Object.entries(styleNotes).map(([k, v]) => `- ${k}: ${v}`).join('\n')}\n` : ''}
Coaching rules and judging notes:
${playbook.slice(0, 9000)}

Sound library (id | name | notation | family) for show_sound:
${soundIndex.slice(0, 7000)}`;
}

export class LiveCoach {
  constructor({ getToken, mic, system, voice = 'Charon', onEvent = () => {}, onTool = async () => ({ ok: true }), log = () => {} }) {
    Object.assign(this, { getToken, mic, system, voice, onEvent, onTool, log });
    this.myTurn = false; this.turns = []; this.inBuf = ''; this.outBuf = '';
  }
  async start() {
    await this.mic.open();
    this.player = this.mic.io.player('coach', 24000);
    this.s = new LiveSession({ name: 'coach', getToken: this.getToken, voice: this.voice, system: this.system, tools: COACH_TOOLS, vad: { disabled: true }, verbatim: false, temperature: 0.8, compress: { trigger: 20000, target: 10000 }, log: this.log });
    this.s.on('audio', (b) => { if (!this.myTurn) { this.player.push(b); this.onEvent({ type: 'speaking', on: true }); } });
    this.s.on('inText', (t) => { this.inBuf += t; this.onEvent({ type: 'heard', text: this.inBuf }); });
    this.s.on('outText', (t) => { this.outBuf += t; this.onEvent({ type: 'saying', text: this.outBuf }); });
    this.s.on('turnComplete', () => { if (this.outBuf.trim()) { this.turns.push({ who: 'coach', text: this.outBuf.trim(), at: Date.now() }); this.onEvent({ type: 'line', who: 'coach', text: this.outBuf.trim() }); } this.outBuf = ''; this.onEvent({ type: 'done' }); });
    this.s.on('interrupted', () => this.player.stop());
    this.s.on('toolCall', async (fc) => {
      this.onEvent({ type: 'tool', name: fc.name, args: fc.args });
      let res; try { res = await this.onTool(fc.name, fc.args || {}); } catch (e) { res = { ok: false, error: e.message }; }
      this.s.toolResponse(fc.id, fc.name, res);
    });
    this.s.on('error', (e) => this.onEvent({ type: 'error', message: e.message }));
    this.player.onIdle = () => this.onEvent({ type: 'speaking', on: false });
    // the coach hears the full-quality recording, filtered properly down to the 16 kHz the Live API takes. Only during your
    // turn: between turns nothing is sent (Google bills silence as audio and keeps it in the context every later turn pays for).
    // compress above caps that context (the system prompt is ~5k tokens, so the target leaves room for several recent turns).
    // Never send audioStreamEnd: after it a Live session stops hearing audio for good (Ringside, 2026-12-01).
    this.mic.io.onFrame = null;
    this.mic.onChunk = (c) => { if (!this.myTurn) return; const y = this.ds.push(c); if (y.length) this.s.sendAudio(toBase64Pcm16(y)); };
    await this.s.connect();
    this.onEvent({ type: 'ready' });
  }
  // the coach opens with a short question (or reacts to the goal)
  hello(text) { this.s.sendText(text, true); }
  turnStart() {
    this.player.stop(); this.myTurn = true; this.inBuf = '';
    this.s.send({ realtimeInput: { activityStart: {} } });
    this.ds = new Downsampler16k(this.mic.sr); this.mic.start(); this.onEvent({ type: 'myturn', on: true });
  }
  // measure(x, sr) -> Promise<string> (the [MEASURED] line, or '')
  async turnEnd(measure) {
    if (!this.myTurn) return;
    const x = await this.mic.stop(); const sr = this.mic.sr;
    this.myTurn = false;
    let line = ''; try { line = measure ? await measure(x, sr) : ''; } catch (e) { line = ''; }
    if (line) this.s.send({ realtimeInput: { text: line } });
    this.s.send({ realtimeInput: { activityEnd: {} } });
    const heard = this.inBuf.trim(); if (heard) this.turns.push({ who: 'you', text: heard, at: Date.now() });
    if (line) this.turns.push({ who: 'app', text: line, at: Date.now() });
    this.onEvent({ type: 'myturn', on: false, x, sr, heard, measured: line });
    return { x, sr };
  }
  say(text) { this.player.stop(); this.turns.push({ who: 'you', text, at: Date.now() }); this.s.sendText(text, true); }
  end() { try { this.s?.close(); } catch {} this.player?.stop(); this.mic.onChunk = null; }
}
