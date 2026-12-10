// The agent-access helper (app/agent.js: bridge()), run as Tasker runs it: the real script in
// Node, this test at both ends. One end is the app (config in, calls out, over stdin/stdout); the
// other is an agent (MCP over HTTP).
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), { once } = require('events');
const { check, eq, sleep } = require('./helpers.cjs');
const A = require('../app/agent.js');

const PORT = 47000 + Math.floor(Math.random() * 900), TOKEN = 'tsk_test_' + 'a'.repeat(32);
const URL_ = `http://127.0.0.1:${PORT}/mcp`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasker-bridge-')), file = path.join(dir, 'agent-bridge.mjs');
fs.writeFileSync(file, A.bridgeSource());

/* The app's end: answers each call with `answer(tool, args)`. */
function start(config, answer) {
  const p = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'pipe'] });
  const got = [], calls = []; let buf = '';
  p.stdout.on('data', c => { buf += c; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue;
    const m = JSON.parse(line); got.push(m);
    if (m.type === 'call') { calls.push(m); Promise.resolve().then(() => answer(m.tool, m.args)).then(result => send({ type: 'result', id: m.id, result }), e => send({ type: 'result', id: m.id, error: e.message })); } } });
  const send = m => p.stdin.write(JSON.stringify(m) + '\n');
  send({ type: 'config', ...config });
  const wait = async type => { for (let i = 0; i < 200; i++) { const m = got.find(x => x.type === type); if (m) return m; await sleep(10); } throw new Error('no ' + type + ': ' + JSON.stringify(got)); };
  return { p, got, calls, send, wait };
}
const rpc = (method, params, id = 1) => ({ jsonrpc: '2.0', id, method, ...(params && { params }) });
/* With node's http rather than fetch: fetch won't send a Host or Origin header of the caller's. */
function post(body, headers = {}, url = URL_, method = 'POST') {
  return new Promise((done, fail) => {
    const data = body == null ? '' : typeof body === 'string' ? body : JSON.stringify(body);
    const h = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN, ...headers }; if (!h.Authorization) delete h.Authorization;
    const req = require('http').request(url, { method, headers: h }, res => { let text = ''; res.setEncoding('utf8'); res.on('data', c => text += c); res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch {} done({ status: res.statusCode, json, text, headers: { get: k => res.headers[k] } }); }); });
    req.on('error', fail); req.end(data);
  });
}
const TOOLS = [
  { name: 'list_tasks', scope: 'read', description: 'Lists tasks.', inputSchema: { type: 'object', properties: {} } },
  { name: 'create_task', scope: 'write', description: 'Makes a task.', inputSchema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } },
  { name: 'sync', scope: 'sync', description: 'Syncs.', inputSchema: { type: 'object', properties: {} } },
];
const config = (more = {}) => ({ port: PORT, token: TOKEN, scopes: ['read', 'write'], hosts: [], tools: TOOLS, instructions: 'Be careful.', guide: '# Guide\nText.', version: 'test', ...more });

