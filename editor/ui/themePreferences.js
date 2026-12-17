import {
  parseHexColor,
  rgbToHex,
  hexToHsv,
  hsvToHex,
  hsvToRgb,
} from '../../src/modules/paint.js';

export const THEME_STORAGE_KEY = 'made3d_theme_config_v1';
export const HUB_GRADIENT_STORAGE_KEY = 'made3d_hub_gradient_v1';
export const APP_ICON_STORAGE_KEY = 'made3d_app_icon_v1';
export const EDITOR_LAYOUT_MODE_KEY = 'made3d_editor_layout_target_v1';

export const DEFAULT_FONT_UI =
  "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
export const DEFAULT_FONT_DISPLAY = DEFAULT_FONT_UI;
export const DEFAULT_FONT_MONO =
  "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

export const HUB_GRADIENT_PRESETS = [
  {
    id: 'glassmorphism',
    name: 'Cristal Azul-Morado',
    description: 'Bruma suave de azul pizarra, índigo y violeta empolvado sobre vidrio oscuro',
    colors: ['#2b4570', '#3f477d', '#58427a'],
    angle: 135,
    style: 'mesh',
    intensity: 0.68,
  },
  {
    id: 'aurora',
    name: 'Aurora Boreal',
    description: 'Cian glacial, índigo eléctrico y menta boreal',
    colors: ['#22d3ee', '#818cf8', '#34d399'],
    angle: 135,
    style: 'mesh',
    intensity: 0.78,
  },
  {
    id: 'cyber-sunset',
    name: 'Atardecer Cyber',
    description: 'Magenta neón, ámbar dorado y violeta nocturno',
    colors: ['#ff4da6', '#f59e0b', '#8b5cf6'],
    angle: 130,
    style: 'mesh',
    intensity: 0.82,
  },
  {
    id: 'solar-obsidian',
    name: 'Obsidiana Solar',
    description: 'Ámbar fundido, coral intenso y oro cálido',
    colors: ['#f59e0b', '#ef4444', '#fbbf24'],
    angle: 140,
    style: 'mesh',
    intensity: 0.76,
  },
  {
    id: 'deep-ocean',
    name: 'Océano Abisal',
    description: 'Azul cielo, cobalto profundo y turquesa',
    colors: ['#38bdf8', '#2563eb', '#06b6d4'],
    angle: 145,
    style: 'mesh',
    intensity: 0.8,
  },
  {
    id: 'emerald-mist',
    name: 'Esmeralda Mística',
    description: 'Verde esmeralda, jade y destello aguamarina',
    colors: ['#34d399', '#10b981', '#22d3ee'],
    angle: 125,
    style: 'mesh',
    intensity: 0.76,
  },
  {
    id: 'sakura-night',
    name: 'Sakura Nocturna',
    description: 'Rosa cerezo, orquídea suave y carmesí',
    colors: ['#fb7185', '#e879f9', '#f43f5e'],
    angle: 135,
    style: 'mesh',
    intensity: 0.8,
  },
  {
    id: 'cosmic-nebula',
    name: 'Nebulosa Cósmica',
    description: 'Lila estelar, azul índigo y fucsia espacial',
    colors: ['#c084fc', '#6366f1', '#ec4899'],
    angle: 150,
    style: 'mesh',
    intensity: 0.84,
  },
  {
    id: 'magma-ruby',
    name: 'Magma & Rubí',
    description: 'Naranja volcánico, rubí y púrpura oscuro',
    colors: ['#fb923c', '#e11d48', '#9333ea'],
    angle: 120,
    style: 'linear',
    intensity: 0.75,
  },
  {
    id: 'electric-mint',
    name: 'Menta Eléctrica',
    description: 'Lima neón, turquesa vivo y azul eléctrico',
    colors: ['#a3e635', '#2dd4bf', '#0ea5e9'],
    angle: 135,
    style: 'linear',
    intensity: 0.74,
  },
  {
    id: 'ice-prism',
    name: 'Prisma Glacial',
    description: 'Hielo cristalino, lavanda suave y rosa polar',
    colors: ['#67e8f9', '#a5b4fc', '#f0abfc'],
    angle: 140,
    style: 'radial',
    intensity: 0.78,
  },
];

