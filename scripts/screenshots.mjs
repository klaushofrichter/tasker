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
  await page.evaluate(() => window.__taskerSample.demoSetup({ theme: 'system', split: 0.52 }));   // the sample filters, as File → Restore applies them
  return page;
}
const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: path.join(out, name) }); console.log('docs/images/' + name); };
const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const menuBarHtml = ({ icon, title, menu }) => `<!doctype html><html><head><style>
  body{margin:0;height:100vh;font:13px -apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif;color:#1d1d1f;
    background:radial-gradient(120% 90% at 20% 10%,#f6d8c8,transparent 60%),radial-gradient(90% 80% at 90% 90%,#c9d6f2,transparent 60%),#e9e4f0}
  .bar{height:26px;display:flex;align-items:center;gap:18px;padding:0 14px;background:rgba(246,246,246,.78);backdrop-filter:blur(20px);box-shadow:0 1px 0 rgba(0,0,0,.08)}
  .bar b{font-weight:700}.sp{flex:1}
  .tr{display:flex;align-items:center;gap:4px;padding:2px 7px;border-radius:5px;background:rgba(0,0,0,.13)}
  .tr img{width:18px;height:18px}.tr span{font-weight:500}
  .menu{position:absolute;top:30px;right:108px;min-width:330px;padding:5px;border-radius:10px;background:rgba(242,242,242,.86);
    backdrop-filter:blur(30px);box-shadow:0 0 0 .5px rgba(0,0,0,.25),0 12px 34px rgba(0,0,0,.22)}
  .it{padding:4px 10px;border-radius:5px;white-space:pre}.it.on{background:#0a64d8;color:#fff}.it.off{color:#a0a0a5}
  hr{border:0;border-top:1px solid rgba(0,0,0,.12);margin:5px 10px}
</style></head><body>
  <div class="bar"><b>Tasker</b><span>File</span><span>Edit</span><span>View</span><span>Help</span><span class="sp"></span>
    <span class="tr"><img src="${icon}" alt="">${title ? `<span>${esc(title)}</span>` : ''}</span><span>${new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')}</span><span>9:41 AM</span></div>
  <div class="menu">${menu.map((m, i) => m.type === 'separator' ? '<hr>' : `<div class="it${m.enabled === false ? ' off' : i === 1 ? ' on' : ''}">${esc(m.label)}</div>`).join('')}</div>
</body></html>`;
const row = (page, title) => page.locator('.row', { hasText: title }).first();

