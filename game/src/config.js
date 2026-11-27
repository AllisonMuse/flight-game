// Skyline Courier 3D — configuration: world, flight tuning, campaign, hangar, feats.
// Every number the game balances on lives here, so tuning never means hunting
// through the engine. All original content: islands, people and sorties invented
// for this game.

export const WORLD = {
  size: 4200,            // world is size x size metres, centred on 0,0
  seaLevel: 0,
  maxTerrain: 260,       // tallest peak (the volcano on Merapi)
  fogNear: 900,          // fog starts here (metres from camera)
  fogFar: 4200,          // fully fogged here
};

// Island bumps: [x, z, radius, height, kind]
// kind drives the palette: 'home' (runway island), 'green', 'rock', 'volcano', 'town'
export const ISLANDS = [
  { x: 0, z: 0, r: 620, h: 46, kind: 'home' },       // Tanoa — home strip, hangar, village
  { x: 1050, z: -750, r: 520, h: 120, kind: 'green' }, // Merapi — volcano island
  { x: -1150, z: -650, r: 480, h: 88, kind: 'rock' },  // Karst — cliffs and pinnacles
  { x: -900, z: 1050, r: 560, h: 60, kind: 'green' },  // Lenta — farms and clinic
  { x: 1250, z: 950, r: 430, h: 150, kind: 'rock' },   // Sero — the high canyon
  { x: 300, z: -1500, r: 380, h: 40, kind: 'town' },   // Boro — town and lighthouse
  { x: -1600, z: 250, r: 340, h: 96, kind: 'green' },  // Wai — forest island
];

export const RUNWAYS = [
  // home strip on Tanoa, heading 000 (east) — the plane's heading uses the
  // same scale: 0 = +X east, growing toward +Z south.
  { id: 'TNO', name: 'Tanoa Strip', x: -40, z: 60, heading: 0, length: 620, width: 34 },
  // short strip on Lenta, heading 180 (west)
  { id: 'LTA', name: 'Lenta Field', x: -900, z: 1050, heading: 180, length: 420, width: 28 },
  // carrier deck, heading 000 (east)
  { id: 'CVN', name: 'MV Kestrel Carrier', x: 700, z: 1450, heading: 0, length: 300, width: 40, carrier: true },
];

export const FLIGHT = {
  minSpeed: 52,          // knots — below this the Kestrel stalls
  maxSpeed: 235,         // knots at full throttle, clean
  cruiseSpeed: 150,
  climbRate: 9.5,        // m/s at full power, level pitch
  turnRate: 0.55,        // rad/s at full bank
  maxBank: 1.05,         // radians (~60 deg)
  maxPitch: 0.5,
  throttleAccel: 0.35,   // throttle fraction per second
  fuelCapacity: 100,     // percent
  fuelBurn: 0.55,        // percent per second at full throttle
  boostBurn: 2.4,        // extra burn while boosting
  boostSpeed: 1.35,      // speed multiplier while boosting
  hardLandingFpm: -650,  // vertical speed that damages the hull
  crashFpm: -1400,       // vertical speed that ends the sortie
  hullMax: 100,
};

export const TIME_OF_DAY = {
  dawn:   { sky: [0.96, 0.74, 0.6], fog: [0.94, 0.78, 0.64],  sun: [1.0, 0.8, 0.55], sunDir: [0.6, 0.25, -0.4], ambient: 0.66 },
  day:    { sky: [0.53, 0.74, 0.94], fog: [0.78, 0.85, 0.94], sun: [1.0, 0.95, 0.8],  sunDir: [0.4, 0.8, 0.2],  ambient: 0.75 },
  sunset: { sky: [0.97, 0.7, 0.5], fog: [0.95, 0.72, 0.55], sun: [1.0, 0.68, 0.4],   sunDir: [-0.7, 0.15, 0.3], ambient: 0.6 },
  night:  { sky: [0.05, 0.08, 0.18], fog: [0.08, 0.11, 0.22], sun: [0.7, 0.8, 1.0],   sunDir: [0.3, 0.6, -0.5], ambient: 0.32 },
  storm:  { sky: [0.32, 0.36, 0.44], fog: [0.45, 0.48, 0.55], sun: [0.8, 0.82, 0.85], sunDir: [0.2, 0.7, 0.4],  ambient: 0.45 },
};

