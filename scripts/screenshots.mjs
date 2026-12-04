// Screenshots for the README and docs/GUIDE.md, taken from the browser preview with the mock
// user (alex.rivera@example.com, fictional data). Run: npm run screenshots
// Writes docs/images/*.png. Needs Playwright's Chromium: npx playwright install chromium
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'docs/images');
const url = 'file://' + path.join(root, 'app/index.html');
mkdirSync(out, { recursive: true });

// Filters a typical user would set up, applied through the same path as File → Restore.
const FILTERS = [
  { id: 'default', name: 'Current', lists: ['a'], dates: 'any', group: 'days' },
  { id: 'home', name: 'Home', lists: ['b', 'd'], dates: 'any', group: 'days' },
  { id: 'work', name: 'Work', lists: ['c'], dates: 'any', group: 'days' },
  { id: 'nodate', name: 'No date', lists: [], dates: 'none', group: 'flat' },
];

// Make the browser page look like the installed app: no preview banner, no preview-only
// Settings button, and window controls drawn where macOS puts them.
const APP_LOOK = `
  .note:not(.warn):not(.ok):not(.err){display:none!important}
  #settingsBtn{display:none!important}
  .tbar{position:relative}
  .tbar::before{content:"";position:absolute;left:16px;top:12px;width:12px;height:12px;border-radius:50%;
    background:#ff5f57;box-shadow:20px 0 0 #febc2e,40px 0 0 #28c840}`;

async function open(browser, scheme) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, deviceScaleFactor: 2, colorScheme: scheme });
  await page.goto(url);
  await page.waitForFunction(() => window.__taskerSample?.S.lastLoad > 0);
  await page.addStyleTag({ content: APP_LOOK });
  await page.evaluate(async (filters) => {
    const T = window.__taskerSample, d = T.exportData();
    await T.applyImport({ ...d, filters, settings: { ...d.settings, theme: 'system', split: 0.52 } });
  }, FILTERS);
  return page;
}
// Footers in the preview say "saved in this browser"; show exactly what the installed app says.
const appWording = page => page.evaluate(() => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) n.nodeValue = n.nodeValue.replace(/Saved in this browser\./, 'Saved on this Mac in ~/.config/tasker/filters.json').replace(/saved in this browser/, 'saved in ~/.config/tasker/settings.json').replace(/^Tasker dev\b/, 'Tasker');
});
const shot = async (page, name) => { await page.waitForTimeout(450); await appWording(page); await page.screenshot({ path: path.join(out, name) }); console.log('docs/images/' + name); };
const clickTask = (page, title) => page.locator('.row', { hasText: title }).first().click();

const browser = await chromium.launch();
try {
  for (const scheme of ['light', 'dark']) {
    const sfx = scheme === 'dark' ? '-dark' : '';
    let page = await open(browser, scheme);

    // Main window: Current filter by day, one task open, one unsynced change.
    await page.locator('.row', { hasText: 'Call Dr. Patel' }).locator('.ck').click();
    await clickTask(page, 'Send quarterly invoice');
    await shot(page, `main${sfx}.png`);
    if (scheme === 'dark') { await page.close(); continue; }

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
    await page.click('#settingsBtn', { force: true }).catch(() => page.evaluate(() => document.querySelector('#settingsBtn').click()));
    await page.waitForSelector('#ssheet.open');
    await shot(page, 'settings.png');
    await page.close();
  }
} finally { await browser.close(); }
