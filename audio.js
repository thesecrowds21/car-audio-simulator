"use strict";

class CarAudioPlayer {
  static bpm = 92;
  static beat = 60 / CarAudioPlayer.bpm;
  static demoLength = CarAudioPlayer.beat * 32;

  constructor() {
    this.context = null;
    this.demo = null;
    this.buffer = null;
    this.source = null;
    this.offset = 0;
    this.startedAt = 0;
    this.loop = true;
    this.volume = 65;
    this.boost = 50;
    this.onPlaybackChange = () => {};
  }

  setup() {
    if (this.context) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) throw new Error("Для плеера нужен браузер с поддержкой Web Audio.");
    this.context = new AudioContext();
    this.shelf = this.context.createBiquadFilter();
    this.shelf.type = "lowshelf";
    this.shelf.frequency.value = 115;
    this.gain = this.context.createGain();
    this.limiter = this.context.createDynamicsCompressor();
    this.limiter.threshold.value = -8;
    this.limiter.knee.value = 10;
    this.limiter.ratio.value = 13;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.13;
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 4096;
    this.analyser.smoothingTimeConstant = 0.56;
    this.frequencies = new Float32Array(this.analyser.frequencyBinCount);
    this.shelf.connect(this.gain).connect(this.limiter).connect(this.analyser).connect(this.context.destination);
    this.setMix(this.volume, this.boost, true);
  }

  setMix(volume, boost, immediate = false) {
    this.volume = volume;
    this.boost = boost;
    if (!this.context) return;
    const gain = Math.pow(volume / 100, 1.65) * 0.82;
    const bass = boost / 100 * 18;
    const now = this.context.currentTime;
    this.gain.gain.setTargetAtTime(gain, now, immediate ? 0.001 : 0.025);
    this.shelf.gain.setTargetAtTime(bass, now, immediate ? 0.001 : 0.04);
  }

  get duration() {
    return this.buffer?.duration ?? CarAudioPlayer.demoLength;
  }

  get playing() {
    return Boolean(this.source);
  }

  get position() {
    if (!this.source) return this.offset;
    const position = this.offset + this.context.currentTime - this.startedAt;
    return this.loop ? position % this.duration : Math.min(position, this.duration);
  }

  get binWidth() {
    return this.context ? this.context.sampleRate / this.analyser.fftSize : 0;
  }

  select(buffer) {
    this.stopSource();
    this.buffer = buffer;
    this.offset = 0;
    this.onPlaybackChange();
  }

  async decode(file) {
    this.setup();
    const data = await file.arrayBuffer();
    const decoded = await this.context.decodeAudioData(data);
    if (!decoded.length || decoded.duration < 0.05) throw new Error("Аудиофайл слишком короткий.");
    return decoded;
  }

  async play() {
    if (this.playing) return;
    this.setup();
    await this.context.resume();
    if (this.playing) return;
    if (!this.buffer) {
      this.demo ??= createNightDrive(this.context);
      this.buffer = this.demo;
    }
    if (this.offset >= this.duration) this.offset = 0;
    this.startSource();
  }

  startSource() {
    const source = this.context.createBufferSource();
    source.buffer = this.buffer;
    source.loop = this.loop;
    source.connect(this.shelf);
    source.onended = () => {
      if (this.source !== source) return;
      this.stopSource();
      this.offset = this.duration;
      this.onPlaybackChange();
    };
    this.startedAt = this.context.currentTime;
    source.start(0, this.offset);
    this.source = source;
    this.onPlaybackChange();
  }

  stopSource() {
    if (!this.source) return;
    this.source.onended = null;
    this.source.stop();
    this.source.disconnect();
    this.source = null;
  }

  pause() {
    this.offset = this.position;
    this.stopSource();
    this.onPlaybackChange();
  }

  seek(seconds) {
    const wasPlaying = this.playing;
    this.stopSource();
    this.offset = Math.max(0, Math.min(this.duration, seconds));
    if (wasPlaying && this.offset < this.duration) this.startSource();
    else this.onPlaybackChange();
  }

  setLoop(enabled) {
    const position = this.position;
    this.loop = enabled;
    if (!this.playing) return;
    this.offset = position;
    this.startedAt = this.context.currentTime;
    this.source.loop = enabled;
  }

  sample() {
    if (!this.playing || this.volume === 0 || this.context.state !== "running") return 0;
    this.analyser.getFloatFrequencyData(this.frequencies);
    const first = Math.max(1, Math.round(30 / this.binWidth));
    const last = Math.round(125 / this.binWidth);
    let peak = -Infinity;
    for (let bin = first; bin <= last; bin += 1) peak = Math.max(peak, this.frequencies[bin]);
    return Math.max(0, Math.min(1, (peak + 55) / 37));
  }
}

