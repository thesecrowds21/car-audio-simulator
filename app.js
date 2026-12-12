"use strict";

const byId = (id) => document.getElementById(id);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const approach = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

const player = new CarAudioPlayer();
const scene = new NightScene(byId("scene"));
const ui = Object.fromEntries([
  "engine", "fullscreen", "car", "lights", "actual-speed", "bass-value", "wear-value",
  "volts-value", "heat-value", "spl-value", "system-state", "play", "track-title",
  "track-kind", "spectrum", "demo", "loop", "upload", "elapsed", "seek", "duration",
  "audio-error", "volume", "boost", "windows", "speed", "subwoofer", "amplifier",
  "battery", "max-load", "repair", "notice"
].map((id) => [id, byId(id)]));
const systemLabel = ui["system-state"].querySelector("strong");
const spectrumContext = ui.spectrum.getContext("2d");
const sliders = ["volume", "boost", "windows", "speed"];
const hardware = ["subwoofer", "amplifier", "battery"];
const preset = { volume: 100, boost: 100, windows: 0, subwoofer: 3500, amplifier: 2800, battery: 45 };
const statusNames = { normal: "Норма", warning: "Нагрузка", critical: "Критично", failed: "Отказ" };
const config = Object.fromEntries([...sliders, ...hardware].map((key) => [key, Number(ui[key].value)]));
const state = {
  car: ui.car.value, engine: true, lights: true, speed: 0, bass: 0, wear: 0,
  heat: 26, volts: 14.2, spl: 30, open: 0.25, shake: 0, batteryCharge: 0.99,
  critical: false, failed: false, failureAge: 0, electricalStress: 0
};

let restorePreset = null;
let trackRequest = null;
let playPending = false;
let noticeTimer;
let seekActive = false;
let lastFrame = 0;
let lastUI = -1;
let spectrumWidth = 0;
let spectrumHeight = 0;

function showNotice(message) {
  ui.notice.textContent = message;
  ui.notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { ui.notice.hidden = true; }, 3300);
}

function showAudioError(message = "") {
  ui["audio-error"].textContent = message;
  ui["audio-error"].hidden = !message;
}

function setIcon(button, icon) {
  button.querySelector("use").setAttribute("href", "#i-" + icon);
}

