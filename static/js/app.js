'use strict';

/* ================= 工具 ================= */
const $  = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

const store = {
  get(key, def) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : def; }
    catch (e) { return def; }
  },
  set(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); }
    catch (e) { console.warn('保存失败(可能存储已满):', e); }
  },
};

/* ================= 配置 ================= */
const EMOJIS = ['🎯','📚','🚀','💪','💼','💰','🏠','🎨','🧘','🎸','🍳','🐶','🌱','🏆','🧠','✈️','🏝️','⛰️','🏔️','🌊','🏯','🎿','🚗','🏙️','🌋','🏜️','📷','🎬','🧪','🔧','📊','🎓','❤️','☀️','🌙','⭐','🌈','🎲','🍀','🔥'];
function localToday(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function todayCalendar(now = new Date()) {
  return { year: now.getFullYear(), month: now.getMonth() + 1, selected: localToday(now) };
}

const PLAN_TODAY = localToday();
let displayedToday = PLAN_TODAY;
const INTERVIEW_STATUSES = ['一面', '二面', '三面', '四面', 'HR面'];
const WRITTEN_TEST_STATUS = '笔试';
const JOB_STATUSES = ['已投递', WRITTEN_TEST_STATUS, ...INTERVIEW_STATUSES, '未投递', 'Offer', '拒绝'];

const MODULES = [
  { id: 'annual',  icon: '🚩', title: '2026 年计划表', desc: '年度目标与进度', wide: false, type: 'annual' },
  { id: 'calendar',icon: '▦',  title: '2026年8月', desc: '月度安排', wide: false, type: 'calendar' },
  { id: 'jobs',    icon: '💼', title: '简历投递情况', desc: '求职进展', wide: true, type: 'jobs' },
  { id: 'experiments', icon: '⚗', title: '实验进度', desc: '科研项目管理', wide: true, type: 'experiments' },
];

const DEFAULT_TITLES = {
  annual: '2026 年计划表', calendar: '2026年8月', jobs: '简历投递情况', experiments: '实验进度',
  site: '效率计划表', todo: '待办事项 · 2026年8月6日（今日）', travel: '旅行计划',
};

const DEFAULT_CHECKLISTS = {
  todo: [
    { text: '阅读论文（XXXX）并做笔记', time: '09:00', level: '高', date: PLAN_TODAY, done: false },
    { text: '完成实验数据分析', time: '11:00', level: '高', date: PLAN_TODAY, done: false },
    { text: '和导师讨论实验方案', time: '14:00', level: '中', date: PLAN_TODAY, done: false },
    { text: '运动30分钟', time: '19:00', level: '低', date: PLAN_TODAY, done: false },
    { text: '学习英语1小时', time: '20:30', level: '低', date: PLAN_TODAY, done: false },
  ],
};

const DEFAULT_ANNUAL = {
  target: '2026 年,成为更好的自己。找到热爱的事业,走遍想去的地方,照顾好家人和自己。',
  goals: [
    { icon: '💼', title: '求职', target: '拿到理想 Offer', progress: 60, color: 'rose' },
    { icon: '⚗', title: '科研', target: '发表高质量论文', progress: 45, color: 'violet' },
    { icon: '💬', title: '语言', target: '提升英语水平', progress: 70, color: 'green' },
    { icon: '♡', title: '健康', target: '规律作息，保持运动', progress: 80, color: 'orange' },
  ],
  months: {
    1: '新年计划启动', 2: '春节回家', 6: '年中复盘', 8: '制定秋季旅行',
  },
};

const DEFAULT_TRAVEL_PLANS = [
  {
    id: 'dali-trip', destination: '云南・大理', startDate: '2026-09-10', endDate: '2026-09-16', companions: '2 人（我和朋友）', budget: '4000 / 人',
    checklist: [{ text: '预订机票', done: true }, { text: '预订酒店', done: true }, { text: '准备行李', done: false }, { text: '购买旅游保险', done: false }, { text: '查天气', done: false }],
    itinerary: [{ day: 'Day 1', place: '大理古城', detail: '抵达大理，入住古城民宿，逛古城' }, { day: 'Day 2', place: '洱海骑行', detail: '环洱海骑行，打卡网红 S 湾' }, { day: 'Day 3', place: '双廊古镇', detail: '双廊古镇游览，海边发呆' }, { day: 'Day 4', place: '喜洲古镇', detail: '喜洲古镇，体验白族文化' }],
    notes: '带好防晒用品和驱蚊水\n尝试当地特色美食',
  },
];

const DEFAULT_JOBS = [
  { company: '字节跳动', position: '算法工程师', date: '2026-08-01', status: '已投递' },
  { company: '阿里巴巴', position: '算法工程师', date: '2026-07-29', status: '已投递' },
  { company: '腾讯', position: '客户端开发', date: '2026-07-27', status: '一面' },
  { company: '华为', position: 'AI算法工程师', date: '2026-07-25', status: '未投递' },
  { company: '美团', position: '算法工程师', date: '2026-07-24', status: '已投递' },
  { company: '商汤科技', position: '研究算法工程师', date: '2026-07-23', status: '未投递' },
];

const DEFAULT_EXPERIMENTS = [
  { name: '实验1：模型训练对比', time: '7.20 - 8.10', plan: '完成baseline模型训练\n对比不同超参数效果', progress: 70, note: '已完成3组实验' },
  { name: '实验2：数据增强', time: '7.25 - 8.15', plan: '实现并测试多种数据增强方法', progress: 50, note: '正在测试Mixup' },
  { name: '实验3：消融实验', time: '8.01 - 8.20', plan: '分析各模块对性能的影响', progress: 20, note: '已完成部分实验' },
  { name: '实验4：模型部署', time: '8.10 - 8.25', plan: '完成模型量化和部署', progress: 0, note: '未开始' },
];

const DEFAULT_EXPERIMENT_PROJECTS = [
  { id: 'unimatch', name: 'Unimatch 项目', experiments: DEFAULT_EXPERIMENTS.map(experiment => ({ ...experiment })) },
];

/* 背景预设(渐变 + 纹理,均可离线显示) */
const BG_PRESETS = [
  { name: '晨曦', css: 'linear-gradient(135deg, #f6d365 0%, #fda085 100%)' },
  { name: '暮色', css: 'linear-gradient(135deg, #2b5876 0%, #4e4376 100%)' },
  { name: '森林', css: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)' },
  { name: '深海', css: 'linear-gradient(135deg, #2193b0 0%, #6dd5ed 100%)' },
  { name: '晚霞', css: 'linear-gradient(135deg, #ee9ca7 0%, #ffdde1 100%)' },
  { name: '极光', css: 'linear-gradient(135deg, #0f2027 0%, #2c5364 100%)' },
  { name: '夏日', css: 'linear-gradient(135deg, #f7971e 0%, #ffd200 100%)' },
  { name: '星空', css: 'radial-gradient(ellipse at top, #1b2735 0%, #090a0f 80%)' },
];
const DEFAULT_BG = 'linear-gradient(180deg, #aaa6b8 0%, #d8cdd3 42%, #f1d9cf 58%, #8d9aa7 100%)';

/* ================= 状态 ================= */
let activeModule = null;   // 当前放大的模块
let iconTarget = null;     // 正在改图标的模块
let draggedAnnualGoalIndex = null;
let travelModalMode = 'manager';
let remoteReady = false;
let remoteSaveTimer = null;
let remoteSaveInFlight = null;
let remoteSaveQueued = false;
let remoteVersion = 0;
let remoteSyncConflict = false;
let syncStatusTimer = null;
let authInfo = { authenticated: false, authEnabled: false, user: null };
let linkedTodoIdSeed = 0;
let backgroundImageUrl = null;
let legacyBackgroundImage = null;
let photoCropState = null;
let photoDragState = null;
let jobsExportAnchor = null;
let jobsExportBusy = false;

/* ================= 持久化数据读写 ================= */
function cloneDefault(value) {
  return JSON.parse(JSON.stringify(value));
}

const LOCAL_STATE_KEYS = ['titles', 'icons', 'bg', 'bgImage', 'bgOpacity', 'moduleOpacity', 'dashboardLayout', 'railPhoto', 'annual', 'calendar', 'lists', 'trips', 'travelPlans', 'activeTravelId', 'jobs', 'experiments', 'experimentProjects'].map(key => `plan.${key}`);

function createSignedOutState() {
  return {
    titles: { ...DEFAULT_TITLES }, icons: {}, bg: { type: 'preset', css: DEFAULT_BG }, bgImage: null,
    bgOpacity: 1, moduleOpacity: .68, railPhoto: null, dashboardLayout: {},
    annual: { target: '', goals: [], months: {} },
    calendar: todayCalendar(),
    lists: { todo: [] }, trips: [], travelPlans: [], activeTravelId: null,
    jobs: [], experiments: [], experimentProjects: [],
  };
}

const state = createSignedOutState();

function clearLocalStateCache() {
  try { LOCAL_STATE_KEYS.forEach(key => localStorage.removeItem(key)); }
  catch (error) { console.warn('清理本机缓存失败：', error); }
}

function resetStateForSignedOutUser() {
  backgroundImageUrl = null;
  legacyBackgroundImage = null;
  Object.assign(state, createSignedOutState());
}

function resetStateForNewUser() {
  backgroundImageUrl = null;
  legacyBackgroundImage = null;
  Object.assign(state, {
    titles: { ...DEFAULT_TITLES },
    icons: {},
    bg: { type: 'preset', css: DEFAULT_BG },
    bgImage: null,
    bgOpacity: 1,
    moduleOpacity: .68,
    dashboardLayout: {},
    railPhoto: null,
    annual: cloneDefault(DEFAULT_ANNUAL),
    calendar: todayCalendar(),
    lists: { todo: DEFAULT_CHECKLISTS.todo.map(item => ({ ...item, date: localToday() })) },
    // 保留 trips 字段仅用于兼容旧云端存档；新旅行统一使用 travelPlans。
    trips: [],
    travelPlans: cloneDefault(DEFAULT_TRAVEL_PLANS),
    activeTravelId: DEFAULT_TRAVEL_PLANS[0].id,
    jobs: cloneDefault(DEFAULT_JOBS),
    // 保留 experiments 字段仅用于兼容旧云端存档；新实验统一归属 experimentProjects。
    experiments: [],
    experimentProjects: cloneDefault(DEFAULT_EXPERIMENT_PROJECTS),
  });
  state.travelPlans.forEach(syncTravelTodos);
  state.experimentProjects.forEach(project => project.experiments.forEach(experiment => syncExperimentTodos(project, experiment)));
}

function renderCurrentState() {
  applyBg();
  renderCards();
  renderWidgetList('todo');
  renderTravelCard();
  renderRailPhoto();
  updateTodoHeading();
}

// 将旧版通用模板的默认标题迁移到参考 UI，不覆盖用户后来自己改过的标题。
if (state.titles.site === '2026 计划') state.titles.site = DEFAULT_TITLES.site;
if (state.titles.annual === '2026 年度计划表') state.titles.annual = DEFAULT_TITLES.annual;
if (state.titles.todo === '今日待办' || state.titles.todo === '待办事项') state.titles.todo = DEFAULT_TITLES.todo;
if (state.bg && state.bg.css === BG_PRESETS[0].css) state.bg = { type: 'preset', css: DEFAULT_BG };
if (!Number.isFinite(Number(state.bgOpacity))) state.bgOpacity = 1;
if (!Number.isFinite(Number(state.moduleOpacity))) state.moduleOpacity = .68;
if (!Array.isArray(state.annual.goals)) state.annual.goals = DEFAULT_ANNUAL.goals.map(goal => ({ ...goal }));
['todo'].forEach(key => (state.lists[key] || []).forEach(item => { if (!item.date) item.date = PLAN_TODAY; }));
if (!Array.isArray(state.jobs)) state.jobs = DEFAULT_JOBS.map(job => ({ ...job }));
state.jobs.forEach(job => { if (!job.position && job.role) job.position = job.role; });
state.jobs.forEach(job => { if (job.status === '面试中') job.status = '一面'; });
if (!Array.isArray(state.experiments)) state.experiments = [];
if (!Array.isArray(state.experimentProjects)) {
  // 示例只在 resetStateForNewUser() 的首次初始化中创建；旧数据缺少项目列表时不再自动补回示例。
  state.experimentProjects = [];
}
if (!Array.isArray(state.travelPlans)) state.travelPlans = [];
if (!state.travelPlans.some(plan => plan.id === state.activeTravelId)) state.activeTravelId = state.travelPlans[0]?.id || null;
state.travelPlans.forEach(syncTravelTodos);
state.experimentProjects.forEach(project => {
  if (!project.id) project.id = `project-${Math.random().toString(36).slice(2, 8)}`;
  if (!project.name) project.name = '未命名项目';
  if (!Array.isArray(project.experiments)) project.experiments = [];
});
ensureLinkedTodoOwners();
state.calendar = todayCalendar();
state.experimentProjects.forEach(project => project.experiments.forEach(experiment => {
  if (!experiment.startDate) {
    const [startDate, endDate] = parseExperimentDates(experiment.time);
    if (startDate) { experiment.startDate = startDate; experiment.endDate = endDate || startDate; }
  }
  syncExperimentTodos(project, experiment);
}));

function save() {
  store.set('plan.titles', state.titles);
  store.set('plan.icons', state.icons);
  store.set('plan.bg', state.bg);
  // 背景图已独立存入私有 Storage，不再把 base64 塞入浏览器或计划 JSON。
  store.set('plan.bgImage', null);
  store.set('plan.bgOpacity', state.bgOpacity);
  store.set('plan.moduleOpacity', state.moduleOpacity);
  store.set('plan.dashboardLayout', state.dashboardLayout);
  store.set('plan.annual', state.annual);
  store.set('plan.calendar', state.calendar);
  store.set('plan.lists', state.lists);
  store.set('plan.trips', state.trips);
  store.set('plan.travelPlans', state.travelPlans);
  store.set('plan.activeTravelId', state.activeTravelId);
  store.set('plan.jobs', state.jobs);
  store.set('plan.experiments', state.experiments);
  store.set('plan.experimentProjects', state.experimentProjects);
  if (remoteReady && !remoteSyncConflict) {
    setSyncStatus('saving', '正在保存…');
    queueRemoteSave();
  }
}

function stateSnapshot() {
  return {
    titles: state.titles, icons: state.icons, bg: state.bg, bgImage: null,
    bgOpacity: state.bgOpacity, moduleOpacity: state.moduleOpacity, dashboardLayout: state.dashboardLayout,
    annual: state.annual, calendar: state.calendar, lists: state.lists, trips: state.trips,
    travelPlans: state.travelPlans, activeTravelId: state.activeTravelId, jobs: state.jobs,
    experiments: state.experiments, experimentProjects: state.experimentProjects,
  };
}

function queueRemoteSave() {
  if (remoteSyncConflict) return;
  clearTimeout(remoteSaveTimer);
  remoteSaveTimer = setTimeout(() => {
    remoteSaveTimer = null;
    saveRemoteState();
  }, 180);
}

function setSyncStatus(type, text, action = '') {
  const element = $('#syncStatus');
  if (!element) return;
  clearTimeout(syncStatusTimer);
  element.hidden = false;
  element.className = `sync-status ${type}`;
  element.textContent = text;
  element.dataset.action = action;
  if (type === 'saved') {
    syncStatusTimer = setTimeout(() => { element.hidden = true; }, 1800);
  }
}

async function saveRemoteState(keepalive = false) {
  if (!remoteReady || remoteSyncConflict) return { ok: false, conflict: remoteSyncConflict };
  if (remoteSaveInFlight) {
    remoteSaveQueued = true;
    return remoteSaveInFlight;
  }
  const snapshot = stateSnapshot();
  const version = remoteVersion;
  setSyncStatus('saving', '正在保存…');
  remoteSaveInFlight = (async () => {
    try {
      const response = await fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: snapshot, version }),
        cache: 'no-store',
        keepalive,
      });
      const payload = await response.json().catch(() => null);
      if (response.status === 409 && payload?.code === 'state_conflict') {
        remoteSyncConflict = true;
        setSyncStatus('conflict', '其他设备已修改 · 点击重新加载', 'reload');
        return { ok: false, conflict: true };
      }
      if (!response.ok) throw new Error(payload?.error || `服务端保存失败（${response.status}）`);
      if (Number.isInteger(payload?.version)) remoteVersion = payload.version;
      setSyncStatus('saved', '已保存');
      return { ok: true };
    } catch (error) {
      console.warn('服务端保存失败，已保留浏览器本地备份。', error);
      setSyncStatus('error', '保存失败 · 点击重试', 'retry');
      return { ok: false, error };
    } finally {
      remoteSaveInFlight = null;
      if (remoteSaveQueued && !remoteSyncConflict) {
        remoteSaveQueued = false;
        queueRemoteSave();
      }
    }
  })();
  return remoteSaveInFlight;
}

