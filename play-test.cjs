// Interactive play-test for Skyline Courier 3D: drives the real menu flow
// with mouse and keyboard, checks the plane takes off, and reports errors.
// Run: node play-test.cjs [baseUrl]
const { chromium } = require('playwright-core');

(async () => {
  const base = process.argv[2] || 'http://localhost:8080/index.html';
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => errors.push(`requestfailed: ${req.url()}`));

  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const titleVisible = await page.isVisible('#screen-title');
  console.log('title visible:', titleVisible);
  await page.click('#btn-fly');
  await page.waitForTimeout(500);
  console.log('hangar visible:', await page.isVisible('#screen-hangar'));
  console.log('sortie buttons:', await page.locator('.sortie-btn').count());
  console.log('refit rows:', await page.locator('.refit').count());
  await page.locator('.sortie-btn').first().click();
  await page.waitForTimeout(500);
  console.log('briefing visible:', await page.isVisible('#screen-briefing'));
  console.log('brief title:', await page.textContent('#brief-title'));
  await page.click('#btn-brief-go');
  await page.waitForTimeout(500);
  console.log('hud visible:', await page.evaluate(() => document.getElementById('hud-ui').style.display));
  const obj0 = await page.textContent('#objective');
  console.log('objective at takeoff:', obj0);
  // Throttle up and pull up for 6 seconds.
  await page.keyboard.down('Shift');
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(6000);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('Shift');
  const obj1 = await page.textContent('#objective');
  console.log('objective after 6s climb:', obj1);
  // Pause and resume.
  await page.keyboard.press('p');
  await page.waitForTimeout(300);
  console.log('pause visible:', await page.isVisible('#screen-pause'));
  await page.keyboard.press('p');
  await page.waitForTimeout(300);
  console.log('pause hidden after resume:', !(await page.isVisible('#screen-pause')));
  // A frame of real gameplay, for the eye.
  await page.screenshot({ path: '/tmp/playtest-flight.jpg', type: 'jpeg', quality: 80 });
  console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'NO PAGE ERRORS');
  await browser.close();
})().catch((err) => { console.error(err); process.exit(1); });
