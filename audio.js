"use strict";

class CarAudioPlayer {
  static bpm = 92;
  static beat = 60 / CarAudioPlayer.bpm;
  static demoLength = CarAudioPlayer.beat * 32;

  constructor() {
    this.context = null;
    this.demo = null;
    this.track = null;
    this.source = null;
    this.offset = 0;
    this.startedAt = 0;
    this.loop = true;
    this.volume = 65;
    this.boost = 50;
    this.windows = 25;
    this.onPlaybackChange = () => {};
    this.onPlaybackError = () => {};
    this.resetDetection();
  }

  setup() {
    if (this.context) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) throw new Error("Для плеера нужен браузер с поддержкой Web Audio.");
    this.context = new AudioContext();
    this.subsonic = this.context.createBiquadFilter();
    this.subsonic.type = "highpass";
    this.subsonic.frequency.value = 24;
    this.subsonic.Q.value = 0.707;
    this.shelf = this.context.createBiquadFilter();
    this.shelf.type = "lowshelf";
    this.shelf.frequency.value = 122;
    this.punch = this.context.createBiquadFilter();
    this.punch.type = "peaking";
    this.punch.frequency.value = 65;
    this.punch.Q.value = 0.95;
    this.mix = this.context.createGain();
    this.windowLowPass = this.context.createBiquadFilter();
    this.windowLowPass.type = "lowpass";
    this.windowLowPass.Q.value = 0.707;
    this.windowShelf = this.context.createBiquadFilter();
    this.windowShelf.type = "highshelf";
    this.windowShelf.frequency.value = 1150;
    this.gain = this.context.createGain();
    this.detectorGain = this.context.createGain();
    this.limiter = this.context.createDynamicsCompressor();
    this.limiter.threshold.value = -5.5;
    this.limiter.knee.value = 5;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.004;
    this.limiter.release.value = 0.11;
    this.ceiling = this.context.createWaveShaper();
    this.ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const sample = i / 1024 - 1;
      const absolute = Math.abs(sample);
      if (absolute <= 0.8) return sample;
      return Math.sign(sample) * (0.8 + 0.155 * Math.tanh((absolute - 0.8) / 0.145));
    });
    this.bassAnalyser = this.context.createAnalyser();
    this.bassAnalyser.fftSize = 2048;
    this.bassAnalyser.smoothingTimeConstant = 0;
    this.bassFrequencies = new Float32Array(this.bassAnalyser.frequencyBinCount);
    const bassBinWidth = this.context.sampleRate / this.bassAnalyser.fftSize;
    this.bassFirstBin = Math.max(1, Math.round(30 / bassBinWidth));
    this.bassLastBin = Math.floor(135 / bassBinWidth);
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 4096;
    this.analyser.smoothingTimeConstant = 0.56;
    this.frequencies = new Float32Array(this.analyser.frequencyBinCount);
    this.subsonic.connect(this.shelf).connect(this.punch).connect(this.mix);
    this.punch.connect(this.detectorGain).connect(this.bassAnalyser);
    this.addPanelResonance();
    this.mix.connect(this.windowLowPass).connect(this.windowShelf).connect(this.gain)
      .connect(this.limiter).connect(this.ceiling).connect(this.analyser).connect(this.context.destination);
    this.setMix(this.volume, this.boost, this.windows, true);
  }

  addPanelResonance() {
    const ctx = this.context;
    const bassOnly = ctx.createBiquadFilter();
    bassOnly.type = "lowpass";
    bassOnly.frequency.value = 107;
    bassOnly.Q.value = 0.707;
    const drive = ctx.createGain();
    drive.gain.value = 6.5;
    const rattle = ctx.createWaveShaper();
    // Asymmetry produces even and odd harmonics from the track's bass, including on small speakers.
    rattle.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const sample = i / 1024 - 1;
      return sample >= 0 ? Math.tanh(sample * 4.3) : 0.57 * Math.tanh(sample * 2.1);
    });
    rattle.oversample = "2x";
    const harmonics = ctx.createBiquadFilter();
    harmonics.type = "highpass";
    harmonics.frequency.value = 125;
    harmonics.Q.value = 0.82;
    const panel = ctx.createBiquadFilter();
    panel.type = "peaking";
    panel.frequency.value = 210;
    panel.Q.value = 0.85;
    panel.gain.value = 7;
    const rollOff = ctx.createBiquadFilter();
    rollOff.type = "lowpass";
    rollOff.frequency.value = 740;
    rollOff.Q.value = 0.707;
    this.panelGain = ctx.createGain();
    this.subsonic.connect(bassOnly).connect(drive).connect(rattle).connect(harmonics)
      .connect(panel).connect(rollOff).connect(this.panelGain).connect(this.mix);
  }

  setMix(volume, boost, windows, immediate = false) {
    const changed = volume !== this.volume || boost !== this.boost;
    this.volume = volume;
    this.boost = boost;
    this.windows = windows;
    if (!this.context) return;
    const amount = boost / 100;
    const open = windows / 100;
    const gain = Math.pow(volume / 100, 1.65) * 0.85 * (1 - 0.19 * amount);
    const now = this.context.currentTime;
    const fade = immediate ? 0.001 : 0.03;
    if (changed && this.playing) this.mixChangingUntil = now + 0.14;
    this.gain.gain.setTargetAtTime(gain * (0.86 + 0.14 * open), now, fade);
    this.detectorGain.gain.setTargetAtTime(gain, now, fade);
    this.shelf.gain.setTargetAtTime(amount * 16, now, fade);
    this.punch.gain.setTargetAtTime(amount ** 1.25 * 6.5, now, fade);
    this.panelGain.gain.setTargetAtTime(amount ** 2.15 * (0.79 + 0.28 * (1 - open)), now, fade);
    this.windowLowPass.frequency.setTargetAtTime(Math.min(this.context.sampleRate * 0.44, 560 * 34 ** (open ** 0.84)), now, fade);
    this.windowShelf.gain.setTargetAtTime(-9.5 * (1 - open) ** 1.35, now, fade);
  }

  get duration() {
    if (!this.track) return this.demo?.duration ?? CarAudioPlayer.demoLength;
    const duration = this.track.element.duration;
    return Number.isFinite(duration) ? duration : 0;
  }

  get playing() {
    if (this.track) return !this.track.element.paused && !this.track.element.ended;
    return Boolean(this.source);
  }

  get position() {
    if (this.track) return this.track.element.currentTime;
    if (!this.source) return this.offset;
    const position = this.offset + this.context.currentTime - this.startedAt;
    return this.loop ? position % this.duration : Math.min(position, this.duration);
  }

  get binWidth() {
    return this.context ? this.context.sampleRate / this.analyser.fftSize : 0;
  }

  select(track = null) {
    this.stopSource();
    if (this.track) {
      const old = this.track;
      this.track = null;
      old.element.pause();
      old.node?.disconnect();
      old.release();
    }
    this.track = track;
    if (track) {
      const element = track.element;
      element.loop = this.loop;
      const notify = () => {
        if (this.track === track) this.onPlaybackChange();
      };
      for (const event of ["play", "pause", "ended", "durationchange", "loadedmetadata"]) {
        element.addEventListener(event, notify);
      }
      element.addEventListener("error", () => {
        if (this.track !== track) return;
        this.onPlaybackChange();
        this.onPlaybackError();
      });
    }
    this.offset = 0;
    this.resetDetection();
    this.onPlaybackChange();
  }

  createTrack(src, revoke = null) {
    const element = new Audio();
    element.preload = "metadata";
    element.src = src;
    const release = () => {
      element.removeAttribute("src");
      element.load();
      revoke?.();
    };
    return { element, release, node: null };
  }

  loadFile(file, signal) {
    const url = URL.createObjectURL(file);
    const track = this.createTrack(url, () => URL.revokeObjectURL(url));
    const { element, release } = track;
    return new Promise((resolve, reject) => {
      const clean = () => {
        clearTimeout(timeout);
        element.removeEventListener("loadedmetadata", ready);
        element.removeEventListener("error", fail);
        signal.removeEventListener("abort", cancel);
      };
      const ready = () => {
        if (!Number.isFinite(element.duration) || element.duration < 0.05) {
          fail();
          return;
        }
        clean();
        resolve(track);
      };
      const fail = () => {
        clean();
        release();
        reject(new Error("Не удалось прочитать аудиофайл."));
      };
      const cancel = () => {
        clean();
        release();
        reject(new DOMException("Загрузка отменена", "AbortError"));
      };
      const timeout = setTimeout(fail, 15000);
      element.addEventListener("loadedmetadata", ready);
      element.addEventListener("error", fail);
      signal.addEventListener("abort", cancel, { once: true });
      if (signal.aborted) {
        cancel();
        return;
      }
    });
  }

  async play() {
    if (this.playing) return;
    this.setup();
    const track = this.track;
    const resume = this.context.resume();
    this.resetDetection();
    if (track) {
      const element = track.element;
      if (!track.node) {
        track.node = this.context.createMediaElementSource(element);
        track.node.connect(this.subsonic);
      }
      if (element.ended || element.currentTime >= element.duration) element.currentTime = 0;
      try {
        await Promise.all([resume, element.play()]);
      } catch (error) {
        element.pause();
        if (this.track === track && error.name !== "AbortError") throw error;
      }
      return;
    }
    await resume;
    if (this.track || this.source) return;
    this.demo ??= createNightDrive(this.context);
    if (this.offset >= this.duration) this.offset = 0;
    this.startSource();
  }

  startSource() {
    const source = this.context.createBufferSource();
    source.buffer = this.demo;
    source.loop = this.loop;
    source.connect(this.subsonic);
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
    if (this.track) {
      this.track.element.pause();
      this.resetDetection();
      this.onPlaybackChange();
      return;
    }
    this.offset = this.position;
    this.stopSource();
    this.resetDetection();
    this.onPlaybackChange();
  }

  seek(seconds) {
    const time = Math.max(0, Math.min(this.duration, seconds));
    this.resetDetection();
    if (this.track) {
      this.track.element.currentTime = time;
      if (time >= this.duration) this.track.element.pause();
      this.onPlaybackChange();
      return;
    }
    const wasPlaying = this.playing;
    this.stopSource();
    this.offset = time;
    if (wasPlaying && this.offset < this.duration) this.startSource();
    else this.onPlaybackChange();
  }

  setLoop(enabled) {
    const position = this.position;
    this.loop = enabled;
    if (this.track) {
      this.track.element.loop = enabled;
      return;
    }
    if (!this.playing) return;
    this.offset = position;
    this.startedAt = this.context.currentTime;
    this.source.loop = enabled;
  }

  resetDetection(quietStart = false) {
    this.bassLevel = 0;
    this.impact = 0;
    this.envelope = -88;
    this.baseline = -88;
    this.peakLevel = -88;
    this.attackTime = -1;
    this.lastSample = null;
    this.wakeTime = null;
    this.mixChangingUntil = quietStart && this.context ? this.context.currentTime + 0.18 : 0;
    this.armed = true;
  }

  sample() {
    this.impact = 0;
    if (!this.context || !this.playing || this.volume === 0 || this.context.state !== "running" || this.track?.element.seeking) {
      if (this.lastSample !== null) this.resetDetection();
      return;
    }
    this.analyser.getFloatFrequencyData(this.frequencies);
    const now = this.context.currentTime;
    if (this.lastSample === now) return;
    const dt = this.lastSample === null ? 1 / 60 : Math.min(0.055, now - this.lastSample);
    this.lastSample = now;
    this.wakeTime ??= now;
    this.bassAnalyser.getFloatFrequencyData(this.bassFrequencies);
    let power = 0;
    for (let bin = this.bassFirstBin; bin <= this.bassLastBin; bin += 1) power += 10 ** (this.bassFrequencies[bin] / 10);
    const level = Math.max(-88, 10 * Math.log10(power));
    this.bassLevel = Math.max(0, Math.min(1, (level + 57) / 43));

    const previous = this.envelope;
    this.envelope += (level - this.envelope) * (1 - Math.exp(-dt / (level > previous ? 0.018 : 0.045)));
    if (now < this.mixChangingUntil) {
      this.baseline = this.envelope;
      this.peakLevel = this.envelope;
      return;
    }
    const rise = this.envelope - this.baseline;
    const warmingUp = now - this.wakeTime < 0.18;
    // Let the background settle when playback starts. A loud first kick can still trigger immediately.
    const backgroundTime = warmingUp && this.envelope < -33 ? 0.07 : 0.16;
    this.baseline += (this.envelope - this.baseline) * (1 - Math.exp(-dt / backgroundTime));
    this.peakLevel = Math.max(this.peakLevel, this.envelope);
    const separated = now - this.attackTime >= 0.145;
    if (separated && (this.peakLevel - this.envelope >= 3.8 || rise < 1.8)) this.armed = true;
    const floor = warmingUp ? -33 : -50;
    if (this.armed && separated && this.envelope > floor && rise > 4.8 && this.envelope - previous > dt * 30) {
      this.impact = Math.min(1, 0.19 + this.bassLevel * 0.64 + rise * 0.016);
      this.attackTime = now;
      this.peakLevel = this.envelope;
      this.armed = false;
    }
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
