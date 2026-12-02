// The circuit: a closed Catmull-Rom spline through the control points,
// sampled into a dense centreline the cars, the renderer and the lap
// logic all share. One job: geometry. No drawing, no input, no sound.

import { CONTROL_POINTS, SAMPLES, TRACK_HALF_WIDTH } from './config.js';

// Catmull-Rom interpolation between p1 and p2, with p0 and p3 as neighbours.
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline into SAMPLES evenly spaced centreline points.
function sampleCentreline() {
  const n = CONTROL_POINTS.length;
  const perSegment = SAMPLES / n;
  const points = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let k = 0; k < perSegment; k++) {
      points.push(catmullRom(p0, p1, p2, p3, k / perSegment));
    }
  }
  return points;
}

export class Track {
  constructor() {
    this.points = sampleCentreline();
    this.count = this.points.length;
    // Heading of the centreline at every sample, for the start grid,
    // the AI racing line and the finish-line drawing.
    this.headings = this.points.map((_, i) => {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.count];
      return Math.atan2(b[1] - a[1], b[0] - a[0]);
    });
  }

  // Centreline point at a (possibly fractional) sample index.
  pointAt(index) {
    const i = ((Math.floor(index) % this.count) + this.count) % this.count;
    const j = (i + 1) % this.count;
    const f = index - Math.floor(index);
    const a = this.points[i];
    const b = this.points[j];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  }

  headingAt(index) {
    const i = ((Math.floor(index) % this.count) + this.count) % this.count;
    return this.headings[i];
  }

  // Nearest centreline sample to (x, y), searched in a window around
  // the car's last known sample so it costs almost nothing per frame.
  nearestIndex(x, y, guess) {
    const window = 28;
    let best = guess;
    let bestDist = Infinity;
    for (let d = -window; d <= window; d++) {
      const i = (((guess + d) % this.count) + this.count) % this.count;
      const p = this.points[i];
      const dx = p[0] - x;
      const dy = p[1] - y;
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    return { index: best, distance: Math.sqrt(bestDist) };
  }

  // True when the point is on the asphalt, kerb included.
  isOnTrack(x, y, guess) {
    return this.nearestIndex(x, y, guess).distance <= TRACK_HALF_WIDTH + 12;
  }

  // Where a car starts: on the grid just behind the finish line, in
  // its slot, facing down the main straight.
  gridPose(slot) {
    const behind = 46 + Math.floor(slot / 2) * 52;
    const lateral = slot % 2 === 0 ? -30 : 30;
    const index = (this.count - behind + this.count) % this.count;
    const [cx, cy] = this.pointAt(index);
    const heading = this.headingAt(index);
    const nx = Math.cos(heading + Math.PI / 2);
    const ny = Math.sin(heading + Math.PI / 2);
    return {
      x: cx + nx * lateral,
      y: cy + ny * lateral,
      angle: heading,
      index,
    };
  }

  // The finish line sits across the track at sample 0.
  finishPose() {
    const [x, y] = this.pointAt(0);
    return { x, y, angle: this.headingAt(0) };
  }
}