function flushRemoteSave() {
  if (!remoteReady) return;
  if (remoteSaveTimer) {
    clearTimeout(remoteSaveTimer);
    remoteSaveTimer = null;
  }
  saveRemoteState(true);
}

async function saveImmediately(failureMessage) {
  save();
  if (!remoteReady) return true;
  clearTimeout(remoteSaveTimer);
  remoteSaveTimer = null;
  const result = await saveRemoteState();
  if (!result.ok && failureMessage && !result.conflict) alert(failureMessage);
  return result.ok;
}

function restoreRemoteState(data) {
  state.dashboardLayout = {};
  backgroundImageUrl = null;
  legacyBackgroundImage = typeof data.bgImage === 'string' && data.bgImage.startsWith('data:image/') ? data.bgImage : null;
  const fields = Object.keys(stateSnapshot());
  fields.forEach(key => {
    if (Object.prototype.hasOwnProperty.call(data, key)) state[key] = data[key];
  });
  if (!state.titles || typeof state.titles !== 'object') state.titles = { ...DEFAULT_TITLES };
  if (!state.icons || typeof state.icons !== 'object') state.icons = {};
  // 日历选中日期只是本次浏览的视图；登录或重新进入时始终显示本地当天。
  state.calendar = todayCalendar();
  if (!state.lists || typeof state.lists !== 'object') state.lists = { ...DEFAULT_CHECKLISTS };
  if (!state.annual || typeof state.annual !== 'object') state.annual = { ...DEFAULT_ANNUAL };
  // 旧版本把背景 base64 写进 data；读到后仅作为一次性迁移源，绝不再写回数据库。
  state.bgImage = null;
  if (!Array.isArray(state.travelPlans)) state.travelPlans = [];
  if (!state.travelPlans.some(plan => plan.id === state.activeTravelId)) state.activeTravelId = state.travelPlans[0]?.id || null;
  if (!Array.isArray(state.experimentProjects)) state.experimentProjects = [];
  ensureLinkedTodoOwners();
  state.travelPlans.forEach(syncTravelTodos);
  state.experimentProjects.forEach(project => (project.experiments || []).forEach(experiment => syncExperimentTodos(project, experiment)));
}

async function loadRemoteState() {
  const canLoad = await ensureAuthenticated();
  if (!canLoad) return;
  remoteReady = false;
  remoteSyncConflict = false;
  remoteVersion = 0;
  let initialStateCreated = false;
  let legacyBackgroundMigrated = false;
  try {
    const response = await fetch('/api/state', { cache: 'no-store' });
    const payload = response.ok ? await response.json() : null;
    if (!response.ok) throw new Error(payload?.error || '读取存档失败');
    const data = payload && typeof payload.data === 'object' ? payload.data : payload;
    remoteVersion = Number.isInteger(payload?.version) ? payload.version : 0;
    if (data && Object.keys(data).length) {
      restoreRemoteState(data);
      renderCurrentState();
      await loadRailPhoto();
      legacyBackgroundMigrated = await loadUserBackground();
    } else if (authInfo.authEnabled) {
      // 新用户绝不继承同一台设备上另一位用户的 localStorage 备份。
      resetStateForNewUser();
      renderCurrentState();
      await loadRailPhoto();
      await loadUserBackground();
      initialStateCreated = true;
    }
  } catch (error) {
    console.warn('未连接到服务端存档。', error);
    setSyncStatus('error', '无法读取云端数据 · 点击重试', 'reload');
  } finally {
    remoteReady = true;
    // 示例数据只在账号第一次没有云端存档时创建，并立即写入云端；
    // 之后重新登录会始终读取自己的已保存数据。
    if (initialStateCreated || legacyBackgroundMigrated) await saveRemoteState();
  }
}

function showAuthOverlay(message = '') {
  const overlay = $('#authOverlay');
  $('#authError').textContent = message;
  overlay.classList.add('open');
  overlay.setAttribute('aria-hidden', 'false');
  if (!$('#authResetActions').hidden) return;
  setTimeout(() => $('#authEmail').focus(), 0);
}

function hideAuthOverlay() {
  const overlay = $('#authOverlay');
  overlay.classList.remove('open');
  overlay.setAttribute('aria-hidden', 'true');
  $('#authError').textContent = '';
}

function showPasswordReset(message = '') {
  $('#authMainActions').hidden = true;
  $('#authResetActions').hidden = false;
  $('#authEmail').hidden = true;
  $('#authPassword').hidden = true;
  $('#authEmail').required = false;
  $('#authPassword').required = false;
  showAuthOverlay(message);
  setTimeout(() => $('#authNewPassword').focus(), 0);
}

function returnToLogin(message = '') {
  $('#authMainActions').hidden = false;
  $('#authResetActions').hidden = true;
  $('#authEmail').hidden = false;
  $('#authPassword').hidden = false;
  $('#authEmail').required = true;
  $('#authPassword').required = true;
  $('#authNewPassword').value = '';
  showAuthOverlay(message);
}

async function sendEmailAuthAction(endpoint, defaultMessage) {
  const email = $('#authEmail').value.trim();
  if (!email || !$('#authEmail').checkValidity()) {
    $('#authEmail').reportValidity();
    return;
  }
  const buttons = [$('#authForgot'), $('#authResend')];
  buttons.forEach(button => { button.disabled = true; });
  $('#authError').textContent = '';
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || '邮件发送失败');
    $('#authError').textContent = data?.message || defaultMessage;
    $('#authError').classList.add('auth-success');
  } catch (error) {
    $('#authError').classList.remove('auth-success');
    $('#authError').textContent = error.message || '操作失败，请稍后重试。';
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}

async function activateRecoveryFromUrl() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  if (params.get('type') !== 'recovery') return false;
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  history.replaceState(null, document.title, `${window.location.pathname}${window.location.search}`);
  if (!accessToken || !refreshToken) {
    returnToLogin('重设链接无效或已过期，请重新申请。');
    return true;
  }
  showPasswordReset('正在验证重设链接…');
  try {
    const response = await fetch('/api/auth/recovery-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: Number(params.get('expires_in')) || 3600,
      }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || '重设链接无效');
    authInfo = { authenticated: true, authEnabled: true, user: data.user || null };
    updateAccountButton(authInfo);
    $('#authError').textContent = '请设置新的登录密码。';
    $('#authError').classList.add('auth-success');
  } catch (error) {
    returnToLogin(error.message || '重设链接无效或已过期，请重新申请。');
  }
  return true;
}

async function logoutCurrentUser(message = '已退出登录。') {
  try {
    await fetch('/api/auth/logout', { method: 'POST', cache: 'no-store' });
  } finally {
    remoteReady = false;
    remoteSyncConflict = false;
    clearTimeout(remoteSaveTimer);
    remoteSaveTimer = null;
    clearLocalStateCache();
    resetStateForSignedOutUser();
    renderCurrentState();
    authInfo = { authenticated: false, authEnabled: true, user: null };
    updateAccountButton(authInfo);
    $('#accountOverlay').classList.remove('open');
    returnToLogin(message);
  }
}

function updateAccountButton(info) {
  const button = $('#accountButton');
  if (!button) return;
  if (!info.authEnabled) {
    button.textContent = 'Z';
    button.title = '本地开发模式';
    return;
  }
  const email = info.user?.email || '';
  button.textContent = email ? email.slice(0, 1).toUpperCase() : '○';
  button.title = email ? `${email}（点击退出登录）` : '账户';
}

async function ensureAuthenticated() {
  try {
    const response = await fetch('/api/auth/status', { cache: 'no-store' });
    const info = await response.json();
    authInfo = info || authInfo;
    updateAccountButton(authInfo);
    if (response.ok && info.authenticated) {
      hideAuthOverlay();
      return true;
    }
    showAuthOverlay(info.configurationError || '请登录或创建账号。');
  } catch (error) {
    showAuthOverlay('无法连接服务，请稍后重试。');
  }
  return false;
}

/* ================= 背景 ================= */
function applyBg() {
  const el = $('#bgLayer');
  const b = state.bg;
  const image = backgroundImageUrl;
  el.style.opacity = state.bgOpacity;
  document.documentElement.style.setProperty('--module-alpha', state.moduleOpacity);
  if (image) {
    el.style.backgroundImage = `url(${image})`;
  } else if (b.type === 'color') {
    el.style.backgroundImage = 'none';
    el.style.backgroundColor = b.color;
  } else {
    el.style.backgroundImage = b.css;
  }
}

async function loadUserBackground() {
  backgroundImageUrl = null;
  if (state.bg?.type !== 'image') {
    applyBg();
    return false;
  }
  try {
    // 兼容旧版小于 2.5MB 的 base64 背景：首次读取时迁移到私有 Storage。
    if (legacyBackgroundImage) {
      const blob = await (await fetch(legacyBackgroundImage)).blob();
      const response = await fetch('/api/background', {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        body: await compressBackgroundBlob(blob),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || '旧背景迁移失败');
      legacyBackgroundImage = null;
      backgroundImageUrl = `/api/background?v=${Date.now()}`;
      applyBg();
      return true;
    }
    const response = await fetch('/api/background', { method: 'HEAD', cache: 'no-store' });
    if (response.ok) backgroundImageUrl = `/api/background?v=${Date.now()}`;
    else if (response.status === 404) state.bg = { type: 'preset', css: DEFAULT_BG };
    else throw new Error(`背景读取失败（${response.status}）`);
  } catch (error) {
    console.warn('读取云端背景失败：', error);
    state.bg = { type: 'preset', css: DEFAULT_BG };
  }
  applyBg();
  return false;
}

async function removeStoredBackground() {
  backgroundImageUrl = null;
  legacyBackgroundImage = null;
  if (!authInfo.authenticated && authInfo.authEnabled) return;
  try {
    const response = await fetch('/api/background', { method: 'DELETE', cache: 'no-store' });
    if (!response.ok && response.status !== 404) {
      const payload = await response.json().catch(() => null);
      throw new Error(payload?.error || '删除旧背景失败');
    }
  } catch (error) {
    console.warn('删除云端背景失败：', error);
  }
}

function canvasToJpegBlob(canvas, quality = .86) {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
}

async function compressBackgroundBlob(file) {
  const image = new Image();
  const objectUrl = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('无法读取这张背景图'));
      image.src = objectUrl;
    });
    const maxSide = 1920;
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    let output = await canvasToJpegBlob(canvas, .86);
    let quality = .78;
    while (output && output.size > 1_650_000 && quality >= .44) {
      output = await canvasToJpegBlob(canvas, quality);
      quality -= .1;
    }
    if (!output) throw new Error('背景图片处理失败');
    return output;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function renderYearCountdown() {
  const now = new Date();
  const nextYear = new Date(now.getFullYear() + 1, 0, 1);
  const days = Math.max(0, Math.ceil((nextYear - now) / 86400000));
  const value = $('#yearCountdown');
  if (value) value.textContent = days;
  const date = $('#countdownDate');
  if (date) date.textContent = `${nextYear.getFullYear()} 年 1 月 1 日`;
  const heading = $('.countdown-card h3');
  if (heading) heading.textContent = `距离 ${nextYear.getFullYear()} 年`;
}

function renderRailPhoto() {
  const image = $('#railPhotoImage');
  const placeholder = $('#railPhotoPlaceholder');
  const action = $('#railPhotoAction');
  if (!image || !placeholder) return;
  const hasPhoto = Boolean(state.railPhoto);
  image.hidden = !hasPhoto;
  placeholder.hidden = hasPhoto;
  if (action) action.hidden = !hasPhoto;
  if (hasPhoto) image.src = state.railPhoto;
}

