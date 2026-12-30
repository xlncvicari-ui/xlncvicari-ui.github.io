// Voice core: microphone capture worklet. Runs on the audio thread, turns whatever rate the phone records at
// (usually 48 kHz) into 16 kHz mono and posts 20 ms chunks (320 samples, Float32) to the page.
class Capture16k extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;  // e.g. 3 at 48 kHz, 2.75625 at 44.1 kHz
    this.acc = 0; this.sum = 0; this.n = 0;
    this.out = new Float32Array(320); this.o = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    // box-filter decimation: average the input samples that fall into each 16 kHz output sample (cheap low-pass)
    for (let i = 0; i < ch.length; i++) {
      this.sum += ch[i]; this.n++; this.acc += 1;
      if (this.acc >= this.ratio) {
        this.acc -= this.ratio;
        this.out[this.o++] = this.sum / this.n; this.sum = 0; this.n = 0;
        if (this.o === 320) { this.port.postMessage(this.out.slice(0)); this.o = 0; }
      }
    }
    return true;
  }
}
registerProcessor('capture-16k', Capture16k);
