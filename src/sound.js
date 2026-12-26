// Real CC0 recordings (audio/CREDITS.md): a propeller plane and winter wind. The engine follows your speed and roll.
import engine from '../audio/engine.mp3'; import wind from '../audio/wind.mp3';
export class Sound {
  constructor() { this.muted = false; }
  async start() {
    if (this.c) { if (this.c.state === 'suspended') this.c.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A(); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .9; const k = this.k = c.createDynamicsCompressor(); k.threshold.value = -14; k.ratio.value = 5; this.out.connect(k); k.connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    const dec = u => c.decodeAudioData(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)), [e, w] = await Promise.all([engine, wind].map(dec));
    const loop = b => { const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 9000; s.buffer = b; s.loop = true; s.loopStart = .05; s.loopEnd = b.duration - .05; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.out); s.start(); return { s, g, f }; };
    this.e = loop(e); this.w = loop(w);
  }
  update({ v, roll, wall, dead }) { if (!this.e) return; const n = this.c.currentTime; this.e.g.gain.setTargetAtTime(dead ? 0 : .62 + .1 * wall, n, dead ? .05 : .2); this.e.s.playbackRate.setTargetAtTime(.86 + .14 * v + .10 * roll, n, .12); this.w.g.gain.setTargetAtTime(.22 + .14 * roll + (wall ? 0 : .1), n, .2); this.e.f.frequency.setTargetAtTime(wall ? 9000 : 4200, n, .4); }
  burst(f0, f1, len, vol, type = 'bandpass') { if (!this.c || !this.noise) return; const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), n = c.currentTime; s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = .8; f.frequency.setValueAtTime(f0, n); f.frequency.exponentialRampToValueAtTime(f1, n + len); g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(vol, n + (type === 'lowpass' ? .008 : len * .3)); g.gain.exponentialRampToValueAtTime(.0001, n + len); s.connect(f); f.connect(g); g.connect(this.out); s.start(); s.stop(n + len); }
  whoosh() { this.burst(300, 1800, .55, .6); }
  crash() { this.burst(2600, 60, 1.3, 1.2, 'lowpass'); }
  toggle() { this.muted = !this.muted; if (this.out) this.out.gain.setTargetAtTime(this.muted ? 0 : .9, this.c.currentTime, .05); }
  stream() { if (!this.c) return null; if (!this.d) { this.d = this.c.createMediaStreamDestination(); this.k.connect(this.d); } return this.d.stream; }
}
