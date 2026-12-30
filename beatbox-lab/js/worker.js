// Beatbox Lab: heavy analysis off the main thread so the screen stays smooth (a 6-minute take is ~70k frames).
//   { mode: 'analyze', x, sr, kit } -> { a, critique }      { mode: 'spec', x, sr } -> { spec }
import { analyze } from './analyze.js';
import { spectrogram } from './dsp.js';
import { buildCritique } from './coach-rules.js';
self.onmessage = (e) => {
  const { id, mode = 'analyze', x, sr, kit, sensitivity, styleNotes = {} } = e.data;
  try {
    if (mode === 'spec') {
      const spec = spectrogram(x, sr, { onProgress: (p) => self.postMessage({ id, progress: p, label: 'Drawing the take' }) });
      return self.postMessage({ id, done: true, spec }, [spec.data.buffer, spec.rmsDb.buffer, spec.flux.buffer]);
    }
    const a = analyze(x, sr, { kit, sensitivity, onProgress: (p, label) => self.postMessage({ id, progress: p, label }) });
    const critique = a.empty ? null : buildCritique(a, styleNotes);
    self.postMessage({ id, done: true, a, critique }, [a.spec.data.buffer, a.spec.rmsDb.buffer, a.spec.flux.buffer]);
  } catch (err) { self.postMessage({ id, error: err.message + '\n' + err.stack }); }
};
