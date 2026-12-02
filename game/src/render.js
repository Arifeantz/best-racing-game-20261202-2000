// Drawing: the island, the track, the cars, the particles and every
// screen — menu, countdown, HUD, minimap and results. One job: what
// the player sees. It never changes the race state, it only reads it.

import { CANVAS, CAMERA_ZOOM, PALETTE, TRACK_HALF_WIDTH, WORLD } from './config.js';

// A tiny seeded random so the trees and rocks sit in the same places
// every run, without shipping an asset file.
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.camera = { x: WORLD.width / 2, y: WORLD.height / 2 };
    this.decorations = this.scatterDecorations();
  }

  scatterDecorations() {
    const rand = mulberry32(20261203);
    const items = [];
    for (let i = 0; i < 90; i++) {
      const x = 120 + rand() * (WORLD.width - 240);
      const y = 120 + rand() * (WORLD.height - 240);
      const near = this.track.nearestIndex(x, y, 0);
      if (near.distance < 150) continue;
      // Keep the infield volcano clear of trees.
      if (Math.hypot(x - 1300, y - 900) < 260) continue;
      items.push({ kind: rand() < 0.72 ? 'palm' : 'rock', x, y, size: 14 + rand() * 18, wobble: rand() * Math.PI * 2 });
    }
    return items;
  }

  // Follow the player, clamped so the camera never shows past the island.
  updateCamera(follow) {
    const viewW = CANVAS.width / CAMERA_ZOOM;
    const viewH = CANVAS.height / CAMERA_ZOOM;
    this.camera.x = Math.max(viewW / 2 - 160, Math.min(WORLD.width - viewW / 2 + 160, follow.x));
    this.camera.y = Math.max(viewH / 2 - 160, Math.min(WORLD.height - viewH / 2 + 160, follow.y));
  }

  beginFrame() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, CANVAS.width, CANVAS.height);
    ctx.setTransform(
      CAMERA_ZOOM, 0, 0, CAMERA_ZOOM,
      CANVAS.width / 2 - this.camera.x * CAMERA_ZOOM,
      CANVAS.height / 2 - this.camera.y * CAMERA_ZOOM,
    );
  }

  drawWorld(now, nitroPads) {
    const ctx = this.ctx;
    const viewW = CANVAS.width / CAMERA_ZOOM;
    const viewH = CANVAS.height / CAMERA_ZOOM;
    const left = this.camera.x - viewW / 2 - 80;
    const top = this.camera.y - viewH / 2 - 80;

    // Sea, then the sandy island, then the grass infield.
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(left, top, viewW + 160, viewH + 160);
    ctx.fillStyle = PALETTE.seaDeep;
    for (let i = 0; i < 26; i++) {
      const wx = ((i * 397) % WORLD.width) + 60;
      const wy = ((i * 211) % WORLD.height) + 40;
      ctx.beginPath();
      ctx.arc(wx, wy, 26 + (i % 3) * 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.sand;
    roundRect(ctx, 60, 60, WORLD.width - 120, WORLD.height - 120, 220);
    ctx.fill();
    ctx.fillStyle = PALETTE.grass;
    roundRect(ctx, 130, 130, WORLD.width - 260, WORLD.height - 260, 180);
    ctx.fill();
    // Mown stripes across the infield grass, for depth.
    ctx.fillStyle = PALETTE.grassDark;
    for (let y = 130; y < WORLD.height - 130; y += 120) {
      ctx.fillRect(130, y, WORLD.width - 260, 52);
    }

    this.drawVolcano(ctx, now);
    this.drawDecorations(ctx);
    this.drawTrack(ctx, now, nitroPads);
  }

  drawVolcano(ctx, now) {
    const cx = 1300;
    const cy = 900;
    // The island's volcano, smoking gently in the infield.
    ctx.fillStyle = '#8a6f5c';
    ctx.beginPath();
    ctx.moveTo(cx - 190, cy + 130);
    ctx.lineTo(cx, cy - 150);
    ctx.lineTo(cx + 190, cy + 130);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6e5646';
    ctx.beginPath();
    ctx.moveTo(cx - 60, cy - 72);
    ctx.lineTo(cx, cy - 150);
    ctx.lineTo(cx + 60, cy - 72);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff5a2a';
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy - 96);
    ctx.lineTo(cx, cy - 150);
    ctx.lineTo(cx + 34, cy - 96);
    ctx.closePath();
    ctx.fill();
    // Drifting smoke puffs.
    ctx.fillStyle = 'rgba(240, 240, 235, 0.35)';
    for (let i = 0; i < 3; i++) {
      const age = (now / 1400 + i / 3) % 1;
      ctx.beginPath();
      ctx.arc(cx + Math.sin(now / 900 + i) * 18 + age * 26, cy - 170 - age * 90, 8 + age * 14, 0, Math.PI * 2);
      ctx.fill();
    }
    // A small crater lake at the volcano's foot.
    ctx.fillStyle = '#3f9db8';
    ctx.beginPath();
    ctx.ellipse(cx + 150, cy + 150, 90, 46, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  drawDecorations(ctx) {
    for (const item of this.decorations) {
      if (item.kind === 'rock') {
        ctx.fillStyle = '#9a938a';
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#b5aea4';
        ctx.beginPath();
        ctx.arc(item.x - 4, item.y - 5, item.size * 0.32, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Palm: a trunk leaning into the sea breeze and a star of fronds.
        ctx.strokeStyle = '#7a5a34';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(item.x, item.y);
        ctx.lineTo(item.x + Math.cos(item.wobble) * 12, item.y - item.size);
        ctx.stroke();
        ctx.fillStyle = '#2f7d32';
        const topX = item.x + Math.cos(item.wobble) * 12;
        const topY = item.y - item.size;
        for (let f = 0; f < 6; f++) {
          const a = (f / 6) * Math.PI * 2 + item.wobble;
          ctx.beginPath();
          ctx.ellipse(topX + Math.cos(a) * item.size * 0.55, topY + Math.sin(a) * item.size * 0.45, item.size * 0.62, 7, a, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  drawTrack(ctx, now, nitroPads) {
    const pts = this.track.points;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };
    // Asphalt with a darker shoulder, then the dashed centre line.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 10;
    path();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    path();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(245, 243, 234, 0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    path();
    ctx.stroke();
    ctx.setLineDash([]);

    // Red-and-white kerbs on both edges, one block per stretch.
    for (let i = 0; i < pts.length; i += 8) {
      const heading = this.track.headings[i];
      const nx = Math.cos(heading + Math.PI / 2);
      const ny = Math.sin(heading + Math.PI / 2);
      const red = Math.floor(i / 8) % 2 === 0;
      ctx.fillStyle = red ? PALETTE.kerbRed : PALETTE.kerbWhite;
      for (const side of [-1, 1]) {
        const ex = pts[i][0] + nx * side * (TRACK_HALF_WIDTH + 2);
        const ey = pts[i][1] + ny * side * (TRACK_HALF_WIDTH + 2);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(heading);
        ctx.fillRect(-13, -6, 26, 12);
        ctx.restore();
      }
    }

    this.drawFinishLine(ctx);
    this.drawNitroPads(ctx, now, nitroPads);
  }

  drawFinishLine(ctx) {
    const pose = this.track.finishPose();
    const square = 13;
    // A checkered band across the asphalt: the line that means something.
    for (let row = -2; row < 2; row++) {
      for (let col = -5; col < 5; col++) {
        const across = col * square;
        const along = row * square;
        ctx.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f3ea';
        ctx.save();
        ctx.translate(pose.x, pose.y);
        ctx.rotate(pose.angle);
        ctx.fillRect(along - square / 2, across, square, square);
        ctx.restore();
      }
    }
    // A chequered gantry banner above the line.
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.angle);
    ctx.fillStyle = '#20242c';
    ctx.fillRect(-8, -TRACK_HALF_WIDTH - 26, 16, 14);
    ctx.fillRect(-8, TRACK_HALF_WIDTH + 12, 16, 14);
    ctx.fillStyle = '#ffcf3d';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', 0, -TRACK_HALF_WIDTH - 34);
    ctx.restore();
  }

  drawNitroPads(ctx, now, nitroPads) {
    for (const pad of nitroPads) {
      if (!pad.active) continue;
      const [x, y] = this.track.pointAt(pad.index);
      const heading = this.track.headingAt(pad.index);
      const pulse = 0.55 + Math.sin(now / 160) * 0.25;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(heading);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#19d3ff';
      ctx.beginPath();
      ctx.moveTo(-16, -30);
      ctx.lineTo(16, -30);
      ctx.lineTo(26, 0);
      ctx.lineTo(16, 30);
      ctx.lineTo(-16, 30);
      ctx.lineTo(-26, 0);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#062a38';
      ctx.font = 'bold 13px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('N2O', 0, 5);
      ctx.restore();
    }
  }

  drawSkids(ctx, skids) {
    ctx.strokeStyle = 'rgba(20, 20, 24, 0.5)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (const mark of skids) {
      ctx.globalAlpha = Math.max(0, mark.life);
      ctx.beginPath();
      ctx.moveTo(mark.x1, mark.y1);
      ctx.lineTo(mark.x2, mark.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawParticles(ctx, particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + p.life * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawCar(ctx, car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Nitro flame behind the car while a boost burns.
    if (car.nitro > 0) {
      ctx.fillStyle = '#ff9d00';
      ctx.beginPath();
      ctx.moveTo(-22, -8);
      ctx.lineTo(-38 - Math.random() * 12, 0);
      ctx.lineTo(-22, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe14d';
      ctx.beginPath();
      ctx.moveTo(-22, -5);
      ctx.lineTo(-32 - Math.random() * 8, 0);
      ctx.lineTo(-22, 5);
      ctx.closePath();
      ctx.fill();
    }
    // Wheels.
    ctx.fillStyle = '#14161a';
    ctx.fillRect(-16, -22, 12, 7);
    ctx.fillRect(-16, 15, 12, 7);
    ctx.fillRect(10, -22, 12, 7);
    ctx.fillRect(10, 15, 12, 7);
    // Body: a rounded wedge with a nose, a cockpit and a racing stripe.
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(16, -17);
    ctx.lineTo(-18, -17);
    ctx.quadraticCurveTo(-26, -17, -26, -9);
    ctx.lineTo(-26, 9);
    ctx.quadraticCurveTo(-26, 17, -18, 17);
    ctx.lineTo(16, 17);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = car.def.dark;
    ctx.fillRect(-4, -17, 6, 34);
    ctx.fillStyle = '#1c2733';
    ctx.beginPath();
    ctx.moveTo(12, -11);
    ctx.lineTo(2, -11);
    ctx.lineTo(-2, 11);
    ctx.lineTo(12, 11);
    ctx.closePath();
    ctx.fill();
    // Headlights and a rear wing.
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(22, -12, 4, 5);
    ctx.fillRect(22, 7, 4, 5);
    ctx.fillStyle = car.def.dark;
    ctx.fillRect(-28, -19, 5, 38);
    // The player's car wears a white ring and its name, so the eye
    // finds it instantly in a busy frame.
    if (isPlayer) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 34, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    if (isPlayer) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', car.x, car.y - 34);
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.font = 'bold 13px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(car.def.name.toUpperCase(), car.x, car.y - 34);
    }
  }

  // ---- screens drawn in screen space (no camera transform) ----

  drawHud(state) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const player = state.cars[0];
    const position = state.positions.indexOf(player) + 1;
    const speedKmh = Math.round(Math.abs(player.speed) * 0.32);
    ctx.fillStyle = 'rgba(12, 16, 22, 0.78)';
    roundRect(ctx, 14, 12, 660, 74, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, 3)}/3`, 30, 46);
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#ffcf3d';
    ctx.fillText(`POS ${position}/4`, 30, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(formatTime(state.raceTime), 400, 48);
    ctx.font = '16px Arial, sans-serif';
    ctx.fillStyle = '#c9d2dc';
    ctx.fillText(`BEST ${formatTime(player.bestLapTime)}`, 400, 72);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.fillText(`${speedKmh}`, 640, 50);
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillStyle = '#c9d2dc';
    ctx.fillText('km/h', 640, 72);

    // Nitro gauge, bottom left.
    ctx.fillStyle = 'rgba(12, 16, 22, 0.78)';
    roundRect(ctx, 14, CANVAS.height - 58, 260, 46, 10);
    ctx.fill();
    ctx.fillStyle = '#19d3ff';
    const gaugeW = 150 * Math.max(0, Math.min(1, player.nitroGauge / 100));
    roundRect(ctx, 96, CANVAS.height - 46, gaugeW, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('NITRO', 26, CANVAS.height - 33);
    ctx.fillStyle = '#c9d2dc';
    ctx.font = '12px Arial, sans-serif';
    ctx.fillText(player.nitro > 0 ? 'BOOST!' : 'Shift: boost', 26, CANVAS.height - 18);

    if (player.offTrack && state.phase === 'race') {
      ctx.fillStyle = '#ff5a4d';
      ctx.font = 'bold 22px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOWING DOWN', CANVAS.width / 2, 118);
    }
    this.drawMinimap(state);
  }

  drawMinimap(state) {
    const ctx = this.ctx;
    const w = 210;
    const h = 146;
    const x0 = CANVAS.width - w - 14;
    const y0 = CANVAS.height - h - 14;
    ctx.fillStyle = 'rgba(12, 16, 22, 0.78)';
    roundRect(ctx, x0, y0, w, h, 10);
    ctx.fill();
    const sx = (w - 24) / WORLD.width;
    const sy = (h - 24) / WORLD.height;
    const scale = Math.min(sx, sy);
    const ox = x0 + 12;
    const oy = y0 + 12;
    ctx.strokeStyle = '#8a939e';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const pts = this.track.points;
    for (let i = 0; i < pts.length; i += 4) {
      const px = ox + pts[i][0] * scale;
      const py = oy + pts[i][1] * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    // Finish line tick on the minimap.
    const finish = this.track.finishPose();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + finish.x * scale - 3, oy + finish.y * scale - 3, 6, 6);
    for (const car of state.cars) {
      ctx.fillStyle = car.def.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * scale, oy + car.y * scale, car === state.cars[0] ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (car === state.cars[0]) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#c9d2dc';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('KARANG API CIRCUIT', x0 + 10, y0 + h - 8);
  }

  drawCountdown(countdownMs) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const seconds = Math.ceil(countdownMs / 1000);
    const label = countdownMs <= 0 ? 'GO!' : String(seconds);
    // Three starting lights above the number.
    for (let i = 0; i < 3; i++) {
      const lit = seconds <= 3 - i;
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(CANVAS.width / 2 - 52 + i * 52, 190, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.font = 'bold 120px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(label, CANVAS.width / 2, 360);
    ctx.fillStyle = countdownMs <= 0 ? '#4ade80' : '#ffffff';
    ctx.fillText(label, CANVAS.width / 2, 360);
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Hold W or ↑ to launch — Shift for nitro', CANVAS.width / 2, 420);
  }

  drawMenu() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(8, 12, 18, 0.62)';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffcf3d';
    ctx.font = 'bold 64px Arial, sans-serif';
    ctx.fillText('EMBER COAST', CANVAS.width / 2, 170);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px Arial, sans-serif';
    ctx.fillText('GRAND PRIX', CANVAS.width / 2, 240);
    ctx.fillStyle = '#c9d2dc';
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText('Karang Api Circuit  •  3 laps around a volcanic island  •  4 cars  •  nitro pads', CANVAS.width / 2, 290);
    ctx.fillStyle = '#ffffff';
    ctx.font = '18px Arial, sans-serif';
    ctx.fillText('W / ↑ accelerate   •   S / ↓ brake & reverse   •   A D / ← → steer   •   Shift nitro   •   R restart', CANVAS.width / 2, 340);
    ctx.fillText('Brake early for the hairpins — cut a checkpoint and the lap does not count.', CANVAS.width / 2, 372);
    // Start button, hit-tested by main.js.
    ctx.fillStyle = '#ffcf3d';
    roundRect(ctx, CANVAS.width / 2 - 150, 420, 300, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#1c1c1c';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText('START RACE', CANVAS.width / 2, 461);
    ctx.fillStyle = '#c9d2dc';
    ctx.font = '16px Arial, sans-serif';
    ctx.fillText('or press Enter', CANVAS.width / 2, 516);
  }

  drawResults(state) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(8, 12, 18, 0.72)';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
    const panelW = 640;
    const panelH = 420;
    const px = (CANVAS.width - panelW) / 2;
    const py = (CANVAS.height - panelH) / 2;
    ctx.fillStyle = '#141a22';
    roundRect(ctx, px, py, panelW, panelH, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffcf3d';
    ctx.lineWidth = 3;
    roundRect(ctx, px, py, panelW, panelH, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffcf3d';
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.fillText('RACE COMPLETE', CANVAS.width / 2, py + 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px Arial, sans-serif';
    const ordered = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.raceProgress() - a.raceProgress();
    });
    ordered.forEach((car, i) => {
      const y = py + 116 + i * 46;
      const isPlayer = car === state.cars[0];
      ctx.fillStyle = isPlayer ? '#ffcf3d' : '#ffffff';
      ctx.textAlign = 'left';
      ctx.font = 'bold 22px Arial, sans-serif';
      ctx.fillText(`${i + 1}.`, px + 36, y);
      ctx.fillText(car.def.name + (isPlayer ? ' (you)' : ''), px + 84, y);
      ctx.textAlign = 'right';
      ctx.fillText(formatTime(car.finishTime ?? state.raceTime), px + panelW - 150, y);
      ctx.font = '16px Arial, sans-serif';
      ctx.fillStyle = '#c9d2dc';
      ctx.fillText(`best ${formatTime(car.bestLapTime)}`, px + panelW - 36, y);
    });
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '18px Arial, sans-serif';
    const player = state.cars[0];
    const playerPlace = ordered.indexOf(player) + 1;
    ctx.fillText(`You finished P${playerPlace} — best lap ${formatTime(player.bestLapTime)}`, CANVAS.width / 2, py + 316);
    ctx.fillStyle = '#ffcf3d';
    roundRect(ctx, CANVAS.width / 2 - 130, py + 336, 260, 52, 10);
    ctx.fill();
    ctx.fillStyle = '#1c1c1c';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText('RACE AGAIN  (R)', CANVAS.width / 2, py + 370);
  }
}
