// Ember Coast Grand Prix — the game loop, the race states, input and
// the screenshot hooks. One job: run the race. Physics lives in cars.js,
// drawing in render.js, sound in audio.js, geometry in track.js.

import { CARS, CANVAS, LAPS_TO_WIN, NITRO_PADS, PHYSICS, SAMPLES } from './config.js';
import { Track } from './track.js';
import { RaceCar, separateCars } from './cars.js';
import { SoundEngine } from './audio.js';
import { Renderer } from './render.js';

const params = new URLSearchParams(window.location.search);
const SHOT = params.get('shot');
const AUTODRIVE = params.get('autodrive') === '1';

const canvas = document.getElementById('game');
canvas.width = CANVAS.width;
canvas.height = CANVAS.height;

const track = new Track();
const renderer = new Renderer(canvas, track);
const sound = new SoundEngine();

// The race state: four cars, the clock, the nitro pads and the
// particles. Everything the renderer reads lives here.
const state = {
  phase: 'menu', // menu | countdown | race | results
  countdownMs: 3000,
  lastBeep: 4,
  raceTime: 0,
  cars: CARS.map((def, i) => new RaceCar(def, track, i)),
  positions: [],
  pads: NITRO_PADS.map((index) => ({ index, active: true, respawnAt: 0 })),
  skids: [],
  particles: [],
  paused: false,
  resultsAt: 0,
};

const keys = new Set();
let lastFrame = performance.now();

// ---- input: keyboard and mouse ----

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'nitro', ShiftRight: 'nitro',
};

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  sound.ensure();
  keys.add(event.code);
  if (event.code === 'Enter' && state.phase === 'menu') startCountdown();
  if (event.code === 'KeyR' && (state.phase === 'race' || state.phase === 'results')) restartRace();
  if (event.code === 'KeyP' && state.phase === 'race') state.paused = !state.paused;
});

window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('click', (event) => {
  sound.ensure();
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * CANVAS.width;
  const y = ((event.clientY - rect.top) / rect.height) * CANVAS.height;
  if (state.phase === 'menu' && x >= 490 && x <= 790 && y >= 420 && y <= 484) {
    startCountdown();
  }
  if (state.phase === 'results' && x >= 510 && x <= 770 && y >= 486 && y <= 538) {
    restartRace();
  }
});

function playerInput() {
  const input = { up: false, down: false, left: false, right: false, nitro: false };
  for (const [code, action] of Object.entries(KEYMAP)) {
    if (keys.has(code)) input[action] = true;
  }
  return input;
}

// ---- race flow ----

function startCountdown() {
  for (const car of state.cars) car.reset();
  state.pads = NITRO_PADS.map((index) => ({ index, active: true, respawnAt: 0 }));
  state.skids = [];
  state.particles = [];
  state.raceTime = 0;
  state.countdownMs = 3000;
  state.lastBeep = 4;
  state.phase = 'countdown';
  updatePositions();
}

function restartRace() {
  startCountdown();
}

function updatePositions() {
  state.positions = [...state.cars].sort((a, b) => b.raceProgress() - a.raceProgress());
}

function teleportCar(car, sampleIndex, lap, speed) {
  const [x, y] = track.pointAt(sampleIndex);
  const heading = track.headingAt(sampleIndex);
  const nx = Math.cos(heading + Math.PI / 2);
  const ny = Math.sin(heading + Math.PI / 2);
  car.x = x + nx * car.def.offset;
  car.y = y + ny * car.def.offset;
  car.angle = heading;
  car.speed = speed;
  car.slide = 0;
  car.trackIndex = sampleIndex;
  car.lap = lap;
  car.lapBase = (lap - 1) * SAMPLES;
  car.distance = car.lapBase + sampleIndex;
  car.checkpoint = [180, 360, 540].filter((c) => c < sampleIndex).length;
  car.lapStart = state.raceTime;
  car.raceClock = state.raceTime;
}

// ---- per-frame updates ----

