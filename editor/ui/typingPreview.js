import { isMobilePhoneDevice } from '../../src/core/viewportCoords.js';

const TYPING_PREVIEW_ID = 'm3d-typing-preview';
const TYPING_PREVIEW_STYLE_ID = 'm3d-typing-preview-styles';

const SKIP_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'button',
  'submit',
  'reset',
  'image',
  'hidden',
  'date',
  'time',
  'datetime-local',
  'month',
  'week',
]);

const TYPE_BADGES_ES = {
  text: 'TEXTO',
  search: 'BUSCAR',
  number: 'NÚM',
  email: 'EMAIL',
  url: 'URL',
  tel: 'TEL',
  password: 'CLAVE',
  textarea: 'TEXTO',
  editable: 'TEXTO',
};

const TYPE_BADGES_EN = {
  text: 'TEXT',
  search: 'SEARCH',
  number: 'NUM',
  email: 'EMAIL',
  url: 'URL',
  tel: 'TEL',
  password: 'PASS',
  textarea: 'TEXT',
  editable: 'TEXT',
};

const _protectedBlurTargets = new WeakSet();

export function isTypingPreviewProtectingBlur(el) {
  return Boolean(el && _protectedBlurTargets.has(el));
}

function readLang(doc) {
  try {
    const lang = String(doc?.documentElement?.getAttribute?.('lang') || '').toLowerCase();
    return lang.startsWith('en') ? 'en' : 'es';
  } catch (_) {
    return 'es';
  }
}

function resolveElement(target) {
  if (!target) return null;
  if (target.nodeType === 3) return target.parentElement || null;
  return target;
}

