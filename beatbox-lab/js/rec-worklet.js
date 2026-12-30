// Beatbox Lab: full-quality recorder on the audio thread. Posts the mic at the device rate (usually 48 kHz),
// untouched, in ~85 ms blocks. Hi-hats live up at 8-16 kHz, so nothing here is downsampled.
class RecFull extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(4096); this.o = 0; this.on = false; this.port.onmessage = (e) => { this.on = !!e.data.on; if (!this.on && this.o) { this.port.postMessage(this.buf.slice(0, this.o)); this.o = 0; } }; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch || !this.on) return true;
    for (let i = 0; i < ch.length; i++) { this.buf[this.o++] = ch[i]; if (this.o === this.buf.length) { this.port.postMessage(this.buf.slice(0)); this.o = 0; } }
    return true;
  }
}
registerProcessor('rec-full', RecFull);