function createNightDrive(context) {
  const rate = context.sampleRate;
  const seconds = CarAudioPlayer.demoLength;
  const beat = CarAudioPlayer.beat;
  const frames = Math.round(seconds * rate);
  const buffer = context.createBuffer(2, frames, rate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const tau = 2 * Math.PI;
  const toHz = (note) => 440 * 2 ** ((note - 69) / 12);
  let seed = 92413;

  function add(start, length, pan, voice) {
    const first = Math.round(start * rate);
    const count = Math.round(length * rate);
    for (let frame = 0; frame < count; frame += 1) {
      const index = (first + frame) % frames;
      const amplitude = voice(frame / rate);
      left[index] += amplitude * (1 - 0.37 * pan);
      right[index] += amplitude * (1 + 0.37 * pan);
    }
  }

  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }

  const progression = [
    {root: 29, notes: [53, 56, 60, 67]},
    {root: 25, notes: [53, 56, 60, 65]},
    {root: 32, notes: [51, 56, 60, 67]},
    {root: 27, notes: [51, 55, 58, 65]}
  ];

  for (let bar = 0; bar < 8; bar += 1) {
    const start = bar * 4 * beat;
    const chord = progression[Math.floor(bar / 2)];
    const kicks = bar % 2 ? [0, 1.5, 2.5, 3.5] : [0, 1.75, 2.5];
    for (const step of kicks) {
      add(start + step * beat, 0.33, 0, (t) => {
        const pitch = 49 * t + 62 * 0.037 * (1 - Math.exp(-t / 0.037));
        return 0.49 * Math.sin(tau * pitch) * Math.exp(-t * 13) * Math.min(1, t * 285);
      });
      const bass = toHz(chord.root);
      add(start + step * beat + 0.055, 0.52, 0, (t) => {
        const phase = tau * bass * t;
        const envelope = Math.min(1, t / 0.021) * Math.exp(-t * 3.3) * Math.min(1, (0.52 - t) / 0.075);
        return (Math.sin(phase) + 0.31 * Math.sin(2 * phase)) * 0.35 * envelope;
      });
    }

    for (const step of [1, 3]) {
      add(start + step * beat, 0.19, 0.06, (t) => {
        const hit = noise() * 0.13 + Math.sin(tau * (168 - 93 * t) * t) * 0.105;
        return hit * Math.exp(-t * 26) * Math.min(1, t * 480);
      });
    }

    for (let step = 0; step < 8; step += 1) {
      const accent = step % 2 ? 0.057 : 0.031;
      let previous = 0;
      add(start + step * beat / 2 + (step % 2) * 0.024, 0.075, step % 2 ? -0.5 : 0.35, (t) => {
        const next = noise();
        const high = next - previous;
        previous = next;
        return accent * high * Math.exp(-t * 67) * Math.min(1, t * 600);
      });
    }

    for (const [index, note] of chord.notes.entries()) {
      const hz = toHz(note);
      const length = 4 * beat + 0.28;
      add(start, length, (index - 1.5) / 2, (t) => {
        const env = Math.min(1, t / 0.3) * Math.min(1, (length - t) / 0.58);
        const phase = tau * hz * t;
        return 0.036 * env * (Math.sin(phase) + 0.24 * Math.sin(phase * 2.004)) * (0.79 + 0.21 * Math.sin(t * 3 - index));
      });
    }

    for (const [index, step] of [0.5, 2, 3.25].entries()) {
      const hz = toHz(chord.notes[(index + bar) % 4] + 12);
      for (let tap = 0; tap < 3; tap += 1) {
        const power = 0.047 * 0.52 ** tap;
        add(start + step * beat + tap * beat * 0.75, 0.63, tap % 2 ? -0.73 : 0.62, (t) => {
          const phase = tau * hz * t;
          return power * Math.exp(-t * 6.9) * Math.min(1, t * 95) * (Math.sin(phase) + 0.24 * Math.sin(phase * 2));
        });
      }
    }
  }

  for (let i = 0; i < frames; i += 1) {
    left[i] = Math.tanh(left[i] * 1.16);
    right[i] = Math.tanh(right[i] * 1.16);
  }
  return buffer;
}
