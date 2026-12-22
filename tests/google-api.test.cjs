// The comparison in scripts/google-api.cjs, offline, and that its record has what Tasker uses.
const assert = require('assert');
const { flatten, record, compare } = require('../scripts/google-api.cjs');
const { items } = require('./google-api.json');
const make = () => [
  { resources: { tasks: { methods: { list: { description: 'Lists.', httpMethod: 'GET', path: 'x', parameters: { showHidden: { type: 'boolean', description: 'Hidden.' } } } } } }, schemas: { Task: { properties: { due: { type: 'string', description: 'A date.' } } } } },
  [{ name: 'update_task', description: 'Updates.', inputSchema: { required: ['taskId'], properties: { taskId: { type: 'string' }, title: { type: 'string', description: 'Title.' } }, $defs: { Rule: { properties: { endDate: { type: 'string', description: 'End.' } } } } } }],
];
const diff = change => { const old = record(flatten(...make())), now = make(); change(...now); return compare(old, flatten(...now)).map(d => d.kind + ' ' + d.key); };
const T = (name, f) => { f(); console.log('  ✓ ' + name); };
T('no change: nothing reported', () => assert.deepEqual(diff(() => {}), []));
T('the order of the fields does not matter', () => assert.deepEqual(diff((r, t) => { t[0].inputSchema.properties = Object.fromEntries(Object.entries(t[0].inputSchema.properties).reverse()); }), []));
T('a new field', () => assert.deepEqual(diff(r => { r.schemas.Task.properties.deadline = { $ref: 'Deadline' }; }), ['added REST Task.deadline']));
T('a parameter taken away', () => assert.deepEqual(diff(r => { delete r.resources.tasks.methods.list.parameters.showHidden; }), ['removed REST tasks.list(showHidden)']));
T('a type changed', () => assert.deepEqual(diff(r => { r.schemas.Task.properties.due.type = 'object'; }), ['changed REST Task.due']));
T('a field now required', () => assert.deepEqual(diff((r, t) => { t[0].inputSchema.required.push('title'); }), ['changed MCP update_task.title']));
T('a rule added to a text', () => assert.deepEqual(diff((r, t) => { t[0].inputSchema.$defs.Rule.properties.endDate.description += ' Not before scheduledDate.'; }), ['reworded MCP type Rule.endDate']));
T('the record has every tool and field Tasker uses', () => {
  for (const k of ['MCP list_tasks.filter', 'MCP get_task.taskId', 'MCP create_task.recurrenceRule', 'MCP update_task.updateSeries', 'MCP complete_task.taskId', 'MCP type RecurrenceRule.endDate', 'REST Task.deadline', 'REST tasks.list(showAssigned)', 'REST tasks.move(destinationTasklist)']) assert(items[k], k);
});
console.log('all Google API checks passed');
