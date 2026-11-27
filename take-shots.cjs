// Screenshot tool for Skyline Courier 3D: loads each ?shot= scene in headless
// Chromium, reports console/page errors, and saves a JPEG (1280x800) per scene.
// Run: node take-shots.cjs [outDir] [baseUrl]
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const outDir = process.argv[2] || path.join(__dirname, 'screenshots');
  const base = process.argv[3] || 'http://localhost:8080/index.html';
  const shots = [
    ['1-start.jpg', '?shot=start&seed=1', 2500],
    ['2-play.jpg', '?shot=play&seed=1', 4500],
    ['3-hangar.jpg', '?shot=hangar&seed=1', 2000],
    ['4-end.jpg', '?shot=end&seed=1', 2000],
  ];
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => errors.push(`requestfailed: ${req.url()}`));
  for (const [name, query, waitMs] of shots) {
    await page.goto(base + query, { waitUntil: 'networkidle' });
    await page.waitForTimeout(waitMs);
    const file = path.join(outDir, name);
    await page.screenshot({ path: file, type: 'jpeg', quality: 82 });
    const size = fs.statSync(file).size;
    console.log(`${name}: ${size} bytes${size > 262144 ? '  OVER 256KiB!' : ''}`);
  }
  console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'NO PAGE ERRORS');
  await browser.close();
})().catch((err) => { console.error(err); process.exit(1); });
