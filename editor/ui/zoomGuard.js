import { initTypingPreview } from './typingPreview.js';

export const ALLOWED_ZOOM_SELECTOR =
  '#viewport, #gl-canvas, #uv-stage-wrap, #shader-node-stage';

const ZOOM_GUARD_CLEANUP_KEY = '__made3dZoomGuardCleanup';

function resolveTargetElement(target) {
  if (!target) return null;
  if (target.nodeType === 3) return target.parentElement || null;
  return target;
}

export function isAllowedZoomTarget(target) {
  const el = resolveTargetElement(target);
  if (!el || typeof el.closest !== 'function') return false;
  return Boolean(el.closest(ALLOWED_ZOOM_SELECTOR));
}

export function isMultiTouchZoomAllowed(e) {
  if (!e || !isAllowedZoomTarget(e.target)) return false;
  const touches = e.touches;
  if (touches && typeof touches.length === 'number' && touches.length > 0) {
    for (let i = 0; i < touches.length; i++) {
      const t = touches[i];
      if (!isAllowedZoomTarget(t?.target || e.target)) {
        return false;
      }
    }
  }
  return true;
}

export function isBrowserZoomShortcut(e) {
  if (!e || (!e.ctrlKey && !e.metaKey) || e.altKey) return false;
  const key = String(e.key || '');
  if (key === '+' || key === '=' || key === '-' || key === '_' || key === '0') {
    return true;
  }
  const code = String(e.code || '');
  return (
    code === 'Equal' ||
    code === 'Minus' ||
    code === 'Digit0' ||
    code === 'NumpadAdd' ||
    code === 'NumpadSubtract' ||
    code === 'Numpad0'
  );
}

const KEYBOARD_SKIP_INPUT_TYPES = new Set([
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
]);

export function disableElementKeyboardSuggestions(el) {
  if (!el || typeof el.setAttribute !== 'function') return;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'FORM') {
    el.setAttribute('autocomplete', 'off');
    return;
  }
  const isEditable =
    tag === 'TEXTAREA' ||
    el.isContentEditable === true ||
    el.getAttribute?.('contenteditable') === 'true' ||
    el.getAttribute?.('contenteditable') === '';
  const isTextInput =
    tag === 'INPUT' &&
    !KEYBOARD_SKIP_INPUT_TYPES.has(String(el.type || el.getAttribute?.('type') || 'text').toLowerCase());
  if (!isEditable && !isTextInput) return;

  el.setAttribute('autocomplete', 'off');
  el.setAttribute('autocorrect', 'off');
  el.setAttribute('autocapitalize', 'off');
  el.setAttribute('spellcheck', 'false');
  el.setAttribute('writingsuggestions', 'false');
  el.setAttribute('aria-autocomplete', 'none');
  if ('spellcheck' in el) el.spellcheck = false;
  if ('writingSuggestions' in el) {
    try {
      el.writingSuggestions = false;
    } catch (_) {}
  }
}

export function initKeyboardSuggestionGuard(
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null
) {
  if (!doc) return () => {};
  const applyInside = (root) => {
    if (!root) return;
    if (root.nodeType === 1) disableElementKeyboardSuggestions(root);
    if (typeof root.querySelectorAll === 'function') {
      const nodes = root.querySelectorAll('form, input, textarea, [contenteditable]');
      for (let i = 0; i < nodes.length; i++) {
        disableElementKeyboardSuggestions(nodes[i]);
      }
    }
  };

  applyInside(doc);

  const onFocusIn = (e) => {
    const el = resolveTargetElement(e?.target);
    if (el) disableElementKeyboardSuggestions(el);
  };
  doc.addEventListener?.('focusin', onFocusIn, { capture: true });

  let obs = null;
  const Observer = win?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
  const rootEl = doc.documentElement || doc.body;
  if (Observer && rootEl) {
    obs = new Observer((records) => {
      for (const rec of records) {
        for (const node of rec.addedNodes || []) {
          if (node && node.nodeType === 1) applyInside(node);
        }
      }
    });
    obs.observe(rootEl, { childList: true, subtree: true });
  }

  return () => {
    doc.removeEventListener?.('focusin', onFocusIn, { capture: true });
    obs?.disconnect?.();
  };
}

