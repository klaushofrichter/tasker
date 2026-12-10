// Agent access end to end: the app (in jsdom, on the sample tasks), the real helper it starts
// (Node), and an MCP client over HTTP; with the Agent Access window that turns it on and off. The desktop API
// is a stand-in on a temporary folder: files are real files there, spawn starts real processes.
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { sleep, until, check, eq, boot } = require('./helpers.cjs');
const A = require('../app/agent.js');

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tasker-agent-')), ROOT = HOME + '/.config/tasker';
const procs = [];
function desktopOn({ node = process.execPath } = {}) {
  const inHome = p => { if (!path.resolve(p).startsWith(HOME)) throw new Error('EPERM: outside the test folder: ' + p); return p; };
  return {
    os: { homedir: async () => HOME, platform: async () => 'darwin' },
    fs: {
      exists: async p => p === node || (path.resolve(p).startsWith(HOME) && fs.existsSync(p)),
      readFile: async (p, enc) => fs.readFileSync(inHome(p), enc), writeFile: async (p, data, enc) => fs.writeFileSync(inHome(p), data, enc),
      appendFile: async (p, data) => fs.appendFileSync(inHome(p), data), mkdir: async (p, o) => { fs.mkdirSync(inHome(p), o); },
      rm: async (p, o) => fs.rmSync(inHome(p), o), rename: async (a, b) => fs.renameSync(inHome(a), inHome(b)), realpath: async p => p,
    },
    childProcess: {
      exec: async cmd => {
        if (/command -v node/.test(cmd)) { if (!node) throw new Error('ENOENT'); return { stdout: node + '\n', stderr: '', code: 0 }; }
        if (/^chmod 600 /.test(cmd)) { cp.execSync(cmd); return { stdout: '', stderr: '', code: 0 }; }
        throw new Error('ENOENT: ' + cmd);
      },
      spawn: (cmd, args) => {
        const p = cp.spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] }); procs.push(p);
        p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8');
        return { stdout: { on: (ev, cb) => p.stdout.on(ev, cb) }, stderr: { on: (ev, cb) => p.stderr.on(ev, cb) }, on: (ev, cb) => p.on(ev, cb),
          stdin: { write: async s => p.stdin.write(s), end: async () => p.stdin.end() }, kill: async () => p.kill() };
      },
    },
  };
}
function post(port, token, body, headers = {}) {
  return new Promise(done => {
    const req = http.request(`http://127.0.0.1:${port}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }), ...headers } },
      res => { let text = ''; res.setEncoding('utf8'); res.on('data', c => text += c); res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch {} done({ status: res.statusCode, json, text }); }); });
    req.on('error', e => done({ status: 0, error: e.code })); req.end(JSON.stringify(body));
  });
}
let rid = 0;
const mcp = async (port, token, name, args = {}) => { const r = await post(port, token, { jsonrpc: '2.0', id: ++rid, method: 'tools/call', params: { name, arguments: args } }); const res = r.json?.result; return { status: r.status, isError: !!res?.isError, text: res?.content?.[0]?.text || '', data: res?.structuredContent }; };

(async () => {
  console.log('agent access in the app');
  const { T, d, w, errors } = await boot();
  const $ = s => d.querySelector(s), G = T.agent;
  const answer = async label => { await until(() => $('#asheet').classList.contains('open')); [...d.querySelectorAll('#askB [data-i]')].find(b => b.textContent === label).click(); await sleep(30); };
  const PORT = 48000 + Math.floor(Math.random() * 900); G.defaultPort = PORT;

  // ---------- off by default
  G.open();
  check(G.config === null && G.bridge === null, 'off by default: no token, no helper');
  check($('#agentMark').hidden, 'no mark in the toolbar');
  check($('#agsheet').classList.contains('open') && $('#agTitle').textContent === 'Agent Access' && !$('#ssheet').contains($('#sAgent')) && !/agent/i.test($('#ssheet').textContent), 'it has a window of its own; Tasker Settings has nothing about it');
  const fileMenu = T.platform.menuPopup().map(i => i.label);
  check(fileMenu.indexOf('Agent Access…') === fileMenu.indexOf('Tasker Settings…') + 1, 'File menu: Agent Access…, after Tasker Settings…');
  check($('#sAgFor').closest('label').textContent.startsWith('Show setup for'), 'the agent picker reads as instructions, not as a setting');
  $('#agClose').click(); check(!$('#agsheet').classList.contains('open'), 'Close closes it'); G.open();
  check(/add-on/i.test($('#agTitleRow').textContent) && !$('#sAgOff').hidden && $('#sAgOn').hidden, 'the window: marked as an add-on, with only its switch');
  check($('#sAgGen').disabled && /installed app/.test($('#sAgNote').textContent), 'in the browser preview it can\'t be turned on, and says why');
  T.platform.setDesktop(desktopOn()); G.setRoot(ROOT); await G.load(); G.open();
  check(!$('#sAgGen').disabled && G.config === null && !fs.existsSync(ROOT + '/agent.json') && !fs.existsSync(ROOT + '/agent-bridge.mjs') && procs.length === 0, 'installed, and still off: nothing written, nothing started');
  check(/github\.com\/klaushofrichter\/tasker\/.*AGENT-ACCESS/.test($('#sAgNote a')?.href || ''), 'the note links to the add-on\'s documentation');

  // ---------- turning it on asks first
  $('#sAgGen').click(); await answer('Cancel');
  check(G.config === null && procs.length === 0, 'Generate token asks first; Cancel leaves it off');
  $('#sAgGen').click(); await answer('Turn on');
  check(await until(() => G.bridge?.state === 'ready'), 'Turn on: a token is made and the helper starts');
  const tok = G.config.token;
  check(/^tsk_[A-Za-z0-9_-]{40,}$/.test(tok), 'the token is long and random, and starts with tsk_');
  eq(G.config.scopes, ['read', 'write'], 'a new token can read and change; sync is not allowed');
  const file = JSON.parse(fs.readFileSync(ROOT + '/agent.json', 'utf8'));
  check(file.token === tok && (fs.statSync(ROOT + '/agent.json').mode & 0o777) === 0o600, 'it is kept in its own file, readable by the person only');
  check(!JSON.stringify(await T.exportData()).includes(tok) && !JSON.stringify(T.SET).includes(tok), 'not in the settings, not in an export');
  check(!$('#agentMark').hidden && /on/i.test($('#agentMark').title) && /click to open/i.test($('#agentMark').title) && $('#agentMark').nextElementSibling === $('#acct'), 'a mark in the title bar, before the account, says agent access is on');
  check($('#sAgEnabled').checked && G.config.on === true && file.on === true, 'the window has an on/off switch, on');
  $('#agClose').click(); $('#agentMark').click(); check($('#agsheet').classList.contains('open'), 'a click on the mark opens the window');
  check($('#sAgOff').hidden && !$('#sAgOn').hidden && /127\.0\.0\.1:\d+\/mcp/.test($('#sAgState').textContent), 'the window shows where it listens');
  check(!d.body.textContent.includes(tok) && $('#sAgTok').textContent.endsWith(tok.slice(-4)), 'the token is shown masked');
  check($('#sAgRead').checked && $('#sAgWrite').checked && !$('#sAgSync').checked, 'the scopes as checkboxes');

  // ---------- an agent connects
  const init = await post(PORT, tok, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
  check(init.json?.result?.instructions === A.INSTRUCTIONS && init.json.result.serverInfo.name === 'tasker', 'initialize: Tasker\'s instructions reach the agent');
  const tl = await post(PORT, tok, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
  eq(tl.json.result.tools.map(t => t.name), A.TOOLS.map(t => t.name), 'tools/list: the tools');
  const g = await mcp(PORT, tok, 'guide');
  check(g.text === A.guide(), 'guide: the full text');
  const made = await mcp(PORT, tok, 'create_task', { title: 'Made by an agent', scheduledDate: T.todayKey(), deadlineDate: T.addDays(T.todayKey(), 3) });
  check(!made.isError && made.data.title === 'Made by an agent' && T.S.tasks.some(t => t.key === made.data.id), 'create_task over HTTP: the task is in the window');
  T.select(made.data.id); await sleep(30);
  check(/agent/i.test($('.unsync')?.textContent || ''), 'its details say the unsynced change was made by an agent');
  check($('#agentMark').classList.contains('busy'), 'while a call runs, and for at least half a second, the mark has a halo');
  await sleep(300); check($('#agentMark').classList.contains('busy'), '(still there after 0.3 s)');
  await sleep(400); check(!$('#agentMark').classList.contains('busy'), 'then it goes');
  const bad = await mcp(PORT, tok, 'update_task', { id: made.data.id, scheduledDate: T.addDays(T.todayKey(), 5) });
  check(bad.isError && /after its deadline/.test(bad.text), 'a refusal reaches the agent in words');
  const nosync = await mcp(PORT, tok, 'sync');
  check(nosync.isError && /"sync" scope/.test(nosync.text) && Object.keys(T.S.records).length > 0, 'sync without the scope: refused, nothing sent');
  $('#sAgSync').click(); await sleep(60);
  check(G.config.scopes.includes('sync') && JSON.parse(fs.readFileSync(ROOT + '/agent.json', 'utf8')).scopes.includes('sync'), 'ticking "Sync with Google" allows it, and is saved');
  const synced = await mcp(PORT, tok, 'sync');
  check(!synced.isError && synced.data.sent >= 1 && synced.data.ids.some(x => x.from === made.data.id) && Object.keys(T.S.records).length === 0, 'sync with the scope: the changes are sent');
  $('#sAgWrite').click(); await sleep(60);
  check((await mcp(PORT, tok, 'create_task', { title: 'No' })).isError && !(await mcp(PORT, tok, 'list_tasks')).isError, 'unticking "Change" makes the token read-only');
  $('#sAgWrite').click(); await sleep(60);

  // ---------- the log
  G.open();
  check(/create_task/.test($('#sAgLog').textContent) && /refused/.test($('#sAgLog').textContent), 'the window lists the latest calls and refusals');
  const log = fs.readFileSync(ROOT + '/agent-log.jsonl', 'utf8');
  check(log.trim().split('\n').every(l => JSON.parse(l).at) && /"tool":"create_task"/.test(log) && !log.includes(tok) && !log.includes('Made by an agent'), 'and they are in agent-log.jsonl, without the token or any task text');

  // ---------- snippets
  const snip = () => $('#sAgSnip').textContent;
  $('#sAgFor').value = 'claude'; $('#sAgFor').dispatchEvent(new w.Event('change'));
  check(snip().includes(`claude mcp add --transport http tasker http://127.0.0.1:${PORT}/mcp`) && !snip().includes(tok), 'Claude Code: the command, with the token masked on screen');
  check(G.snippet('claude').includes('Bearer ' + tok), 'Copy gives it with the token');
  $('#sAgFor').value = 'codex'; $('#sAgFor').dispatchEvent(new w.Event('change'));
  check(/\[mcp_servers\.tasker\]/.test(snip()) && /bearer_token_env_var = "TASKER_TOKEN"/.test(snip()), 'Codex: the config.toml entry, the token in a variable');
  $('#sAgFor').value = 'connector'; $('#sAgFor').dispatchEvent(new w.Event('change'));
  check(/public address/i.test(snip()) && $('#sAgSnipCopy').disabled && $('#sAgSnipTok').hidden, 'a claude.ai connector needs a public address, and says so; there is nothing to copy yet');
  $('#sAgHost').value = 'https://Tasks.Example.org/mcp'; $('#sAgHost').dispatchEvent(new w.Event('change')); await sleep(80);
  check(G.config.host === 'tasks.example.org' && $('#sAgHost').value === 'tasks.example.org' && snip().includes('https://tasks.example.org/mcp') && /Authorization/.test(snip()), 'a public address (tidied to its host name) completes the connector\'s values');
  check(G.copies('connector') === 'https://tasks.example.org/mcp' && $('#sAgSnipCopy').textContent === 'Copy URL' && !$('#sAgSnipCopy').disabled, 'for a connector, the button copies the URL alone (the steps are to read; the token has its own button)');
  let copied = null; Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { copied = t; } }, configurable: true });
  $('#sAgSnipTok').click(); await sleep(20);
  check(!$('#sAgSnipTok').hidden && $('#sAgSnipTok').textContent === 'Copy token' && copied === G.config.token, 'and next to it a second button copies the token');
  $('#sAgSnipCopy').click(); await sleep(20);
  check(copied === 'https://tasks.example.org/mcp', 'Copy URL puts the URL on the clipboard');
  $('#sAgFor').value = 'codex'; $('#sAgFor').dispatchEvent(new w.Event('change'));
  check($('#sAgSnipTok').hidden && $('#sAgSnipCopy').textContent === 'Copy' && G.copies('codex') === G.snippet('codex'), 'for the others there is one button: it copies what is shown, with the token');
  $('#sAgFor').value = 'connector'; $('#sAgFor').dispatchEvent(new w.Event('change'));
  check((await post(PORT, tok, { jsonrpc: '2.0', id: 9, method: 'ping' }, { Host: 'tasks.example.org' })).status === 200 && (await post(PORT, tok, { jsonrpc: '2.0', id: 9, method: 'ping' }, { Host: 'other.example.org' })).status === 403, 'the helper then answers under that name, and no other');
  // ---------- the person's own notes for agents
  check(/due date/i.test(A.INSTRUCTIONS) && /always/i.test(A.INSTRUCTIONS.split('\n').find(l => /when you tell/i.test(l)) || '') && /due date/i.test(A.TOOLS.find(t => t.name === 'list_tasks').description), 'by default, agents are told to give each task\'s due date when they report tasks');
  $('#sAgNotes').value = '  I plan by the due date. Mention the deadline only if I ask.  '; $('#sAgNotes').dispatchEvent(new w.Event('change')); await sleep(80);
  const NOTE = 'I plan by the due date. Mention the deadline only if I ask.';
  check(G.config.notes === NOTE && JSON.parse(fs.readFileSync(ROOT + '/agent.json', 'utf8')).notes === NOTE, 'notes for agents are saved with the token');
  const init2 = await post(G.config.port, tok, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
  check(init2.json.result.instructions.startsWith(A.INSTRUCTIONS) && init2.json.result.instructions.includes(NOTE), 'they reach an agent with the instructions when it connects');
  const g2 = await mcp(G.config.port, tok, 'guide'), lt2 = await mcp(G.config.port, tok, 'list_tasks', { limit: 1 }), lf2 = await mcp(G.config.port, tok, 'list_filters');
  check(g2.text.includes(NOTE) && lt2.data.notesFromThePerson === NOTE && lf2.data.notesFromThePerson === NOTE, 'and in the guide and with every list of tasks or filters');
  $('#sAgNotes').value = 'x'.repeat(2500); $('#sAgNotes').dispatchEvent(new w.Event('change')); await sleep(60);
  check(G.config.notes.length === 2000, 'at most 2,000 characters');
  $('#sAgNotes').value = ''; $('#sAgNotes').dispatchEvent(new w.Event('change')); await sleep(60);
  const lt3 = await mcp(G.config.port, tok, 'list_tasks', { limit: 1 });
  check(G.config.notes === '' && !('notesFromThePerson' in lt3.data), 'none: nothing is added');
  $('#sAgHost').value = 'not a host'; $('#sAgHost').dispatchEvent(new w.Event('change')); await sleep(40);
  check(G.config.host === 'tasks.example.org' && /host name/.test($('#sAgMsg').textContent), 'something that is no host name is not taken');

  // ---------- another port
  const P2 = PORT + 1;
  $('#sAgPort').value = String(P2); $('#sAgPort').dispatchEvent(new w.Event('change'));
  check(await until(async () => (await post(P2, tok, { jsonrpc: '2.0', id: 3, method: 'ping' })).status === 200) && (await post(PORT, tok, { jsonrpc: '2.0', id: 3, method: 'ping' })).status === 0, 'changing the port moves the service');
  $('#sAgPort').value = '80'; $('#sAgPort').dispatchEvent(new w.Event('change')); await sleep(40);
  check(G.config.port === P2 && /1024/.test($('#sAgMsg').textContent), 'a port outside 1024 to 65535 is not taken');
  // the port is taken by another program
  const other = http.createServer(() => {}); await new Promise(r => other.listen(PORT + 2, '127.0.0.1', r));
  $('#sAgPort').value = String(PORT + 2); $('#sAgPort').dispatchEvent(new w.Event('change'));
  check(await until(() => G.bridge?.state === 'error') && /in use/.test($('#sAgState').textContent) && $('#agentMark').classList.contains('warn'), 'a port in use: the window and the mark say so');
  $('#sAgSync').click(); await sleep(150);
  check(G.bridge?.state === 'error' && /in use/.test($('#sAgState').textContent) && !$('#sAgRestart').hidden, 'another setting changed while the port is in use: it still says so, with Restart (not "Starting…" for ever)');
  $('#sAgSync').click(); await sleep(40);
  other.close();
  $('#sAgPort').value = String(P2); $('#sAgPort').dispatchEvent(new w.Event('change'));
  check(await until(() => G.bridge?.state === 'ready'), 'and a free one brings it back');

  // ---------- a new token
  $('#sAgRegen').click(); await answer('Regenerate'); await sleep(80);
  const tok2 = G.config.token;
  check(tok2 !== tok && (await post(P2, tok, { jsonrpc: '2.0', id: 4, method: 'ping' })).status === 401 && (await post(P2, tok2, { jsonrpc: '2.0', id: 4, method: 'ping' })).status === 200, 'Regenerate: the old token stops working at once, the new one works');
  eq([G.config.scopes, G.config.port, G.config.host], [['read', 'write', 'sync'], P2, 'tasks.example.org'], 'the scopes, port and address stay');

  // ---------- off and on again, keeping the token
  $('#sAgEnabled').click();
  check(await until(async () => (await post(P2, tok2, { jsonrpc: '2.0', id: 4, method: 'ping' })).status === 0), 'switched off: the service stops');
  check(G.config.token === tok2 && G.config.on === false && G.bridge === null && JSON.parse(fs.readFileSync(ROOT + '/agent.json', 'utf8')).token === tok2 && JSON.parse(fs.readFileSync(ROOT + '/agent.json', 'utf8')).on === false, 'the token is kept, and the switch is saved');
  check(!$('#agentMark').hidden && $('#agentMark').classList.contains('off') && /off/i.test($('#agentMark').title) && !$('#sAgOn').hidden && !$('#sAgEnabled').checked && /^Agent access is off/.test($('#sAgState').textContent) && !/^Off\b/.test($('#sAgState').textContent) && $('#sAgRestart').hidden && $('#sAgTok').textContent.endsWith(tok2.slice(-4)), 'switched off: the mark stays, plain, and says so; the window still shows the token and its settings, and says agent access is off');
  $('#agClose').click(); $('#agentMark').click(); check($('#agsheet').classList.contains('open'), 'a click on the mark opens the window while it is off too');
  await G.load(); await sleep(200);
  check(G.bridge === null && G.config.on === false && (await post(P2, tok2, { jsonrpc: '2.0', id: 4, method: 'ping' })).status === 0, 'it stays off at the next start');
  $('#sAgEnabled').click();
  check(await until(() => G.bridge?.state === 'ready') && (await post(P2, tok2, { jsonrpc: '2.0', id: 4, method: 'ping' })).status === 200 && !$('#agentMark').hidden, 'switched on again: the same token works');

  // ---------- it comes back with the app
  G.stop(); await sleep(150);
  check((await post(P2, tok2, { jsonrpc: '2.0', id: 5, method: 'ping' })).status === 0, '(the window closes: the helper ends)');
  await G.load();
  check(await until(() => G.bridge?.state === 'ready') && (await post(P2, tok2, { jsonrpc: '2.0', id: 5, method: 'ping' })).status === 200, 'at the next start Tasker reads agent.json and starts the helper again');
  // the helper dies
  procs[procs.length - 1].kill(); 
  check(await until(() => G.bridge?.state === 'error') && /stopped/.test($('#sAgState').textContent) && !$('#sAgRestart').hidden, 'a helper that dies is shown as stopped, with Start again');
  $('#sAgRestart').click();
  check(await until(() => G.bridge?.state === 'ready'), 'Start again starts it');

  // ---------- off
  $('#sAgRemove').click(); await answer('Cancel');
  check(G.config !== null, 'Remove asks first');
  $('#sAgRemove').click(); await answer('Remove');
  check(await until(async () => (await post(P2, tok2, { jsonrpc: '2.0', id: 6, method: 'ping' })).status === 0), 'Remove: the service stops');
  check(G.config === null && G.bridge === null && !fs.existsSync(ROOT + '/agent.json') && !fs.existsSync(ROOT + '/agent-bridge.mjs'), 'the token and the helper file are deleted');
  check($('#agentMark').hidden && !$('#sAgOff').hidden && $('#sAgOn').hidden, 'the mark is gone and the window is back to its switch');

  // ---------- no Node.js
  T.platform.setDesktop(desktopOn({ node: null }));
  $('#sAgGen').click(); await answer('Turn on');
  check(await until(() => G.bridge?.state === 'error') && /Node\.js was not found/.test($('#sAgState').textContent) && !$('#sAgRestart').hidden && $('#agentMark').classList.contains('warn') && !$('#agentMark').hidden, 'without Node.js it says what is missing, offers Start again, and the mark is red');
  $('#sAgRemove').click(); await answer('Remove'); await sleep(50);

  eq(errors, [], 'no page errors');
  for (const p of procs) p.kill();
  fs.rmSync(HOME, { recursive: true, force: true });
  process.exit(process.exitCode || 0);
})().catch(e => { console.log('FATAL', e); for (const p of procs) p.kill(); process.exit(1); });