function formatTime(seconds) {
  const total = Math.floor(seconds + 0.01);
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

function updateTimeline() {
  const duration = player.duration;
  const time = player.position;
  if (!seekActive) {
    ui.seek.max = duration;
    ui.seek.value = time;
    ui.seek.style.setProperty("--fill", (100 * time / duration) + "%");
    ui.elapsed.textContent = formatTime(time);
  }
  ui.duration.textContent = formatTime(duration);
}

player.onPlaybackChange = () => {
  const label = player.playing ? "Пауза" : "Воспроизвести";
  ui.play.setAttribute("aria-label", label);
  ui.play.title = label;
  setIcon(ui.play, player.playing ? "pause" : "play");
  ui.seek.disabled = false;
  updateTimeline();
};
player.onPlaybackError = () => {
  showAudioError("Не удалось воспроизвести трек. Проверьте файл и попробуйте ещё раз.");
};

async function startPlayback() {
  if (state.failed) {
    showNotice("Аудиосистема вышла из строя. Нажмите «Ремонт».");
    return;
  }
  if (playPending || player.playing) return;
  playPending = true;
  showAudioError();
  try {
    await player.play();
  } catch (error) {
    if (!(window.AudioContext || window.webkitAudioContext)) {
      showAudioError("Для плеера нужен браузер с поддержкой Web Audio.");
    } else {
      showAudioError(error.name === "NotAllowedError"
        ? "Браузер заблокировал звук. Нажмите кнопку воспроизведения ещё раз."
        : "Не удалось запустить звук. Попробуйте ещё раз.");
    }
  } finally {
    playPending = false;
  }
}

async function togglePlayback() {
  if (player.playing) player.pause();
  else await startPlayback();
}

function setSlider(key, value) {
  const range = ui[key];
  range.value = value;
  config[key] = Number(range.value);
  const unit = key === "speed" ? " км/ч" : "%";
  byId(key + "-label").textContent = range.value + unit;
  range.setAttribute("aria-valuetext", range.value + unit);
  range.style.setProperty("--fill", (100 * config[key] / Number(range.max)) + "%");
}

function applyConfig(values) {
  for (const [key, value] of Object.entries(values)) {
    if (sliders.includes(key)) setSlider(key, value);
    else {
      ui[key].value = value;
      config[key] = Number(ui[key].value);
    }
  }
  player.setMix(config.volume, config.boost);
}

function deactivatePreset(restore) {
  if (!restorePreset) return;
  if (restore) applyConfig(restorePreset);
  restorePreset = null;
  ui["max-load"].setAttribute("aria-pressed", "false");
}

for (const key of sliders) {
  setSlider(key, config[key]);
  ui[key].addEventListener("input", () => {
    if (key in preset) deactivatePreset(false);
    setSlider(key, ui[key].value);
    if (key === "volume" || key === "boost") player.setMix(config.volume, config.boost);
  });
}
for (const key of hardware) {
  ui[key].addEventListener("change", () => {
    deactivatePreset(false);
    config[key] = Number(ui[key].value);
  });
}
player.setMix(config.volume, config.boost);

ui.play.addEventListener("click", togglePlayback);
ui.loop.addEventListener("click", () => {
  player.setLoop(!player.loop);
  ui.loop.setAttribute("aria-pressed", String(player.loop));
});
ui.seek.addEventListener("input", () => {
  seekActive = true;
  const time = Number(ui.seek.value);
  ui.seek.style.setProperty("--fill", (100 * time / player.duration) + "%");
  ui.elapsed.textContent = formatTime(time);
});
ui.seek.addEventListener("change", () => {
  seekActive = false;
  player.seek(Number(ui.seek.value));
});
ui.seek.addEventListener("blur", () => { seekActive = false; });
ui.seek.addEventListener("pointercancel", () => { seekActive = false; });

ui.upload.addEventListener("change", async () => {
  const file = ui.upload.files[0];
  ui.upload.value = "";
  if (!file) return;
  trackRequest?.abort();
  if (!/\.(mp3|wav|ogg)$/i.test(file.name)) {
    showAudioError("Выберите аудиофайл в формате MP3, WAV или OGG.");
    return;
  }
  const request = new AbortController();
  trackRequest = request;
  showAudioError();
  showNotice("Загружаем трек…");
  try {
    const track = await player.loadFile(file, request.signal);
    if (request.signal.aborted) {
      track.release();
      return;
    }
    player.select(track);
    ui["track-title"].textContent = file.name.replace(/\.[^.]+$/, "");
    ui["track-kind"].textContent = "Ваш трек · " + file.name.split(".").at(-1).toUpperCase();
    ui.demo.hidden = false;
    showNotice("Трек готов к воспроизведению.");
  } catch {
    if (!request.signal.aborted) showAudioError("Не удалось прочитать аудиофайл. Проверьте файл и попробуйте ещё раз.");
  } finally {
    if (trackRequest === request) trackRequest = null;
  }
});

ui.demo.addEventListener("click", () => {
  trackRequest?.abort();
  player.select();
  ui["track-title"].textContent = "Night Drive";
  ui["track-kind"].textContent = "Демо-бит · 92 BPM";
  ui.demo.hidden = true;
  ui.play.focus();
  showAudioError();
  showNotice("Демо-бит загружен.");
});

ui.engine.addEventListener("click", () => {
  state.engine = !state.engine;
  ui.engine.setAttribute("aria-pressed", String(state.engine));
  ui.engine.title = state.engine ? "Заглушить двигатель" : "Запустить двигатель";
});

ui.lights.addEventListener("click", () => {
  state.lights = !state.lights;
  ui.lights.setAttribute("aria-pressed", String(state.lights));
  ui.lights.title = state.lights ? "Выключить фары" : "Включить фары";
});
ui.car.addEventListener("change", () => {
  state.car = ui.car.value;
  repairVehicle();
  showNotice("Выбран " + ui.car.selectedOptions[0].textContent + ".");
});

ui["max-load"].addEventListener("click", async () => {
  if (restorePreset) {
    deactivatePreset(true);
    showNotice("Восстановлены предыдущие настройки.");
    return;
  }
  if (state.failed) {
    showNotice("Сначала отремонтируйте аудиосистему.");
    return;
  }
  restorePreset = Object.fromEntries(Object.keys(preset).map((key) => [key, config[key]]));
  applyConfig(preset);
  ui["max-load"].setAttribute("aria-pressed", "true");
  showNotice("Максимальная нагрузка включена.");
  await startPlayback();
});

function repairVehicle() {
  deactivatePreset(true);
  state.wear = 0;
  state.heat = 26;
  state.spl = 30;
  state.bass = 0;
  state.shake = 0;
  state.volts = state.engine ? 14.2 : 12.6;
  state.batteryCharge = 0.99;
  state.critical = false;
  state.failed = false;
  state.failureAge = 0;
  state.electricalStress = 0;
  scene.resetEffects();
  renderTelemetry();
}
ui.repair.addEventListener("click", () => {
  repairVehicle();
  showNotice("Кузов и аудиосистема восстановлены.");
});

function updateFullscreen() {
  const active = Boolean(document.fullscreenElement) || document.documentElement.classList.contains("fallback-fullscreen");
  const label = active ? "Выйти из полноэкранного режима" : "На весь экран";
  ui.fullscreen.setAttribute("aria-pressed", String(active));
  ui.fullscreen.setAttribute("aria-label", label);
  ui.fullscreen.title = label;
  setIcon(ui.fullscreen, active ? "min" : "full");
}

ui.fullscreen.addEventListener("click", async () => {
  const root = document.documentElement;
  if (document.fullscreenElement) {
    await document.exitFullscreen();
  } else if (root.classList.contains("fallback-fullscreen")) {
    root.classList.remove("fallback-fullscreen");
  } else {
    try {
      await root.requestFullscreen();
    } catch {
      root.classList.add("fallback-fullscreen");
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }
  updateFullscreen();
});
document.addEventListener("fullscreenchange", updateFullscreen);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.documentElement.classList.contains("fallback-fullscreen")) {
    document.documentElement.classList.remove("fallback-fullscreen");
    updateFullscreen();
  }
  if (event.code === "Space" && event.target === document.body && !event.repeat) {
    event.preventDefault();
    togglePlayback();
  }
});