function clearLegacyRailPhotoCache() {
  // 旧版曾把示例图/base64 暂存在浏览器；照片现在只以云端对象为准。
  try { localStorage.removeItem('plan.railPhoto'); }
  catch (error) { console.warn('清理旧照片缓存失败：', error); }
}

async function loadRailPhoto() {
  // 先清空任何旧版浏览器缓存，避免刷新时把示例图误当作用户照片。
  state.railPhoto = null;
  clearLegacyRailPhotoCache();
  renderRailPhoto();
  try {
    const response = await fetch('/api/photo', { method: 'HEAD', cache: 'no-store' });
    if (response.ok) state.railPhoto = `/api/photo?v=${Date.now()}`;
    else if (response.status === 404) state.railPhoto = null;
    else throw new Error(`照片读取失败（${response.status}）`);
    renderRailPhoto();
  } catch (error) {
    console.warn('读取云端照片失败：', error);
    state.railPhoto = null;
    renderRailPhoto();
  }
}

function clampPhotoCrop() {
  if (!photoCropState) return;
  const stage = $('#photoCropStage');
  const { width, height } = stage.getBoundingClientRect();
  const renderedWidth = photoCropState.image.naturalWidth * photoCropState.scale;
  const renderedHeight = photoCropState.image.naturalHeight * photoCropState.scale;
  photoCropState.x = Math.min(0, Math.max(width - renderedWidth, photoCropState.x));
  photoCropState.y = Math.min(0, Math.max(height - renderedHeight, photoCropState.y));
}

function renderPhotoCropPreview() {
  if (!photoCropState) return;
  const image = $('#photoCropImage');
  clampPhotoCrop();
  image.style.width = `${photoCropState.image.naturalWidth * photoCropState.scale}px`;
  image.style.height = `${photoCropState.image.naturalHeight * photoCropState.scale}px`;
  image.style.transform = `translate(${photoCropState.x}px, ${photoCropState.y}px)`;
  const percent = Math.round((photoCropState.scale / photoCropState.minScale) * 100);
  $('#photoCropZoom').value = Math.min(300, Math.max(100, percent));
  $('#photoCropZoomValue').textContent = `${Math.min(300, Math.max(100, percent))}%`;
}

function disposePhotoCropper() {
  if (photoCropState?.objectUrl) URL.revokeObjectURL(photoCropState.objectUrl);
  photoCropState = null;
  photoDragState = null;
  $('#photoCropImage').removeAttribute('src');
}

function closePhotoCropper() {
  $('#photoCropOverlay').classList.remove('open');
  disposePhotoCropper();
}

async function openPhotoCropper(file) {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件');
  disposePhotoCropper();
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('无法读取这张图片'));
      image.src = objectUrl;
    });
    $('#photoCropOverlay').classList.add('open');
    await new Promise(resolve => requestAnimationFrame(resolve));
    const stage = $('#photoCropStage');
    const { width, height } = stage.getBoundingClientRect();
    const minScale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    photoCropState = {
      image,
      objectUrl,
      minScale,
      scale: minScale,
      x: (width - image.naturalWidth * minScale) / 2,
      y: (height - image.naturalHeight * minScale) / 2,
    };
    $('#photoCropImage').src = objectUrl;
    $('#photoRemove').hidden = !state.railPhoto;
    renderPhotoCropPreview();
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

async function croppedPhotoBlob() {
  if (!photoCropState) throw new Error('请先选择一张照片');
  const stage = $('#photoCropStage');
  const { width } = stage.getBoundingClientRect();
  // 左侧照片卡片无需大图；720px 在高分屏仍清晰，文件体积通常可降到原来的 1/3 左右。
  const outputSize = 720;
  const multiplier = outputSize / width;
  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const context = canvas.getContext('2d');
  context.drawImage(
    photoCropState.image,
    photoCropState.x * multiplier,
    photoCropState.y * multiplier,
    photoCropState.image.naturalWidth * photoCropState.scale * multiplier,
    photoCropState.image.naturalHeight * photoCropState.scale * multiplier,
  );
  let blob = await canvasToJpegBlob(canvas, .78);
  let quality = .68;
  while (blob && blob.size > 540_000 && quality >= .44) {
    blob = await canvasToJpegBlob(canvas, quality);
    quality -= .1;
  }
  // 极少数高噪点照片在低质量下仍偏大，再缩一次，避免上传到服务端后才失败。
  if (blob && blob.size > 620_000) {
    const smaller = document.createElement('canvas');
    smaller.width = 600;
    smaller.height = 600;
    smaller.getContext('2d').drawImage(canvas, 0, 0, 600, 600);
    blob = await canvasToJpegBlob(smaller, .66);
  }
  if (blob && blob.size > 640_000) throw new Error('图片细节过多，请换一张照片后重试');
  if (!blob) throw new Error('照片裁剪失败');
  return blob;
}

async function uploadRailPhoto(blob) {
  const response = await fetch('/api/photo', {
    method: 'POST',
    headers: { 'Content-Type': 'image/jpeg' },
    body: blob,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || '照片上传失败');
  state.railPhoto = `/api/photo?v=${Date.now()}`;
  clearLegacyRailPhotoCache();
  renderRailPhoto();
}

async function removeRailPhoto() {
  const response = await fetch('/api/photo', { method: 'DELETE', cache: 'no-store' });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || '删除照片失败');
  state.railPhoto = null;
  clearLegacyRailPhotoCache();
  renderRailPhoto();
}

async function setBgPreset(css) {
  const hadImage = state.bg?.type === 'image' || Boolean(backgroundImageUrl || legacyBackgroundImage);
  state.bg = { type: 'preset', css };
  state.bgImage = null;
  save(); applyBg(); refreshPresetGrid();
  if (hadImage) await removeStoredBackground();
}
async function setBgColor(color) {
  const hadImage = state.bg?.type === 'image' || Boolean(backgroundImageUrl || legacyBackgroundImage);
  state.bg = { type: 'color', color };
  state.bgImage = null;
  save(); applyBg(); refreshPresetGrid();
  if (hadImage) await removeStoredBackground();
}

