'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

process.env.TZ = 'Asia/Shanghai';
const source = fs.readFileSync(path.join(__dirname, '../static/js/app.js'), 'utf8');
const bootstrapStart = source.indexOf('\nsave();', source.indexOf('/* ================= 启动 ================= */'));
assert.ok(bootstrapStart > 0, 'Locate the browser bootstrap without executing network or UI setup.');

function createApp(iso = '2026-09-08T16:30:00Z') {
  let now = Date.parse(iso);
  const nodes = new Map();
  const defaultInputs = [];
  const windowEvents = {};
  const documentEvents = {};
  class ClockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const node = selector => {
    if (!nodes.has(selector)) nodes.set(selector, { textContent: '', innerHTML: '', dataset: {}, querySelectorAll() { return []; }, classList: { add() {}, remove() {}, toggle() {} } });
    return nodes.get(selector);
  };
  const context = vm.createContext({
    Date: ClockDate, console, setTimeout() {}, clearTimeout() {},
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    document: {
      visibilityState: 'visible', querySelector: node,
      querySelectorAll: selector => selector === '[data-today-default]' ? defaultInputs : [],
      addEventListener: (event, callback) => { documentEvents[event] = callback; },
    },
    window: { addEventListener: (event, callback) => { windowEvents[event] = callback; } },
    renders: 0,
  });
  vm.runInContext(source.slice(0, bootstrapStart), context);
  vm.runInContext('renderCards = () => { renders += 1; };', context);
  const run = expression => vm.runInContext(expression, context);
  const value = expression => JSON.parse(run(`JSON.stringify(${expression})`));
  return { context, node, defaultInputs, windowEvents, documentEvents, run, value, setTime: iso => { now = Date.parse(iso); } };
}

test('opening and restoring an old cloud view select the local day without changing record dates', () => {
  const app = createApp();
  assert.equal(app.run('localToday()'), '2026-09-09'); // UTC is still September 8.
  app.run(`restoreRemoteState({
    calendar: { year: 2026, month: 8, selected: '2026-08-06' },
    lists: { todo: [
      { id: 'old', text: '历史任务', date: '2026-08-06', done: true },
      { id: 'today', text: '今天任务', date: '2026-09-09', done: false }
    ] },
    jobs: [{ id: 'job-old', company: '公司', position: '岗位', date: '2026-08-01', status: '已投递' }],
    travelPlans: [], experimentProjects: []
  }); renderWidgetList('todo'); updateTodoHeading();`);
  assert.deepEqual(app.value('state.calendar'), { year: 2026, month: 9, selected: '2026-09-09' });
  assert.deepEqual(app.value('state.lists.todo.map(item => item.date)'), ['2026-08-06', '2026-09-09']);
  assert.equal(app.run('state.jobs[0].date'), '2026-08-01');
  assert.match(app.node('[data-list="todo"]').innerHTML, /今天任务/);
  assert.doesNotMatch(app.node('[data-list="todo"]').innerHTML, /历史任务/);
  assert.equal(app.node('[data-widget-title="todo"]').textContent, '待办事项 · 2026.9.9（今日）');
});

test('normal clock ticks preserve a manually selected historical day', () => {
  const app = createApp();
  app.run("state.calendar = { year: 2026, month: 8, selected: '2026-08-06' }; tickClock(); updateTodoHeading();");
  assert.equal(app.run('state.calendar.selected'), '2026-08-06');
  assert.equal(app.run('renders'), 0);
  assert.equal(app.node('[data-widget-title="todo"]').textContent, '待办事项 · 2026.8.6');
});

test('restoring travel and experiments does not replace ordinary tasks without linked IDs', () => {
  const app = createApp();
  app.run(`restoreRemoteState({
    lists: { todo: [{ text: '历史手动任务', date: '2026-08-06', done: false }] },
    travelPlans: [{ id: 'trip', destination: '旅行', startDate: '2026-09-15', endDate: '2026-09-15' }],
    experimentProjects: [{ id: 'project', name: '项目', experiments: [
      { id: 'experiment', name: '实验', startDate: '2026-09-20', endDate: '2026-09-20' }
    ] }]
  });`);
  assert.deepEqual(app.value('state.lists.todo[0]'), { text: '历史手动任务', date: '2026-08-06', done: false });
  assert.equal(app.run('state.lists.todo.length'), 3);
});

