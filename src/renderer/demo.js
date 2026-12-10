// ?demo=1 / ?demo=2(20+ 筆): 記憶體中的示範資料與假的 window.taskboard, 不碰真實存檔
import { emptyState } from '../core/model.js';

const M = 60_000;
const HR = 60 * M;

function task(id, title, ageMs, now, extra = {}) {
  return {
    id, title, parentId: null, growthStart: now - ageMs, frozenMs: 0,
    hiddenAt: null, hiddenUntil: null, hiddenBy: null, isNew: false, ...extra,
  };
}

export function demoState(variant, now = Date.now()) {
  const tasks = [
    task('m1', '頒獎動畫收尾', 3.5 * HR, now),
    task('c1', '找勝利音效', 40 * M, now, { parentId: 'm1' }),
    task('c2', '彩帶粒子調慢一點', 5 * M, now, { parentId: 'm1' }),
    task('n1', '回覆美術風格回饋，順便確認角色立繪的尺寸規格', 6 * HR, now, { isNew: true }),
    task('m2', '整理下一波遊戲名單', 30 * HR, now),
    task('c3', '列出候選', 2 * HR, now, { parentId: 'm2' }),
    task('t1', '訂下週會議室', 2 * M, now),
    task('t2', '寄出季度報表給財務，附上上個月的對帳單', 40 * HR, now),
    task('h1', '跟美術對素材規格', 1 * HR, now, { hiddenAt: now - 10 * M, hiddenUntil: now + 20 * M }),
  ];
  if (variant === '2') {
    for (let i = 1; i <= 18; i++) tasks.push(task(`x${i}`, `示範任務第 ${i} 項`, i * 2 * HR, now));
  }
  return { ...emptyState(), tasks };
}

export function demoApi(variant) {
  let saved = demoState(variant);
  return {
    load: async () => saved,
    save: async (s) => { saved = s; },
    setIgnoreMouse() {},
    moveBy() {},
    setCollapsed() {},
    setScale() {},
    // 示範模式無法真的加寬視窗: 記下最後一次要求的寬度與呼叫紀錄, 截圖時用 --width 模擬
    setExtraWidth(px) {
      window.__extraWidth = px;
      (window.__extraWidthCalls ||= []).push(px);
    },
    setAutoStart() {},
    quit() {},
  };
}
