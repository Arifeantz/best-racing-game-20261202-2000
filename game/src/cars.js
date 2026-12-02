// The cars: one physics model for the player and the three rivals,
// plus the lap, checkpoint and position bookkeeping. One job: how a
// car moves and how a race is scored. No drawing, no input, no sound.

import { CHECKPOINTS, LAPS_TO_WIN, PHYSICS, SAMPLES, TRACK_HALF_WIDTH } from './config.js';

// Keep an angle in the range -PI..PI so steering never spins the long way.
function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export class RaceCar {
  constructor(def, track, gridSlot) {
    this.def = def;
    this.track = track;
    this.gridSlot = gridSlot;
    this.reset();
  }

  reset() {
    const pose = this.track.gridPose(this.gridSlot);
    this.x = pose.x;
    this.y = pose.y;
    this.angle = pose.angle;
    this.speed = 0; // forward speed along the heading, px per second
    this.slide = 0; // sideways speed, px per second (drift)
    this.trackIndex = pose.index;
    this.distance = 0; // samples travelled along the centreline, continuous
    this.lapBase = 0; // distance where the current lap began
    this.lap = 1;
    this.lapStart = 0; // race clock when the current lap began
    this.raceClock = 0; // set by the game loop before each update
    this.lastLapTime = null;
    this.bestLapTime = null;
    this.checkpoint = 0; // next checkpoint index to pass this lap
    this.finished = false;
    this.finishTime = null;
    this.nitro = 0; // seconds of boost left
    this.nitroGauge = 50; // 0..100, pads refill it
    this.offTrack = false;
    this.drifting = false;
    this.throttle = 0;
  }

  // One physics step. `input` is { up, down, left, right, nitro } for
  // the player, or an AI decision of the same shape for a rival.
  update(dt, input) {
    if (this.finished) {
      // A finished car coasts to a gentle stop past the line.
      this.speed = Math.max(0, this.speed - PHYSICS.brake * dt * 0.5);
    } else if (input.up) {
      this.speed += PHYSICS.accel * dt;
      this.throttle = 1;
    } else if (input.down) {
      this.speed -= this.speed > 20 ? PHYSICS.brake * dt : PHYSICS.accel * 0.6 * dt;
      this.throttle = 0.4;
    } else {
      this.speed -= Math.sign(this.speed) * 90 * dt;
      if (Math.abs(this.speed) < 4) this.speed = 0;
      this.throttle = 0;
    }

    // Nitro: only while the gauge holds charge and the car moves.
    const boosting = input.nitro && this.nitro > 0 && this.speed > 60;
    if (boosting) this.nitro -= dt;

    const near = this.track.nearestIndex(this.x, this.y, this.trackIndex);
    this.trackIndex = near.index;
    // Off the asphalt means past the kerb, not merely touching it.
    this.offTrack = near.distance > TRACK_HALF_WIDTH + 12;

    const topSpeed = boosting
      ? PHYSICS.nitroMax
      : this.offTrack
        ? PHYSICS.offTrackMax
        : PHYSICS.maxSpeed * this.def.skill;
    if (this.speed > topSpeed) this.speed = Math.max(topSpeed, this.speed - 500 * dt);
    if (this.speed < -PHYSICS.reverseMax) this.speed = -PHYSICS.reverseMax;

    // Steering bites harder the faster the car goes, until the tyres
    // give up and the tail steps out into a drift.
    const steerAmount = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    const speedFactor = Math.min(1, Math.abs(this.speed) / 260);
    const gripNow = this.offTrack ? PHYSICS.driftGrip * 0.7 : PHYSICS.grip;
    this.drifting = Math.abs(steerAmount) === 1 && Math.abs(this.speed) > 330 && !this.offTrack;
    const turn = steerAmount * PHYSICS.turnRate * speedFactor * (this.drifting ? 1.25 : 1);
    this.angle += turn * dt * Math.sign(this.speed || 1);

    // Velocity is heading plus a sideways slide that grip bleeds away.
    const grip = this.drifting ? PHYSICS.driftGrip : gripNow;
    this.slide -= this.slide * Math.min(1, grip * dt);
    this.slide += turn * this.speed * 0.32 * dt;
    const vx = Math.cos(this.angle) * this.speed - Math.sin(this.angle) * this.slide;
    const vy = Math.sin(this.angle) * this.speed + Math.cos(this.angle) * this.slide;
    this.x += vx * dt;
    this.y += vy * dt;

    this.updateProgress();
  }

  // Advance the lap bookkeeping from the centreline distance travelled.
  updateProgress() {
    const near = this.track.nearestIndex(this.x, this.y, this.trackIndex);
    let delta = near.index - this.trackIndex;
    if (delta > SAMPLES / 2) delta -= SAMPLES;
    if (delta < -SAMPLES / 2) delta += SAMPLES;
    this.trackIndex = near.index;
    // Only count forward motion along the track; reversing over the
    // line must not steal a lap.
    if (delta > 0) this.distance += delta;

    if (this.finished) return;
    const nextCheckpoint = CHECKPOINTS[this.checkpoint];
    if (nextCheckpoint !== undefined && this.distance >= this.lapBase + nextCheckpoint) {
      this.checkpoint++;
    }
    if (this.distance >= this.lapBase + SAMPLES) {
      if (this.checkpoint >= CHECKPOINTS.length) {
        // A clean lap: record its time and open the next one.
        const lapTime = this.raceClock - this.lapStart;
        this.lastLapTime = lapTime;
        if (this.bestLapTime === null || lapTime < this.bestLapTime) this.bestLapTime = lapTime;
        this.lap++;
        this.lapStart = this.raceClock;
        this.lapBase += SAMPLES;
        this.checkpoint = 0;
        if (this.lap > LAPS_TO_WIN) {
          this.finished = true;
          this.lap = LAPS_TO_WIN;
        }
      } else {
        // Crossed the line without every checkpoint: the lap does not
        // count, so this lap is abandoned and a fresh attempt starts
        // from the line, with the lap number unchanged.
        this.lapBase += SAMPLES;
        this.checkpoint = 0;
      }
    }
  }

  // The AI driver: chase a point ahead on the racing line, and pick a
  // target speed from how sharp the corner ahead is, so it brakes
  // early for hairpins and stays flat out on the straights. Returns
  // the same input shape the player uses, so one update() serves both.
  aiDrive(now) {
    const lookahead = 26 + Math.abs(this.speed) * 0.045;
    const targetIndex = this.trackIndex + lookahead;
    const [tx, ty] = this.track.pointAt(targetIndex);
    const heading = this.track.headingAt(targetIndex);
    const nx = Math.cos(heading + Math.PI / 2);
    const ny = Math.sin(heading + Math.PI / 2);
    const aimX = tx + nx * this.def.offset;
    const aimY = ty + ny * this.def.offset;
    const wantAngle = Math.atan2(aimY - this.y, aimX - this.x);
    const diff = wrapAngle(wantAngle - this.angle);

    // How sharp is the corner coming up? Compare the heading just
    // ahead with the heading further on, and cap the speed for it.
    const aheadHeading = this.track.headingAt(this.trackIndex + 60);
    const nearHeading = this.track.headingAt(this.trackIndex + 8);
    const sharpness = Math.abs(wrapAngle(aheadHeading - nearHeading));
    const cornerFactor = sharpness > 0.55 ? 0.42 : sharpness > 0.32 ? 0.68 : 1;
    const targetSpeed = PHYSICS.maxSpeed * this.def.skill * cornerFactor;

    const input = {
      up: this.speed < targetSpeed,
      down: this.speed > targetSpeed + 50 || Math.abs(diff) > 1.0,
      left: diff < -0.06,
      right: diff > 0.06,
      nitro: false,
    };
    // Never let braking turn into reversing: at low speed a rival
    // creeps forward through the hairpin instead of backing up.
    if (this.speed < 20) {
      input.down = false;
      input.up = true;
    }
    if (this.nitroGauge > 70 && sharpness < 0.2 && Math.abs(diff) < 0.2) {
      input.nitro = true;
    }
    return input;
  }

  // How far the car has come in the whole race, for positions.
  raceProgress() {
    if (this.finished) return LAPS_TO_WIN * SAMPLES + 1000 - (this.finishTime ?? 0);
    return this.distance;
  }
}

// Push two overlapping cars apart so the field cannot drive through
// each other on the grid or in a corner.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = 44;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        a.speed *= 0.985;
        b.speed *= 0.985;
      }
    }
  }
}
