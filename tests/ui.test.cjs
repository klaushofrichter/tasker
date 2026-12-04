const { JSDOM } = require('jsdom');
const path = require('path').resolve(__dirname, '../app') + '/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const errors = [];
  const dom = await JSDOM.fromFile(path + 'index.html', { runScripts: 'dangerously', resources: 'usable', url: 'file://' + path + 'index.html', pretendToBeVisual: true,
    beforeParse(w) { w.CSS = { escape: s => s.replace(/["\\]/g, '\\$&') }; w.structuredClone = structuredClone; for (const k of ['ReadableStream', 'DecompressionStream', 'TextDecoder']) w[k] ||= globalThis[k]; w.addEventListener('error', e => errors.push(e.message)); } });
  const w = dom.window, d = w.document, $ = s => d.querySelector(s);
  await sleep(1500);
  const T = w.__taskerSample; if (!T) throw new Error('sample not booted; errors: ' + errors.join('; '));
  const check = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
  check(d.querySelectorAll('.row').length > 0, 'rows render (' + d.querySelectorAll('.row').length + ')');
  check([...d.querySelectorAll('.chip')].map(c => c.firstChild.textContent).join(',') === 'Default,No date', 'filter chips');
  // toggle done locally
  const ck = $('.row .ck'); ck.checked = true; ck.dispatchEvent(new w.Event('click', { bubbles: true }));
  await sleep(50);
  check($('#sync').classList.contains('on') && /Sync 1 change/.test($('#syncBtn').textContent), 'sync button shows 1 change');
  const key = ck.dataset.ck, id = key.split('|')[1];
  check(T.S.sampleStore.find(t => t.id === id).status === 'needsAction', 'Google copy untouched before sync');
  // conflict: change title in "Google"
  T.S.sampleStore.find(t => t.id === id).title = 'Changed in Google';
  $('#syncBtn').click(); await sleep(300);
  check($('#csheet').classList.contains('open'), 'consolidation dialog opens on sync');
  check(/Changed in Google/.test($('#cfList').textContent), 'dialog shows Google value');
  check($('#cfApply').textContent === 'Apply and sync', 'apply-and-sync label');
  $('#cfApply').click(); await sleep(300);
  const g = T.S.sampleStore.find(t => t.id === id);
  check(g.status === 'completed' && g.title === 'Changed in Google', 'keep mine: my done + Google title merged');
  check(!$('#sync').classList.contains('on'), 'nothing pending after sync');
  // new task via form stays local
  $('#addBtn').click(); await sleep(50);
  $('#fTitle').value = 'Local only task';
  $('#form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(100);
  check(!T.S.sampleStore.some(t => t.title === 'Local only task'), 'Save does not write to Google');
  check(/Sync 1 change/.test($('#syncBtn').textContent), 'new task pending');
  // refresh with a conflicting remote edit opens dialog; choose Google
  const other = T.S.tasks.find(t => !t.pending && t.status !== 'completed');
  T.S.records = T.E.edit(T.S.records, other, { ...other, title: 'Mine edit' });
  T.S.sampleStore.find(t => t.id === other.id).title = 'Theirs edit';
  $('#refresh').click(); await sleep(300);
  check($('#csheet').classList.contains('open') && $('#cfApply').textContent === 'Apply', 'refresh opens dialog (no push)');
  $('#cfAllGoogle').click(); $('#cfApply').click(); await sleep(100);
  check(T.S.tasks.find(t => t.id === other.id).title === 'Theirs edit', 'use Google applied');
  check(T.S.sampleStore.some(t => t.title === 'Local only task') === false, 'refresh never pushes');
  // settings + discard dialog
  $('#settingsBtn').click(); await sleep(50);
  check($('#ssheet').classList.contains('open') && $('#sTray').options.length === 3, 'settings sheet opens');
  $('#sCancel').click();
  $('#discard').click(); await sleep(50);
  check($('#asheet').classList.contains('open'), 'discard asks first');
  [...d.querySelectorAll('#askB button')].find(b => b.textContent === 'Discard').click(); await sleep(50);
  check(!$('#sync').classList.contains('on'), 'discard clears pending');
  // filter chips: due/overdue count, highlight, tooltip
  T.S.records = {};
  const y = new Date(Date.now() - 864e5), pad = n => String(n).padStart(2, '0');
  T.S.sampleStore.push({ id: 'late1', title: 'Overdue test task', status: 'needsAction', listId: 'a', due: `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}T00:00:00.000Z` });
  await T.refresh('auto'); await sleep(100);
  const chips = [...d.querySelectorAll('.chip')];
  check(chips[0].querySelector('.n')?.textContent === '3' && chips[0].classList.contains('late'), 'Default chip: 3 due/overdue, highlighted');
  check(!chips[1].querySelector('.n') && !chips[1].classList.contains('late'), 'No date chip: no number, not highlighted');
  check(/Lists: Current/.test(chips[0].title) && /1 overdue, 2 due today/.test(chips[0].title), 'tooltip names lists and counts');
  // theme setting
  $('#settingsBtn').click(); await sleep(30);
  $('#sTheme').value = 'dark'; $('#sform').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(50);
  check(d.documentElement.dataset.theme === 'dark', 'dark theme applied');
  $('#settingsBtn').click(); await sleep(30);
  $('#sTheme').value = 'system'; $('#sform').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(50);
  check(!d.documentElement.dataset.theme, 'system theme leaves it to the OS');
  // divider
  $('.row').click(); await sleep(30);
  check(!$('#main').classList.contains('nodetail') && $('#split'), 'detail open with divider');
  check($('#main').style.getPropertyValue('--split') === '50%', 'divider defaults to 50:50');
  $('#split').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await sleep(30);
  check($('#main').style.getPropertyValue('--split') === '52%' , 'divider moves with the arrow keys');
  // due-date shortcuts in the detail pane
  const pad2 = n => String(n).padStart(2, '0'), dk = dt => `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  const sel = T.S.tasks.find(t => t.key === T.S.sel), plus = n => { const x = new Date(); x.setDate(x.getDate() + n); return dk(x); };
  check(d.querySelectorAll('.dues [data-due]').length === 5, 'five due shortcuts');
  $('.dues [data-due="3d"]').click(); await sleep(30);
  check(T.S.tasks.find(t => t.key === sel.key).due === plus(3) && T.S.tasks.find(t => t.key === sel.key).pending, 'In 3 days sets the due date locally');
  $('.dues [data-due="week"]').click(); await sleep(30);
  check(T.S.tasks.find(t => t.key === sel.key).due === plus(7), 'In a week');
  $('.dues [data-due="month"]').click(); await sleep(30);
  const m = new Date(); const want = new Date(m.getFullYear(), m.getMonth() + 1, Math.min(m.getDate(), new Date(m.getFullYear(), m.getMonth() + 2, 0).getDate()));
  check(T.S.tasks.find(t => t.key === sel.key).due === dk(want), 'In a month');
  check($('.dues [data-due="month"]').getAttribute('aria-current') === 'true', 'current shortcut is marked');
  // load view
  $('#loadBtn').click(); await sleep(30);
  const cols = d.querySelectorAll('#ldChart .lcol');
  check($('#lsheet').classList.contains('open') && cols.length === 15 && cols[0].dataset.k === 'late', 'load view: overdue column + 14 days');
  const todayCol = [...cols].find(c => c.classList.contains('today'));
  todayCol.dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true })); await sleep(20);
  check(/2 tasks/.test($('#ldDay h5').textContent) && $('#ldDay li'), 'hover lists the day\'s tasks');
  const weCols = [...d.querySelectorAll('#ldChart .lcol.we')], weAxis = d.querySelectorAll('#ldAxis span.we');
  check(weCols.length >= 4 && weCols.every(c => [0, 6].includes(new Date(c.dataset.k + 'T12:00').getDay())) && weAxis.length === weCols.length, 'weekends marked in Load (' + weCols.length + ')');
  $('#ldClose').click();
  $('#settingsBtn').click(); await sleep(30);
  $('#sDays').value = '45'; $('#sform').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(30);
  $('#loadBtn').click(); await sleep(30);
  check(d.querySelectorAll('#ldChart .lcol').length === 31, 'days setting is capped at 30');
  $('#ldClose').click();
  // one-line previews strip formatting and bullets
  const subs = [...d.querySelectorAll('.row .s')].map(x => x.textContent);
  check(subs.length && subs.every(t => !/\*|<u>|(^|· )[-*•] /.test(t)), 'previews show no Markdown markers');
  const plainOf = md => { const r = [...d.querySelectorAll('.row')].find(x => x.textContent.includes(md)); return r?.querySelector('.s')?.textContent; };
  check(plainOf('The Overstory') === 'borrow it from Sam · start before the trip', '* bullets with italics preview cleanly');
  // export / restore of local data
  const snap = T.exportData();
  check(snap.app === 'tasker' && snap.format === 2 && snap.filters.length === 2 && 'records' in snap.state, 'export contains filters, settings and changes');
  check(!!T.readExport('nope').error && !!T.readExport('{"app":"other"}').error && !!T.readExport(JSON.stringify({ ...snap, format: 99 })).error, 'restore rejects non-Tasker, broken and newer files');
  const edited = JSON.parse(JSON.stringify(snap));
  edited.filters.push({ id: 'imp', name: 'Imported', lists: [], dates: 'any', group: 'days' }); edited.settings.loadDays = 21;
  await T.openRestore(); await T.previewRestore(JSON.stringify(edited), 'Tasker test.json');
  check($('#rsheet').classList.contains('open') && !$('#rsGo').disabled && /3 filters/.test($('#rsPrev').textContent), 'restore previews the file');
  $('#rsGo').click(); await sleep(100);
  check(T.FILTERS.length === 3 && T.SET.loadDays === 21 && [...d.querySelectorAll('.chip')].some(c => /Imported/.test(c.textContent)), 'restore replaces filters and settings');
  await T.applyImport(T.readExport(JSON.stringify(snap)).data); await sleep(50);
  check(T.FILTERS.length === 2, 'round trip back to the export');
  // complete export: Google lists and tasks, completed ones included
  const SS = T.S, openCount = () => SS.sampleStore.filter(t => t.status !== 'completed').length;
  SS.sampleStore.push({ id: 'done1', title: 'Old finished task', status: 'completed', listId: 'a' });
  const gd = await T.fetchGoogle();
  check(gd.lists.length === 4 && gd.tasks.length === SS.sampleStore.length && gd.tasks.some(t => t.status === 'completed'), 'export includes every list and task, completed too');
  const full = JSON.stringify(T.exportData(gd));
  check(!T.readExport(full).error && !!T.readExport(JSON.stringify({ ...JSON.parse(full), google: { lists: [], tasks: [{}] } })).error, 'Google data in an export is validated');
  // lose one task in Current and the whole Errands list in Google, then restore tasks only
  const gone = SS.sampleStore.find(t => t.listId === 'a' && t.status !== 'completed' && t.due);
  const errands = SS.sampleStore.filter(t => t.listId === 'd' && t.status !== 'completed').length;
  SS.sampleStore = SS.sampleStore.filter(t => t !== gone && t.listId !== 'd'); SS.sampleLists = SS.sampleLists.filter(l => l.id !== 'd');
  await T.refresh('auto');
  const before = Object.keys(SS.records).length;
  await T.openRestore(); await T.previewRestore(full, 'Tasker full.json');
  check($('#rsTasks')?.checked && new RegExp(`Put back ${errands + 1} open tasks`).test($('#rsPrev').textContent) && /Creates 1 missing list in Google now: Errands/.test($('#rsPrev').textContent), 'restore plans missing tasks and the missing list');
  $('#rsLocal').click(); $('#rsGo').click(); await sleep(150);
  const created = Object.values(SS.records).filter(r => r.kind === 'create');
  check(Object.keys(SS.records).length === before + errands + 1 && SS.sampleLists.some(l => l.title === 'Errands') && created.some(r => r.changes.title === gone.title && r.listId === 'a'), 'missing tasks come back as new tasks, the list is recreated');
  await T.previewRestore(full, 'Tasker full.json');
  check(!$('#rsTasks') || $('#rsTasks').disabled, 'restoring again adds nothing while they wait for Sync');
  await T.sync(); await sleep(150);
  const afterSync = openCount();
  await T.previewRestore(full, 'Tasker full.json');
  check((!$('#rsTasks') || $('#rsTasks').disabled) && openCount() === afterSync && !Object.values(SS.records).some(r => r.kind === 'create'), 'after Sync, restoring again adds nothing');
  // gzip-compressed exports restore too; damaged ones are refused
  const zbytes = new Uint8Array(require('zlib').gzipSync(Buffer.from(full)));
  await T.readExportBytes(zbytes, 'Tasker full.json.gz');
  check(/Tasker full\.json\.gz/.test($('#rsPrev').textContent) && /Google Tasks: 4 lists/.test($('#rsPrev').textContent) && !$('#rsGo').disabled, 'a gzip export previews like plain JSON');
  await T.readExportBytes(new Uint8Array(Buffer.from(full)), 'Tasker full.json');
  check(/Google Tasks: 4 lists/.test($('#rsPrev').textContent), 'plain JSON bytes still read');
  await T.readExportBytes(zbytes.slice(0, 40), 'broken.json.gz');
  check(/could not be decompressed/.test($('#rsPrev').textContent) && $('#rsGo').disabled, 'a damaged gzip file is refused');
  $('#rsCancel').click();
  // switching where tasks live: Google (the sample) → this Mac → Google
  {
    const SS = T.S, gOpen = () => SS.sampleStore.filter(t => t.status !== 'completed').length;
    await T.refresh('auto'); await sleep(50);
    const openBefore = gOpen(), shownBefore = SS.tasks.length, listsBefore = SS.sampleLists.length;
    T.openSettings(); $('#sBackend').value = 'local'; $('#sform').requestSubmit(); await sleep(50);
    check($('#asheet').classList.contains('open') && /Copy all lists and tasks from Google Tasks to this Mac/.test($('#askX').textContent), 'switching asks whether to copy');
    [...d.querySelectorAll('#askB button')].find(b => b.textContent === 'Copy and switch').click(); await sleep(300);
    const store = T.localStore();
    check(T.SET.backend === 'local' && T.api === store && $('#acct').textContent === 'Tasks on this Mac', 'switched to this Mac');
    check((await store.lists()).length === listsBefore && SS.tasks.length === shownBefore, 'same lists and tasks after the switch (' + SS.tasks.length + '/' + shownBefore + ')');
    // a new task in local mode is written straight to the local store
    const L = (await store.lists())[0];
    T.setRecords(T.E.create(SS.records, { title: 'Made on this Mac', notes: '', due: null, status: 'needsAction', listId: L.id }).records); await sleep(200);
    check(Object.keys(SS.records).length === 0 && (await store.list(L.id, true)).some(t => t.title === 'Made on this Mac'), 'local mode saves at once, nothing left to sync');
    check(gOpen() === openBefore, 'Google untouched while on this Mac');
    // back to Google with copy: only the new task is added
    T.openSettings(); $('#sBackend').value = 'google'; $('#sform').requestSubmit(); await sleep(50);
    [...d.querySelectorAll('#askB button')].find(b => b.textContent === 'Copy and switch').click(); await sleep(300);
    check(T.SET.backend === 'google' && gOpen() === openBefore + 1 && SS.sampleStore.some(t => t.title === 'Made on this Mac'), 'switching back copies only what is new');
    check(/Copied 1 task/.test(SS.info || ''), 'switch reports what was copied: ' + SS.info);
    check(T.FILTERS.every(f => f.lists.every(x => !x.startsWith('title:') || !SS.lists.some(l => l.title === x.slice(6)))), 'filters still point at their lists');
  }
  // in the app the Settings button is hidden; the [hidden] rule must beat .ib{display:grid}
  $('#settingsBtn').hidden = true;
  check(w.getComputedStyle($('#settingsBtn')).display === 'none', 'hidden toolbar button really is hidden');
  check(errors.length === 0, 'no script errors ' + errors.join('; '));
  process.exit();
})().catch(e => { console.error('FATAL', e); process.exit(2); });
