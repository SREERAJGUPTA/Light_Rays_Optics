/** Optional end-to-end validation. No browser package is needed to run the app. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const url = process.env.TEST_URL || 'http://127.0.0.1:4174/mirror-studio/';
const artifacts = resolve(process.env.TEST_ARTIFACTS || 'test-results');
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const checks = [], errors = [], external = [];
let mainPage;
const check = async (name, action) => { await action(); checks.push(name); console.log(`PASS: ${name}`); };
const waitFor = async (page, selector, text) => page.waitForFunction(({ selector, text }) => document.querySelector(selector)?.textContent.includes(text), { selector, text });
const number = async (page, id, value) => { await page.locator(id).fill(String(value)); await page.locator(id).press('Tab'); };

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1040 }, reducedMotion: 'reduce', acceptDownloads: true });
  const page = await context.newPage();
  mainPage = page;
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => { if (!request.url().startsWith(new URL(url).origin) && !/^(blob:|data:)/.test(request.url())) external.push(request.url()); });
  await check('3D application loads under a GitHub Pages repository subpath', async () => {
    await page.goto(url); await page.locator('#three-container canvas').waitFor();
    await page.locator('#loading-indicator').waitFor({ state: 'hidden' });
    await waitFor(page, '#result-distance', '15');
    assert.equal(await page.locator('[data-view="3d"]').getAttribute('aria-pressed'), 'true');
    await page.screenshot({ path: resolve(artifacts, 'desktop-3d.png'), fullPage: true });
  });
  await check('No remote runtime assets are requested', async () => assert.deepEqual(external, []));
  await check('The 3D object and screen can be dragged along the rail', async () => {
    const canvas = await page.locator('#three-container canvas').boundingBox();
    const drag = async (x, y) => {
      const px = canvas.x + canvas.width * x, py = canvas.y + canvas.height * y;
      await page.mouse.move(px, py); await page.mouse.down();
      await page.mouse.move(px - 35, py, { steps: 6 }); await page.mouse.up();
    };
    await drag(.17, .47);
    await page.waitForFunction(() => Number(document.querySelector('#object-number').value) !== 30);
    await page.locator('#preset-select').selectOption('beyond');
    await page.waitForFunction(() => document.querySelector('#object-number').value === '30');
    await drag(.29, .48);
    await page.waitForFunction(() => Number(document.querySelector('#screen-number').value) !== 23);
    await page.locator('#preset-select').selectOption('beyond');
    await page.waitForFunction(() => document.querySelector('#screen-number').value === '23');
  });
  await check('Grade 12 signed values and reciprocal plot work', async () => {
    await page.locator('[data-grade="advanced"]').click();
    await waitFor(page, '#result-distance', '−15'); await waitFor(page, '#result-magnification', '−0.5');
    await page.locator('[data-mode="explain"]').click(); await page.locator('#reciprocal-graph').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#reciprocal-graph circle').count(), 1);
  });
  await check('Number inputs, autofocus, and shared 2D/3D state work', async () => {
    await number(page, '#object-number', 20); await waitFor(page, '#result-distance', '−20');
    await page.locator('#autofocus-button').click(); await waitFor(page, '#screen-status', 'Sharp');
    assert.equal(await page.locator('#screen-number').inputValue(), '20');
    await page.locator('[data-view="2d"]').click(); await page.locator('#ray-diagram').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#object-number').inputValue(), '20');
    await page.locator('[data-view="3d"]').click(); await page.locator('#three-container').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#object-number').inputValue(), '20');
    await page.locator('[data-view="2d"]').click();
    await page.locator('#ray-diagram').waitFor({ state: 'visible' });
  });
  await check('The SVG object can be dragged along the bench', async () => {
    const object = page.locator('#ray-diagram [data-drag="object"]');
    const box = await object.boundingBox(); assert.ok(box);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 55, box.y + box.height / 2, { steps: 5 }); await page.mouse.up();
    await page.waitForFunction(() => Number(document.querySelector('#object-number').value) > 20);
  });
  await check('Focal singularity and aperture clipping are handled', async () => {
    await page.locator('#preset-select').selectOption('focus'); await waitFor(page, '#result-distance', '∞');
    await waitFor(page, '#image-badge', 'Parallel'); assert.ok(!(await page.locator('#viewport').textContent()).includes('NaN'));
    await page.locator('#preset-select').selectOption('inside');
    await page.locator('.fine-controls summary').click();
    await page.locator('#aperture').focus(); await page.locator('#aperture').press('Home');
    await page.locator('#aperture-notice').waitFor({ state: 'visible' }); await waitFor(page, '#aperture-notice', '2 principal');
  });
  await check('Plane pivot obeys equal reflection angles and twice-angle rotation', async () => {
    await page.locator('#preset-select').selectOption('rotation'); await waitFor(page, '#rotation-value', '+30°');
    assert.equal(await page.locator('#incidence-value').textContent(), await page.locator('#reflection-value').textContent());
  });
  await check('Teacher concealment also hides calculated labels in other modes', async () => {
    await page.locator('[data-mode="teacher"]').click(); await page.locator('#hide-answers').check();
    await waitFor(page, '#result-distance', 'Hidden');
    await page.locator('[data-mode="explain"]').click();
    assert.equal(await page.locator('#plane-readout').isVisible(), false);
    assert.equal(await page.locator('#ray-diagram').getByText('Virtual image', { exact: true }).count(), 0);
    await page.locator('[data-mode="teacher"]').click(); await page.locator('#hide-answers').uncheck();
  });
  await check('All six guided experiments can be completed', async () => {
    await page.locator('[data-mode="investigate"]').click();
    await page.locator('#autofocus-button').waitFor({ state: 'hidden' });
    for (const [id, screen] of [['far', 15], ['centre', 20], ['between', 30]]) {
      await page.locator(`[data-setup-task="${id}"]`).click();
      await number(page, '#screen-number', screen); await waitFor(page, '#screen-status', 'Sharp');
      await page.locator(`[data-check-task="${id}"]`).click();
      await page.locator(`[data-task="${id}"].complete`).waitFor();
    }
    for (const [id, answer] of [['convex', 'diverge'], ['rotation', '30'], ['inside', 'upright']]) {
      await page.locator(`[data-setup-task="${id}"]`).click();
      if (id === 'rotation') await page.locator(`#answer-${id}`).fill(answer);
      else await page.locator(`#answer-${id}`).selectOption(answer);
      await page.locator(`[data-check-task="${id}"]`).click(); await page.locator(`[data-task="${id}"].complete`).waitFor();
    }
    await waitFor(page, '#task-progress', '6 of 6 complete');
  });
  await check('Notebook notes are safely displayed and CSV downloads', async () => {
    await page.locator('#observation-note').fill('Virtual, upright <img src=x onerror=alert(1)>');
    await page.locator('#record-button').click(); await waitFor(page, '#observation-count', '1');
    await page.locator('#notebook-button').click();
    await waitFor(page, '#notebook-table', '<img'); assert.equal(await page.locator('#notebook-table img').count(), 0);
    const downloadPromise = page.waitForEvent('download'); await page.locator('#notebook-export').click();
    const download = await downloadPromise; assert.match(download.suggestedFilename(), /observations.*\.csv$/);
    const stream = await download.createReadStream(); let csv = '';
    for await (const data of stream) csv += data.toString('utf8');
    assert.ok(csv.includes('normal_u_cm')); assert.ok(csv.includes('Virtual, upright'));
    await page.keyboard.press('Escape');
  });
  let shareURL;
  await check('Share links contain the setup without notes or notebook data', async () => {
    await page.locator('#share-button').click(); shareURL = await page.locator('#share-url').inputValue();
    assert.ok(shareURL.includes('d=5')); assert.ok(!shareURL.includes('Virtual%2C'));
    await page.keyboard.press('Escape');
    const fresh = await browser.newContext(); const shared = await fresh.newPage(); await shared.goto(shareURL);
    await shared.waitForFunction(() => document.querySelector('#object-number').value === '5');
    assert.equal(await shared.locator('#observation-count').textContent(), '0'); await fresh.close();
  });
  await check('Reload restores the apparatus, notebook, and inquiry progress', async () => {
    await page.reload(); await waitFor(page, '#task-progress', '6 of 6 complete');
    await waitFor(page, '#observation-count', '1'); assert.equal(await page.locator('#object-number').inputValue(), '5');
  });
  await check('Dialogs and learning tabs support keyboard operation', async () => {
    await page.locator('#help-button').click(); await page.locator('#help-dialog').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'help-button');
    await page.locator('#tab-explore').focus(); await page.locator('#tab-explore').press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('#tab-explain').getAttribute('aria-selected') === 'true');
  });
  await check('Cached application reloads offline, including local Three.js', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await context.setOffline(true); await page.reload(); await waitFor(page, '#result-distance', '+10');
    await page.locator('[data-view="3d"]').click(); await page.locator('#three-container canvas').waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-view="3d"]').getAttribute('aria-pressed'), 'true');
    await context.setOffline(false);
  });
  await check('Mobile layout fits 390 px and honors reduced motion', async () => {
    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const phone = await mobile.newPage(); await phone.goto(url); await phone.locator('#three-container canvas').waitFor();
    assert.equal(await phone.locator('#animate-button').getAttribute('aria-pressed'), 'false');
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Mobile page overflows horizontally');
    assert.equal(await phone.locator('#reset-button').isVisible(), true);
    await phone.locator('[data-view="2d"]').click();
    await phone.screenshot({ path: resolve(artifacts, 'mobile-2d.png'), fullPage: true });
    await mobile.close();
  });
  await check('WebGL failure automatically opens the working 2D laboratory', async () => {
    const fallback = await browser.newContext({ serviceWorkers: 'block' });
    await fallback.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return ['webgl', 'webgl2', 'experimental-webgl'].includes(type) ? null : original.call(this, type, ...args);
      };
    });
    const flat = await fallback.newPage(); await flat.goto(url); await flat.locator('#ray-diagram').waitFor({ state: 'visible' });
    assert.equal(await flat.locator('[data-view="3d"]').isDisabled(), true);
    await number(flat, '#object-number', 20); await waitFor(flat, '#result-distance', '20');
    await fallback.close();
  });
  await page.locator('[data-view="2d"]').click(); await page.locator('[data-mode="explore"]').click(); await page.locator('#preset-select').selectOption('beyond');
  await page.locator('#panel-explore').waitFor({ state: 'visible' });
  await waitFor(page, '#experiment-summary', 'forms a real');
  await page.screenshot({ path: resolve(artifacts, 'desktop-2d.png'), fullPage: true });
  await check('No browser errors occurred during the primary application run', async () => assert.deepEqual(errors, []));
  await writeFile(resolve(artifacts, 'browser-report.json'), JSON.stringify({ passed: checks.length, checks, errors, external }, null, 2));
  console.log(`${checks.length} browser checks passed.`);
  await context.close();
} catch (error) {
  if (mainPage) await mainPage.screenshot({ path: resolve(artifacts, 'failure.png'), fullPage: true, timeout: 5000 }).catch(() => {});
  if (mainPage) console.error('UI at failure:', await mainPage.evaluate(() => ({ screen: document.querySelector('#screen-number').value, object: document.querySelector('#object-number').value, status: document.querySelector('#screen-status').textContent, storage: JSON.parse(localStorage.getItem('light-atelier-mirror-v1') || '{}').state })).catch(() => null));
  console.error('Browser errors:', errors);
  throw error;
} finally { await browser.close(); }