async function uploadBackground(file) {
  const bgHint = $('#bgHint');
  bgHint.textContent = '正在压缩并上传背景…';
  const blob = await compressBackgroundBlob(file);
  const response = await fetch('/api/background', {
    method: 'POST',
    headers: { 'Content-Type': 'image/jpeg' },
    body: blob,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || '背景上传失败');
  legacyBackgroundImage = null;
  backgroundImageUrl = `/api/background?v=${Date.now()}`;
  state.bg = { type: 'image', image: true };
  state.bgImage = null;
  save();
  applyBg();
  bgHint.textContent = '背景已保存到云端。';
}

function refreshPresetGrid() {
  $$('#presetGrid .preset-swatch').forEach(s => {
    s.classList.toggle('active', state.bg.type === 'preset' && s.dataset.css === state.bg.css);
  });
}

/* ================= 渲染:模块卡片 ================= */
function renderCards() {
  closeJobsExportMenu();
  const grid = $('#mainGrid');
  const sidePanel = $('#sidePanel');
  // 手机端待办会临时位于 mainGrid 中；重绘卡片前先移出，避免被 innerHTML 清掉。
  if (sidePanel && sidePanel.parentElement === grid) $('.layout').insertBefore(sidePanel, $('#travelCard'));
  grid.innerHTML = '';
  MODULES.forEach((m, i) => {
    const card = document.createElement('article');
    card.className = 'module-card' + (m.wide ? ' card-wide' : '');
    card.dataset.module = m.id;
    card.style.animationDelay = (i * 60) + 'ms';
    const icon = state.icons[m.id] || m.icon;
    const action = m.id === 'annual'
      ? '<button class="section-add" data-open-annual-editor title="编辑年度计划">＋ 添加目标</button>'
      : m.id === 'jobs'
        ? `${jobsExportButtons()}<button class="section-add" data-open-jobs>＋ 添加投递</button>`
        : `<button class="section-add" data-open-experiments>＋ 新建实验</button>`;
    card.innerHTML = m.id === 'calendar' ? `
      <div class="calendar-head">
        <button data-calendar-prev aria-label="上个月">‹</button>
        <h3>${state.calendar.year}年${state.calendar.month}月</h3>
        <span><button data-calendar-next aria-label="下个月">›</button></span>
      </div>
      <div class="card-preview" data-preview="${m.id}"></div>
    ` : `
      <div class="card-top reference-head">
        <button class="card-icon" data-edit-icon="${m.id}" title="修改图标">${icon}</button>
        <div class="card-titles">
          <h3 class="card-title">${esc(state.titles[m.id] || m.title)}</h3>
          <p class="card-desc">${esc(m.desc)}</p>
        </div>
        ${action}
      </div>
      <div class="card-preview" data-preview="${m.id}"></div>
    `;
    grid.appendChild(card);
    renderCardPreview(m.id);
  });
  arrangeMobileTodoPanel();
  window.PlanDashboardLayout?.refresh();
}

function arrangeMobileTodoPanel() {
  if ($('.layout')?.classList.contains('dashboard-layout')) return;
  const layout = $('.layout');
  const grid = $('#mainGrid');
  const sidePanel = $('#sidePanel');
  const jobsCard = grid.querySelector('[data-module="jobs"]');
  const travelCard = $('#travelCard');
  if (!layout || !grid || !sidePanel || !travelCard) return;
  if (window.matchMedia('(max-width: 760px)').matches) {
    if (sidePanel.parentElement !== grid) grid.insertBefore(sidePanel, jobsCard || null);
  } else if (sidePanel.parentElement !== layout) {
    layout.insertBefore(sidePanel, travelCard);
  }
}

function renderCardPreview(id) {
  const box = $(`[data-preview="${id}"]`);
  if (!box) return;
  if (id === 'annual') {
    const goals = state.annual.goals || [];
    const compactIcon = Math.max(18, 42 - Math.max(0, goals.length - 3) * 4);
    const annualRowHeight = goals.length ? Math.max(28, Math.min(64, Math.floor((260 - Math.max(0, goals.length - 1) * 7) / goals.length))) : 64;
    box.innerHTML = `<div class="goal-grid" style="--goal-count:${goals.length};--annual-row-height:${annualRowHeight}px;--annual-icon-size:${compactIcon}px;--annual-icon-font:${Math.max(12, Math.round(compactIcon * .48))}px">${goals.map((g, index) => `<div class="goal-row" draggable="true" data-annual-goal-index="${index}"><span class="goal-icon ${esc(g.color || 'rose')}">${esc(g.icon || '🎯')}</span><div class="goal-copy"><b>${esc(g.title || '未命名事项')}</b><small>目标：${esc(g.target || '点击设置目标')}</small><div class="goal-bar"><i style="width:${Math.min(100, Math.max(0, Number(g.progress) || 0))}%"></i><em>${Math.min(100, Math.max(0, Number(g.progress) || 0))}%</em></div></div><button class="goal-delete" data-delete-goal="${index}" title="删除事项">×</button></div>`).join('') || '<p class="empty-goals">还没有年度事项，点击右上角“添加目标”开始。</p>'}</div>`;
  } else if (id === 'calendar') {
    const { year, month, selected } = state.calendar;
    const firstDay = new Date(year, month - 1, 1).getDay();
    const monthDays = new Date(year, month, 0).getDate();
    const previousMonthDays = new Date(year, month - 1, 0).getDate();
    const taskDates = new Set((state.lists.todo || []).filter(item => !item.done).map(item => item.date));
    const cells = Array.from({ length: 42 }, (_, index) => {
      const dayOffset = index - firstDay + 1;
      let cellYear = year, cellMonth = month, day = dayOffset, muted = false;
      if (dayOffset < 1) { cellMonth -= 1; if (cellMonth === 0) { cellMonth = 12; cellYear -= 1; } day = previousMonthDays + dayOffset; muted = true; }
      if (dayOffset > monthDays) { cellMonth += 1; if (cellMonth === 13) { cellMonth = 1; cellYear += 1; } day = dayOffset - monthDays; muted = true; }
      const date = `${cellYear}-${String(cellMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return `<button class="calendar-day ${muted ? 'muted-day' : ''} ${date === selected ? 'selected-day' : ''}" data-calendar-date="${date}">${day}${taskDates.has(date) ? '<i></i>' : ''}</button>`;
    }).join('');
    box.innerHTML = `<div class="calendar-days"><b>日</b><b>一</b><b>二</b><b>三</b><b>四</b><b>五</b><b>六</b>${cells}</div>`;
  } else if (id === 'jobs') {
    const jobs = state.jobs || [];
    const count = status => jobs.filter(job => job.status === status).length;
    const interviewCount = jobs.filter(job => INTERVIEW_STATUSES.includes(job.status)).length;
    box.innerHTML = `<div class="data-table"><div class="table-head"><span>公司</span><span>岗位</span><span>投递日期</span><span>状态</span></div>${jobs.map(job => `<div class="table-row"><span>${esc(job.company)}</span><span>${esc(job.position)}</span><span>${esc(job.date)}</span><span class="status-pill">${esc(job.status)}</span></div>`).join('')}</div><div class="table-summary"><span>全部 <b>${jobs.length}</b></span><span>已投递 <b>${count('已投递')}</b></span><span>面试 <b>${interviewCount}</b></span><span>未投递 <b>${count('未投递')}</b></span><span>Offer <b>${count('Offer')}</b></span><span>拒绝 <b>${count('拒绝')}</b></span></div>`;
  } else if (id === 'experiments') {
    const projects = state.experimentProjects || [];
    box.innerHTML = `<div class="experiment-project-list">${projects.map(project => `<section class="experiment-project-card"><div class="experiment-project-head"><b>${esc(project.name)}</b><small>${project.experiments.length} 个实验</small></div><div class="data-table experiments-table experiment-project-table"><div class="table-head"><span>实验名称</span><span>时间</span><span>计划</span><span>完成情况</span><span>备注</span></div>${project.experiments.map(r => `<div class="table-row"><span>${esc(r.name)}</span><span>${esc(r.time)}</span><span>${esc(r.plan)}</span><span class="experiment-progress"><i style="width:${Math.min(100, Math.max(0, Number(r.progress) || 0))}%"></i><em>${Math.min(100, Math.max(0, Number(r.progress) || 0))}%</em></span><span>${esc(r.note)}</span></div>`).join('') || '<div class="experiment-empty">该项目暂无实验</div>'}</div></section>`).join('') || '<div class="experiment-empty">暂无项目，点击右上角“新建实验”创建。</div>'}</div>`;
  }
}

function addAnnualGoal() {
  state.annual.goals = state.annual.goals || [];
  state.annual.goals.push({ icon: '🎯', title: '新年度事项', target: '填写你的目标', progress: 0, color: 'rose' });
  save();
}

/* ================= 渲染:侧栏 ================= */
const widgetItemRecords = new WeakMap();

function renderWidgetList(key) {
  const ul = $(`[data-list="${key}"]`);
  if (!ul) return;
  const items = (state.lists[key] || []).map((item, index) => ({ item, index }))
    .filter(({ item }) => item.date === state.calendar.selected)
    .sort((a, b) => Number(a.item.done) - Number(b.item.done));
  ul.innerHTML = items.map(({ item: it, index: i }) => `
    <li class="${it.done ? 'done' : ''}" data-i="${i}" ${key === 'todo' ? 'draggable="true"' : ''}>
      ${key === 'todo' ? '<span class="item-drag" title="上下拖动排序">⠿</span>' : ''}
      <span class="item-check ${it.done ? 'checked' : ''}" data-check>${it.done ? '✓' : ''}</span>
      <span class="item-text" contenteditable="true" spellcheck="false">${esc(it.text)}</span>
      ${it.time ? `<span class="item-time">${esc(it.time)}</span><span class="item-level level-${esc(it.level || '低')}">${esc(it.level || '低')}</span>` : ''}
      <button class="item-del" data-del title="删除">✕</button>
    </li>`).join('');
  ul.querySelectorAll(':scope > li').forEach((row, index) => widgetItemRecords.set(row, items[index].item));
}

function commitWidgetItemText(key, text) {
  const item = widgetItemRecords.get(text.closest('li'));
  // 重排或删除后的旧节点仍可能触发失焦，不能再按旧数组下标写入其他事项。
  if (!item || !(state.lists[key] || []).includes(item)) return;
  const value = text.textContent.trim() || '未命名';
  if (item.text !== value) {
    item.text = value;
    save();
  }
  text.textContent = value;
}

function updateTodoHeading() {
  const [year, month, day] = state.calendar.selected.split('-').map(Number);
  const todayText = state.calendar.selected === localToday() ? '（今日）' : '';
  const heading = $('[data-widget-title="todo"]');
  if (heading) heading.textContent = `待办事项 · ${year}.${month}.${day}${todayText}`;
}

function refreshCalendarAndTodos() {
  renderCardPreview('calendar');
  updateTodoHeading();
  renderWidgetList('todo');
}

function changeCalendarMonth(delta) {
  const date = new Date(state.calendar.year, state.calendar.month - 1 + delta, 1);
  state.calendar.year = date.getFullYear();
  state.calendar.month = date.getMonth() + 1;
  save(); renderCards();
}

function reorderSelectedTodos(fromIndex, toIndex) {
  const todos = state.lists.todo || [];
  const selected = state.calendar.selected;
  const sameDay = todos.filter(item => item.date === selected);
  const fromPosition = sameDay.findIndex(item => todos[fromIndex] === item);
  const toPosition = sameDay.findIndex(item => todos[toIndex] === item);
  if (fromPosition < 0 || toPosition < 0 || fromPosition === toPosition) return;
  const [moved] = sameDay.splice(fromPosition, 1);
  sameDay.splice(toPosition, 0, moved);
  let cursor = 0;
  state.lists.todo = todos.map(item => item.date === selected ? sameDay[cursor++] : item);
  save(); renderWidgetList('todo');
}

function reorderAnnualGoals(fromIndex, toIndex) {
  const goals = state.annual.goals || [];
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
  const [moved] = goals.splice(fromIndex, 1);
  if (!moved) return;
  goals.splice(toIndex, 0, moved);
  save(); renderCardPreview('annual');
}

function activeTravelPlan() {
  return state.travelPlans.find(plan => plan.id === state.activeTravelId) || null;
}

function linkedTodoOwnerId(prefix) {
  linkedTodoIdSeed += 1;
  return `${prefix}-${Date.now()}-${linkedTodoIdSeed}-${Math.random().toString(36).slice(2, 7)}`;
}

function ensureLinkedTodoOwners() {
  (state.jobs || []).forEach(job => {
    if (!job.id) job.id = linkedTodoOwnerId('job');
  });
  (state.experimentProjects || []).forEach(project => {
    if (!project.id) project.id = linkedTodoOwnerId('project');
    (project.experiments || []).forEach(experiment => {
      if (!experiment.id) experiment.id = linkedTodoOwnerId('experiment');
    });
  });
}

function travelPlanDates(plan) {
  if (!plan?.startDate || !plan?.endDate) return [];
  const start = new Date(`${plan.startDate}T00:00:00`);
  const end = new Date(`${plan.endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];
  const dates = [];
  for (const day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
    dates.push(`${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`);
  }
  return dates;
}

function removeTravelTodos(plan) {
  const ids = plan?.todoIds || [];
  const prefix = plan?.id ? `travel-${plan.id}-` : '';
  const source = plan?.id ? `travel:${plan.id}` : '';
  state.lists.todo = (state.lists.todo || []).filter(todo =>
    !ids.includes(todo.id) && todo.source !== source && !(prefix && String(todo.id || '').startsWith(prefix))
  );
  if (plan) delete plan.todoIds;
}

function syncTravelTodos(plan) {
  const dates = travelPlanDates(plan);
  const todos = state.lists.todo || (state.lists.todo = []);
  const oldIds = plan.todoIds || [];
  const nextIds = [];
  dates.forEach((date, index) => {
    const source = `travel:${plan.id}`;
    const existing = todos.find(todo => (oldIds[index] && todo.id === oldIds[index]) || (todo.source === source && todo.date === date) || todo.id === `travel-${plan.id}-${date}`);
    if (existing) {
      Object.assign(existing, { text: `${plan.destination || '未命名目的地'}旅行`, date, time: '09:00', level: '中', source });
      nextIds.push(existing.id);
    } else {
      const id = `travel-${plan.id}-${date}`;
      todos.push({ id, text: `${plan.destination || '未命名目的地'}旅行`, date, time: '09:00', level: '中', done: false, source });
      nextIds.push(id);
    }
  });
  const staleIds = oldIds.filter(id => !nextIds.includes(id));
  state.lists.todo = state.lists.todo.filter(todo =>
    !staleIds.includes(todo.id) && !(todo.source === `travel:${plan.id}` && !nextIds.includes(todo.id))
  );
  plan.todoIds = nextIds;
}

function sortTravelChecklist(plan) {
  plan?.checklist.sort((a, b) => Number(a.done) - Number(b.done));
}

function normalizeTravelItinerary(plan) {
  plan?.itinerary.forEach((item, index) => { item.day = `Day ${index + 1}`; });
}

function numberTravelNotes(value) {
  const lines = value.split('\n');
  if (!lines.some(line => line.replace(/^\s*\d+[、.]\s*/, '').trim())) return '';
  return lines.map((line, index) => {
    const text = line.replace(/^\s*\d+[、.]\s*/, '');
    if (!text && index === 0) return '';
    return `${index + 1}、${text}`;
  }).join('\n');
}

function fitTravelPreview(container) {
  container?.querySelectorAll('p').forEach(row => { row.hidden = false; });
}

function renderTravelCard() {
  const plan = activeTravelPlan();
  const card = $('#travelCard');
  if (!card) return;
  if (!plan) {
    card.innerHTML = `<div class="widget-head"><span class="widget-icon">✈</span><h3 class="travel-title">${esc(state.titles.travel || '旅行计划')}</h3><button class="section-add" data-open-travel>＋ 新建旅行</button></div><div class="travel-empty">还没有旅行计划，点击右上角“新建旅行”开始。</div>`;
    window.PlanDashboardLayout?.refresh();
    return;
  }
  sortTravelChecklist(plan);
  normalizeTravelItinerary(plan);
  const directory = state.travelPlans.map(item => `<button class="travel-directory-item ${item.id === plan.id ? 'active' : ''}" data-travel-directory="${esc(item.id)}">${esc(item.destination || '未命名旅行')}</button>`).join('');
  card.innerHTML = `<div class="widget-head"><span class="widget-icon">✈</span><h3 class="travel-title" contenteditable="true" spellcheck="false" data-widget-title="travel">${esc(state.titles.travel || '旅行计划')}</h3><button class="section-add" data-open-travel>＋ 新建旅行</button></div><div class="travel-layout"><nav class="travel-directory"><b>旅行目录</b>${directory}</nav><div class="travel-fields"><label>目的地 <input value="${esc(plan.destination)}" data-travel-field="destination"></label><label>出行日期 <span class="travel-date-inputs"><input type="date" value="${esc(plan.startDate)}" data-travel-field="startDate"><i>～</i><input type="date" value="${esc(plan.endDate)}" data-travel-field="endDate"></span></label><label>同行人 <input value="${esc(plan.companions)}" data-travel-field="companions"></label><label>预算 <input value="${esc(plan.budget)}" data-travel-field="budget"></label></div><button class="travel-checks" data-open-travel-checklist><b>行前清单</b><div class="travel-preview-scroll">${plan.checklist.map((item, index) => `<p class="${item.done ? 'done' : ''}"><span class="travel-quick-check ${item.done ? 'checked' : ''}" data-travel-quick-check="${index}" role="button" tabindex="0">${item.done ? '✓' : ''}</span>${esc(item.text)}</p>`).join('')}</div></button><button class="travel-itinerary" data-open-travel-itinerary><b>行程安排（共 ${plan.itinerary.length} 天）</b><div class="travel-preview-scroll">${plan.itinerary.map(item => `<p>${esc(item.day)}　${esc(item.place)}　${esc(item.detail)}</p>`).join('')}</div></button><div class="travel-notes"><b>备注</b><textarea data-travel-field="notes" placeholder="填写旅行备注">${esc(plan.notes || '')}</textarea></div></div>`;
  const travelTitle = card.querySelector('.travel-title');
  travelTitle?.removeAttribute('contenteditable');
  travelTitle?.removeAttribute('spellcheck');
  travelTitle?.removeAttribute('data-widget-title');
  card.querySelector('[data-open-travel]').insertAdjacentHTML('beforebegin', '<button class="travel-export" data-open-travel-export title="导出为 PDF">⇩</button>');
  fitTravelPreview(card.querySelector('.travel-checks'));
  fitTravelPreview(card.querySelector('.travel-itinerary'));
  window.PlanDashboardLayout?.refresh();
}

/* ================= 时钟 / 年度进度 ================= */
function refreshTodayView(force = false, now = new Date()) {
  const today = localToday(now);
  if (!force && displayedToday === today) return;
  displayedToday = today;
  state.calendar = todayCalendar(now);
  // 只更新还未编辑的新建表单默认值，保留用户填写的内容与已有记录的日期。
  $$('[data-today-default]').forEach(input => {
    if (input.value === input.dataset.todayDefault) input.value = today;
    input.dataset.todayDefault = today;
  });
  renderCards();
  updateTodoHeading();
  renderWidgetList('todo');
}

function tickClock() {
  const now = new Date();
  refreshTodayView(false, now);
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  $('#today').textContent = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日  星期${weekdays[now.getDay()]}`;
  renderYearCountdown();
}
function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

/* ================= 弹窗:放大模块 ================= */
function openModal(moduleId, allowTitleEdit = false) {
  const m = MODULES.find(x => x.id === moduleId);
  if (!m) return;
  activeModule = m.id;
  $('#modalIconBtn').textContent = state.icons[m.id] || m.icon;
  $('#modalTitle').value = state.titles[m.id] || m.title;
  $('#modalTitle').readOnly = !allowTitleEdit || m.id === 'todo';
  $('#modalBody').innerHTML = '';
  if (m.type === 'annual') renderAnnualBody();
  else if (m.type === 'jobs') renderJobsBody();
  else if (m.type === 'experiments') renderExperimentsBody();
  $('#modalOverlay').classList.add('open');
}

function closeModal() { $('#modalOverlay').classList.remove('open'); activeModule = null; }

function renderAnnualBody() {
  const a = state.annual;
  const now = new Date();
  const curMonth = now.getMonth() + 1;
  $('#modalBody').innerHTML = `
    <h4>年度目标</h4>
    <textarea class="textarea-note" data-annual-target spellcheck="false" placeholder="写下你 2026 年的核心目标…">${esc(a.target || '')}</textarea>
    <div class="annual-goals-heading"><h4>计划事项</h4><button class="add-goal-modal" data-modal-add-goal title="添加年度事项">＋</button></div>
    <div class="annual-goals-editor">
      ${(a.goals || []).map((goal, index) => `<div class="annual-goal-editor" data-goal-index="${index}">
        <button class="goal-icon-picker" data-goal-icon-index="${index}" title="修改图标">${esc(goal.icon || '🎯')}</button>
        <input value="${esc(goal.title || '')}" data-goal-field="title" placeholder="事项名称">
        <input value="${esc(goal.target || '')}" data-goal-field="target" placeholder="目标描述">
        <label>进度 <input type="range" min="0" max="100" value="${Number(goal.progress) || 0}" data-goal-field="progress"><output>${Number(goal.progress) || 0}%</output></label>
        <button class="goal-delete" data-modal-delete-goal="${index}" title="删除事项">×</button>
      </div>`).join('')}
    </div>
    <h4>月度记录 · 点击月份格子填写</h4>
    <div class="month-grid">
      ${Array.from({ length: 12 }, (_, i) => {
        const n = i + 1;
        const note = (a.months || {})[n] || '';
        return `<div class="month-cell ${n === curMonth ? 'current' : ''} ${note ? 'done' : ''}">
          <div class="month-name"><span>${n} 月</span>${n === curMonth ? '<span style="font-size:11px;color:#b06a00">本月</span>' : ''}</div>
          <textarea class="month-note" data-month="${n}" spellcheck="false" placeholder="记录…">${esc(note)}</textarea>
        </div>`;
      }).join('')}
    </div>`;
}

function jobsExportButtons() {
  return `<span class="jobs-export-actions"><button type="button" data-jobs-export-toggle aria-label="下载投递记录" aria-haspopup="menu" aria-expanded="false" aria-controls="jobsExportMenu" title="下载投递记录" ${jobsExportBusy ? 'disabled' : ''}>↓</button></span>`;
}

function closeJobsExportMenu(restoreFocus = false) {
  const menu = $('#jobsExportMenu');
  if (menu) menu.hidden = true;
  const anchor = jobsExportAnchor;
  jobsExportAnchor = null;
  anchor?.setAttribute('aria-expanded', 'false');
  if (restoreFocus && anchor?.isConnected) anchor.focus({ preventScroll: true });
}

function openJobsExportMenu(anchor) {
  closeJobsExportMenu();
  jobsExportAnchor = anchor;
  const menu = $('#jobsExportMenu');
  menu.hidden = false;
  anchor.setAttribute('aria-expanded', 'true');
  const rect = anchor.getBoundingClientRect();
  // 菜单挂在页面上，避免被可缩放卡片的 overflow:hidden 截断。
  menu.style.left = `${Math.max(8, Math.min(rect.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 8))}px`;
  menu.style.top = `${Math.max(8, rect.bottom + menu.offsetHeight + 14 <= window.innerHeight ? rect.bottom + 6 : rect.top - menu.offsetHeight - 6)}px`;
  menu.querySelector('button').focus({ preventScroll: true });
}

function renderJobsBody() {
  closeJobsExportMenu();
  const jobs = state.jobs || [];
  $('#modalBody').innerHTML = `
    <div class="jobs-export-toolbar"><span>导出全部 ${jobs.length} 条投递记录（含笔试、面试时间）</span>${jobsExportButtons()}</div>
    <h4>添加投递记录</h4>
    <div class="job-form" data-job-form>
      <input placeholder="公司名称" data-job-company>
      <input placeholder="岗位名称" data-job-position>
      <input type="date" value="${localToday()}" data-today-default="${localToday()}" data-job-date>
      <select data-job-status>${jobStatusOptions('已投递')}</select>
      <button data-job-add>添加</button>
      <div class="job-schedule-fields">
        <label class="job-interview-field">面试时间<input type="datetime-local" data-job-interview-at></label>
        <label class="job-written-field">笔试时间<input type="datetime-local" data-job-written-at></label>
      </div>
    </div>
    <h4>投递记录</h4>
    <div class="data-table job-modal-table">
      <div class="table-head"><span>公司</span><span>岗位</span><span>投递日期</span><span>状态</span><span></span></div>
      ${jobs.map((job, index) => `<div class="table-row" data-job-index="${index}"><input class="job-cell-input" value="${esc(job.company)}" data-job-index="${index}" data-job-field="company" aria-label="公司"><input class="job-cell-input" value="${esc(job.position)}" data-job-index="${index}" data-job-field="position" aria-label="岗位"><input class="job-cell-input" type="date" value="${esc(job.date)}" data-job-index="${index}" data-job-field="date" aria-label="投递日期"><span class="job-status-detail"><select class="job-cell-input job-status-select" data-job-index="${index}" data-job-field="status" aria-label="状态">${jobStatusOptions(job.status)}</select>${jobScheduleEditor(job, index)}</span><button class="job-delete" data-job-delete="${index}" title="删除投递记录">×</button></div>`).join('') || '<div class="job-empty">暂无投递记录，使用上方表单添加。</div>'}
    </div>`;
}

function jobStatusOptions(selected) {
  return JOB_STATUSES.map(status => `<option ${status === selected ? 'selected' : ''}>${status}</option>`).join('');
}

function jobScheduleEditor(job, index) {
  if (INTERVIEW_STATUSES.includes(job.status)) return `<label class="job-inline-time">面试<input type="datetime-local" value="${esc(job.interviewAt || '')}" data-job-index="${index}" data-job-field="interviewAt"></label><label class="job-inline-time">笔试<input type="datetime-local" value="${esc(job.writtenAt || '')}" data-job-index="${index}" data-job-field="writtenAt"></label>`;
  if (job.status === WRITTEN_TEST_STATUS) return `<label class="job-inline-time">笔试<input type="datetime-local" value="${esc(job.writtenAt || '')}" data-job-index="${index}" data-job-field="writtenAt"></label>`;
  return '';
}

function formatJobDateTime(value) {
  return value ? value.replace('T', ' ') : '';
}

function syncJobScheduleTodo(job) {
  const scheduleAt = INTERVIEW_STATUSES.includes(job.status) ? job.interviewAt : job.status === WRITTEN_TEST_STATUS ? job.writtenAt : '';
  const todoId = job.todoId || job.interviewTodoId;
  if (!job.id) job.id = linkedTodoOwnerId('job');
  const source = `job:${job.id}`;
  const todos = state.lists.todo || (state.lists.todo = []);
  const todoIndex = todos.findIndex(todo => todo.id === todoId || todo.source === source);
  if (!scheduleAt) {
    if (todoIndex >= 0) todos.splice(todoIndex, 1);
    state.lists.todo = todos.filter(todo => todo.source !== source);
    delete job.todoId;
    return;
  }
  const [date, time] = scheduleAt.split('T');
  if (!date || !time) return;
  const text = `${job.company}-${job.position}-${job.status}`;
  if (todoIndex >= 0) {
    Object.assign(todos[todoIndex], { text, time, date, level: '高', source });
    job.todoId = todos[todoIndex].id;
    return;
  }
  const id = `job-schedule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  todos.push({ id, text, time, level: '高', date, done: false, source });
  job.todoId = id;
}

function updateJobRecordField(field) {
  const job = state.jobs[Number(field.dataset.jobIndex)];
  if (!job) return;
  job[field.dataset.jobField] = field.value;
  syncJobScheduleTodo(job);
  save(); renderCardPreview('jobs'); refreshCalendarAndTodos();
  if (field.dataset.jobField === 'status') renderJobsBody();
}

function renderExperimentsBody() {
  const projects = state.experimentProjects || [];
  $('#modalBody').innerHTML = `
    <h4>新建项目</h4>
    <div class="project-form"><input placeholder="项目名称，例如 Unimatch" data-project-name-input><button data-project-add>添加项目</button></div>
    <h4>项目实验</h4>
    <div class="project-editor-list">${projects.map(project => `<section class="project-editor"><div class="project-editor-head"><input value="${esc(project.name)}" data-project-id="${esc(project.id)}" data-project-title aria-label="项目名称"><button class="project-add-experiment" data-project-add-experiment="${esc(project.id)}">＋ 添加实验</button><button class="job-delete" data-project-delete="${esc(project.id)}" title="删除项目">×</button></div><div class="project-experiment-form" data-project-form="${esc(project.id)}" hidden><input placeholder="实验名称" data-experiment-name><input type="date" value="${localToday()}" data-today-default="${localToday()}" data-experiment-start aria-label="开始日期"><input type="date" value="${localToday()}" data-today-default="${localToday()}" data-experiment-end aria-label="结束日期"><input placeholder="实验计划" data-experiment-plan><input type="number" min="0" max="100" value="0" data-experiment-progress aria-label="进度"><input placeholder="备注" data-experiment-note><button data-experiment-add data-project-id="${esc(project.id)}">添加</button></div><div class="data-table experiment-modal-table"><div class="table-head"><span>实验名称</span><span>时间</span><span>计划</span><span>进度</span><span>备注</span><span></span></div>${project.experiments.map((experiment, index) => `<div class="table-row"><input class="experiment-cell-input" value="${esc(experiment.name)}" data-project-id="${esc(project.id)}" data-experiment-index="${index}" data-experiment-field="name" aria-label="实验名称"><span class="experiment-date-range"><input type="date" value="${esc(experimentDates(experiment)[0] || '')}" data-project-id="${esc(project.id)}" data-experiment-index="${index}" data-experiment-date-field="startDate" aria-label="开始日期"><span>至</span><input type="date" value="${esc(experimentDates(experiment)[1] || experimentDates(experiment)[0] || '')}" data-project-id="${esc(project.id)}" data-experiment-index="${index}" data-experiment-date-field="endDate" aria-label="结束日期"></span><input class="experiment-cell-input" value="${esc(experiment.plan)}" data-project-id="${esc(project.id)}" data-experiment-index="${index}" data-experiment-field="plan" aria-label="计划"><input class="experiment-cell-input" type="number" min="0" max="100" value="${Math.min(100, Math.max(0, Number(experiment.progress) || 0))}" data-project-id="${esc(project.id)}" data-experiment-index="${index}" data-experiment-field="progress" aria-label="进度"><input class="experiment-cell-input" value="${esc(experiment.note)}" data-project-id="${esc(project.id)}" data-experiment-index="${index}" data-experiment-field="note" aria-label="备注"><button class="job-delete" data-experiment-delete="${index}" data-project-id="${esc(project.id)}" title="删除实验">×</button></div>`).join('') || '<div class="job-empty">该项目暂无实验。</div>'}</div></section>`).join('') || '<div class="job-empty">先在上方创建一个项目。</div>'}</div>`;
}

function findExperimentProject(id) {
  return (state.experimentProjects || []).find(project => project.id === id);
}

function parseExperimentDates(range) {
  const parts = String(range || '').match(/\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./月-]\d{1,2}/g) || [];
  return parts.slice(0, 2).map(part => {
    const full = part.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
    const short = part.match(/^(\d{1,2})[./月-](\d{1,2})$/);
    const year = full ? Number(full[1]) : Number(PLAN_TODAY.slice(0, 4));
    const month = Number(full ? full[2] : short?.[1]);
    const day = Number(full ? full[3] : short?.[2]);
    const date = new Date(year, month - 1, day);
    if (!short && !full || date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }).filter(Boolean);
}

function experimentDates(experiment) {
  if (experiment.startDate) return [experiment.startDate, experiment.endDate || experiment.startDate];
  return parseExperimentDates(experiment.time);
}

function formatExperimentTime(startDate, endDate) {
  const display = date => {
    const [, month, day] = date.split('-');
    return `${Number(month)}.${Number(day)}`;
  };
  if (!startDate) return '';
  return endDate && endDate !== startDate ? `${display(startDate)}-${display(endDate)}` : display(startDate);
}

function removeExperimentTodos(experiment) {
  const ids = experiment.todoIds || [];
  const source = experiment.id ? `experiment:${experiment.id}` : '';
  state.lists.todo = (state.lists.todo || []).filter(todo => !ids.includes(todo.id) && todo.source !== source);
  delete experiment.todoIds;
}

function syncExperimentTodos(project, experiment) {
  if (!experiment.id) experiment.id = linkedTodoOwnerId('experiment');
  const boundaryDates = experimentDates(experiment);
  const dates = boundaryDates.length > 1 ? (() => {
    const start = new Date(`${boundaryDates[0]}T00:00:00`);
    const end = new Date(`${boundaryDates[boundaryDates.length - 1]}T00:00:00`);
    if (end < start) return [boundaryDates[0]];
    const result = [];
    for (const day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
      result.push(`${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`);
    }
    return result;
  })() : boundaryDates;
  const previousIds = experiment.todoIds || [];
  const todos = state.lists.todo || (state.lists.todo = []);
  const nextIds = [];
  dates.forEach((date, index) => {
    const text = `${project.name}-${experiment.name}`;
    const source = `experiment:${experiment.id}`;
    const existing = todos.find(todo =>
      (previousIds[index] && todo.id === previousIds[index])
      || (todo.source === source && todo.date === date)
      // 兼容旧版本已生成、但尚未记录 todoIds 的实验待办。
      || (!todo.source && String(todo.id || '').startsWith('experiment-') && todo.text === text && todo.date === date && todo.time === '09:00')
    );
    if (existing) {
      Object.assign(existing, { text, date, time: '09:00', level: '中', source });
      nextIds.push(existing.id);
    } else {
      const id = `experiment-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
      todos.push({ id, text, date, time: '09:00', level: '中', done: false, source });
      nextIds.push(id);
    }
  });
  const unusedIds = previousIds.filter(id => !nextIds.includes(id));
  state.lists.todo = state.lists.todo.filter(todo =>
    !unusedIds.includes(todo.id) && !(todo.source === `experiment:${experiment.id}` && !nextIds.includes(todo.id))
  );
  experiment.todoIds = nextIds;
}

/* 旅行:点击任意位置打开旅行放大弹窗 */
function openTravel() {
  activeModule = 'travel';
  $('#modalIconBtn').textContent = '🧳';
  $('#modalTitle').value = state.titles.travel || '旅行计划';
  renderTravelBody();
  $('#modalOverlay').classList.add('open');
}

function renderTravelBody() {
  $('#modalBody').innerHTML = `<h4>新建旅行</h4><div class="travel-create-form"><input placeholder="目的地" data-new-travel-destination><input type="date" value="${localToday()}" data-today-default="${localToday()}" data-new-travel-start><input type="date" value="${localToday()}" data-today-default="${localToday()}" data-new-travel-end><input placeholder="同行人" data-new-travel-companions><input placeholder="预算" data-new-travel-budget><button type="button" data-travel-create>新建旅行</button></div><h4>我的旅行</h4><div class="travel-plan-list">${state.travelPlans.map(plan => `<div class="travel-plan-row"><span>${esc(plan.destination)}　${esc(plan.startDate)} ～ ${esc(plan.endDate)}</span><button type="button" data-travel-select="${esc(plan.id)}">${plan.id === state.activeTravelId ? '当前' : '切换'}</button><button type="button" class="job-delete" data-travel-delete="${esc(plan.id)}" title="删除此旅行" aria-label="删除 ${esc(plan.destination || '旅行')}">×</button></div>`).join('') || '<p class="travel-manager-empty">暂无旅行</p>'}</div>`;
}

function renderTravelChecklistBody() {
  const plan = activeTravelPlan();
  sortTravelChecklist(plan);
  $('#modalBody').innerHTML = `<h4>${esc(plan.destination)} · 行前清单</h4><ul class="travel-edit-list">${plan.checklist.map((item, index) => `<li><button class="item-check ${item.done ? 'checked' : ''}" data-travel-check="${index}">${item.done ? '✓' : ''}</button><input value="${esc(item.text)}" data-travel-check-text="${index}"><button class="item-del" data-travel-check-delete="${index}">✕</button></li>`).join('')}</ul><div class="check-add-row"><input placeholder="添加清单项" data-travel-check-add-input><button data-travel-check-add>添加</button></div>`;
}

function renderTravelItineraryBody() {
  const plan = activeTravelPlan();
  normalizeTravelItinerary(plan);
  $('#modalBody').innerHTML = `<h4>${esc(plan.destination)} · 行程安排</h4><div class="travel-itinerary-editor">${plan.itinerary.map((item, index) => `<div class="itinerary-edit-row"><span class="itinerary-day">Day ${index + 1}</span><input value="${esc(item.place)}" data-itinerary-index="${index}" data-itinerary-field="place"><input value="${esc(item.detail)}" data-itinerary-index="${index}" data-itinerary-field="detail"><button class="job-delete" data-itinerary-delete="${index}">×</button></div>`).join('')}</div><div class="check-add-row"><button data-itinerary-add>＋ 添加行程</button></div>`;
}

function renderTravelNotesBody() {
  const plan = activeTravelPlan();
  $('#modalBody').innerHTML = `<h4>${esc(plan.destination)} · 备注</h4><textarea class="textarea-note" data-travel-notes-edit placeholder="填写旅行备注">${esc(plan.notes || '')}</textarea>`;
}

function openTravelExportModal() {
  activeModule = 'travel';
  $('#modalIconBtn').textContent = '⇩';
  $('#modalTitle').value = '导出旅行计划';
  $('#modalBody').innerHTML = `<h4>选择要保存的行程（可多选）</h4><div class="travel-export-list">${state.travelPlans.map(plan => `<label><input type="checkbox" name="travel-export" value="${esc(plan.id)}" ${plan.id === state.activeTravelId ? 'checked' : ''}><span><b>${esc(plan.destination || '未命名旅行')}</b><small>${esc(plan.startDate)} ～ ${esc(plan.endDate)}</small></span></label>`).join('')}</div><div class="travel-export-actions"><button data-travel-export-pdf>保存为 PDF</button></div>`;
  $('#modalOverlay').classList.add('open');
}

function exportTravelPdf(plans) {
  const selectedPlans = Array.isArray(plans) ? plans : [plans];
  const popup = window.open('', '_blank', 'width=900,height=700');
  if (!popup) return;
  const pages = selectedPlans.map(plan => {
    const checklist = plan.checklist.map(item => `<li>${item.done ? '☑' : '☐'} ${esc(item.text)}</li>`).join('');
    const itinerary = plan.itinerary.map((item, index) => `<tr><td>Day ${index + 1}</td><td>${esc(item.place)}</td><td>${esc(item.detail)}</td></tr>`).join('');
    const notes = (plan.notes || '').split('\n').filter(Boolean).map(note => `<li>${esc(note)}</li>`).join('') || '<li>暂无备注</li>';
    return `<article><h1>${esc(plan.destination || '旅行计划')}</h1><p class="meta">${esc(plan.startDate)} ～ ${esc(plan.endDate)}　｜　${esc(plan.companions || '同行人待定')}　｜　预算：${esc(plan.budget || '待定')}</p><section><h2>行前清单</h2><ul>${checklist || '<li>暂无清单</li>'}</ul></section><section><h2>行程安排</h2><table><thead><tr><th>日期</th><th>地点</th><th>安排</th></tr></thead><tbody>${itinerary || '<tr><td colspan="3">暂无行程</td></tr>'}</tbody></table></section><section><h2>备注</h2><ul>${notes}</ul></section></article>`;
  }).join('');
  popup.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>旅行计划</title><style>body{font-family:"PingFang SC","Microsoft YaHei",sans-serif;color:#29252f;padding:42px;line-height:1.65}article{break-after:page}article:last-child{break-after:auto}h1{margin:0 0 6px;font-size:28px}h2{margin:30px 0 10px;font-size:18px;color:#76518e}.meta{color:#666}section{break-inside:avoid}table{width:100%;border-collapse:collapse}th,td{padding:10px;border:1px solid #ddd;text-align:left}th{background:#f6eff8}ul{padding-left:22px}</style></head><body>${pages}</body></html>`);
  popup.document.close();
  popup.focus();
  setTimeout(() => popup.print(), 250);
}

function openTravelSubModal(mode) {
  travelModalMode = mode;
  activeModule = 'travel';
  $('#modalIconBtn').textContent = '🧳';
  $('#modalTitle').value = state.titles.travel || '旅行计划';
  if (mode === 'checklist') renderTravelChecklistBody();
  else if (mode === 'notes') renderTravelNotesBody();
  else renderTravelItineraryBody();
  $('#modalOverlay').classList.add('open');
}

/* ================= 图标选择 ================= */
function openIconPicker(targetKey) {
  iconTarget = targetKey;
  const cur = typeof targetKey === 'object'
    ? state.annual.goals[targetKey.index]?.icon
    : state.icons[targetKey];
  $('#emojiGrid').innerHTML = EMOJIS.map(e =>
    `<button class="emoji-cell ${e === cur ? 'active' : ''}" data-emoji="${e}">${e}</button>`).join('');
  $('#iconOverlay').classList.add('open');
}

/* ================= 背景面板 ================= */
function renderPresetGrid() {
  $('#presetGrid').innerHTML = BG_PRESETS.map(p =>
    `<div class="preset-swatch" data-css="${esc(p.css)}" style="background-image:${p.css};${isRadial(p.css) ? '' : ''}" title="${p.name}"><span>${p.name}</span></div>`).join('');
  refreshPresetGrid();
}
function isRadial(css) { return css.includes('radial'); }

/* ================= 事件绑定 ================= */
function bindEvents() {
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('#jobsExportMenu, [data-jobs-export-toggle]')) closeJobsExportMenu();
  });
  document.addEventListener('focusin', event => {
    if (!event.target.closest('#jobsExportMenu, [data-jobs-export-toggle]')) closeJobsExportMenu();
  });
  document.addEventListener('scroll', event => {
    if (!$('#jobsExportMenu').contains(event.target)) closeJobsExportMenu();
  }, true);
  window.addEventListener('resize', () => closeJobsExportMenu());
  document.addEventListener('click', async event => {
    const toggle = event.target.closest('[data-jobs-export-toggle]');
    if (toggle) {
      event.preventDefault();
      event.stopPropagation();
      if (toggle.disabled || jobsExportBusy) return;
      if (jobsExportAnchor === toggle) closeJobsExportMenu(true);
      else openJobsExportMenu(toggle);
      return;
    }
    const button = event.target.closest('[data-jobs-export]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    if (button.disabled || jobsExportBusy) return;
    closeJobsExportMenu(true);
    jobsExportBusy = true;
    const buttons = $$('[data-jobs-export], [data-jobs-export-toggle]');
    buttons.forEach(item => { item.disabled = true; });
    try {
      await window.PlanJobsExport.download(state.jobs || [], button.dataset.jobsExport);
    } catch (error) {
      alert(error.message || '导出失败，请重试。');
    } finally {
      jobsExportBusy = false;
      $$('[data-jobs-export], [data-jobs-export-toggle]').forEach(item => { item.disabled = false; });
    }
  }, true);
  /* --- Supabase 邮箱账户 --- */
  $('#authForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#authEmail').value.trim();
    const password = $('#authPassword').value;
    const submit = e.currentTarget.querySelector('button[type="submit"]');
    submit.disabled = true;
    $('#authError').textContent = '';
    $('#authError').classList.remove('auth-success');
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '登录失败');
      authInfo = { authenticated: true, authEnabled: true, user: data.user || null };
      updateAccountButton(authInfo);
      $('#authPassword').value = '';
      clearLocalStateCache();
      resetStateForSignedOutUser();
      renderCurrentState();
      hideAuthOverlay();
      await loadRemoteState();
    } catch (error) {
      $('#authError').textContent = error.message || '登录失败，请重试。';
    } finally {
      submit.disabled = false;
    }
  });

  $('#authSignup').addEventListener('click', async () => {
    const email = $('#authEmail').value.trim();
    const password = $('#authPassword').value;
    const signup = $('#authSignup');
    signup.disabled = true;
    $('#authError').textContent = '';
    $('#authError').classList.remove('auth-success');
    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '注册失败');
      if (data.confirmationRequired) {
        $('#authError').textContent = data.message;
        return;
      }
      authInfo = { authenticated: true, authEnabled: true, user: data.user || null };
      updateAccountButton(authInfo);
      $('#authPassword').value = '';
      clearLocalStateCache();
      resetStateForSignedOutUser();
      renderCurrentState();
      hideAuthOverlay();
      await loadRemoteState();
    } catch (error) {
      $('#authError').textContent = error.message || '注册失败，请重试。';
    } finally {
      signup.disabled = false;
    }
  });

  $('#authForgot').addEventListener('click', () => {
    void sendEmailAuthAction('/api/auth/recover', '若该邮箱已注册，重设密码邮件已发送。');
  });
  $('#authResend').addEventListener('click', () => {
    void sendEmailAuthAction('/api/auth/resend-confirmation', '若账号尚未确认，确认邮件已重新发送。');
  });
  $('#authCancelReset').addEventListener('click', () => returnToLogin());
  $('#authPasswordUpdate').addEventListener('click', async () => {
    const password = $('#authNewPassword').value;
    if (password.length < 8) {
      $('#authError').classList.remove('auth-success');
      $('#authError').textContent = '密码至少需要 8 位。';
      return;
    }
    const button = $('#authPasswordUpdate');
    button.disabled = true;
    try {
      const response = await fetch('/api/auth/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || '修改密码失败');
      $('#authNewPassword').value = '';
      hideAuthOverlay();
      await loadRemoteState();
      alert('密码已更新。');
    } catch (error) {
      $('#authError').classList.remove('auth-success');
      $('#authError').textContent = error.message || '修改密码失败，请重新申请链接。';
    } finally {
      button.disabled = false;
    }
  });

  $('#accountButton').addEventListener('click', async () => {
    if (!authInfo.authEnabled) return;
    if (!authInfo.authenticated) {
      returnToLogin();
      return;
    }
    $('#accountEmail').textContent = authInfo.user?.email || '当前账号';
    $('#accountOverlay').classList.add('open');
  });
  $('#accountLogout').addEventListener('click', async () => {
    if (window.confirm('确定退出当前账号吗？')) await logoutCurrentUser();
  });
  $('#accountDelete').addEventListener('click', async () => {
    const phrase = window.prompt('此操作会永久删除账号和全部数据。请输入 DELETE 确认：');
    if (phrase !== 'DELETE') return;
    const button = $('#accountDelete');
    button.disabled = true;
    try {
      const response = await fetch('/api/account', { method: 'DELETE', cache: 'no-store' });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || '注销账号失败');
      await logoutCurrentUser('账号和全部数据已删除。');
    } catch (error) {
      alert(error.message || '注销账号失败，请稍后重试。');
    } finally {
      button.disabled = false;
    }
  });

  $('#syncStatus').addEventListener('click', async () => {
    const action = $('#syncStatus').dataset.action;
    if (action === 'retry') {
      remoteSyncConflict = false;
      await saveRemoteState();
    } else if (action === 'reload') {
      if (!window.confirm('重新加载会放弃当前未同步的修改，确定继续吗？')) return;
      await loadRemoteState();
    }
  });

  /* --- 卡片:点击放大 / 编辑 --- */
  $('#mainGrid').addEventListener('click', e => {
    const openJobs = e.target.closest('[data-open-jobs]');
    if (openJobs) { e.stopPropagation(); openModal('jobs', true); return; }
    const openExperiments = e.target.closest('[data-open-experiments]');
    if (openExperiments) { e.stopPropagation(); openModal('experiments', true); return; }
    const previousMonth = e.target.closest('[data-calendar-prev]');
    if (previousMonth) { e.stopPropagation(); changeCalendarMonth(-1); return; }
    const nextMonth = e.target.closest('[data-calendar-next]');
    if (nextMonth) { e.stopPropagation(); changeCalendarMonth(1); return; }
    const calendarDay = e.target.closest('[data-calendar-date]');
    if (calendarDay) {
      e.stopPropagation();
      state.calendar.selected = calendarDay.dataset.calendarDate;
      const [year, month] = state.calendar.selected.split('-').map(Number);
      state.calendar.year = year; state.calendar.month = month;
      save(); refreshCalendarAndTodos(); renderCards();
      return;
    }
    const openAnnualEditor = e.target.closest('[data-open-annual-editor]');
    if (openAnnualEditor) { e.stopPropagation(); openModal('annual', true); return; }
    const deleteGoal = e.target.closest('[data-delete-goal]');
    if (deleteGoal) {
      e.stopPropagation();
      state.annual.goals.splice(Number(deleteGoal.dataset.deleteGoal), 1);
      save(); renderCardPreview('annual');
      return;
    }
    const iconBtn = e.target.closest('[data-edit-icon]');
    if (iconBtn) { e.stopPropagation(); openIconPicker(iconBtn.dataset.editIcon); return; }
    const focusBtn = e.target.closest('[data-focus-title]');
    if (focusBtn) { e.stopPropagation(); const t = $(`[data-title="${focusBtn.dataset.focusTitle}"]`); t && t.focus(); return; }
    const title = e.target.closest('.card-title');
    if (title) return; // 点击标题=编辑标题,不打开弹窗
    const card = e.target.closest('.module-card');
    if (card && card.dataset.module !== 'calendar') openModal(card.dataset.module);
  });
  $('#mainGrid').addEventListener('dragstart', e => {
    const goal = e.target.closest('[data-annual-goal-index]');
    if (!goal) return;
    draggedAnnualGoalIndex = Number(goal.dataset.annualGoalIndex);
    goal.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });
  $('#mainGrid').addEventListener('dragend', e => {
    e.target.closest('[data-annual-goal-index]')?.classList.remove('dragging');
    draggedAnnualGoalIndex = null;
  });
  $('#mainGrid').addEventListener('dragover', e => {
    if (e.target.closest('[data-annual-goal-index]')) e.preventDefault();
  });
  $('#mainGrid').addEventListener('drop', e => {
    const target = e.target.closest('[data-annual-goal-index]');
    if (!target || draggedAnnualGoalIndex === null) return;
    e.preventDefault();
    reorderAnnualGoals(draggedAnnualGoalIndex, Number(target.dataset.annualGoalIndex));
    draggedAnnualGoalIndex = null;
  });

  /* 标题编辑(卡片) */
  $('#mainGrid').addEventListener('blur', e => {
    const t = e.target.closest('[data-title]');
    if (!t) return;
    const id = t.dataset.title;
    state.titles[id] = t.textContent.trim() || DEFAULT_TITLES[id];
    save();
  }, true);
  $('#mainGrid').addEventListener('keydown', e => {
    if (e.target.closest('[data-title]') && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
  });

  /* 站点标题 */
  $('#siteTitle').textContent = state.titles.site || DEFAULT_TITLES.site;
  $('#siteTitle').addEventListener('blur', () => {
    state.titles.site = $('#siteTitle').textContent.trim() || DEFAULT_TITLES.site;
    save();
  });
  $('#siteTitle').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
  });

  /* --- 弹窗 --- */
  $('#modalClose').addEventListener('click', closeModal);
  $('#modalOverlay').addEventListener('click', e => { if (e.target === $('#modalOverlay')) closeModal(); });
  $('#modalTitle').addEventListener('input', e => {
    if (!activeModule) return;
    state.titles[activeModule] = e.target.value;
    save();
    const cardTitle = $(`.module-card[data-module="${activeModule}"] .card-title`);
    if (cardTitle) cardTitle.textContent = e.target.value || DEFAULT_TITLES[activeModule];
    const widgetTitle = $(`[data-widget-title="${activeModule}"]`);
    if (widgetTitle) widgetTitle.textContent = e.target.value || DEFAULT_TITLES[activeModule];
  });
  $('#modalIconBtn').addEventListener('click', () => activeModule && openIconPicker(activeModule));

  /* 弹窗内容事件 */
  $('#modalBody').addEventListener('click', async e => {
    const exportPdf = e.target.closest('[data-travel-export-pdf]');
    if (exportPdf) {
      const selectedIds = $$('#modalBody input[name="travel-export"]:checked').map(input => input.value);
      const plans = state.travelPlans.filter(item => selectedIds.includes(item.id));
      if (plans.length) exportTravelPdf(plans);
      return;
    }
    const travelCheck = e.target.closest('[data-travel-check]');
    if (travelCheck) {
      const plan = activeTravelPlan();
      const item = plan?.checklist[Number(travelCheck.dataset.travelCheck)];
      if (!item) return;
      item.done = !item.done;
      sortTravelChecklist(plan);
      save(); renderTravelChecklistBody(); renderTravelCard();
      return;
    }
    const travelCheckDelete = e.target.closest('[data-travel-check-delete]');
    if (travelCheckDelete) {
      const plan = activeTravelPlan();
      if (!plan) return;
      plan.checklist.splice(Number(travelCheckDelete.dataset.travelCheckDelete), 1);
      sortTravelChecklist(plan);
      save(); renderTravelChecklistBody(); renderTravelCard();
      return;
    }
    const travelCheckAdd = e.target.closest('[data-travel-check-add]');
    if (travelCheckAdd) {
      const input = $('#modalBody [data-travel-check-add-input]');
      const text = input?.value.trim();
      const plan = activeTravelPlan();
      if (!text || !plan) return;
      plan.checklist.push({ text, done: false });
      sortTravelChecklist(plan);
      save(); renderTravelChecklistBody(); renderTravelCard();
      return;
    }
    const itineraryAdd = e.target.closest('[data-itinerary-add]');
    if (itineraryAdd) {
      const plan = activeTravelPlan();
      if (!plan) return;
      plan.itinerary.push({ day: `Day ${plan.itinerary.length + 1}`, place: '行程地点', detail: '填写行程安排' });
      normalizeTravelItinerary(plan);
      save(); renderTravelItineraryBody(); renderTravelCard();
      return;
    }
    const itineraryDelete = e.target.closest('[data-itinerary-delete]');
    if (itineraryDelete) {
      const plan = activeTravelPlan();
      if (!plan) return;
      plan.itinerary.splice(Number(itineraryDelete.dataset.itineraryDelete), 1);
      normalizeTravelItinerary(plan);
      save(); renderTravelItineraryBody(); renderTravelCard();
      return;
    }
    const travelCreate = e.target.closest('[data-travel-create]');
    if (travelCreate) {
      const destination = $('#modalBody [data-new-travel-destination]').value.trim();
      const startDate = $('#modalBody [data-new-travel-start]').value;
      const endDate = $('#modalBody [data-new-travel-end]').value;
      if (!destination || !startDate || !endDate) return;
      const plan = { id: `travel-${Date.now()}`, destination, startDate, endDate,
        companions: $('#modalBody [data-new-travel-companions]').value.trim(),
        budget: $('#modalBody [data-new-travel-budget]').value.trim(), checklist: [], itinerary: [], notes: '' };
      state.travelPlans.push(plan);
      state.activeTravelId = plan.id;
      syncTravelTodos(plan);
      save(); renderTravelBody(); renderTravelCard(); refreshCalendarAndTodos();
      return;
    }
    const travelSelect = e.target.closest('[data-travel-select]');
    if (travelSelect) {
      state.activeTravelId = travelSelect.dataset.travelSelect;
      save(); renderTravelBody(); renderTravelCard();
      return;
    }
    const travelDelete = e.target.closest('[data-travel-delete]');
    if (travelDelete) {
      const plan = state.travelPlans.find(item => item.id === travelDelete.dataset.travelDelete);
      if (!plan) return;
      removeTravelTodos(plan);
      state.travelPlans = state.travelPlans.filter(plan => plan.id !== travelDelete.dataset.travelDelete);
      if (!state.travelPlans.some(plan => plan.id === state.activeTravelId)) state.activeTravelId = state.travelPlans[0]?.id || null;
      renderTravelBody(); renderTravelCard(); refreshCalendarAndTodos();
      await saveImmediately('旅行已在当前页面删除，但没有同步到云端。请检查网络后重试。');
      return;
    }
    const projectAdd = e.target.closest('[data-project-add]');
    if (projectAdd) {
      const name = $('#modalBody [data-project-name-input]').value.trim();
      if (!name) return;
      state.experimentProjects.push({ id: `project-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name, experiments: [] });
      save(); renderExperimentsBody(); renderCardPreview('experiments');
      return;
    }
    const projectDelete = e.target.closest('[data-project-delete]');
    if (projectDelete) {
      const project = findExperimentProject(projectDelete.dataset.projectDelete);
      project?.experiments.forEach(removeExperimentTodos);
      state.experimentProjects = state.experimentProjects.filter(project => project.id !== projectDelete.dataset.projectDelete);
      save(); renderExperimentsBody(); renderCardPreview('experiments');
      refreshCalendarAndTodos();
      return;
    }
    const projectAddExperiment = e.target.closest('[data-project-add-experiment]');
    if (projectAddExperiment) {
      const form = $('#modalBody [data-project-form="' + projectAddExperiment.dataset.projectAddExperiment + '"]');
      if (form) form.hidden = !form.hidden;
      return;
    }
    const experimentAdd = e.target.closest('[data-experiment-add]');
    if (experimentAdd) {
      const form = experimentAdd.closest('[data-project-form]');
      const project = findExperimentProject(experimentAdd.dataset.projectId);
      const name = form.querySelector('[data-experiment-name]').value.trim();
      const startDate = form.querySelector('[data-experiment-start]').value;
      const endDate = form.querySelector('[data-experiment-end]').value;
      const plan = form.querySelector('[data-experiment-plan]').value.trim();
      const progress = Math.min(100, Math.max(0, Number(form.querySelector('[data-experiment-progress]').value) || 0));
      const note = form.querySelector('[data-experiment-note]').value.trim();
      if (!project || !name || !startDate || !endDate || !plan) return;
      const experiment = { id: linkedTodoOwnerId('experiment'), name, time: formatExperimentTime(startDate, endDate), startDate, endDate, plan, progress, note: note || '未开始' };
      project.experiments.push(experiment);
      syncExperimentTodos(project, experiment);
      save(); renderExperimentsBody(); renderCardPreview('experiments');
      refreshCalendarAndTodos();
      return;
    }
    const experimentDelete = e.target.closest('[data-experiment-delete]');
    if (experimentDelete) {
      const project = findExperimentProject(experimentDelete.dataset.projectId);
      if (!project) return;
      const [experiment] = project.experiments.splice(Number(experimentDelete.dataset.experimentDelete), 1);
      if (experiment) removeExperimentTodos(experiment);
      save(); renderExperimentsBody(); renderCardPreview('experiments');
      refreshCalendarAndTodos();
      return;
    }
    const jobAdd = e.target.closest('[data-job-add]');
    if (jobAdd) {
      const company = $('#modalBody [data-job-company]').value.trim();
      const position = $('#modalBody [data-job-position]').value.trim();
      const date = $('#modalBody [data-job-date]').value;
      const status = $('#modalBody [data-job-status]').value;
      if (!company || !position || !date) return;
      const isInterview = INTERVIEW_STATUSES.includes(status);
      const isWrittenTest = status === WRITTEN_TEST_STATUS;
      const interviewAt = isInterview ? $('#modalBody [data-job-interview-at]').value : '';
      const writtenAt = (isInterview || isWrittenTest) ? $('#modalBody [data-job-written-at]').value : '';
      if (isInterview && !interviewAt) return;
      if (isWrittenTest && !writtenAt) return;
      const job = { id: linkedTodoOwnerId('job'), company, position, date, status, interviewAt, writtenAt };
      if (isInterview) syncJobScheduleTodo(job);
      state.jobs.push(job);
      save(); renderJobsBody(); renderCardPreview('jobs'); refreshCalendarAndTodos();
      return;
    }
    const jobDelete = e.target.closest('[data-job-delete]');
    if (jobDelete) {
      const [job] = state.jobs.splice(Number(jobDelete.dataset.jobDelete), 1);
      const todoId = job?.todoId || job?.interviewTodoId;
      state.lists.todo = (state.lists.todo || []).filter(todo => todo.id !== todoId && todo.source !== `job:${job?.id}`);
      save(); renderJobsBody(); renderCardPreview('jobs'); refreshCalendarAndTodos();
      return;
    }
    const goalIcon = e.target.closest('[data-goal-icon-index]');
    if (goalIcon) {
      openIconPicker({ type: 'annualGoal', index: Number(goalIcon.dataset.goalIconIndex) });
      return;
    }
    const modalAddGoal = e.target.closest('[data-modal-add-goal]');
    if (modalAddGoal) { addAnnualGoal(); renderAnnualBody(); renderCardPreview('annual'); return; }
    const modalDeleteGoal = e.target.closest('[data-modal-delete-goal]');
    if (modalDeleteGoal) {
      state.annual.goals.splice(Number(modalDeleteGoal.dataset.modalDeleteGoal), 1);
      save(); renderAnnualBody(); renderCardPreview('annual');
      return;
    }
  });
  $('#modalBody').addEventListener('change', e => {
    const jobField = e.target.closest('[data-job-field]');
    if (jobField) { updateJobRecordField(jobField); return; }
    const status = e.target.closest('[data-job-status]');
    if (!status) return;
    const form = status.closest('[data-job-form]');
    form?.classList.toggle('is-interview-stage', INTERVIEW_STATUSES.includes(status.value));
    form?.classList.toggle('is-written-test', status.value === WRITTEN_TEST_STATUS);
  });
  $('#modalBody').addEventListener('input', e => {
    // 用户主动选过的日期在跨天后也保持原值。
    if (e.target.matches('[data-today-default]')) delete e.target.dataset.todayDefault;
    const travelNotes = e.target.closest('[data-travel-notes-edit]');
    if (travelNotes) {
      const plan = activeTravelPlan();
      if (!plan) return;
      plan.notes = numberTravelNotes(travelNotes.value);
      if (travelNotes.value !== plan.notes) travelNotes.value = plan.notes;
      save(); renderTravelCard();
      return;
    }
    const travelCheckText = e.target.closest('[data-travel-check-text]');
    if (travelCheckText) {
      const item = activeTravelPlan()?.checklist[Number(travelCheckText.dataset.travelCheckText)];
      if (!item) return;
      item.text = travelCheckText.value;
      save(); renderTravelCard();
      return;
    }
    const itineraryField = e.target.closest('[data-itinerary-field]');
    if (itineraryField) {
      const item = activeTravelPlan()?.itinerary[Number(itineraryField.dataset.itineraryIndex)];
      if (!item) return;
      item[itineraryField.dataset.itineraryField] = itineraryField.value;
      save(); renderTravelCard();
      return;
    }
    const jobField = e.target.closest('[data-job-field]');
    if (jobField) { updateJobRecordField(jobField); return; }
    const projectTitle = e.target.closest('[data-project-title]');
    if (projectTitle) {
      const project = findExperimentProject(projectTitle.dataset.projectId);
      if (!project) return;
      project.name = projectTitle.value || '未命名项目';
      project.experiments.forEach(experiment => syncExperimentTodos(project, experiment));
      save(); renderCardPreview('experiments');
      refreshCalendarAndTodos();
      return;
    }
    const experimentDateField = e.target.closest('[data-experiment-date-field]');
    if (experimentDateField) {
      const project = findExperimentProject(experimentDateField.dataset.projectId);
      const experiment = project?.experiments[Number(experimentDateField.dataset.experimentIndex)];
      if (!experiment) return;
      experiment[experimentDateField.dataset.experimentDateField] = experimentDateField.value;
      experiment.time = formatExperimentTime(experiment.startDate, experiment.endDate);
      syncExperimentTodos(project, experiment);
      save(); renderCardPreview('experiments'); refreshCalendarAndTodos();
      return;
    }
    const experimentField = e.target.closest('[data-experiment-field]');
    if (experimentField) {
      const project = findExperimentProject(experimentField.dataset.projectId);
      const experiment = project?.experiments[Number(experimentField.dataset.experimentIndex)];
      if (!experiment) return;
      const field = experimentField.dataset.experimentField;
      experiment[field] = field === 'progress'
        ? Math.min(100, Math.max(0, Number(experimentField.value) || 0))
        : experimentField.value;
      syncExperimentTodos(project, experiment);
      save(); renderCardPreview('experiments');
      refreshCalendarAndTodos();
      return;
    }
    const goalField = e.target.closest('[data-goal-field]');
    if (goalField) {
      const row = goalField.closest('[data-goal-index]');
      const goal = state.annual.goals[Number(row.dataset.goalIndex)];
      if (!goal) return;
      goal[goalField.dataset.goalField] = goalField.dataset.goalField === 'progress' ? Number(goalField.value) : goalField.value;
      const output = row.querySelector('output');
      if (output) output.textContent = `${goal.progress}%`;
      save(); renderCardPreview('annual');
    } else if (e.target.matches('[data-month]')) {
      const n = +e.target.dataset.month;
      state.annual.months = state.annual.months || {};
      state.annual.months[n] = e.target.value;
      e.target.closest('.month-cell').classList.toggle('done', !!e.target.value.trim());
      save();
    } else if (e.target.matches('[data-annual-target]')) {
      state.annual.target = e.target.value;
      save();
    }
  });

  /* --- 侧栏待办 --- */
  $$('.widget').forEach(w => {
    const key = w.dataset.widget;
    if (!key) return;
    let draggedTodoIndex = null;
    if (key === 'todo') {
      w.addEventListener('dragstart', e => {
        const item = e.target.closest('li[draggable="true"]');
        if (!item) return;
        draggedTodoIndex = Number(item.dataset.i);
        item.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      w.addEventListener('dragend', e => {
        e.target.closest('li[draggable="true"]')?.classList.remove('dragging');
        draggedTodoIndex = null;
      });
      w.addEventListener('dragover', e => {
        if (draggedTodoIndex === null) return;
        if (e.target.closest('li[draggable="true"]')) e.preventDefault();
      });
      w.addEventListener('drop', e => {
        const target = e.target.closest('li[draggable="true"]');
        if (!target || draggedTodoIndex === null) return;
        e.preventDefault();
        reorderSelectedTodos(draggedTodoIndex, Number(target.dataset.i));
      });
    }
    w.addEventListener('click', e => {
      const widgetTitle = e.target.closest('[data-widget-title]');
      if (widgetTitle) return;
      const check = e.target.closest('[data-check]');
      if (check) {
        const li = check.closest('li');
        const i = +li.dataset.i;
        state.lists[key][i].done = !state.lists[key][i].done;
        save(); renderWidgetList(key);
        if (key === 'todo') renderCardPreview('calendar');
        return;
      }
      const del = e.target.closest('[data-del]');
      if (del) {
        const i = +del.closest('li').dataset.i;
        state.lists[key].splice(i, 1);
        save(); renderWidgetList(key);
        if (key === 'todo') renderCardPreview('calendar');
        return;
      }
      if (key && key !== 'todo' && e.target.closest('.widget-head')) openModal(key);
    });
    w.addEventListener('blur', e => {
      const title = e.target.closest('[data-widget-title]');
      if (!title) return;
      state.titles[key] = title.textContent.trim() || DEFAULT_TITLES[key];
      title.textContent = state.titles[key];
      save();
    }, true);
    w.querySelector('[data-widget-title]').textContent = state.titles[key] || DEFAULT_TITLES[key];
    w.addEventListener('blur', e => {
      const txt = e.target.closest('.item-text');
      if (!txt) return;
      // 内联新增行没有关联记录，由自身的回调保存；文字失焦不重绘列表，保留点击目标。
      commitWidgetItemText(key, txt);
    }, true);
    w.addEventListener('keydown', e => {
      if (e.target.matches('input')) return; // 内联输入框由自身处理
      if (e.target.matches('.item-text') && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
    });
    const addBtn = w.querySelector('[data-widget-add]');
    addBtn && addBtn.addEventListener('click', e => {
      e.stopPropagation();
      const ul = w.querySelector('.item-list');
      const li = document.createElement('li');
      li.innerHTML = `<input class="item-text" style="flex:1;border:1.5px solid #e6e9f2;border-radius:8px;padding:6px 10px;outline:none" placeholder="输入内容,回车确认…">`;
      ul.insertBefore(li, ul.firstChild);
      const inp = li.querySelector('input');
      inp.focus();
      const commit = () => {
        const v = inp.value.trim();
        if (v) { state.lists[key] = state.lists[key] || []; state.lists[key].unshift({ text: v, date: state.calendar.selected, done: false }); save(); }
        renderWidgetList(key);
      };
      inp.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') { ev.preventDefault(); commit(); }
        else if (ev.key === 'Escape') renderWidgetList(key);
      });
      inp.addEventListener('blur', commit);
    });
  });

  /* --- 旅行(侧栏) --- */
  $('#travelCard').addEventListener('click', e => {
    if (e.target.closest('[data-widget-title]')) return;
    if (e.target.closest('[data-open-travel-export]')) { openTravelExportModal(); return; }
    const btn = e.target.closest('[data-open-travel]');
    if (btn) { openTravel(); return; }
    if (e.target.closest('.widget-head')) openTravel();
  });
  $('#travelCard').addEventListener('click', e => {
    const directoryItem = e.target.closest('[data-travel-directory]');
    if (directoryItem) {
      state.activeTravelId = directoryItem.dataset.travelDirectory;
      save(); renderTravelCard();
      return;
    }
    const quickCheck = e.target.closest('[data-travel-quick-check]');
    if (quickCheck) {
      const plan = activeTravelPlan();
      const item = plan?.checklist[Number(quickCheck.dataset.travelQuickCheck)];
      if (!item) return;
      item.done = !item.done;
      sortTravelChecklist(plan);
      save(); renderTravelCard();
      return;
    }
    if (e.target.closest('[data-open-travel-checklist]')) openTravelSubModal('checklist');
    if (e.target.closest('[data-open-travel-itinerary]')) openTravelSubModal('itinerary');
    if (e.target.closest('.travel-notes')) openTravelSubModal('notes');
  });
  $('#travelCard').addEventListener('input', e => {
    const field = e.target.closest('[data-travel-field]');
    if (!field) return;
    const plan = activeTravelPlan();
    plan[field.dataset.travelField] = field.value;
    if (field.dataset.travelField === 'destination') {
      const directoryItem = $$('#travelCard [data-travel-directory]').find(item => item.dataset.travelDirectory === plan.id);
      if (directoryItem) directoryItem.textContent = field.value || '未命名旅行';
    }
    if (['destination', 'startDate', 'endDate'].includes(field.dataset.travelField)) syncTravelTodos(plan);
    save();
    if (['destination', 'startDate', 'endDate'].includes(field.dataset.travelField)) refreshCalendarAndTodos();
  });
  $('#travelCard').addEventListener('change', async e => {
    const field = e.target.closest('[data-travel-field]');
    if (!field) return;
    await saveImmediately('旅行修改暂未同步到云端，请检查网络后重试。');
  });
  $('#travelCard').addEventListener('blur', e => {
    const title = e.target.closest('[data-widget-title]');
    if (title) { state.titles.travel = title.textContent.trim() || '旅行计划'; save(); }
  }, true);

  /* --- 背景面板 --- */
  $('#btnBg').addEventListener('click', () => {
    $('#bgOpacity').value = Math.round(state.bgOpacity * 100);
    $('#bgOpacityValue').textContent = `${Math.round(state.bgOpacity * 100)}%`;
    $('#moduleOpacity').value = Math.round(state.moduleOpacity * 100);
    $('#moduleOpacityValue').textContent = `${Math.round(state.moduleOpacity * 100)}%`;
    $('#bgOverlay').classList.add('open');
  });
  $$('[data-close]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.close === 'photoCropOverlay') closePhotoCropper();
    else $('#' + b.dataset.close).classList.remove('open');
  }));
  $('#photoCropOverlay').addEventListener('click', e => { if (e.target === $('#photoCropOverlay')) closePhotoCropper(); });
  $('#accountOverlay').addEventListener('click', e => { if (e.target === $('#accountOverlay')) $('#accountOverlay').classList.remove('open'); });
  $('#bgOverlay').addEventListener('click', e => { if (e.target === $('#bgOverlay')) $('#bgOverlay').classList.remove('open'); });
  $('#presetGrid').addEventListener('click', async e => {
    const sw = e.target.closest('.preset-swatch');
    if (sw) await setBgPreset(sw.dataset.css);
  });
  $('#customColor').addEventListener('input', e => { void setBgColor(e.target.value); });
  $('#bgOpacity').addEventListener('input', e => {
    state.bgOpacity = Number(e.target.value) / 100;
    $('#bgOpacityValue').textContent = `${e.target.value}%`;
    save(); applyBg();
  });
  $('#moduleOpacity').addEventListener('input', e => {
    state.moduleOpacity = Number(e.target.value) / 100;
    $('#moduleOpacityValue').textContent = `${e.target.value}%`;
    save(); applyBg();
  });
  $('#btnRandom').addEventListener('click', async () => {
    const p = BG_PRESETS[Math.floor(Math.random() * BG_PRESETS.length)];
    await setBgPreset(p.css);
    $('#bgHint').textContent = `随机到了「${p.name}」`;
  });
  $('#btnResetBg').addEventListener('click', async () => {
    await setBgPreset(DEFAULT_BG);
    $('#bgHint').textContent = '已恢复默认背景';
  });
  $('#bgFile').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    e.target.value = '';
    try {
      await uploadBackground(f);
    } catch (error) {
      console.warn('背景上传失败：', error);
      $('#bgHint').textContent = error.message || '背景上传失败，请换一张图片后重试。';
    }
  });

  $('#railPhotoCard').addEventListener('click', () => $('#railPhotoFile').click());
  $('#railPhotoFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    try {
      await openPhotoCropper(file);
    } catch (error) {
      console.warn('照片处理失败：', error);
      alert(error.message || '无法上传这张照片，请换一张图片后重试。');
    }
  });
  $('#photoCropSave').addEventListener('click', async () => {
    const button = $('#photoCropSave');
    button.disabled = true;
    try {
      await uploadRailPhoto(await croppedPhotoBlob());
      closePhotoCropper();
    } catch (error) {
      console.warn('照片上传失败：', error);
      alert(error.message || '照片上传失败，请稍后重试。');
    } finally {
      button.disabled = false;
    }
  });
  $('#photoRemove').addEventListener('click', async () => {
    if (!window.confirm('确定移除这张照片吗？')) return;
    const button = $('#photoRemove');
    button.disabled = true;
    try {
      await removeRailPhoto();
      closePhotoCropper();
    } catch (error) {
      alert(error.message || '删除照片失败，请稍后重试。');
    } finally {
      button.disabled = false;
    }
  });
  $('#photoCropZoom').addEventListener('input', e => {
    if (!photoCropState) return;
    const stage = $('#photoCropStage').getBoundingClientRect();
    const oldWidth = photoCropState.image.naturalWidth * photoCropState.scale;
    const oldHeight = photoCropState.image.naturalHeight * photoCropState.scale;
    const centerX = (stage.width / 2 - photoCropState.x) / oldWidth;
    const centerY = (stage.height / 2 - photoCropState.y) / oldHeight;
    photoCropState.scale = photoCropState.minScale * (Number(e.target.value) / 100);
    const nextWidth = photoCropState.image.naturalWidth * photoCropState.scale;
    const nextHeight = photoCropState.image.naturalHeight * photoCropState.scale;
    photoCropState.x = stage.width / 2 - centerX * nextWidth;
    photoCropState.y = stage.height / 2 - centerY * nextHeight;
    renderPhotoCropPreview();
  });
  $('#photoCropStage').addEventListener('pointerdown', e => {
    if (!photoCropState) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    photoDragState = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, x: photoCropState.x, y: photoCropState.y };
  });
  $('#photoCropStage').addEventListener('pointermove', e => {
    if (!photoCropState || !photoDragState || e.pointerId !== photoDragState.pointerId) return;
    photoCropState.x = photoDragState.x + e.clientX - photoDragState.startX;
    photoCropState.y = photoDragState.y + e.clientY - photoDragState.startY;
    renderPhotoCropPreview();
  });
  ['pointerup', 'pointercancel'].forEach(type => $('#photoCropStage').addEventListener(type, e => {
    if (photoDragState?.pointerId === e.pointerId) photoDragState = null;
  }));

  /* --- 图标面板 --- */
  $('#emojiGrid').addEventListener('click', e => {
    const cell = e.target.closest('.emoji-cell');
    if (!cell) return;
    if (typeof iconTarget === 'object' && iconTarget.type === 'annualGoal') {
      const goal = state.annual.goals[iconTarget.index];
      if (goal) goal.icon = cell.dataset.emoji;
      save();
      renderCardPreview('annual');
      if (activeModule === 'annual') renderAnnualBody();
    } else {
      state.icons[iconTarget] = cell.dataset.emoji;
      save();
      const cardIcon = $(`[data-edit-icon="${iconTarget}"]`);
      if (cardIcon) cardIcon.textContent = cell.dataset.emoji;
      if (activeModule === iconTarget) $('#modalIconBtn').textContent = cell.dataset.emoji;
    }
    $('#iconOverlay').classList.remove('open');
  });
  $('#iconOverlay').addEventListener('click', e => { if (e.target === $('#iconOverlay')) $('#iconOverlay').classList.remove('open'); });

  /* --- 键盘 --- */
  document.addEventListener('keydown', e => {
    if (jobsExportAnchor) {
      if (e.key === 'Escape' || e.key === 'Tab') {
        if (e.key === 'Escape') e.preventDefault();
        closeJobsExportMenu(true);
        return;
      }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
        e.preventDefault();
        const options = $$('#jobsExportMenu button');
        const index = options.indexOf(document.activeElement);
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : (index + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
        options[next].focus({ preventScroll: true });
        return;
      }
    }
    if (e.key === 'Escape') {
      closeModal();
      closePhotoCropper();
      $('#bgOverlay').classList.remove('open');
      $('#iconOverlay').classList.remove('open');
      $('#accountOverlay').classList.remove('open');
    }
  });
}

/* ================= 启动 ================= */
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

save();
  applyBg();
  renderCards();
  renderWidgetList('todo');
  renderTravelCard();
renderRailPhoto();
renderPresetGrid();
window.PlanDashboardLayout.init({
  read: () => state.dashboardLayout,
  write: layout => { state.dashboardLayout = layout; save(); },
});
tickClock();
setInterval(tickClock, 1000);
bindEvents();
activateRecoveryFromUrl().then(recoveryActive => {
  if (!recoveryActive) loadRemoteState();
});
window.addEventListener('pagehide', flushRemoteSave);
window.addEventListener('pageshow', event => {
  if (event.persisted) refreshTodayView(true);
  tickClock();
});
window.addEventListener('focus', tickClock);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') tickClock();
});
window.addEventListener('resize', () => {
  arrangeMobileTodoPanel();
  fitTravelPreview($('#travelCard .travel-checks'));
  fitTravelPreview($('#travelCard .travel-itinerary'));
});
updateTodoHeading();
window.scrollTo(0, 0);
setTimeout(() => window.scrollTo(0, 0), 0);