function update(dt) {
  const now = performance.now();
  if (state.phase === 'countdown') {
    const before = Math.ceil(state.countdownMs / 1000);
    state.countdownMs -= dt * 1000;
    const after = Math.ceil(Math.max(0, state.countdownMs) / 1000);
    if (after !== before && after >= 0) {
      sound.countdownBeep(after === 0);
      state.lastBeep = after;
    }
    if (state.countdownMs <= -450) {
      state.phase = 'race';
      state.raceTime = 0;
      for (const car of state.cars) {
        car.lapStart = 0;
        car.raceClock = 0;
      }
    }
    return;
  }
  if (state.phase !== 'race' || state.paused) return;

  state.raceTime += dt;
  const player = state.cars[0];
  // In the race screenshot preset the player drives itself, so the
  // shot shows the car at racing speed instead of parked.
  const input = (AUTODRIVE || SHOT === 'race') ? player.aiDrive(now) : playerInput();

  for (const car of state.cars) {
    car.raceClock = state.raceTime;
    const carInput = car === player ? input : car.aiDrive(now);
    const wasFinished = car.finished;
    car.update(dt, carInput);
    if (car.finished && !wasFinished) {
      car.finishTime = state.raceTime;
      if (car === player) {
        sound.fanfare();
        state.resultsAt = state.raceTime + 1.4;
      }
    }
    // Nitro pads: drive over a live pad to refill and boost.
    for (const pad of state.pads) {
      if (!pad.active) continue;
      const [px, py] = track.pointAt(pad.index);
      if (Math.hypot(car.x - px, car.y - py) < 58) {
        pad.active = false;
        pad.respawnAt = state.raceTime + 8;
        car.nitro = PHYSICS.nitroSeconds;
        car.nitroGauge = Math.min(100, car.nitroGauge + 60);
        if (car === player) sound.pickup();
      }
    }
    if (car.nitroGauge < 100 && car.nitro <= 0) car.nitroGauge = Math.min(100, car.nitroGauge + dt * 2.5);
  }
  for (const pad of state.pads) {
    if (!pad.active && state.raceTime >= pad.respawnAt) pad.active = true;
  }

  separateCars(state.cars);
  updatePositions();
  updateEffects(dt, player, input);
  sound.setEngine(
    Math.min(1, Math.abs(player.speed) / PHYSICS.nitroMax),
    player.throttle,
    player.drifting,
  );

  // The player's race ends shortly after crossing the line, once the
  // fanfare has had a beat. Rivals keep their recorded times.
  if (player.finished && state.raceTime >= state.resultsAt) {
    state.phase = 'results';
    spawnConfetti();
  }
}