export const THEME_PRESETS = [
  {
    id: 'glassmorphism',
    name: 'Glassmorphism',
    description: 'Vidrio esmerilado elegante de azul a morado suave',
    accent: '#5b78bd',
    accentStrong: '#745ca3',
    accentInk: '#c7d2f2',
    bg: '#090c14',
    bgElev: '#0f1423',
    panel: 'rgba(18, 24, 44, 0.72)',
    panelSolid: '#12182b',
    panelHover: '#1a223b',
    panelElev: '#202948',
    swatchGradient: 'linear-gradient(135deg, #4b6aa3 0%, #6069ab 52%, #745ca3 100%)',
    font: DEFAULT_FONT_UI,
    fontDisplay: DEFAULT_FONT_DISPLAY,
    mono: DEFAULT_FONT_MONO,
  },
  {
    id: 'amber',
    name: 'Ámbar Studio',
    description: 'Clásico cálido de Made3D',
    accent: '#f59e0b',
    accentStrong: '#d97706',
    accentInk: '#fde68a',
    bg: '#0d0e12',
    bgElev: '#14161d',
    panel: 'rgba(20, 22, 28, 0.94)',
    panelSolid: '#16181f',
    panelHover: '#1c1f29',
    panelElev: '#1e212b',
    font: DEFAULT_FONT_UI,
    fontDisplay: DEFAULT_FONT_DISPLAY,
    mono: DEFAULT_FONT_MONO,
  },
  {
    id: 'ocean',
    name: 'Océano Cian',
    description: 'Azul frío de alto contraste',
    accent: '#38bdf8',
    accentStrong: '#0284c7',
    accentInk: '#bae6fd',
    bg: '#0a0f16',
    bgElev: '#101723',
    panel: 'rgba(17, 24, 36, 0.94)',
    panelSolid: '#131b29',
    panelHover: '#192335',
    panelElev: '#1c273b',
    font: DEFAULT_FONT_UI,
    fontDisplay: DEFAULT_FONT_DISPLAY,
    mono: DEFAULT_FONT_MONO,
  },
  {
    id: 'emerald',
    name: 'Esmeralda',
    description: 'Verde técnico equilibrado',
    accent: '#34d399',
    accentStrong: '#059669',
    accentInk: '#a7f3d0',
    bg: '#0a100e',
    bgElev: '#101916',
    panel: 'rgba(17, 27, 23, 0.94)',
    panelSolid: '#131f1b',
    panelHover: '#192823',
    panelElev: '#1c2d27',
    font: DEFAULT_FONT_UI,
    fontDisplay: DEFAULT_FONT_DISPLAY,
    mono: DEFAULT_FONT_MONO,
  },
  {
    id: 'violet',
    name: 'Amatista',
    description: 'Violeta creativo moderno',
    accent: '#a78bfa',
    accentStrong: '#7c3aed',
    accentInk: '#ddd6fe',
    bg: '#0e0c14',
    bgElev: '#151220',
    panel: 'rgba(22, 18, 34, 0.94)',
    panelSolid: '#181425',
    panelHover: '#201a31',
    panelElev: '#241e38',
    font: DEFAULT_FONT_UI,
    fontDisplay: DEFAULT_FONT_DISPLAY,
    mono: DEFAULT_FONT_MONO,
  },
  {
    id: 'crimson',
    name: 'Carmesí',
    description: 'Rosa coral energético',
    accent: '#fb7185',
    accentStrong: '#e11d48',
    accentInk: '#fecdd3',
    bg: '#120c10',
    bgElev: '#1a1217',
    panel: 'rgba(28, 19, 24, 0.94)',
    panelSolid: '#1f151b',
    panelHover: '#281b23',
    panelElev: '#2c1e27',
    font: DEFAULT_FONT_UI,
    fontDisplay: DEFAULT_FONT_DISPLAY,
    mono: DEFAULT_FONT_MONO,
  },
  {
    id: 'graphite',
    name: 'Grafito Puro',
    description: 'Neutro monocromático suave',
    accent: '#94a3b8',
    accentStrong: '#64748b',
    accentInk: '#e2e8f0',
    bg: '#0c0d10',
    bgElev: '#13151a',
    panel: 'rgba(20, 22, 27, 0.94)',
    panelSolid: '#17191f',
    panelHover: '#1e2129',
    panelElev: '#222630',
    font: DEFAULT_FONT_UI,
    fontDisplay: DEFAULT_FONT_DISPLAY,
    mono: DEFAULT_FONT_MONO,
  },
  {
    id: 'christmas',
    name: 'Navidad',
    description: 'Rojo festivo, pino y tipografía navideña',
    accent: '#ef4444',
    accentStrong: '#b91c1c',
    accentInk: '#fde08e',
    bg: '#07120d',
    bgElev: '#0d1e17',
    panel: 'rgba(13, 29, 22, 0.94)',
    panelSolid: '#0f221a',
    panelHover: '#152e23',
    panelElev: '#193629',
    swatchGradient: 'linear-gradient(135deg, #ef4444 0%, #15803d 55%, #fbbf24 100%)',
    font: "'Lora', Georgia, 'Times New Roman', serif",
    fontDisplay: "'Mountains of Christmas', 'Lora', Georgia, serif",
    mono: DEFAULT_FONT_MONO,
  },
  {
    id: 'gta6',
    name: 'GTA VI',
    description: 'Vice neón, atardecer y fuente urbana',
    accent: '#ff4da6',
    accentStrong: '#c026d3',
    accentInk: '#ffd6a5',
    bg: '#0c0814',
    bgElev: '#140d22',
    panel: 'rgba(20, 13, 34, 0.94)',
    panelSolid: '#170f26',
    panelHover: '#221638',
    panelElev: '#281a42',
    swatchGradient: 'linear-gradient(135deg, #ff4da6 0%, #8b5cf6 52%, #ff9e44 100%)',
    font: "'Chakra Petch', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    fontDisplay: "'Anton', 'Chakra Petch', Impact, sans-serif",
    mono: DEFAULT_FONT_MONO,
  },
];

