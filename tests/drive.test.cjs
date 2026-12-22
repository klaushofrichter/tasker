// app/google.js beyond tasks: Google Drive (Tasker's folder, attachments, backups), list deletion,
// reading one task, and the files the MCP server attaches to a task. gws is a stand-in that records
// each command and answers as gws does (JSON on stdout, one page per line with --page-all).
const E = require('../app/engine.js');
const { googleBackend, toRest } = require('../app/google.js');
const { check, eq } = require('./helpers.cjs');

/* gws: `answer(args)` gives stdout, or throws as gws does. */
function stub(answer, mcp = async () => ({})) {
  const runs = [];
  const gws = async args => { runs.push(args); return answer(args); };
  return { runs, G: googleBackend({ gws, mcp, tz: () => 'UTC', wait: async () => {} }) };
}
const opt = (args, k) => { const i = args.indexOf(k); return i < 0 ? undefined : args[i + 1]; };
const params = args => JSON.parse(opt(args, '--params') || '{}');

(async () => {
  console.log('google drive and more');

  // ---------- Tasker's folder
  { const { runs, G } = stub(args => args[2] === 'list' ? JSON.stringify({ files: [{ id: 'F1' }] }) : '{}');
    eq(await G.driveFolder('Tasker'), 'F1', 'driveFolder: a folder that exists is found, by name, in My Drive');
    const q = params(runs[0]).q;
    check(/name = 'Tasker'/.test(q) && /'root' in parents/.test(q) && /trashed = false/.test(q) && /folder/.test(q), 'the search: that name, a folder, in My Drive, not in the trash');
    eq(runs.length, 1, 'and nothing is made'); }
  { const { runs, G } = stub(args => args[2] === 'list' ? 'Using keyring backend: file\n' + JSON.stringify({ files: [] }) : JSON.stringify({ id: 'NEW', name: 'backups' }));
    eq(await G.driveFolder('backups', 'F1'), 'NEW', 'a missing folder is made (and a line gws writes before its JSON doesn\'t matter)');
    const made = JSON.parse(opt(runs[1], '--json'));
    check(runs[1].slice(0, 3).join(' ') === 'drive files create' && made.name === 'backups' && made.parents[0] === 'F1' && /folder/.test(made.mimeType), 'made in the parent folder, as a folder'); }
  { const { runs, G } = stub(() => JSON.stringify({ files: [{ id: 'Q' }] }));
    await G.driveFolder("Sam's \\ tasks");
    check(params(runs[0]).q.includes("name = 'Sam\\'s \\\\ tasks'"), 'a quote or backslash in the name is escaped in the search'); }

  // ---------- files in a folder
  { const { runs, G } = stub(() => [JSON.stringify({ files: [{ id: 'a', name: 'a.pdf' }], nextPageToken: 'x' }), JSON.stringify({ files: [{ id: 'b', name: 'b.png' }] }), JSON.stringify({})].join('\n'));
    eq((await G.files('F1')).map(f => f.id), ['a', 'b'], 'files: every page, as one list (a page without files is fine)');
    const q = params(runs[0]).q;
    check(runs[0].includes('--page-all') && /'F1' in parents/.test(q) && /trashed = false/.test(q) && /mimeType != /.test(q), 'only the files in that folder, not trashed, no subfolders'); }

  { const { runs, G } = stub(() => '{}');
    await G.lists(); await G.list('L1', true); await G.files('F1');
    check(runs.length === 3 && runs.every(r => +opt(r, '--page-limit') > 1000), 'lists, tasks and files: past the 10 pages gws stops at by itself');
    check(params(runs[1]).showAssigned === true, 'tasks assigned in Docs or Chat are asked for (Google leaves them out by itself)'); }

  // ---------- upload, download, trash
  { const { runs, G } = stub(() => JSON.stringify({ id: 'U1', name: 'scan.pdf' }));
    eq(await G.upload('/tmp/scan.pdf', 'scan.pdf', 'F1'), { id: 'U1', name: 'scan.pdf', url: 'https://drive.google.com/file/d/U1/view' }, 'upload: the file, its name and a link to open it');
    eq(runs[0], ['drive', '+upload', '/tmp/scan.pdf', '--parent', 'F1', '--name', 'scan.pdf'], 'into the folder, under the name given'); }
  { const { G } = stub(() => JSON.stringify({ id: 'U2' }));
    eq((await G.upload('/tmp/x', 'x.txt', 'F1')).name, 'x.txt', 'when Drive doesn\'t say the name, it is the one given'); }
  { const { G } = stub(() => 'error output, no JSON');
    let e = null; try { await G.upload('/tmp/x', 'x', 'F1'); } catch (x) { e = x; }
    check(/did not return the file/.test(e?.message), 'no file in the answer: an error, not a link to nothing'); }
  { const { runs, G } = stub(() => '');
    await G.download('D1', '/tmp/backup.json.gz');
    check(params(runs[0]).fileId === 'D1' && params(runs[0]).alt === 'media' && opt(runs[0], '-o') === '/tmp/backup.json.gz', 'download: the content, saved to the path');
    await G.trash('T1');
    check(runs[1].slice(0, 3).join(' ') === 'drive files update' && params(runs[1]).fileId === 'T1' && JSON.parse(opt(runs[1], '--json')).trashed === true, 'trash: to Drive\'s trash, not deleted'); }

  // ---------- lists
  { const { runs, G } = stub(() => '');
    await G.deleteList('L9');
    check(runs[0].slice(0, 3).join(' ') === 'tasks tasklists delete' && params(runs[0]).tasklist === 'L9', 'deleteList: that list'); }

  // ---------- one task, with what the MCP server adds
  const mid = 'task-1', rid = toRest(mid);
  const mcpTask = { id: mid, scheduledTime: '09:30:00', deadlineDate: '2027-01-20', timeZone: 'UTC',
    attachments: [{ driveAttachment: { fileUrl: 'https://drive.google.com/file/d/AA/view', mimeType: 'application/pdf' } }, { driveAttachment: { fileUrl: 'http://insecure.example/x' } }, {}] };
  { const { G } = stub(() => JSON.stringify({ id: rid, title: 'Read', due: '2027-01-10T00:00:00.000Z', deadline: { date: { year: 2027, month: 1, day: 20 } } }), async name => name === 'get_task' ? mcpTask : {});
    const t = await G.get('L1', rid);
    check(t.title === 'Read' && t.extra.time === '09:30' && t.deadline === '2027-01-20' && !('deadline' in t.extra) && t.extra.tz === 'UTC', 'get: REST\'s task and deadline, with the time from the MCP server');
    eq(t.extra.attachments, [{ url: 'https://drive.google.com/file/d/AA/view', type: 'application/pdf' }], 'attached files: their https links only');
    check(!('date' in t.extra), 'the MCP server\'s date is left out when REST has the due date'); }
  { const { G } = stub(() => JSON.stringify({ id: rid, title: 'Read' }), async () => { const e = new Error('offline'); e.unavailable = true; throw e; });
    const t = await G.get('L1', rid);
    check(t.title === 'Read' && t.extra === null, 'without the MCP server: the task, its extras not known (null)'); }
  { const { G } = stub(() => { throw new Error('404 Not Found'); });
    eq(await G.get('L1', rid), null, 'a task that is gone: null'); }
  { const { G } = stub(() => { throw new Error('500 backend'); });
    let e = null; try { await G.get('L1', rid); } catch (x) { e = x; }
    check(/500/.test(e?.message), 'another error is not taken for "gone"'); }

  // ---------- fields Google added that Tasker doesn't know
  eq(E.unknownFields([{ id: 1, title: 'a', listId: 'L', extra: {} }, { id: 2, sparkle: 1, zeta: 2 }, null, { sparkle: 3, alpha: 0 }], E.KNOWN.task), ['alpha', 'sparkle', 'zeta'], 'unknownFields: new field names, once each, sorted; Tasker\'s own listId and extra are not new');
  eq(E.unknownFields([{ deadline: {}, assignmentInfo: {} }], E.KNOWN.task), [], 'the fields Tasker knows about, deadline included, are not reported');
})().catch(e => { console.log('FATAL', e); process.exitCode = 1; });
