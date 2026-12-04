// Screenshots for the README and docs/GUIDE.md, taken from the browser preview with the mock
// user (alex.rivera@example.com, fictional data). Run: npm run screenshots
// Writes docs/images/*.png. Needs Playwright's Chromium: npx playwright install chromium
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'docs/images');
const url = 'file://' + path.join(root, 'app/index.html') + '?look=app';
mkdirSync(out, { recursive: true });

// Filters a typical user would set up, applied through the same path as File → Restore.
const FILTERS = [
  { id: 'default', name: 'Current', lists: ['a'], dates: 'any', group: 'days' },
  { id: 'home', name: 'Home', lists: ['b', 'd'], dates: 'any', group: 'days' },
  { id: 'work', name: 'Work', lists: ['c'], dates: 'any', group: 'days' },
  { id: 'nodate', name: 'No date', lists: [], dates: 'none', group: 'flat' },
];

// ?look=app hides the preview banner and Settings button; this adds the macOS window controls.
const WINDOW_CONTROLS = `
  .tbar{position:relative}
  .tbar::before{content:"";position:absolute;left:16px;top:12px;width:12px;height:12px;border-radius:50%;
    background:#ff5f57;box-shadow:20px 0 0 #febc2e,40px 0 0 #28c840}`;

async function open(browser, scheme) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, deviceScaleFactor: 2, colorScheme: scheme, reducedMotion: 'reduce' });
  await page.goto(url);
  await page.waitForFunction(() => window.__taskerSample?.S.lastLoad > 0);
  await page.addStyleTag({ content: WINDOW_CONTROLS });
  await page.evaluate(async (filters) => {
    const T = window.__taskerSample, d = T.exportData();
    await T.applyImport({ ...d, filters, settings: { ...d.settings, theme: 'system', split: 0.52 } });
  }, FILTERS);
  return page;
}
const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: path.join(out, name) }); console.log('docs/images/' + name); };
const row = (page, title) => page.locator('.row', { hasText: title }).first();

const browser = await chromium.launch();
try {
  for (const scheme of ['light', 'dark']) {
    const sfx = scheme === 'dark' ? '-dark' : '';
    const page = await open(browser, scheme);

    // Main window: Current filter by day, one task open, one unsynced change.
    await row(page, 'Call Dr. Patel').locator('.ck').click();
    await row(page, 'Send quarterly invoice').click();
    await shot(page, `main${sfx}.png`);
    if (scheme === 'dark') continue;

    // Due-date window, opened from the date in the detail pane.
    await page.click('#dDue');
    await page.waitForSelector('#dsheet.open');
    await shot(page, 'due-date.png');
    await page.click('#dsCancel');

    // New task with formatted description.
    await page.click('#addBtn');
    await page.fill('#fTitle', 'Plan the summer trip');
    await page.evaluate(() => { document.querySelector('#fNotes').innerHTML = 'Ask <b>Jordan</b> about dates. Ideas: <i>coast</i> or <u>mountains</u>, see <a href="https://example.com">the cabin list</a>.'; });
    await shot(page, 'new-task.png');
    await page.click('#cancel');

    // Filter editor.
    await page.click('#editF');
    await page.click('#feList [data-fid="home"]');
    await shot(page, 'filters.png');
    await page.click('#feCancel');

    // Load view, hovering a busy day.
    await page.click('#loadBtn');
    const busiest = await page.evaluate(() => [...document.querySelectorAll('#ldChart .lcol')].filter(c => c.dataset.k !== 'late').sort((a, b) => (+b.textContent || 0) - (+a.textContent || 0))[0].dataset.k);
    await page.hover(`#ldChart .lcol[data-k="${busiest}"]`);
    await shot(page, 'load.png');
    await page.click('#ldClose');

    // Conflict: a task changed here and in Google, then Sync.
    await page.evaluate(() => {
      const T = window.__taskerSample;
      const t = T.S.tasks.find(x => x.title.startsWith('Book flights'));
      T.S.records = T.E.edit(T.S.records, t, { ...t, title: 'Book flights for the March conference (aisle seats)' });
      Object.assign(T.S.sampleStore.find(x => x.id === t.id), { notes: 'Sam booked the hotel. Use the **company card**.' });
    });
    await page.click('#syncBtn');
    await page.waitForSelector('#csheet.open');
    await shot(page, 'conflict.png');
    await page.click('#cfLater');

    // Settings.
    await page.evaluate(() => window.__taskerSample.openSettings());
    await page.waitForSelector('#ssheet.open');
    await shot(page, 'settings.png');
  }

  // First start: where should tasks live?
  const welcome = await browser.newPage({ viewport: { width: 1100, height: 720 }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' });
  await welcome.goto(url + '&welcome');
  await welcome.waitForSelector('.welcome');
  await welcome.addStyleTag({ content: WINDOW_CONTROLS });
  await shot(welcome, 'welcome.png');
} finally { await browser.close(); }