export const DEFAULT_THEME_CONFIG = {
  presetId: 'glassmorphism',
  customHex: '#5b78bd',
};

export const DEFAULT_APP_ICON_CONFIG = {
  mode: 'theme',
  presetId: 'glassmorphism',
};

export function normalizeHexColor(raw, fallback = DEFAULT_THEME_CONFIG.customHex) {
  const str = String(raw || '').trim();
  if (!str) return fallback;
  const prefixed = str.startsWith('#') ? str : `#${str}`;
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(prefixed)) return fallback;
  const [r, g, b] = parseHexColor(prefixed);
  return rgbToHex(r, g, b).toLowerCase();
}

function mixRgbHex(baseRgb, tintRgb, amount) {
  const t = Math.max(0, Math.min(1, Number(amount) || 0));
  const r = Math.round(baseRgb[0] + (tintRgb[0] - baseRgb[0]) * t);
  const g = Math.round(baseRgb[1] + (tintRgb[1] - baseRgb[1]) * t);
  const b = Math.round(baseRgb[2] + (tintRgb[2] - baseRgb[2]) * t);
  return rgbToHex(r, g, b);
}

function getRelativeLuminance([r, g, b]) {
  const toLin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function normalizeThemeConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_THEME_CONFIG };
  }
  const presetId = typeof raw.presetId === 'string' ? raw.presetId.trim() : '';
  const preset = THEME_PRESETS.find((p) => p.id === presetId);
  if (preset) {
    return {
      presetId: preset.id,
      customHex: normalizeHexColor(raw.customHex, preset.accent),
    };
  }
  if (presetId === 'custom') {
    return {
      presetId: 'custom',
      customHex: normalizeHexColor(raw.customHex, DEFAULT_THEME_CONFIG.customHex),
    };
  }
  return { ...DEFAULT_THEME_CONFIG };
}

