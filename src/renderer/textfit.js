// 任務名稱兩行限制: 用隱藏量測元素(字體、寬度、行高與輸入框相同)判斷排版是否超過兩行
import { clampToLines } from '../core/textLimit.js';

const COPY = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight',
  'letterSpacing', 'wordBreak', 'overflowWrap', 'fontFeatureSettings', 'fontKerning'];
let meter = null;

function getMeter() {
  if (!meter) {
    meter = document.createElement('div');
    meter.className = 'text-meter';
    meter.setAttribute('aria-hidden', 'true');
    document.body.appendChild(meter);
  }
  return meter;
}

// 以元素 el(輸入框或名稱文字)的字體與內容寬度建立量測函式
export function measurerFor(el) {
  const cs = getComputedStyle(el);
  const m = getMeter();
  for (const k of COPY) m.style[k] = cs[k];
  const width = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  m.style.width = `${width}px`;
  const lineHeight = parseFloat(cs.lineHeight);
  const height = (s) => {
    m.textContent = `${s}​`;
    return m.offsetHeight;
  };
  return {
    lineHeight,
    height,
    fits: (s) => height(s) <= lineHeight * 2 + 1,
  };
}

const oneLine = (s) => s.replace(/\r?\n/g, ' ');

// 綁在 textarea 上: 超過兩行就不接受新輸入(含貼上: 只留放得下的部分), 並依行數調整高度
// 與上一次接受的內容比對出「這次插入的字」, 只截這段, 原本的字不動
export function attachTwoLineLimit(ta, onChange = () => {}) {
  let prev = ta.value;
  let composing = false;

  const fitHeight = () => {
    const { height } = measurerFor(ta);
    ta.style.height = `${height(ta.value)}px`;
  };

  function enforce() {
    const { fits } = measurerFor(ta);
    const value = oneLine(ta.value);
    let result = value;
    let caret = null;
    if (!fits(value)) {
      let p = 0;
      while (p < prev.length && p < value.length && prev[p] === value[p]) p++;
      let q = 0;
      while (q < prev.length - p && q < value.length - p
        && prev[prev.length - 1 - q] === value[value.length - 1 - q]) q++;
      const head = value.slice(0, p);
      const tail = value.slice(value.length - q);
      if (fits(head + tail)) {
        const kept = clampToLines(value.slice(p, value.length - q), (x) => fits(head + x + tail));
        result = head + kept + tail;
        caret = head.length + kept.length;
      } else {
        result = clampToLines(value, fits);
        caret = result.length;
      }
    }
    if (result !== ta.value) {
      if (caret == null) caret = ta.selectionStart;
      ta.value = result;
      ta.setSelectionRange(caret, caret);
    }
    prev = ta.value;
    fitHeight();
    onChange(ta.value);
  }

  ta.addEventListener('compositionstart', () => { composing = true; });
  ta.addEventListener('compositionend', () => { composing = false; enforce(); });
  ta.addEventListener('input', (e) => { if (!composing && !e.isComposing) enforce(); });

  return {
    // 程式改了 value 後呼叫, 重設比對基準與高度
    reset() { prev = ta.value; fitHeight(); },
  };
}
