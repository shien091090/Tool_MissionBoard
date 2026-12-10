// 狀態容器: 讀檔、dispatch(套用 → 重畫 → 300ms 節流存檔)、定時 tick、滑鼠穿透判斷
import {
  emptyState, addTask, renameTask, deleteTask, completeTask, tick, clearNew,
} from '../core/model.js';
import { resetGrowth } from '../core/growth.js';
import { renderStack } from './cards.js';
import { attachDrag } from './dragdrop.js';
import { openAlarmMenu } from './alarm.js';

const TICK_MS = 15_000;
const SAVE_DELAY_MS = 300;

const demo = new URLSearchParams(location.search).get('demo');
// 示範模式才載入示範資料, 正式執行不會載入
const api = demo ? (await import('./demo.js')).demoApi(demo) : window.taskboard;
const root = document.getElementById('board');

let state = emptyState();
let saveTimer = null;
const collapsedMains = new Set(); // 收合中的主任務 id, 只存在記憶體(預設展開)
let renderPending = false;         // 拖曳中先不重畫, 放開後補畫
const drag = attachDrag(root, () => state, (fn) => dispatch(fn), {
  collapsed: collapsedMains,
  onRefreshHit: () => refreshHit(),
  onEnd: () => { if (renderPending) render(); },
});

export function getState() {
  return state;
}

export function dispatch(fn) {
  const next = fn(state);
  if (!next || next === state) return;
  state = next;
  render();
  scheduleSave();
}

export function render() {
  if (drag.isDragging()) { renderPending = true; return; }
  renderPending = false;
  renderStack(root, state, handlers, { now: Date.now(), collapsed: collapsedMains });
  refreshHit();
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, SAVE_DELAY_MS);
}

function flushSave() {
  if (saveTimer == null) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  Promise.resolve(api.save(state)).catch((err) => console.error('save failed', err));
}

const mapTask = (s, id, f) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? f(t) : t)) });

// 之後的 Task 接手的 handler: onCollapse / onOpenSettings / onOpenHidden
export const handlers = {
  onAdd(title) { dispatch((s) => addTask(s, title, Date.now())); },
  onComplete(id, _cardEl) { dispatch((s) => completeTask(s, id, Date.now())); },
  onRename(id, title) { dispatch((s) => renameTask(s, id, title)); },
  onDelete(id) { collapsedMains.delete(id); dispatch((s) => deleteTask(s, id)); },
  onResetGrowth(id) { dispatch((s) => mapTask(s, id, (t) => resetGrowth(t, Date.now()))); },
  onClearNew(id) { dispatch((s) => clearNew(s, id)); },
  onToggleExpand(id) {
    if (collapsedMains.has(id)) collapsedMains.delete(id);
    else collapsedMains.add(id);
    render();
  },
  onMoveBy(dx, dy) {
    // 事件座標是縮放後的 CSS px, 換回螢幕 px
    const k = (state.settings?.scale ?? 100) / 100;
    api.moveBy(Math.round(dx * k), Math.round(dy * k));
  },
  onCollapse() {},                                  // Task 10
  onOpenSettings() {},                              // Task 10
  onAlarm(taskId, cardEl) {
    openAlarmMenu(cardEl, taskId, dispatch, {
      setExtraWidth: (px) => api.setExtraWidth?.(px),
      onRefreshHit: () => refreshHit(),
    });
  },
  onOpenHidden() {},                                // Task 10
  onDragStart(taskId, cardEl, pointerEvent) { drag.start(taskId, cardEl, pointerEvent); },
  // 版面變了但游標沒動(關選單、關新增框、拖曳結束…)時重算滑鼠穿透
  onRefreshHit() { refreshHit(); },
};

// ---------- tick ----------

function doTick() {
  const { state: next, woke } = tick(state, Date.now());
  if (woke.length || next.completed.length !== state.completed.length) dispatch(() => next);
  else render(); // 成長圖示跟著時間更新
}

// ---------- 滑鼠穿透: 游標在 .hit 上才接收滑鼠 ----------

let ignoring = true; // main 啟動時預設穿透
let mouse = null;

function setIgnore(v) {
  if (v === ignoring) return;
  ignoring = v;
  api.setIgnoreMouse(v);
}

// 拖曳中(body 帶 data-capturing)一律接收滑鼠
function refreshHit() {
  if (document.body.dataset.capturing) { setIgnore(false); return; }
  if (!mouse) return;
  const target = document.elementFromPoint(mouse.x, mouse.y);
  setIgnore(!target?.closest('.hit'));
}

document.addEventListener('mousemove', (e) => {
  mouse = { x: e.clientX, y: e.clientY };
  refreshHit();
});
document.documentElement.addEventListener('mouseleave', () => {
  mouse = null;
  if (!document.body.dataset.capturing) setIgnore(true);
});

// ---------- 啟動 ----------

async function start() {
  const loaded = await api.load();
  if (loaded && Array.isArray(loaded.tasks)) state = loaded;
  doTick();
  setInterval(doTick, TICK_MS);
  window.addEventListener('beforeunload', flushSave);
  document.body.dataset.ready = '1';
}

start();