export function buildThemeCssVars(rawConfig = null) {
  const cfg = normalizeThemeConfig(rawConfig);
  const preset = THEME_PRESETS.find((p) => p.id === cfg.presetId);

  if (preset) {
    const rgb = parseHexColor(preset.accent);
    const contrast = getRelativeLuminance(rgb) > 0.36 ? '#111215' : '#f8fafc';
    return {
      presetId: preset.id,
      accentHex: preset.accent,
      vars: {
        '--accent': preset.accent,
        '--accent-strong': preset.accentStrong,
        '--accent-soft': `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.16)`,
        '--accent-border': `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.48)`,
        '--accent-ink': preset.accentInk,
        '--accent-contrast': contrast,
        '--bg': preset.bg,
        '--bg-elev': preset.bgElev,
        '--panel': preset.panel,
        '--panel-solid': preset.panelSolid,
        '--panel-hover': preset.panelHover,
        '--panel-elev': preset.panelElev,
        '--font': preset.font || DEFAULT_FONT_UI,
        '--font-display': preset.fontDisplay || preset.font || DEFAULT_FONT_DISPLAY,
        '--mono': preset.mono || DEFAULT_FONT_MONO,
      },
    };
  }

  const accentHex = normalizeHexColor(cfg.customHex, DEFAULT_THEME_CONFIG.customHex);
  const rgb = parseHexColor(accentHex);
  const hsv = hexToHsv(accentHex);
  const strongHex = hsvToHex(hsv.h, Math.min(1, hsv.s * 1.05), Math.max(0.18, hsv.v * 0.8));
  const [ir, ig, ib] = hsvToRgb(hsv.h, Math.max(0.18, hsv.s * 0.45), Math.max(0.92, hsv.v));
  const accentInk = rgbToHex(ir, ig, ib);
  const contrast = getRelativeLuminance(rgb) > 0.36 ? '#111215' : '#f8fafc';

  const bg = mixRgbHex([13, 14, 18], rgb, 0.04);
  const bgElev = mixRgbHex([20, 22, 29], rgb, 0.055);
  const panelSolid = mixRgbHex([22, 24, 31], rgb, 0.06);
  const panelHover = mixRgbHex([28, 31, 41], rgb, 0.08);
  const panelElev = mixRgbHex([30, 33, 43], rgb, 0.085);
  const [pr, pg, pb] = parseHexColor(panelSolid);

  return {
    presetId: 'custom',
    accentHex,
    vars: {
      '--accent': accentHex,
      '--accent-strong': strongHex,
      '--accent-soft': `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.16)`,
      '--accent-border': `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.48)`,
      '--accent-ink': accentInk,
      '--accent-contrast': contrast,
      '--bg': bg,
      '--bg-elev': bgElev,
      '--panel': `rgba(${pr}, ${pg}, ${pb}, 0.94)`,
      '--panel-solid': panelSolid,
      '--panel-hover': panelHover,
      '--panel-elev': panelElev,
      '--font': DEFAULT_FONT_UI,
      '--font-display': DEFAULT_FONT_DISPLAY,
      '--mono': DEFAULT_FONT_MONO,
    },
  };
}

export function readThemeConfig() {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_THEME_CONFIG };
    return normalizeThemeConfig(JSON.parse(raw));
  } catch (_) {
    return { ...DEFAULT_THEME_CONFIG };
  }
}

export function writeThemeConfig(config) {
  const normalized = normalizeThemeConfig(config);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(normalized));
  } catch (_) {
    /* ignore storage errors */
  }
  return normalized;
}

