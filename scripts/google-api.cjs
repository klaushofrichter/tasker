// Has Google changed its Tasks interfaces? See docs/GOOGLE-API-LOG.md, where each change is logged.
//   node scripts/google-api.cjs            compares what Google publishes now (the Tasks API's
//                                          description and the MCP server's tool list; no sign-in,
//                                          no quota) with tests/google-api.json; exit 1 on a change
//   node scripts/google-api.cjs --save     records what Google publishes now
//   node scripts/google-api.cjs --live     asks the real service about the behavior Tasker relies on,
//                                          with tasks it makes on the "Tasker Testing" list and
//                                          removes again (about 15 calls to the MCP server)
// The record has names, types and a hash of each description: rules are often only in the texts.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILE = path.join(__dirname, '../tests/google-api.json');
const REST_URL = 'https://tasks.googleapis.com/$discovery/rest?version=v1', MCP_URL = 'https://tasksmcp.googleapis.com/mcp/v1';
const LIST = 'Tasker Testing', TZ = 'America/Chicago', MARK = 'Probe API';

/* { 'REST Task.deadline': { is: <type and flags>, text: <description> } } */
function flatten(rest, tools) {
  const out = {};
  const add = (k, v, flags = {}) => {
    const { description = '', properties, $defs, enumDescriptions, ...is } = v || {};
    out[k] = { is: JSON.stringify(sorted({ ...is, ...flags })), text: [description, ...(enumDescriptions || [])].join(' ').trim() };
  };
  for (const [r, { methods }] of Object.entries(rest.resources))
    for (const [m, v] of Object.entries(methods)) {
      add(`REST ${r}.${m}`, { description: v.description, httpMethod: v.httpMethod, path: v.path, scopes: [...(v.scopes || [])].sort() });
      for (const [p, x] of Object.entries(v.parameters || {})) add(`REST ${r}.${m}(${p})`, x);
    }
  for (const [s, v] of Object.entries(rest.schemas)) for (const [p, x] of Object.entries(v.properties || {})) add(`REST ${s}.${p}`, x);
  for (const t of tools) {
    add(`MCP ${t.name}`, { description: t.description, annotations: t.annotations });
    for (const [way, s] of [['', t.inputSchema], [' answer', t.outputSchema]]) {
      for (const [p, x] of Object.entries(s?.properties || {})) add(`MCP ${t.name}${way}.${p}`, x, { required: (s.required || []).includes(p) });
      for (const [d, v] of Object.entries(s?.$defs || {})) {
        add(`MCP type${way} ${d}`, v);
        for (const [p, x] of Object.entries(v.properties || {})) add(`MCP type${way} ${d}.${p}`, x);
      }
    }
  }
  return out;
}
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);
const record = flat => Object.fromEntries(Object.keys(flat).sort().map(k => [k, [flat[k].is, hash(flat[k].text)]]));
/* What differs between a record and what Google publishes now. */
function compare(old, flat) {
  const now = record(flat), out = [];
  for (const k of Object.keys(old)) if (!(k in now)) out.push({ kind: 'removed', key: k });
  for (const k of Object.keys(now)) {
    if (!(k in old)) out.push({ kind: 'added', key: k, text: flat[k].text });
    else if (old[k][0] !== now[k][0]) out.push({ kind: 'changed', key: k, text: `${old[k][0]} -> ${now[k][0]}` });
    else if (old[k][1] !== now[k][1]) out.push({ kind: 'reworded', key: k, text: flat[k].text });
  }
  return out;
}