function updateEffects(dt, player, input) {
  // Skid marks from the player's rear wheels while drifting.
  if (player.drifting && Math.abs(player.speed) > 200) {
    const backX = player.x - Math.cos(player.angle) * 20;
    const backY = player.y - Math.sin(player.angle) * 20;
    const nx = Math.cos(player.angle + Math.PI / 2);
    const ny = Math.sin(player.angle + Math.PI / 2);
    for (const side of [-1, 1]) {
      state.skids.push({
        x1: backX + nx * side * 15,
        y1: backY + ny * side * 15,
        x2: backX + nx * side * 15 - Math.cos(player.angle) * player.speed * dt,
        y2: backY + ny * side * 15 - Math.sin(player.angle) * player.speed * dt,
        life: 1,
      });
    }
    if (state.skids.length > 500) state.skids.splice(0, state.skids.length - 500);
  }
  for (const mark of state.skids) mark.life -= dt * 0.22;
  state.skids = state.skids.filter((mark) => mark.life > 0);

  // Dust puffs when the player runs off the asphalt.
  if (player.offTrack && Math.abs(player.speed) > 120 && Math.random() < 0.6) {
    state.particles.push({
      x: player.x + (Math.random() - 0.5) * 30,
      y: player.y + (Math.random() - 0.5) * 30,
      size: 8 + Math.random() * 10,
      life: 0.8,
      color: '#d8c9a3',
      vy: 0,
    });
  }
  // Confetti keeps falling on the results screen.
  if (state.phase === 'results' && Math.random() < 0.35) {
    state.particles.push({
      x: state.cars[0].x + (Math.random() - 0.5) * 700,
      y: state.cars[0].y - 320 + (Math.random() - 0.5) * 80,
      size: 5 + Math.random() * 6,
      life: 1.4,
      color: ['#ffcf3d', '#e5484d', '#3d8bff', '#4ade80', '#ff8ad8'][Math.floor(Math.random() * 5)],
      vy: 90,
    });
  }
  for (const p of state.particles) {
    p.life -= dt * 0.9;
    p.y += (p.vy || 0) * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function spawnConfetti() {
  for (let i = 0; i < 90; i++) {
    state.particles.push({
      x: state.cars[0].x + (Math.random() - 0.5) * 500,
      y: state.cars[0].y - 260 - Math.random() * 120,
      size: 5 + Math.random() * 6,
      life: 1.2 + Math.random() * 0.6,
      color: ['#ffcf3d', '#e5484d', '#3d8bff', '#4ade80', '#ff8ad8'][Math.floor(Math.random() * 5)],
      vy: 90,
    });
  }
}

// ---- screenshot presets: real game states, rendered by the game itself ----

function applyShotPreset() {
  if (SHOT === 'start') {
    state.phase = 'countdown';
    state.countdownMs = 2400;
    return;
  }
  if (SHOT === 'race') {
    state.phase = 'race';
    state.raceTime = 52.4;
    // The beach straight: fast, clean racing with the whole field in view.
    teleportCar(state.cars[0], 100, 1, 430);
    teleportCar(state.cars[1], 142, 1, 445);
    teleportCar(state.cars[2], 62, 1, 415);
    teleportCar(state.cars[3], 30, 1, 400);
    state.cars[0].bestLapTime = 48.213;
    state.cars[0].lapStart = 52.4;
    updatePositions();
    return;
  }
  if (SHOT === 'finish') {
    state.phase = 'results';
    state.raceTime = 169.3;
    const results = [
      { car: state.cars[1], time: 158.412, best: 47.903 },
      { car: state.cars[0], time: 161.238, best: 48.213 },
      { car: state.cars[2], time: 164.871, best: 49.105 },
      { car: state.cars[3], time: 169.3, best: 49.842 },
    ];
    for (const entry of results) {
      teleportCar(entry.car, 30, LAPS_TO_WIN, 120);
      entry.car.finished = true;
      entry.car.finishTime = entry.time;
      entry.car.bestLapTime = entry.best;
      entry.car.lapStart = 0;
    }
    updatePositions();
    spawnConfetti();
  }
}

// ---- the frame loop ----

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt);
  if (state.phase === 'results' || state.phase === 'menu') sound.setEngine(0, 0, false);
  const player = state.cars[0];
  renderer.updateCamera(player);
  renderer.beginFrame();
  renderer.drawWorld(now, state.pads);
  renderer.drawSkids(renderer.ctx, state.skids);
  renderer.drawParticles(renderer.ctx, state.particles);
  for (const car of state.cars) renderer.drawCar(renderer.ctx, car, car === player);
  if (state.phase === 'menu') renderer.drawMenu();
  if (state.phase === 'countdown') {
    renderer.drawHud(state);
    renderer.drawCountdown(Math.max(0, state.countdownMs));
  }
  if (state.phase === 'race') renderer.drawHud(state);
  if (state.phase === 'results') renderer.drawResults(state);
  if (state.paused && state.phase === 'race') {
    const ctx = renderer.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(8, 12, 18, 0.6)';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to resume', CANVAS.width / 2, CANVAS.height / 2);
  }
  window.__raceReady = true;
  requestAnimationFrame(frame);
}

applyShotPreset();
updatePositions();
requestAnimationFrame(frame);

// Test hooks for the headless playthrough: the real state, read live.
window.__race = {
  get phase() { return state.phase; },
  get lap() { return state.cars[0].lap; },
  get raceTime() { return state.raceTime; },
  get playerDistance() { return state.cars[0].distance; },
  get playerFinished() { return state.cars[0].finished; },
  get playerSpeed() { return state.cars[0].speed; },
  get positions() { return state.positions.map((car) => car.def.name); },
};