export function isTypingPreviewInput(el) {
  const node = resolveElement(el);
  if (!node || node.nodeType !== 1) return false;
  if (node.disabled || node.readOnly) return false;
  if (node.getAttribute?.('readonly') !== null && node.getAttribute?.('readonly') !== undefined) {
    return false;
  }
  const tag = String(node.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (
    node.isContentEditable === true ||
    node.getAttribute?.('contenteditable') === 'true' ||
    node.getAttribute?.('contenteditable') === ''
  ) {
    return true;
  }
  if (tag === 'INPUT') {
    const type = String(node.type || node.getAttribute?.('type') || 'text').toLowerCase();
    return !SKIP_INPUT_TYPES.has(type);
  }
  return false;
}

function getInputKind(el) {
  const tag = String(el?.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return 'textarea';
  if (tag !== 'INPUT') return 'editable';
  const type = String(el.type || el.getAttribute?.('type') || 'text').toLowerCase();
  return TYPE_BADGES_ES[type] ? type : 'text';
}

function getTargetInputMode(el, kind) {
  const explicit = String(el?.getAttribute?.('inputmode') || '').trim().toLowerCase();
  if (explicit) return explicit;
  if (kind === 'number') return 'decimal';
  if (kind === 'email') return 'email';
  if (kind === 'url') return 'url';
  if (kind === 'tel') return 'tel';
  if (kind === 'search') return 'search';
  return 'text';
}

function getFieldLabel(el, doc, isEn) {
  const aria = String(el.getAttribute?.('aria-label') || '').trim();
  if (aria) return aria;

  const id = String(el.id || '').trim();
  if (id && typeof doc?.querySelector === 'function') {
    try {
      const escaped = id.replace(/["\\]/g, '\\$&');
      const lbl = doc.querySelector(`label[for="${escaped}"]`);
      const txt = String(lbl?.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) return txt;
    } catch (_) {}
  }

  if (typeof el.closest === 'function') {
    const wrapLabel = el.closest('label');
    if (wrapLabel) {
      const txt = String(wrapLabel.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) return txt;
    }
  }

  const placeholder = String(el.getAttribute?.('placeholder') || '').trim();
  if (placeholder) return placeholder;

  const title = String(el.getAttribute?.('title') || '').trim();
  if (title) return title;

  const name = String(el.getAttribute?.('name') || '').trim();
  if (name) return name;

  return isEn ? 'Field' : 'Campo';
}

function getSameOriginWindowChain(win) {
  const chain = [];
  const seen = new Set();
  let cur = win;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    chain.push(cur);
    try {
      const parent = cur.parent;
      if (!parent || parent === cur) break;
      void parent.document;
      cur = parent;
    } catch (_) {
      break;
    }
  }
  return chain;
}

function getFrameOffsetInTop(chain) {
  let offsetLeft = 0;
  let offsetTop = 0;
  for (let i = 0; i < chain.length - 1; i++) {
    const frameEl = chain[i]?.frameElement;
    if (frameEl && typeof frameEl.getBoundingClientRect === 'function') {
      try {
        const rect = frameEl.getBoundingClientRect();
        if (rect && Number.isFinite(rect.left) && Number.isFinite(rect.top)) {
          offsetLeft += rect.left + (Number(frameEl.clientLeft) || 0);
          offsetTop += rect.top + (Number(frameEl.clientTop) || 0);
        }
      } catch (_) {}
    }
  }
  return { offsetLeft, offsetTop };
}

function getViewportMetrics(doc, win) {
  const chain = getSameOriginWindowChain(win);
  const topWin = chain[chain.length - 1] || win;
  const { offsetLeft: frameOffsetLeft, offsetTop: frameOffsetTop } = getFrameOffsetInTop(chain);

  const root = doc?.documentElement || null;
  const cl = root?.classList || null;
  const isRotated90 = Boolean(cl?.contains?.('is-mobile-landscape-90'));
  const hasHorizontalClass = Boolean(cl?.contains?.('is-studio-horizontal'));

  const innerW = Number(win?.innerWidth || root?.clientWidth || 0);
  const innerH = Number(win?.innerHeight || root?.clientHeight || 0);
  const clientW = Number(root?.clientWidth || innerW || 0);
  const clientH = Number(root?.clientHeight || innerH || 0);

  const topDocEl = topWin?.document?.documentElement || null;
  const topInnerW = Number(topWin?.innerWidth || topDocEl?.clientWidth || innerW);
  const topInnerH = Number(topWin?.innerHeight || topDocEl?.clientHeight || innerH);

  const vv = topWin?.visualViewport || win?.visualViewport || null;
  const vvW = Number(vv?.width || topInnerW);
  const vvH = Number(vv?.height || topInnerH);
  const vvTop = Number(vv?.offsetTop || 0);
  const vvLeft = Number(vv?.offsetLeft || 0);
  const vkRectH = Number(
    topWin?.navigator?.virtualKeyboard?.boundingRect?.height ||
      win?.navigator?.virtualKeyboard?.boundingRect?.height ||
      0
  );
  const screenW = Number(topWin?.screen?.width || win?.screen?.width || 0);
  const screenH = Number(topWin?.screen?.height || win?.screen?.height || 0);
  const keyboardInset = Math.max(0, topInnerH - vvH, innerH - vvH, vkRectH);

  let isHorizontal = isRotated90 || hasHorizontalClass;
  if (!isHorizontal) {
    if ((innerW > 0 && innerH > 0 && innerW > innerH) || (topInnerW > 0 && topInnerH > 0 && topInnerW > topInnerH)) {
      isHorizontal = true;
    } else if (vvW > 0 && vvH > 0 && vvW > vvH) {
      isHorizontal = true;
    } else if (keyboardInset > 80 && screenW > 0 && screenH > 0) {
      const angle = Number(
        topWin?.screen?.orientation?.angle ??
          win?.screen?.orientation?.angle ??
          topWin?.orientation ??
          win?.orientation ??
          0
      );
      if (Math.abs(angle) === 90 || Math.abs(angle) === 270) {
        isHorizontal = true;
      }
    }
  }

  let hasCoarsePointer = false;
  try {
    hasCoarsePointer = Boolean((topWin || win)?.matchMedia?.('(pointer: coarse)')?.matches);
  } catch (_) {}

  const isPhone = (() => {
    try {
      return isMobilePhoneDevice({ window: topWin || win, navigator: (topWin || win)?.navigator });
    } catch (_) {
      return false;
    }
  })();

  return {
    isRotated90,
    isHorizontal,
    innerW,
    innerH,
    clientW,
    clientH,
    topInnerW,
    topInnerH,
    frameOffsetLeft,
    frameOffsetTop,
    vvW,
    vvH,
    vvTop,
    vvLeft,
    vkRectH,
    keyboardInset,
    isCompactLandscape:
      isRotated90 ||
      isPhone ||
      hasCoarsePointer ||
      (vvH > 0 && vvH <= 560) ||
      keyboardInset > 60,
  };
}

export function shouldShowTypingPreview(doc, win) {
  const m = getViewportMetrics(doc, win);
  return Boolean(m.isHorizontal && m.isCompactLandscape);
}

function getFieldValueAndSelection(el) {
  const tag = String(el?.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    const raw = String(el.value ?? '');
    const kind = getInputKind(el);
    const display = kind === 'password' ? '•'.repeat(raw.length) : raw;
    let start = display.length;
    let end = display.length;
    try {
      if (typeof el.selectionStart === 'number' && Number.isFinite(el.selectionStart)) {
        start = Math.max(0, Math.min(display.length, el.selectionStart));
      }
      if (typeof el.selectionEnd === 'number' && Number.isFinite(el.selectionEnd)) {
        end = Math.max(start, Math.min(display.length, el.selectionEnd));
      } else {
        end = start;
      }
    } catch (_) {
      start = display.length;
      end = display.length;
    }
    return {
      raw,
      value: display,
      start,
      end,
      isEmpty: raw.length === 0,
      placeholder: String(el.placeholder || ''),
    };
  }

  const raw = String(el?.textContent ?? '');
  let start = raw.length;
  let end = raw.length;
  try {
    const sel = el?.ownerDocument?.defaultView?.getSelection?.();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const r1 = sel.getRangeAt(0).cloneRange();
      r1.selectNodeContents(el);
      r1.setEnd(sel.anchorNode, sel.anchorOffset);
      const a = Math.max(0, Math.min(raw.length, r1.toString().length));

      const r2 = sel.getRangeAt(0).cloneRange();
      r2.selectNodeContents(el);
      r2.setEnd(sel.focusNode || sel.anchorNode, sel.focusOffset ?? sel.anchorOffset);
      const b = Math.max(0, Math.min(raw.length, r2.toString().length));

      start = Math.min(a, b);
      end = Math.max(a, b);
    }
  } catch (_) {}
  return {
    raw,
    value: raw,
    start,
    end,
    isEmpty: raw.length === 0,
    placeholder: String(el?.getAttribute?.('placeholder') || el?.getAttribute?.('data-placeholder') || ''),
  };
}

function setFieldValueAndSelection(el, nextValue, start, end) {
  if (!el) return;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    const str = String(nextValue ?? '');
    if (el.value !== str) {
      el.value = str;
    }
    if (typeof el.setSelectionRange === 'function') {
      try {
        const s = Math.max(0, Math.min(str.length, Number(start) || 0));
        const e = Math.max(s, Math.min(str.length, Number(end ?? s) || 0));
        el.setSelectionRange(s, e);
      } catch (_) {}
    }
    return;
  }
  const str = String(nextValue ?? '');
  if (el.textContent !== str) {
    el.textContent = str;
  }
}

function dispatchTargetInputEvent(el, doc, win, eventType = 'input') {
  if (!el || typeof el.dispatchEvent !== 'function') return;
  try {
    const Ev = win?.Event || (typeof Event === 'function' ? Event : null);
    if (Ev) {
      el.dispatchEvent(new Ev(eventType, { bubbles: true, cancelable: true }));
    }
  } catch (_) {}
}

function deleteBackwardInField(field) {
  if (!field) return false;
  const tag = String(field.tagName || '').toUpperCase();
  const isTextControl = tag === 'INPUT' || tag === 'TEXTAREA';
  const val = String(isTextControl ? field.value ?? '' : field.textContent ?? '');
  if (!val.length) return false;

  let start = val.length;
  let end = val.length;
  if (isTextControl) {
    try {
      if (typeof field.selectionStart === 'number' && Number.isFinite(field.selectionStart)) {
        start = Math.max(0, Math.min(val.length, field.selectionStart));
      }
      if (typeof field.selectionEnd === 'number' && Number.isFinite(field.selectionEnd)) {
        end = Math.max(start, Math.min(val.length, field.selectionEnd));
      } else {
        end = start;
      }
    } catch (_) {
      start = val.length;
      end = val.length;
    }
  }

  let nextVal = val;
  let nextCaret = start;
  if (end > start) {
    nextVal = val.slice(0, start) + val.slice(end);
    nextCaret = start;
  } else if (start > 0) {
    const before = val.slice(0, start);
    const points = Array.from(before);
    const removed = points.pop() || '';
    nextCaret = Math.max(0, start - removed.length);
    nextVal = val.slice(0, nextCaret) + val.slice(start);
  } else {
    return false;
  }

  setFieldValueAndSelection(field, nextVal, nextCaret, nextCaret);
  return true;
}

function insertTextInField(field, textToInsert) {
  if (!field) return false;
  const tag = String(field.tagName || '').toUpperCase();
  const isTextControl = tag === 'INPUT' || tag === 'TEXTAREA';
  const val = String(isTextControl ? field.value ?? '' : field.textContent ?? '');

  let start = val.length;
  let end = val.length;
  if (isTextControl) {
    try {
      if (typeof field.selectionStart === 'number' && Number.isFinite(field.selectionStart)) {
        start = Math.max(0, Math.min(val.length, field.selectionStart));
      }
      if (typeof field.selectionEnd === 'number' && Number.isFinite(field.selectionEnd)) {
        end = Math.max(start, Math.min(val.length, field.selectionEnd));
      } else {
        end = start;
      }
    } catch (_) {
      start = val.length;
      end = val.length;
    }
  }

  const ins = String(textToInsert ?? '');
  const nextVal = val.slice(0, start) + ins + val.slice(end);
  const nextCaret = start + ins.length;
  setFieldValueAndSelection(field, nextVal, nextCaret, nextCaret);
  return true;
}

function injectStyles(doc) {
  if (!doc?.head || doc.getElementById?.(TYPING_PREVIEW_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = TYPING_PREVIEW_STYLE_ID;
  style.textContent = `
    .m3d-typing-preview {
      position: fixed;
      bottom: max(var(--m3d-tp-bottom, calc(var(--safe-bottom, 0px) + 8px)), calc(env(keyboard-inset-height, 0px) + 6px));
      left: calc(var(--m3d-tp-left, 0px) + var(--m3d-tp-w, 100vw) * 0.5);
      transform: translateX(-50%);
      width: min(640px, calc(var(--m3d-tp-w, 100vw) - 16px - var(--safe-left, 0px) - var(--safe-right, 0px)));
      max-width: calc(100vw - 12px);
      max-height: calc(var(--m3d-tp-max-h, 240px) - var(--safe-top, 0px));
      z-index: 9500;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 7px 9px 8px;
      border-radius: var(--radius-md, 12px);
      background: var(--panel-solid, #12182b);
      backdrop-filter: blur(16px) saturate(135%);
      -webkit-backdrop-filter: blur(16px) saturate(135%);
      border: 1px solid var(--accent-border, var(--border-strong, rgba(255, 255, 255, 0.2)));
      box-shadow:
        var(--shadow, 0 14px 36px rgba(0, 0, 0, 0.58)),
        0 0 0 1px var(--accent-soft, rgba(91, 120, 189, 0.16));
      color: var(--text, #eef0f4);
      font-family: var(--font, 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif);
      pointer-events: auto;
      box-sizing: border-box;
      overflow: hidden;
    }
    .m3d-typing-preview[hidden] {
      display: none !important;
    }
    html.is-mobile-landscape-90 .m3d-typing-preview {
      bottom: calc(var(--safe-bottom, 0px) + 8px);
      left: 50%;
      width: min(640px, calc(var(--app-vw, 100vw) - 16px - var(--safe-left, 0px) - var(--safe-right, 0px)));
      max-width: calc(var(--app-vw, 100vw) - 12px);
      max-height: calc(var(--app-vh, 100vh) - var(--safe-top, 0px) - var(--safe-bottom, 0px) - 14px);
    }
    .m3d-typing-preview-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 26px;
    }
    .m3d-typing-preview-meta {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: 1;
      min-width: 0;
    }
    .m3d-typing-preview-badge {
      flex: 0 0 auto;
      padding: 2px 6px;
      border-radius: 5px;
      background: var(--accent-soft, rgba(91, 120, 189, 0.18));
      border: 1px solid var(--accent-border, rgba(91, 120, 189, 0.38));
      color: var(--accent-ink, var(--accent, #c7d2f2));
      font-family: var(--mono, ui-monospace, SFMono-Regular, monospace);
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
      line-height: 1.3;
    }
    .m3d-typing-preview-label {
      font-size: 11.5px;
      font-weight: 600;
      color: var(--text-dim, #a0a7b5);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .m3d-typing-preview-actions {
      display: flex;
      align-items: center;
      gap: 5px;
      flex: 0 0 auto;
    }
    .m3d-typing-preview-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      height: 26px;
      min-width: 32px;
      padding: 0 9px;
      border-radius: 7px;
      border: 1px solid var(--border-strong, rgba(255, 255, 255, 0.17));
      background: var(--panel-hover, rgba(255, 255, 255, 0.06));
      color: var(--text, #eef0f4);
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 600;
      line-height: 1;
      cursor: pointer;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
      touch-action: manipulation;
      transition: background 90ms ease, border-color 90ms ease, transform 70ms ease, color 90ms ease;
    }
    .m3d-typing-preview-btn svg {
      width: 15px;
      height: 15px;
      flex-shrink: 0;
    }
    .m3d-typing-preview-btn.is-del {
      touch-action: none;
    }
    .m3d-typing-preview-btn:active,
    .m3d-typing-preview-btn.is-pressing {
      transform: scale(0.95);
      background: var(--accent-soft, rgba(91, 120, 189, 0.22));
      border-color: var(--accent, #5b78bd);
      color: var(--accent-ink, #c7d2f2);
    }
    .m3d-typing-preview-btn.is-del:active,
    .m3d-typing-preview-btn.is-del.is-pressing {
      background: rgba(239, 68, 68, 0.22);
      border-color: var(--danger, #ef4444);
      color: #fecaca;
    }
    .m3d-typing-preview-btn[hidden] {
      display: none !important;
    }
    .m3d-typing-preview-done {
      flex: 0 0 auto;
      height: 26px;
      padding: 0 11px;
      border-radius: 7px;
      border: 1px solid var(--accent, #5b78bd);
      background: var(--accent, #5b78bd);
      color: var(--accent-contrast, #f8fafc);
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
      touch-action: manipulation;
      transition: transform 70ms ease;
    }
    .m3d-typing-preview-done:active {
      transform: scale(0.96);
    }
    .m3d-typing-preview-input {
      display: block;
      width: 100%;
      min-height: 38px;
      max-height: min(calc(5 * 1.35em + 16px), calc(var(--m3d-tp-max-h, 240px) - var(--safe-top, 0px) - 52px));
      padding: 7px 10px;
      margin: 0;
      border-radius: var(--radius-sm, 8px);
      border: 1px solid var(--border-strong, rgba(255, 255, 255, 0.16));
      background: var(--bg, #090c14);
      font-family: inherit;
      font-size: 13.5px;
      line-height: 1.35;
      color: var(--text, #eef0f4);
      caret-color: var(--accent, #5b78bd);
      resize: none;
      overflow-y: auto;
      overflow-x: auto;
      white-space: pre-wrap;
      overflow-wrap: normal;
      word-break: normal;
      box-sizing: border-box;
      outline: none;
      scrollbar-width: thin;
      scrollbar-color: var(--accent-border, rgba(91, 120, 189, 0.72)) rgba(255, 255, 255, 0.06);
      -webkit-user-select: text;
      user-select: text;
      touch-action: pan-y pan-x;
    }
    .m3d-typing-preview-input:focus {
      border-color: var(--accent, #5b78bd);
      box-shadow: 0 0 0 2px var(--accent-soft, rgba(91, 120, 189, 0.2));
    }
    .m3d-typing-preview-input::placeholder {
      color: var(--text-dim, #a0a7b5);
      opacity: 0.7;
    }
    .m3d-typing-preview-input::selection {
      background: var(--accent-border, rgba(91, 120, 189, 0.48));
      color: var(--text, #eef0f4);
    }
    .m3d-typing-preview-input::-webkit-scrollbar,
    .m3d-typing-preview-box::-webkit-scrollbar {
      width: 6px;
      height: 6px;
    }
    .m3d-typing-preview-input::-webkit-scrollbar-track,
    .m3d-typing-preview-box::-webkit-scrollbar-track {
      background: rgba(255, 255, 255, 0.05);
      border-radius: 999px;
    }
    .m3d-typing-preview-input::-webkit-scrollbar-thumb,
    .m3d-typing-preview-box::-webkit-scrollbar-thumb {
      background: var(--accent-border, rgba(91, 120, 189, 0.72));
      border-radius: 999px;
    }
    .m3d-typing-preview-input::-webkit-scrollbar-thumb:hover,
    .m3d-typing-preview-box::-webkit-scrollbar-thumb:hover {
      background: var(--accent, #5b78bd);
    }
    .m3d-typing-preview-input.is-mono {
      font-family: var(--mono, ui-monospace, SFMono-Regular, monospace);
      font-size: 14px;
    }
    .m3d-typing-preview-box {
      display: block;
      width: 100%;
      min-height: 38px;
      max-height: min(calc(5 * 1.35em + 16px), calc(var(--m3d-tp-max-h, 240px) - var(--safe-top, 0px) - 52px));
      padding: 7px 10px;
      border-radius: var(--radius-sm, 8px);
      border: 1px solid var(--border-strong, rgba(255, 255, 255, 0.16));
      background: var(--bg, #090c14);
      font-family: inherit;
      font-size: 13.5px;
      line-height: 1.35;
      color: var(--text, #eef0f4);
      overflow-y: auto;
      overflow-x: auto;
      white-space: pre-wrap;
      overflow-wrap: normal;
      word-break: normal;
      scrollbar-width: thin;
      scrollbar-color: var(--accent-border, rgba(91, 120, 189, 0.72)) rgba(255, 255, 255, 0.06);
      box-sizing: border-box;
    }
    .m3d-typing-preview-box[hidden],
    .m3d-typing-preview-input[hidden] {
      display: none !important;
    }
    .m3d-typing-preview-placeholder {
      color: var(--text-dim, #8a93a2);
      opacity: 0.72;
    }
    .m3d-typing-preview-caret {
      display: inline-block;
      width: 2px;
      height: 1.15em;
      margin: 0 0.5px;
      vertical-align: text-bottom;
      border-radius: 1px;
      background: var(--accent, #5b78bd);
      animation: m3d-tp-blink 1s steps(1, end) infinite;
    }
    @keyframes m3d-tp-blink {
      0%, 50% { opacity: 1; }
      51%, 100% { opacity: 0.18; }
    }
    @media (prefers-reduced-motion: reduce) {
      .m3d-typing-preview-caret {
        animation: none;
      }
    }
  `;
  doc.head.appendChild(style);
}

export function initTypingPreview(
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null
) {
  if (
    !doc ||
    !win ||
    !doc.body ||
    typeof doc.createElement !== 'function' ||
    typeof doc.addEventListener !== 'function'
  ) {
    return () => {};
  }

  const existing = doc.getElementById?.(TYPING_PREVIEW_ID);
  if (existing && typeof existing._m3dCleanup === 'function') {
    return existing._m3dCleanup;
  }

  injectStyles(doc);

  const root = doc.createElement('div');
  root.id = TYPING_PREVIEW_ID;
  root.className = 'm3d-typing-preview';
  root.hidden = true;
  root.setAttribute('role', 'region');

  const head = doc.createElement('div');
  head.className = 'm3d-typing-preview-head';

  const meta = doc.createElement('div');
  meta.className = 'm3d-typing-preview-meta';

  const badge = doc.createElement('span');
  badge.className = 'm3d-typing-preview-badge';

  const label = doc.createElement('span');
  label.className = 'm3d-typing-preview-label';

  const actions = doc.createElement('div');
  actions.className = 'm3d-typing-preview-actions';

  const enterBtn = doc.createElement('button');
  enterBtn.type = 'button';
  enterBtn.className = 'm3d-typing-preview-btn is-enter';
  enterBtn.textContent = '↵';
  enterBtn.hidden = true;

  const delBtn = doc.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'm3d-typing-preview-btn is-del';
  delBtn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><line x1="18" y1="9" x2="12" y2="15"/><line x1="12" y1="9" x2="18" y2="15"/></svg>';

  const doneBtn = doc.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'm3d-typing-preview-done';

  const editorEl = doc.createElement('textarea');
  editorEl.className = 'm3d-typing-preview-input';
  editorEl.rows = 1;
  editorEl.setAttribute?.('autocomplete', 'off');
  editorEl.setAttribute?.('autocorrect', 'off');
  editorEl.setAttribute?.('autocapitalize', 'off');
  editorEl.setAttribute?.('spellcheck', 'false');
  editorEl.setAttribute?.('writingsuggestions', 'false');
  editorEl.spellcheck = false;

  // Fallback masked preview for password inputs
  const passwordBox = doc.createElement('div');
  passwordBox.className = 'm3d-typing-preview-box';
  passwordBox.hidden = true;

  meta.appendChild(badge);
  meta.appendChild(label);
  actions.appendChild(enterBtn);
  actions.appendChild(delBtn);
  actions.appendChild(doneBtn);
  head.appendChild(meta);
  head.appendChild(actions);
  root.appendChild(head);
  root.appendChild(editorEl);
  root.appendChild(passwordBox);
  doc.body.appendChild(root);

  const fixedProbe = doc.createElement('div');
  fixedProbe.setAttribute?.('aria-hidden', 'true');
  if (fixedProbe.style) {
    fixedProbe.style.cssText =
      'position:fixed;inset:0;margin:0;padding:0;border:0;visibility:hidden;pointer-events:none;z-index:-1;';
  }
  doc.body.appendChild(fixedProbe);

  let activeEl = null;
  let rafId = 0;
  let delHoldDelayTimer = 0;
  let delHoldRepeatTimer = 0;
  let delRepeatCount = 0;
  let settleTimers = [];

  const clearSettleTimers = () => {
    while (settleTimers.length) {
      clearTimeout(settleTimers.pop());
    }
  };

  const scheduleKeyboardSettle = () => {
    clearSettleTimers();
    for (const ms of [50, 160, 320, 550]) {
      const tid = setTimeout(() => {
        settleTimers = settleTimers.filter((id) => id !== tid);
        if (activeEl) render();
      }, ms);
      settleTimers.push(tid);
    }
  };

  const stopDeleteHold = () => {
    if (delHoldDelayTimer) {
      clearTimeout(delHoldDelayTimer);
      delHoldDelayTimer = 0;
    }
    if (delHoldRepeatTimer) {
      clearTimeout(delHoldRepeatTimer);
      delHoldRepeatTimer = 0;
    }
    delRepeatCount = 0;
    delBtn.classList?.remove?.('is-pressing');
  };

  const clearProtectedTarget = (el) => {
    if (el) _protectedBlurTargets.delete(el);
  };

  const hide = ({ finalizeTarget = false } = {}) => {
    stopDeleteHold();
    clearSettleTimers();
    const prev = activeEl;
    if (finalizeTarget && prev) {
      const wasProtected = _protectedBlurTargets.has(prev);
      clearProtectedTarget(prev);
      if (wasProtected && doc.activeElement !== prev) {
        dispatchTargetInputEvent(prev, doc, win, 'change');
        try {
          const FocusEv = win?.FocusEvent || (typeof FocusEvent === 'function' ? FocusEvent : null);
          if (FocusEv && typeof prev.dispatchEvent === 'function') {
            prev.dispatchEvent(new FocusEv('blur', { bubbles: false }));
          }
        } catch (_) {}
      }
    } else if (prev) {
      clearProtectedTarget(prev);
    }
    root.hidden = true;
  };

  const autoSizeEditor = () => {
    if (!editorEl.style || editorEl.hidden) return;
    try {
      editorEl.style.height = 'auto';
      const sh = Number(editorEl.scrollHeight || 0);
      if (sh > 0) {
        editorEl.style.height = `${Math.max(38, sh)}px`;
      }
    } catch (_) {}
  };

  const syncPosition = (metrics) => {
    if (!root.style || typeof root.style.setProperty !== 'function') return;
    if (metrics.isRotated90) {
      root.style.removeProperty('--m3d-tp-bottom');
      root.style.removeProperty('--m3d-tp-left');
      root.style.removeProperty('--m3d-tp-w');
      root.style.removeProperty('--m3d-tp-max-h');
      return;
    }

    let fixedBottom = 0;
    let fixedWidth = 0;
    if (typeof fixedProbe.getBoundingClientRect === 'function') {
      try {
        const probeRect = fixedProbe.getBoundingClientRect();
        if (probeRect && Number.isFinite(probeRect.bottom) && probeRect.bottom >= 80) {
          fixedBottom = probeRect.bottom;
        }
        if (probeRect && Number.isFinite(probeRect.width) && probeRect.width >= 160) {
          fixedWidth = probeRect.width;
        }
      } catch (_) {}
    }
    const icbH = fixedBottom || Math.max(metrics.clientH || 0, metrics.innerH || 0, metrics.vvH || 0);
    const frameW = Math.round(fixedWidth || metrics.clientW || metrics.innerW || metrics.vvW || 640);
    const w = Math.max(240, Math.min(frameW || metrics.vvW || 640, Math.round(metrics.vvW || metrics.innerW || 640)));
    const effectiveVvH =
      metrics.topInnerH - metrics.vvH <= 40 && metrics.vkRectH > 40
        ? Math.max(100, metrics.vvH - metrics.vkRectH)
        : metrics.vvH;
    const visibleBottom = metrics.vvTop + effectiveVvH - (metrics.frameOffsetTop || 0);
    const visibleLeft = Math.max(0, Math.round(metrics.vvLeft - (metrics.frameOffsetLeft || 0)));
    const hasKeyboard = metrics.keyboardInset > 40;
    const gap = hasKeyboard ? 6 : 8;
    const bottomPx = Math.max(gap, Math.round(icbH - visibleBottom + gap));
    const maxH = Math.max(96, Math.round(effectiveVvH - 12));

    root.style.setProperty('--m3d-tp-bottom', `${bottomPx}px`);
    root.style.setProperty('--m3d-tp-left', `${visibleLeft}px`);
    root.style.setProperty('--m3d-tp-w', `${w}px`);
    root.style.setProperty('--m3d-tp-max-h', `${maxH}px`);
  };

  const syncEditorToTarget = ({ dispatchChange = false } = {}) => {
    if (!activeEl) return;
    const kind = getInputKind(activeEl);
    if (kind === 'password') return;

    const isMultiline = kind === 'textarea' || kind === 'editable';
    let nextVal = String(editorEl.value ?? '');
    let start = typeof editorEl.selectionStart === 'number' ? editorEl.selectionStart : nextVal.length;
    let end = typeof editorEl.selectionEnd === 'number' ? editorEl.selectionEnd : start;

    if (!isMultiline && /[\r\n]/.test(nextVal)) {
      const beforeCaret = nextVal.slice(0, start).replace(/[\r\n]+/g, '');
      nextVal = nextVal.replace(/[\r\n]+/g, '');
      start = beforeCaret.length;
      end = start;
      setFieldValueAndSelection(editorEl, nextVal, start, end);
    }

    setFieldValueAndSelection(activeEl, nextVal, start, end);
    dispatchTargetInputEvent(activeEl, doc, win, 'input');
    if (dispatchChange) {
      dispatchTargetInputEvent(activeEl, doc, win, 'change');
    }
    autoSizeEditor();
  };

  const render = () => {
    rafId = 0;
    if (!activeEl || !isTypingPreviewInput(activeEl) || !shouldShowTypingPreview(doc, win)) {
      activeEl = null;
      hide({ finalizeTarget: false });
      return;
    }

    const metrics = getViewportMetrics(doc, win);
    syncPosition(metrics);

    const isEn = readLang(doc) === 'en';
    const kind = getInputKind(activeEl);
    const isPassword = kind === 'password';
    const isMultiline = kind === 'textarea' || kind === 'editable';
    const isMono = kind === 'number';

    const badges = isEn ? TYPE_BADGES_EN : TYPE_BADGES_ES;
    badge.textContent = badges[kind] || badges.text;
    label.textContent = getFieldLabel(activeEl, doc, isEn);
    root.setAttribute('aria-label', label.textContent || (isEn ? 'Text editor' : 'Editor de texto'));
    doneBtn.textContent = isEn ? 'Done' : 'Listo';
    delBtn.setAttribute('aria-label', isEn ? 'Delete' : 'Borrar');
    delBtn.title = isEn ? 'Tap or hold to delete' : 'Toca o mantén para borrar';
    enterBtn.setAttribute('aria-label', isEn ? 'New line' : 'Salto de línea');
    enterBtn.title = isEn ? 'New line' : 'Salto de línea';
    enterBtn.hidden = !isMultiline || isPassword;

    const { value, start, end, isEmpty, placeholder } = getFieldValueAndSelection(activeEl);

    if (isPassword) {
      editorEl.hidden = true;
      passwordBox.hidden = false;
      while (passwordBox.firstChild) passwordBox.removeChild(passwordBox.firstChild);
      const beforeText = value.slice(0, start);
      const afterText = value.slice(start);
      if (beforeText) passwordBox.appendChild(doc.createTextNode(beforeText));
      const caretEl = doc.createElement('span');
      caretEl.className = 'm3d-typing-preview-caret';
      caretEl.setAttribute('aria-hidden', 'true');
      passwordBox.appendChild(caretEl);
      if (afterText) {
        passwordBox.appendChild(doc.createTextNode(afterText));
      } else if (isEmpty && placeholder) {
        const ph = doc.createElement('span');
        ph.className = 'm3d-typing-preview-placeholder';
        ph.textContent = placeholder;
        passwordBox.appendChild(ph);
      }
      root.hidden = false;
      return;
    }

    passwordBox.hidden = true;
    editorEl.hidden = false;
    editorEl.classList.toggle('is-mono', isMono);
    editorEl.placeholder = placeholder;
    editorEl.inputMode = getTargetInputMode(activeEl, kind);
    const explicitEnterHint = String(activeEl.getAttribute?.('enterkeyhint') || '').trim().toLowerCase();
    editorEl.enterKeyHint = explicitEnterHint || (isMultiline ? 'enter' : (kind === 'search' ? 'search' : 'done'));

    const editorFocused = doc.activeElement === editorEl;
    if (!editorFocused) {
      setFieldValueAndSelection(editorEl, value, start, end);
    }

    root.hidden = false;
    autoSizeEditor();
  };

  const scheduleRender = () => {
    if (typeof win.requestAnimationFrame === 'function') {
      if (rafId) return;
      rafId = win.requestAnimationFrame(render);
    } else {
      render();
    }
  };

  const handoffFocusToEditor = () => {
    if (!activeEl || editorEl.hidden) return;
    if (doc.activeElement === editorEl) return;
    const kind = getInputKind(activeEl);
    if (kind === 'password') return;

    _protectedBlurTargets.add(activeEl);
    const { value, start, end } = getFieldValueAndSelection(activeEl);
    setFieldValueAndSelection(editorEl, value, start, end);
    if (typeof editorEl.focus === 'function') {
      try {
        editorEl.focus({ preventScroll: true });
      } catch (_) {
        try {
          editorEl.focus();
        } catch (_) {}
      }
    }
    setFieldValueAndSelection(editorEl, value, start, end);
    autoSizeEditor();
  };

  const performBackspaceStep = () => {
    if (!activeEl) return false;
    const kind = getInputKind(activeEl);
    if (kind !== 'password' && !editorEl.hidden) {
      if (doc.activeElement !== editorEl) {
        handoffFocusToEditor();
      }
      const changed = deleteBackwardInField(editorEl);
      if (changed) {
        syncEditorToTarget();
      }
      return changed;
    }
    const changed = deleteBackwardInField(activeEl);
    if (changed) {
      dispatchTargetInputEvent(activeEl, doc, win, 'input');
      scheduleRender();
    }
    return changed;
  };

  const onFocusIn = (e) => {
    const el = resolveElement(e?.target);
    if (!el) return;
    if (el === editorEl) {
      if (activeEl) {
        _protectedBlurTargets.add(activeEl);
        scheduleRender();
      }
      return;
    }
    if (el === root || (typeof root.contains === 'function' && root.contains(el))) {
      return;
    }
    if (isTypingPreviewInput(el)) {
      if (activeEl && activeEl !== el) {
        clearProtectedTarget(activeEl);
      }
      activeEl = el;
      render();
      if (shouldShowTypingPreview(doc, win)) {
        handoffFocusToEditor();
        scheduleKeyboardSettle();
      }
    }
  };

  const onFocusOut = (e) => {
    const prev = activeEl;
    if (!prev) return;
    const related = resolveElement(e?.relatedTarget);
    if (related && (related === editorEl || related === prev || root.contains?.(related))) {
      return;
    }
    setTimeout(() => {
      const now = doc.activeElement;
      if (now && (now === editorEl || root.contains?.(now))) {
        return;
      }
      if (now && isTypingPreviewInput(now)) {
        if (activeEl && activeEl !== now) {
          clearProtectedTarget(activeEl);
        }
        activeEl = now;
        render();
        if (shouldShowTypingPreview(doc, win)) {
          handoffFocusToEditor();
        }
        return;
      }
      if (activeEl === prev) {
        hide({ finalizeTarget: true });
        activeEl = null;
      }
    }, 24);
  };

  const onInputOrCaret = (e) => {
    const target = resolveElement(e?.target);
    if (target === editorEl) return;
    if (activeEl) scheduleRender();
  };

  const onEditorInput = () => {
    syncEditorToTarget();
  };

  const onEditorChange = () => {
    syncEditorToTarget({ dispatchChange: true });
  };

  const onEditorKeyDown = (e) => {
    if (!activeEl || !e) return;
    const kind = getInputKind(activeEl);
    const isMultiline = kind === 'textarea' || kind === 'editable';

    if (e.key === 'Escape') {
      e.preventDefault?.();
      if (!isMultiline) {
        const target = activeEl;
        let cancelledByTarget = false;
        try {
          const Kev = win?.KeyboardEvent || (typeof KeyboardEvent === 'function' ? KeyboardEvent : null);
          if (Kev && typeof target.dispatchEvent === 'function') {
            const kev = new Kev('keydown', {
              key: 'Escape',
              code: 'Escape',
              bubbles: true,
              cancelable: true,
            });
            cancelledByTarget = !target.dispatchEvent(kev);
          }
        } catch (_) {}
        if (cancelledByTarget) {
          hide({ finalizeTarget: false });
          activeEl = null;
          try {
            editorEl.blur?.();
            target?.blur?.();
          } catch (_) {}
          return;
        }
      }
      onDoneClick(e);
      return;
    }

    if (e.key === 'Enter' && !isMultiline) {
      e.preventDefault?.();
      syncEditorToTarget({ dispatchChange: true });
      const target = activeEl;
      let prevented = false;
      try {
        const Kev = win?.KeyboardEvent || (typeof KeyboardEvent === 'function' ? KeyboardEvent : null);
        if (Kev && typeof target.dispatchEvent === 'function') {
          const kev = new Kev('keydown', {
            key: 'Enter',
            code: 'Enter',
            bubbles: true,
            cancelable: true,
          });
          prevented = !target.dispatchEvent(kev);
        }
      } catch (_) {}

      const noEnterSubmit =
        target.dataset?.noEnterSubmit === 'true' ||
        target.getAttribute?.('data-no-enter-submit') === 'true';
      if (!prevented && !noEnterSubmit && target.form && typeof target.form.requestSubmit === 'function') {
        try {
          target.form.requestSubmit();
        } catch (_) {}
      }
      hide({ finalizeTarget: true });
      activeEl = null;
      try {
        editorEl.blur?.();
        target?.blur?.();
      } catch (_) {}
    }
  };

  const onEditorPointerDown = () => {
    if (activeEl) {
      _protectedBlurTargets.add(activeEl);
    }
  };

  const onEnterPointerDown = (e) => {
    e?.preventDefault?.();
  };

  const onEnterClick = (e) => {
    e?.preventDefault?.();
    if (!activeEl) return;
    const kind = getInputKind(activeEl);
    if (kind !== 'textarea' && kind !== 'editable') return;
    if (doc.activeElement !== editorEl) {
      handoffFocusToEditor();
    }
    if (insertTextInField(editorEl, '\n')) {
      syncEditorToTarget();
    }
  };

  const scheduleNextRepeat = () => {
    const delay = delRepeatCount >= 10 ? 28 : 52;
    delHoldRepeatTimer = setTimeout(() => {
      delHoldRepeatTimer = 0;
      if (!activeEl) {
        stopDeleteHold();
        return;
      }
      const deleted = performBackspaceStep();
      if (!deleted) {
        stopDeleteHold();
        return;
      }
      delRepeatCount += 1;
      scheduleNextRepeat();
    }, delay);
  };

  const onDelPointerDown = (e) => {
    e?.preventDefault?.();
    stopDeleteHold();
    if (!activeEl) return;
    delBtn.classList?.add?.('is-pressing');
    if (typeof delBtn.setPointerCapture === 'function' && e?.pointerId !== undefined) {
      try {
        delBtn.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
    const deleted = performBackspaceStep();
    if (!deleted) return;
    delHoldDelayTimer = setTimeout(() => {
      delHoldDelayTimer = 0;
      scheduleNextRepeat();
    }, 340);
  };

  const onDelPointerEnd = (e) => {
    if (typeof delBtn.releasePointerCapture === 'function' && e?.pointerId !== undefined) {
      try {
        if (delBtn.hasPointerCapture?.(e.pointerId)) {
          delBtn.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
    }
    stopDeleteHold();
  };

  const onDonePointerDown = (e) => {
    e?.preventDefault?.();
  };

  const onDoneClick = (e) => {
    e?.preventDefault?.();
    const target = activeEl;
    if (target && !editorEl.hidden && getInputKind(target) !== 'password') {
      syncEditorToTarget({ dispatchChange: true });
    }
    hide({ finalizeTarget: true });
    activeEl = null;
    try {
      editorEl.blur?.();
    } catch (_) {}
    if (target && typeof target.blur === 'function') {
      try {
        target.blur();
      } catch (_) {}
    }
  };

  const onViewportChange = () => {
    if (activeEl) scheduleRender();
  };

  const ancestorWindows = getSameOriginWindowChain(win);
  doc.addEventListener('focusin', onFocusIn, { capture: true });
  doc.addEventListener('focusout', onFocusOut, { capture: true });
  doc.addEventListener('input', onInputOrCaret, { capture: true });
  doc.addEventListener('change', onInputOrCaret, { capture: true });
  doc.addEventListener('keyup', onInputOrCaret, { capture: true });
  doc.addEventListener('mouseup', onInputOrCaret, { capture: true });
  doc.addEventListener('touchend', onInputOrCaret, { capture: true });
  doc.addEventListener('selectionchange', onInputOrCaret);
  win.addEventListener?.('blur', stopDeleteHold);
  for (const w of ancestorWindows) {
    try {
      w.addEventListener?.('resize', onViewportChange);
      w.addEventListener?.('orientationchange', onViewportChange);
      w.visualViewport?.addEventListener?.('resize', onViewportChange);
      w.visualViewport?.addEventListener?.('scroll', onViewportChange);
      w.navigator?.virtualKeyboard?.addEventListener?.('geometrychange', onViewportChange);
    } catch (_) {}
  }

  editorEl.addEventListener('input', onEditorInput);
  editorEl.addEventListener('change', onEditorChange);
  editorEl.addEventListener('keydown', onEditorKeyDown);
  editorEl.addEventListener('pointerdown', onEditorPointerDown);
  enterBtn.addEventListener('pointerdown', onEnterPointerDown);
  enterBtn.addEventListener('click', onEnterClick);
  const onDelContextMenu = (e) => {
    e?.preventDefault?.();
  };

  delBtn.addEventListener('pointerdown', onDelPointerDown);
  delBtn.addEventListener('pointerup', onDelPointerEnd);
  delBtn.addEventListener('pointercancel', onDelPointerEnd);
  delBtn.addEventListener('lostpointercapture', onDelPointerEnd);
  delBtn.addEventListener('contextmenu', onDelContextMenu);
  doneBtn.addEventListener('pointerdown', onDonePointerDown);
  doneBtn.addEventListener('click', onDoneClick);

  const cleanup = () => {
    stopDeleteHold();
    clearSettleTimers();
    if (rafId && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (activeEl) clearProtectedTarget(activeEl);
    activeEl = null;
    doc.removeEventListener('focusin', onFocusIn, { capture: true });
    doc.removeEventListener('focusout', onFocusOut, { capture: true });
    doc.removeEventListener('input', onInputOrCaret, { capture: true });
    doc.removeEventListener('change', onInputOrCaret, { capture: true });
    doc.removeEventListener('keyup', onInputOrCaret, { capture: true });
    doc.removeEventListener('mouseup', onInputOrCaret, { capture: true });
    doc.removeEventListener('touchend', onInputOrCaret, { capture: true });
    doc.removeEventListener('selectionchange', onInputOrCaret);
    win.removeEventListener?.('blur', stopDeleteHold);
    for (const w of ancestorWindows) {
      try {
        w.removeEventListener?.('resize', onViewportChange);
        w.removeEventListener?.('orientationchange', onViewportChange);
        w.visualViewport?.removeEventListener?.('resize', onViewportChange);
        w.visualViewport?.removeEventListener?.('scroll', onViewportChange);
        w.navigator?.virtualKeyboard?.removeEventListener?.('geometrychange', onViewportChange);
      } catch (_) {}
    }

    editorEl.removeEventListener('input', onEditorInput);
    editorEl.removeEventListener('change', onEditorChange);
    editorEl.removeEventListener('keydown', onEditorKeyDown);
    editorEl.removeEventListener('pointerdown', onEditorPointerDown);
    enterBtn.removeEventListener('pointerdown', onEnterPointerDown);
    enterBtn.removeEventListener('click', onEnterClick);
    delBtn.removeEventListener('pointerdown', onDelPointerDown);
    delBtn.removeEventListener('pointerup', onDelPointerEnd);
    delBtn.removeEventListener('pointercancel', onDelPointerEnd);
    delBtn.removeEventListener('lostpointercapture', onDelPointerEnd);
    delBtn.removeEventListener('contextmenu', onDelContextMenu);
    doneBtn.removeEventListener('pointerdown', onDonePointerDown);
    doneBtn.removeEventListener('click', onDoneClick);
    fixedProbe.remove?.();
    root.remove?.();
  };

  root._m3dCleanup = cleanup;
  return cleanup;
}