export function normalizeAppIconConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_APP_ICON_CONFIG };
  }
  const mode = raw.mode === 'preset' ? 'preset' : 'theme';
  const rawPresetId = typeof raw.presetId === 'string' ? raw.presetId.trim() : '';
  const preset = THEME_PRESETS.find((p) => p.id === rawPresetId);
  if (mode === 'preset' && preset) {
    return {
      mode: 'preset',
      presetId: preset.id,
    };
  }
  return {
    mode: 'theme',
    presetId: preset ? preset.id : DEFAULT_APP_ICON_CONFIG.presetId,
  };
}

export function readAppIconConfig(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { ...DEFAULT_APP_ICON_CONFIG };
  }
  try {
    const raw = storage.getItem(APP_ICON_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APP_ICON_CONFIG };
    return normalizeAppIconConfig(JSON.parse(raw));
  } catch (_) {
    return { ...DEFAULT_APP_ICON_CONFIG };
  }
}

export function writeAppIconConfig(
  config,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalized = normalizeAppIconConfig(config);
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(APP_ICON_STORAGE_KEY, JSON.stringify(normalized));
    } catch (_) {
      /* ignore storage errors */
    }
  }
  return normalized;
}

export function resolveAppIconPalette(themeResult = null, iconConfig = null) {
  const resolvedTheme = themeResult?.vars ? themeResult : buildThemeCssVars(readThemeConfig());
  const resolvedIcon = normalizeAppIconConfig(iconConfig || readAppIconConfig());
  if (resolvedIcon.mode === 'preset') {
    const preset = THEME_PRESETS.find((p) => p.id === resolvedIcon.presetId);
    if (preset) {
      return {
        mode: 'preset',
        presetId: preset.id,
        name: preset.name,
        bg: preset.bg,
        ink: preset.accentInk,
        accent: preset.accent,
        accentStrong: preset.accentStrong,
      };
    }
  }
  const activePreset = THEME_PRESETS.find((p) => p.id === resolvedTheme.presetId);
  return {
    mode: 'theme',
    presetId: resolvedTheme.presetId,
    name: activePreset ? activePreset.name : resolvedTheme.accentHex.toUpperCase(),
    bg: resolvedTheme.vars['--bg'],
    ink: resolvedTheme.vars['--accent-ink'],
    accent: resolvedTheme.vars['--accent'],
    accentStrong: resolvedTheme.vars['--accent-strong'],
  };
}

export function buildAppIconSvg(
  palette,
  { gradientId = 'madeIconGrad', ariaLabel = 'Made3D Studio Beta' } = {}
) {
  const bg = normalizeHexColor(palette?.bg, '#0d0e12');
  const ink = normalizeHexColor(palette?.ink, '#fde68a');
  const accent = normalizeHexColor(palette?.accent, '#f59e0b');
  const accentStrong = normalizeHexColor(palette?.accentStrong, '#d97706');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="${ariaLabel}">
  <defs>
    <linearGradient id="${gradientId}" x1="140" y1="120" x2="370" y2="390" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${ink}" />
      <stop offset="55%" stop-color="${accent}" />
      <stop offset="100%" stop-color="${accentStrong}" />
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="${bg}" />
  <rect x="2" y="2" width="508" height="508" rx="114" fill="none" stroke="#ffffff" stroke-opacity="0.09" stroke-width="4" />
  <path d="M242,126 Q256,118 270,126 L360,178 Q374,186 374,202 V310 Q374,326 360,334 L270,386 Q256,394 242,386 L152,334 Q138,326 138,310 V202 Q138,186 152,178 Z" fill="url(#${gradientId})" />
  <path d="M138,194 L256,262 L374,194 M256,262 V394" fill="none" stroke="${bg}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;
}

