"use strict";

const CAR_SPRITES = {
  "2107": {
    asset: "vaz-2107.webp",
    hubs: [[0.234, 0.832], [0.839, 0.832]],
    lamp: [0.967, 0.535],
    tail: [0.02, 0.54],
    windows: [
      [[0.273, 0.347], [0.331, 0.092], [0.472, 0.078], [0.473, 0.347]],
      [[0.493, 0.078], [0.628, 0.09], [0.692, 0.347], [0.494, 0.347]]
    ],
    trunk: [[0.021, 0.393], [0.171, 0.36], [0.248, 0.387], [0.248, 0.421], [0.025, 0.445]],
    roof: [[0.255, 0.058], [0.31, 0.005], [0.61, 0.007], [0.66, 0.063], [0.629, 0.071], [0.296, 0.063]]
  },
  "2104": {
    asset: "vaz-2104.webp",
    hubs: [[0.233, 0.832], [0.835, 0.832]],
    lamp: [0.976, 0.563],
    tail: [0.025, 0.52],
    windows: [
      [[0.26, 0.362], [0.295, 0.1], [0.47, 0.1], [0.469, 0.362]],
      [[0.487, 0.101], [0.616, 0.1], [0.681, 0.359], [0.487, 0.359]]
    ],
    trunk: [[0.024, 0.35], [0.081, 0.047], [0.109, 0.055], [0.06, 0.39]],
    roof: [[0.071, 0.064], [0.11, 0.019], [0.59, 0.021], [0.648, 0.066], [0.616, 0.077], [0.105, 0.083]]
  }
};

const asset = (name) => {
  const img = new Image();
  img.src = "./assets/" + name;
  return img;
};

function haze(size, color) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  const radius = size / 2;
  const grad = g.createRadialGradient(radius, radius, 0, radius, radius, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "transparent");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return canvas;
}

function splitCar(img, hubs) {
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  const body = document.createElement("canvas");
  body.width = width;
  body.height = height;
  const paint = body.getContext("2d");
  paint.drawImage(img, 0, 0);
  paint.globalCompositeOperation = "destination-out";

  const wheels = hubs.map(([horizontal, vertical]) => {
    const x = width * horizontal;
    const y = height * vertical;
    const well = width * 0.072;
    paint.beginPath();
    paint.arc(x, y, well, Math.PI, 2 * Math.PI);
    paint.lineTo(x + well, height);
    paint.lineTo(x - well, height);
    paint.closePath();
    paint.fill();

    const radius = Math.round(width * 0.067);
    const tread = radius * 0.9;
    const wheel = document.createElement("canvas");
    wheel.width = wheel.height = radius * 2;
    const tire = wheel.getContext("2d");
    const rubber = tire.createRadialGradient(radius, radius, tread * 0.66, radius, radius, radius);
    rubber.addColorStop(0, "#323943");
    rubber.addColorStop(0.87, "#151a22");
    rubber.addColorStop(1, "#080b10");
    tire.fillStyle = rubber;
    tire.beginPath();
    tire.arc(radius, radius, radius, 0, 2 * Math.PI);
    tire.fill();
    tire.beginPath();
    tire.arc(radius, radius, tread, 0, 2 * Math.PI);
    tire.clip();
    tire.drawImage(img, x - tread, y - tread, tread * 2, tread * 2,
      radius - tread, radius - tread, tread * 2, tread * 2);
    return wheel;
  });
  return { body, wheels };
}

class NightScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.city = asset("night-city.webp");
    this.cars = Object.fromEntries(Object.entries(CAR_SPRITES).map(([id, car]) => [id, asset(car.asset)]));
    this.carParts = {};
    this.cyanGlow = haze(128, "#7acfff");
    this.redGlow = haze(128, "#ff3649");
    this.smoke = haze(96, "#b2becdd0");
    this.cloud = haze(128, "#505a8a47");
    this.shadow = haze(128, "#000");
    this.cityDistance = 0;
    this.roadDistance = 0;
    this.rotation = 0;
    this.time = 0;
    this.particles = [];
    this.rings = [];
    this.resetEffects();
    this.reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  resize() {
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.dpr = Math.min(devicePixelRatio || 1, 1.75);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  resetEffects() {
    this.particles.length = 0;
    this.rings.length = 0;
    this.heave = 0;
    this.heaveVelocity = 0;
    this.pitch = 0;
    this.pitchVelocity = 0;
    this.smokeDensity = 0;
    this.lastHit = -2;
    this.lastSmoke = -2;
    this.lastSpark = -2;
  }

  update(dt, state, impact) {
    const { ctx, width: w, height: h } = this;
    if (!w || !h) return;
    this.time += dt;
    const motion = this.reducedMotion.matches ? 0.26 : 1;
    const scale = Math.min(w / 860, 1.25);
    this.cityDistance += state.speed * dt * 1.46 * scale * motion;
    this.roadDistance += state.speed * dt * 3.3 * scale * motion;
    this.rotation += state.speed * dt * 0.125 * motion;
    if (impact) {
      this.lastHit = this.time;
      const kick = impact * (0.37 + 0.79 * state.shake) * motion;
      this.heaveVelocity -= 167 * kick;
      this.pitchVelocity += 0.53 * kick;
      this.rings.push({ age: 0, intensity: impact * (0.56 + state.open * 0.5) });
    }
    this.heaveVelocity += (-this.heave * 88 - this.heaveVelocity * 9) * dt;
    this.heave += this.heaveVelocity * dt;
    this.pitchVelocity += (-this.pitch * 72 - this.pitchVelocity * 8) * dt;
    this.pitch += this.pitchVelocity * dt;
    for (const ring of this.rings) ring.age += dt;
    while (this.rings[0]?.age > 0.96) this.rings.shift();

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawCity(w, h);
    const car = this.cars[state.car];
    if (!car.complete || !car.naturalWidth) return;

    const cw = Math.min(w * (w < 540 ? 0.88 : 0.685), h * 2.14);
    const ch = cw * car.naturalHeight / car.naturalWidth;
    const x = (w - cw) / 2;
    const ground = h * (w < 540 ? 0.865 : 0.895);
    const y = ground - ch;
    const cfg = CAR_SPRITES[state.car];
    const parts = this.carParts[state.car] ??= splitCar(car, cfg.hubs);
    const waveX = x + cw * 0.48;
    const waveY = y + ch * 0.71;
    const roadJitter = Math.sin(this.rotation * 1.41) * Math.min(state.speed / 65, 1) * 0.74;
    const chatter = Math.sin(this.time * 68) * state.shake * 1.6 * motion;
    const bounce = (chatter + roadJitter * 0.57 + this.heave) * Math.max(0.64, scale);
    const sway = this.pitch + Math.sin(this.time * 24) * state.shake * 0.006 * motion;
    const sin = Math.sin(sway);
    const cos = Math.cos(sway);
    const midpointX = x + cw / 2;
    const midpointY = y + ch / 2 + bounce;
    const project = ([px, py]) => {
      const dx = (px - 0.5) * cw;
      const dy = (py - 0.5) * ch;
      return [midpointX + dx * cos - dy * sin, midpointY + dx * sin + dy * cos];
    };

    this.drawLights(project(cfg.lamp), project(cfg.tail), cw, ch, ground, state);
    ctx.drawImage(this.shadow, x - cw * 0.08, ground - ch * 0.14, cw * 1.16, ch * 0.33);
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.drawImage(this.shadow, x + cw * 0.08, ground - ch * 0.046, cw * 0.84, ch * 0.12);
    ctx.restore();

    this.drawWaves(waveX, waveY, cw, false);
    this.drawWheels(parts.wheels, cfg, x, y, cw, ch, roadJitter);

    ctx.save();
    ctx.translate(midpointX, midpointY);
    ctx.rotate(sway);
    ctx.translate(-cw / 2, -ch / 2);
    ctx.drawImage(parts.body, 0, 0, cw, ch);
    this.drawPanels(parts.body, cfg, cw, ch, state, chatter);
    this.drawDamage(cw, ch, state);
    this.drawLampFaces(cw, ch, cfg, state);
    ctx.restore();
    this.drawWaves(waveX, waveY, cw, true);
    this.updateExhaust(dt, state, impact, project, Math.max(0.64, scale));
  }

  drawCity(w, h) {
    const { ctx } = this;
    ctx.fillStyle = "#10182d";
    ctx.fillRect(0, 0, w, h);
    if (this.city.complete && this.city.naturalWidth) {
      const tile = Math.max(w + 104, h * 2.7);
      const shift = (tile - w) * 0.89 + this.cityDistance;
      const index = Math.floor(shift / tile);
      const x = -(shift % tile);
      for (let i = 0; i < 2; i += 1) {
        const left = x + i * tile;
        if ((index + i) % 2 === 0) ctx.drawImage(this.city, left, 0, tile + 1, h);
        else {
          ctx.save();
          ctx.translate(left + tile + 1, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(this.city, 0, 0, tile + 1, h);
          ctx.restore();
        }
      }
    }

    ctx.save();
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 4; i += 1) {
      const drift = ((i * w * 0.34 - this.time * (3 + i) - this.cityDistance * 0.09) % (w * 1.65) + w * 1.65) % (w * 1.65);
      ctx.drawImage(this.cloud, drift - w * 0.44, h * (0.014 + i * 0.028), w * 0.64, h * 0.19);
    }
    ctx.restore();

    const space = Math.max(72, w * 0.16);
    ctx.fillStyle = "#a9c5e33b";
    for (let dash = -(this.roadDistance % space); dash < w; dash += space) {
      ctx.fillRect(dash, h * 0.948, space * 0.43, Math.max(1, h * 0.0045));
    }
  }

  drawLights([fx, fy], [bx, by], w, h, ground, state) {
    if (!state.lights) return;
    const { ctx } = this;
    const beam = Math.max(90, w * 0.43);
    const [headlight, taillight] = this.lampPower(state.volts);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = headlight;
    const light = ctx.createLinearGradient(fx, 0, fx + beam, 0);
    light.addColorStop(0, "#cdf0ff9a");
    light.addColorStop(0.24, "#83d7ff32");
    light.addColorStop(1, "#7be1ff00");
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(fx, fy - h * 0.038);
    ctx.quadraticCurveTo(fx + beam * 0.55, fy - h * 0.04, fx + beam, fy - h * 0.12);
    ctx.lineTo(fx + beam, fy + h * 0.27);
    ctx.quadraticCurveTo(fx + beam * 0.4, fy + h * 0.17, fx, fy + h * 0.07);
    ctx.closePath();
    ctx.fill();
    ctx.drawImage(this.cyanGlow, fx - h * 0.14, fy - h * 0.22, h * 0.53, h * 0.46);
    ctx.drawImage(this.cyanGlow, fx - h * 0.17, ground - h * 0.17, w * 0.47, h * 0.39);
    ctx.globalAlpha = taillight;
    ctx.drawImage(this.redGlow, bx - h * 0.21, by - h * 0.17, h * 0.43, h * 0.37);
    ctx.drawImage(this.redGlow, bx - w * 0.14, ground - h * 0.18, w * 0.25, h * 0.35);
    ctx.restore();
  }

  lampPower(volts) {
    const front = Math.max(0, Math.min(1, (volts - 7) / 6.7));
    const rear = Math.max(0, Math.min(1, (volts - 5.2) / 8.5));
    return [0.02 + 0.98 * front ** 1.65, 0.05 + 0.95 * rear ** 0.9];
  }

  drawLampFaces(w, h, cfg, state) {
    if (!state.lights) return;
    const { ctx } = this;
    const diameter = Math.max(7, h * 0.095);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const levels = this.lampPower(state.volts);
    for (const [index, [glow, [x, y]]] of [[this.cyanGlow, cfg.lamp], [this.redGlow, cfg.tail]].entries()) {
      ctx.globalAlpha = levels[index];
      ctx.drawImage(glow, x * w - diameter * 0.53, y * h - diameter * 0.66, diameter * 1.06, diameter * 1.32);
    }
    ctx.restore();
  }

  drawWaves(x, y, w, foreground) {
    if (!this.rings.length) return;
    const { ctx } = this;
    ctx.save();
    for (const ring of this.rings) {
      const progress = ring.age / 0.96;
      const radius = w * (0.19 + progress * 0.64);
      const alpha = ring.intensity * (1 - progress) ** 1.3;
      ctx.globalAlpha = alpha * (foreground ? 0.57 : 0.76);
      ctx.strokeStyle = foreground ? "#82e9ff" : "#62d1ff";
      ctx.lineWidth = 1.25 + 1.8 * (1 - progress);
      ctx.beginPath();
      ctx.ellipse(x, y, radius, radius * 0.46, 0, 0, foreground ? Math.PI : Math.PI * 2);
      ctx.stroke();
      if (!foreground) {
        ctx.globalAlpha = alpha * 0.28;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(x, y, radius * 1.09, radius * 0.49, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawWheels(wheels, cfg, x, y, w, h, roadJitter) {
    const { ctx } = this;
    const radius = w * 0.067;
    for (const [index, [px, py]] of cfg.hubs.entries()) {
      ctx.save();
      ctx.translate(x + w * px, y + h * py + roadJitter * (index ? -0.75 : 1));
      ctx.rotate(this.rotation);
      ctx.drawImage(wheels[index], -radius, -radius, radius * 2, radius * 2);
      ctx.restore();
    }
  }

  panelPath(points, w, h) {
    const { ctx } = this;
    ctx.beginPath();
    points.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x * w, y * h);
      else ctx.lineTo(x * w, y * h);
    });
    ctx.closePath();
  }

  drawPanels(img, cfg, w, h, state, jitter) {
    const { ctx } = this;
    if (Math.abs(jitter) > 0.07) {
      const doors = [
        [[0.265, 0.38], [0.477, 0.38], [0.477, 0.685], [0.317, 0.685], [0.265, 0.55]],
        [[0.488, 0.38], [0.706, 0.38], [0.708, 0.774], [0.488, 0.774]]
      ];
      [cfg.trunk, cfg.roof, ...doors].forEach((panel, i) => {
        ctx.save();
        this.panelPath(panel, w, h);
        ctx.clip();
        ctx.globalAlpha = 0.72;
        ctx.drawImage(img, jitter * (i % 2 ? 0.55 : -0.5), jitter * (i === 1 ? -1.26 : 0.81), w, h);
        ctx.restore();
      });
    }

    for (const glass of cfg.windows) {
      ctx.save();
      this.panelPath(glass, w, h);
      ctx.clip();
      if (Math.abs(jitter) > 0.05) ctx.drawImage(img, jitter * 0.65, -jitter * 0.84, w, h);
      if (state.open > 0) {
        const top = Math.min(...glass.map((point) => point[1])) * h;
        const bottom = Math.max(...glass.map((point) => point[1])) * h;
        const edge = top + (bottom - top) * state.open;
        const interior = ctx.createLinearGradient(0, top, 0, bottom);
        interior.addColorStop(0, "#070e18");
        interior.addColorStop(0.72, "#101b28");
        interior.addColorStop(1, "#152534");
        ctx.fillStyle = interior;
        ctx.fillRect(0, top, w, edge - top);
        ctx.fillStyle = "#7c9aaf58";
        ctx.fillRect(0, edge, w, Math.max(0.7, h * 0.007));
      }
      ctx.restore();
    }
  }

  drawDamage(w, h, state) {
    const { ctx } = this;
    if (state.failed) {
      ctx.save();
      this.panelPath([[0.075, 0.4], [0.26, 0.39], [0.25, 0.62], [0.081, 0.577]], w, h);
      ctx.clip();
      ctx.globalAlpha = 0.68;
      ctx.drawImage(this.shadow, w * 0.075, h * 0.24, w * 0.21, h * 0.48);
      ctx.restore();
    }
    if (state.wear < 13) return;
    const scratches = [
      [0.16, 0.53, 0.074, -0.04], [0.58, 0.61, 0.054, 0.026],
      [0.42, 0.69, -0.055, 0.027], [0.73, 0.50, 0.053, 0.015],
      [0.194, 0.47, -0.084, -0.013], [0.54, 0.18, 0.042, 0.063],
      [0.61, 0.164, -0.018, 0.13], [0.33, 0.20, 0.044, 0.092]
    ];
    ctx.save();
    for (const [index, [x, y, dx, dy]] of scratches.entries()) {
      ctx.globalAlpha = Math.max(0, Math.min(0.68, (state.wear - 13 - index * 9) / 33));
      ctx.lineWidth = Math.max(0.7, w * 0.0025);
      ctx.strokeStyle = index < 5 ? "#3d3f4b" : "#bdf2ff";
      ctx.beginPath();
      ctx.moveTo(x * w, y * h);
      ctx.lineTo((x + dx * 0.45) * w, (y + dy * 0.25) * h);
      ctx.lineTo((x + dx * 0.53) * w, (y + dy * 0.65 + 0.007) * h);
      ctx.lineTo((x + dx) * w, (y + dy) * h);
      ctx.stroke();
    }
    ctx.restore();
  }

  updateExhaust(dt, state, impact, project, scale) {
    const electrical = Math.min(1, state.electricalStress / 3.5);
    const thermal = Math.max(0, (state.heat - 75) / 47);
    const load = state.critical ? Math.min(1, 0.29 + electrical * 0.51 + thermal * 0.54) : 0;
    const target = state.failed ? Math.max(0, 1 - state.failureAge / 8) : load;
    this.smokeDensity += (target - this.smokeDensity) * (1 - Math.exp(-4.2 * dt));
    if (this.smokeDensity > 0.08 && this.time - this.lastSmoke > 0.155 - this.smokeDensity * 0.105) {
      this.lastSmoke = this.time;
      this.emitParticle("smoke", project([0.72, 0.39]), state.speed, this.smokeDensity, scale);
    }

    const sparking = state.failed ? state.failureAge < 1.4 : state.critical && state.bass > 0.32;
    const spacing = impact ? 0.075 : 0.22;
    if (sparking && this.time - this.lastSpark > spacing) {
      this.lastSpark = this.time;
      this.emitParticle("spark", project([0.24, 0.35]), state.speed, Math.max(load, impact), scale);
      this.emitParticle("spark", project([0.77, 0.39]), state.speed, Math.max(load, impact), scale);
      this.emitParticle("spark", project([0.77, 0.39]), state.speed, Math.max(load, impact), scale);
    }
    this.drawParticles(dt, scale);
  }

  emitParticle(kind, [x, y], speed, intensity, scale) {
    if (this.particles.length >= 100) return;
    const spark = kind === "spark";
    this.particles.push({
      kind, age: 0, x: x + (Math.random() - 0.5) * 12 * scale, y,
      dx: (Math.random() - (spark ? 0.55 : 0.6)) * (spark ? 155 : 35) - speed * 0.43,
      dy: -(Math.random() * (spark ? 108 : 33) + (spark ? 24 : 34)),
      size: spark ? 1 + Math.random() * 1.65 : 28 + Math.random() * 22 + intensity * 17,
      intensity,
      life: spark ? 0.29 + Math.random() * 0.32 : 1.25 + intensity * 0.86
    });
  }

  drawParticles(dt, scale) {
    const { ctx } = this;
    ctx.save();
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const leaf = this.particles[i];
      leaf.age += dt;
      if (leaf.age >= leaf.life) {
        this.particles.splice(i, 1);
        continue;
      }
      leaf.x += leaf.dx * dt * scale;
      leaf.y += leaf.dy * dt * scale;
      const fade = 1 - leaf.age / leaf.life;
      const px = leaf.x;
      const py = leaf.y;
      if (leaf.kind === "spark") {
        leaf.dy += 200 * dt;
        ctx.globalAlpha = fade * 0.94;
        ctx.strokeStyle = "#ffb46e";
        ctx.lineWidth = leaf.size;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - leaf.dx * 0.032 * scale, py - leaf.dy * 0.032 * scale);
        ctx.stroke();
      } else {
        const size = leaf.size * (1 + leaf.age * 0.94) * scale;
        ctx.globalAlpha = fade * (0.29 + leaf.intensity * 0.49);
        ctx.drawImage(this.smoke, px - size / 2, py - size / 2, size, size);
      }
    }
    ctx.restore();
  }
}
