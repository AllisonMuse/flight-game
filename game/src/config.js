// Skyline Courier — configuration: world, sorties, characters, refits, feats.
// All numbers are in metres / knots / feet where the name says so.
export const WORLD = {
  seed: 20261126,
  waterLevel: 0,
  cellSize: 50, // terrain grid cell, metres
  viewCells: 34, // half-width of the terrain window in cells (68 x 68 cells)
  farDistance: 4200,
  gravity: 9.81,
};

export const PLANE = {
  name: 'SK-07 "Kestrel"',
  cruiseSpeed: 110, // knots at full throttle, level flight
  maxSpeed: 165,
  stallSpeed: 52,
  climbRate: 9.5, // m/s at full throttle, best climb
  turnRate: 0.55, // rad/s at full bank
  rollRate: 2.4, // rad/s
  pitchRate: 0.9, // rad/s
  fuelCapacity: 100, // percent
  fuelBurn: 0.22, // percent per second at full throttle
  damageTolerance: 100,
};

export const CHARACTERS = {
  mara: { name: 'Auntie Mara', role: 'Fish market, Coral Bay', color: '#ff9f43', initials: 'AM', line: 'My fish must reach the mainland market before noon, darling. Fly gentle — the ice will not wait.' },
  ibo: { name: 'Postmaster Ibo', role: 'Island post', color: '#54a0ff', initials: 'PI', line: 'Three villages, three sacks of letters. The post never misses a day, and neither do you.' },
  lila: { name: 'Dr. Lila', role: 'Clinic, North Field', color: '#1dd1a1', initials: 'DL', line: 'The medicine is cold-packed and the clock is ticking. Smooth air, please — the vials hate turbulence.' },
  tano: { name: 'Old Tano', role: 'Lighthouse keeper', color: '#f368e0', initials: 'OT', line: 'The pass eats pilots who hurry. Follow the rings, stay low, and mind the rock. I will keep the light on.' },
};

// Sortie: each is one leg of the campaign. rings: array of [x, y, z, radius] waypoints
// in world coordinates; landing: {x, z, headingDeg, name}.
export const SORTIES = [
  {
    id: 1, name: 'First Light', client: 'mara', timeOfDay: 'dawn', weather: 'calm', wind: 0,
    brief: 'Five rings over Coral Bay, then put her down on the home strip.',
    chatter: ['Mara: The gulls are up before us. Beautiful morning, no?', 'Tower: Kestrel 07, winds calm, runway 09 clear for landing.'],
    rings: [[900, 260, 900, 55], [1500, 300, 1600, 55], [900, 340, 2400, 55], [300, 300, 3100, 55], [-300, 260, 3800, 60]],
    landing: { x: -900, z: 4600, headingDeg: 180, name: 'Coral Bay Strip' },
    parTime: 150,
  },
  {
    id: 2, name: 'Mail Run', client: 'ibo', timeOfDay: 'day', weather: 'calm', wind: 2,
    brief: 'Four village rings, then land at North Field with the post.',
    chatter: ['Ibo: Village one is waiting by the red roofs. Do not be late.', 'Ibo: Two sacks down, two to go. The children wave at every plane.'],
    rings: [[1200, 320, 5200, 60], [-600, 380, 5900, 60], [300, 300, 6700, 60], [-1200, 420, 6900, 60]],
    landing: { x: 900, z: 7400, headingDeg: 0, name: 'North Field' },
    parTime: 190,
  },
  {
    id: 3, name: 'Storm Front', client: 'lila', timeOfDay: 'day', weather: 'storm', wind: 9,
    brief: 'Six rings through the front. The wind will push you — hold your line.',
    chatter: ['Lila: The front is moving fast. If it gets rough, the medicine matters more than the schedule.', 'Tower: Gusts to 30 knots over the ridge. Keep your speed up.'],
    rings: [[-300, 420, 8100, 60], [600, 380, 8800, 60], [-900, 460, 9500, 60], [300, 420, 10200, 60], [1200, 380, 10900, 60], [-300, 360, 11600, 60]],
    landing: { x: -900, z: 12300, headingDeg: 180, name: 'Storm Bay Strip' },
    parTime: 200,
  },
  {
    id: 4, name: 'Mountain Pass', client: 'tano', timeOfDay: 'day', weather: 'calm', wind: 3,
    brief: 'Thread the canyon rings low. The rock does not forgive a wide turn.',
    chatter: ['Tano: Low and slow through the pass. The eagles fly it every day.', 'Tano: That was close to the wall, pilot. The mountain keeps count.'],
    rings: [[300, 520, 13000, 50], [-600, 560, 13700, 50], [600, 600, 14400, 50], [-300, 620, 15100, 50], [300, 560, 15800, 50]],
    landing: { x: 900, z: 16500, headingDeg: 0, name: 'Tano Ridge Strip' },
    parTime: 190,
  },
  {
    id: 5, name: 'Night Mail', client: 'mara', timeOfDay: 'night', weather: 'calm', wind: 1,
    brief: 'Five glowing rings after dark, then find the lit runway home.',
    chatter: ['Mara: The sea is black glass tonight. Trust your instruments, not your eyes.', 'Tower: Runway lights on. You are cleared to land, Kestrel 07.'],
    rings: [[-600, 560, 17200, 60], [300, 540, 17900, 60], [1200, 500, 18600, 60], [300, 360, 19300, 60], [-600, 320, 20000, 60]],
    landing: { x: -900, z: 20700, headingDeg: 180, name: 'Coral Bay Strip' },
    parTime: 180,
  },
  {
    id: 6, name: 'Rescue Run', client: 'lila', timeOfDay: 'dawn', weather: 'windy', wind: 6,
    brief: 'Four rings to the peak, then land on the mountain strip and pick up the hiker.',
    chatter: ['Lila: The hiker is cold but talking. Every minute counts, pilot.', 'Lila: I can see your lights over the ridge. Almost there.'],
    rings: [[600, 480, 21400, 55], [-600, 540, 22100, 55], [300, 600, 22800, 55], [-300, 640, 23500, 55]],
    landing: { x: 300, z: 24200, headingDeg: 0, name: 'Peak Rescue Strip' },
    parTime: 230,
  },
  {
    id: 7, name: 'Grand Circuit', client: 'tano', timeOfDay: 'sunset', weather: 'calm', wind: 2,
    brief: 'Eight rings across the whole chain, then home. Everything you have learned, in one flight.',
    chatter: ['Tano: The whole chain, pilot. Fly it like you own the sky.', 'Mara: We are all listening on the radio. Bring her home safe.'],
    rings: [[-900, 300, 24800, 55], [600, 430, 25600, 55], [-300, 460, 26400, 55], [1200, 380, 27200, 55], [300, 440, 28000, 55], [-900, 400, 28800, 55], [600, 360, 29600, 55], [-300, 320, 30400, 60]],
    landing: { x: -900, z: 31200, headingDeg: 180, name: 'Coral Bay Strip' },
    parTime: 280,
  },
];

