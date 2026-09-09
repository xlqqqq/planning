'use strict';

// Layouts are saved per screen size so a phone cannot overwrite the desktop arrangement.
window.PlanDashboardLayout = (() => {
  const ROW = 10;
  const GAP = 10;
  const ITEMS = {
    countdown: { selector: '.countdown-card', label: '倒计时', minW: 3, minH: 7 },
    photo: { selector: '.photo-module', label: '照片', minW: 3, minH: 7 },
    annual: { selector: '[data-module="annual"]', label: '年度计划', minW: 5, minH: 12 },
    calendar: { selector: '[data-module="calendar"]', label: '日历', minW: 6, minH: 18 },
    todo: { selector: '#sidePanel', label: '待办事项', minW: 6, minH: 12 },
    jobs: { selector: '[data-module="jobs"]', label: '简历投递', minW: 7, minH: 12 },
    experiments: { selector: '[data-module="experiments"]', label: '实验进度', minW: 7, minH: 12 },
    travel: { selector: '#travelCard', label: '旅行计划', minW: 8, minH: 15 },
  };
  const DEFAULTS = {
    desktop: { countdown: [0, 0, 4, 9], photo: [0, 9, 4, 9], annual: [4, 0, 6, 18], calendar: [10, 0, 7, 18], todo: [17, 0, 9, 18], jobs: [0, 18, 11, 18], experiments: [11, 18, 15, 18], travel: [0, 36, 26, 15] },
    tablet: { countdown: [0, 0, 6, 8], photo: [6, 0, 6, 8], annual: [0, 8, 6, 18], calendar: [6, 8, 6, 18], todo: [0, 26, 12, 18], jobs: [0, 44, 12, 18], experiments: [0, 62, 12, 18], travel: [0, 80, 12, 36] },
    mobile: { countdown: [0, 0, 2, 8], photo: [2, 0, 2, 8], annual: [0, 8, 4, 17], calendar: [0, 25, 4, 19], todo: [0, 44, 4, 18], jobs: [0, 62, 4, 18], experiments: [0, 80, 4, 19], travel: [0, 99, 4, 55] },
  };
  let root, read, write, mode, columns, positions, editing = false, gesture = null, frame = null;
  const elements = new Map();
  const copy = value => JSON.parse(JSON.stringify(value));
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function screenMode() {
    return window.innerWidth <= 760 ? 'mobile' : window.innerWidth <= 1180 ? 'tablet' : 'desktop';
  }

  function minimumWidth(id) {
    if (mode === 'mobile') return ['countdown', 'photo'].includes(id) ? 2 : 4;
    return Math.min(columns, ITEMS[id].minW);
  }

  function overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function settle(layout, activeId) {
    const ordered = Object.keys(ITEMS).filter(id => id !== activeId)
      .sort((a, b) => layout[a].y - layout[b].y || layout[a].x - layout[b].x);
    const placed = activeId ? [layout[activeId]] : [];
    ordered.forEach(id => {
      const item = layout[id];
      let collision;
      while ((collision = placed.find(other => overlaps(item, other)))) item.y = collision.y + collision.h;
      placed.push(item);
    });
    return layout;
  }

  function loadPositions() {
    mode = screenMode();
    columns = mode === 'desktop' ? 26 : mode === 'tablet' ? 12 : 4;
    const saved = read()?.[mode];
    const result = {};
    Object.entries(DEFAULTS[mode]).forEach(([id, defaults]) => {
      const [x, y, w, h] = defaults;
      const candidate = saved?.[id];
      const valid = candidate && ['x', 'y', 'w', 'h'].every(key => Number.isFinite(candidate[key]));
      const value = valid ? candidate : { x, y, w, h };
      const width = clamp(Math.round(value.w), minimumWidth(id), columns);
      result[id] = { x: clamp(Math.round(value.x), 0, columns - width), y: clamp(Math.round(value.y), 0, 1000), w: width, h: clamp(Math.round(value.h), ITEMS[id].minH, 100) };
    });
    positions = settle(result);
  }

  function paint() {
    root.style.setProperty('--layout-columns', columns);
    elements.forEach((element, id) => {
      const p = positions[id];
      element.style.gridColumn = `${p.x + 1} / span ${p.w}`;
      element.style.gridRow = `${p.y + 1} / span ${p.h}`;
      element.dataset.layoutWidth = String(p.w);
      element.dataset.layoutHeight = String(p.h);
      element.querySelector('[data-layout-resize]')?.setAttribute('aria-label', `调整${ITEMS[id].label}大小，当前宽${p.w}格、高${p.h}格；使用方向键调整`);
    });
  }

  function persist() {
    const current = read();
    write({ ...(current && typeof current === 'object' && !Array.isArray(current) ? current : {}), [mode]: copy(positions) });
  }

  function announce(message) {
    document.querySelector('#layoutAnnouncement').textContent = message;
  }

  function decorate(element, id) {
    element.classList.add('layout-module');
    element.dataset.layoutId = id;
    if (element.querySelector(':scope > .layout-controls')) return;
    const controls = document.createElement('div');
    controls.className = 'layout-controls';
    const drag = document.createElement('button');
    drag.type = 'button';
    drag.dataset.layoutDrag = id;
    drag.className = 'layout-drag';
    drag.textContent = `⠿ ${ITEMS[id].label}`;
    drag.title = '拖动调整位置，也可以使用方向键';
    drag.setAttribute('aria-label', `移动${ITEMS[id].label}，使用方向键调整位置`);
    controls.appendChild(drag);
    element.appendChild(controls);
    const resize = document.createElement('button');
    resize.type = 'button';
    resize.dataset.layoutResize = id;
    resize.className = 'layout-resize';
    resize.textContent = '◢';
    resize.title = '拖动调整大小，也可以使用方向键';
    element.appendChild(resize);
  }

  function refresh() {
    if (!root) return;
    if (gesture) finish(false);
    elements.clear();
    Object.entries(ITEMS).forEach(([id, item]) => {
      const element = root.querySelector(item.selector);
      if (!element) return;
      decorate(element, id);
      elements.set(id, element);
    });
    loadPositions();
    paint();
  }

  function applyDelta(base, id, kind, dx, dy) {
    const next = copy(base);
    const item = next[id];
    if (kind === 'drag') {
      item.x = clamp(item.x + dx, 0, columns - item.w);
      item.y = clamp(item.y + dy, 0, 1000);
    } else {
      item.w = clamp(item.w + dx, minimumWidth(id), columns - item.x);
      item.h = clamp(item.h + dy, ITEMS[id].minH, 100);
    }
    positions = settle(next, id);
    paint();
  }

  function move(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    gesture.clientX = event.clientX;
    gesture.clientY = event.clientY;
    if (!frame) frame = requestAnimationFrame(updateGesture);
  }

  function updateGesture() {
    frame = null;
    if (!gesture) return;
    const g = gesture;
    const dx = Math.round((g.clientX - g.startX) / g.columnStep);
    const dy = Math.round((g.clientY - g.startY + window.scrollY - g.startScroll) / (ROW + GAP));
    applyDelta(g.base, g.id, g.kind, dx, dy);
    // Keep long pages usable while dragging with either a mouse or a touch screen.
    const scroll = g.clientY > window.innerHeight - 45 ? 12 : g.clientY < 45 ? -12 : 0;
    if (scroll) {
      const previous = window.scrollY;
      window.scrollBy(0, scroll);
      if (window.scrollY !== previous) frame = requestAnimationFrame(updateGesture);
    }
  }

  function finish(commit) {
    if (!gesture) return;
    if (frame) cancelAnimationFrame(frame);
    frame = null;
    const previous = gesture;
    gesture = null;
    if (!commit) positions = previous.base;
    elements.get(previous.id)?.classList.remove('layout-active');
    if (previous.handle.hasPointerCapture(previous.pointerId)) previous.handle.releasePointerCapture(previous.pointerId);
    paint();
    if (commit) {
      persist();
      announce(`${ITEMS[previous.id].label}的布局已保存`);
    }
  }

  function init(options) {
    root = document.querySelector('.layout');
    read = options.read;
    write = options.write;
    root.classList.add('dashboard-layout');
    refresh();
    document.querySelector('#btnLayout').addEventListener('click', () => {
      finish(true);
      editing = !editing;
      root.classList.toggle('layout-editing', editing);
      document.querySelector('#btnLayout').textContent = editing ? '完成调整' : '调整布局';
      document.querySelector('#btnLayout').setAttribute('aria-pressed', String(editing));
      document.querySelector('#layoutToolbar').hidden = !editing;
    });
    document.querySelector('#btnResetLayout').addEventListener('click', () => {
      finish(false);
      const current = { ...(read() || {}) };
      delete current[mode];
      write(current);
      refresh();
      announce('当前屏幕的布局已恢复默认');
    });
    root.addEventListener('pointerdown', event => {
      const handle = event.target.closest('[data-layout-drag], [data-layout-resize]');
      if (!editing || !handle || event.button !== 0 || gesture) return;
      event.preventDefault();
      event.stopPropagation();
      handle.focus({ preventScroll: true });
      const id = handle.dataset.layoutDrag || handle.dataset.layoutResize;
      gesture = { id, kind: handle.hasAttribute('data-layout-drag') ? 'drag' : 'resize', handle, pointerId: event.pointerId, base: copy(positions), startX: event.clientX, startY: event.clientY, clientX: event.clientX, clientY: event.clientY, startScroll: window.scrollY, columnStep: (root.clientWidth + GAP) / columns };
      handle.setPointerCapture(event.pointerId);
      elements.get(id).classList.add('layout-active');
    }, true);
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerup', event => {
      if (gesture && event.pointerId === gesture.pointerId) {
        move(event);
        if (frame) cancelAnimationFrame(frame);
        updateGesture();
        finish(true);
      }
    });
    root.addEventListener('pointercancel', () => finish(false));
    root.addEventListener('lostpointercapture', () => finish(false));
    root.addEventListener('click', event => {
      if (event.target.closest('[data-layout-drag], [data-layout-resize]')) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
    root.addEventListener('keydown', event => {
      if (event.key === 'Escape' && gesture) { finish(false); event.stopPropagation(); return; }
      const handle = event.target.closest('[data-layout-drag], [data-layout-resize]');
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!editing || !handle || !delta) return;
      event.preventDefault();
      event.stopPropagation();
      const id = handle.dataset.layoutDrag || handle.dataset.layoutResize;
      applyDelta(positions, id, handle.hasAttribute('data-layout-drag') ? 'drag' : 'resize', ...delta);
      persist();
      announce(`${ITEMS[id].label}的布局已保存`);
    });
    window.addEventListener('resize', () => {
      if (mode !== screenMode()) refresh();
      else if (gesture) finish(false);
    });
    window.addEventListener('pagehide', () => finish(true));
  }

  return { init, refresh };
})();