(async () => {
  console.log('agent bridge');
  const app = start(config(), async (tool, args) => { if (tool === 'create_task' && !args.title) throw new Error('A task needs a title.'); if (tool === 'list_tasks' && args.slow) await sleep(300); return { tool, args, ok: true }; });
  const ready = await app.wait('ready');
  eq(ready.port, PORT, 'the helper says when it listens, and where');

  // the handshake
  const init = await post(rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } }));
  check(init.status === 200 && init.json.result.serverInfo.name === 'tasker' && init.json.result.instructions === 'Be careful.' && !!init.json.result.capabilities.tools && init.json.result.protocolVersion === '2025-06-18', 'initialize: the server names itself and gives its instructions');
  const old = await post(rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 't', version: '1' } }));
  const odd = await post(rpc('initialize', { protocolVersion: '1999-01-01', capabilities: {}, clientInfo: { name: 't', version: '1' } }));
  check(old.json.result.protocolVersion === '2024-11-05' && /^20\d\d-/.test(odd.json.result.protocolVersion) && odd.json.result.protocolVersion !== '1999-01-01', 'it speaks an older protocol version when asked, and its own for one it doesn\'t know');
  const note = await post({ jsonrpc: '2.0', method: 'notifications/initialized' });
  check(note.status === 202 && note.text === '', 'a notification is accepted without an answer');
  check((await post(rpc('ping'))).json.result && (await post(rpc('nothing/here'))).json.error.code === -32601, 'ping answers; an unknown method is refused as such');

  // tools
  const list = await post(rpc('tools/list'));
  eq(list.json.result.tools.map(t => t.name), ['list_tasks', 'create_task', 'sync'], 'tools/list: every tool, whatever the scopes (a call says what is missing)');
  check(list.json.result.tools.every(t => t.description && t.inputSchema && !('scope' in t)), 'each with its description and schema; the scope is Tasker\'s own business');
  const call = await post(rpc('tools/call', { name: 'create_task', arguments: { title: 'Buy milk' } }));
  const body = JSON.parse(call.json.result.content[0].text);
  check(call.json.result.isError !== true && body.ok && body.args.title === 'Buy milk' && call.json.result.structuredContent.ok === true, 'a call goes to the app and its answer comes back, as text and as data');
  const bad = await post(rpc('tools/call', { name: 'create_task', arguments: {} }));
  check(bad.json.result.isError === true && /needs a title/.test(bad.json.result.content[0].text), 'the app\'s refusal comes back as a tool error with its words');
  const none = await post(rpc('tools/call', { name: 'drop_everything', arguments: {} }));
  check(none.json.error?.code === -32602 && app.calls.every(c => c.tool !== 'drop_everything'), 'an unknown tool never reaches the app');
  const noScope = await post(rpc('tools/call', { name: 'sync', arguments: {} }));
  check(noScope.json.result.isError === true && /sync/.test(noScope.json.result.content[0].text) && /Agent Access/.test(noScope.json.result.content[0].text) && app.calls.every(c => c.tool !== 'sync'), 'a tool outside the token\'s scopes is refused, and says which scope is missing');
  const two = await post([rpc('ping', null, 7), rpc('tools/call', { name: 'list_tasks', arguments: {} }, 8)]);
  check(Array.isArray(two.json) && two.json.map(x => x.id).sort().join() === '7,8', 'a batch gets an answer for each request');
  const [slow, fast] = await Promise.all([post(rpc('tools/call', { name: 'list_tasks', arguments: { slow: true } }, 1)), post(rpc('tools/call', { name: 'list_tasks', arguments: {} }, 2))]);
  check(JSON.parse(slow.json.result.content[0].text).args.slow === true && !JSON.parse(fast.json.result.content[0].text).args.slow, 'calls at the same time each get their own answer');

  // the guide, for an agent that reads before it calls
  const guide = await fetch(`http://127.0.0.1:${PORT}/llms.txt`, { headers: { Authorization: 'Bearer ' + TOKEN } });
  check(guide.status === 200 && (await guide.text()).startsWith('# Guide') && (await fetch(`http://127.0.0.1:${PORT}/llms.txt`)).status === 401, 'GET /llms.txt gives the guide, with the token only');

  // what is refused
  const r401 = await post(rpc('ping'), { Authorization: 'Bearer wrong' });
  check(r401.status === 401 && /Bearer/.test(r401.headers.get('www-authenticate') || ''), 'a wrong token: 401');
  check((await post(rpc('ping'), { Authorization: '' })).status === 401 && (await post(rpc('ping'), { Authorization: TOKEN })).status === 401, 'no token, or one without "Bearer": 401');
  check((await post(rpc('ping'), {}, URL_ + '?token=' + TOKEN)).status === 404 || (await post(rpc('ping'), { Authorization: '' }, URL_ + '?token=' + TOKEN)).status === 401, 'a token in the address is not taken');
  check((await post(rpc('ping'), { Origin: 'https://evil.example' })).status === 403, 'a call from a web page (an Origin header) is refused');
  check((await post(rpc('ping'), { Host: 'evil.example' })).status === 403, 'a Host other than this computer\'s address is refused (DNS rebinding)');
  check((await fetch(URL_, { headers: { Authorization: 'Bearer ' + TOKEN } })).status === 405, 'GET /mcp: not allowed (no streaming)');
  check((await post(rpc('ping'), {}, `http://127.0.0.1:${PORT}/other`)).status === 404, 'another path: not found');
  check((await post('{not json')).json.error.code === -32700, 'malformed JSON is answered as a parse error');
  const big = await post(JSON.stringify(rpc('tools/call', { name: 'create_task', arguments: { title: 'x'.repeat(1.2e6) } }))).catch(e => ({ status: 'reset: ' + e.code }));
  check(big.status === 413 && /too large/.test(big.text), 'a request over 1 MB is refused, and the caller is told why: ' + big.status);
  check(JSON.stringify(app.got).indexOf(TOKEN) < 0, 'the helper never writes the token to its output');
  const logs = app.got.filter(m => m.type === 'log');
  check(logs.some(l => l.tool === 'create_task' && l.ok === true) && logs.some(l => l.refused === 'scope' && l.tool === 'sync') && logs.some(l => l.refused === 'token') && logs.every(l => !JSON.stringify(l).includes('Buy milk')), 'it reports each call and refusal to the app, without task text');

  // a new token and other scopes, without a restart
  const T2 = 'tsk_second_' + 'b'.repeat(32);
  app.send({ type: 'config', ...config({ token: T2, scopes: ['read'], hosts: ['tasks.example.org'] }) }); await sleep(100);
  check((await post(rpc('ping'))).status === 401 && (await post(rpc('ping'), { Authorization: 'Bearer ' + T2 })).status === 200, 'a regenerated token: the old one stops working at once');
  const ro = await post(rpc('tools/call', { name: 'create_task', arguments: { title: 'No' } }), { Authorization: 'Bearer ' + T2 });
  check(ro.json.result.isError === true && /write/.test(ro.json.result.content[0].text), 'with only the read scope, a write is refused');
  check((await post(rpc('ping'), { Authorization: 'Bearer ' + T2, Host: 'tasks.example.org' })).status === 200, 'the public address set in Tasker is a Host it accepts');

  // too many wrong tokens through the public address: a made-up X-Forwarded-For doesn't get around the count,
  // and naming this computer's own address doesn't lock out the agents on it
  const PUB = 'tasks.example.org', lastOf = async (n, headers) => { let st = 0; for (let i = 0; i < n; i++) st = (await post(rpc('ping'), headers(i))).status; return st; };
  { const st = await lastOf(12, i => ({ Authorization: 'Bearer nope', Host: PUB, 'X-Forwarded-For': '10.0.0.' + i }));
    check(st === 429, 'through the public address, a caller can\'t dodge the lockout by naming another address each time'); }
  { const st = await lastOf(12, () => ({ Authorization: 'Bearer nope', Host: PUB, 'X-Forwarded-For': '127.0.0.1', 'CF-Connecting-IP': '127.0.0.1' }));
    check(st === 429 && (await post(rpc('ping'), { Authorization: 'Bearer ' + T2 })).status === 200, 'a public caller naming 127.0.0.1 is locked out, but the agents on this computer are not'); }
  check((await post(rpc('ping'), { Authorization: 'Bearer ' + T2, Host: PUB, 'CF-Connecting-IP': '127.0.0.1' })).status === 429, 'a locked-out public caller is refused, the right token too');
  // on this computer: a stale token doesn't lock out an agent that has the new one
  check(await lastOf(25, i => ({ Authorization: 'Bearer nope' + i, 'X-Forwarded-For': '10.0.0.' + i })) === 429, 'many wrong tokens in a row from this computer: refused for a while');
  check((await post(rpc('ping'), { Authorization: 'Bearer ' + T2 })).status === 200, 'but an agent on this computer with the right token still gets in (an old token elsewhere doesn\'t lock it out)');

  // the app goes away
  app.p.stdin.end(); await once(app.p, 'exit');
  check(app.p.exitCode !== null && await fetch(URL_, { method: 'POST' }).then(() => false, () => true), 'when the app closes its end, the helper stops and the port is free');

  // the port is taken
  const first = start(config(), () => ({})); await first.wait('ready');
  const second = start(config(), () => ({})); const err = await second.wait('error');
  check(/in use/i.test(err.message) && err.code === 'EADDRINUSE', 'a port that is taken is reported to the app: ' + err.message);
  // the app changes a setting (same port): the helper tries again and says so, rather than saying nothing
  second.got.length = 0; second.send({ type: 'config', ...config({ scopes: ['read'] }) });
  check((await second.wait('error')).code === 'EADDRINUSE', 'a new config while the port is still taken: the error again, not silence');
  first.p.kill(); await once(first.p, 'exit');
  second.got.length = 0; second.send({ type: 'config', ...config() });
  eq((await second.wait('ready')).port, PORT, 'and once the port is free, a new config makes it listen');
  second.p.kill();
  // an app that doesn't answer
  const mute = start(config({ timeoutMs: 200 }), () => new Promise(() => {})); await mute.wait('ready');
  const late = await post(rpc('tools/call', { name: 'list_tasks', arguments: {} }));
  check(late.json.result.isError === true && /did not answer/.test(late.json.result.content[0].text), 'a call the app doesn\'t answer in time is given up, with a message');
  mute.p.kill();
  fs.rmSync(dir, { recursive: true, force: true });
})().catch(e => { console.log('FATAL', e); process.exitCode = 1; });