function stepPhysics(dt, signal) {
  const targetSpeed = state.engine ? config.speed : 0;
  state.speed = approach(state.speed, targetSpeed, state.engine ? 1.4 : 0.84, dt);
  if (state.speed < 0.06) state.speed = 0;
  state.open = approach(state.open, config.windows / 100, 8, dt);
  state.bass = approach(state.bass, state.failed ? 0 : signal, signal > state.bass ? 23 : 8, dt);

  const amplifier = config.amplifier;
  const sub = config.subwoofer;
  const capacity = config.battery;
  const drive = state.bass ** 1.45;
  const ampPower = Math.min(amplifier * 1.25, sub * 1.12) * drive;
  const demand = ampPower / Math.max(8, state.volts) / 0.79;
  const alternator = state.engine ? (54 + state.speed * 0.34) : 0;
  const draw = Math.max(0, demand - alternator) + (state.engine ? 0 : state.lights ? 9 : 0);
  const charge = state.engine ? 0.014 : 0;
  state.batteryCharge = clamp(state.batteryCharge + dt * (charge - draw / (capacity * 145)), 0.15, 1);
  const nominal = state.engine ? 14.2 : 11.6 + state.batteryCharge;
  const sag = draw * (0.024 * 60 / capacity) + demand * 0.0045 + (1 - state.batteryCharge) * 0.58;
  state.volts = approach(state.volts, clamp(nominal - sag, 7.15, 14.2), 9, dt);

  const stress = clamp(ampPower / amplifier, 0, 1.25);
  const airflow = 0.025 + state.speed * 0.00022 + state.open * 0.009;
  const heatIn = state.failed ? 0 : drive ** 1.3 * (2.7 + amplifier * 0.0044) +
    Math.max(0, stress - 0.75) * 9 + Math.max(0, 11.4 - state.volts) * drive * 1.3;
  state.heat = clamp(state.heat + dt * (heatIn * 0.46 - (state.heat - 26) * airflow), 26, 160);

  const pressure = drive * (Math.sqrt(ampPower / 2700) * 0.56 + 0.49) * (1 - state.open * 0.56);
  state.shake = pressure;
  const ambient = 30 + 0.15 * state.speed;
  const sound = state.bass * (102 + 27 * Math.sqrt(ampPower / 2700)) * (1 - state.open * 0.25);
  state.spl = approach(state.spl, clamp(ambient + sound, 30, 165), 11, dt);
  const excess = Math.max(0, pressure - 0.44);
  const hot = Math.max(0, (state.heat - 68) / 43);
  if (!state.failed) {
    state.wear = clamp(state.wear + dt * (excess * 3.8 + hot * drive * 2.05), 0, 100);
    const electricalLoad = state.volts < 9.4 && drive > 0.55 ? 1 : -0.75;
    state.electricalStress = clamp(state.electricalStress + dt * electricalLoad, 0, 3.5);
    state.critical = state.heat >= 87 || state.wear >= 70 || state.electricalStress > 1.45;
    if (state.heat >= 122 || state.wear >= 100) {
      state.failed = true;
      state.critical = true;
      player.pause();
      showNotice("Аудиосистема вышла из строя. Нажмите «Ремонт».");
    }
  } else {
    state.failureAge += dt;
  }
}

