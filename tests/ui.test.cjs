const { sleep, check, boot } = require('./helpers.cjs');
(async () => {
  const { w, d, T, errors } = await boot();
  const $ = s => d.querySelector(s);
  const rowOf = x => T.rowEl(x.key ?? x);   // a task's row (a task or its key)
  /* A test task in the first list (today's date view needs ones of its own), and taking them away. */
  const addTask = async (title, due = null) => { const m = T.E.create(T.S.records, { title, notes: '', due, status: 'needsAction', listId: T.S.lists[0].id }); T.setRecords(m.records); await sleep(20); return T.S.tasks.find(t => t.key === m.key); };
  const dropTasks = async (...keys) => { T.setRecords(keys.reduce((r, k) => T.E.revert(r, k), T.S.records)); await sleep(20); };
  /* The question dialog: wait for it, and press one of its buttons by its label. */
  const waitAsk = async () => { for (let i = 0; i < 20 && !$('#asheet').classList.contains('open'); i++) await sleep(5); };
  const pickAsk = label => { for (const b of d.querySelectorAll('#askB button')) if (b.textContent === label) return b.click(); throw new Error('no button ' + label); };
  check(d.querySelectorAll('.row').length > 0, 'rows render (' + d.querySelectorAll('.row').length + ')');
  check([...d.querySelectorAll('.chip[data-f]')].map(c => c.firstChild.textContent).join(',') === 'Default,No date', 'filter chips');
  { // ---------- Search: a filter of its own, always last, not saved
    const chips = () => [...d.querySelectorAll('#filters .chip')], rows = () => [...d.querySelectorAll('.row')], pressed = () => d.querySelector('#filters .chip[aria-pressed="true"]');
    const search = async term => { $('#searchChip').click(); await sleep(20); $('#qIn').value = term; $('#qForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(30); };
    const word = T.S.tasks.find(t => /^[A-Za-z]{5,}/.test(t.title)).title.match(/^[A-Za-z]+/)[0], hits = T.S.tasks.filter(t => T.matchWords({ words: word }, t)).length;
    check(chips().at(-1).id === 'searchChip' && /Search/.test(chips().at(-1).textContent), 'Search is the last chip in the filter row');
    $('#searchChip').click(); await sleep(20);
    check($('#qsheet').classList.contains('open') && d.activeElement === $('#qIn') && pressed().dataset.f === 'default', 'a click opens a small window with a text field; the list waits');
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(20);
    check(!$('#qsheet').classList.contains('open') && pressed().dataset.f === 'default', 'Esc closes it and nothing changes');
    { const m = (words, title, notes = '') => T.matchWords({ words }, { title, notes });
      check(m('Glass', 'Buy glasses') && m('lass', 'New Glasses') && m('GLASSES', 'glasses'), 'words are forgiving: part of a word matches, in any case');
      check(m('Autoinsurance', 'Renew Auto Insurance') && m('auto insurance', 'Autoinsurance is due') && m('auto-insur', 'Auto  Insurance') && m('very urgent', 'x', 'Book it, VERY   urgent.'), 'spaces and hyphens don\'t matter: Autoinsurance finds Auto Insurance, and the other way round');
      check(m('cafe', 'Café visit') && m('Zürich', 'Zurich trip'), 'accents don\'t matter');
      check(!m('art', 'car tires') && !m('toins', 'Auto Insurance') && !m('glassy', 'glasses') && !m('insurance auto', 'Auto Insurance'), 'but letters are not joined across words from the middle of one, and the order counts');
      check(m('zzqx, lass', 'Glasses') && m('', 'anything') && m(' , ', 'anything') && !m('zzqx', 'Glasses'), 'any of the comma-separated words; none: every task'); }
    $('#searchChip').click(); await sleep(20); $('#qIn').value = word.slice(0, 3); $('#qIn').dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(30);
    const part = T.S.tasks.filter(t => T.matchWords({ words: word.slice(0, 3) }, t)).length;
    check($('#qsheet').classList.contains('open') && pressed()?.id === 'searchChip' && rows().length === part && part >= hits, `while typing, the list behind shows the matches at once ("${word.slice(0, 3)}": ${part})`);
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(30);
    check(pressed().dataset.f === 'default' && T.S.search === '', 'Esc puts the list back as it was');
    await search(word.toUpperCase());
    check(!$('#qsheet').classList.contains('open') && pressed()?.id === 'searchChip' && rows().length === hits && hits > 0, `Enter closes it, Search is highlighted and the list shows the matches ("${word}": ${hits})`);
    check(T.FILTERS.every(f => f.id !== T.S.filter) && T.FILTERS.length === 2, 'it is not saved as a filter');
    d.querySelector('.chip[data-f="nodate"]').click(); await sleep(20); $('#searchChip').click(); await sleep(20);
    check($('#qIn').value === word.toUpperCase(), 'the search words are remembered for the session');
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(20);
    await search('zzqx-nothing');
    check(rows().length === 0 && /zzqx-nothing/.test($('.empty').textContent), 'no match: the list says so, with the words');
    check(T.matchWords({ words: '!!!' }, { title: 'abc' }) === false && T.matchWords({ words: '!!!' }, { title: 'wow!!!' }) === true && T.matchWords({ words: '!!!, abc' }, { title: 'abc' }) === true, 'words without letters or digits are looked for as they are (they don\'t match everything)');
    $('#editF').click(); await sleep(20);
    check($('#fsheet').classList.contains('open') && !!d.querySelector('#fsheet [aria-current="true"], #fsheet .on, #fsheet [aria-selected="true"]'), 'the filter editor opens from Search too, on a saved filter');
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(20);
    d.querySelector('.chip[data-f="default"]').click(); await sleep(20);
    $('#searchChip').click(); await sleep(20); $('#qIn').value = 'a'; $('#qIn').dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(20);
    $('#searchChip').click(); await sleep(20);
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(20);
    check(pressed().dataset.f === 'default', 'asked for again while open, the Search window still goes back to where it started');
    $('#qIn').value = ''; $('#qIn').dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(20);
    check(pressed().dataset.f === 'default' && T.S.search === 'zzqx-nothing', 'the field cleared after the window closed (as browsers do on Esc) changes nothing');
    // ---------- which filter holds the task in the details
    d.querySelector('.chip[data-f="default"]').click(); await sleep(20);
    const first = rows()[0].dataset.key; T.select(first); await sleep(20);
    check(d.querySelector('.chip[data-f="default"]').classList.contains('has') && $('#fromF').textContent === 'Default', 'a selected task: its filters are bold in the row, and the details name the filter it was picked from');
    const inNoDate = d.querySelector('.chip[data-f="nodate"]').classList.contains('has');
    d.querySelector('.chip[data-f="nodate"]').click(); await sleep(20);
    check(T.S.sel === first && $('#fromF').textContent === 'Default' && d.querySelector('.chip[data-f="default"]').classList.contains('has') && d.querySelector('.chip[data-f="nodate"]').classList.contains('has') === inNoDate, 'in another filter the task stays, and both still say where it belongs');
    $('#fromF').click(); await sleep(20);
    check(pressed().dataset.f === 'default' && T.S.sel === first && !!T.rowEl(first), 'a click on the name goes back to that filter');
    const none = T.S.tasks.find(t => t.due && !/Current/.test(T.S.lists.find(l => l.id === t.listId)?.title || ''));
    T.select(none.key); await sleep(20);
    check(!d.querySelector('#filters .chip.has') && $('#fromF').textContent === 'No filter match' && $('#fromF').disabled, 'a task that no filter shows: "No filter match"');
    await search(none.title.match(/[A-Za-z]{4,}/)[0]); T.select(none.key); await sleep(20);
    check($('#fromF').textContent === 'Search' && $('#searchChip').classList.contains('has'), 'picked from a search: it says Search');
    $('#close').click(); d.querySelector('.chip[data-f="default"]').click(); await sleep(20);
  }
  // toggle done locally
  const ck = $('.row .ck'); ck.checked = true; ck.dispatchEvent(new w.Event('click', { bubbles: true }));
  await sleep(50);
  check(!$('#syncBtn').hidden && $('#syncBtn').getAttribute('aria-label') === 'Sync 1 change with Google' && $('#syncBtn .sbadge').textContent === '1', 'Google button counts 1 change');
  {   // Discard and Sync name the changed tasks: up to five, then how many more
    const edited = T.S.tasks.find(t => T.S.records[t.key]);
    check(/^Throw away 1 unsynced change:\n• /.test($('#discard').title) && $('#discard').title.includes(edited.title + ' (changed)'), 'Discard names the changed task: ' + JSON.stringify($('#discard').title));
    check($('#syncBtn').title.includes('• ' + edited.title + ' (changed)'), 'so does Sync');
    const snap = T.S.records, more = T.S.tasks.filter(t => !t.virtual && !T.S.records[t.key] && t.status !== 'completed').slice(0, 6);
    let recs = T.S.records; for (const t of more) recs = T.E.edit(recs, t, { ...t, title: t.title + ' +' });
    recs = T.E.create(recs, { title: 'Brand new here', listId: T.S.lists[0].id }).records;
    T.setRecords(recs); await sleep(20);
    const lines = $('#discard').title.split('\n');
    check(lines.filter(l => l.startsWith('• ')).length === 5 && lines[lines.length - 1] === '…and 3 more' && /^Throw away 8 unsynced changes:/.test(lines[0]), 'past five: five titles and how many more: ' + JSON.stringify(lines));
    check(lines[1] === '• Brand new here (new)', 'the latest change first');
    T.setRecords(snap); await sleep(20);
  }
  const key = ck.dataset.ck, id = key.split('|')[1];
  check(T.S.sampleStore.find(t => t.id === id).status === 'needsAction', 'Google copy untouched before sync');
  // conflict: change title in "Google"
  T.google.edit(T.S.sampleStore.find(t => t.id === id), { title: 'Changed in Google' });
  $('#syncBtn').click(); await sleep(300);
  check($('#csheet').classList.contains('open'), 'consolidation dialog opens on sync');
  check(/Changed in Google/.test($('#cfList').textContent), 'dialog shows Google value');
  check($('#cfApply').textContent === 'Apply and sync', 'apply-and-sync label');
  $('#cfApply').click(); await sleep(300);
  const g = T.S.sampleStore.find(t => t.id === id);
  check(g.status === 'completed' && g.title === 'Changed in Google', 'keep mine: my done + Google title merged');
  check($('#discard').hidden && $('#syncBtn .sbadge').hidden, 'nothing pending after sync');
  // new task via form stays local
  $('#addBtn').click(); await sleep(50);
  $('#fTitle').value = 'Local only task';
  $('#form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(100);
  check(!T.S.sampleStore.some(t => t.title === 'Local only task'), 'Save does not write to Google');
  check($('#syncBtn .sbadge').textContent === '1', 'new task pending');
  // refresh with a conflicting remote edit opens dialog; choose Google
  const other = T.S.tasks.find(t => !t.pending && t.status !== 'completed');
  T.S.records = T.E.edit(T.S.records, other, { ...other, title: 'Mine edit' });
  T.google.edit(T.S.sampleStore.find(t => t.id === other.id), { title: 'Theirs edit' });
  $('#refresh').click(); await sleep(300);
  check($('#csheet').classList.contains('open') && $('#cfApply').textContent === 'Apply', 'refresh opens dialog (no push)');
  $('#cfAllGoogle').click(); $('#cfApply').click(); await sleep(100);
  check(T.S.tasks.find(t => t.id === other.id).title === 'Theirs edit', 'use Google applied');
  check(T.S.sampleStore.some(t => t.title === 'Local only task') === false, 'refresh never pushes');
  // descriptions written in Google survive Tasker's editor
  {
    const plainNotes = 'See https://example.com/a for info\n\n\n• one\n  * two\n[old](https://example.com/b) <u>u</u>  \nend';
    const g = T.S.sampleStore.find(t => t.listId === 'a' && t.status !== 'completed' && !T.S.records[t.id]);
    T.google.edit(g, { notes: plainNotes }); await T.refresh('auto');
    const key = T.S.tasks.find(t => t.id === g.id).key;
    const openEdit = async () => { rowOf(key).click(); await sleep(20); $('#dEdit').click(); await sleep(20); };
    const save = async () => { $('#form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(50); };
    await openEdit(); $('#fTitle').value = 'Only the title changed'; await save();
    check(T.S.tasks.find(t => t.key === key).notes === plainNotes, 'editing only the title keeps the description exactly as written in Google');
    await openEdit(); const line = d.createElement('div'); line.textContent = 'added'; $('#fNotes').append(line);
    const a = d.createElement('a'); a.href = 'https://example.com/c'; a.textContent = 'a page'; line.append(' ', a); await save();
    check(T.S.tasks.find(t => t.key === key).notes === 'See https://example.com/a for info\n\n\n• one\n  * two\nold (https://example.com/b) u\nend\nadded a page (https://example.com/c)',
      'an edited description keeps bare links, blank lines and bullet markers; links read "text (address)"; no underline');
    check(!d.querySelector('[data-c="underline"]'), 'no underline button');
  }
  // toolbar order, Briefing, the year on dates
  {
    const ids = [...d.querySelectorAll('header > button, header > span')].map(e => e.id).filter(Boolean);
    check(ids.join() === 'briefBtn,editF,loadBtn,refresh,syncBtn,sync,settingsBtn,addBtn', 'toolbar: Briefing, filters, Load, Refresh, Google, Discard (right of Sync), Settings, New task');
    {   // Tasker's own tooltips: after a second (the system's take about two), with what a button is and how things are
      const r = $('#refresh'), text = r.title, over = el => el.dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true })), out = el => el.dispatchEvent(new w.MouseEvent('mouseout', { bubbles: true, relatedTarget: d.body }));
      check(/Refresh/.test(text) && /Last read|read at/i.test(text), 'Refresh says what it does and when tasks were last read: ' + text);
      check(T.TIP.ms === 1000, 'the tooltip waits a second'); T.TIP.ms = 80;   // (shorter here)
      over(r); await sleep(40);
      check(!r.hasAttribute('title') && $('#tip').hidden, 'while the pointer is on it, the system\'s tooltip is kept away, and halfway there is none yet');
      await sleep(60);
      check(!$('#tip').hidden && $('#tip').textContent === text, 'then Tasker\'s tooltip shows the same text');
      for (const key of ['Meta', 'Shift']) d.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true }));
      check(!$('#tip').hidden, 'a modifier key alone (as for ⌘⇧4, a screenshot) leaves it up');
      d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'a', bubbles: true }));
      check($('#tip').hidden && r.title === text, 'another key closes it');
      over(r); await sleep(100);
      out(r); await sleep(10);
      check($('#tip').hidden && r.title === text, 'the pointer leaves: the tooltip goes, and the title is back');
      for (const id of ['briefBtn', 'editF', 'loadBtn', 'syncBtn', 'addBtn', 'acct']) check(($(`#${id}`).title || '').length > 12, `#${id} has a tooltip: ${$(`#${id}`).title.split('\n')[0]}`);
      check(/filter/i.test($('#editF').title) && /Current|Default|showing/i.test($('#editF').title), 'Edit filters names the filter shown: ' + $('#editF').title);
    }
    check(d.querySelector('.tbar #agentMark').hidden && d.querySelector('#agentMark').nextElementSibling === d.querySelector('#acct'), 'the agent-access mark is in the title bar, before the account, hidden while that is off');
    check(!!$('#syncBtn svg.g') && $('#syncBtn svg.g path').length !== 0, 'the sync button is the colored Google G');
    check(!$('#briefBtn').hidden, 'Briefing button is on by default');
    let asked = null; const real = T.SAMPLE;
    T.SAMPLE = (prompt, opts) => { asked = { prompt, opts }; return real(prompt, opts); };
    $('#briefBtn').click(); await sleep(60);
    check($('#bsheet').classList.contains('open') && /overdue/.test($('.bsum').textContent), 'Briefing opens with Claude\'s summary');
    check($('#bAgain').textContent === 'Update Briefing', 'its button to write it anew says Update Briefing');
    check(asked?.opts.model === 'claude-sonnet-5-5' && asked.opts.effort === 'medium', 'Briefing asks Sonnet with medium effort by default');
    check(!/alex\.rivera|"id"|webViewLink|selfLink/.test(asked.prompt), 'Claude gets titles, lists, dates and notes: no account, ids or Google links');
    const secs = [...d.querySelectorAll('.bsec h5')].map(h => h.textContent);
    check(secs.length === 3 && /^Overdue/.test(secs[0]) && /^Today/.test(secs[1]) && /^Coming up/.test(secs[2]), 'Overdue, Today and Coming up sections');
    check(d.querySelectorAll('.bfocus li').length > 0 && /Sonnet 5\.5, medium effort/.test($('#bFoot').textContent), 'what to start with, and which model wrote it');
    const first = d.querySelector('.bsec [data-tk]'); const key = first.dataset.tk; first.click(); await sleep(20);
    check(!$('#bsheet').classList.contains('open') && T.S.sel === key, 'a task in the briefing opens it');
    T.SAMPLE = () => Promise.reject({ code: 'rate_limited', message: 'busy' });
    $('#briefBtn').click(); await sleep(40);
    check(/usage limit/.test($('.bsum').textContent), 'a refused briefing says why');
    $('#bClose').click(); T.SAMPLE = real;
    $('#settingsBtn').click(); await sleep(20);
    check(!$('#sBriefModel').disabled && $('#sBriefModel').value === 'sonnet' && $('#sBriefEffort').value === 'medium', 'Settings: Briefing on, Sonnet, medium');
    $('#sBriefModel').value = 'opus'; $('#sBrief').checked = false; $('#sBrief').dispatchEvent(new w.Event('change'));
    check($('#sBriefModel').disabled, 'model choice is off while Briefing is off');
    check($('#sMax').value === '5' && $('#sMaxV').textContent === '10 MB', 'Settings: the attachment limit is 10 MB');
    $('#sMax').value = '12'; $('#sMax').dispatchEvent(new w.Event('input'));
    check($('#sMaxV').textContent === '100 MB', 'the slider shows its value as it moves');
    $('#sform').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(50);
    check($('#briefBtn').hidden && T.SET.briefing === false && T.SET.briefModel === 'opus', 'Briefing off hides the button and keeps the model');
    check(T.SET.maxUploadMB === 100, 'the limit is saved');
    T.SET.briefing = true; T.SET.briefModel = 'sonnet'; T.SET.maxUploadMB = 10; w.eval('render()');
    const next = `${new Date().getFullYear() + 1}-03-02`;
    check(T.fmtShort(next).includes(String(new Date().getFullYear() + 1)) && !T.fmtShort(T.todayKey()).includes(String(new Date().getFullYear())), 'dates show the year only when it is not this year');
  }
  // settings + discard dialog
  $('#settingsBtn').click(); await sleep(50);
  check($('#ssheet').classList.contains('open') && $('#sTray').options.length === 3, 'settings sheet opens');
  $('#sCancel').click();
  $('#discard').click(); await sleep(50);
  check($('#asheet').classList.contains('open'), 'discard asks first');
  [...d.querySelectorAll('#askB button')].find(b => b.textContent === 'Discard').click(); await sleep(50);
  check($('#discard').hidden && $('#syncBtn .sbadge').hidden, 'discard clears pending');
  // filter chips: due/overdue count, highlight, tooltip
  T.S.records = {};
  const y = new Date(Date.now() - 864e5), pad = n => String(n).padStart(2, '0');
  T.google.add({ id: 'late1', title: 'Overdue test task', status: 'needsAction', listId: 'a', due: `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}T00:00:00.000Z` });
  await T.refresh('auto');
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
  const due = () => T.S.tasks.find(t => t.key === sel.key).due;
  check(!d.querySelector('#detail .dues') && $('#dDue'), 'detail pane: the date opens a window, no shortcut row');
  $('#dDue').click(); await sleep(10);
  check($('#dsheet').classList.contains('open') && d.querySelectorAll('#dsQuick [data-due]').length === 5 && d.querySelectorAll('#dsCals .cal').length === 2, 'date window: five quick choices and two months');
  const days = [...d.querySelectorAll('#dsCals [data-day]')], tk = plus(0);
  check(days.filter(b => b.dataset.day < tk).every(b => b.disabled) && days.filter(b => b.dataset.day >= tk).every(b => !b.disabled) && days.find(b => b.dataset.day === tk)?.classList.contains('today'), 'past days disabled, today and later can be picked');
  $('#dsQuick [data-due="2d"]').click(); await sleep(30);
  check(!$('#dsheet').classList.contains('open') && due() === plus(2) && T.S.tasks.find(t => t.key === sel.key).pending, 'In 2 days sets the date locally and closes the window');
  $('#dDue').click(); $('#dsQuick [data-due="week"]').click(); await sleep(30);
  check(due() === plus(7), 'In a week');
  $('#dDue').click(); $('#dsQuick [data-due="month"]').click(); await sleep(30);
  const m = new Date(); const want = new Date(m.getFullYear(), m.getMonth() + 1, Math.min(m.getDate(), new Date(m.getFullYear(), m.getMonth() + 2, 0).getDate()));
  check(due() === dk(want), 'In a month');
  $('#dDue').click(); await sleep(10);
  check($('#dsQuick [data-due="month"]').getAttribute('aria-current') === 'true' && $(`#dsCals [data-day="${dk(want)}"]`)?.getAttribute('aria-current') === 'true', 'the current date is marked in quick choices and calendar');
  const pick = plus(10); while (!$(`#dsCals [data-day="${pick}"]`) && !$('#dsPrev').disabled) $('#dsPrev').click();   // the window opened on the date's month
  $(`#dsCals [data-day="${pick}"]`).click(); await sleep(30);
  check(due() === pick && !$('#dsheet').classList.contains('open'), 'a calendar day sets the date and closes');
  $('#dDue').click(); const past = d.querySelector('#dsCals [data-day]:disabled'); if (past) past.click(); await sleep(10);
  check(due() === pick, 'a past day cannot be picked');
  $('#dsCancel').click(); await sleep(10);
  check(!$('#dsheet').classList.contains('open') && due() === pick, 'Cancel closes without a change');
  $('#dDue').click(); $('#dsClear').click(); await sleep(30);
  check(!due() && /No date/.test($('#dDue').textContent), 'No date clears it');
  $('#dDue').click(); check($('#dsClear').hidden, 'No date is hidden when there is no date'); $('#dsQuick [data-due="month"]').click(); await sleep(30);
  // load view (its menu has only filters: one for everything, as a user would make)
  T.FILTERS.push({ id: 'every', name: 'Everything', lists: [], dates: 'any' }); const filter0 = T.S.filter; T.S.filter = 'every';
  $('#loadBtn').click(); await sleep(30);
  const cols = d.querySelectorAll('#ldChart .lcol');
  check($('#lsheet').classList.contains('open') && cols.length === 15 && cols[0].dataset.k === 'late', 'load view: overdue column + 14 days');
  check(cols[0].classList.contains('locked') && d.querySelectorAll('#ldChart .lcol.locked').length === 1 && /Overdue/.test($('#ldDay h5').textContent), 'Load opens with the left-most day picked and framed');
  const todayCol = [...cols].find(c => c.classList.contains('today'));
  todayCol.dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true })); await sleep(20);
  check(/2 tasks/.test($('#ldDay h5').textContent) && $('#ldDay li'), 'hover lists the day\'s tasks');
  todayCol.click(); await sleep(10);
  const otherCol = [...d.querySelectorAll('#ldChart .lcol')].find(c => c !== todayCol && c.dataset.k !== 'late');
  otherCol.dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true })); await sleep(10);
  check(todayCol.classList.contains('locked') && d.querySelectorAll('#ldChart .lcol.locked').length === 1, 'a clicked day is framed, also while hovering another');
  todayCol.click(); await sleep(10);
  check(!d.querySelector('#ldChart .lcol.locked'), 'a second click lets go of the day');
  const weCols = [...d.querySelectorAll('#ldChart .lcol.we')], weAxis = d.querySelectorAll('#ldAxis span.we');
  check(weCols.length >= 4 && weCols.every(c => [0, 6].includes(new Date(c.dataset.k + 'T12:00').getDay())) && weAxis.length === weCols.length, 'weekends marked in Load (' + weCols.length + ')');
  {
    const open = T.S.tasks.filter(t => t.status !== 'completed'), lastDay = new Date(); lastDay.setDate(lastDay.getDate() + 13);
    const lastKey = `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, '0')}-${String(lastDay.getDate()).padStart(2, '0')}`;
    const shown = open.filter(t => t.due && t.due <= lastKey).length, outside = open.filter(t => !t.due || t.due > lastKey).length;
    check($('#ldCount').textContent === `${shown} shown` + (outside ? ` · ${outside} outside` : ''), `Load title counts: ${$('#ldCount').textContent} (want ${shown} shown, ${outside} outside)`);
    check(/without a date/.test($('#ldCount').title), 'outside count explains itself: ' + $('#ldCount').title);
    $('#ldScope').value = 'nodate'; $('#ldScope').dispatchEvent(new w.Event('change')); await sleep(20);
    check(/^0 shown · \d+ outside$/.test($('#ldCount').textContent), 'a no-date filter: nothing on the chart, all outside');
    $('#ldScope').value = 'every'; $('#ldScope').dispatchEvent(new w.Event('change'));
  }
  // Load: the menu has only filters; each task has quick moves (no list name)
  {
    const opts = [...$('#ldScope').options].map(o => o.textContent);
    check(opts.join() === T.FILTERS.map(f => f.name).join() && $('#ldScope').value === T.S.filter, 'the Load menu lists only the filters, starting with the one shown: ' + opts.join(', '));
    const tk = T.todayKey(), day = [...d.querySelectorAll('#ldChart .lcol')].find(c => c.dataset.k !== 'late' && c.dataset.k > tk && !c.classList.contains('zero'));
    day.click(); await sleep(10);
    const li = [...d.querySelectorAll('#ldDay li')].find(x => x.querySelector('.qa')), key = li.querySelector('[data-tk]').dataset.tk;
    check([...li.querySelectorAll('.qa button')].map(b => b.textContent).join() === '−1,+1,+2,+7' && !li.textContent.includes(T.S.lists[0].title), 'a later day\'s task: −1, +1, +2, +7, and no list name');
    const n = d.querySelectorAll('#ldDay li').length;
    li.querySelector('[data-lmv]').click(); await sleep(20);
    check(T.S.tasks.find(t => t.key === key).due === T.addDays(day.dataset.k, -1) && d.querySelectorAll('#ldDay li').length === n - 1 && d.querySelector('#ldChart .lcol.locked')?.dataset.k === day.dataset.k,
      '−1 moves it a day earlier at once: it leaves the day, which stays shown');
    const todayCol = d.querySelector('#ldChart .lcol.today'); todayCol.click(); await sleep(10);
    const tl = $('#ldDay li');
    if (tl) check([...tl.querySelectorAll('.qa button')].map(b => b.textContent).join() === '+1,+2,+7', 'today\'s tasks: no −1');
    const late = d.querySelector('#ldChart .lcol.late');
    if (late) { late.click(); await sleep(10); check([...$('#ldDay li .qa').querySelectorAll('button')].map(b => b.textContent).join() === '+0,+1,+2,+7', 'overdue tasks: +0, +1, +2, +7 from today, as in the list'); }
    T.setRecords(T.E.revert(T.S.records, key)); await sleep(20);
  }
  $('#ldClose').click();
  $('#settingsBtn').click(); await sleep(30);
  $('#sDays').value = '45'; $('#sform').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(30);
  $('#loadBtn').click(); await sleep(30);
  check(d.querySelectorAll('#ldChart .lcol').length === 31, 'days setting is capped at 30');
  $('#ldClose').click();
  T.FILTERS.splice(T.FILTERS.findIndex(f => f.id === 'every'), 1); T.S.filter = filter0;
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
  edited.filters.push({ id: 'imp', name: 'Imported', lists: [], dates: 'any' }); edited.settings.loadDays = 21;
  {
    const h = T.inline('[see https://a.example](https://b.example) and https://c.example');
    check(h === '<a href="https://b.example" target="_blank" rel="noopener">see https://a.example</a> and <a href="https://c.example" target="_blank" rel="noopener">https://c.example</a>', 'notes: a URL in a link\'s text is not a second link inside it: ' + h);
    const long = 'https://www.google.com/maps/place/Rudy+%26+Paco/@29.30,-94.79,16z/data=!4m6&entry=ttu';
    const shown = T.mdToHtml('Dinner: ' + long + '\n- also ' + long);
    check((shown.match(/<a href="https:\/\/www\.google\.com\/maps\/place\/Rudy\+%26\+Paco\/@29\.30,-94\.79,16z\/data=!4m6&amp;entry=ttu" title="[^"]+" target="_blank" rel="noopener">https:\/\/www\.google\.com\/maps\/place\/Ru…<\/a>/g) || []).length === 2,
      'a long address shows shortened, the link and tooltip whole: ' + shown);
    check(T.mdToHtml('https://c.example/short').includes('>https://c.example/short</a>'), 'a short address shows whole');
    const ed = T.mdToHtml('See ' + long, true);
    check(ed.includes('>' + long.replace(/&/g, '&amp;') + '</a>'), 'the editor shows a long address whole, so it is saved unchanged');
  }
  await T.openRestore(); await T.previewRestore(JSON.stringify(edited), 'Tasker test.json');
  check($('#rsheet').classList.contains('open') && !$('#rsGo').disabled && /3 filters/.test($('#rsPrev').textContent), 'restore previews the file');
  $('#rsGo').click(); await sleep(100);
  check(T.FILTERS.length === 3 && T.SET.loadDays === 21 && [...d.querySelectorAll('.chip')].some(c => /Imported/.test(c.textContent)), 'restore replaces filters and settings');
  await T.applyImport(T.readExport(JSON.stringify(snap)).data); await sleep(50);
  check(T.FILTERS.length === 2, 'round trip back to the export');
  { const other = JSON.parse(JSON.stringify(T.exportData())); other.settings.backend = T.SET.backend === 'local' ? 'google' : 'local';
    const was = T.SET.backend; await T.applyImport(T.readExport(JSON.stringify(other)).data); await sleep(30);
    check(T.SET.backend === was, 'restore keeps the Google sync setting'); }
  // complete export: Google lists and tasks, completed ones included
  const SS = T.S, openCount = () => SS.sampleStore.filter(t => t.status !== 'completed').length;
  T.google.add({ id: 'done1', title: 'Old finished task', status: 'completed', listId: 'a' });
  const gd = await T.fetchAll();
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
  { const c = created.find(r => r.changes.title === gone.title); check(c.changes.due === gone.due.slice(0, 10) && /^\d{4}-\d\d-\d\dT00:00:00\.000Z$/.test(T.E.bodyOf(c.changes, true).due), 'restored task keeps its due date: ' + c.changes.due); }
  await T.previewRestore(full, 'Tasker full.json');
  check(!$('#rsTasks') || $('#rsTasks').disabled, 'restoring again adds nothing while they wait for Sync');
  await T.sync();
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
  // background check: the Sync button shows when a sync is needed
  {
    const SS = T.S;
    await T.refresh('manual');
    check(!$('#syncBtn').hidden && $('#syncBtn .sbadge').hidden && /Up to date with Google Tasks/.test($('#syncBtn').title), 'Sync button is there and up to date');
    T.google.add({ id: 'g-new', title: 'Added in Google meanwhile', status: 'needsAction', listId: 'a', position: '00000' });
    await T.checkGoogle(); await sleep(20);
    check(!$('#syncBtn .sbadge').hidden && /Sync needed: Google Tasks has changes/.test($('#syncBtn').title) && !SS.tasks.some(t => t.id === 'g-new'), 'check marks Sync as needed without importing');
    await T.refresh('manual');
    check($('#syncBtn .sbadge').hidden && SS.tasks.some(t => t.id === 'g-new'), 'refresh imports and clears the mark');
    const t0 = SS.tasks.find(t => t.id === 'g-new');
    T.setRecords(T.E.edit(SS.records, t0, { ...t0, title: 'Renamed here' })); await sleep(20);
    check(!$('#syncBtn .sbadge').hidden && /Sync needed: 1 change made here/.test($('#syncBtn').title), 'local change marks Sync as needed');
    await T.sync();
    check($('#syncBtn .sbadge').hidden && SS.sampleStore.some(t => t.title === 'Renamed here'), 'sync clears the mark');
    // G in the details and in the edit window: syncs this one task, and only it
    {
      const pick = (...not) => SS.tasks.find(t => !t.pending && t.status !== 'completed' && !t.repeat && !t.virtual && t.id !== 'g-new' && !not.includes(t.id));
      const store = id => SS.sampleStore.find(t => t.id === id);
      const a = pick(), b = pick(a.id), c = pick(a.id, b.id);
      const cTitle = store(c.id).title, was = [a, b, c].map(t => ({ ...store(t.id) }));
      T.setRecords([[a, 'One A'], [b, 'One B'], [c, 'One C']].reduce((r, [t, title]) => T.E.edit(r, t, { ...t, title }), SS.records)); await sleep(20);
      T.select(a.key); await sleep(20);
      check(!!$('#dSync .g') && /this task/i.test($('#dSync').title), 'the details have a G button that syncs this task');
      $('#dSync').click(); await sleep(300);
      check(store(a.id).title === 'One A' && !SS.records[a.key] && store(b.id).title !== 'One B' && !!SS.records[b.key] && !!SS.records[c.key], 'G sends this task only; the other changes wait');
      check(SS.sel === a.key && $('#syncBtn .sbadge').textContent === '2', 'it stays selected; the count shows what is left');
      T.google.edit(store(b.id), { notes: 'Notes from Google' });
      T.select(b.key); await sleep(20);
      $('#dSync').click(); await sleep(300);
      check($('#csheet').classList.contains('open') && $('#cfApply').textContent === 'Apply and sync' && /One B/.test($('#cfList').textContent), 'changed in Google too: the conflict dialog opens');
      $('#cfApply').click(); await sleep(300);
      check(store(b.id).title === 'One B' && store(b.id).notes === 'Notes from Google' && !SS.records[b.key] && store(c.id).title === cTitle && !!SS.records[c.key], 'Apply and sync sends this task only');
      // the edit window: G saves, then syncs this task
      T.select(c.key); await sleep(20); $('#dEdit').click(); await sleep(20);
      check(!$('#fSync').hidden && !!$('#fSync .g') && /this task/i.test($('#fSync').title), 'the edit window has the G button too');
      $('#fTitle').value = 'Saved and synced';
      $('#fSync').click(); await sleep(300);
      check(!$('#sheet').classList.contains('open') && store(c.id).title === 'Saved and synced' && !SS.records[c.key], 'G there saves and syncs');
      $('#addBtn').click(); await sleep(20);
      $('#fTitle').value = 'New and synced at once'; $('#fSync').click(); await sleep(300);
      check(SS.sampleStore.some(t => t.title === 'New and synced at once') && !Object.keys(SS.records).length && SS.tasks.find(t => t.key === SS.sel)?.title === 'New and synced at once', 'a new task too: it goes to Google and stays selected');
      const n = SS.tasks.find(t => t.key === SS.sel); T.select(n.key); await sleep(20);
      $('#dSync').click(); await sleep(300);
      check(!Object.keys(SS.records).length, 'with nothing to send, G just reads Google');
      T.select(SS.upcoming[0]?.key); await sleep(20);
      check(!SS.upcoming.length || !$('#dSync'), 'not on the next time of a repeating task');
      for (const x of was) T.google.edit(store(x.id), { title: x.title, notes: x.notes });   // as they were, for the tests below
      SS.sampleStore = SS.sampleStore.filter(t => t.title !== 'New and synced at once'); await T.refresh('auto');
    }
    // the check sees times, repeats and deadlines changed in Google too: Google moves the task's `updated` then (measured)
    {
      const g = SS.sampleStore.find(t => t.id === 'g-new');
      T.google.edit(g, { extra: { deadline: T.addDays(T.todayKey(), 9) } });
      await T.checkGoogle(); await sleep(20);
      check(!$('#syncBtn .sbadge').hidden && SS.googleAhead, 'a deadline set in Google marks Sync as needed');
      await T.refresh('manual');
      const t1 = SS.tasks.find(t => t.id === 'g-new');
      T.setRecords(T.E.edit(SS.records, t1, { ...t1, title: 'Renamed again here' })); await sleep(20);
      const g2 = SS.sampleStore.find(t => t.status !== 'completed' && t.id !== 'g-new' && t.extra?.time);
      const time0 = g2.extra.time; T.google.edit(g2, { extra: { time: time0 === '07:15' ? '07:45' : '07:15' } });
      await T.checkGoogle(); await sleep(20);
      const b = $('#syncBtn .sbadge');
      check(b.textContent === '1' && b.classList.contains('ahead') && /1 change made here, Google Tasks has changes/.test($('#syncBtn').title), 'with changes here too, the badge counts them and still marks that Google changed');
      await T.sync();
      check(b.hidden && !b.classList.contains('ahead'), 'sync clears both');
      T.google.edit(g2, { extra: { time: time0 } }); await T.refresh('auto');
    }
    // a field Google Tasks didn't have when Tasker was written
    const fut = SS.sampleStore.find(t => t.status !== 'completed'); fut.futureField = { x: 1 }; fut.deadline = { date: { year: 2026, month: 12, day: 31 } };   // as the Tasks API sends a deadline since December 2026
    await T.checkGoogle(); await sleep(20);
    check(/doesn't know yet:.*futureField/.test($('#list').textContent), 'unknown Google field is reported');
    check(!/doesn't know yet:.*deadline/.test($('#list').textContent), "the Tasks API's own deadline field is known (Tasker reads deadlines there)");
    $('#ackFields').click(); await T.checkGoogle(); await sleep(20);
    check(!/futureField/.test($('#list').textContent) && T.SET.ackFields.includes('futureField'), 'acknowledged once, not shown again');
    delete fut.futureField;
    // About shows the version
    T.openAbout();
    check($('#absheet').classList.contains('open') && /Version dev/.test($('#abBody').textContent) && /synced with Google Tasks/.test($('#abBody').textContent), 'About shows version and mode');
    check($('#abGitHub').href === 'https://github.com/klaushofrichter/tasker' && $('#abGitHub').target === '_blank' && [...d.querySelectorAll('#abBody a')].map(x => x.href).join() === 'https://github.com/klaushofrichter/tasker/blob/main/docs/GUIDE.md,https://github.com/klaushofrichter/tasker/releases', 'About links to GitHub, the guide and the releases');
    $('#abClose').click();
  }
  // Google sync off and on again
  {
    const SS = T.S, gOpen = () => SS.sampleStore.filter(t => t.status !== 'completed').length, gAll = SS.sampleStore.length;
    const shownBefore = SS.tasks.length, listsBefore = SS.sampleLists.length, openBefore = gOpen(), nextBefore = SS.upcoming.map(u => u.title + ' ' + u.due);
    
    // an unsynced change is synced first
    const t1 = SS.tasks.find(t => t.listId === 'b');
    T.setRecords(T.E.edit(SS.records, t1, { ...t1, title: t1.title + ' (edited before turning sync off)' })); await sleep(20);
    T.openSettings(); check($('#sSync').checked, 'Google sync is on by default');
    check($('#sStore').textContent === 'in this browser', 'Settings: the browser preview keeps local tasks in this browser, not in a file');
    $('#sSync').checked = false; $('#sform').requestSubmit(); await sleep(50);
    check(/Sync 1 change first/.test($('#askT').textContent), 'turning off asks to sync pending changes first');
    pickAsk('Sync and turn off'); await sleep(200);
    check(/Turn off Google sync/.test($('#askT').textContent), 'then confirms turning off');
    pickAsk('Turn off sync'); await sleep(300);
    const store = T.localStore();
    check(T.SET.backend === 'local' && T.api === store && $('#acct').textContent === 'Tasks on this Mac' && $('#syncBtn').hidden, 'sync is off, no Google button');
    check(SS.sampleStore.some(t => t.title.endsWith('(edited before turning sync off)')), 'the pending change reached Google first');
    const mine = (await Promise.all((await store.lists()).map(l => store.list(l.id, true)))).flat();
    check((await store.lists()).length === listsBefore && mine.length === gAll + nextBefore.length && SS.tasks.length === shownBefore + nextBefore.length, 'this Mac has a copy of everything (' + mine.length + '/' + gAll + ')');
    check(nextBefore.length > 0 && !SS.upcoming.length && nextBefore.every(n => SS.tasks.some(t => t.repeat && t.title + ' ' + t.due === n)), 'a "next time" Google had only as a rule is a real task on this Mac: ' + nextBefore.join());
    // working on this Mac: saved at once, Google untouched
    const L = (await store.lists())[0];
    T.setRecords(T.E.create(SS.records, { title: 'Made on this Mac', notes: '', due: null, status: 'needsAction', listId: L.id }).records); await sleep(200);
    check(Object.keys(SS.records).length === 0 && (await store.list(L.id, true)).some(t => t.title === 'Made on this Mac') && gOpen() === openBefore, 'on this Mac changes are saved at once, Google untouched');
    // an edit made while the task is being saved is saved after it: one task, not two
    {
      const insert = store.insert; store.insert = async (...a) => { await sleep(40); return insert(...a); };   // a slow disk
      const made = T.E.create(SS.records, { title: 'Typed fast', notes: '', due: null, status: 'needsAction', listId: L.id });
      T.setRecords(made.records); await sleep(10);
      const row = SS.tasks.find(t => t.key === made.key);
      T.setRecords(T.E.edit(SS.records, row, { ...row, title: 'Typed fast, then more' })); await sleep(300);
      store.insert = insert;
      const got = (await store.list(L.id, true)).map(t => t.title).filter(x => x.startsWith('Typed fast'));
      check(got.join() === 'Typed fast, then more' && !Object.keys(SS.records).length, 'a task edited while it is being saved is one task, with the edit: ' + got.join(' | '));
      for (const t of await store.list(L.id, true)) if (t.title.startsWith('Typed fast')) await store.del(L.id, t.id);
      await T.refresh('auto');
    }
    // turning on while Google can't be reached: stays on this Mac
    const keep = SS.sampleLists; SS.sampleLists = null;
    T.openSettings(); $('#sSync').checked = true; $('#sform').requestSubmit(); await sleep(50);
    pickAsk('Turn on and sync'); await sleep(300);
    check(T.SET.backend === 'local' && /could not be turned on.*continues on this Mac/.test(SS.error || ''), 'failed sign-in keeps working on this Mac: ' + SS.error);
    check(T.FILTERS.some(f => f.lists.length) && T.FILTERS.every(f => f.lists.every(x => !x.startsWith('title:'))) && d.querySelectorAll('.row').length > 0, 'and the filters still show their lists: ' + JSON.stringify(T.FILTERS.map(f => f.lists)));
    SS.sampleLists = keep; SS.error = null;
    // turning on: the new task is added to Google, nothing doubled
    T.openSettings(); $('#sSync').checked = true; $('#sform').requestSubmit(); await sleep(50);
    check(/Turn on Google sync/.test($('#askT').textContent) && /added to Google Tasks/.test($('#askX').textContent), 'turning on explains the sync');
    pickAsk('Turn on and sync'); await sleep(300);
    check(T.SET.backend === 'google' && gOpen() === openBefore + 1 && SS.sampleStore.some(t => t.title === 'Made on this Mac'), 'turning on adds only what is new to Google');
    check(/Added 1 task from this Mac/.test(SS.info || ''), 'reports what was added: ' + SS.info);
    check(T.FILTERS.every(f => f.lists.every(x => !x.startsWith('title:') || !SS.lists.some(l => l.title === x.slice(6)))), 'filters still point at their lists');
  }
  // where a task came from: the Gmail link is shown, kept, and moves with the task
  // a link to an email in the description (as an agent makes one: Google's APIs can't set links) counts as from Gmail
  {
    const url = 'https://mail.google.com/mail/?authuser=alex@example.com#all/thread-f:18840|msg-f:18840';
    const t = await addTask('Pay the GitHub invoice', T.todayKey());
    T.setRecords(T.E.edit(T.S.records, t, { ...t, notes: `Due on the 15th.\nEmail: GitHub, Inc.: $4.14 USD (${url})` })); await sleep(20);
    const row = rowOf(T.S.tasks.find(x => x.key === t.key));
    check(!!row?.querySelector('.src svg') && /From Gmail: GitHub, Inc\.: \$4\.14 USD/.test(row.querySelector('.src').title), 'a Gmail link in the description: the envelope in the list, with the subject');
    row.click(); await sleep(20);
    const a = $('#detail a.srcl');
    check(a?.getAttribute('href') === url && /Open in Gmail/.test(a.textContent) && /GitHub, Inc/.test(a.textContent), 'a Gmail link in the description: Open in Gmail in the details');
    const plain = await addTask('No mail here'); T.setRecords(T.E.edit(T.S.records, plain, { ...plain, notes: 'See https://example.com/mail.google.com/x' })); await sleep(20);
    check(!rowOf(T.S.tasks.find(x => x.key === plain.key))?.querySelector('.src'), 'another link is not taken for an email');
    await dropTasks(t.key, plain.key);
  }
  {
    const SS = T.S, st = SS.sampleStore.find(t => t.status !== 'completed' && SS.lists.some(l => l.id === t.listId));
    st.links = [{ type: 'email', description: 'Northwind: Q4 invoice and timesheet', link: 'https://mail.google.com/mail/u/0/#inbox/sample' }];
    await T.refresh('auto');
    const src = SS.tasks.find(t => t.id === st.id);
    const row = rowOf(src);
    check(!!row?.querySelector('.src svg') && /From Gmail: Northwind/.test(row.querySelector('.src').title), 'a task from Gmail is marked in the list');
    row.click(); await sleep(20);
    const a = $('#detail a.srcl');
    check(a?.href.startsWith('https://mail.google.com/') && a.target === '_blank' && /Open in Gmail/.test(a.textContent) && /Q4 invoice/.test(a.textContent), 'details: Open in Gmail with the subject');
    const other = SS.lists.find(l => l.id !== src.listId);
    T.setRecords(T.E.edit(SS.records, src, { ...src, listId: other.id })); await T.sync();
    const moved = SS.sampleStore.find(t => t.id === src.id);
    check(moved?.listId === other.id && moved.links?.[0]?.link === src.links[0].link, 'moving it to another list keeps the same task and its link');
    T.setRecords(T.E.edit(SS.records, SS.tasks.find(t => t.id === src.id), { ...SS.tasks.find(t => t.id === src.id), listId: src.listId })); await T.sync();
    const bad = SS.tasks.find(t => !t.links?.length); bad.links = [{ type: 'email', link: 'javascript:alert(1)' }]; w.eval('render()');
    check(!d.querySelector(`.row[data-key="${bad.key}"] .src`), 'only https links are shown'); delete bad.links;
  }
  // syncing with Google: the Google button pulses, Refresh doesn't spin; a refresh spins Refresh
  {
    const SS = T.S;
    SS.info = null;
    T.setRecords(T.E.create(SS.records, { title: 'Sync animation check', notes: '', due: null, status: 'needsAction', listId: SS.lists[0].id }).records);
    const run = T.sync();
    check($('#syncBtn').classList.contains('busy') && !$('#refresh').classList.contains('spin'), 'sync: a highlight circles the Google button, Refresh stays still');
    await run; await sleep(150);
    check(!$('#syncBtn').classList.contains('busy') && !$('#refresh').classList.contains('spin'), 'after the sync both are still');
    { // no edits while a sync with Google runs: they'd be sent twice or come back as conflicts
      const t = await addTask('Sent while syncing');
      const s2 = T.sync();
      check(d.body.classList.contains('gsync'), 'while syncing, the list rests (checkboxes and quick moves dimmed)');
      const before = SS.records, ck = rowOf(t).querySelector('.ck');
      ck.checked = true; ck.dispatchEvent(new w.Event('click', { bubbles: true }));
      check(SS.records === before && !rowOf(t).querySelector('.ck').checked && $('#toast').textContent === 'Wait for the sync to finish', 'an edit during the sync isn\'t taken (the checkbox springs back, a note says why)');
      await s2; await sleep(150);
      const sent = SS.tasks.find(x => x.title === 'Sent while syncing');
      check(!d.body.classList.contains('gsync') && sent && !sent.pending && SS.sampleStore.filter(x => x.title === 'Sent while syncing').length === 1, 'after the sync, edits work again; the task went to Google once');
    }
    SS.info = null;
    T.setRecords(T.E.create(SS.records, { title: 'Sync note check', notes: '', due: null, status: 'needsAction', listId: SS.lists[0].id }).records);
    await T.sync();
    check(!$('#toast').hidden && $('#toast').textContent === 'Synced 1 change' && !/Synced/.test(SS.info || ''), '"Synced 1 change" shows as a short note under the Google button, not as a bar to acknowledge');
    const r = T.refresh('manual');
    check($('#refresh').classList.contains('spin') && !$('#syncBtn').classList.contains('busy'), 'refresh: Refresh spins, the Google button stays still');
    await r; await sleep(50);
    const listTop = d.querySelectorAll('#list .note').length;
    const n = T.sync();   // nothing to send: still the Google button, not Refresh
    check($('#syncBtn').classList.contains('busy') && !$('#refresh').classList.contains('spin'), 'sync with nothing to send: the Google button, not Refresh');
    await n; await sleep(50);
    check(!$('#syncBtn').classList.contains('busy') && !$('#refresh').classList.contains('spin'), 'and both are still afterwards');
    check(!$('#toast').hidden && $('#toast').textContent === 'Nothing to sync' && d.querySelectorAll('#list .note').length === listTop, '"Nothing to sync" shows under the Google button, not as a bar above the list');
    check(T.TOAST_MS.show === 2000, 'it shows for 2 seconds');
    Object.assign(T.TOAST_MS, { show: 30, fade: 10 }); T.sync(); await sleep(100);
    check($('#toast').hidden, 'and goes by itself');
    Object.assign(T.TOAST_MS, { show: 2000, fade: 400 });
  }
  // the date view: "N days overdue", the repeat rule on hover, quick moves of the due date
  {
    const SS = T.S, tk = T.todayKey(), days = 4;
    const late = await addTask('Quick move check', T.addDays(tk, -days));
    const heads = [...d.querySelectorAll('.day span')].map(x => x.textContent);
    check(heads.some(h => h.endsWith(`${days} day${days === 1 ? '' : 's'} overdue`)), `overdue days say how late: "${days} day(s) overdue"`);
    check(!heads.some(h => / · overdue$/.test(h)), 'no bare "overdue" left');
    const rp = d.querySelector('.row .rpi');
    check(rp && /^Repeats [a-z]/.test(rp.dataset.tip), 'the repeat icon shows the rule on hover: ' + rp?.dataset.tip);
    const qa = r => [...r.querySelectorAll('.qa button')].map(b => b.textContent).join(',');
    check(qa(rowOf(late)) === '+0,+1,+2,+7', 'an overdue task: +0, +1, +2, +7 (counted from today)');
    check(rowOf(late).querySelectorAll('[data-mv]')[1].dataset.mv === T.addDays(tk, 1), '+1 on an overdue task is tomorrow');
    rowOf(late).querySelector('[data-mv]').click(); await sleep(20);
    const moved = SS.tasks.find(t => t.key === late.key);
    check(moved.due.slice(0, 10) === tk && moved.pending && SS.sel !== late.key, '+0 moves it to today at once (a change to sync), without selecting the row');
    check(qa(rowOf(moved)) === '+1,+2,+7', 'a task due today: +1, +2, +7');
    [...rowOf(moved).querySelectorAll('[data-mv]')].at(-1).click(); await sleep(20);
    check(SS.tasks.find(t => t.key === late.key).due.slice(0, 10) === T.addDays(tk, 7), '+7 moves it a week on');
    // a later task: arrows, counted from its own day
    { const now = () => SS.tasks.find(t => t.key === late.key), at = () => now().due.slice(0, 10), mv = n => rowOf(now()).querySelector(`[data-mv="${T.addDays(at(), n)}"]`);
      check(qa(rowOf(now())) === '«,‹,›,»', 'a later task has arrows: a week or a day earlier, a day or a week later: ' + qa(rowOf(now())));
      check(/^A day earlier: \S/.test(mv(-1).title) && mv(-1).getAttribute('aria-label') === 'A day earlier', 'an arrow names its day, and what it does');
      mv(-1).click(); await sleep(20);
      check(at() === T.addDays(tk, 6) && now().pending, '‹ moves it a day earlier, from its own day');
      { const back = rowOf(now()).querySelector('.qa button');
        check(qa(rowOf(now())) === '«,‹,›,»' && back.dataset.mv === tk && back.getAttribute('aria-label') === 'To today', 'less than a week out: « is still there, and leads to today'); }
      mv(7).click(); await sleep(20);
      check(at() === T.addDays(tk, 13), '» moves it a week later');
      mv(-7).click(); await sleep(20); mv(1).click(); await sleep(20); mv(1).click(); await sleep(20);
      check(at() === T.addDays(tk, 8), '« a week earlier, › a day later (twice)');
      $('#list').querySelector(`.row[data-key="${late.key}"]`).click(); await sleep(20);
      check([...d.querySelectorAll('#detail .qa:not(.dq) button')].map(b => b.textContent).join(',') === '«,‹,›,»', 'the details of a later task have the arrows too');
      d.querySelector(`#detail .qa [data-mv="${T.addDays(tk, 1)}"]`).click(); await sleep(20);
      check(at() === T.addDays(tk, 1) && qa(rowOf(now())) === '‹,›,»', '« from the details; due tomorrow, ‹ is left');
      mv(-1).click(); await sleep(20);
      check(at() === tk && qa(rowOf(now())) === '+1,+2,+7', '‹ on a task due tomorrow lands on today, which has the numbers again'); }
    { const b = d.querySelector('.qa button'), r = b.closest('.row'), t = SS.tasks.find(x => x.key === r.dataset.key), before = t.due;
      const ev = new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }); b.dispatchEvent(ev);
      check(!ev.defaultPrevented, 'Enter on a quick-move button is the button\'s (the row doesn\'t take it)'); }
    await dropTasks(late.key);
  }
  // every filter shows rows by day, and tasks without a date last under "Without Due Date"
  {
    const SS = T.S;
    T.FILTERS.push({ id: 'allx2', name: 'All2', lists: [], dates: 'any' });
    SS.filter = 'allx2'; w.eval('render()');
    const heads = [...d.querySelectorAll('.day h2')].map(h => h.textContent);
    check(heads.at(-1) === 'Without Due Date' && heads.filter(h => h === 'Without Due Date').length === 1, 'tasks without a date come last, under "Without Due Date"');
    check(!d.querySelector('#feGroup'), 'the filter editor has no layout choice');
    T.FILTERS.pop(); SS.filter = 'default'; w.eval('render()');
  }
  // the filter editor: name first, then lists; "Only repeating tasks"
  {
    const SS = T.S, fe = $('#fform'), order = [...fe.querySelectorAll('.fld > span')].map(x => x.textContent);
    check(order[0] === 'Name' && order[1] === 'Lists', 'filter editor: the name first, then the lists');
    check(!!$('#feRep'), 'filter editor: an "Only repeating tasks" checkbox');
    T.FILTERS.push({ id: 'repx', name: 'Rep', lists: [], dates: 'any', repeating: true });
    SS.filter = 'repx'; w.eval('render()');
    const keys = [...d.querySelectorAll('.row')].map(r => r.dataset.key), shown = [...SS.tasks, ...SS.upcoming].filter(t => keys.includes(t.key));
    check(shown.length > 0 && shown.every(t => t.repeat), `a repeating-only filter shows only repeating tasks (${shown.length})`);
    T.FILTERS.pop(); SS.filter = 'default'; w.eval('render()');
  }
  // the filter editor: "Only tasks with unsynced changes"
  {
    const SS = T.S, before = SS.records;
    check(!!$('#feUns'), 'filter editor: an "Only tasks with unsynced changes" checkbox');
    const t = SS.tasks.find(x => x.status !== 'completed' && !x.pending && x.due);
    T.setRecords(T.E.edit(SS.records, t, { ...t, title: t.title + ' (edited)' })); await sleep(20);
    T.FILTERS.push({ id: 'unsx', name: 'Uns', lists: [], dates: 'any', unsynced: true });
    SS.filter = 'unsx'; w.eval('render()');
    const keys = [...d.querySelectorAll('.row')].map(r => r.dataset.key), shown = [...SS.tasks, ...SS.upcoming].filter(x => keys.includes(x.key));
    check(keys.includes(t.key) && shown.length > 0 && shown.every(x => x.pending), `an unsynced-only filter shows only changed tasks (${shown.length})`);
    check(/Only tasks with unsynced changes/.test(w.eval('filterTip')(T.FILTERS.at(-1), { open: 0, overdue: 0, today: 0 })), 'the filter tooltip names the condition');
    T.FILTERS.pop(); T.setRecords(before); await sleep(20); SS.filter = 'default'; w.eval('render()');
  }
  // deadlines: filter choices, and a warning when a task is planned after its deadline
  {
    const SS = T.S, tk = T.todayKey(), before = SS.records;
    const showing = f => { T.FILTERS.push({ id: 'dlx', name: 'DL', lists: [], dates: 'any', ...f }); SS.filter = 'dlx'; w.eval('render()');
      const keys = [...d.querySelectorAll('#list .row')].map(r => r.dataset.key); T.FILTERS.pop(); return [...SS.tasks, ...SS.upcoming].filter(t => keys.includes(t.key)); };
    const has = showing({ deadline: 'has' }), soon = showing({ deadline: 'soon', deadlineDays: 10 });
    check(has.length >= 3 && has.every(t => t.deadline), `"Has a deadline" shows only tasks with one (${has.length})`);
    check(soon.some(t => t.title === 'Renew car registration') && !soon.some(t => t.title === 'Security training due') && soon.every(t => t.deadline <= T.addDays(tk, 10)), '"Within 10 days" picks deadlines up to 10 days ahead');
    check(showing({ deadline: 'passed' }).length === 0, '"Passed": none in the sample tasks');
    const car = SS.tasks.find(t => t.title === 'Renew car registration');
    T.setRecords(T.E.edit(SS.records, car, { ...car, deadline: T.addDays(tk, -1) }));
    const passed = showing({ deadline: 'passed' });
    check(passed.length === 1 && passed[0].title === 'Renew car registration' && showing({ deadline: 'soon', deadlineDays: 3 }).some(t => t.title === 'Renew car registration'), '"Passed" shows a passed deadline, and "Within" includes it');
    SS.filter = 'default'; T.setRecords(before);
    // the deadline against the due date: orange less than a week after it, red on or before it, red once passed
    const c2 = SS.tasks.find(t => t.title.startsWith("Call Dr. Patel's office"));   // due today
    const row = () => d.querySelector(`#list .row[data-key="${c2.key}"]`), flag = () => row().querySelector('.t .dl');
    const pill = () => d.querySelector('#detail .meta .dlp');
    const lvl = el => ['late', 'near'].find(c => el.classList.contains(c)) || '';
    const dl = async (deadline, more = {}) => { const cur = SS.tasks.find(t => t.key === c2.key); T.setRecords(T.E.edit(SS.records, cur, { ...cur, deadline, ...more })); T.select(c2.key); await sleep(10); };
    T.FILTERS.push({ id: 'dly', name: 'All lists', lists: [], dates: 'any' }); SS.filter = 'dly'; w.eval('render()');   // every list: rows named theirs
    await dl(T.addDays(tk, 7));
    check(!!flag() && !row().querySelector('.l .dl') && !row().querySelector('.l').textContent.includes(SS.lists.find(l => l.id === c2.listId).title), 'the deadline follows the title (no list name on the right)');
    check(!!pill() && !!d.querySelector('#detail .meta #dDue') && !!pill().querySelector('svg') && pill().textContent.trim() === T.fmtShort(T.addDays(tk, 7)) && /^Deadline: /.test(pill().title), 'the details show the deadline in the row of the due date: a flag and the date: ' + pill().textContent);
    check(lvl(flag()) === '' && lvl(pill()) === '', 'a deadline a week or more after the due date: no colour');
    await dl(T.addDays(tk, 6));
    check(lvl(flag()) === 'near' && lvl(pill()) === 'near' && /6 days after the due date/.test(flag().title) && /6 days after the due date/.test(pill().title), 'less than a week after the due date: orange, in the row and the details: ' + flag().title);
    await dl(tk);
    check(lvl(flag()) === 'late' && lvl(pill()) === 'late' && /on the due date/.test(pill().title), 'on the due date: red: ' + pill().title);
    await dl(T.addDays(tk, -1));
    check(lvl(flag()) === 'late' && /it has passed/.test(flag().title), 'passed: red');
    // quick moves under the dates: the due date's on the left, the deadline's on the right
    const qm = sel => [...d.querySelectorAll('#detail .meta + .mv ' + sel + ' button')].map(b => b.textContent).join(',');
    check(!d.querySelector('#detail .meta .qa') && qm('.qa:not(.dq)') === '+1,+2,+7' && qm('.dq') === '+0,+1,+2,+7', 'under the dates: quick moves for the due date (today) and for a passed deadline: ' + qm('.dq'));
    d.querySelector(`#detail .dq [data-dmv="${T.addDays(tk, 2)}"]`).click(); await sleep(20);
    check(SS.tasks.find(t => t.key === c2.key).deadline === T.addDays(tk, 2) && SS.sel === c2.key && qm('.dq') === '' && lvl(flag()) === 'near', '+2 there moves the deadline to two days from today; a coming deadline has no quick moves');
    await dl(tk);
    check(qm('.dq') === '+1,+2,+7', 'a deadline today: +1, +2, +7');
    await dl(T.addDays(tk, -1));
    await dl(tk, { status: 'completed' });
    check(!!row() && lvl(flag()) === '' && lvl(pill()) === '', 'a completed task: no colour');
    T.setRecords(before); await dl(T.addDays(tk, 1));
    check(lvl(flag()) === 'near' && !/planned after/.test(pill().title), 'due the day before its deadline: orange, no "planned after"');
    d.querySelector(`#list .row[data-key="${c2.key}"] .qa [data-mv="${T.addDays(tk, 2)}"]`).click(); await waitAsk();
    check($('#asheet').classList.contains('open'), 'moving it past its deadline asks first');
    pickAsk('Move anyway'); await sleep(20);
    check(lvl(flag()) === 'late' && /planned after it/.test(flag().title) && /planned after it/.test(pill().title), 'due after its deadline: a red flag, and the details say "planned after it"');
    T.setRecords(before);
    T.FILTERS.pop(); SS.filter = 'default'; w.eval('render()');
  }
  // due date and deadline together (docs/DEADLINES.md): a task's place is the earlier of the two
  {
    const SS = T.S, tk = T.todayKey(), D = n => T.addDays(tk, n), before = SS.records, ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
    const mk = async (title, due, deadline, more = {}) => { const m = T.E.create(SS.records, { title, notes: '', due, deadline, status: 'needsAction', listId: SS.lists[0].id, ...more }); T.setRecords(m.records); await sleep(10); return m.key; };
    const cur = key => SS.tasks.find(t => t.key === key), row = key => d.querySelector(`#list .row[data-key="${key}"]`);
    const asking = () => $('#asheet').classList.contains('open'), buttons = () => [...d.querySelectorAll('#askB button')].map(b => b.textContent).join(',');
    const edit = async (key, ch) => { T.setRecords(T.E.edit(SS.records, cur(key), { ...cur(key), ...ch })); await sleep(10); };
    T.FILTERS.push({ id: 'dlz', name: 'DLZ', lists: [], dates: 'any' }, { id: 'dln', name: 'DLN', lists: [], dates: 'any', words: 'zzznothing' }, { id: 'dlu', name: 'DLU', lists: [], dates: 'none' });
    SS.filter = 'dlz'; w.eval('render()');
    const chip = id => d.querySelector(`#filters .chip[data-f="${id}"]`), count = id => +(chip(id).querySelector('.n')?.textContent || 0);
    const n0 = count('dlz'), border0 = chip('dlz').classList.contains('dlate');

    // the five cases
    const plain = await mk('P1 due only', D(2), null), slack = await mk('P2 deadline later', D(2), D(12)), same = await mk('P2 same day', D(2), D(2));
    const conf = await mk('P3 deadline first', D(4), D(2), { time: '10:00' }), only = await mk('P4 deadline only', null, D(2)), bare = await mk('P5 neither', null, null);
    const timed = await mk('P1 timed', D(2), null, { time: '08:00' });
    check([plain, slack, same, conf, only, timed].every(k => row(k).dataset.day === D(2)) && row(bare).dataset.day === 'none', 'each task is listed under the earlier of its due date and deadline; one with neither under "Without Due Date"');
    const order = [...d.querySelectorAll(`#list .row[data-day="${D(2)}"]`)].map(r => r.dataset.key);
    check(Math.max(order.indexOf(conf), order.indexOf(only)) < order.indexOf(timed) && order.indexOf(timed) < order.indexOf(plain), 'within a day: tasks placed by their deadline, then timed ones, then the rest');
    check(!!row(conf).querySelector('.dbd') && !row(conf).querySelector('.qa') && !row(conf).querySelector('.tm') && row(conf).querySelector('.dl').classList.contains('late'), 'deadline before due: a red flag and a "Deadline before due" button; no quick moves, no time');
    check(/Deadline before due/.test(row(conf).querySelector('.dbd').textContent) && row(conf).querySelector('.dbd').title.includes(T.fmtShort(D(4))), 'the button names the due date in its tooltip');
    check(!row(only).querySelector('.qa') && !row(only).querySelector('.dbd') && row(only).querySelector('.dl').classList.contains('near'), 'deadline only: the flag (orange within a week of today), no quick moves, no warning');
    check(row(same).querySelector('.dl').classList.contains('late') && !row(same).querySelector('.dbd') && !row(slack).querySelector('.dl').classList.contains('late'), 'deadline on the due date: red but no conflict; well after it: no colour');
    check(d.querySelector('#filters .chip[data-f="dlu"]') && (SS.filter = 'dlu', w.eval('render()'), !!row(only) && row(only).dataset.day === D(2) && !!row(bare) && !row(plain)), '"Without a date" still shows a deadline-only task, under its deadline\'s day');
    SS.filter = 'dlz'; w.eval('render()');
    await edit(only, { status: 'completed' });
    check(row(only)?.dataset.day === 'none' && !row(only).querySelector('.dl').classList.contains('near'), 'completed: by its due date only (here: none), no colour');
    await edit(only, { status: 'needsAction' });

    // counts, border, menu bar, Load, briefing
    check(count('dlz') === n0 && chip('dlz').classList.contains('dlate') === border0, 'coming deadlines change neither a filter\'s count nor its border');
    const lateOnly = await mk('Q deadline passed', null, D(-1)), confToday = await mk('Q deadline today', D(3), D(0)), dueLate = await mk('Q due first', D(-2), D(0));
    check(count('dlz') === n0 + 3, `the filter counts tasks whose place is today or earlier (${n0} → ${count('dlz')})`);
    check(chip('dlz').classList.contains('dlate') && !chip('dln').classList.contains('dlate') && /deadline/i.test(chip('dlz').title), 'a filter with a deadline today or passed has a red border, and says so');
    { const k = await mk('Q only, today', null, D(0)); check(row(k).querySelector('.dl').classList.contains('late'), 'deadline only, today: red (no day left), like the filter\'s border'); await edit(k, { deadline: D(20) }); }
    check(row(lateOnly).dataset.day === D(-1) && d.querySelector(`.day[data-day="${D(-1)}"]`).classList.contains('past'), 'a passed deadline without a due date is listed as overdue');
    const menu = T.trayModel().menu.map(m => m.label || '');
    check(menu.some(l => /^Overdue/.test(l) && l.includes('Q deadline passed')) && menu.some(l => /^Today/.test(l) && l.includes('Q deadline today')), 'the menu bar lists them by their place');
    $('#loadBtn').click(); await sleep(30); $('#ldScope').value = 'dlz'; $('#ldScope').dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(10);
    d.querySelector('#ldChart .lcol[data-k="late"]').click(); await sleep(10);
    const li = t => [...d.querySelectorAll('#ldDay li')].find(x => x.textContent.includes(t));
    check(!!li('Q deadline passed') && !li('Q deadline passed').querySelector('.qa') && !!li('Q due first')?.querySelector('.qa'), 'Load: placed by the deadline (no quick moves there); a task placed by its due date keeps them');
    w.eval("closeModal(document.querySelector('#lsheet'))");
    { let asked = ''; const real = T.SAMPLE; T.SAMPLE = (prompt, opts) => { asked = prompt; return real(prompt, opts); };
      $('#briefBtn').click(); await sleep(60);
      const sec = cls => d.querySelector(`#bBody .bsec.${cls}`)?.textContent || '';
      check(/Q deadline passed/.test(asked) && /Q deadline passed/.test(d.querySelector('#bBody').textContent) && /earlier of/.test(asked), 'the briefing has a task with only a passed deadline, and tells Claude how tasks are grouped');
      T.SAMPLE = real; w.eval("closeModal(document.querySelector('#bsheet'))"); }

    // the details: the warning, and Align
    T.select(conf); await sleep(10);
    const warn = () => d.querySelector('#detail .dwarn');
    check(/Deadline before due date/.test(warn()?.textContent || '') && warn().textContent.includes(T.fmtShort(D(2))) && !!$('#dAlign'), 'the details warn "Deadline before due date", with Align');
    $('#dAlign').click(); await sleep(20);
    check(cur(conf).due === D(2) && cur(conf).deadline === D(2) && cur(conf).time === '10:00' && !warn() && !row(conf).querySelector('.dbd'), 'Align sets the due date to the deadline (the deadline and time stay); the warning is gone');
    await edit(conf, { due: D(4) });
    T.select(plain); row(conf).querySelector('.dbd').click(); await sleep(10);
    check(SS.sel === conf && !!warn(), 'the row\'s button opens the task\'s details');
    T.select(confToday); await sleep(10);
    check(!!warn() && !!$('#dAlign'), 'a deadline today can still be aligned to');
    await edit(confToday, { deadline: D(-1) }); T.select(confToday); await sleep(10);
    check(!!warn() && !$('#dAlign') && /has passed/.test(warn().textContent) && d.querySelectorAll('#detail .dq button').length === 4, 'a passed deadline: no Align (it would set a past due date), but the deadline\'s quick moves');
    T.select(only); await sleep(10);
    check(!warn() && /No date/.test($('#dDue').textContent) && !!d.querySelector('#detail .dlp'), 'deadline only: no warning; the details say "No date" beside the flag');

    // moving a due date past its deadline: asked, three choices
    const q = await mk('R crossing', D(0), D(1));
    const plus2 = () => row(q).querySelector(`.qa [data-mv="${D(2)}"]`).click();
    plus2(); await waitAsk();
    check(asking() && buttons() === 'Cancel,Align,Move anyway' && $('#askX').textContent.includes(T.fmtShort(D(1))) && cur(q).due === D(0), 'a quick move past the deadline asks: Cancel, Align, Move anyway: ' + $('#askT').textContent);
    pickAsk('Cancel'); await sleep(20);
    check(!asking() && cur(q).due === D(0), 'Cancel: nothing changes');
    { const f = await mk('R arrow crossing', D(3), D(3));
      row(f).querySelector(`.qa [data-mv="${D(4)}"]`).click(); await waitAsk();
      check(asking() && buttons() === 'Cancel,Align,Move anyway' && cur(f).due === D(3), 'an arrow past the deadline asks the same');
      pickAsk('Cancel'); await sleep(20); await dropTasks(f); }
    plus2(); await waitAsk(); pickAsk('Align'); await sleep(20);
    check(cur(q).due === D(1) && cur(q).deadline === D(1), 'Align: the due date becomes the deadline');
    await edit(q, { due: D(0) });
    plus2(); await waitAsk(); pickAsk('Move anyway'); await sleep(20);
    check(cur(q).due === D(2) && row(q).dataset.day === D(1) && !!row(q).querySelector('.dbd'), 'Move anyway: due on the chosen day, listed under its deadline, in conflict');
    T.openDue(cur(q)); d.querySelector(`#dsCals [data-day="${D(5)}"]`).click(); await sleep(30);
    check(!asking() && cur(q).due === D(5), 'already after its deadline: another day after it is not asked about');
    T.openDue(cur(q)); d.querySelector(`#dsCals [data-day="${D(1)}"]`).click(); await sleep(30);
    check(!asking() && cur(q).due === D(1) && !row(q).querySelector('.dbd'), 'back on its deadline: no question, the conflict is over');
    T.openDue(cur(q)); d.querySelector(`#dsCals [data-day="${D(6)}"]`).click(); await waitAsk();
    check(asking(), 'the date window asks too'); pickAsk('Cancel'); await sleep(20);
    T.openDue(cur(only)); d.querySelector(`#dsCals [data-day="${D(6)}"]`).click(); await waitAsk();
    check(asking() && cur(only).due == null, 'a task with only a deadline is asked about when given a day after it'); pickAsk('Align'); await sleep(20);
    check(cur(only).due === D(2), 'Align gives it its deadline as the due date');
    T.select(only); await sleep(10); $('#dDue').click(); $('#dsClear').click(); await sleep(30);
    check(!asking() && cur(only).due == null && row(only).dataset.day === D(2), '"No date" never asks; the task is listed under its deadline again');
    const gone = await mk('R deadline gone', D(-3), D(-1));
    row(gone).querySelector(`.qa [data-mv="${D(0)}"]`).click(); await waitAsk();
    check(asking() && buttons() === 'Cancel,Move anyway' && /passed/.test($('#askX').textContent), 'past a passed deadline: only Cancel and Move anyway');
    pickAsk('Move anyway'); await sleep(20);
    check(cur(gone).due === D(0) && row(gone).dataset.day === D(-1), 'moved anyway: due today, still listed under the passed deadline');

    // dragging
    const a = await mk('S crosses', D(0), D(1)), b = await mk('S free', D(0), null), c = await mk('S slack', D(0), D(12));
    const drop = async (keys, day) => { T.select(keys[0]); for (const k of keys) SS.picked.add(k); if (keys.length < 2) SS.picked.clear();
      const to = d.querySelector(`.day[data-day="${day}"]`); ev(row(keys[0]), 'dragstart'); ev(to, 'dragover'); ev(to, 'drop'); ev(row(keys[0]) || to, 'dragend'); await sleep(20); };
    await drop([a, b, c], D(4)); await waitAsk();
    check(asking() && /^1 of 3 tasks/.test($('#askT').textContent) && $('#askX').textContent.includes('S crosses') && !$('#askX').textContent.includes('S free'), 'dragging three: one question, naming the task that would cross: ' + $('#askT').textContent);
    pickAsk('Cancel'); await sleep(20);
    check([a, b, c].every(k => cur(k).due === D(0)), 'Cancel: none of the three moves');
    await drop([a, b, c], D(4)); await waitAsk(); pickAsk('Align'); await sleep(20);
    check(cur(a).due === D(1) && cur(b).due === D(4) && cur(c).due === D(4), 'Align: the crossing task goes to its deadline, the others to the day dropped on');
    for (const k of [a, b, c]) await edit(k, { due: D(0) });
    await drop([a, b, c], D(4)); await waitAsk(); pickAsk('Move anyway'); await sleep(20);
    check([a, b, c].every(k => cur(k).due === D(4)) && row(a).dataset.day === D(1), 'Move anyway: all three on the day dropped on');
    await drop([a], D(5)); await sleep(20);
    check(!asking() && cur(a).due === D(5), 'dragging a task that is in conflict already to a later day: no question');
    await drop([a], D(1)); await sleep(20);
    check(!asking() && cur(a).due === D(1) && !row(a).querySelector('.dbd'), 'dropping it on its deadline\'s day aligns it');
    await drop([only], D(1)); await sleep(20);
    check(!asking() && cur(only).due === D(1) && cur(only).deadline === D(2) && row(only).dataset.day === D(1), 'a deadline-only task dropped before its deadline gets that due date; the deadline stays');
    const gone2 = await mk('S deadline gone', D(0), D(0)); await edit(gone2, { deadline: D(-1), due: D(-1) });
    await edit(a, { due: D(0) });
    await drop([a, gone2], D(4)); await waitAsk();
    check(asking() && /^2 of 2 tasks/.test($('#askT').textContent) && /passed/.test($('#askX').textContent) && buttons() === 'Cancel,Align,Move anyway', 'two crossing, one with a passed deadline: the question says so');
    pickAsk('Align'); await sleep(20);
    check(cur(a).due === D(1) && cur(gone2).due === D(4), 'Align: one to its deadline; the passed one to the day dropped on');

    // the editor says so, and saves
    T.openSheet(cur(b)); await sleep(10);
    const setF = (sel, v) => { $(sel).value = v; $(sel).dispatchEvent(new w.Event('change', { bubbles: true })); $(sel).dispatchEvent(new w.Event('input', { bubbles: true })); };
    setF('#fDeadline', D(2)); setF('#fDue', D(4));
    check(/due date is after the deadline/i.test($('#xNote').textContent) && $('#xNote').classList.contains('warn'), 'the editor says "The due date is after the deadline"');
    $('#form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(60);
    check(!asking() && cur(b).due === D(4) && cur(b).deadline === D(2) && row(b).dataset.day === D(2), 'and saves it without a question');

    // the deadline in the details opens the date window too; in the row it is left of the quick moves
    const pk = await mk('T pick', D(0), D(3));
    T.select(pk); await sleep(10);
    check(row(pk).querySelector('.t').lastElementChild.classList.contains('dl') && !row(pk).querySelector('.l .dl') && row(pk).querySelector('.l').firstElementChild.classList.contains('qa'), 'in the row, the deadline follows the title, and the quick moves keep their place on the right');
    check(!!row(conf).querySelector('.t .dl') && row(conf).querySelector('.l').firstElementChild.classList.contains('dbd'), 'so does a conflict\'s flag; "Deadline before due" stays on the right');
    d.querySelector('#detail .dlp').click(); await sleep(20);
    check($('#dsheet').classList.contains('open') && $('#dsTitle').textContent === 'Deadline' && $('#dsClear').textContent === 'No deadline' && !$('#dsClear').hidden
      && d.querySelector(`#dsCals [data-day="${D(3)}"]`).getAttribute('aria-current') === 'true', 'a click on the deadline opens the date window for it, the deadline marked');
    d.querySelector(`#dsCals [data-day="${D(9)}"]`).click(); await sleep(30);
    check(!$('#dsheet').classList.contains('open') && cur(pk).deadline === D(9) && cur(pk).due === D(0) && !asking(), 'a pick there sets the deadline; the due date stays');
    d.querySelector('#detail .dlp').click(); await sleep(20); $('#dsClear').click(); await sleep(30);
    check(cur(pk).deadline == null && !d.querySelector('#detail .dlp') && cur(pk).due === D(0), '"No deadline" removes it');
    $('#dDue').click(); await sleep(20);
    check($('#dsTitle').textContent === 'Due date' && $('#dsClear').textContent === 'No date', 'the due date\'s window is as before');
    $('#dsCancel').click(); await sleep(10);
    await edit(pk, { deadline: D(3) }); T.select(pk); await sleep(10);
    d.querySelector('#detail .dlp').click(); await sleep(20); d.querySelector(`#dsCals [data-day="${D(0)}"]`).click(); await sleep(30);
    await edit(pk, { due: D(2) }); T.select(pk); await sleep(10);
    check(cur(pk).deadline === D(0) && !asking() && !!warn(), 'a deadline picked before the due date is taken as it is; the details then warn');
    // the date window can go to later months, and back, but not before this month
    { const months = () => [...d.querySelectorAll('#dsCals .cal h5')].map(h => h.textContent).join('|'), mo = n => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() + n); return x; };
      const name = n => mo(n).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), key = n => { const x = mo(n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-15`; };
      $('#dDue').click(); await sleep(20);
      check(months() === name(0) + '|' + name(1) && $('#dsPrev').disabled && !$('#dsNext').disabled, 'the date window opens on this month and the next; no going back from there');
      $('#dsNext').click(); $('#dsNext').click(); await sleep(10);
      check(months() === name(2) + '|' + name(3) && !$('#dsPrev').disabled && $('#dsheet').classList.contains('open'), 'Next shows later months: ' + months());
      $('#dsPrev').click(); await sleep(10);
      check(months() === name(1) + '|' + name(2), 'Previous goes back a month');
      d.querySelector(`#dsCals [data-day="${key(2)}"]`).click(); await sleep(30);
      check(cur(pk).due === key(2) || asking(), 'a day picked there is taken'); if (asking()) { pickAsk('Cancel'); await sleep(10); }
      await edit(pk, { due: key(3), deadline: null }); T.select(pk); await sleep(10); $('#dDue').click(); await sleep(20);
      check(months() === name(3) + '|' + name(4) && !$('#dsPrev').disabled, 'it opens on the month of the task\'s date when that is later');
      $('#dsCancel').click(); await sleep(10); await edit(pk, { due: D(2), deadline: D(0) }); T.select(pk); await sleep(10); }
    // a link that is not https stands out
    await edit(pk, { notes: 'Old http://plain.example/a and new https://safe.example/b' }); T.select(pk); await sleep(10);
    const as = [...d.querySelectorAll('#detail .notes a')], col = el => w.getComputedStyle(el).color;
    check(as.length === 2 && col(as[0]) !== col(as[1]), 'an http link in the description is red; an https link is not: ' + col(as[0]) + ' / ' + col(as[1]));
    T.setRecords(before); T.FILTERS.splice(-3); SS.filter = 'default'; SS.picked.clear(); w.eval('render()'); await sleep(10);
  }
  // the filter editor's deadline choice
  {
    $('#editF').click(); await sleep(20);
    $('#feNew').click(); await sleep(20);
    check([...d.querySelectorAll('[name=feDl]')].map(r => r.value).join() === ',has,soon,passed' && d.querySelector('[name=feDl][value=""]').checked && $('#feDlDays').value === '7', 'filter editor: Deadline: any, has one, within 7 days, passed');
    $('#feDlDays').value = '30'; $('#feDlDays').dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(10);
    check(d.querySelector('[name=feDl][value=soon]').checked, 'changing the days picks "Within"');
    d.querySelector('[name=feDl][value=passed]').click(); await sleep(10);
    check(d.querySelector('[name=feDl][value=passed]').checked && !d.querySelector('[name=feDl][value=soon]').checked, 'one choice at a time');
    $('#feCancel').click(); await sleep(20);
  }
  // a sync shows how far it is: a dot on the ring around the Google button, from the top
  {
    const SS = T.S, t = await addTask('Progress check', T.todayKey()), t2 = await addTask('Progress check 2', T.todayKey());
    const st = $('#syncBtn').style, set = st.setProperty, seen = []; let det = false;
    st.setProperty = function (k, v) { set.call(this, k, v); if (k === '--p' && T.S.prog != null) seen.push(+v); };
    const run = T.sync(); det = $('#syncBtn').classList.contains('det') && $('#syncBtn').classList.contains('busy');
    await run; await sleep(50); st.setProperty = set;
    check(det && seen.length > 0 && !!$('#syncBtn .prog'), 'while syncing, the Google button shows progress (a dot on the ring)');
    check(seen.every((v, i) => i === 0 || v >= seen[i - 1]) && seen[0] < seen.at(-1) && seen.at(-1) === 1 && new Set(seen).size >= 5, 'it only moves forward: ' + [...new Set(seen)].join(' → '));
    check(!$('#syncBtn').classList.contains('det') && !$('#syncBtn').classList.contains('busy'), 'and is gone when the sync is done');
    T.setRecords(T.E.deleteTask(T.E.deleteTask(SS.records, SS.tasks.find(x => x.title === 'Progress check')), SS.tasks.find(x => x.title === 'Progress check 2'))); await T.sync();
  }
  // drag a task onto another day
  {
    const SS = T.S, tk = T.todayKey(), ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
    const t = await addTask('Drag me', tk), row = rowOf(t);
    check(row?.getAttribute('draggable') === 'true', 'an open task can be dragged');
    const other = [...d.querySelectorAll('.day[data-day]')].find(h => h.dataset.day !== tk && h.dataset.day !== 'none');
    ev(row, 'dragstart'); const ok = !ev(other, 'dragover');
    check(ok && other.classList.contains('drop'), 'another day accepts it, and is marked');
    ev(other, 'drop'); ev(row, 'dragend'); await sleep(20);
    check(SS.tasks.find(x => x.key === t.key).due.slice(0, 10) === other.dataset.day && !d.querySelector('#list .drop'), 'dropped: the task moves to that day');
    const rep = SS.tasks.find(x => x.repeat && x.due && x.status !== 'completed' && rowOf(x));
    const none = d.querySelector('.day[data-day="none"]');
    if (rep && none) { ev(rowOf(rep), 'dragstart'); check(ev(none, 'dragover'), 'a repeating task can\'t be dropped on "Without Due Date"'); ev(none, 'dragend'); }
    check(!d.querySelector('.row.virt[draggable]'), 'the next-time rows can\'t be dragged');
    { const m = await addTask('Past day check', T.addDays(tk, -3));
      const past = d.querySelector('.day.past[data-day]'), any = [...d.querySelectorAll('.row[draggable]')].find(r => r.dataset.key !== m.key);
      ev(any, 'dragstart'); check(!!past && ev(past, 'dragover'), 'no dropping on a past day (as in the date window)'); ev(any, 'dragend');
    }
    await dropTasks(m.key, t.key);
  }
  // the details don't name the list; the edit window can put a task into a new list
  {
    const SS = T.S, t = await addTask('New list check', T.todayKey());
    T.select(t.key); await sleep(20);
    check(![...d.querySelectorAll('#detail .meta .pill')].some(p => p.textContent === T.S.lists[0].title), 'the details don\'t show the list');
    check(!d.querySelector('#detail .meta .qa') && d.querySelector('#detail .meta + .mv').firstElementChild?.matches('.qa:not(.dq)'), 'the quick moves are under the due date (left-aligned)');
    $('#dEdit').click(); await sleep(20);
    const sel = $('#fList'), opt = [...sel.options].at(-1);
    check(opt.textContent === 'New list…' && $('#fNewList').hidden, 'the list menu ends with "New list…"; no name field yet');
    sel.value = opt.value; sel.dispatchEvent(new w.Event('change', { bubbles: true }));
    check(!$('#fNewList').hidden, 'picking it asks for the name');
    $('#form').requestSubmit(); await sleep(20);
    check($('#sheet').classList.contains('open') && /Name the new list/.test($('#fMsg').textContent), 'without a name it isn\'t saved');
    $('#fNewList').value = 'Errands (new)'; $('#form').requestSubmit(); await sleep(20);
    const moved = SS.tasks.find(x => x.key === t.key), nl = SS.lists.find(l => l.title === 'Errands (new)');
    check(nl?.pending && moved.listId === nl.id && !$('#sheet').classList.contains('open'), 'saved: the task is in the new list, shown until it is synced');
    $('#dEdit').click(); await sleep(20);
    check([...$('#fList').options].some(o => o.textContent === 'Errands (new) (new)'), 'the edit window offers the new list, marked as not synced yet'); $('#cancel').click();
    await T.sync();
    const gl = SS.sampleLists.find(l => l.title === 'Errands (new)');
    check(gl && SS.sampleStore.some(x => x.title === 'New list check' && x.listId === gl.id) && !SS.lists.some(l => l.pending), 'Sync makes the list in Google first, then puts the task in it');
    const t2 = await addTask('Same name check', T.todayKey());
    T.select(t2.key); await sleep(20); $('#dEdit').click(); await sleep(20);
    $('#fList').value = [...$('#fList').options].at(-1).value; $('#fList').dispatchEvent(new w.Event('change', { bubbles: true }));
    $('#fNewList').value = 'errands (NEW)'; $('#form').requestSubmit(); await sleep(20);
    check(SS.tasks.find(x => x.key === t2.key).listId === gl.id && !SS.lists.some(l => l.pending), 'a name that is already a list uses that list');
    await dropTasks(t2.key);
  }
  // File → New List… and Delete List…; the limits on lists and filters
  {
    const SS = T.S, n0 = SS.lists.length;
    T.openLists('new'); await sleep(20);
    check($('#lmsheet').classList.contains('open') && !$('#lmNameF').hidden && $('#lmPickF').hidden && $('#lmOk').textContent === 'Create list', 'New List… asks for a name');
    $('#lmName').value = SS.lists[0].title.toUpperCase(); $('#lmform').requestSubmit(); await sleep(20);
    check($('#lmsheet').classList.contains('open') && /already/.test($('#lmMsg').textContent), 'a name that is already a list\'s is refused');
    $('#lmName').value = 'Garden'; $('#lmform').requestSubmit(); await sleep(20);
    const g = SS.lists.find(l => l.title === 'Garden');
    check(!$('#lmsheet').classList.contains('open') && g?.pending && SS.lists.length === n0 + 1, 'Create list adds it, to be made in Google at the next sync');
    T.openLists('delete'); await sleep(20);
    const opts = [...$('#lmPick').options].map(o => o.value);
    check(!opts.includes(SS.remoteLists[0].id) && opts.includes(g.id), 'Delete List… offers every list but Google\'s default (the first)');
    $('#lmCancel').click(); await T.sync();
    const victim = SS.lists.find(l => l.title === 'Garden' && !l.pending);
    const inG = T.E.create(SS.records, { title: 'Plant bulbs', notes: '', due: null, status: 'needsAction', listId: victim.id }); T.setRecords(inG.records); await T.sync();
    const open = SS.tasks.filter(t => t.listId === victim.id && t.status !== 'completed').length;
    T.openLists('delete'); await sleep(20);
    $('#lmPick').value = victim.id; $('#lmPick').dispatchEvent(new w.Event('change', { bubbles: true }));
    check($('#lmText').textContent.includes(`"${victim.title}" and its ${open} open task`) && /can't be brought back/.test($('#lmText').textContent), 'it says what goes with the list: ' + $('#lmText').textContent);
    $('#lmform').requestSubmit(); await sleep(20);
    check(!SS.lists.some(l => l.id === victim.id) && !SS.tasks.some(t => t.listId === victim.id) && SS.records['dellist:' + victim.id], 'deleting it hides the list and its tasks until the sync');
    await T.sync();
    check(open === 1 && !SS.sampleLists.some(l => l.id === victim.id) && !SS.sampleStore.some(t => t.listId === victim.id), 'Sync deletes it in Google, with its tasks');
    T.openLists('new'); await sleep(20);
    const many = Array.from({ length: 100 }, (_, i) => ({ id: 'cap' + i, title: 'Cap ' + i }));
    SS.remoteLists = [...SS.remoteLists, ...many]; w.eval('recompute()');
    $('#lmName').value = 'One too many'; $('#lmform').requestSubmit(); await sleep(20);
    check(/up to 100 lists/.test($('#lmMsg').textContent) && !SS.lists.some(l => l.title === 'One too many'), 'no more than 100 lists');
    SS.remoteLists = SS.remoteLists.filter(l => !l.id.startsWith('cap')); w.eval('recompute()'); $('#lmCancel').click();
    w.eval('openFE()'); await sleep(20);
    check($('#feName').maxLength === 20, 'a filter name has at most 20 characters');
    for (let i = 0; i < 40; i++) { const b = $('#feNew'); if (!b || b.disabled) break; b.click(); }
    const nf = d.querySelectorAll('#feList [data-fid]').length;
    check(nf === 30 && $('#feNew').disabled, `no more than 30 filters (${nf})`);
    $('#feCancel').click(); await sleep(20);
  }
  // the filter row can be dragged sideways with the mouse; a drag isn't a click
  {
    const f = $('#filters'), was = T.S.filter; let left = 0;
    Object.defineProperty(f, 'scrollWidth', { configurable: true, get: () => 900 });
    Object.defineProperty(f, 'clientWidth', { configurable: true, get: () => 300 });
    Object.defineProperty(f, 'scrollLeft', { configurable: true, get: () => left, set: v => { left = Math.max(0, Math.min(600, v)); } });
    const chip = [...f.querySelectorAll('.chip')].find(c => c.dataset.f !== was);
    const pe = (type, x) => chip.dispatchEvent(new w.PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, pointerType: 'mouse', button: 0, pointerId: 1 }));
    pe('pointerdown', 200); pe('pointermove', 180); pe('pointermove', 120); pe('pointerup', 120); chip.click(); await sleep(10);
    check(left === 80 && T.S.filter === was, 'dragging the filter row with the mouse scrolls it, without picking a filter');
    pe('pointerdown', 200); pe('pointermove', 202); pe('pointerup', 202); chip.click(); await sleep(10);
    check(left === 80 && T.S.filter === chip.dataset.f, 'a click (a little wobble included) still picks a filter');
    delete f.scrollWidth; delete f.clientWidth; delete f.scrollLeft;
    T.S.filter = was; w.eval('render()');
  }
  // dragging near the list's bottom or top edge scrolls it
  {
    const l = $('#list'), row = d.querySelector('#list .row[draggable]');
    let top = 200; Object.defineProperty(l, 'scrollTop', { configurable: true, get: () => top, set: v => { top = Math.max(0, v); } });
    l.getBoundingClientRect = () => ({ top: 100, bottom: 500, left: 0, right: 600 });
    const over = y => d.dispatchEvent(new w.MouseEvent('dragover', { bubbles: true, cancelable: true, clientX: 300, clientY: y }));
    row.dispatchEvent(new w.Event('dragstart', { bubbles: true }));
    over(300); await sleep(60); const mid = top;
    over(495); await sleep(80); over(495); await sleep(80); const down = top;
    over(105); await sleep(80); over(105); await sleep(80); const up = top;
    row.dispatchEvent(new w.Event('dragend', { bubbles: true })); await sleep(20);
    over(495); await sleep(80);
    check(mid === 200 && down > 200 && up < down && top === up, `near the bottom edge the list scrolls down, near the top up; not in the middle, nor after the drop (${mid}, ${down}, ${up})`);
    delete l.scrollTop; delete l.getBoundingClientRect;
  }
  // closing a dialog with Esc undoes its preview, as Cancel does (Settings: the look)
  {
    const theme = d.documentElement.dataset.theme;
    w.eval('openSettings()'); await sleep(20);
    const other = theme === 'dark' ? 'light' : 'dark';
    $('#sTheme').value = other; $('#sTheme').dispatchEvent(new w.Event('change', { bubbles: true }));
    check(d.documentElement.dataset.theme === other, 'Settings previews a theme');
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(20);
    check(!$('#ssheet').classList.contains('open') && d.documentElement.dataset.theme === theme, 'Esc closes Settings and puts the saved theme back');
  }
  // the filter editor previews in the window: the filter picked, each change at once; Cancel restores
  {
    const SS = T.S, before = SS.filter, chips = () => [...d.querySelectorAll('#filters .chip[data-f]')].map(c => c.firstChild.textContent);
    const was = chips();
    $('#editF').click(); await sleep(20);
    $('#feNew').click(); await sleep(20);
    const pressed = () => d.querySelector('#filters .chip[aria-pressed="true"]')?.firstChild.textContent;
    check(pressed() === 'New filter' && chips().at(-1) === 'New filter', 'a new filter shows in the window at once, as the current one');
    $('#feRep').click(); await sleep(20);
    const keys = [...d.querySelectorAll('#list .row')].map(r => r.dataset.key), shown = [...SS.tasks, ...SS.upcoming].filter(t => keys.includes(t.key));
    check(shown.length > 0 && shown.every(t => t.repeat), '"Only repeating tasks" applies to the list at once');
    $('#feUp').click(); await sleep(20);
    check(chips().at(-2) === 'New filter', 'Move left moves the chip at once');
    const first = d.querySelector('#feList [data-fid]'); first.click(); await sleep(20);
    check(pressed() === first.textContent, 'picking another filter in the editor shows it in the window');
    $('#editF').click(); await sleep(20);   // asked again while open: the draft isn't taken as the original
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(20);
    check(!$('#fsheet').classList.contains('open') && SS.filter === before && JSON.stringify(chips()) === JSON.stringify(was), 'Esc (or Cancel) puts the window back as it was');
    {   // deleting a filter asks first
      $('#editF').click(); await sleep(20);
      const before = T.S.filter, asking = () => $('#asheet').classList.contains('open'), buttons = () => [...d.querySelectorAll('#askB button')].map(b => b.textContent).join(',');
      $('#feDel').click(); await waitAsk();
      check(asking() && /Delete the filter/.test($('#askT').textContent) && buttons() === 'Cancel,Delete', 'Delete filter asks first: ' + $('#askT').textContent + ' / ' + buttons());
      pickAsk('Cancel'); await sleep(20);
      check(!asking() && $('#fsheet').classList.contains('open') && $('#feDel').disabled === false, 'Cancel: the filter stays, the editor stays open');
      $('#feDel').click(); await waitAsk(); pickAsk('Delete'); await sleep(20);
      check($('#fsheet').classList.contains('open'), 'Delete: removed from the draft, the editor stays open');
      d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(20);
      check(T.S.filter === before, 'and Cancel of the editor still puts it back');
    }
  }
  // several tasks: ⌘-click and Shift-click select them, and dragging one moves them all
  {
    const SS = T.S, tk = T.todayKey(), ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
    const click = (el, o = {}) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true, ...o }));
    const keys = []; for (const n of ['Multi A', 'Multi B', 'Multi C']) keys.push((await addTask(n, tk)).key);
    const row = rowOf;
    click(row(keys[0])); click(row(keys[2]), { metaKey: true });
    check(row(keys[0]).classList.contains('on') && row(keys[2]).classList.contains('on') && !row(keys[1]).classList.contains('on'), '⌘-click adds a second task to the selection');
    check(/2 tasks selected/.test($('#detail h3')?.textContent || ''), 'the details say how many are selected');
    click(row(keys[2]), { metaKey: true });
    check(!row(keys[2]).classList.contains('on') && SS.picked.size === 0 && SS.sel === keys[0], '⌘-click again removes it (back to one task)');
    click(row(keys[0])); click(row(keys[2]), { shiftKey: true });
    const between = [...d.querySelectorAll('#list .row')].map(x => x.dataset.key);
    const span = between.slice(between.indexOf(keys[0]), between.indexOf(keys[2]) + 1);
    check(span.every(k => row(k).classList.contains('on')) && SS.picked.size === span.length, `Shift-click selects the range (${span.length})`);
    click(row(keys[0])); click(row(keys[1]), { metaKey: true }); click(row(keys[2]), { metaKey: true });
    const other = [...d.querySelectorAll('.day[data-day]')].find(h => h.dataset.day > tk);
    ev(row(keys[1]), 'dragstart');
    check(keys.every(k => row(k).classList.contains('dragging')), 'dragging one of them drags all three');
    check(!ev(other, 'dragover'), 'another day accepts them'); ev(other, 'drop'); ev(row(keys[1]) || other, 'dragend'); await sleep(20);
    check(keys.every(k => SS.tasks.find(t => t.key === k).due.slice(0, 10) === other.dataset.day), 'all three move to that day');
    click(row(keys[0])); check(SS.picked.size === 0, 'a plain click selects one task again');
    click(row(keys[0])); click(row(keys[2]), { shiftKey: true }); click(row(keys[1]), { shiftKey: true });
    check(row(keys[0]).classList.contains('on') && row(keys[1]).classList.contains('on') && !row(keys[2]).classList.contains('on'), 'a Shift range keeps its start (A, Shift C, Shift B: A..B)');
    const all = [...d.querySelectorAll('#list .row')]; click(all[0]); click(all.at(-1), { shiftKey: true });
    check([...SS.picked].every(k => rowOf(k)?.draggable), 'a range picks only tasks a drag can move (not completed or next-time rows)');
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await dropTasks(...keys);
  }
  // the details: quick moves under the date; the description edited in place
  {
    const SS = T.S, tk = T.todayKey(), t = await addTask('Details check', T.addDays(tk, -2));
    T.select(t.key); await sleep(20);
    const qd = () => [...d.querySelectorAll('#detail .qa button')].map(b => b.textContent).join(',');
    check(qd() === '+0,+1,+2,+7', 'an overdue task\'s details have the quick moves too: +0, +1, +2, +7');
    d.querySelector('#detail .qa [data-mv]:nth-child(3)').click(); await sleep(20);
    check(SS.tasks.find(x => x.key === t.key).due.slice(0, 10) === T.addDays(tk, 2) && SS.sel === t.key && qd() === '«,‹,›,»', '+2 there moves it two days on (two days out, the details have all four arrows), and it stays selected');
    const notes = () => $('#detail .notes');
    check(/No description/.test(notes().textContent), 'no description yet');
    notes().querySelector('p').dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await sleep(10);
    check((notes().getAttribute('contenteditable') === 'true') && d.activeElement === notes() && notes().textContent === '', 'a click on it makes it an editor in place (empty, with a hint)');
    notes().innerHTML = '<div>First line</div><div>Second line</div>';
    w.eval('render()'); check((notes()?.getAttribute('contenteditable') === 'true') && /Second line/.test(notes().textContent), 'a redraw while typing leaves the editor alone');
    notes().dispatchEvent(new w.FocusEvent('focusout', { bubbles: true })); await sleep(20);
    const after = SS.tasks.find(x => x.key === t.key);
    check(after.notes === 'First line\nSecond line' && !(notes().getAttribute('contenteditable') === 'true') && /Second line/.test(notes().textContent), 'leaving it keeps the text as the description');
    notes().dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await sleep(10);
    notes().innerHTML = '<div>Thrown away</div>';
    notes().dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(20);
    check(SS.tasks.find(x => x.key === t.key).notes === 'First line\nSecond line' && SS.sel === t.key && !(notes().getAttribute('contenteditable') === 'true'), 'Esc leaves it as it was (and keeps the task selected)');
    await dropTasks(t.key);
    const t2 = SS.tasks.find(x => !x.pending && x.status !== 'completed' && x.notes && !x.repeat && rowOf(x));
    T.select(t2.key); await sleep(20);
    notes().dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await sleep(10);
    notes().innerHTML += '<div>Added in place</div>';
    notes().dispatchEvent(new w.FocusEvent('focusout', { bubbles: true })); await sleep(20);
    check(SS.tasks.find(x => x.key === t2.key).pending && /Added in place/.test(SS.tasks.find(x => x.key === t2.key).notes) && $('#dRevert')?.textContent === 'Undo changes', 'an edit in place is a change like any other, with Undo changes');
    $('#dRevert').click(); await sleep(20);
    check(SS.tasks.find(x => x.key === t2.key).notes === t2.notes && !SS.tasks.find(x => x.key === t2.key).pending, 'Undo changes brings the description back');
  }
  // the title edited in place, as the description is
  {
    const SS = T.S, t = await addTask('Title in place');
    T.select(t.key); await sleep(20);
    const h = () => $('#detail h3');
    check(/edit/i.test(h().title), 'the title says it can be clicked to edit');
    h().dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await sleep(10);
    check(h().getAttribute('contenteditable') === 'plaintext-only' && d.activeElement === h(), 'a click makes the title an editor in place');
    h().textContent = 'Renamed in place';
    w.eval('render()'); check(h()?.getAttribute('contenteditable') === 'plaintext-only' && h().textContent === 'Renamed in place', 'a redraw while typing leaves it alone');
    h().dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(20);
    check(SS.tasks.find(x => x.key === t.key).title === 'Renamed in place' && h().getAttribute('contenteditable') !== 'plaintext-only' && SS.sel === t.key, 'Enter keeps the new title');
    h().dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await sleep(10);
    h().textContent = 'Thrown away';
    h().dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(20);
    check(SS.tasks.find(x => x.key === t.key).title === 'Renamed in place' && SS.sel === t.key, 'Esc leaves it as it was');
    h().dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await sleep(10);
    h().textContent = '  Two\nlines  ';
    h().dispatchEvent(new w.FocusEvent('focusout', { bubbles: true })); await sleep(20);
    check(SS.tasks.find(x => x.key === t.key).title === 'Two lines', 'leaving it keeps the title, on one line and trimmed');
    h().dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await sleep(10);
    h().textContent = '   ';
    h().dispatchEvent(new w.FocusEvent('focusout', { bubbles: true })); await sleep(20);
    check(SS.tasks.find(x => x.key === t.key).title === 'Two lines' && h().textContent === 'Two lines', 'an empty title is not taken');
    await dropTasks(t.key);
  }
  // a sign-in Google no longer accepts: a button to sign in again, not Google's raw error
  {
    const a = T.api, lists = a.lists, msg = 'Authentication failed: Failed to get token: Server error: invalid_grant: Token has been expired or revoked.';
    a.lists = async () => { throw new Error(msg); };
    await T.refresh('manual'); await sleep(20);
    const note = () => d.querySelector('.note.err'), text = () => note()?.querySelector('span')?.textContent || '';
    check(/sign-in has ended/i.test(text()) && !/invalid_grant/.test(text()) && note().querySelector('#signIn.pri') && !note().querySelector('#retry'), 'an expired sign-in says so, with Sign in to Google… (no raw error, no Try again)');
    check(/Testing/.test(text()) && !!note().querySelector('a[href*="SETUP"]'), 'it says why it can happen every week, with the setup guide');
    check(d.querySelectorAll('#signIn').length === 1, 'one Sign in button (not also the "Can\'t reach Google" one)');
    T.S.error = null; w.eval('render()');
    await T.checkGoogle(); await sleep(20);
    check(/sign-in has ended/i.test(text()), 'the background check shows it too');
    a.lists = lists; await T.refresh('manual'); await sleep(20);
    check(!note(), 'signed in again: the note goes');
  }
  /* A stand-in for Google Drive: folders, files (D1, D2, … as uploaded) and the trash. */
  const fakeDrive = () => {
    const fd = { all: [], nf: 0, nd: 0, asked: 0 };   // asked: how often a folder was looked up
    return Object.assign(fd, {
      async folder(name, parent) {
        fd.asked++;
        let f = fd.all.find(x => x.folder && x.name === name && x.parent === parent && !x.trashed);
        if (!f) fd.all.push(f = { id: 'F' + ++fd.nf, name, parent, folder: true });
        return f.id;
      },
      async put(name, b64, parent) { const f = { id: 'D' + ++fd.nd, name, parent, b64, createdTime: new Date().toISOString() }; fd.all.push(f); return { id: f.id, name, url: 'https://drive.google.com/file/d/' + f.id + '/view' }; },
      async files(parent) { return fd.all.filter(x => !x.folder && x.parent === parent && !x.trashed).map(({ id, name, createdTime }) => ({ id, name, createdTime })); },
      async trash(id) { fd.all.find(x => x.id === id).trashed = true; },
      async get(id) { return new Uint8Array(Buffer.from(fd.all.find(x => x.id === id).b64 || '', 'base64')); },
      /* A file in attachments (three days old unless told otherwise); returns the line that links it. */
      async attach(id, createdTime = new Date(Date.now() - 3 * 864e5).toISOString()) {
        fd.all.push({ id, name: id + '.pdf', parent: await fd.folder('attachments', await fd.folder('Tasker', 'root')), createdTime });
        return `${id}.pdf (https://drive.google.com/file/d/${id}/view)`;
      },
      trashed: id => !!fd.all.find(x => x.id === id).trashed,
      in: sub => { const root = fd.all.find(x => x.folder && x.parent === 'root'); const f = root && fd.all.find(x => x.folder && x.name === sub && x.parent === root.id); return f ? fd.all.filter(x => x.parent === f.id) : []; },
    });
  };
  // files dropped on the details: a confirmation, then a link per file in the description
  {
    const SS = T.S, t = await addTask('Drop check', T.todayKey());
    const fd = fakeDrive(); T.DRIVE = fd;
    const up = { get length() { return fd.in('attachments').length; }, join: () => fd.in('attachments').map(f => f.name).join() };
    const file = name => new w.File(['x'], name);
    const answer = async yes => { await waitAsk(); d.querySelector(yes ? '#askB .pri' : '#askB .btn:not(.pri)').click(); };
    T.S.sel = null; T.S.picked.clear();
    await T.dropFiles([file('a.pdf')]); await sleep(10);
    check(!$('#asheet').classList.contains('open') && !up.length, 'with no task selected, a drop asks nothing and uploads nothing');
    T.select(t.key); await sleep(20);
    let p = T.dropFiles([file('plan.pdf')]); await answer(false); await p;
    check(!up.length && !SS.tasks.find(x => x.key === t.key).notes, 'Cancel uploads nothing');
    p = T.dropFiles([file('plan.pdf'), file('photo 1.jpg')]);
    await sleep(5); check(/2 files/.test($('#askT').textContent) && /Drop check/.test($('#askX').textContent) && /Tasker › attachments/.test($('#askX').textContent), 'the confirmation names the files, the task and the folder');
    await answer(true); await p; await sleep(20);
    const after = SS.tasks.find(x => x.key === t.key);
    check(up.join() === 'plan.pdf,photo 1.jpg' && fd.all.find(f => f.name === 'Tasker' && f.parent === 'root') && after.notes === 'plan.pdf (https://drive.google.com/file/d/D1/view)\nphoto 1.jpg (https://drive.google.com/file/d/D2/view)' && after.pending, 'Upload: each file goes up, and the description gets a link to each, as an unsynced change');
    check(d.querySelectorAll('#detail .notes a[href^="https://drive.google.com/"]').length === 2, 'the links show in the details');
    const big = new w.File(['x'], 'huge.mov'); Object.defineProperty(big, 'size', { value: 200 * 1024 * 1024 });
    await T.dropFiles([big]);
    check(up.length === 2 && !$('#asheet').classList.contains('open'), 'a file over the limit is refused before asking');
    const mid = new w.File(['x'], 'clip.mov'); Object.defineProperty(mid, 'size', { value: 12 * 1024 * 1024 });
    await T.dropFiles([mid]);
    check(up.length === 2 && !$('#asheet').classList.contains('open'), 'the limit is 10 MB by default');
    T.SET.maxUploadMB = 15; p = T.dropFiles([mid]); await sleep(5);
    check($('#asheet').classList.contains('open'), 'with a 15 MB limit, a 12 MB file is offered for upload');
    await answer(false); await p; T.SET.maxUploadMB = 10;
    fd.put = async () => { throw new Error('Request had insufficient authentication scopes. 403'); };
    p = T.dropFiles([file('x.txt')]); await answer(true); await p; await sleep(10);
    check(/Google Drive access/.test(SS.error || '') && !/x\.txt/.test(SS.tasks.find(x => x.key === t.key).notes), 'without Drive access, it says to sign in again, and the description is unchanged');
    SS.error = null; T.DRIVE = null;
    await dropTasks(t.key);
  }
  // Google Drive around a sync: a backup first (the last 100 kept), then attachments no task links go to the trash
  {
    const SS = T.S, fd = fakeDrive(); T.DRIVE = fd;
    const old = new Date(Date.now() - 3 * 864e5).toISOString();
    const bak = await fd.folder('backups', await fd.folder('Tasker', 'root'));
    for (let i = 0; i < 100; i++) fd.all.push({ id: 'B' + i, name: `Tasker backup 2025-01-01T00-00-${String(i).padStart(2, '0')}Z.json.gz`, parent: bak, createdTime: old });
    for (const id of ['Dlinked', 'Dorphan', 'Dlisted', 'Dpending']) await fd.attach(id);
    await fd.attach('Dyoung', new Date().toISOString());
    const lists = SS.lists.filter(l => !l.pending), keepL = lists[0], dropL = lists[lists.length - 1];
    const g1 = SS.sampleStore.find(t => t.listId === keepL.id && t.status !== 'completed' && !SS.records[t.key]);
    const g2 = SS.sampleStore.find(t => t.listId === dropL.id);
    T.google.edit(g1, { notes: 'see Dlinked.pdf (https://drive.google.com/file/d/Dlinked/view)' }); T.google.edit(g2, { notes: 'Dlisted (https://drive.google.com/file/d/Dlisted/view)' });
    await T.refresh('auto');
    const n = await addTask('Waiting with a file'); T.setRecords(T.E.edit(SS.records, n, { ...n, notes: 'https://drive.google.com/file/d/Dpending/view' }));
    T.setRecords(T.E.deleteList(SS.records, dropL.id)); await sleep(20);
    const local = SS.records[n.key]; delete SS.records[n.key];   // stays unsent: only the list goes now
    SS.records = { ...SS.records };
    const asked = fd.asked;
    const sent = T.pushRun(); SS.records = { ...SS.records, [n.key]: local }; await sent; await sleep(50);
    check(fd.asked - asked === 3, 'a sync looks up each of its Drive folders once (Tasker, backups, attachments): ' + (fd.asked - asked));
    const backups = fd.in('backups').filter(f => !f.trashed);
    const mine = backups.find(f => !f.id.startsWith('B'));
    check(backups.length === 100 && mine && /^Tasker backup \d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ\.json\.gz$/.test(mine.name) && fd.all.find(f => f.id === 'B0').trashed && !fd.all.find(f => f.id === 'B1').trashed,
      'a sync saves a backup named with the UTC time to backups; past 100 the oldest goes to the trash');
    const data = T.readExport(require('zlib').gunzipSync(Buffer.from(mine.b64, 'base64')).toString()).data;
    check(data && data.google.tasks.some(t => t.id === g2.id) && data.google.lists.some(l => l.id === dropL.id), 'the backup is an export (Restore reads it) of everything before the sync, the deleted list included');
    check(fd.trashed('Dorphan') && fd.trashed('Dlisted'), 'attachments no task links any more go to the trash, those of a deleted list too');
    check(!fd.trashed('Dlinked') && !fd.trashed('Dyoung') && !fd.trashed('Dpending'), 'linked ones stay, so do files under a day old and ones a waiting change links');
    // Restore: the newest Drive backup as a shortcut, and all of them behind "Backups in Google Drive…"
    await T.openRestore(); await sleep(20);
    const latest = d.querySelector('#rsRecent [data-drive]');
    check(!$('#rsDrive').hidden && latest?.dataset.drive === mine.id && /Latest backups/.test($('#rsRecent').textContent) && /before a sync/.test(latest.textContent), 'Restore offers the newest backup in Google Drive');
    latest.click(); await sleep(150);
    check(new RegExp(mine.name.replace(/[.]/g, '\\.')).test($('#rsPrev').textContent) && /Google Tasks: \d+ lists/.test($('#rsPrev').textContent) && !$('#rsGo').disabled, 'it is downloaded and previewed: ' + $('#rsPrev').textContent.slice(0, 80));
    $('#rsDrive').click(); await sleep(30);
    const all = [...d.querySelectorAll('#rsRecent [data-drive]')];
    check(all.length === 100 && all[0].dataset.drive === mine.id && /made before each sync/.test($('#rsRecent').textContent), 'Backups in Google Drive… lists every backup there, newest first');
    $('#rsCancel').click();
    T.DRIVE = null; await dropTasks(n.key);
    const n0 = fd.all.length; await T.pushRun(); await sleep(20);
    check(fd.all.length === n0, 'without Google sync (no Drive), a sync saves no backup');
    await T.openRestore(); await sleep(10);
    check($('#rsDrive').hidden && !d.querySelector('#rsRecent [data-drive]'), 'without Google sync, Restore offers no Drive backups'); $('#rsCancel').click();
  }
  // Delete in the details: last in the button row, red, after a confirmation; hidden at once, deleted at Sync
  {
    const SS = T.S;
    T.google.add({ id: 'delme', listId: SS.lists[0].id, title: 'Delete me', notes: '', status: 'needsAction', due: T.todayKey() + 'T00:00:00.000Z', updated: new Date().toISOString(), extra: {} });
    await T.refresh('auto');
    const t = SS.tasks.find(x => x.id === 'delme');
    T.select(t.key); await sleep(20);
    const del = $('#detail .dbar #dDel');
    check(del && del === $('#detail .dbar').lastElementChild && del.classList.contains('danger') && del.textContent === 'Delete', 'the details have a red Delete button, last in the row with Mark done');
    let p = T.deleteTask(t); await waitAsk();
    check($('#askT').textContent === 'Delete this task?' && /next sync/.test($('#askX').textContent) && !$('#askB .pri'), 'it asks first, says when, and no button is the default');
    pickAsk('Cancel'); await p;
    check(SS.tasks.some(x => x.key === t.key) && !SS.records[t.key], 'Cancel deletes nothing');
    p = T.deleteTask(t); await waitAsk(); pickAsk('Delete'); await p; await sleep(20);
    check(!SS.tasks.some(x => x.key === t.key) && SS.records[t.key]?.kind === 'delete' && SS.sel !== t.key && SS.sampleStore.some(x => x.id === t.id), 'Delete hides it at once, as a change; Google still has it');
    await T.pushRun(); await sleep(20);
    check(!SS.sampleStore.some(x => x.id === t.id) && !SS.records[t.key], 'Sync deletes it in Google');
    const r = SS.tasks.find(x => !x.pending && x.repeat && x.status !== 'completed' && !x.virtual);
    p = T.deleteTask(r); await waitAsk();
    check($('#askT').textContent === 'Delete this repeating task?' && [...d.querySelectorAll('#askB button')].map(b => b.textContent).join() === 'Cancel,This one,All', 'a repeating task: this one or all');
    pickAsk('All'); await p; await sleep(20);
    check(SS.records[r.key]?.kind === 'delete' && SS.records[r.key].changes.series === true, 'All deletes the series');
    T.setRecords(T.E.revert(SS.records, r.key)); await sleep(20);
    p = T.deleteTask(r); await waitAsk(); pickAsk('This one'); await p; await sleep(20);
    check(SS.records[r.key]?.kind === 'delete' && !SS.records[r.key].changes.series, 'This one deletes only this occurrence');
    T.setRecords(T.E.revert(SS.records, r.key)); await sleep(20);
    const n = await addTask('Draft to delete');
    p = T.deleteTask(n); await waitAsk();
    check($('#askT').textContent === 'Delete this draft?', 'a new task: a draft to delete');
    pickAsk('Delete'); await p; await sleep(20);
    check(!SS.records[n.key] && !SS.tasks.some(x => x.key === n.key), 'a draft just goes');
  }
  // unsynced changes in the details: what changed (was → now), dots on the fields, Undo changes
  {
    const SS = T.S, tk = T.todayKey();
    const t0 = SS.tasks.find(t => !t.pending && t.status !== 'completed' && t.due && !t.repeat && t.notes && rowOf(t)), k9 = T.addDays(tk, 9);
    T.setRecords(T.E.edit(SS.records, t0, { ...t0, title: t0.title + ' (edited)', due: k9, notes: t0.notes + ' More words here.' }));
    T.select(t0.key); await sleep(20);
    const box = $('#detail .unsync'), rows = box ? [...box.querySelectorAll('tr')].map(r => r.textContent) : [];
    check(!!box && /Not synced yet/.test(box.textContent), 'a changed task shows "Not synced yet" in its details');
    check(rows.some(r => r.startsWith('Title') && r.includes(t0.title + ' → ' + t0.title + ' (edited)')), 'the title: was → now');
    check(rows.some(r => r.startsWith('Due') && r.includes('→')), 'the due date: was → now');
    check(rows.some(r => /^Description\s*changed \(\d+ characters → \d+ characters\)/.test(r)), 'a description: only its length, not both texts');
    check(rows.length === 3, 'only the changed fields are listed (' + rows.length + ')');
    check($('#detail h3').classList.contains('chg') && $('#dDue').classList.contains('chg') && $('#detail .notes').classList.contains('chg'), 'the changed fields are marked');
    check(![...d.querySelectorAll('#detail .meta .pill')].some(p => /not synced/i.test(p.textContent)), 'no "Not synced" pill any more');
    $('#dRevert').click(); await sleep(20);
    const back = SS.tasks.find(t => t.key === t0.key);
    check(back.title === t0.title && back.due === t0.due && back.notes === t0.notes && !back.pending && !$('#detail .unsync'), 'Undo changes brings all of it back, and the box goes');
    const made = await addTask('Draft check', tk); T.select(made.key); await sleep(20);
    check(/New task, not in Google yet/.test($('#detail .unsync')?.textContent || '') && $('#dRevert').textContent === 'Delete draft', 'a new task: "New task, not in Google yet" and Delete draft');
    $('#dRevert').click(); await sleep(20);
    check(!SS.tasks.some(t => t.title === 'Draft check'), 'Delete draft removes it');
  }
  // times, repeats and deadlines: shown, edited, and synced (with Google's rules)
  {
    const SS = T.S, tk = T.todayKey(), byT = title => SS.tasks.find(t => t.title === title);
    const save = async () => { $('#form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(60); };
    const pick = (sel, v) => { $(sel).value = v; $(sel).dispatchEvent(new w.Event('change', { bubbles: true })); };
    const added = !T.FILTERS.some(f => !f.lists.length && f.dates === 'any');
    if (added) T.FILTERS.push({ id: 'allx', name: 'All', lists: [], dates: 'any' });
    const all = T.FILTERS.find(f => !f.lists.length && f.dates === 'any');
    SS.filter = all.id; w.eval('render()');
    const patel = byT('Call Dr. Patel\'s office to confirm Tuesday'), priya = byT('One-on-one with Priya'), sec = byT('Security training due');
    check(patel.time === '09:30' && /9:30/.test(rowOf(patel).querySelector('.tm')?.textContent), 'a task with a time shows it in the list');
    check(!!rowOf(priya).querySelector('.rpi') && /^Repeats weekly on/.test(rowOf(priya).querySelector('.rpi').dataset.tip), 'a repeating task is marked, its rule in the tooltip');
    check(!!rowOf(sec).querySelector('.dl') && sec.deadline === T.addDays(tk, 14), 'a deadline is shown');
    const water = SS.upcoming.find(u => u.title === 'Water the plants');
    check(water && water.due === T.addDays(tk, 2) && water.time === '08:00' && water.virtual, 'a completed repeating task shows its next time');
    check(rowOf(water)?.classList.contains('virt') && !rowOf(water).querySelector('input.ck'), 'as a row of its own, not something to tick off');
    check(!SS.tasks.some(t => t.title === 'Water the plants'), 'it is not a task to count (filters, the menu bar and Load count tasks)');
    T.select(water.key); await sleep(20);
    check(/next time this repeating task comes up/.test($('#detail').textContent) && !!$('#dLast'), 'its details say what it is');
    // Google makes the occurrence Tasker showed in advance (on its date): the check takes it in silently
    {
      const badge = $('#syncBtn .sbadge'), G = T.google, ids0 = new Set(SS.sampleStore.map(t => t.id));
      const made = () => SS.sampleStore.find(t => !ids0.has(t.id) && t.title === water.title);
      const back = async () => { SS.sampleStore = SS.sampleStore.filter(t => ids0.has(t.id)); await T.refresh('auto'); };
      await T.refresh('auto'); T.select(water.key); await sleep(20);
      G.advance(T.addDays(tk, 1));
      check(!made(), '(the fake Google, like Google, has no task for it before its date)');
      G.advance(water.due);
      check(made()?.due.slice(0, 10) === water.due && made().extra?.time === water.time, '(and makes it on its date, with its time)');
      await T.checkGoogle(); await sleep(20);
      const got = SS.tasks.find(t => t.id === made().id);
      check(got && !SS.upcoming.some(u => u.key === water.key), 'the check takes in the occurrence Google made as expected');
      check(badge.hidden && !SS.googleAhead, 'without marking Sync as needed');
      check(SS.sel === got?.key && !!rowOf(got)?.querySelector('input.ck'), 'the selection moves to the real task, which can be ticked off');
      // notes that differ from what was expected: not silent
      await back();
      check(SS.upcoming.some(u => u.key === water.key), '(the next time is shown again)');
      G.advance(water.due); G.edit(made(), { notes: 'Changed in Google' });
      await T.checkGoogle(); await sleep(20);
      check(!SS.tasks.some(t => t.id === made().id) && !badge.hidden && SS.googleAhead, 'an occurrence that differs from the expected one waits for Sync');
      // another time than expected (read with the MCP server, for that task only): not silent either
      await back();
      G.advance(water.due); G.edit(made(), { extra: { time: '06:00' } });
      await T.checkGoogle(); await sleep(20);
      check(!SS.tasks.some(t => t.id === made().id) && SS.googleAhead, 'an occurrence at another time waits for Sync');
      // the expected occurrence and another change: everything waits for Sync
      await back();
      const other = SS.sampleStore.find(t => t.status !== 'completed' && !t.extra?.repeat), was = other.title;
      G.advance(water.due); G.edit(other, { title: was + ' (renamed in Google)' });
      await T.checkGoogle(); await sleep(20);
      check(!SS.tasks.some(t => t.id === made().id) && SS.googleAhead, 'with other changes in Google, nothing is taken in by itself');
      G.edit(other, { title: was }); await back();
      // with an unsynced change here: still taken in, the change kept
      const mine = SS.tasks.find(t => !t.virtual && t.status !== 'completed' && !t.repeat);
      T.setRecords(T.E.edit(SS.records, mine, { ...mine, title: mine.title + ' (edited here)' })); await sleep(20);
      G.advance(water.due);
      await T.checkGoogle(); await sleep(20);
      check(SS.tasks.some(t => t.id === made().id) && SS.records[mine.key] && !SS.googleAhead && badge.textContent === '1' && !badge.classList.contains('ahead'), 'an unsynced change here does not stop it, and stays');
      T.setRecords(T.E.revert(SS.records, mine.key)); await back();
    }
    // as in Google: deleting one occurrence skips it (the next one is a task at once); "All" ends the series
    {
      const ids0 = new Set(SS.sampleStore.map(t => t.id)), occ = SS.tasks.find(t => t.title === 'One-on-one with Priya' && t.status !== 'completed');
      T.setRecords(T.E.deleteTask(SS.records, occ)); await T.sync(); await sleep(20);
      const next = SS.tasks.find(t => t.title === occ.title && !ids0.has(t.id));
      check(next && next.due === T.E.R.next(occ.repeat, occ.due) && next.time === occ.time && !SS.tasks.some(t => t.id === occ.id), 'deleting one occurrence of a repeating task: Google makes the next one at once');
      T.setRecords(T.E.deleteTask(SS.records, next, { series: true })); await T.sync(); await sleep(20);
      check(!SS.tasks.some(t => t.title === occ.title && t.status !== 'completed') && !SS.upcoming.some(u => u.title === occ.title), '"All": the series ends, no next one');
      SS.sampleStore = SS.sampleStore.filter(t => ids0.has(t.id) || t.title !== occ.title);
      T.google.add({ ...occ, extra: { time: occ.time, repeat: occ.repeat }, due: occ.due + 'T00:00:00.000Z', key: undefined, base: undefined });
      await T.refresh('auto');
    }
    T.select(patel.key); await sleep(20);
    check(/9:30/.test($('#dDue').textContent), 'details: the time with the date');
    T.select(priya.key); await sleep(20);
    check(/Weekly on/.test($('#detail .meta').textContent), 'details: the repeat');
    { const on = [...d.querySelectorAll('.row.on')]; check(on.length === 1 && on[0] === rowOf(priya), 'selecting highlights that row only (without redrawing the list)'); }
    T.openDue(priya); check($('#dsClear').hidden, 'a repeating task keeps a date: no Clear in the date window'); $('#dsCancel').click();

    // the editor: time, repeat, deadline
    const slides = byT('Prepare slides for the team offsite');
    T.openSheet(slides); await sleep(40);
    check($('#fTime').value === '' && $('#fRepeat').value === '' && !$('#fTime').disabled && !$('#fDeadline').disabled, 'the editor has time, repeat and deadline');
    const weekly = [...$('#fRepeat').options].find(o => o.dataset.kind === 'weekly');
    check(/^Weekly on /.test(weekly.textContent), 'repeat choices come from the date: ' + weekly.textContent);
    $('#fTime').value = '14:00'; pick('#fRepeat', weekly.value);
    check($('#fDeadline').disabled && /replaces this task with a new repeating one/.test($('#xNote').textContent), 'making a Google task repeat says it will be replaced; no deadline with a repeat');
    await save();
    const ed = SS.records[slides.key];
    check(ed?.changes.time === '14:00' && /^FREQ=WEEKLY;BYDAY=[A-Z]{2}$/.test(ed.changes.repeat), 'saved locally: ' + JSON.stringify(ed?.changes));
    await T.sync();
    const gs = SS.sampleStore.filter(t => t.title === 'Prepare slides for the team offsite');
    check(gs.length === 1 && gs[0].id !== slides.id && gs[0].extra?.repeat === ed.changes.repeat && gs[0].extra?.time === '14:00', 'synced: replaced by a new repeating task with its time');

    // quick dates in the editor, counted from today
    T.openSheet(); await sleep(40);
    { const q = [...$('#fDueQuick').querySelectorAll('button')], set = i => { q[i].click(); return $('#fDue').value; }, nm = new Date(tk + 'T12:00:00');
      nm.setDate(1); nm.setMonth(nm.getMonth() + 1); const p2 = n => String(n).padStart(2, '0');
      check(q.map(b => b.textContent).join() === '+1,+2,+7,Next month' && $('#fDue').value === tk, 'a new task is due today, with quick dates +1, +2, +7 and Next month');
      check(set(0) === T.addDays(tk, 1) && set(1) === T.addDays(tk, 2) && set(2) === T.addDays(tk, 7), '+1, +2 and +7 set the day that many days from today');
      check(set(3).startsWith(`${nm.getFullYear()}-${p2(nm.getMonth() + 1)}-`) && q[3].getAttribute('aria-current') === 'true' && q[0].getAttribute('aria-current') === 'false', 'Next month sets the same day a month on; the chosen one is marked'); }
    $('#cancel').click(); await sleep(20);

    // a custom repeat on a new task
    T.openSheet(); await sleep(40);
    $('#fTitle').value = 'Water the ferns'; pick('#fDue', T.addDays(tk, 1));
    pick('#fRepeat', 'custom');
    check(!$('#rpBox').hidden, 'Custom… opens the repeat panel');
    $('#rpN').value = '2'; pick('#rpUnit', 'WEEKLY');
    for (const b of $('#rpDays').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.d === '0' || b.dataset.d === '4'));
    pick('#rpEnd', 'count'); $('#rpCount').value = '5'; pick('#rpCount', '5');
    check(/Every 2 weeks on Mon, Fri, 5 times/.test($('#xNote').textContent), 'the rule in words: ' + $('#xNote').textContent);
    await save();
    const fern = Object.values(SS.records).find(r => r.changes.title === 'Water the ferns');
    check(fern?.changes.repeat === 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR;COUNT=5', 'saved: ' + fern?.changes.repeat);
    // a repeat needs a date
    T.openSheet(); await sleep(40);
    $('#fTitle').value = 'Repeat without a date'; pick('#fDue', ''); pick('#fRepeat', 'FREQ=DAILY');
    await save();
    check($('#sheet').classList.contains('open') && /needs a due date/.test($('#xNote').textContent) && !Object.values(SS.records).some(r => r.changes.title === 'Repeat without a date'), 'a repeat without a date is not saved');
    $('#cancel').click();
    // stop repeating
    const pr = byT('One-on-one with Priya');
    T.openSheet(pr); await sleep(40);
    check($('#fRepeat').selectedOptions[0].dataset.kind === 'weekly' && $('#fTime').value === '10:00', 'the editor shows the rule and time');
    pick('#fRepeat', '');
    check(/series ends with this occurrence/.test($('#xNote').textContent), 'stopping says what happens');
    $('#cancel').click();
    // without the MCP server, the fields are off and say why
    SS.sample = false; SS.mcp = { ok: false, error: 'no network' };
    T.openSheet(byT('Return library books')); await sleep(40);
    check($('#fTime').disabled && $('#fRepeat').disabled && /MCP server.*no network/.test($('#xNote').textContent), 'MCP server unavailable: time and repeat are off, with the reason');
    check(!$('#fDeadline').disabled && !$('#fDeadline').closest('.off'), 'the deadline can still be set');
    pick('#fDeadline', T.addDays(T.todayKey(), 30)); await save();
    check(Object.values(SS.records).some(r => r.changes.deadline === T.addDays(T.todayKey(), 30)) && !$('#sheet').classList.contains('open'), 'and is saved');
    { const r = Object.values(SS.records).find(r => r.changes.deadline === T.addDays(T.todayKey(), 30)); const recs = { ...SS.records }; if (r) delete recs[r.key]; SS.records = recs; w.eval('recompute();render()'); }
    T.openSheet(byT('Return library books')); await sleep(40);
    $('#cancel').click();
    SS.mcp = { ok: true, error: null, mismatch: [{ listId: SS.lists[0].id, missing: 43, total: 43 }] };
    w.eval('openSettings()');
    check(/didn't list 43 of 43 tasks in "Current"/.test($('#sMcp').textContent) && $('#sMcp').classList.contains('warn'), 'Settings warns when the MCP server misses a list\'s tasks');
    $('#ssheet').classList.remove('open');
    SS.sample = true; SS.mcp = null;
    if (added) T.FILTERS.splice(T.FILTERS.findIndex(f => f.id === 'allx'), 1);
    SS.filter = 'default'; w.eval('render()');
    await T.sync();
  }
  // filter editor: lists side by side, and words in the title or description
  {
    const before = JSON.stringify(T.FILTERS), wasFilter = T.S.filter;
    $('#editF').click(); await sleep(20);
    check(w.getComputedStyle($('#feLists')).flexWrap === 'wrap' && w.getComputedStyle($('#feLists')).flexDirection !== 'column', 'filter editor: lists side by side');
    check(/commas/.test($('#feWords').title) && /empty/i.test($('#feWords').title) && $('#feWords').title.includes('\n'), 'words field has an explaining tooltip');
    $('#feNew').click(); await sleep(10);
    $('#feName').value = 'Car or boiler'; $('#feName').dispatchEvent(new w.Event('input'));
    $('#feWords').value = ' Car,, very urgent , BOILER '; $('#feWords').dispatchEvent(new w.Event('input'));
    $('#fform').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(50);
    const f = T.FILTERS.find(x => x.name === 'Car or boiler');
    const titles = [...d.querySelectorAll('.row .t')].map(x => x.textContent).sort();
    check(f?.words === 'Car, very urgent, BOILER' && T.S.filter === f.id, 'words saved tidy: ' + f?.words);
    check(titles.length === 3 && titles.some(t => /car registration/.test(t)) && titles.some(t => /boiler/.test(t)) && titles.some(t => /birthday card/.test(t)), 'words match the title, any of them, parts of words too (car: card): ' + titles.join(' | '));
    T.S.tasks.find(t => /Oil change/.test(t.title)).notes = 'Book it, VERY   urgent.'; w.eval('render()');
    check([...d.querySelectorAll('.row .t')].some(x => /Oil change/.test(x.textContent)), 'words match the description, phrases across spaces');
    check(/Words: Car, very urgent, BOILER/.test(d.querySelector(`#filters [data-f="${f.id}"]`).title), 'the filter tooltip lists its words');
    $('#editF').click(); await sleep(10); $('#feWords').value = ''; $('#feWords').dispatchEvent(new w.Event('input'));
    $('#fform').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(50);
    check(!('words' in T.FILTERS.find(x => x.id === f.id)) && d.querySelectorAll('.row').length > 2, 'empty words match every task');
    await T.applyImport({ ...T.exportData(), filters: JSON.parse(before) }); T.S.filter = wasFilter; w.eval('render()');
  }
  // sample tasks: their own data, Google sync locked, and back to the real data afterwards
  {
    const SS = T.S, backend = T.SET.backend, filters = JSON.stringify(T.FILTERS), recs = JSON.stringify(SS.records);
    await T.trySample(true); await sleep(100);
    const titles = SS.lists.map(l => l.title).sort().join();
    check(SS.trying && T.SET.backend === 'local' && titles === 'Current,Errands,Home Projects,Work' && T.FILTERS.map(f => f.name).join() === 'Current,Home,Work,No date', 'sample tasks: own lists, filters, on this Mac');
    check(!!$('#startUsing') && $('#acct').textContent === 'Sample tasks' && d.querySelectorAll('.row').length > 0, 'sample tasks: banner, label and rows');
    const n = SS.tasks.length;
    T.setRecords(T.E.create(SS.records, { title: 'Try the sample', notes: '', due: null, status: 'needsAction', listId: SS.lists[0].id }).records);
    await sleep(150);
    check(SS.tasks.length === n + 1 && Object.keys(SS.records).length === 0, 'sample tasks: a new task is saved at once');
    check(!(await T.switchBackend('google')) && T.SET.backend === 'local' && /sample tasks/.test(SS.error || ''), 'sample tasks are never copied to Google');
    SS.error = null;
    await T.startUsing('back'); await sleep(150);
    check(!SS.trying && T.SET.backend === backend && JSON.stringify(T.FILTERS) === filters && JSON.stringify(SS.records) === recs && !$('#startUsing'), 'start using: the real data, filters and settings are back');
  }
  // first start: the welcome screen, then a choice
  {
    const SS = T.S; SS.firstRun = true;
    w.eval('render()');
    check(d.querySelectorAll('.wopt').length === 3 && !d.querySelector('.empty'), 'first start shows the welcome screen with three choices');
    d.querySelector('[data-start="sample"]').click(); await sleep(200);
    check(!SS.firstRun && SS.trying && !d.querySelector('.welcome'), 'welcome: trying sample tasks');
    await T.startUsing('back'); await sleep(150);
    check(!SS.trying && SS.lastLoad > 0, 'welcome: back from the sample tasks');
  }
  // the preview cannot sign in to Google
  { await T.signIn(); check(/no Google sign-in/.test(T.S.info || ''), 'sign-in explains itself in the preview'); T.S.info = null; }
  // a failed sync keeps its error message (the refresh after it used to clear it)
  {
    const SS = T.S;
    const store = SS.sampleStore;
    SS.sampleStore = Object.assign([...store], { push() { throw new Error('503 Google is busy'); } });
    T.setRecords(T.E.create(SS.records, { title: 'Written while Google is busy', notes: '', due: null, status: 'needsAction', listId: 'a' }).records);
    await T.sync();
    check(/could not be synced and is kept.*503/.test(SS.error || '') && Object.keys(SS.records).length === 1, 'failed sync reports an error: ' + SS.error);
    SS.sampleStore = store; T.setRecords({}); SS.error = null;
  }
  // a link is left alone by bold and italic, in its address and in what is shown
  {
    const h = T.inline('See https://web.archive.org/web/*/example.com/* for old copies, *really*');
    check(h.includes('<a href="https://web.archive.org/web/*/example.com/*" target="_blank" rel="noopener">https://web.archive.org/web/*/example.com/*</a>') && h.endsWith('<i>really</i>'), 'notes: asterisks in an address stay as they are: ' + h);
    const k = T.inline('[**the** list](https://x.example/a*b*c) and *more*');
    check(k === '<a href="https://x.example/a*b*c" target="_blank" rel="noopener"><b>the</b> list</a> and <i>more</i>', 'notes: a link\'s text can still be bold: ' + k);
  }
  // a new list whose task failed to sync: the task, a filter on the list and the selection all follow the list's new id
  {
    const SS = T.S, store = SS.sampleStore, blank = { notes: '', due: null, status: 'needsAction' };
    const l = T.E.createList(SS.records, 'Trips');
    const hotel = T.E.create(l.records, { ...blank, title: 'Book hotel', listId: l.listId });
    const car = T.E.create(hotel.records, { ...blank, title: 'Rent car', listId: l.listId });
    T.setRecords(car.records); await sleep(20);
    const f = T.FILTERS[0], lists = f.lists; f.lists = [l.listId];
    T.select(hotel.key);
    let fail = true;
    SS.sampleStore = Object.assign([...store], { push(t) { if (t.title === 'Rent car' && fail) throw new Error('503 Google is busy'); return Array.prototype.push.call(this, t); } });
    await T.sync();
    const real = SS.sampleLists.find(x => x.title === 'Trips')?.id, left = Object.values(SS.records);
    check(real && /1 change could not be synced/.test(SS.error || '') && left.length === 1 && left[0].listId === real, 'new list: its failed task is kept for the list as Google has it: ' + JSON.stringify(left.map(r => r.listId)));
    check(T.FILTERS[0].lists.join() === real, 'new list: a filter on it follows');
    check(SS.tasks.some(t => t.key === SS.sel && t.title === 'Book hotel' && !t.isNew), 'a new task stays selected once it is synced');
    fail = false;
    await T.sync();
    check(!SS.error && !Object.keys(SS.records).length && SS.sampleStore.filter(t => t.listId === real).map(t => t.title).sort().join() === 'Book hotel,Rent car', 'new list: the next sync sends the task: ' + SS.error);
    T.FILTERS[0].lists = lists;
    SS.sampleStore = SS.sampleStore.filter(t => t.listId !== real); SS.sampleLists = SS.sampleLists.filter(x => x.id !== real);
    SS.sel = null; await T.refresh('auto');
  }
  // a deleted task's attachment, and one whose link was taken out, go to the trash at that same sync
  {
    const SS = T.S, fd = fakeDrive(); T.DRIVE = fd;
    const link = {}; for (const id of ['Ddeleted', 'Dunlinked', 'Dkept']) link[id] = await fd.attach(id);
    const mk = (id, notes) => T.google.add({ id, listId: 'a', title: 'File ' + id, status: 'needsAction', notes, extra: {} });
    mk('fa', link.Ddeleted); mk('fb', link.Dunlinked + '\n' + link.Dkept);
    await T.refresh('auto');
    const a = SS.tasks.find(t => t.id === 'fa'), b = SS.tasks.find(t => t.id === 'fb');
    T.setRecords(T.E.edit(T.E.deleteTask(SS.records, a), b, { ...b, notes: link.Dkept }));
    await T.pushRun(); await sleep(50);
    check(fd.trashed('Ddeleted') && fd.trashed('Dunlinked') && !fd.trashed('Dkept'), 'attachments of a task deleted, or unlinked, by this sync go to the trash after it; a linked one stays');
    T.DRIVE = null; SS.sampleStore = SS.sampleStore.filter(t => t.id !== 'fb'); await T.refresh('auto');
  }
  // turning sync off while times and repeats can't be read: asked first, nothing copied without them unasked
  {
    const SS = T.S;
    T.google.add({ id: 'blind1', listId: 'a', title: 'Extras not known', status: 'completed', extra: null });
    T.openSettings(); $('#sSync').checked = false; $('#sform').requestSubmit(); await sleep(50);
    pickAsk('Turn off sync'); await sleep(200);
    check(/Copy without times and repeats\?/.test($('#askT').textContent) && /1 task would be copied/.test($('#askX').textContent), 'sync off with the MCP server out of reach: asks before copying without times and repeats: ' + $('#askT').textContent);
    pickAsk('Keep sync on'); await sleep(100);
    check(T.SET.backend === 'google' && !$('#syncBtn').hidden, 'and sync stays on');
    SS.sampleStore = SS.sampleStore.filter(t => t.id !== 'blind1');
  }
  // ---------- typing in the details when a sync starts from the keyboard: the text is kept, and sent
  {
    const t = await addTask('Typed in place');
    T.select(t.key); $('#detail .notes').click(); $('#detail .notes').innerHTML = 'Typed, then synced';
    await T.sync(); await sleep(50);
    check(T.S.sampleStore.find(x => x.title === 'Typed in place')?.notes === 'Typed, then synced', 'a sync first takes the description being typed');
    const n = T.S.tasks.find(x => x.title === 'Typed in place'); T.select(n.key); $('#detail .notes').click();
    let e = null; await T.agent.call('sync').catch(x => { e = x; });
    check(/typing/.test(e?.message), 'an agent\'s sync waits while the person types');
    $('#detail .notes').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }
  // ---------- the conflict dialog: a conflict found while it is open is asked about, not dropped
  {
    const [a, b] = T.S.tasks.filter(t => !t.pending && t.status !== 'completed').slice(0, 2), g = t => T.S.sampleStore.find(x => x.id === t.id);
    const edit = (t, title) => T.setRecords(T.E.edit(T.S.records, t, { ...t, title }));
    edit(a, 'Mine A'); T.google.edit(g(a), { title: 'Google A' }); await T.refresh('manual');
    edit(b, 'Mine B'); T.google.edit(g(b), { title: 'Google B' }); await T.refresh('auto');
    $('#cfApply').click(); await sleep(50);
    check(T.S.records[b.key]?.changes.title === 'Mine B' && $('#csheet').classList.contains('open') && T.S.conflicts.length === 1 && /Mine B/.test($('#cfList').textContent), 'a conflict found while the dialog is open: kept, and shown next');
    $('#cfApply').click(); await sleep(50);
    check(!T.S.conflicts.length && T.S.records[b.key] && !$('#csheet').classList.contains('open'), 'then resolved too');
    T.setRecords({}); await T.refresh('auto');
    // G on a task deleted in Google: "Keep mine" sends it as a new one
    const c = T.S.tasks.find(t => !t.pending && t.status !== 'completed' && !t.repeat);
    T.select(c.key); edit(c, 'Kept after all'); T.S.sampleStore = T.S.sampleStore.filter(x => x.id !== c.id);
    $('#dSync').click(); await sleep(300);
    check($('#csheet').classList.contains('open') && /Deleted in Google/.test($('#cfList').textContent), 'G on a task deleted in Google: the conflict dialog');
    $('#cfApply').click(); await sleep(400);
    check(T.S.sampleStore.some(x => x.title === 'Kept after all') && !Object.keys(T.S.records).length, 'Apply and sync makes it again in Google');
  }
  // ---------- sample tasks are not started while a sync runs
  {
    const t = await addTask('Sent once'), p = T.sync(); await T.trySample(true); await p;
    check(!T.S.trying && T.S.sampleStore.filter(x => x.title === 'Sent once').length === 1 && !T.S.records[t.key], 'Try Sample Tasks waits for a running sync');
  }
  // ---------- past midnight the window follows the new day
  {
    const Real = w.Date, day = 864e5;
    w.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + day); } static now() { return Real.now() + day; } };
    w.dispatchEvent(new w.Event('focus')); await sleep(50);
    const y = T.addDays(T.todayKey(), -1);
    check(![...d.querySelectorAll(`.day[data-day="${y}"] h2`)].some(h => h.textContent === 'Today'), 'the day before is no longer called Today');
    w.Date = Real; w.dispatchEvent(new w.Event('focus')); await sleep(50);
  }
  // ---------- windows left open during a sync follow the ids it changed
  {
    const l = T.E.createList(T.S.records, 'Made by a sync'); T.setRecords(l.records);
    const t = await addTask('Draft being edited');
    T.openSheet(T.S.tasks.find(x => x.key === t.key)); $('#fList').value = l.listId; $('#fTitle').value = 'Edited across the sync';
    await T.sync(); await sleep(50);
    $('#form').requestSubmit(); await sleep(50);
    const made = T.S.lists.find(x => x.title === 'Made by a sync'), e = T.S.tasks.find(x => x.title === 'Edited across the sync');
    check(!!e && !e.isNew && e.listId === made.id && !$('#sheet').classList.contains('open'), 'the edit window, open while its new task and new list were synced: Save changes that task');
    await T.sync(); await sleep(50);
    check(!T.S.error && T.S.sampleStore.filter(x => /Draft being edited|Edited across/.test(x.title)).length === 1, 'and it syncs, once');
  }
  // ---------- pasting into the description edited in place: plain text, as in the edit window
  {
    const t = T.S.tasks.find(x => x.title === 'Edited across the sync'), was = d.execCommand, got = [];
    d.execCommand = (...a) => { got.push(a); return true; };
    T.select(t.key); $('#detail .notes').click();
    const ev = new w.Event('paste', { bubbles: true, cancelable: true }); ev.clipboardData = { getData: k => k === 'text/plain' ? 'a\nb' : '<h1>a</h1><p>b</p>' };
    $('#detail .notes').dispatchEvent(ev);
    check(ev.defaultPrevented && got[0]?.[0] === 'insertText' && got[0][2] === 'a\nb', 'a paste in the details goes in as plain text');
    $('#detail .notes').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); d.execCommand = was;
  }
  // ---------- an agent's change while sync is turned on or off
  {
    $('#busy').classList.add('on'); let e = null; await T.agent.call('create_task', { title: 'Lost in the copy' }).catch(x => { e = x; }); $('#busy').classList.remove('on');
    check(/busy/.test(e?.message), 'an agent\'s change waits while Tasker copies the tasks');
  }
  // in the app the Settings button is hidden; the [hidden] rule must beat .ib{display:grid}
  $('#settingsBtn').hidden = true;
  check(w.getComputedStyle($('#settingsBtn')).display === 'none', 'hidden toolbar button really is hidden');
  check(errors.length === 0, 'no script errors ' + errors.join('; '));
  process.exit();
})().catch(e => { console.error('FATAL', e, e && e.message, e && e.stack); process.exit(2); });