export function buildAppIconDataUri(palette, options = {}) {
  const svg = buildAppIconSvg(palette, options);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function applyAppIconToDocument(
  themeResult = null,
  iconConfig = null,
  doc = typeof document !== 'undefined' ? document : null
) {
  const resolvedIcon = normalizeAppIconConfig(iconConfig || readAppIconConfig());
  const palette = resolveAppIconPalette(themeResult, resolvedIcon);
  const svg = buildAppIconSvg(palette);
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  if (doc) {
    try {
      if (doc.documentElement?.dataset) {
        doc.documentElement.dataset.appIconMode = resolvedIcon.mode;
        doc.documentElement.dataset.appIconPreset = palette.presetId || 'custom';
      }
      if (typeof doc.querySelectorAll === 'function') {
        for (const link of doc.querySelectorAll('link[rel="icon"]')) {
          link.setAttribute?.('href', dataUri);
          if ('href' in link) link.href = dataUri;
        }
        for (const img of doc.querySelectorAll(
          'img.hub-logo, img.settings-logo, img.boot-loader-logo, .info-brand-mark img'
        )) {
          img.setAttribute?.('src', dataUri);
          if ('src' in img) img.src = dataUri;
        }
      }
      if (typeof doc.querySelector === 'function') {
        const themeMeta = doc.querySelector('meta[name="theme-color"]');
        const metaBg = themeResult?.vars?.['--bg'] || palette.bg;
        if (themeMeta && metaBg) {
          themeMeta.setAttribute?.('content', metaBg);
        }
      }
    } catch (_) {
      /* ignore DOM errors in partial mock environments */
    }
  }

  return { iconConfig: resolvedIcon, palette, svg, dataUri };
}

export const DEFAULT_HUB_GRADIENT_CONFIG = {
  enabled: false,
  presetId: 'glassmorphism',
  colors: ['#2b4570', '#3f477d', '#58427a'],
  angle: 135,
  style: 'mesh',
  intensity: 0.68,
};

export function normalizeHubGradientConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_HUB_GRADIENT_CONFIG,
      colors: [...DEFAULT_HUB_GRADIENT_CONFIG.colors],
    };
  }
  const presetId = typeof raw.presetId === 'string' ? raw.presetId.trim() : '';
  const preset = HUB_GRADIENT_PRESETS.find((p) => p.id === presetId);
  const rawColors = Array.isArray(raw.colors)
    ? raw.colors
    : preset
      ? preset.colors
      : DEFAULT_HUB_GRADIENT_CONFIG.colors;
  const colors = rawColors
    .slice(0, 3)
    .map((c, idx) =>
      normalizeHexColor(
        c,
        (preset?.colors || DEFAULT_HUB_GRADIENT_CONFIG.colors)[idx] || '#22d3ee'
      )
    );
  while (colors.length < 2) {
    colors.push(colors[0] || '#818cf8');
  }
  const angleNum = Number(raw.angle);
  const angle = Number.isFinite(angleNum)
    ? ((Math.round(angleNum) % 360) + 360) % 360
    : preset?.angle ?? DEFAULT_HUB_GRADIENT_CONFIG.angle;
  const style =
    raw.style === 'linear' || raw.style === 'radial' || raw.style === 'mesh'
      ? raw.style
      : preset?.style ?? DEFAULT_HUB_GRADIENT_CONFIG.style;
  const intNum = Number(raw.intensity);
  const intensity = Number.isFinite(intNum)
    ? Math.max(0.2, Math.min(1, Math.round(intNum * 100) / 100))
    : preset?.intensity ?? DEFAULT_HUB_GRADIENT_CONFIG.intensity;
  return {
    enabled: Boolean(raw.enabled),
    presetId: preset ? preset.id : presetId === 'custom' ? 'custom' : 'custom',
    colors,
    angle,
    style,
    intensity,
  };
}

export function readHubGradientConfig(
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  if (!storage || typeof storage.getItem !== 'function') {
    return normalizeHubGradientConfig(null);
  }
  try {
    const raw = storage.getItem(HUB_GRADIENT_STORAGE_KEY);
    if (!raw) return normalizeHubGradientConfig(null);
    return normalizeHubGradientConfig(JSON.parse(raw));
  } catch (_) {
    return normalizeHubGradientConfig(null);
  }
}