function renderTelemetry() {
  ui["actual-speed"].textContent = Math.round(state.speed);
  ui["bass-value"].textContent = Math.round(100 * state.bass);
  ui["wear-value"].textContent = Math.floor(state.wear);
  ui["volts-value"].textContent = state.volts.toFixed(1).replace(".", ",");
  ui["heat-value"].textContent = Math.round(state.heat);
  ui["spl-value"].textContent = Math.round(state.spl);
  const status = state.failed ? "failed" : state.critical ? "critical" :
    state.heat >= 62 || state.volts <= 11.7 || state.wear >= 33 ? "warning" : "normal";
  ui["system-state"].dataset.state = status;
  systemLabel.textContent = statusNames[status];
}

function repaintSpectrum() {
  const w = spectrumWidth;
  const h = spectrumHeight;
  if (!w || !h) return;
  const ctx = spectrumContext;
  ctx.clearRect(0, 0, w, h);
  const active = player.playing && player.volume > 0 && player.context.state === "running";
  const bars = Math.max(7, Math.floor(w / 5));
  const span = w / bars;
  for (let i = 0; i < bars; i += 1) {
    let magnitude = 0;
    if (active) {
      const first = Math.max(1, Math.round(33 * 325 ** (i / bars) / player.binWidth));
      const last = Math.min(player.frequencies.length - 1, Math.round(33 * 325 ** ((i + 1) / bars) / player.binWidth));
      for (let bin = first; bin <= last; bin += 1) {
        magnitude = Math.max(magnitude, clamp((player.frequencies[bin] + 85) / 64, 0, 1));
      }
    }
    const height = 2 + magnitude * (h - 5);
    ctx.fillStyle = magnitude > 0.8 ? "#8de9ff" : magnitude > 0.35 ? "#54bddc" : "#365674";
    ctx.fillRect(i * span + 1, (h - height) / 2, Math.max(1, span - 2), height);
  }
}

new ResizeObserver(() => {
  spectrumWidth = ui.spectrum.clientWidth;
  spectrumHeight = ui.spectrum.clientHeight;
  const scale = Math.min(devicePixelRatio || 1, 2);
  ui.spectrum.width = Math.round(spectrumWidth * scale);
  ui.spectrum.height = Math.round(spectrumHeight * scale);
  spectrumContext.setTransform(scale, 0, 0, scale, 0, 0);
  repaintSpectrum();
}).observe(ui.spectrum);

function frame(now) {
  const dt = lastFrame ? clamp((now - lastFrame) / 1000, 0, 0.065) : 0;
  lastFrame = now;
  player.sample();
  stepPhysics(dt, player.bassLevel);
  scene.update(dt, state, state.failed ? 0 : player.impact);
  if (now - lastUI > 82) {
    lastUI = now;
    renderTelemetry();
    updateTimeline();
    repaintSpectrum();
  }
  requestAnimationFrame(frame);
}

document.addEventListener("visibilitychange", () => {
  lastFrame = 0;
  player.resetDetection(true);
});
updateTimeline();
requestAnimationFrame(frame);