const INTERACTIVE_TOUCH_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const INTERACTIVE_TOUCH_IDS = new Set([
  'viewport',
  'gl-canvas',
  'uv-stage-wrap',
  'shader-node-stage',
  'uv-split-resizer',
  'shader-split-resizer',
]);
const INTERACTIVE_TOUCH_CLASSES = [
  'm3d-scrollbar-rail',
  'paint-color-wheel-wrap',
  'anim-tl-canvas',
  'anim-tl-resize',
];

function isInteractiveTouchControl(target, doc) {
  let el = resolveTargetElement(target);
  while (el && el !== doc?.body && el !== doc?.documentElement) {
    const tag = String(el.tagName || '').toUpperCase();
    if (INTERACTIVE_TOUCH_TAGS.has(tag)) return true;
    if (
      el.isContentEditable === true ||
      el.getAttribute?.('contenteditable') === 'true' ||
      el.getAttribute?.('contenteditable') === ''
    ) {
      return true;
    }
    if (el.id && INTERACTIVE_TOUCH_IDS.has(el.id)) return true;
    const cl = el.classList;
    if (cl && typeof cl.contains === 'function') {
      for (let i = 0; i < INTERACTIVE_TOUCH_CLASSES.length; i++) {
        if (cl.contains(INTERACTIVE_TOUCH_CLASSES[i])) return true;
      }
    }
    el = el.parentElement || null;
  }
  return false;
}

function isScrollableOverflow(val) {
  return val === 'auto' || val === 'scroll' || val === 'overlay';
}

export function canTouchScrollInDirection(target, stepDx, stepDy, doc, win) {
  let el = resolveTargetElement(target);
  const absX = Math.abs(stepDx);
  const absY = Math.abs(stepDy);
  if (absX < 0.01 && absY < 0.01) return true;

  while (el && el !== doc?.body && el !== doc?.documentElement) {
    const cs = typeof win?.getComputedStyle === 'function' ? win.getComputedStyle(el) : null;
    const touchAction = String(cs?.touchAction || '');
    if (!touchAction.includes('none')) {
      const sh = Number(el.scrollHeight || 0);
      const ch = Number(el.clientHeight || 0);
      const sw = Number(el.scrollWidth || 0);
      const cw = Number(el.clientWidth || 0);
      const overflowY = cs ? String(cs.overflowY || '') : 'auto';
      const overflowX = cs ? String(cs.overflowX || '') : 'auto';

      const allowsY =
        absY > 0 && sh - ch > 1 && touchAction !== 'pan-x' && isScrollableOverflow(overflowY);
      const allowsX =
        absX > 0 && sw - cw > 1 && touchAction !== 'pan-y' && isScrollableOverflow(overflowX);

      if (allowsY && (absY >= absX * 0.5 || !allowsX)) {
        const st = Number(el.scrollTop || 0);
        if (stepDy > 0 && st > 0.5) return true;
        if (stepDy < 0 && st < sh - ch - 0.5) return true;
      }

      if (allowsX && (absX >= absY * 0.5 || !allowsY)) {
        const sl = Number(el.scrollLeft || 0);
        if (stepDx > 0 && sl > 0.5) return true;
        if (stepDx < 0 && sl < sw - cw - 0.5) return true;
      }
    }
    el = el.parentElement || null;
  }
  return false;
}