// The four regulars who radio you along the way.
export const REGULARS = {
  ibo:   { name: 'Postmaster Ibo', call: 'TANOA POST', color: '#ffb454' },
  lila:  { name: 'Dr. Lila', call: 'LENTA CLINIC', color: '#7fe0a8' },
  mara:  { name: 'Auntie Mara', call: 'MARA FARM', color: '#ff9d9d' },
  tano:  { name: 'Old Tano', call: 'TANOA TOWER', color: '#9dc4ff' },
};

// Sorties: name, time of day, wind, regular, briefing, objectives.
// Objective kinds: ring (fly through, in order), drop (release cargo over a point),
// land (touch down on a runway), intercept (reach a moving target ring).
export const SORTIES = [
  {
    id: 1, name: 'First Mail', tod: 'dawn', wind: [2, 0], windGust: 1,
    regular: 'ibo', plane: 'Kestrel',
    brief: 'Postmaster Ibo has a sack of letters for Lenta. Thread the five harbour rings, then put her down gently on Lenta Field.',
    objectives: [
      { kind: 'ring', x: 350, y: 90, z: -250 },
      { kind: 'ring', x: 150, y: 110, z: -650 },
      { kind: 'ring', x: -350, y: 100, z: -450 },
      { kind: 'ring', x: -700, y: 80, z: 200 },
      { kind: 'ring', x: -880, y: 70, z: 700 },
      { kind: 'land', runway: 'LTA' },
    ],
  },
  {
    id: 2, name: 'Medicine Run', tod: 'day', wind: [3, 2], windGust: 2,
    regular: 'lila', plane: 'Kestrel',
    brief: 'Dr. Lila needs the cold-box on Lenta before noon. Fly the ridge rings, then drop the box over the clinic roof — slow and level, or it shatters.',
    objectives: [
      { kind: 'ring', x: 400, y: 120, z: 300 },
      { kind: 'ring', x: -100, y: 140, z: 600 },
      { kind: 'ring', x: -600, y: 120, z: 950 },
      { kind: 'drop', x: -900, y: 130, z: 1050, label: 'CLINIC' },
      { kind: 'land', runway: 'LTA' },
    ],
  },
  {
    id: 3, name: 'Mango Express', tod: 'day', wind: [-2, 3], windGust: 2,
    regular: 'mara', plane: 'Kestrel',
    brief: 'Auntie Mara’s mangoes ripen fast and the buyers wait on Boro. Six rings, against the clock — three stars need 3:30 or better.',
    objectives: [
      { kind: 'ring', x: 300, y: 100, z: -400 },
      { kind: 'ring', x: 500, y: 130, z: -900 },
      { kind: 'ring', x: 450, y: 110, z: -1350 },
      { kind: 'ring', x: 100, y: 90, z: -1500 },
      { kind: 'ring', x: 200, y: 90, z: -1200 },
      { kind: 'ring', x: 300, y: 70, z: -1500 },
      { kind: 'land', runway: 'TNO' },
    ],
    parTime: 210,
  },
  {
    id: 4, name: 'Storm Crossing', tod: 'storm', wind: [9, -4], windGust: 7,
    regular: 'tano', plane: 'Kestrel',
    brief: 'A squall is crossing the chain and the Wai clinic is out of radio batteries. Old Tano says: stay low, ride the gusts, and do not fight the wind.',
    objectives: [
      { kind: 'ring', x: -400, y: 70, z: -200 },
      { kind: 'ring', x: -900, y: 90, z: -100 },
      { kind: 'ring', x: -1300, y: 80, z: 100 },
      { kind: 'ring', x: -1550, y: 120, z: 250 },
      { kind: 'land', runway: 'TNO' },
    ],
  },
  {
    id: 5, name: 'Canyon Run', tod: 'sunset', wind: [1, 1], windGust: 2,
    regular: 'mara', plane: 'Kestrel',
    brief: 'The Sero canyon at sunset — six low rings between the walls. Auntie Mara timed you last year. Beat her, and the mangoes are on the house.',
    objectives: [
      { kind: 'ring', x: 900, y: 90, z: 600 },
      { kind: 'ring', x: 1150, y: 140, z: 800 },
      { kind: 'ring', x: 1300, y: 130, z: 950 },
      { kind: 'ring', x: 1400, y: 120, z: 1100 },
      { kind: 'ring', x: 1250, y: 100, z: 1250 },
      { kind: 'ring', x: 1000, y: 90, z: 1200 },
      { kind: 'land', runway: 'TNO' },
    ],
  },
  {
    id: 6, name: 'Night Freight', tod: 'night', wind: [-3, -2], windGust: 2,
    regular: 'ibo', plane: 'Kestrel',
    brief: 'Night freight to Boro — the lighthouse is your friend and the runway lights are on. Four rings in the dark, then a lit landing. Trust your instruments.',
    objectives: [
      { kind: 'ring', x: 200, y: 110, z: -600 },
      { kind: 'ring', x: 350, y: 120, z: -1100 },
      { kind: 'ring', x: 300, y: 100, z: -1400 },
      { kind: 'ring', x: 300, y: 80, z: -1500 },
      { kind: 'land', runway: 'TNO' },
    ],
  },
  {
    id: 7, name: 'The Long Haul', tod: 'sunset', wind: [4, 3], windGust: 3,
    regular: 'lila', plane: 'Kestrel',
    brief: 'One aeroplane, seven islands, one afternoon. Rings over every island, a drop on Wai, and a carrier landing to finish. Dr. Lila is watching from the clinic roof.',
    objectives: [
      { kind: 'ring', x: 600, y: 120, z: -400 },
      { kind: 'ring', x: 1050, y: 160, z: -750 },
      { kind: 'ring', x: 300, y: 130, z: -1500 },
      { kind: 'ring', x: -900, y: 110, z: -650 },
      { kind: 'ring', x: -1600, y: 140, z: 250 },
      { kind: 'ring', x: -900, y: 90, z: 1050 },
      { kind: 'drop', x: -1600, y: 160, z: 250, label: 'WAI CLINIC' },
      { kind: 'ring', x: 0, y: 110, z: 1200 },
      { kind: 'land', runway: 'CVN' },
    ],
  },
];