test('midnight advances the view and untouched defaults while preserving user edits and records', () => {
  const app = createApp('2026-12-31T15:59:00Z');
  const untouched = { value: '2026-12-31', dataset: { todayDefault: '2026-12-31' } };
  const edited = { value: '2027-02-03', dataset: { todayDefault: '2026-12-31' } };
  app.defaultInputs.push(untouched, edited);
  app.run("state.jobs = [{ date: '2026-08-01' }]; state.calendar.selected = '2026-08-06';");
  app.setTime('2026-12-31T16:01:00Z');
  app.run('tickClock();');
  assert.deepEqual(app.value('state.calendar'), { year: 2027, month: 1, selected: '2027-01-01' });
  assert.equal(untouched.value, '2027-01-01');
  assert.equal(edited.value, '2027-02-03');
  assert.equal(app.run('state.jobs[0].date'), '2026-08-01');
  assert.match(app.node('#today').textContent, /^2027年1月1日/);
  assert.equal(app.run('renders'), 1);
});

test('new-account and signed-out calendars use the current day after an overnight login', () => {
  const app = createApp();
  app.setTime('2026-09-09T16:30:00Z');
  assert.equal(app.value('createSignedOutState().calendar').selected, '2026-09-10');
  app.run('resetStateForNewUser();');
  assert.equal(app.run('state.calendar.selected'), '2026-09-10');
  assert.equal(app.run("state.lists.todo.find(item => item.text === DEFAULT_CHECKLISTS.todo[0].text).date"), '2026-09-10');
  assert.equal(app.run('state.jobs[0].date'), '2026-08-01');
});

test('new job, experiment, and travel date inputs start today even when browsing history', () => {
  const app = createApp();
  app.run("state.calendar.selected = '2026-08-06'; state.jobs = [{ company: '旧公司', date: '2026-08-01' }]; renderJobsBody();");
  let html = app.node('#modalBody').innerHTML;
  assert.match(html, /value="2026-09-09"[^>]*data-job-date/);
  assert.match(html, /value="2026-08-01"[^>]*data-job-field="date"/);
  assert.match(html, /type="datetime-local" data-job-interview-at/);
  app.run("state.experimentProjects = [{ id: 'project', name: '项目', experiments: [] }]; renderExperimentsBody();");
  html = app.node('#modalBody').innerHTML;
  assert.match(html, /value="2026-09-09"[^>]*data-experiment-start/);
  assert.match(html, /value="2026-09-09"[^>]*data-experiment-end/);
  app.run('renderTravelBody();');
  html = app.node('#modalBody').innerHTML;
  assert.match(html, /value="2026-09-09"[^>]*data-new-travel-start/);
  assert.match(html, /value="2026-09-09"[^>]*data-new-travel-end/);
});

test('BFCache re-entry resets today; same-day focus preserves history; overnight visibility refreshes', () => {
  const app = createApp();
  const lifecycleStart = source.indexOf("window.addEventListener('pagehide', flushRemoteSave);");
  const lifecycleEnd = source.indexOf("window.addEventListener('resize',", lifecycleStart);
  vm.runInContext(source.slice(lifecycleStart, lifecycleEnd), app.context);
  app.run("state.calendar = { year: 2026, month: 8, selected: '2026-08-06' };");
  app.windowEvents.focus();
  assert.equal(app.run('state.calendar.selected'), '2026-08-06');
  app.windowEvents.pageshow({ persisted: true });
  assert.equal(app.run('state.calendar.selected'), '2026-09-09');
  app.setTime('2026-09-09T16:30:00Z');
  app.documentEvents.visibilitychange();
  assert.equal(app.run('state.calendar.selected'), '2026-09-10');
});

test('blur from a reordered task writes back to its original record rather than its old index', () => {
  const app = createApp();
  app.run(`
    state.lists.todo = [
      { id: 'a', text: '任务甲', date: localToday() },
      { id: 'old', text: '历史任务', date: '2026-08-06' },
      { id: 'b', text: '任务乙', date: localToday() }
    ];
    const oldRow = { dataset: { i: '0' } };
    const oldText = { textContent: ' 修改后的任务甲 ', closest: () => oldRow };
    widgetItemRecords.set(oldRow, state.lists.todo[0]);
    reorderSelectedTodos(0, 2);
    commitWidgetItemText('todo', oldText);
  `);
  assert.deepEqual(app.value('state.lists.todo.map(item => [item.id, item.text])'), [
    ['b', '任务乙'], ['old', '历史任务'], ['a', '修改后的任务甲'],
  ]);
  assert.equal(app.run('oldText.textContent'), '修改后的任务甲');
});

test('blur from a deleted task or previous account cannot modify the remaining list', () => {
  const app = createApp();
  app.run(`
    const removedTask = { text: '旧任务', date: localToday() };
    const removedRow = { dataset: { i: '0' } };
    widgetItemRecords.set(removedRow, removedTask);
    state.lists.todo = [{ text: '保留任务', date: localToday() }];
    commitWidgetItemText('todo', { textContent: '过期编辑', closest: () => removedRow });
    commitWidgetItemText('todo', { textContent: '尚未新增', closest: () => ({}) });
  `);
  assert.equal(app.run('state.lists.todo[0].text'), '保留任务');
});
