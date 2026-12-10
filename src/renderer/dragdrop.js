// 拖曳: 落點判斷(純函式, node 可測)+ 指標拖曳互動(只在呼叫時碰 DOM)
import { applyDrop } from '../core/drop.js';

const EDGE = 0.25;          // 上下各 25% 算「排到前/後」, 中間 50% 算「疊上去」
const THRESHOLD = 4;        // 移動超過幾 px 才算開始拖
const SCROLL_EDGE = 40;     // 距離任務區上下緣幾 px 內自動捲動
const SCROLL_MAX = 14;      // 每格畫面最多捲幾 px
const OUTSIDE_MARGIN = 24;  // 超出任務區多少算「放到外面」= 取消
const FLIP_MS = 180;
const CHILD_INDENT = 22;

const ROW_SEL = '.row[data-key]';

// 找出 y 所在的列與區段。rows 為畫面上看得到的列(顯示順序), parentId 是畫面上的主任務
function locate(rows, y, dragId) {
  if (!rows.length) return null;
  const i = rows.findIndex((r, k) => k === rows.length - 1 || y < rows[k + 1].top);
  const r = rows[i];
  if (r.id === dragId || r.parentId === dragId) return null;
  const rel = (y - r.top) / r.height;
  const zone = rel < EDGE ? 'before' : rel > 1 - EDGE ? 'after' : 'onto';
  return { index: i, zone, target: targetFor(rows, i, zone) };
}

function targetFor(rows, i, zone) {
  const r = rows[i];
  const next = rows[i + 1];
  if (zone === 'onto') return { kind: 'onto', id: r.id };
  if (zone === 'before') return { kind: 'between', parentId: r.depth ? r.parentId : null, beforeId: r.id };
  if (r.depth) {
    const sibling = next && next.depth && next.parentId === r.parentId;
    return { kind: 'between', parentId: r.parentId, beforeId: sibling ? next.id : null };
  }
  if (next && next.depth && next.parentId === r.id) return { kind: 'between', parentId: r.id, beforeId: next.id };
  const nextTop = rows.slice(i + 1).find((x) => !x.depth);
  return { kind: 'between', parentId: null, beforeId: nextTop ? nextTop.id : null };
}

export function resolveDropTarget(rows, y, dragId) {
  return locate(rows, y, dragId)?.target ?? null;
}

// ---------- 互動 ----------