async function json(url, opt = {}) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(20e3) });
  const t = await r.text(), j = t ? JSON.parse(t) : {};
  if (!r.ok) throw new Error(`${r.status} ${j.error?.message || t.slice(0, 200)}`);
  return j;
}
const rpc = (method, params, headers = {}) => json(MCP_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
async function published() {
  const [rest, first] = await Promise.all([json(REST_URL), rpc('tools/list', {})]);
  const tools = [...(first.result?.tools || [])];
  for (let next = first.result?.nextCursor, i = 0; next && i < 20; i++) { const r = (await rpc('tools/list', { cursor: next })).result; tools.push(...r.tools); next = r.nextCursor; }
  if (!rest.schemas?.Task || !tools.length) throw new Error('Google sent no usable description.');
  return { revision: rest.revision, flat: flatten(rest, tools) };
}

/* ---------- the live check ---------- */
async function live() {
  const { liveGws } = require('../tests/live-gws.cjs');
  const { toMcp, toRest, listToMcp } = require('../app/google.js');
  const c = JSON.parse(await liveGws(['auth', 'export', '--unmasked']));
  const { access_token } = await json('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret, refresh_token: c.refresh_token, grant_type: 'refresh_token' }) });
  const auth = { Authorization: 'Bearer ' + access_token, 'Content-Type': 'application/json' };
  const mcp = async (name, args) => { const r = await rpc('tools/call', { name, arguments: args }, auth); if (!r.result || r.result.isError) throw new Error(r.result?.content?.[0]?.text || r.error?.message || 'MCP error'); return r.result.structuredContent || {}; };
  const lists = (await json('https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=100', { headers: auth })).items || [];
  const test = lists.filter(l => l.title === LIST);
  if (test.length !== 1) throw new Error(`Needs exactly one list named "${LIST}".`);
  const listId = test[0].id, inList = { taskListId: listToMcp(listId) };
  const rest = (method, id = '', body) => json(`https://tasks.googleapis.com/tasks/v1/lists/${listId}/tasks${id && '/' + id}`, { method, headers: auth, body: body && JSON.stringify(body) });
  const date = s => { const [year, month, day] = s.split('-').map(Number); return { date: { year, month, day } }; };
  const day = t => t.deadline ? [t.deadline.date.year, t.deadline.date.month, t.deadline.date.day].map(n => String(n).padStart(2, '0')).join('-') : null;
  const mine = async () => ((await mcp('list_tasks', { filter: { ...inList, state: 'ALL' }, pageSize: 100 })).tasks || []).filter(t => t.title?.startsWith(MARK));
  let same = 0, differ = 0;
  const expect = async (what, want, f) => {
    let got; try { got = await f(); } catch (e) { got = 'refused: ' + e.message.replace(/\s+/g, ' ').trim(); }
    const ok = want instanceof RegExp ? want.test(got) : JSON.stringify(got) === JSON.stringify(want);
    ok ? same++ : differ++;
    console.log(`  ${ok ? '✓' : '✗'} ${what}${ok ? '' : `\n      recorded ${want}\n      now      ${typeof got === 'string' ? got : JSON.stringify(got)}`}`);
  };
  const seen = async id => { const m = await mcp('get_task', { taskId: toMcp(id) }); return [m.scheduledDate || null, m.scheduledTime || null, m.deadlineDate || null]; };
  try {
    const ids = new Set((await mcp('list_task_lists', {})).taskLists.map(l => l.id));
    await expect('every REST list id converts to an MCP id', true, async () => lists.every(l => ids.has(listToMcp(l.id))));
    const { id } = await rest('POST', '', { title: MARK + ' one', deadline: date('2027-03-05') });
    await expect('a REST task id converts; a REST deadline shows in MCP', [null, null, '2027-03-05'], () => seen(id));
    await expect('REST patch changes a deadline', '2027-03-09', async () => day(await rest('PATCH', id, { deadline: date('2027-03-09') })));
    await expect('REST patch with an empty deadline leaves it', '2027-03-09', async () => day(await rest('PATCH', id, { deadline: {} })));
    await expect('REST update without a deadline leaves it', '2027-03-09', async () => { const { deadline, ...t } = await rest('GET', id); return day(await rest('PUT', id, t)); });
    await mcp('update_task', { taskId: toMcp(id), scheduledDate: '2027-03-01', scheduledTime: '09:30:00', timeZone: TZ });
    await expect('a date set through MCP is not in REST', null, async () => (await rest('GET', id)).due || null);
    await rest('PATCH', id, { notes: 'x', deadline: date('2027-03-12') });
    await expect('a REST change of notes and deadline keeps date and time', ['2027-03-01', '09:30:00', '2027-03-12'], () => seen(id));
    await rest('PATCH', id, { due: '2027-03-02T00:00:00.000Z' });
    await expect('a REST date change drops the time, keeps the deadline', ['2027-03-02', null, '2027-03-12'], () => seen(id));
    await expect('REST update with an empty deadline clears it', null, async () => day(await rest('PUT', id, { ...await rest('GET', id), deadline: {} })));
    const rule = { interval: 1, dailySchedule: {} };
    const r = await mcp('create_task', { ...inList, title: MARK + ' repeat', scheduledDate: '2027-01-04', recurrenceRule: rule, timeZone: TZ });
    await expect('a repeating task has its date in REST', '2027-01-04', async () => (await rest('GET', toRest(r.id))).due?.slice(0, 10));
    await expect('REST refuses a deadline on a repeating task', /^refused: 400/, async () => day(await rest('PATCH', toRest(r.id), { deadline: date('2027-03-05') })));
    await expect('a series cannot end before its open occurrence', /^refused: .*must not be before scheduledDate/, async () => (await mcp('update_task', { taskId: r.id, updateSeries: true, recurrenceRule: { ...rule, endDate: '2027-01-03' } })).recurrenceRule.endDate);
    await expect('MCP refuses to delete a whole series', /^refused: .*ACTION_BLOCKED/, async () => { await mcp('delete_task', { taskId: r.id, deleteSeries: true }); return 'accepted'; });
  } finally {
    let left = await mine();
    for (let i = 0; i < 4 && left.length; i++) {
      for (const t of left) try {
        if (t.recurrenceRule && !(t.recurrenceRule.endDate <= t.scheduledDate)) { const { countLimit, ...rule } = t.recurrenceRule; await mcp('update_task', { taskId: t.id, updateSeries: true, recurrenceRule: { ...rule, endDate: t.scheduledDate } }); }
        await rest('DELETE', toRest(t.id));
      } catch (e) { console.log('  clean up: ' + e.message); }
      await new Promise(r => setTimeout(r, 1500));
      left = await mine();
    }
    if (left.length) { differ++; console.log(`  ✗ ${left.length} "${MARK}" tasks are left on "${LIST}": delete them by hand`); }
  }
  console.log(`${same} as recorded, ${differ} different`);
  return differ === 0;
}

async function main(arg) {
  if (arg === '--live') return live();
  const { revision, flat } = await published();
  if (arg === '--save') {
    fs.writeFileSync(FILE, JSON.stringify({ seen: new Date().toISOString().slice(0, 10), revision, items: record(flat) }, null, 1) + '\n');
    console.log(`recorded ${Object.keys(flat).length} items, Tasks API revision ${revision}`); return true;
  }
  const old = JSON.parse(fs.readFileSync(FILE, 'utf8')), diff = compare(old.items, flat);
  for (const d of diff) console.log(`${d.kind.padEnd(9)}${d.key}${d.text ? '\n         ' + d.text : ''}`);
  console.log(diff.length ? `${diff.length} differences since ${old.seen} (Tasks API revision ${old.revision}, now ${revision}). Log them in docs/GOOGLE-API-LOG.md, then run with --save.`
    : `No change since ${old.seen}: ${Object.keys(flat).length} items, Tasks API revision ${revision}.`);
  return !diff.length;
}
module.exports = { flatten, record, compare };
if (require.main === module) main(process.argv[2]).then(ok => { process.exitCode = ok ? 0 : 1; }, e => { console.error(e.message); process.exitCode = 2; });
