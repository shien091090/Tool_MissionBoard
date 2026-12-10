import { app, BrowserWindow, screen } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WIDTH = 340;

function createWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  const win = new BrowserWindow({
    width: WIDTH,
    height: workArea.height,
    x: workArea.x + workArea.width - WIDTH,
    y: workArea.y,
    transparent: true,
    frame: false,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
  // 定期重新宣告置頂, 避免被其他置頂視窗蓋過
  setInterval(() => {
    if (!win.isDestroyed()) win.moveTop();
  }, 5000);
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
