import { app, BrowserWindow, ipcMain, screen } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, save, normalize } from './store.js';
import { clampToDisplays, nearestEdge, widenLeft } from './geometry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_WIDTH = 340;
const HANDLE_W = 48;
const HANDLE_H = 140;
const MIN_HEIGHT = 200;
const PERSIST_DELAY_MS = 300;

let win = null;
let state = null;
let dataFile = null;
let pending = false; // 記憶體中的狀態尚未成功寫入磁碟
let persistTimer = null;
let scalePct = 100;
let collapsed = false;
let collapsedEdge = null; // 收合時貼的螢幕邊緣: 'left' | 'right'; 展開時 null
let expandedBounds = null; // 收合前(或收合中)展開狀態的視窗位置與大小(不含額外寬度)
let extraCss = 0; // 彈出視窗需要的額外寬度(CSS px), 往左加寬、右緣不動

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const scaledWidth = () => Math.round((BASE_WIDTH * scalePct) / 100);
const extraScreen = () => Math.round((extraCss * scalePct) / 100);

function flush() {
  if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
  if (!pending || !state) return;
  try {
    save(dataFile, state);
    pending = false;
  } catch (err) {
    console.error('save failed', err);
  }
}

function displayFor(bounds) {
  return screen.getDisplayMatching(bounds);
}

function heightFor(x, y, width) {
  const { workArea } = displayFor({ x, y, width, height: MIN_HEIGHT });
  return Math.max(MIN_HEIGHT, workArea.y + workArea.height - y);
}

function schedulePersistPos() {
  pending = true;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(flush, PERSIST_DELAY_MS);
}