export function writeHubGradientConfig(
  config,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalized = normalizeHubGradientConfig(config);
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(HUB_GRADIENT_STORAGE_KEY, JSON.stringify(normalized));
    } catch (_) {
      /* ignore storage errors */
    }
  }
  return normalized;
}

export function clearHubGradientConfig(
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  if (storage && typeof storage.removeItem === 'function') {
    try {
      storage.removeItem(HUB_GRADIENT_STORAGE_KEY);
    } catch (_) {
      /* ignore storage errors */
    }
  }
  return normalizeHubGradientConfig(null);
}

export function buildHubGradientCssVars(rawGradient, baseBgHex = '#0d0e12') {
  const cfg = normalizeHubGradientConfig(rawGradient);
  const c1 = cfg.colors[0] || '#22d3ee';
  const c2 = cfg.colors[1] || '#818cf8';
  const c3 = cfg.colors[2] || c2;
  const rgb1 = parseHexColor(c1);
  const rgb2 = parseHexColor(c2);
  const rgb3 = parseHexColor(c3);
  const bg = normalizeHexColor(baseBgHex, '#0d0e12');
  const k = cfg.intensity;
  const rgba = (rgb, alpha) =>
    `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0.04, Math.min(0.85, alpha)).toFixed(3)})`;

  const accentGradient =
    cfg.colors.length >= 3
      ? `linear-gradient(${cfg.angle}deg, ${c1} 0%, ${c2} 52%, ${c3} 100%)`
      : `linear-gradient(${cfg.angle}deg, ${c1} 0%, ${c2} 100%)`;

  let hubBgGradient;
  if (cfg.style === 'linear') {
    hubBgGradient = [
      `linear-gradient(${cfg.angle}deg, ${rgba(rgb1, 0.24 * k)} 0%, ${rgba(rgb2, 0.22 * k)} 52%, ${rgba(rgb3, 0.2 * k)} 100%)`,
      `radial-gradient(880px 440px at 14% -6%, ${rgba(rgb1, 0.22 * k)}, transparent 65%)`,
      bg,
    ].join(', ');
  } else if (cfg.style === 'radial') {
    hubBgGradient = [
      `radial-gradient(1050px 560px at 50% 0%, ${rgba(rgb1, 0.34 * k)}, transparent 68%)`,
      `radial-gradient(820px 520px at 84% 78%, ${rgba(rgb2, 0.28 * k)}, transparent 66%)`,
      `radial-gradient(760px 480px at 12% 88%, ${rgba(rgb3, 0.22 * k)}, transparent 68%)`,
      bg,
    ].join(', ');
  } else {
    hubBgGradient = [
      `radial-gradient(960px 480px at 10% -4%, ${rgba(rgb1, 0.32 * k)}, transparent 64%)`,
      `radial-gradient(880px 460px at 92% 4%, ${rgba(rgb2, 0.28 * k)}, transparent 62%)`,
      `radial-gradient(840px 500px at 52% 106%, ${rgba(rgb3, 0.22 * k)}, transparent 66%)`,
      bg,
    ].join(', ');
  }

  return {
    config: cfg,
    vars: {
      '--hub-bg-gradient': hubBgGradient,
      '--accent-gradient': accentGradient,
      '--hub-card-glow': rgba(rgb2, 0.34),
    },
  };
}