// Hangar refits: 5 tracks, 3 levels each. Stars are the currency.
export const REFITS = [
  { id: 'engine', name: 'Kestrel Engine', desc: '+12% top speed, faster spool', levels: [2, 4, 6] },
  { id: 'tank', name: 'Long-Range Tank', desc: '+25% fuel capacity', levels: [2, 4, 6] },
  { id: 'airframe', name: 'Toughened Airframe', desc: '-30% damage from hard knocks', levels: [2, 4, 6] },
  { id: 'nav', name: 'Nav Suite', desc: 'Ring magnet +30%, radar range +50%', levels: [2, 4, 6] },
  { id: 'stol', name: 'STOL Kit', desc: 'Land 15 kt slower, gentler touchdowns', levels: [2, 4, 6] },
];

// Twelve feats to earn.
export const FEATS = [
  { id: 'needle', name: 'The Needle', desc: 'Three dead-centre rings in one sortie' },
  { id: 'ace', name: 'Ace of the Chain', desc: 'Three stars on any sortie' },
  { id: 'first', name: 'First Mail', desc: 'Finish sortie 1' },
  { id: 'storm', name: 'Storm Rider', desc: 'Finish the Storm Crossing' },
  { id: 'night', name: 'Night Owl', desc: 'Finish Night Freight' },
  { id: 'long', name: 'Long Haul', desc: 'Finish The Long Haul' },
  { id: 'carrier', name: 'Tailhook', desc: 'Land on the carrier' },
  { id: 'gentle', name: 'Feather Touch', desc: 'Land softer than -150 fpm' },
  { id: 'thrifty', name: 'Thrifty', desc: 'Finish a sortie with 40% fuel left' },
  { id: 'speedy', name: 'Speed Demon', desc: 'Fly faster than 220 kt' },
  { id: 'endless', name: 'Endless Skies', desc: 'Pass 20 rings in Endless mode' },
  { id: 'full', name: 'Full House', desc: 'Own every refit at max level' },
];

export const ENDLESS = {
  startRings: 6,
  windStep: 0.35,   // wind picks up every 10 rings
  fuelPerRing: 6,   // percent of fuel back per ring
};