export const REFITS = [
  { id: 'engine', name: 'Engine Mk II', cost: 3, desc: '+15% thrust, faster climb', effect: { thrust: 1.15 } },
  { id: 'tanks', name: 'Long-Range Tanks', cost: 3, desc: '+40% fuel capacity', effect: { fuel: 1.4 } },
  { id: 'airframe', name: 'Reinforced Airframe', cost: 2, desc: 'Damage taken −40%', effect: { armor: 0.6 } },
  { id: 'nav', name: 'Nav Computer', cost: 2, desc: 'Ring catch radius +25%', effect: { ringRadius: 1.25 } },
  { id: 'stol', name: 'STOL Gear', cost: 4, desc: 'Forgiving landings, −20% stall speed', effect: { stall: 0.8 } },
];

export const FEATS = [
  { id: 'needle', name: 'Thread the Needle', desc: 'Fly 3 rings dead-centre in one sortie' },
  { id: 'gentle', name: 'Gentle Touch', desc: 'Land below 60 knots' },
  { id: 'feather', name: 'Featherweight', desc: 'Finish a sortie with over 50% fuel' },
  { id: 'nightowl', name: 'Night Owl', desc: 'Finish Night Mail' },
  { id: 'canyon', name: 'Canyon Runner', desc: 'Finish Mountain Pass without damage' },
  { id: 'fullhouse', name: 'Full House', desc: 'Earn 3 stars on any sortie' },
  { id: 'ace', name: 'Skyline Ace', desc: 'Complete all 7 sorties' },
  { id: 'endless20', name: 'Endless 20', desc: 'Fly 20 rings in Endless Skies' },
  { id: 'speedy', name: 'Speedy Delivery', desc: 'Beat a sortie par time by 20 seconds' },
  { id: 'perfect', name: 'Perfect Run', desc: 'Hit every ring in a sortie' },
  { id: 'stormrider', name: 'Storm Rider', desc: 'Finish Storm Front' },
  { id: 'veteran', name: 'Veteran Courier', desc: 'Earn 15 stars in the campaign' },
];

export const ENDLESS = {
  start: [-900, 320, 31200],
  ringGap: 1100,
  speedRamp: 0.35, // extra knots per ring
};
