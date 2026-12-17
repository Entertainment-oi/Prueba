// PANEL DE DIAGNÓSTICO TEMPORAL (quitar cuando se resuelva el problema de la barra marrón).
// Muestra, en una esquina, los valores reales de pantalla mientras se desliza la barra del sistema.
export const DEBUG_VIEWPORT_BUILD = 'diag-1';
const DEBUG_VIEWPORT_ENABLED = true;

let _installed = false;

export function installViewportDebug() {
  if (_installed || !DEBUG_VIEWPORT_ENABLED) return;
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    let top = window;
    try {
      top = window.top && window.top.document ? window.top : window;
    } catch (_) {
      top = window;
    }
    const tdoc = top.document;
    if (!tdoc || !tdoc.body || typeof tdoc.createElement !== 'function') return;
    if (tdoc.getElementById('m3d-debug-vp')) {
      _installed = true;
      return;
    }
    _installed = true;
    const el = tdoc.createElement('pre');
    el.id = 'm3d-debug-vp';
    el.style.cssText =
      'position:fixed;left:6px;bottom:6px;z-index:2147483647;margin:0;padding:4px 6px;' +
      'background:rgba(0,0,0,.78);color:#7CFC9A;font:10px/1.25 monospace;white-space:pre;' +
      'pointer-events:none;border-radius:4px;max-width:70vw;';
    tdoc.body.appendChild(el);

    const events = [];
    const log = (name) => {
      events.push(`${(Date.now() % 100000)}:${name}`);
      if (events.length > 6) events.shift();
    };
    const mode = (w) => {
      for (const m of ['fullscreen', 'standalone', 'minimal-ui', 'browser']) {
        try {
          if (w.matchMedia(`(display-mode: ${m})`).matches) return m;
        } catch (_) {}
      }
      return '?';
    };
    const fmt = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : '?');
    const frameInfo = (w, label) => {
      const d = w.document;
      const vv = w.visualViewport;
      const rect = d.documentElement.getBoundingClientRect();
      const cs = w.getComputedStyle(d.documentElement);
      return (
        `${label} in ${w.innerWidth}x${w.innerHeight} out ${w.outerWidth}x${w.outerHeight}\n` +
        ` vv ${fmt(vv?.width)}x${fmt(vv?.height)} off ${fmt(vv?.offsetLeft)},${fmt(vv?.offsetTop)} pg ${fmt(vv?.pageTop)}\n` +
        ` html top ${fmt(rect.top)} h ${fmt(rect.height)} scrollY ${fmt(w.scrollY)}\n` +
        ` envTop ${cs.getPropertyValue('--safe-env-top').trim() || '-'} safeBar ${cs.getPropertyValue('--safe-bar-top').trim() || '-'}\n` +
        ` appvh ${cs.getPropertyValue('--app-vh').trim() || '-'} appvw ${cs.getPropertyValue('--app-vw').trim() || '-'}`
      );
    };
    const render = () => {
      try {
        const s = top.screen;
        let text = `BUILD ${DEBUG_VIEWPORT_BUILD}  dpr ${top.devicePixelRatio}\n`;
        text += `screen ${s.width}x${s.height} avail ${s.availWidth}x${s.availHeight}\n`;
        text += `mode ${mode(top)}  fsEl ${tdoc.fullscreenElement ? 'YES' : 'no'}  vis ${tdoc.visibilityState}\n`;
        text += frameInfo(top, 'TOP') + '\n';
        if (window !== top) {
          const fr = tdoc.getElementById('m3d-shell-frame');
          const r = fr ? fr.getBoundingClientRect() : null;
          text += `frame top ${fmt(r?.top)} h ${fmt(r?.height)}\n`;
          text += frameInfo(window, 'CHILD') + '\n';
        }
        text += 'ev ' + events.join(' ');
        el.textContent = text;
      } catch (e) {
        el.textContent = 'debug error: ' + e;
      }
    };

    const wins = window === top ? [top] : [top, window];
    for (const w of wins) {
      for (const n of ['resize', 'blur', 'focus', 'orientationchange', 'pageshow', 'scroll']) {
        w.addEventListener(n, () => {
          log(`${w === top ? 'T' : 'C'}.${n}`);
          render();
        }, { passive: true, capture: n === 'scroll' });
      }
      w.visualViewport?.addEventListener?.('resize', () => {
        log(`${w === top ? 'T' : 'C'}.vvresize`);
        render();
      });
      w.visualViewport?.addEventListener?.('scroll', () => {
        log(`${w === top ? 'T' : 'C'}.vvscroll`);
        render();
      });
      for (const n of ['pointercancel', 'touchcancel', 'touchstart', 'fullscreenchange', 'visibilitychange']) {
        w.document.addEventListener(n, () => {
          log(`${w === top ? 'T' : 'C'}.${n}`);
          render();
        }, { passive: true, capture: true });
      }
    }
    top.setInterval(render, 400);
    render();
  } catch (_) {
    /* el diagnóstico nunca debe romper la app */
  }
}