export function initZoomGuard(
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null
) {
  if (!doc || !win) return () => {};
  if (typeof win[ZOOM_GUARD_CLEANUP_KEY] === 'function') {
    return win[ZOOM_GUARD_CLEANUP_KEY];
  }

  const cleanupKeyboardGuard = initKeyboardSuggestionGuard(doc, win);
  const cleanupTypingPreview = initTypingPreview(doc, win);

  let activeSingleTouch = null;

  const onWheel = (e) => {
    if ((e.ctrlKey || e.metaKey) && !isAllowedZoomTarget(e.target)) {
      e.preventDefault();
    }
  };

  const onTouchStart = (e) => {
    if (e.touches && e.touches.length >= 2) {
      activeSingleTouch = null;
      if (!isMultiTouchZoomAllowed(e)) {
        e.preventDefault();
      }
      return;
    }
    if (e.touches && e.touches.length === 1) {
      const t = e.touches[0];
      activeSingleTouch = {
        id: t.identifier ?? 0,
        lastX: Number(t.clientX ?? 0),
        lastY: Number(t.clientY ?? 0),
        target: resolveTargetElement(t.target || e.target),
      };
    }
  };

  const onTouchMove = (e) => {
    if (e.touches && e.touches.length >= 2) {
      activeSingleTouch = null;
      if (!isMultiTouchZoomAllowed(e)) {
        e.preventDefault();
      }
      return;
    }
    if (!e.touches || e.touches.length !== 1 || !activeSingleTouch) return;

    let t = e.touches[0];
    if (t.identifier !== undefined && activeSingleTouch.id !== t.identifier) {
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i].identifier === activeSingleTouch.id) {
          t = e.touches[i];
          break;
        }
      }
    }

    const nextX = Number(t.clientX ?? 0);
    const nextY = Number(t.clientY ?? 0);
    const stepDx = nextX - activeSingleTouch.lastX;
    const stepDy = nextY - activeSingleTouch.lastY;
    activeSingleTouch.lastX = nextX;
    activeSingleTouch.lastY = nextY;

    const targetEl = activeSingleTouch.target || resolveTargetElement(t.target || e.target);
    if (isInteractiveTouchControl(targetEl, doc)) {
      return;
    }
    if (!canTouchScrollInDirection(targetEl, stepDx, stepDy, doc, win)) {
      e.preventDefault();
    }
  };

  const onTouchEndOrCancel = (e) => {
    if (!e.touches || e.touches.length === 0) {
      activeSingleTouch = null;
    }
  };

  const onGesture = (e) => {
    e.preventDefault();
  };

  const isImageContextTarget = (target) => {
    const el = resolveTargetElement(target);
    if (!el) return false;
    const tag = String(el.tagName || '').toUpperCase();
    if (tag === 'IMG') return true;
    if (typeof el.closest === 'function') {
      return Boolean(el.closest('img, .mything-thumb-wrap, .project-thumb-btn'));
    }
    return false;
  };

  const onContextMenu = (e) => {
    if (isImageContextTarget(e?.target)) {
      e.preventDefault();
    }
  };

  const onDragStart = (e) => {
    const el = resolveTargetElement(e?.target);
    if (el && String(el.tagName || '').toUpperCase() === 'IMG') {
      e.preventDefault();
    }
  };

  const onKeyDown = (e) => {
    if (isBrowserZoomShortcut(e)) {
      e.preventDefault();
    }
  };

  win.addEventListener?.('wheel', onWheel, { passive: false, capture: true });
  doc.addEventListener?.('touchstart', onTouchStart, { passive: false, capture: true });
  doc.addEventListener?.('touchmove', onTouchMove, { passive: false, capture: true });
  doc.addEventListener?.('touchend', onTouchEndOrCancel, { passive: true, capture: true });
  doc.addEventListener?.('touchcancel', onTouchEndOrCancel, { passive: true, capture: true });
  doc.addEventListener?.('gesturestart', onGesture, { passive: false, capture: true });
  doc.addEventListener?.('gesturechange', onGesture, { passive: false, capture: true });
  doc.addEventListener?.('gestureend', onGesture, { passive: false, capture: true });
  doc.addEventListener?.('contextmenu', onContextMenu, { capture: true });
  doc.addEventListener?.('dragstart', onDragStart, { capture: true });
  win.addEventListener?.('keydown', onKeyDown, { capture: true });

  const cleanup = () => {
    cleanupKeyboardGuard();
    cleanupTypingPreview();
    win.removeEventListener?.('wheel', onWheel, { capture: true });
    doc.removeEventListener?.('touchstart', onTouchStart, { capture: true });
    doc.removeEventListener?.('touchmove', onTouchMove, { capture: true });
    doc.removeEventListener?.('touchend', onTouchEndOrCancel, { capture: true });
    doc.removeEventListener?.('touchcancel', onTouchEndOrCancel, { capture: true });
    doc.removeEventListener?.('gesturestart', onGesture, { capture: true });
    doc.removeEventListener?.('gesturechange', onGesture, { capture: true });
    doc.removeEventListener?.('gestureend', onGesture, { capture: true });
    doc.removeEventListener?.('contextmenu', onContextMenu, { capture: true });
    doc.removeEventListener?.('dragstart', onDragStart, { capture: true });
    win.removeEventListener?.('keydown', onKeyDown, { capture: true });
    if (win[ZOOM_GUARD_CLEANUP_KEY] === cleanup) {
      delete win[ZOOM_GUARD_CLEANUP_KEY];
    }
  };

  win[ZOOM_GUARD_CLEANUP_KEY] = cleanup;
  return cleanup;
}
