// 狀態容器: 讀檔、dispatch(套用 → 重畫 → 300ms 節流存檔)、定時 tick、滑鼠穿透判斷
import {
  emptyState, addTask, renameTask, deleteTask, completeTask, tick, clearNew,
} from '../core/model.js';
import { resetGrowth } from '../core/growth.js';
import { renderStack } from './cards.js';
import { attachDrag } from './dragdrop.js';
import { openAlarmMenu, closeAlarm } from './alarm.js';
import {
  initPanels, syncPanels, closePanels, toggleHidden, toggleSettings, collapse, showCollapsed,
} from './panels.js';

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
  // 不透明度只套在小卡欄(膠囊鈕、小卡、隱藏中按鈕); 彈出框與設定卡掛在 body 底下, 不受影響
  root.style.opacity = String((state.settings?.opacity ?? 100) / 100);
  syncPanels(state);
  refreshHit();
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, SAVE_DELAY_MS);
}

// 立即存檔並等它完成(關閉程式前用)
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  return Promise.resolve(api.save(state));
}

function flushSave() {
  if (saveTimer == null) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  Promise.resolve(api.save(state)).catch((err) => console.error('save failed', err));
}

const mapTask = (s, id, f) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? f(t) : t)) });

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
  onCollapse() { collapse(); },
  onOpenSettings() { toggleSettings(); },
  onAlarm(taskId, cardEl) {
    closePanels(); // 彈出框一次只開一個
    openAlarmMenu(cardEl, taskId, dispatch, {
      setExtraWidth: (px) => api.setExtraWidth?.(px),
      onRefreshHit: () => refreshHit(),
    });
  },
  onOpenHidden() { toggleHidden(); },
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

initPanels({
  getState, dispatch, api, saveNow,
  onRefreshHit: () => refreshHit(),
  onTick: () => doTick(),
  beforeOpen: () => closeAlarm(),
});

// ---------- 啟動 ----------

async function start() {
  const loaded = await api.load();
  if (loaded && Array.isArray(loaded.tasks)) state = loaded;
  // 上次是收合狀態: main 建立視窗時已縮成把手, 這裡只要切換畫面
  const c = await api.getCollapsed?.();
  if (c?.collapsed) showCollapsed(c.edge);
  doTick();
  setInterval(doTick, TICK_MS);
  window.addEventListener('beforeunload', flushSave);
  if (demo) window.__tb = { getState, dispatch }; // 示範模式給截圖腳本檢查狀態用
  document.body.dataset.ready = '1';
}

start();
