// World dressing: sky palettes per time of day, weather effects, wind.
export const PALETTES = {
  dawn: {
    skyTop: '#2b3a67', skyMid: '#e8917a', skyLow: '#ffd9a0',
    sun: '#ffd27a', sunX: 0.72, sunY: 0.30, sunR: 46,
    sea: '#3d6f8e', seaFar: '#7fa8c4', haze: 'rgba(255, 205, 160, 0.28)',
    cloud: 'rgba(255, 235, 220, 0.85)', night: false,
  },
  day: {
    skyTop: '#2f6fb4', skyMid: '#7db8e8', skyLow: '#cfe8f7',
    sun: '#fff3b0', sunX: 0.24, sunY: 0.16, sunR: 40,
    sea: '#2e7fa8', seaFar: '#8fc3dd', haze: 'rgba(190, 220, 240, 0.22)',
    cloud: 'rgba(255, 255, 255, 0.92)', night: false,
  },
  sunset: {
    skyTop: '#3a2a5e', skyMid: '#e06a4e', skyLow: '#ffb347',
    sun: '#ff9e57', sunX: 0.5, sunY: 0.42, sunR: 54,
    sea: '#4a5a8a', seaFar: '#c98a6a', haze: 'rgba(255, 150, 90, 0.26)',
    cloud: 'rgba(255, 200, 170, 0.85)', night: false,
  },
  night: {
    skyTop: '#050914', skyMid: '#0d1b33', skyLow: '#1d3355',
    sun: '#e8ecf5', sunX: 0.78, sunY: 0.14, sunR: 26,
    sea: '#0a1a2e', seaFar: '#16283f', haze: 'rgba(10, 20, 40, 0.35)',
    cloud: 'rgba(120, 140, 180, 0.5)', night: true,
  },
};

export function paletteFor(timeOfDay) {
  return PALETTES[timeOfDay] || PALETTES.day;
}

// Wind vector (m/s) for a weather type at time t (seconds): gusts vary slowly.
export function windAt(weather, wind, t) {
  if (!wind) return { x: 0, z: 0 };
  const gust = weather === 'storm' ? 1 + 0.6 * Math.sin(t * 0.7) + 0.3 * Math.sin(t * 1.9) : 1 + 0.2 * Math.sin(t * 0.4);
  const w = wind * gust;
  // Wind blows from the west (pushes the plane east).
  return { x: w, z: w * 0.25 };
}

// Rain streaks for storm weather: deterministic pseudo-random positions from t.
export function rainStreaks(count, t, width, height) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const seed = i * 137.5;
    const x = ((seed * 1.7 + t * 340) % (width + 80)) - 40;
    const y = ((seed * 2.3 + t * 900) % (height + 80)) - 40;
    out.push([x, y]);
  }
  return out;
}