// stackEl: 小卡的外框(含 .list);回傳 start(taskId, cardEl, pointerEvent), 接在把手的 pointerdown
// opts: { collapsed?: Set<id>, onRefreshHit?(), onEnd?() }
export function attachDrag(stackEl, getState, dispatch, opts = {}) {
  let session = null;

  function start(taskId, cardEl, e) {
    if (session || e.button !== 0) return;
    const handle = cardEl.querySelector('.handle') ?? cardEl;
    const list = stackEl.querySelector('.list');
    if (!list) return;
    e.preventDefault();
    try { handle.setPointerCapture(e.pointerId); } catch { /* 合成事件沒有真的指標可抓 */ }
    document.body.dataset.capturing = '1';
    session = {
      taskId, handle, list, wrap: list.parentElement, pointerId: e.pointerId,
      startY: e.clientY, startX: e.clientX, y: e.clientY, x: e.clientX,
      active: false, startScroll: list.scrollTop, hit: null, raf: 0,
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onCancel);
    handle.addEventListener('lostpointercapture', onCancel);
    document.addEventListener('keydown', onKey, true);
  }

  function rowEls(list) {
    return [...list.querySelectorAll(ROW_SEL)];
  }

  function begin() {
    const s = session;
    s.active = true;
    document.body.dataset.dragging = '1';
    const els = rowEls(s.list);
    s.rows = els.map((el) => ({
      id: el.dataset.key,
      parentId: el.classList.contains('child') ? displayParent(els, el) : null,
      depth: el.classList.contains('child') ? 1 : 0,
      top: el.offsetTop,
      height: el.offsetHeight,
      el,
    }));
    s.lifted = s.rows.filter((r) => r.id === s.taskId || r.parentId === s.taskId).map((r) => r.el);
    s.lifted.forEach((el) => el.classList.add('lifting'));
    s.line = document.createElement('div');
    s.line.className = 'drop-line';
    s.line.innerHTML = '<span class="drop-bar"></span><span class="drop-text">放開＝排到這裡</span>';
    s.line.hidden = true;
    s.wrap.appendChild(s.line);
    s.raf = requestAnimationFrame(frame);
  }

  function onMove(e) {
    const s = session;
    if (!s || e.pointerId !== s.pointerId) return;
    s.x = e.clientX;
    s.y = e.clientY;
    if (!s.active && Math.hypot(s.x - s.startX, s.y - s.startY) < THRESHOLD) return;
    if (!s.active) begin();
    update();
  }

  // 每格畫面: 邊緣自動捲動, 並重算浮起位置與落點
  function frame() {
    const s = session;
    if (!s?.active) return;
    const rect = s.list.getBoundingClientRect();
    let dy = 0;
    if (s.y < rect.top + SCROLL_EDGE) dy = -Math.min(1, (rect.top + SCROLL_EDGE - s.y) / SCROLL_EDGE);
    else if (s.y > rect.bottom - SCROLL_EDGE) dy = Math.min(1, (s.y - (rect.bottom - SCROLL_EDGE)) / SCROLL_EDGE);
    if (dy) {
      const before = s.list.scrollTop;
      s.list.scrollTop = before + dy * SCROLL_MAX;
      if (s.list.scrollTop !== before) update();
    }
    s.raf = requestAnimationFrame(frame);
  }

  function update() {
    const s = session;
    const offset = s.y - s.startY + (s.list.scrollTop - s.startScroll);
    s.lifted.forEach((el) => { el.style.transform = `translateY(${offset}px)`; });

    const rect = s.list.getBoundingClientRect();
    const outside = s.x < rect.left - OUTSIDE_MARGIN || s.x > rect.right + OUTSIDE_MARGIN
      || s.y < rect.top - OUTSIDE_MARGIN || s.y > rect.bottom + OUTSIDE_MARGIN;
    const contentY = s.y - rect.top + s.list.scrollTop;
    setHit(outside ? null : locate(s.rows, contentY, s.taskId));
  }

  function setHit(hit) {
    const s = session;
    const prevOnto = s.hit?.zone === 'onto' ? s.rows[s.hit.index].el : null;
    const nextOnto = hit?.zone === 'onto' ? s.rows[hit.index].el : null;
    if (prevOnto !== nextOnto) {
      prevOnto?.querySelector('.card')?.classList.remove('drop-onto');
      nextOnto?.querySelector('.card')?.classList.add('drop-onto');
    }
    s.hit = hit;
    s.lifted.forEach((el) => el.classList.toggle('as-child', hit?.zone === 'onto'));
    if (!hit || hit.zone === 'onto') { s.line.hidden = true; return; }
    placeLine(hit);
  }

  function placeLine(hit) {
    const s = session;
    const r = s.rows[hit.index];
    const gap = 8;
    const y = hit.zone === 'before' ? r.top - gap / 2 : r.top + r.height + gap / 2;
    const ref = r.el;
    const right = ref.offsetLeft + ref.offsetWidth;
    const col = ref.offsetWidth + (r.depth ? CHILD_INDENT : 0);
    const indent = hit.target.parentId != null ? CHILD_INDENT : 0;
    const line = s.line;
    line.hidden = false;
    line.style.left = `${s.list.offsetLeft + right - col + indent}px`;
    line.style.width = `${col - indent}px`;
    line.style.top = `${s.list.offsetTop + y - s.list.scrollTop}px`;
  }

  function onKey(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    finish(false);
  }
  function onUp(e) { if (session && e.pointerId === session.pointerId) finish(true); }
  function onCancel() { if (session) finish(false); }

  function finish(commit) {
    const s = session;
    session = null;
    const { handle } = s;
    handle.removeEventListener('pointermove', onMove);
    handle.removeEventListener('pointerup', onUp);
    handle.removeEventListener('pointercancel', onCancel);
    handle.removeEventListener('lostpointercapture', onCancel);
    document.removeEventListener('keydown', onKey, true);
    if (handle.hasPointerCapture?.(s.pointerId)) handle.releasePointerCapture(s.pointerId);
    cancelAnimationFrame(s.raf);

    if (s.active) {
      const target = commit ? s.hit?.target ?? null : null;
      s.line.remove();
      s.list.querySelectorAll('.drop-onto').forEach((c) => c.classList.remove('drop-onto'));
      const first = measure(s.list);
      s.lifted.forEach((el) => { el.classList.remove('lifting', 'as-child'); el.style.transform = ''; });
      delete document.body.dataset.dragging;
      if (target) {
        if (target.kind === 'onto') {
          const dest = getState().tasks.find((t) => t.id === target.id);
          if (dest) opts.collapsed?.delete(dest.parentId ?? dest.id);
        }
        opts.collapsed?.delete(s.taskId);
        dispatch((st) => applyDrop(st, s.taskId, target));
      }
      opts.onEnd?.();
      flip(s.list, first);
    }
    delete document.body.dataset.capturing;
    opts.onRefreshHit?.();
  }

  return { start, isDragging: () => !!session?.active, cancel: () => session && finish(false) };
}

// 子任務列的畫面主任務 = 往上找最近的最上層列
function displayParent(els, el) {
  for (let i = els.indexOf(el) - 1; i >= 0; i--) {
    if (!els[i].classList.contains('child')) return els[i].dataset.key;
  }
  return null;
}

function measure(list) {
  const m = new Map();
  for (const el of list.querySelectorAll(ROW_SEL)) m.set(el.dataset.key, el.getBoundingClientRect().top);
  return m;
}

// FLIP: 從放開前的位置平滑移到新位置
function flip(list, first) {
  for (const el of list.querySelectorAll(ROW_SEL)) {
    const from = first.get(el.dataset.key);
    if (from == null) continue;
    const dy = from - el.getBoundingClientRect().top;
    if (Math.abs(dy) < 0.5) continue;
    el.animate(
      [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }],
      { duration: FLIP_MS, easing: 'cubic-bezier(.2,.7,.3,1)' },
    );
  }
}