const browser = await chromium.launch();
try {
  for (const scheme of ['light', 'dark']) {
    const sfx = scheme === 'dark' ? '-dark' : '';
    const page = await open(browser, scheme);

    // Main window: Current filter by day, one task open, one unsynced change.
    await row(page, 'Review the Tasker release notes').locator('.ck').click();
    await row(page, 'Send quarterly invoice').click();
    await shot(page, `main${sfx}.png`);

    // What changed and isn't synced yet: was → now, orange dots, Undo changes.
    await page.evaluate(() => {
      const T = window.__taskerSample, t = T.S.tasks.find(x => x.title.startsWith('Send quarterly invoice'));
      T.setRecords(T.E.edit(T.S.records, t, { ...t, due: T.addDays(T.todayKey(), 1), notes: t.notes + '\nAsk **Sam** to approve it first.' }));
      T.select(t.key);
    });
    await shot(page, `changes${sfx}.png`);
    await page.click('#dRevert');

    // A repeating task done: its next time is shown at once (Home filter, faded row).
    await page.click('#filters [data-f="home"]');
    await page.locator('.row.virt', { hasText: 'Water the plants' }).first().click();
    await shot(page, `next-time${sfx}.png`);
    await page.click('#filters [data-f="default"]');

    // Several tasks selected (⌘-click), to drag to another day together.
    const movable = page.locator('#list .row[draggable]');
    await movable.nth(1).click(); await movable.nth(2).click({ modifiers: ['Meta'] }); await movable.nth(3).click({ modifiers: ['Meta'] });
    await shot(page, `multi-select${sfx}.png`);
    await page.keyboard.press('Escape');
    await row(page, 'Send quarterly invoice').click();
    // Menu-bar menu (light only). macOS draws the real one, so this is a picture of it, made from the same items,
    // icon and count that Tasker hands to macOS (trayModel in app/index.html).
    if (scheme === 'light') {
    const tray = await page.evaluate(() => { const m = window.__taskerSample.trayModel(); return { icon: m.icon, title: m.title, menu: m.menu.map(({ label, type, enabled }) => ({ label, type, enabled })) }; });
    const bar = await browser.newPage({ viewport: { width: 760, height: 400 }, deviceScaleFactor: 2, colorScheme: 'light' });
    await bar.setContent(menuBarHtml(tray));
    await shot(bar, 'menu-bar.png');
    await bar.close();
    }

    // Briefing. The preview has no Claude, and its stand-in writes one plain line; as in the tour
    // video, a briefing written by Claude for these sample tasks (as they are here) stands in.
    await page.evaluate(brief => { window.__taskerSample.SAMPLE = async prompt => {
      const data = JSON.parse(prompt.slice(prompt.lastIndexOf('Tasks:\n') + 7)), all = [...data.overdue, ...data.today, ...data.upcoming];
      const ref = start => all.find(t => t.title.startsWith(start))?.ref;
      return { text: JSON.stringify({ ...brief, focus: brief.focus.map(([t, why]) => ({ ref: ref(t), why })).filter(f => f.ref) }), modelApplied: 'claude-sonnet-5-5' };
    }; }, {
      summary: "Two things are late and today holds a single call, so this is a good day to catch up. Tomorrow is the crowded one: the stand-up, the hiring plan with Sam, the weekly review and the flights all land together, so clear the overdue pair today.",
      focus: [['Send quarterly invoice', 'Two days late, and accounting is waiting for it.'], ['Call the plumber', 'The boiler already clicks twice before starting; book the visit now.'], ['Book flights', 'The hotel block closes on the 15th; compare nonstop options first.']],
      overdue: 'The Northwind invoice is two days late: use the new template and copy accounting. The plumber call slipped from yesterday.',
      today: "Just one: confirm Tuesday with Dr. Patel's office at 9:30, and ask whether the lab results are in.",
      upcoming: 'Tomorrow is full: stand-up, the hiring plan with Sam, the weekly review, the flights and the dry cleaning. Then it eases: the car registration (deadline on the 15th) and the API proposal, the offsite slides midweek.',
    });
    await page.click('#briefBtn');
    await page.waitForSelector('#bsheet.open .bfocus');
    await shot(page, `briefing${sfx}.png`);
    await page.click('#bClose');

    // Due-date window, opened from the date in the detail pane.
    await page.click('#dDue');
    await page.waitForSelector('#dsheet.open');
    await shot(page, `due-date${sfx}.png`);
    await page.click('#dsCancel');

    // New task with formatted description.
    await page.click('#addBtn');
    await page.fill('#fTitle', 'Plan the summer trip');
    await page.evaluate(() => { document.querySelector('#fNotes').innerHTML = 'Ask <b>Jordan</b> about dates. Ideas: <i>coast</i> or <i>mountains</i>, see <a href="https://example.com">the cabin list</a>.'; });
    await shot(page, `new-task${sfx}.png`);
    await page.click('#cancel');

    // Search: its small window, then the matches (a task of another filter stays in the details).
    if (scheme === 'light') {
      const was = await page.evaluate(() => window.__taskerSample.S.filter);
      await page.click('#searchChip'); await page.fill('#qIn', 'boiler, invoice');
      await shot(page, 'search-window.png');
      await page.keyboard.press('Enter'); await page.waitForTimeout(150);
      await shot(page, 'search.png');
      await page.click(`.chip[data-f="${was}"]`);
    }

    // Filter editor.
    await page.click('#editF');
    await page.click('#feList [data-fid="home"]');
    await shot(page, `filters${sfx}.png`);
    await page.click('#feCancel');

    // A file dropped on a task: uploaded to Google Drive, a link in the description (the drop
    // outline shows where files go).
    // As synced already (in the sample store), so the details show only the description.
    const keep = await page.evaluate(async () => {
      const T = window.__taskerSample, g = T.S.sampleStore.find(x => x.title.startsWith('Prepare slides for the team offsite')), was = g.notes;
      g.notes = (was ? was + '\n' : '') + 'Agenda: offsite-agenda.pdf (https://drive.google.com/file/d/1aB2cD3eF4gH5iJ6kL7mN8oP9qR0sT/view)';
      await T.refresh('auto'); T.select(T.S.tasks.find(x => x.id === g.id).key); document.querySelector('#detail').classList.add('dropf');
      return was ?? null;
    });
    await shot(page, `attachments${sfx}.png`);
    await page.evaluate(async was => { const T = window.__taskerSample, g = T.S.sampleStore.find(x => x.title.startsWith('Prepare slides for the team offsite')); g.notes = was ?? undefined; if (was == null) delete g.notes; document.querySelector('#detail').classList.remove('dropf'); await T.refresh('auto'); }, keep);
    await row(page, 'Send quarterly invoice').click();

    // Load view, a busy day picked.
    await page.click('#loadBtn');
    const busiest = await page.evaluate(() => [...document.querySelectorAll('#ldChart .lcol')].filter(c => c.dataset.k !== 'late').sort((a, b) => (+b.textContent || 0) - (+a.textContent || 0))[0].dataset.k);
    await page.click(`#ldChart .lcol[data-k="${busiest}"]`);   // picked: framed, its tasks listed below
    await shot(page, `load${sfx}.png`);
    await page.click('#ldClose');

    // Conflict: a task changed here and in Google, then Sync.
    await page.evaluate(() => window.__taskerSample.demoConflict());
    await page.click('#syncBtn');
    await page.waitForSelector('#csheet.open');
    await shot(page, `conflict${sfx}.png`);
    await page.click('#cfLater');

    // Settings.
    await page.evaluate(() => window.__taskerSample.openSettings());
    await page.waitForSelector('#ssheet.open');
    // The Drive folder shows only when signed in to Google (the preview isn't): shown as it is then.
    await page.evaluate(() => { document.querySelector('#sDriveRow').hidden = document.querySelector('#sMaxRow').hidden = false; });
    await shot(page, `settings${sfx}.png`);
    await page.click('#sCancel');

    // Agent access (File → Agent Access…), the optional add-on. The preview can't run it, so a
    // stand-in desktop whose helper says "ready" shows the window as it is while on.
    // (first without the conflict made for the picture above)
    await page.evaluate(async () => { const T = window.__taskerSample; T.setRecords(T.E.revert(T.S.records, T.S.conflicts[0]?.key)); await T.refresh('auto'); });
    await page.evaluate(async () => {
      const T = window.__taskerSample, files = {};
      T.platform.setDesktop({ os: { homedir: async () => '/Users/alex', platform: async () => 'darwin' },
        fs: { exists: async p => p in files || p === '/opt/homebrew/bin/node', readFile: async p => { if (!(p in files)) throw new Error('ENOENT'); return files[p]; }, writeFile: async (p, d) => { files[p] = d; },
          appendFile: async () => {}, mkdir: async () => {}, rm: async p => { delete files[p]; }, rename: async () => {}, realpath: async p => p },
        childProcess: { exec: async () => ({ stdout: '' }), spawn: () => { let out; return { stdout: { on: (e, cb) => { out = cb; } }, stderr: { on() {} }, on() {}, kill: async () => {},
          stdin: { write: async s => { const m = JSON.parse(s); if (m.type === 'config') setTimeout(() => out(JSON.stringify({ type: 'ready', port: m.port }) + '\n'), 10); }, end: async () => {} } }; } } });
      T.agent.setRoot('/Users/alex/.config/tasker'); await T.agent.load(); T.agent.open();
    });
    if (scheme === 'light') await shot(page, 'agent-access-off.png');   // as installed, before a token exists
    await page.evaluate(async () => {
      const T = window.__taskerSample, wait = ms => new Promise(r => setTimeout(r, ms));
      document.querySelector('#sAgGen').click(); await wait(60);
      [...document.querySelectorAll('#askB [data-i]')].find(b => b.textContent === 'Turn on').click(); await wait(200);
      const n = document.querySelector('#sAgNotes'); n.value = 'I plan by the due date: always tell me the due date, and the deadline only for a task that has one.'; n.dispatchEvent(new Event('change'));
      // what an agent did: a look at the tasks, a change, and a sync that the token doesn't allow
      const t = T.S.tasks.find(x => x.title.startsWith('Call the plumber'));
      await T.agent.call('update_task', { id: t.key, description: (t.notes ? t.notes + '\n' : '') + 'The boiler is in the basement.', deadlineDate: T.addDays(T.todayKey(), 3) });
      for (const m of [{ tool: 'list_tasks', ok: true, ms: 2 }, { tool: 'update_task', ok: true, ms: 14 }, { tool: 'sync', refused: 'scope' }]) T.agent.logged(m);
      document.querySelector('.aglog').open = true; T.agent.open();
    });
    await shot(page, `agent-access${sfx}.png`);
    if (scheme === 'light') {
      // The setup for a claude.ai connector, with a public address (a tunnel's name).
      await page.fill('#sAgHost', 'tasks.example.com'); await page.dispatchEvent('#sAgHost', 'change');
      await page.selectOption('#sAgFor', 'connector');
      await page.evaluate(() => document.activeElement.blur());
      await page.evaluate(() => { document.querySelector('.aglog').open = false; });
      await shot(page, 'agent-access-connector.png');
    }
    await page.click('#agClose');
    // The change the agent made: in the window at once, not synced yet, and marked as an agent's.
    await page.click('#filters [data-f="home"]');
    await row(page, 'Call the plumber').click();
    await shot(page, `agent-change${sfx}.png`);
    // Two tasks an agent added (docs/AGENT-USE-CASES.md): the ones Claude adds there, on this Friday and Saturday.
    await page.evaluate(async () => {
      const T = window.__taskerSample, tk = T.todayKey(), dow = new Date(tk + 'T12:00').getDay(), fri = T.addDays(tk, (5 - dow + 7) % 7 || 7);
      const L = T.S.lists.find(l => l.title === 'Errands').id;
      await T.agent.call('create_task', { title: 'Pick up new glasses', taskListId: L, scheduledDate: fri, scheduledTime: '16:00' });
      await T.agent.call('create_task', { title: 'Buy birthday card for Sam', taskListId: L, scheduledDate: T.addDays(fri, 1), deadlineDate: T.addDays(fri, 3) });
    });
    await row(page, 'Buy birthday card for Sam').click(); await page.mouse.move(1, 1);
    await page.evaluate(() => { const l = document.querySelector('#list'), h = [...l.querySelectorAll('.day')].find(x => /Tomorrow/.test(x.querySelector('h2')?.textContent)); if (h) l.scrollTop = h.offsetTop - l.offsetTop - 8; });
    await shot(page, `agent-created${sfx}.png`);
  }

  // The filter bar's marks (docs/GUIDE.md, "The filter bar"): a count, orange when overdue tasks are in it;
  // bold where the task in the details is; the pressed one is the current filter; a red border for a
  // deadline today or passed; Search last. The car registration gets a deadline today for the border.
  for (const scheme of ['light', 'dark']) {
    const page = await open(browser, scheme);
    await page.evaluate(() => { const T = window.__taskerSample, t = T.S.tasks.find(x => /car registration/i.test(x.title)); T.setRecords(T.E.edit(T.S.records, t, { ...t, deadline: T.todayKey() })); });
    await page.click('#filters [data-f="home"]');
    await page.evaluate(async () => {   // the car registration in the details: Current, which shows it, is bold; Home is pressed
      const T = window.__taskerSample; T.select(T.S.tasks.find(x => /car registration/i.test(x.title)).key);
      await new Promise(res => setTimeout(res, 20)); document.activeElement.blur();
    });
    const box = await page.locator('#filters').boundingBox();
    await page.evaluate(() => document.fonts.ready);
    const name = `filter-bar${scheme === 'dark' ? '-dark' : ''}.png`;
    await page.screenshot({ path: path.join(out, name), clip: { x: box.x - 8, y: box.y - 8, width: Math.min(box.width, 520) + 16, height: box.height + 16 } });
    console.log('docs/images/' + name);
    await page.close();
  }

  // First start: where should tasks live?
  const welcome = await browser.newPage({ viewport: { width: 1100, height: 720 }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' });
  await welcome.goto(url + '&welcome');
  await welcome.waitForSelector('.welcome');
  await welcome.addStyleTag({ content: WINDOW_CONTROLS });
  await shot(welcome, 'welcome.png');

  // The README's overview picture, made from the screenshots above (scripts/overview.html).
  const ov = await browser.newPage({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 2, colorScheme: 'light' });
  await ov.goto('file://' + path.join(root, 'scripts/overview.html'));
  await ov.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
  await ov.screenshot({ path: path.join(out, 'overview.png'), fullPage: true });
  console.log('docs/images/overview.png');
} finally { await browser.close(); }