export function applyHubGradientToDocument(
  gradientConfig = null,
  doc = typeof document !== 'undefined' ? document : null,
  baseBgHex = null
) {
  const resolved = gradientConfig
    ? normalizeHubGradientConfig(gradientConfig)
    : readHubGradientConfig();
  if (!doc?.documentElement?.style) return { config: resolved, vars: null };
  const style = doc.documentElement.style;
  if (!resolved.enabled) {
    if (doc.documentElement.dataset) {
      delete doc.documentElement.dataset.hubGradient;
    }
    style.removeProperty?.('--hub-bg-gradient');
    style.removeProperty?.('--accent-gradient');
    style.removeProperty?.('--hub-card-glow');
    return { config: resolved, vars: null };
  }
  const bg = baseBgHex || style.getPropertyValue?.('--bg') || '#0d0e12';
  const built = buildHubGradientCssVars(resolved, bg);
  for (const [key, val] of Object.entries(built.vars)) {
    style.setProperty(key, val);
  }
  if (doc.documentElement.dataset) {
    doc.documentElement.dataset.hubGradient = 'on';
  }
  return built;
}

export function applyThemeToDocument(
  config = null,
  doc = typeof document !== 'undefined' ? document : null
) {
  const targetDoc = doc;
  const resolvedConfig = config ? normalizeThemeConfig(config) : readThemeConfig();
  const built = buildThemeCssVars(resolvedConfig);
  if (targetDoc?.documentElement?.style) {
    const style = targetDoc.documentElement.style;
    for (const [key, val] of Object.entries(built.vars)) {
      style.setProperty(key, val);
    }
    targetDoc.documentElement.dataset.themePreset = built.presetId;
  }
  let explicitHubGradient = null;
  try {
    const rawHub =
      typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
        ? localStorage.getItem(HUB_GRADIENT_STORAGE_KEY)
        : null;
    if (rawHub) explicitHubGradient = JSON.parse(rawHub);
  } catch (_) {
    explicitHubGradient = null;
  }
  let hubGradientOverride = null;
  if (built.presetId === 'glassmorphism') {
    if (!explicitHubGradient) {
      hubGradientOverride = {
        enabled: true,
        presetId: 'glassmorphism',
        colors: ['#2b4570', '#3f477d', '#58427a'],
        angle: 135,
        style: 'mesh',
        intensity: 0.68,
      };
    }
  } else if (
    explicitHubGradient?.enabled &&
    (explicitHubGradient?.presetId === 'glassmorphism' || explicitHubGradient?.presetId === 'sueno-cyber')
  ) {
    hubGradientOverride = { enabled: false };
  }
  const hubGradient = applyHubGradientToDocument(
    hubGradientOverride,
    targetDoc,
    built.vars['--bg']
  );
  const appIcon = applyAppIconToDocument(built, null, targetDoc);
  return { config: resolvedConfig, ...built, hubGradient, appIcon };
}

export function syncThemeAcrossTabs(onThemeUpdated = null) {
  if (typeof window === 'undefined') return () => {};
  const refresh = () => {
    const applied = applyThemeToDocument();
    if (typeof onThemeUpdated === 'function') onThemeUpdated(applied);
  };
  const onStorage = (e) => {
    if (
      !e.key ||
      e.key === THEME_STORAGE_KEY ||
      e.key === HUB_GRADIENT_STORAGE_KEY ||
      e.key === APP_ICON_STORAGE_KEY
    ) {
      refresh();
    }
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('pageshow', refresh);
  window.addEventListener('focus', refresh);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('pageshow', refresh);
    window.removeEventListener('focus', refresh);
  };
}

export function readEditorLayoutMode(
  isPhone = false,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  if (!isPhone) return 'horizontal';
  if (!storage) return 'horizontal';
  try {
    const saved = storage.getItem(EDITOR_LAYOUT_MODE_KEY);
    return saved === 'vertical' ? 'vertical' : 'horizontal';
  } catch (_) {
    return 'horizontal';
  }
}

export function writeEditorLayoutMode(
  mode,
  isPhone = false,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const next = isPhone && mode === 'vertical' ? 'vertical' : 'horizontal';
  if (storage) {
    try {
      storage.setItem(EDITOR_LAYOUT_MODE_KEY, next);
    } catch (_) {
      /* ignore */
    }
  }
  return next;
}