function createWindow() {
  state = load(dataFile);
  scalePct = isNum(state.settings.scale) ? Math.min(150, Math.max(70, state.settings.scale)) : 100;
  const width = scaledWidth();
  const displays = screen.getAllDisplays();
  const primaryIndex = Math.max(0, displays.findIndex((d) => d.id === screen.getPrimaryDisplay().id));
  const pos = clampToDisplays(state.ui.pos, width, displays, primaryIndex);
  const height = heightFor(pos.x, pos.y, width);
  expandedBounds = { x: pos.x, y: pos.y, width, height };

  win = new BrowserWindow({
    ...expandedBounds,
    transparent: true,
    frame: false,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      autoplayPolicy: 'no-user-gesture-required', // 鬧鐘到點回來時沒有使用者操作, 也要能出聲
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.webContents.on('did-start-loading', () => {
    if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(true, { forward: true });
  });
  win.webContents.on('did-finish-load', () => {
    win.webContents.setZoomFactor(scalePct / 100);
  });
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
  if (state.ui.collapsed === true) applyCollapsed(true);
  // 定期重新宣告置頂, 避免被其他置頂視窗蓋過
  setInterval(() => {
    if (win && !win.isDestroyed()) win.moveTop();
  }, 5000);
}

function applyCollapsed(on) {
  if (!win || win.isDestroyed()) return;
  collapsed = on;
  state.ui.collapsed = on;
  if (on) {
    let cur = win.getBounds();
    if (extraCss) {
      // 收合前先拿掉額外寬度, 記住的是原本的小卡欄位置
      const base = scaledWidth();
      cur = { ...cur, x: cur.x + cur.width - base, width: base };
      extraCss = 0;
    }
    expandedBounds = { ...cur };
    const { workArea } = displayFor(cur);
    const side = nearestEdge(cur, workArea) === 'left' ? 'left' : 'right';
    collapsedEdge = side;
    const x = side === 'left' ? workArea.x : workArea.x + workArea.width - HANDLE_W;
    win.setBounds({ x, y: cur.y, width: HANDLE_W, height: HANDLE_H });
  } else {
    collapsedEdge = null;
    const width = scaledWidth();
    const { workArea } = displayFor(win.getBounds());
    const x = Math.min(expandedBounds.x, workArea.x + workArea.width - width);
    const y = expandedBounds.y;
    win.setBounds({ x: Math.max(workArea.x, x), y, width, height: heightFor(x, y, width) });
  }
  state.ui.pos = { x: expandedBounds.x, y: expandedBounds.y };
  pending = true;
  flush();
}

ipcMain.handle('tb:load', () => state);

ipcMain.handle('tb:save', (_e, incoming) => {
  if (incoming === null || typeof incoming !== 'object' || Array.isArray(incoming)) return;
  const prevUi = state.ui;
  const next = normalize(incoming);
  state = { ...next, ui: { ...next.ui, pos: prevUi.pos, collapsed: collapsed } };
  pending = true;
  flush();
});

ipcMain.on('tb:setIgnoreMouse', (_e, ignore) => {
  if (typeof ignore !== 'boolean' || !win || win.isDestroyed()) return;
  if (ignore) win.setIgnoreMouseEvents(true, { forward: true });
  else win.setIgnoreMouseEvents(false);
});

ipcMain.on('tb:moveBy', (_e, dx, dy) => {
  if (!isNum(dx) || !isNum(dy) || !win || win.isDestroyed()) return;
  const b = win.getBounds();
  if (collapsed) {
    // 收合時把手固定貼邊, 只允許上下移動
    const y = b.y + Math.round(dy);
    win.setPosition(b.x, y);
    expandedBounds = { ...expandedBounds, y };
    state.ui.pos = { x: expandedBounds.x, y };
  } else {
    const x = b.x + Math.round(dx);
    const y = b.y + Math.round(dy);
    win.setBounds({ x, y, width: b.width, height: heightFor(x, y, b.width) });
    const baseX = x + extraScreen(); // 存的是小卡欄的位置, 不含額外寬度
    expandedBounds = { ...expandedBounds, x: baseX, y };
    state.ui.pos = { x: baseX, y };
  }
  schedulePersistPos();
});

// 回傳收合後貼的邊緣('left' | 'right'), 展開或參數不合法時回傳目前狀態(展開 = null)
ipcMain.handle('tb:setCollapsed', (_e, on) => {
  if (typeof on === 'boolean' && on !== collapsed) applyCollapsed(on);
  return collapsed ? collapsedEdge : null;
});

// renderer 啟動時查詢: 上次關閉時是收合的, main 已在建立視窗時收合
ipcMain.handle('tb:getCollapsed', () => ({ collapsed, edge: collapsed ? collapsedEdge : null }));

ipcMain.on('tb:setScale', (_e, pct) => {
  if (!isNum(pct) || !win || win.isDestroyed()) return;
  const baseWas = scaledWidth(); // 縮放前小卡欄寬(不含額外寬度)
  scalePct = Math.min(150, Math.max(70, pct));
  win.webContents.setZoomFactor(scalePct / 100);
  if (collapsed) return; // 收合中先記住, 展開時套用
  const b = win.getBounds();
  const baseX0 = b.x + b.width - baseWas; // 縮放前小卡欄的左緣
  const width = scaledWidth();
  const { workArea } = displayFor(b);
  const x = Math.min(baseX0, workArea.x + workArea.width - width);
  const total = width + extraScreen();
  win.setBounds({ x: x - extraScreen(), y: b.y, width: total, height: heightFor(x, b.y, width) });
  expandedBounds = { x, y: b.y, width, height: win.getBounds().height };
  state.ui.pos = { x, y: b.y };
  schedulePersistPos();
});

// 彈出視窗(鬧鐘選單、時鐘、設定卡)需要空間時, 視窗往左加寬 px(CSS px × 縮放), 右緣不動; 0 = 還原
ipcMain.on('tb:setExtraWidth', (_e, px) => {
  if (!isNum(px) || px < 0 || px > 600 || !win || win.isDestroyed()) return;
  if (collapsed) return;
  extraCss = Math.round(px);
  win.setBounds(widenLeft(win.getBounds(), scaledWidth() + extraScreen()));
});

ipcMain.on('tb:setAutoStart', (_e, on) => {
  if (typeof on !== 'boolean') return;
  if (state) state.settings.autoStart = on;
  if (!app.isPackaged) return; // 開發模式不註冊 electron.exe
  app.setLoginItemSettings({ openAtLogin: on });
});

ipcMain.on('tb:quit', () => app.quit());

app.on('before-quit', flush);
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(() => {
    dataFile = path.join(app.getPath('userData'), 'data.json');
    createWindow();
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: state.settings.autoStart !== false });
    }
  });
}
app.on('window-all-closed', () => app.quit());
