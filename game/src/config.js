// Ember Coast Grand Prix — every tunable number in one place.
//
// One job: the track shape, the car roster, the physics constants and the
// colours, so balancing the game never means hunting through the physics
// or the renderer. Nothing here touches the DOM or the canvas.

export const GAME_NAME = 'Ember Coast Grand Prix';
export const TRACK_NAME = 'Karang Api Circuit';
export const TRACK_TAGLINE = 'Three laps around a volcanic island';
export const LAPS_TO_WIN = 3;

// The island the circuit is drawn on, in world pixels.
export const WORLD = { width: 2600, height: 1800 };

// Half the asphalt width; cars further than this from the centreline
// are off the track and slow down.
export const TRACK_HALF_WIDTH = 62;

// How many samples the centreline spline is cut into. Lap progress,
// checkpoints and the minimap all count in these samples.
export const SAMPLES = 720;

// Checkpoints a car must pass, in order, before a lap counts.
export const CHECKPOINTS = [180, 360, 540];

// The circuit itself: a closed loop through a harbour hairpin, a long
// beach straight, a volcano switchback and a palm-lined final corner.
// An original shape, drawn for this game only.
export const CONTROL_POINTS = [
  [520, 420], [980, 280], [1500, 300], [1950, 380],
  [2150, 700], [1980, 1050], [2140, 1380], [1700, 1560],
  [1250, 1420], [900, 1560], [480, 1400], [380, 1000],
  [560, 700], [360, 560],
];

// Track samples where a nitro pad sits. A pad refills after 8 seconds.
export const NITRO_PADS = [90, 270, 450, 630];

// The four cars on the grid. The player is the yellow one; the three
// rivals each have their own colour, racing line offset and skill, so
// they drive differently instead of in a train.
export const CARS = [
  { name: 'You', color: '#ffcf3d', dark: '#b97f00', skill: 1.0, offset: 0, player: true },
  { name: 'Mira', color: '#e5484d', dark: '#8f1d20', skill: 0.96, offset: -26, player: false },
  { name: 'Bram', color: '#3d8bff', dark: '#1c4f9e', skill: 0.93, offset: 26, player: false },
  { name: 'Sari', color: '#4ade80', dark: '#1d7a3a', skill: 0.9, offset: -12, player: false },
];

export const PHYSICS = {
  accel: 360, // px per second squared, on the throttle
  brake: 640, // px per second squared, on the brake
  reverseMax: 190, // fastest the car rolls backwards
  maxSpeed: 560, // top speed on asphalt, px per second
  nitroMax: 790, // top speed while a nitro boost burns
  offTrackMax: 235, // top speed on grass or sand
  turnRate: 2.75, // radians per second at full lock
  grip: 9.0, // how fast sideways slide dies out on asphalt
  driftGrip: 3.4, // how fast it dies out while drifting
  nitroSeconds: 2.2, // how long one pad's boost lasts
};

// The canvas is a fixed 1280 by 720 stage; the camera pans over the island.
export const CANVAS = { width: 1280, height: 720 };
export const CAMERA_ZOOM = 0.82;

// Colours for the island: sea, sand, grass, asphalt and the kerbs.
export const PALETTE = {
  sea: '#1b6f8f',
  seaDeep: '#155a75',
  sand: '#e8d5a3',
  grass: '#5da24a',
  grassDark: '#4c8a3d',
  asphalt: '#3a3f47',
  asphaltEdge: '#2c3038',
  kerbRed: '#d8443c',
  kerbWhite: '#f2f0e8',
  lineWhite: '#f5f3ea',
  startLine: '#111111',
};
