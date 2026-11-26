// Screenshot tool for Skyline Courier: renders ?shot= scenes at 1280x800.
// Requires the game server running: `node serve.ts` (http://localhost:8080).
// Usage: node shots.js [start|play|landing|end]  (default: all four)
// Writes screenshots/<n>-<shot>.jpg (JPEG quality 82) into the repo dir.
import { chromium } from '/home/hatch/workspace/makefun-work/shottool/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const shotsDir = path.join(__dirname, 'screenshots');

const ALL = [
  ['1-start.jpg', 'start'],
  ['2-play.jpg', 'play'],
  ['3-landing.jpg', 'landing'],
  ['4-end.jpg', 'end'],
];
const wanted = process.argv[2] ? ALL.filter(([, s]) => s === process.argv[2]) : ALL;

const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));

for (const [name, shot] of wanted) {
  await page.goto(`http://localhost:8080/index.html?shot=${shot}&seed=1`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  fs.mkdirSync(shotsDir, { recursive: true });
  await page.screenshot({ path: path.join(shotsDir, name), type: 'jpeg', quality: 82 });
  const st = fs.statSync(path.join(shotsDir, name));
  console.log(`${name}: ${(st.size / 1024).toFixed(1)} KiB`);
}
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'NO PAGE ERRORS');
await browser.close();
