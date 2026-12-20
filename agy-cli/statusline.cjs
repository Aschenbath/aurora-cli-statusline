#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stripVTControlCharacters } = require('node:util');

const RESET = '\x1b[0m';
const MIN_BAR_WIDTH = 8;
const SHORT_MODEL_BAR = 14;
const SEP_TEXT = ' • ';
const CACHE_VERSION = 3;
const CACHE_MAX_ENTRIES = 30;
const CYCLE_STATE_MAX_ENTRIES = 200;
const SEEN_KEYS_MAX = 500;

const GRAPHEME_SEGMENTER =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('en', { granularity: 'grapheme' })
    : null;

function buildPalette({
  barStops,
  ecgBarStops,
  dangerStops,
  dim,
  tip,
  white,
  gray,
  dark,
  teal,
  blue,
  pink,
  gold,
  green,
  coral,
  sheenTints,
}) {
  return {
    model: white,
    modelMuted: dark,
    modelSub: gray,
    modelTag: dark,
    effortFg: pink,
    teal,
    blue,
    green,
    orange: gold,
    gold,
    yellow: gold,
    coral,
    dim: dark,
    rule: dim,
    barEmpty: dim,
    ecgIdle: dim,
    barTip: tip,
    barStops,
    ecgBarStops: ecgBarStops || [teal, green, teal, blue],
    dangerStops,
    sheenTints: sheenTints || [tip, teal, gold, blue],
  };
}

// 7 aurora spectrum palettes: Aurora (default dark pastel) + Borealis + Corona + Glacier + Sakura + Mono + Latte
const PALETTES = {
  aurora: {
    model: [228, 234, 252],
    modelMuted: [152, 160, 188],
    modelSub: [172, 180, 208],
    modelTag: [126, 134, 160],
    effortFg: [248, 178, 224],
    teal: [148, 226, 213],
    blue: [137, 180, 250],
    green: [166, 227, 161],
    orange: [250, 179, 135],
    gold: [249, 210, 149],
    yellow: [249, 226, 175],
    coral: [243, 139, 168],
    dim: [136, 143, 168],
    rule: [84, 90, 114],
    barEmpty: [78, 84, 108],
    ecgIdle: [92, 99, 126],
    barTip: [244, 248, 255],
    barStops: [
      [148, 226, 213], // teal
      [137, 180, 250], // sky blue
      [224, 168, 248], // lavender magenta
      [243, 139, 168], // coral pink
    ],
    ecgBarStops: [
      [148, 226, 213],
      [166, 227, 161],
      [148, 226, 213],
      [137, 180, 250],
    ],
    dangerStops: [
      [243, 139, 168],
      [250, 179, 135],
      [243, 139, 168],
      [220, 90, 126],
    ],
    sheenTints: [
      [214, 255, 248], // pearl cyan
      [255, 224, 250], // soft orchid
      [255, 244, 216], // warm champagne
      [224, 236, 255], // ice periwinkle
    ],
  },
  borealis: buildPalette({
    barStops: [[168, 249, 162], [110, 242, 200], [116, 215, 255], [147, 180, 255]],
    ecgBarStops: [[168, 249, 162], [110, 242, 200], [116, 215, 255], [168, 249, 162]],
    dangerStops: [[243, 139, 168], [250, 179, 135], [243, 139, 168], [220, 90, 126]],
    dim: [68, 86, 96],
    tip: [242, 255, 248],
    white: [236, 250, 245],
    gray: [180, 212, 206],
    dark: [130, 158, 156],
    teal: [110, 242, 200],
    blue: [116, 215, 255],
    pink: [168, 249, 162],
    gold: [232, 246, 176],
    green: [168, 249, 162],
    coral: [243, 139, 168],
  }),
  corona: buildPalette({
    barStops: [[255, 216, 158], [255, 155, 179], [247, 120, 186], [198, 149, 255]],
    ecgBarStops: [[255, 216, 158], [255, 172, 188], [247, 120, 186], [198, 149, 255]],
    dangerStops: [[255, 118, 138], [255, 178, 128], [255, 118, 138], [230, 88, 116]],
    dim: [86, 76, 102],
    tip: [255, 246, 244],
    white: [245, 240, 238],
    gray: [188, 178, 202],
    dark: [148, 142, 168],
    teal: [255, 216, 158],
    blue: [255, 155, 179],
    pink: [247, 120, 186],
    gold: [255, 226, 168],
    green: [184, 235, 198],
    coral: [255, 118, 138],
  }),
  glacier: buildPalette({
    barStops: [[142, 240, 232], [130, 200, 255], [165, 180, 252], [196, 181, 253]],
    ecgBarStops: [[142, 240, 232], [166, 235, 218], [130, 200, 255], [165, 180, 252]],
    dangerStops: [[243, 139, 168], [250, 179, 135], [243, 139, 168], [215, 92, 128]],
    dim: [72, 84, 108],
    tip: [242, 248, 255],
    white: [238, 244, 255],
    gray: [188, 202, 224],
    dark: [136, 152, 178],
    teal: [142, 240, 232],
    blue: [130, 200, 255],
    pink: [196, 181, 253],
    gold: [248, 228, 176],
    green: [166, 235, 208],
    coral: [243, 139, 168],
  }),
  sakura: buildPalette({
    barStops: [[255, 196, 221], [255, 146, 194], [212, 165, 255], [154, 200, 255]],
    ecgBarStops: [[255, 196, 221], [212, 165, 255], [154, 200, 255], [255, 146, 194]],
    dangerStops: [[255, 118, 148], [255, 174, 158], [255, 118, 148], [225, 84, 122]],
    dim: [86, 76, 104],
    tip: [255, 244, 252],
    white: [248, 240, 248],
    gray: [202, 186, 218],
    dark: [148, 138, 168],
    teal: [255, 196, 221],
    blue: [154, 200, 255],
    pink: [255, 146, 194],
    gold: [252, 226, 184],
    green: [184, 238, 208],
    coral: [255, 118, 148],
  }),
  mono: buildPalette({
    barStops: [[244, 247, 255], [200, 211, 232], [154, 168, 196], [220, 232, 245]],
    ecgBarStops: [[244, 247, 255], [206, 224, 232], [244, 247, 255], [186, 198, 220]],
    dangerStops: [[243, 139, 168], [250, 179, 135], [243, 139, 168], [215, 85, 120]],
    dim: [74, 80, 98],
    tip: [255, 255, 255],
    white: [244, 247, 255],
    gray: [198, 206, 222],
    dark: [134, 142, 160],
    teal: [214, 226, 242],
    blue: [192, 208, 232],
    pink: [228, 214, 240],
    gold: [234, 226, 204],
    green: [166, 227, 161],
    coral: [243, 139, 168],
  }),
  latte: buildPalette({
    barStops: [[4, 165, 229], [30, 102, 245], [136, 57, 239], [210, 15, 57]],
    dangerStops: [[210, 15, 57], [223, 142, 29], [210, 15, 57], [190, 18, 60]],
    dim: [134, 138, 156],
    tip: [30, 32, 48],
    white: [76, 79, 105],
    gray: [108, 111, 133],
    dark: [140, 143, 161],
    teal: [23, 146, 153],
    blue: [30, 102, 245],
    pink: [234, 118, 203],
    gold: [223, 142, 29],
    green: [64, 160, 43],
    coral: [210, 15, 57],
    sheenTints: [[30, 32, 48], [30, 102, 245], [234, 118, 203], [23, 146, 153]],
  }),
};

const PALETTE = PALETTES.aurora;
const PALETTE_ALIASES = { amber: 'corona', nord: 'glacier' };
const PALETTE_SET = ['aurora', 'borealis', 'corona', 'glacier', 'sakura', 'mono', 'latte', 'auto'];
const BAR_MODE_SET = ['drain', 'used'];
const BAR_ORDER = [
  'pcb', 'dna', 'ecg', 'quantum', 'solenoid', 'vernier',
  'eye', 'fiber', 'tape', 'polymer', 'axon', 'chirp', 'vortex', 'gears', 'feynman', 'warp',
];
const BADGE_SET = ['atom', 'planet', 'cradle', 'radar', 'benzene', 'isotope', 'helix', 'prism', 'pulsar', 'pendulum', 'magnet', 'crystal', 'off'];
const TPS_SET = ['ecg', 'fft', 'gyro', 'cradle', 'osc', 'gauge', 'binary', 'off'];
const CYCLE_TRIGGER_PCT = 95;
const CYCLE_RESET_PCT = 80;
const DEFAULT_PREFS = {
  bar: 'pcb',
  barMode: 'drain',
  badge: 'atom',
  badgePos: 'mid',
  tpsMeter: 'ecg',
  pixel: false,
  palette: 'aurora',
  lowRed: true,
  cycle: false,
  doppler: false,
  phaseShift: false,
};

const PRESETS = {
  lab:   { bar: 'pcb',     badge: 'atom',    badgePos: 'mid', tpsMeter: 'ecg',    pixel: false, lowRed: true, doppler: false, phaseShift: false, cycle: false },
  cyber: { bar: 'chirp',   badge: 'pulsar',  badgePos: 'mid', tpsMeter: 'gauge',  pixel: false, lowRed: true, doppler: true,  phaseShift: false, cycle: false },
  swiss: { bar: 'gears',   badge: 'crystal', badgePos: 'mid', tpsMeter: 'gauge',  pixel: false, lowRed: true, doppler: false, phaseShift: false, cycle: false },
  bio:   { bar: 'polymer', badge: 'helix',   badgePos: 'mid', tpsMeter: 'ecg',    pixel: false, lowRed: true, doppler: false, phaseShift: false, cycle: false },
  retro: { bar: 'tape',    badge: 'radar',   badgePos: 'mid', tpsMeter: 'binary', pixel: true,  lowRed: true, doppler: false, phaseShift: false, cycle: false },
  morph: { bar: 'warp',    badge: 'prism',   badgePos: 'mid', tpsMeter: 'gauge',  pixel: false, lowRed: true, doppler: true,  phaseShift: true,  cycle: false },
  zen:   { bar: 'vernier', badge: 'off',     badgePos: 'mid', tpsMeter: 'off',    pixel: false, lowRed: true, doppler: false, phaseShift: false, cycle: false },
};

const PROJECT_WHITELIST = new Set([
  'preset', 'bar', 'barMode', 'badge', 'badgePos', 'tpsMeter', 'pixel',
  'palette', 'lowRed', 'doppler', 'phaseShift', 'cycle',
]);

const PIXEL_RANGES = [
  [0xe900, 0xe90f, 0xec90], [0xe920, 0xe92f, 0xeca0], [0xe940, 0xe950, 0xecb0],
  [0xe960, 0xe970, 0xecc1], [0xe980, 0xe99f, 0xecd2], [0xe9a0, 0xe9a3, 0xecf2],
  [0xe9a8, 0xe9af, 0xecf6], [0xe9b0, 0xe9cf, 0xecfe], [0xe9d0, 0xe9ef, 0xed1e],
  [0xe9f0, 0xe9f7, 0xed3e], [0xea00, 0xea0f, 0xed46], [0xea10, 0xea1f, 0xed56],
  [0xea20, 0xea3f, 0xed66], [0xea50, 0xea6f, 0xed86], [0xea70, 0xea7f, 0xeda6],
  [0xea80, 0xea90, 0xedb6], [0xeaa0, 0xeab0, 0xedc7], [0xeac0, 0xead0, 0xedd8],
  [0xeae0, 0xeaff, 0xede9], [0xeb00, 0xeb1f, 0xee09], [0xeb20, 0xeb38, 0xee29],
  [0xeb40, 0xeb50, 0xee42], [0xeb60, 0xeb70, 0xee53], [0xeb80, 0xeb91, 0xee64],
  [0xeba0, 0xebb3, 0xee76], [0xebc0, 0xebcf, 0xee8a], [0xebd0, 0xebef, 0xee9a],
  [0xebf0, 0xec0f, 0xeeba], [0xec10, 0xec2f, 0xeeda], [0xec30, 0xec3f, 0xeefa],
  [0xec40, 0xec4f, 0xef0a], [0xec50, 0xec5f, 0xef1a], [0xec60, 0xec7f, 0xef2a],
  [0xec80, 0xec8f, 0xef4a],
];

let _cachedDatabaseSync;
function getDatabaseSync() {
  if (_cachedDatabaseSync !== undefined) return _cachedDatabaseSync;
  try {
    ({ DatabaseSync: _cachedDatabaseSync } = require('node:sqlite'));
  } catch {
    _cachedDatabaseSync = null;
  }
  return _cachedDatabaseSync;
}

function expandHome(p) {
  if (!p) return p;
  if (p === '~') return os.homedir();
  if (p.startsWith('~/') || p.startsWith('~\\')) {
    return path.join(os.homedir(), p.slice(2));
  }
  return p;
}

const XTERM_CUBE_LEVELS = [0, 95, 135, 175, 215, 255];

function isLightXtermBg(bg) {
  if (bg >= 0 && bg <= 15) {
    return bg === 7 || (bg >= 9 && bg <= 15);
  }
  if (bg >= 16 && bg <= 231) {
    const idx = bg - 16;
    const r = XTERM_CUBE_LEVELS[Math.floor(idx / 36)];
    const g = XTERM_CUBE_LEVELS[Math.floor((idx % 36) / 6)];
    const b = XTERM_CUBE_LEVELS[idx % 6];
    return 0.299 * r + 0.587 * g + 0.114 * b >= 145;
  }
  if (bg >= 232 && bg <= 255) {
    return bg >= 244;
  }
  return false;
}

function resolvePrefsPath() {
  const envPath = String(process.env.AURORA_PREFS_PATH || '').trim();
  if (envPath) return path.resolve(expandHome(envPath));
  const home = os.homedir();
  const primary = path.join(home, '.claude', 'plugins', 'local', 'aurora-statusline', 'prefs.json');
  if (tryStat(primary)?.isFile()) return primary;
  const xdg = path.join(home, '.config', 'aurora-statusline', 'prefs.json');
  if (tryStat(xdg)?.isFile()) return xdg;
  return tryStat(path.join(home, '.claude'))?.isDirectory() ? primary : xdg;
}

function normalizePaletteName(name) {
  if (typeof name !== 'string') return '';
  const key = name.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(PALETTE_ALIASES, key)
    ? PALETTE_ALIASES[key]
    : key;
}

function resolvePaletteName(name) {
  const norm = normalizePaletteName(name);
  if (norm === 'auto') {
    for (const key of ['AURORA_THEME', 'TERM_THEME']) {
      const theme = String(process.env[key] || '').trim().toLowerCase();
      if (theme === 'light') return 'latte';
      if (theme === 'dark') return 'aurora';
    }
    const raw = String(process.env.COLORFGBG || '').trim();
    if (raw) {
      const parts = raw.split(';').map((s) => s.trim()).filter(Boolean);
      if (parts.length > 0) {
        const last = parts[parts.length - 1];
        if (/^\d+$/.test(last)) {
          const bg = Number.parseInt(last, 10);
          if (isLightXtermBg(bg)) {
            return 'latte';
          }
        }
      }
    }
    return 'aurora';
  }
  return Object.prototype.hasOwnProperty.call(PALETTES, norm) ? norm : 'aurora';
}

function resolvePalette(name = 'aurora') {
  return PALETTES[resolvePaletteName(name)];
}

function mapGlyphCp(cp, pixel) {
  if (!pixel) return cp;
  let lo = 0;
  let hi = PIXEL_RANGES.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const r = PIXEL_RANGES[mid];
    if (cp < r[0]) hi = mid - 1;
    else if (cp > r[1]) lo = mid + 1;
    else return r[2] + (cp - r[0]);
  }
  return cp;
}

function pxStr(pixel, ...cps) {
  return pixel
    ? String.fromCodePoint(...cps.map((c) => mapGlyphCp(c, true)))
    : String.fromCodePoint(...cps);
}

function applyPrefsDict(base, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  if (typeof raw.preset === 'string' && Object.prototype.hasOwnProperty.call(PRESETS, raw.preset)) {
    Object.assign(base, PRESETS[raw.preset]);
  }
  if (BAR_ORDER.includes(raw.bar)) base.bar = raw.bar;
  if (BAR_MODE_SET.includes(raw.barMode)) base.barMode = raw.barMode;
  if (BADGE_SET.includes(raw.badge)) base.badge = raw.badge;
  if (['mid', 'left', 'right', 'footer'].includes(raw.badgePos)) base.badgePos = raw.badgePos;
  if (TPS_SET.includes(raw.tpsMeter)) base.tpsMeter = raw.tpsMeter;
  if (typeof raw.pixel === 'boolean') base.pixel = raw.pixel;
  const normPalette = normalizePaletteName(raw.palette);
  if (PALETTE_SET.includes(normPalette)) base.palette = normPalette;
  if (typeof raw.lowRed === 'boolean') base.lowRed = raw.lowRed;
  if (typeof raw.cycle === 'boolean') base.cycle = raw.cycle;
  if (typeof raw.doppler === 'boolean') base.doppler = raw.doppler;
  if (typeof raw.phaseShift === 'boolean') base.phaseShift = raw.phaseShift;
  return base;
}

function extractProjectCwd(state) {
  if (state && typeof state === 'object') {
    if (typeof state.cwd === 'string' && state.cwd.trim()) return state.cwd.trim();
    if (typeof state.workspace === 'string' && state.workspace.trim()) return state.workspace.trim();
    if (state.workspace && typeof state.workspace === 'object') {
      for (const k of ['current_dir', 'project_dir', 'cwd', 'path']) {
        if (typeof state.workspace[k] === 'string' && state.workspace[k].trim()) {
          return state.workspace[k].trim();
        }
      }
    }
  }
  try {
    return process.cwd();
  } catch {
    return '';
  }
}

function loadProjectOverride(cwd) {
  if (!cwd) return null;
  try {
    const cfgPath = path.join(cwd, '.aurora.json');
    if (!tryStat(cfgPath)?.isFile()) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8').replace(/^\uFEFF/, ''));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const filtered = {};
    for (const key of Object.keys(raw)) {
      if (PROJECT_WHITELIST.has(key)) {
        filtered[key] = raw[key];
      }
    }
    return filtered;
  } catch {
    return null;
  }
}

function loadGlobalSciencePrefs() {
  const prefsPath = resolvePrefsPath();
  try {
    const raw = JSON.parse(fs.readFileSync(prefsPath, 'utf8').replace(/^\uFEFF/, ''));
    return applyPrefsDict({ ...DEFAULT_PREFS }, raw);
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function loadSciencePrefs(state = null) {
  const prefs = loadGlobalSciencePrefs();
  const cwd = extractProjectCwd(state);
  const override = loadProjectOverride(cwd);
  if (override) {
    applyPrefsDict(prefs, override);
  }
  return prefs;
}

function pruneCycleState(map) {
  const entries = Object.entries(map)
    .map(([k, v]) => {
      if (typeof v === 'boolean') return [k, { armed: v, ts: 0 }];
      if (v && typeof v === 'object') return [k, { armed: v.armed !== false, ts: Number(v.ts) || 0 }];
      return [k, { armed: true, ts: 0 }];
    })
    .sort((a, b) => b[1].ts - a[1].ts)
    .slice(0, CYCLE_STATE_MAX_ENTRIES);
  return Object.fromEntries(entries);
}

function maybeCycleBar(prefs, state, ctxPct) {
  if (!prefs.cycle || ctxPct === null || ctxPct === undefined || !Number.isFinite(Number(ctxPct))) {
    return prefs;
  }
  const pct = Number(ctxPct);
  const dirs = resolveAppDataDirs(state);
  const statePath = path.join(dirs[0] || path.join(os.homedir(), '.gemini', 'antigravity-cli'), 'cache', 'statusline-cycle-state.json');
  const cid = safeConversationId(state) || '__default__';
  const rawMap = readJsonSafe(statePath);
  const map = rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap) ? rawMap : {};
  const entry = map[cid];
  const armed = typeof entry === 'boolean' ? entry : entry?.armed !== false;
  const now = Date.now();
  if (pct >= CYCLE_TRIGGER_PCT && armed) {
    const idx = BAR_ORDER.indexOf(prefs.bar);
    const nextBar = BAR_ORDER[(idx + 1) % BAR_ORDER.length];
    const nextPrefs = { ...prefs, bar: nextBar };
    const globalPrefs = loadGlobalSciencePrefs();
    globalPrefs.bar = nextBar;
    writeJsonAtomic(resolvePrefsPath(), globalPrefs);
    map[cid] = { armed: false, ts: now };
    writeJsonAtomic(statePath, pruneCycleState(map));
    return nextPrefs;
  }
  if (pct <= CYCLE_RESET_PCT && !armed) {
    map[cid] = { armed: true, ts: now };
    writeJsonAtomic(statePath, pruneCycleState(map));
  }
  return prefs;
}

function scaleRgb(rgb, factor) {
  return [
    Math.max(0, Math.min(255, Math.round(rgb[0] * factor))),
    Math.max(0, Math.min(255, Math.round(rgb[1] * factor))),
    Math.max(0, Math.min(255, Math.round(rgb[2] * factor))),
  ];
}

function badgeColor(style, pal = PALETTE) {
  if (style === 'planet' || style === 'prism') return pal.effortFg;
  if (style === 'cradle' || style === 'pendulum') return pal.yellow;
  if (style === 'radar' || style === 'helix') return pal.green;
  if (style === 'benzene' || style === 'magnet') return pal.orange;
  if (style === 'isotope' || style === 'pulsar') return pal.coral;
  if (style === 'crystal') return pal.blue;
  return pal.teal;
}

function buildBadgeGlyph(style, phase, pixel = false) {
  if (style === 'off') return '';
  const f16 = ((Math.floor(phase * 5.2) % 16) + 16) % 16;
  const f8 = ((Math.floor(phase * 3.1) % 8) + 8) % 8;
  if (style === 'atom') return pxStr(pixel, 0xe9b0 + f16, 0xe9c0 + f16);
  if (style === 'planet') return pxStr(pixel, 0xe9d0 + f16, 0xe9e0 + f16);
  if (style === 'cradle') return pxStr(pixel, 0xea50 + f16, 0xea60 + f16);
  if (style === 'radar') return pxStr(pixel, 0xea20 + f16, 0xea30 + f16);
  if (style === 'benzene') return pxStr(pixel, 0xe9f0 + f8);
  if (style === 'helix') return pxStr(pixel, 0xebc0 + f16);
  if (style === 'prism') return pxStr(pixel, 0xebd0 + f16, 0xebe0 + f16);
  if (style === 'pulsar') return pxStr(pixel, 0xebf0 + f16, 0xec00 + f16);
  if (style === 'pendulum') return pxStr(pixel, 0xec10 + f16, 0xec20 + f16);
  if (style === 'magnet') return pxStr(pixel, 0xec30 + f16);
  if (style === 'crystal') return pxStr(pixel, 0xec40 + f16);
  return pxStr(pixel, 0xea70 + f16);
}

function buildTpsMeterSpan(style, isActive, tpsVal, phase, activeRgb, pixel = false, pal = PALETTE) {
  if (style === 'off') return null;
  const speed = isActive ? 0.35 + Math.min(1.45, ((tpsVal || 20) / 120) * 1.45) : 0;
  const f16 = ((Math.floor(phase * (4.0 + speed * 4.5)) % 16) + 16) % 16;
  if (style === 'ecg') {
    if (!isActive) {
      return { span: { text: pxStr(pixel, 0xe950).repeat(4), rgb: pal.ecgIdle, sheen: 0.22 }, width: 4 };
    }
    let text = '';
    for (let i = 0; i < 4; i += 1) {
      text += pxStr(pixel, 0xe940 + (((i * 4 + f16) % 16) + 16) % 16);
    }
    return { span: { text, rgb: activeRgb, sheen: 0.78 }, width: 4 };
  }
  if (style === 'fft') {
    const norm = Math.min(1, Math.max(0.15, (tpsVal || 20) / 90));
    let text = '';
    for (let i = 0; i < 4; i += 1) {
      const osc = isActive ? 0.5 + 0.5 * Math.sin(phase * 5.2 + i * 1.45) : 0;
      const lvl = isActive ? Math.min(15, Math.max(1, Math.round((0.18 + 0.82 * norm * osc) * 15))) : 0;
      text += pxStr(pixel, 0xea10 + lvl);
    }
    return {
      span: { text, rgb: isActive ? activeRgb : pal.ecgIdle, sheen: isActive ? 0.78 : 0.22 },
      width: 4,
    };
  }
  if (style === 'gyro') {
    return {
      span: {
        text: pxStr(pixel, 0xea00 + (isActive ? f16 : 0)),
        rgb: isActive ? activeRgb : pal.ecgIdle,
        sheen: isActive ? 0.78 : 0.22,
      },
      width: 1,
    };
  }
  if (style === 'osc') {
    if (!isActive) {
      return { span: { text: pxStr(pixel, 0xe950).repeat(4), rgb: pal.ecgIdle, sheen: 0.22 }, width: 4 };
    }
    let text = '';
    for (let i = 0; i < 4; i += 1) {
      text += pxStr(pixel, 0xec50 + (((i * 4 + f16) % 16) + 16) % 16);
    }
    return { span: { text, rgb: activeRgb, sheen: 0.78 }, width: 4 };
  }
  if (style === 'gauge') {
    const lvl = isActive ? Math.min(15, Math.max(1, Math.round((Math.min(120, tpsVal || 20) / 120) * 15))) : 0;
    return {
      span: {
        text: pxStr(pixel, 0xec60 + lvl, 0xec70 + lvl),
        rgb: isActive ? activeRgb : pal.ecgIdle,
        sheen: isActive ? 0.78 : 0.22,
      },
      width: 2,
    };
  }
  if (style === 'binary') {
    const f2 = ((f16 + 7) % 16 + 16) % 16;
    return {
      span: {
        text: pxStr(pixel, 0xec80 + (isActive ? f16 : 0), 0xec80 + (isActive ? f2 : 0)),
        rgb: isActive ? activeRgb : pal.ecgIdle,
        sheen: isActive ? 0.78 : 0.22,
      },
      width: 2,
    };
  }
  const cf = isActive ? f16 : 0;
  return {
    span: {
      text: pxStr(pixel, 0xea50 + cf, 0xea60 + cf),
      rgb: isActive ? activeRgb : pal.ecgIdle,
      sheen: isActive ? 0.78 : 0.22,
    },
    width: 2,
  };
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerpRgb(a, b, t) {
  const k = clamp01(t);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function gradientRgb(stops, pos) {
  const count = stops.length;
  if (count === 0) return [255, 255, 255];
  if (count === 1) return stops[0];
  const wrapped = ((pos % 1) + 1) % 1;
  const scaled = wrapped * count;
  const idx = Math.floor(scaled) % count;
  const nxt = (idx + 1) % count;
  return lerpRgb(stops[idx], stops[nxt], scaled - Math.floor(scaled));
}

function charWidth(ch) {
  const cp = ch.codePointAt(0);
  if (cp === undefined || cp === 0 || cp < 0x20 || (cp >= 0x7f && cp < 0xa0)) return 0;
  if (
    cp === 0x200b ||
    cp === 0x200c ||
    cp === 0x200d ||
    cp === 0xfeff ||
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    (cp >= 0xe0100 && cp <= 0xe01ef) ||
    (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0x1ab0 && cp <= 0x1aff) ||
    (cp >= 0x1dc0 && cp <= 0x1dff) ||
    (cp >= 0x20d0 && cp <= 0x20ff) ||
    (cp >= 0xfe20 && cp <= 0xfe2f)
  ) {
    return 0;
  }
  if (
    cp >= 0x1100 &&
    (cp <= 0x115f ||
      cp === 0x2329 ||
      cp === 0x232a ||
      (cp >= 0x2e80 && cp <= 0x303e) ||
      (cp >= 0x3040 && cp <= 0xa4cf) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe10 && cp <= 0xfe19) ||
      (cp >= 0xfe30 && cp <= 0xfe6f) ||
      (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) ||
      (cp >= 0x1f1e6 && cp <= 0x1f1ff) ||
      (cp >= 0x1f300 && cp <= 0x1faf8) ||
      (cp >= 0x20000 && cp <= 0x3fffd))
  ) {
    return 2;
  }
  return 1;
}

function graphemeSegments(text) {
  if (!text) return [];
  if (GRAPHEME_SEGMENTER) {
    const out = [];
    for (const { segment } of GRAPHEME_SEGMENTER.segment(text)) {
      out.push(segment);
    }
    return out;
  }
  return Array.from(text);
}

function graphemeWidth(seg) {
  if (!seg) return 0;
  let hasRegional = false;
  let w = 0;
  for (const ch of seg) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x1f1e6 && cp <= 0x1f1ff) {
      hasRegional = true;
    }
    w += charWidth(ch);
  }
  if (w === 0) return 0;
  if (seg.includes('\u200d') || seg.includes('\ufe0f') || hasRegional) {
    return 2;
  }
  return w;
}

function displayWidth(text) {
  let w = 0;
  for (const seg of graphemeSegments(text)) {
    w += graphemeWidth(seg);
  }
  return w;
}

function truncateDisplay(text, maxWidth) {
  if (maxWidth <= 0) return '';
  if (displayWidth(text) <= maxWidth) return text;
  if (maxWidth === 1) return '…';
  const out = [];
  let used = 0;
  const limit = maxWidth - 1;
  for (const seg of graphemeSegments(text)) {
    const w = graphemeWidth(seg);
    if (used + w > limit) break;
    out.push(seg);
    used += w;
  }
  return `${out.join('').trimEnd()}…`;
}

function clean(value) {
  return stripVTControlCharacters(String(value ?? ''))
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toNum(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function fmtTokens(tokens) {
  if (tokens === null || tokens === undefined || !Number.isFinite(tokens) || tokens < 0) return '--';
  if (tokens >= 1_000_000) {
    const scaled = tokens / 1_000_000;
    if (Number.isInteger(scaled)) return `${scaled}M`;
    return `${scaled.toFixed(2)}M`;
  }
  if (tokens >= 1_000) {
    const scaled = tokens / 1_000;
    if (Number.isInteger(scaled)) return `${scaled}K`;
    return `${scaled.toFixed(1)}K`;
  }
  return `${Math.floor(tokens)}`;
}

function fmtTps(value) {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return null;
  if (value >= 10) return `${Math.round(value)}`;
  return value.toFixed(1);
}

function splitModelParts(rawName) {
  for (const marker of [' · ', '-·-', ' • ']) {
    const idx = rawName.indexOf(marker);
    if (idx > 0) {
      const head = rawName.slice(0, idx).trim();
      const tail = rawName.slice(idx + marker.length).trim();
      if (head) return { headRaw: head, embeddedProvider: tail };
    }
  }
  return { headRaw: rawName, embeddedProvider: '' };
}

function modelInfo(model) {
  const rawName = clean(
    typeof model === 'object' && model !== null
      ? model.display_name || model.id || ''
      : model || ''
  );
  const { headRaw, embeddedProvider } = splitModelParts(rawName);
  let name = headRaw.split('/').pop() || '';
  name = name.replace(/\s*\(1M context\)/i, '').trim();

  const suffix = name.match(/\s*(?:\((low|medium|high|xhigh|extra|max)\)|:(low|medium|high|xhigh|extra|max))$/i);
  const base = suffix ? name.slice(0, suffix.index).trim() : name;

  const rawEffort = clean(
    (typeof model === 'object' && model !== null ? model.effort : '') ||
    suffix?.[1] ||
    suffix?.[2] ||
    ''
  ).toLowerCase();

  const effort = rawEffort === 'extra' ? 'xhigh' : rawEffort;
  const provider =
    embeddedProvider ||
    clean(typeof model === 'object' && model !== null ? model.provider || '' : '');
  return { label: base || 'unknown', provider, effort };
}

function safeConversationId(state) {
  const raw = String(state?.conversation_id || state?.session_id || '').trim();
  return /^[a-zA-Z0-9_-]{8,128}$/.test(raw) ? raw : '';
}

function resolveAppDataDirs(state) {
  const dirs = [];
  const add = (dir) => {
    if (!dir) return;
    const resolved = path.resolve(dir);
    if (!dirs.some((d) => d.toLowerCase() === resolved.toLowerCase())) dirs.push(resolved);
  };
  const homeGemini = path.join(os.homedir(), '.gemini');
  add(path.join(homeGemini, 'antigravity-cli'));

  const tp = typeof state?.transcript_path === 'string' ? state.transcript_path.trim() : '';
  if (tp) {
    const normalized = path.resolve(tp);
    const marker = `${path.sep}brain${path.sep}`;
    const idx = normalized.toLowerCase().lastIndexOf(marker);
    if (idx > 0) {
      const derived = normalized.slice(0, idx);
      if (path.basename(derived).toLowerCase() === 'antigravity') {
        add(path.join(path.dirname(derived), 'antigravity-cli'));
      }
      add(derived);
    }
  }
  add(path.join(homeGemini, 'antigravity'));
  return dirs;
}

function tryStat(filePath) {
  try {
    return fs.statSync(filePath);
  } catch {
    return null;
  }
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

function syncSleepMs(ms) {
  try {
    const sab = new SharedArrayBuffer(4);
    Atomics.wait(new Int32Array(sab), 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) {}
  }
}

function writeJsonAtomic(filePath, obj) {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(tmpPath, JSON.stringify(obj), 'utf8');
    let lastErr = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        fs.renameSync(tmpPath, filePath);
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (attempt < 2 && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES')) {
          syncSleepMs(15);
        } else {
          break;
        }
      }
    }
    if (lastErr) throw lastErr;
    return true;
  } catch {
    return false;
  } finally {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
  }
}

// Minimal protobuf reader for agy gen_metadata (handles >53-bit varints, bounds checks, signed 64-bit)
const SIGN_BIT_64 = 1n << 63n;
const TWO_POW_64 = 1n << 64n;

function pbGet(buf, field) {
  if (!Buffer.isBuffer(buf)) return undefined;
  let i = 0;
  const len = buf.length;
  const vi = () => {
    let x = 0n;
    let shift = 0n;
    let c = 0;
    let count = 0;
    do {
      if (i >= len || count >= 10) return null;
      c = buf[i++];
      if (shift < 64n) {
        x |= BigInt(c & 0x7f) << shift;
      }
      shift += 7n;
      count += 1;
    } while ((c & 0x80) !== 0);
    return x;
  };
  while (i < len) {
    const key = vi();
    if (key === null) return undefined;
    const k = Number(key >> 3n);
    const wt = Number(key & 7n);
    if (k === 0) return undefined;
    let v;
    if (wt === 0) {
      const raw = vi();
      if (raw === null) return undefined;
      const masked = raw & (TWO_POW_64 - 1n);
      v = masked >= SIGN_BIT_64 ? Number(masked - TWO_POW_64) : Number(masked);
    } else if (wt === 2) {
      const nBig = vi();
      if (nBig === null || nBig < 0n || nBig > BigInt(len - i)) return undefined;
      const n = Number(nBig);
      v = buf.subarray(i, i + n);
      i += n;
    } else if (wt === 1) {
      if (i + 8 > len) return undefined;
      i += 8;
    } else if (wt === 5) {
      if (i + 4 > len) return undefined;
      i += 4;
    } else {
      return undefined;
    }
    if (k === field && v !== undefined) return v;
  }
  return undefined;
}

function pbNum(buf, field) {
  const v = pbGet(buf, field);
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function pbDur(b) {
  if (!Buffer.isBuffer(b)) return 0;
  const sec = pbNum(b, 1);
  const nanos = pbNum(b, 2);
  if (!Number.isFinite(sec) || !Number.isFinite(nanos) || sec < 0 || nanos < 0) {
    return 0;
  }
  const total = sec + nanos / 1e9;
  return Number.isFinite(total) && total > 0 ? total : 0;
}

const pbStr = (b, max = 80) => (Buffer.isBuffer(b) ? b.toString('utf8').slice(0, max) : '');

function buildRowAnchor(row) {
  if (!row || !Number.isFinite(Number(row.rowid))) return null;
  const buf = row.data
    ? (Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data))
    : Buffer.alloc(0);
  return {
    rowid: Number(row.rowid),
    len: buf.length,
    headHex: buf.subarray(0, 32).toString('hex'),
  };
}

function sameRowAnchor(a, b) {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  return a.rowid === b.rowid && a.len === b.len && a.headHex === b.headHex;
}

function parseDbStatsIncremental(dbPath, prevCursor = null) {
  const DatabaseSync = getDatabaseSync();
  if (!DatabaseSync) return null;

  const dbStat = tryStat(dbPath);
  const curFileId = dbStat
    ? { ino: Number(dbStat.ino || 0), birthMs: Number(dbStat.birthtimeMs || 0) }
    : null;

  let db = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: 150 });
    const meta = db.prepare('SELECT COALESCE(MAX(rowid), 0) AS max_id, COUNT(*) AS cnt FROM gen_metadata').get();
    const maxRowid = Number(meta?.max_id || 0);
    const rowCount = Number(meta?.cnt || 0);

    const firstRow = db
      .prepare('SELECT rowid, data FROM gen_metadata WHERE data IS NOT NULL ORDER BY rowid ASC LIMIT 1')
      .get();
    const curFirstAnchor = buildRowAnchor(firstRow);

    let anchorsValid = false;
    if (
      prevCursor &&
      typeof prevCursor === 'object' &&
      Number.isFinite(prevCursor.lastRowid) &&
      prevCursor.lastRowid > 0 &&
      maxRowid >= prevCursor.lastRowid &&
      rowCount >= (Number(prevCursor.rowCount) || 0) &&
      prevCursor.acc &&
      prevCursor.firstAnchor &&
      prevCursor.lastAnchor
    ) {
      const inoOk =
        !curFileId ||
        !prevCursor.fileId ||
        !curFileId.ino ||
        !prevCursor.fileId.ino ||
        curFileId.ino === prevCursor.fileId.ino;
      if (inoOk && sameRowAnchor(curFirstAnchor, prevCursor.firstAnchor)) {
        const prevLastRow = db
          .prepare('SELECT rowid, data FROM gen_metadata WHERE rowid = ?')
          .get(prevCursor.lastRowid);
        const curPrevLastAnchor = buildRowAnchor(prevLastRow);
        if (sameRowAnchor(curPrevLastAnchor, prevCursor.lastAnchor)) {
          anchorsValid = true;
        }
      }
    }

    const canResume = anchorsValid;

    const seenArr = canResume && Array.isArray(prevCursor.seenKeys) ? prevCursor.seenKeys.slice(-SEEN_KEYS_MAX) : [];
    const seen = new Set(seenArr);
    let cumTokens = canResume ? (Number(prevCursor.acc.cumTokens) || 0) : 0;
    let calls = canResume ? (Number(prevCursor.acc.calls) || 0) : 0;
    let totalOut = canResume ? (Number(prevCursor.acc.totalOut) || 0) : 0;
    let totalDur = canResume ? (Number(prevCursor.acc.totalDur) || 0) : 0;
    let lastTps = canResume ? (prevCursor.acc.lastTps ?? null) : null;
    let lastSpeedTps = canResume ? (prevCursor.acc.lastSpeedTps ?? null) : null;
    let lastCachePct = canResume ? (prevCursor.acc.lastCachePct ?? null) : null;
    let lastContextUsed = canResume ? (prevCursor.acc.lastContextUsed ?? null) : null;
    let lastRowid = canResume ? prevCursor.lastRowid : 0;

    const stmt = canResume
      ? db.prepare('SELECT rowid, data FROM gen_metadata WHERE rowid > ? ORDER BY rowid')
      : db.prepare('SELECT rowid, data FROM gen_metadata ORDER BY rowid');
    const iter = canResume ? stmt.iterate(lastRowid) : stmt.iterate();

    for (const r of iter) {
      if (Number.isFinite(Number(r?.rowid))) {
        lastRowid = Number(r.rowid);
      }
      if (!r?.data) continue;
      const g = Buffer.isBuffer(r.data) ? r.data : Buffer.from(r.data);
      const exec = pbGet(g, 4);
      const cm = pbGet(g, 1);
      if (!Buffer.isBuffer(cm)) continue;
      const u = pbGet(cm, 4);
      if (!Buffer.isBuffer(u)) continue;

      const inp = Math.max(0, pbNum(u, 2));
      const cw = Math.max(0, pbNum(u, 4));
      const cr = Math.max(0, pbNum(u, 5));
      const out = Math.max(
        Math.max(0, pbNum(u, 3)),
        Math.max(0, pbNum(u, 9)) + Math.max(0, pbNum(u, 10)),
      );
      if (!inp && !cr && !cw && !out) continue;

      const rid = pbStr(pbGet(u, 11), 80);
      const eid = pbStr(exec, 80);
      const dedupKey = rid || `${eid}:${inp}:${cr}:${out}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      seenArr.push(dedupKey);
      if (seenArr.length > SEEN_KEYS_MAX) {
        const evicted = seenArr.shift();
        seen.delete(evicted);
      }

      calls += 1;
      cumTokens += inp + cr + cw + out;

      const promptTotal = inp + cr + cw;
      if (promptTotal > 0) {
        lastContextUsed = promptTotal;
        lastCachePct = Math.round((cr / promptTotal) * 100);
      }

      const ttftSec = pbDur(pbGet(cm, 11));
      const streamSec = pbDur(pbGet(cm, 12));
      const totalSec = ttftSec + streamSec;
      if (out > 0 && totalSec >= 0.05 && out / totalSec <= 2000) {
        const tps = out / totalSec;
        totalOut += out;
        totalDur += totalSec;
        lastTps = tps;
        if (out >= 10) lastSpeedTps = tps;
      }
    }

    const finalLastRowid = Math.max(lastRowid, maxRowid);
    const finalLastRow = finalLastRowid > 0
      ? db.prepare('SELECT rowid, data FROM gen_metadata WHERE rowid = ?').get(finalLastRowid)
      : null;
    const finalLastAnchor = buildRowAnchor(finalLastRow);

    const avgTps = totalDur > 0 ? totalOut / totalDur : null;
    const stats = {
      calls,
      cumTokens,
      lastTps: lastSpeedTps ?? lastTps,
      avgTps,
      cachePct: lastCachePct,
      lastContextUsed,
    };
    const cursor = {
      lastRowid: finalLastRowid,
      rowCount,
      firstAnchor: curFirstAnchor,
      lastAnchor: finalLastAnchor,
      fileId: curFileId,
      seenKeys: seenArr.slice(-SEEN_KEYS_MAX),
      acc: {
        calls,
        cumTokens,
        totalOut,
        totalDur,
        lastTps,
        lastSpeedTps,
        lastCachePct,
        lastContextUsed,
      },
    };
    return { stats, cursor };
  } catch {
    return null;
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
  }
}

function parseDbStats(dbPath) {
  return parseDbStatsIncremental(dbPath, null)?.stats ?? null;
}

function readConvStats(state) {
  const cid = safeConversationId(state);
  if (!cid) return null;

  const dirs = resolveAppDataDirs(state);
  let matchedDir = '';
  let dbPath = '';
  let stat = null;
  for (const dir of dirs) {
    const candidate = path.join(dir, 'conversations', `${cid}.db`);
    const st = tryStat(candidate);
    if (st) {
      matchedDir = dir;
      dbPath = candidate;
      stat = st;
      break;
    }
  }
  if (!stat) return null;

  const walStat = tryStat(`${dbPath}-wal`);
  const fp = `${CACHE_VERSION}|${stat.mtimeMs}:${stat.size}|${walStat ? `${walStat.mtimeMs}:${walStat.size}` : '0:0'}`;
  const cachePath = path.join(matchedDir, 'cache', 'statusline-aurora-cache.json');
  const cache = readJsonSafe(cachePath) || {};

  if (cache[cid]?.fp === fp && cache[cid]?.stats) {
    return cache[cid].stats;
  }

  const prevCursor = cache[cid]?.cursor || null;
  const result = parseDbStatsIncremental(dbPath, prevCursor);
  if (result) {
    cache[cid] = { fp, ts: Date.now(), stats: result.stats, cursor: result.cursor };
    const entries = Object.entries(cache)
      .sort((a, b) => (b[1]?.ts || 0) - (a[1]?.ts || 0))
      .slice(0, CACHE_MAX_ENTRIES);
    writeJsonAtomic(cachePath, Object.fromEntries(entries));
    return result.stats;
  }

  return cache[cid]?.stats || null;
}

const WEAK_MODEL_SUFFIX_RE = /(-cc-format|-preview|-thinking|-latest)$/i;

function stripWeakModelSuffix(head) {
  const match = head.match(WEAK_MODEL_SUFFIX_RE);
  if (match && match.index > 0) {
    return head.slice(0, match.index);
  }
  return head;
}

function buildHeadSpans(head, pal = PALETTE) {
  const match = head.match(WEAK_MODEL_SUFFIX_RE);
  if (match && match.index > 0) {
    return [
      { text: head.slice(0, match.index), rgb: pal.model, sheen: 0.72, bold: true },
      { text: head.slice(match.index), rgb: pal.modelMuted, sheen: 0.45 },
    ];
  }
  return [{ text: head, rgb: pal.model, sheen: 0.72, bold: true }];
}

function buildTailSpans(tail, pal = PALETTE) {
  const bracketRe = /(\s*\[[^\]]+\])$/;
  const match = tail.match(bracketRe);
  if (match && match.index > 0) {
    return [
      { text: tail.slice(0, match.index), rgb: pal.modelSub, sheen: 0.58 },
      { text: tail.slice(match.index), rgb: pal.modelTag, sheen: 0.36 },
    ];
  }
  return [{ text: tail, rgb: pal.modelSub, sheen: 0.58 }];
}

function buildLine1Spans(head, effort, provider, midBadge = null, pal = PALETTE) {
  const spans = [...buildHeadSpans(head, pal)];
  if (effort) {
    spans.push(
      { text: ' ', rgb: pal.dim, sheen: 0 },
      { text: effort, rgb: pal.effortFg, sheen: 0.72, bold: true },
    );
  }
  if (provider) {
    if (midBadge) {
      spans.push(
        { text: ' ', rgb: pal.dim, sheen: 0 },
        { text: midBadge.glyph, rgb: midBadge.rgb, sheen: 0.72 },
        { text: ' ', rgb: pal.dim, sheen: 0 },
        ...buildTailSpans(provider, pal),
      );
    } else {
      spans.push(
        { text: SEP_TEXT, rgb: pal.rule, sheen: 0.3 },
        ...buildTailSpans(provider, pal),
      );
    }
  } else if (midBadge) {
    spans.push(
      { text: ' ', rgb: pal.dim, sheen: 0 },
      { text: midBadge.glyph, rgb: midBadge.rgb, sheen: 0.72 },
    );
  }
  return spans;
}

function buildRight1Spans(tokensText, mode, pal = PALETTE) {
  if (mode === 'none') return { spans: [], width: 0 };
  if (mode === 'bare') {
    return {
      spans: [{ text: tokensText, rgb: pal.blue, sheen: 0.74, bold: true }],
      width: displayWidth(tokensText),
    };
  }
  const suffix = mode === 'tok' ? ' tok' : ' tokens';
  return {
    spans: [
      { text: tokensText, rgb: pal.blue, sheen: 0.74, bold: true },
      { text: suffix, rgb: pal.dim, sheen: 0.34 },
    ],
    width: displayWidth(`${tokensText}${suffix}`),
  };
}

function planLine1(modelHead, effort, provider, tokensText, rowWidth, minGap, midBadge = null, pal = PALETTE) {
  const prov = provider || '';
  const sepW = midBadge ? displayWidth(midBadge.glyph) + 2 : displayWidth(SEP_TEXT);
  const soloBadgeW = midBadge ? displayWidth(midBadge.glyph) + 1 : 0;
  const effGapW = effort ? 1 + displayWidth(effort) : 0;
  const fullHeW = displayWidth(modelHead) + effGapW;
  const stripped = stripWeakModelSuffix(modelHead);
  const strippedHeW = displayWidth(stripped) + effGapW;

  const fullR1 = buildRight1Spans(tokensText, 'full', pal);
  const availFull = rowWidth - minGap - fullR1.width;

  if (prov && fullHeW + sepW + displayWidth(prov) <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effort, prov, midBadge, pal);
    return { left1Spans, left1W: fullHeW + sepW + displayWidth(prov), right1Spans: fullR1.spans, right1W: fullR1.width };
  }
  if (prov) {
    const availProv = availFull - fullHeW - sepW;
    if (availProv >= 8) {
      const shownProv = truncateDisplay(prov, availProv);
      const left1Spans = buildLine1Spans(modelHead, effort, shownProv, midBadge, pal);
      return { left1Spans, left1W: fullHeW + sepW + displayWidth(shownProv), right1Spans: fullR1.spans, right1W: fullR1.width };
    }
  }
  if (midBadge && fullHeW + soloBadgeW <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effort, '', midBadge, pal);
    return { left1Spans, left1W: fullHeW + soloBadgeW, right1Spans: fullR1.spans, right1W: fullR1.width };
  }
  if (fullHeW <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effort, '', null, pal);
    return { left1Spans, left1W: fullHeW, right1Spans: fullR1.spans, right1W: fullR1.width };
  }
  if (stripped !== modelHead && strippedHeW <= availFull) {
    const left1Spans = buildLine1Spans(stripped, effort, '', null, pal);
    return { left1Spans, left1W: strippedHeW, right1Spans: fullR1.spans, right1W: fullR1.width };
  }

  for (const mode of ['tok', 'bare']) {
    const r1 = buildRight1Spans(tokensText, mode, pal);
    if (strippedHeW <= rowWidth - minGap - r1.width) {
      const left1Spans = buildLine1Spans(stripped, effort, '', null, pal);
      return { left1Spans, left1W: strippedHeW, right1Spans: r1.spans, right1W: r1.width };
    }
  }

  const bareR1 = buildRight1Spans(tokensText, 'bare', pal);
  const availBare = rowWidth - minGap - bareR1.width;
  if (availBare >= 4 + effGapW) {
    const shownHead = truncateDisplay(stripped, availBare - effGapW);
    const left1Spans = buildLine1Spans(shownHead, effort, '', null, pal);
    return { left1Spans, left1W: displayWidth(shownHead) + effGapW, right1Spans: bareR1.spans, right1W: bareR1.width };
  }
  if (availBare >= 4 && effort) {
    const shownHead = truncateDisplay(stripped, availBare);
    const left1Spans = buildLine1Spans(shownHead, '', '', null, pal);
    return { left1Spans, left1W: displayWidth(shownHead), right1Spans: bareR1.spans, right1W: bareR1.width };
  }

  if (effort && rowWidth - effGapW >= 4) {
    const shownHead = truncateDisplay(stripped, rowWidth - effGapW);
    const left1Spans = buildLine1Spans(shownHead, effort, '', null, pal);
    const left1W = left1Spans.reduce((sum, s) => sum + displayWidth(s.text), 0);
    return { left1Spans, left1W, right1Spans: [], right1W: 0 };
  }

  const shownHead = truncateDisplay(stripped, Math.max(1, rowWidth));
  const left1Spans = buildLine1Spans(shownHead, '', '', null, pal);
  const left1W = left1Spans.reduce((sum, s) => sum + displayWidth(s.text), 0);
  return { left1Spans, left1W, right1Spans: [], right1W: 0 };
}

function tpsColor(tpsVal, pal = PALETTE) {
  const num = Number(tpsVal);
  if (!Number.isFinite(num)) return pal.coral;
  if (num >= 45) return pal.teal;
  if (num >= 15) return pal.gold;
  return pal.coral;
}

function dopplerBarStops(percent, pal = PALETTE) {
  const p = Number(percent) || 0;
  if (p < 35) return [[120, 165, 255], [148, 226, 255], [160, 140, 255], pal.blue];
  if (p < 65) return [pal.teal, pal.green, [249, 226, 155], pal.teal];
  if (p < 80) return [pal.gold, pal.orange, [245, 155, 130], pal.gold];
  return pal.dangerStops;
}

function buildBarSpans(percent, width, phase, style = 'pcb', lowRed = true, doppler = false, phaseShift = false, pixel = false, pal = PALETTE, barMode = 'drain') {
  const hasPct = percent !== null && percent !== undefined && Number.isFinite(Number(percent));
  const numPct = hasPct ? Number(percent) : 0;
  const clamped = hasPct ? Math.max(0, Math.min(100, numPct)) : 0;
  const effStyle = phaseShift ? (clamped < 40 ? 'warp' : (clamped < 75 ? 'eye' : 'chirp')) : style;
  let filled = barMode === 'used' ? 0 : width;
  if (hasPct) {
    const ratio = barMode === 'used' ? clamped : 100 - clamped;
    filled = Math.round((ratio / 100) * width);
    if (ratio > 0 && filled === 0) filled = 1;
    if (ratio < 100 && filled === width && width > 1) filled = width - 1;
  }
  filled = Math.max(0, Math.min(width, filled));

  const isCritical = lowRed && hasPct && clamped >= 80;
  const stops = doppler ? dopplerBarStops(numPct, pal) : (isCritical ? pal.dangerStops : (effStyle === 'ecg' ? pal.ecgBarStops : pal.barStops));
  const denom = Math.max(1, width - 1);
  // Animation frequencies aligned with Claude Code & Codex CLI wall-clock phase
  const colorPhase = (phase * 0.14) % 1;
  const pulse = 0.35 + 0.35 * Math.sin(phase * 4.4);
  const dangerBreath = isCritical ? 0.72 + 0.28 * Math.sin(phase * 3.8) : 1.0;
  const step16 = ((Math.floor(phase * 5.2) % 16) + 16) % 16;
  const tileShift = Math.floor(phase * 1.3);
  const spans = [];
  let chirpPh = ((-step16 % 8) + 8) % 8;

  const pickCp = (i, lit, isTip) => {
    if (effStyle === 'dna') return (lit ? 0xe900 : 0xe920) + ((((i * 4 - step16) % 16) + 16) % 16);
    if (effStyle === 'ecg') return lit ? 0xe940 + ((((i * 4 + step16) % 16) + 16) % 16) : 0xe950;
    if (effStyle === 'quantum') return lit ? 0xe960 + ((((i * 4 - step16) % 16) + 16) % 16) : 0xe970;
    if (effStyle === 'solenoid') return (lit ? 0xe980 : 0xe990) + (((-step16 % 16) + 16) % 16);
    if (effStyle === 'vernier') {
      if (isTip) return 0xe9a2;
      if (lit) return i % 4 === 0 ? 0xe9a1 : 0xe9a0;
      return 0xe9a3;
    }
    if (effStyle === 'eye') return lit ? 0xea80 + ((((i * 8 - step16) % 16) + 16) % 16) : 0xea90;
    if (effStyle === 'fiber') return lit ? 0xeaa0 + ((((i * 8 - step16) % 16) + 16) % 16) : 0xeab0;
    if (effStyle === 'tape') return lit ? 0xeac0 + ((((i * 4 - step16) % 16) + 16) % 16) : 0xead0;
    if (effStyle === 'polymer') return (lit ? 0xeae0 : 0xeaf0) + ((((i * 4 - step16) % 16) + 16) % 16);
    if (effStyle === 'axon') return (lit ? 0xeb00 : 0xeb10) + ((((i * 8 - step16) % 16) + 16) % 16);
    if (effStyle === 'chirp') {
      if (!lit) return 0xeb38;
      const frac = filled <= 1 ? 1 : i / (filled - 1);
      const tier = isCritical ? 2 : (frac < 0.36 ? 0 : (frac < 0.72 ? 1 : 2));
      const cp = 0xeb20 + tier * 8 + (chirpPh % 8);
      chirpPh = (chirpPh + (tier === 0 ? 2 : (tier === 1 ? 4 : 8))) % 8;
      return cp;
    }
    if (effStyle === 'vortex') return lit ? 0xeb40 + ((((i * 8 - step16) % 16) + 16) % 16) : 0xeb50;
    if (effStyle === 'gears') {
      if (!lit) return 0xeb70;
      return 0xeb60 + (i % 2 === 0 ? (((-step16 % 16) + 16) % 16) : (((step16 + 8) % 16) + 16) % 16);
    }
    if (effStyle === 'feynman') {
      if (isTip) return 0xeb90;
      return lit ? 0xeb80 + ((((i * 4 - step16) % 16) + 16) % 16) : 0xeb91;
    }
    if (effStyle === 'warp') return lit ? 0xeba0 + ((((i * 4 - step16) % 16) + 16) % 16) : 0xebb0 + (i % 4);
    return (lit ? 0xe9a8 : 0xe9ac) + ((((i - tileShift) % 4) + 4) % 4);
  };

  for (let i = 0; i < filled; i += 1) {
    const pos = i / denom;
    const isTip = i === filled - 1 && filled < width;
    const glyph = String.fromCodePoint(mapGlyphCp(pickCp(i, true, isTip), pixel));
    let col = gradientRgb(stops, pos * 0.85 - colorPhase);
    if (effStyle === 'pcb' || effStyle === 'axon' || effStyle === 'fiber' || effStyle === 'feynman') {
      const wave = Math.pow(0.5 + 0.5 * Math.sin(i * 0.65 - phase * 3.4), 5);
      col = lerpRgb(col, pal.barTip, wave * 0.5);
    }
    if (isCritical) col = scaleRgb(col, dangerBreath);
    if (isTip) {
      spans.push({ text: glyph, rgb: lerpRgb(col, pal.barTip, effStyle === 'vernier' || effStyle === 'feynman' ? 0.78 : pulse), sheen: 0.85 });
    } else {
      spans.push({ text: glyph, rgb: col, sheen: effStyle === 'pcb' ? 0.72 : 0.78 });
    }
  }
  if (filled < width) {
    let emptyChars = '';
    for (let i = filled; i < width; i += 1) {
      emptyChars += String.fromCodePoint(mapGlyphCp(pickCp(i, false, false), pixel));
    }
    spans.push({ text: emptyChars, rgb: pal.barEmpty, sheen: 0.34 });
  }
  return spans;
}

function renderSheenAnsi(spans, row, blockWidth, phase, phaseOffset, pal = PALETTE) {
  const cycle = (((phase * 0.42 + phaseOffset) % 1.45) + 1.45) % 1.45;
  const beamCenter = cycle - 0.22;
  const halfWidth = 0.22;
  const tint = gradientRgb(pal.sheenTints, phase * 0.11 + row * 0.18);
  const denom = Math.max(1, blockWidth);

  const out = [];
  let col = 0;
  let lastKey = '';
  let lastBold = false;

  for (const span of spans) {
    for (const seg of graphemeSegments(span.text)) {
      const w = graphemeWidth(seg);
      if (seg === ' ') {
        out.push(' ');
        col += w;
        continue;
      }

      let rgb = span.rgb;
      let isBold = Boolean(span.bold);

      if (span.sheen > 0) {
        const u = (col + row * 5.0) / denom;
        const dist = Math.abs(u - beamCenter) / halfWidth;
        if (dist < 1) {
          const wave = Math.cos(dist * Math.PI * 0.5);
          const intensity = wave * wave;
          rgb = lerpRgb(span.rgb, tint, intensity * span.sheen);
          if (intensity > 0.65 && span.sheen >= 0.55) {
            isBold = true;
          }
        }
      }

      const rgbKey = `${rgb[0]};${rgb[1]};${rgb[2]}`;
      if (rgbKey !== lastKey || isBold !== lastBold) {
        if (isBold && !lastBold) {
          out.push(`\x1b[1;38;2;${rgbKey}m`);
        } else if (!isBold && lastBold) {
          out.push(`\x1b[22;38;2;${rgbKey}m`);
        } else {
          out.push(`\x1b[38;2;${rgbKey}m`);
        }
        lastKey = rgbKey;
        lastBold = isBold;
      }
      out.push(seg);
      col += w;
    }
  }

  if (lastKey || lastBold) out.push(RESET);
  return out.join('');
}

function render(state, options = {}) {
  const safeState = state && typeof state === 'object' ? state : {};
  const nowMs = options.nowMs ?? Date.now();
  const phase = nowMs / 1000;

  const rawCols = toNum(safeState.terminal_width) ?? toNum(process.env.COLUMNS) ?? 100;
  const cols = Math.min(1000, Math.max(20, Math.floor(rawCols)));
  const indent = cols >= 36 ? '  ' : '';
  const rowWidth = Math.max(18, cols - indent.length - 2);
  const minGap = rowWidth < 36 ? 1 : 2;

  const { label: modelLabel, provider: modelProvider, effort } = modelInfo(safeState.model);
  const convStats = options.convStats !== undefined ? options.convStats : readConvStats(safeState);

  const ctx = safeState.context_window && typeof safeState.context_window === 'object' ? safeState.context_window : {};
  const ctxLimit = toNum(ctx.context_window_size);
  let ctxPct = toNum(ctx.used_percentage);
  let ctxUsed = toNum(ctx.total_tokens) ?? toNum(ctx.used_tokens);
  if (ctxUsed === null && ctxLimit && ctxPct !== null) {
    ctxUsed = Math.round((ctxLimit * ctxPct) / 100);
  }
  if (ctxUsed === null && convStats?.lastContextUsed) {
    ctxUsed = convStats.lastContextUsed;
  }
  if (ctxPct === null && ctxUsed !== null && ctxLimit) {
    ctxPct = (ctxUsed / ctxLimit) * 100;
  }

  const cumTokens = convStats?.cumTokens > 0 ? convStats.cumTokens : ctxUsed;
  const tokensText = fmtTokens(cumTokens);

  const lastTpsText = fmtTps(convStats?.lastTps ?? null);
  const avgTpsText = fmtTps(convStats?.avgTps ?? null);
  const hasTps = lastTpsText !== null || avgTpsText !== null;

  const prefs = maybeCycleBar(loadSciencePrefs(safeState), safeState, ctxPct);
  const pal = resolvePalette(prefs.palette);

  const maxText = ctxLimit ? fmtTokens(ctxLimit) : '--';
  const pctText = ctxPct === null ? '--%' : `${Math.round(Math.max(0, Math.min(100, ctxPct)))}%`;
  const pctRgb = ctxPct !== null && ctxPct >= 80 ? pal.coral : pal.orange;

  const cachePct = convStats && convStats.calls > 0 && convStats.cachePct !== null
    ? convStats.cachePct
    : null;

  const agentState = String(safeState.agent_state || safeState.status || '').toLowerCase();
  const isBusy = Boolean(
    safeState.is_working ||
    safeState.isWorking ||
    ['working', 'tool_use', 'initializing', 'running', 'thinking', 'streaming'].includes(agentState)
  );
  const tpsGap = cols < 80 ? ' ' : '  ';
  const shownLast = lastTpsText ?? avgTpsText ?? '--';
  const shownAvg = avgTpsText ?? lastTpsText ?? '--';
  const tpsNum = Number.isFinite(Number(shownLast)) && Number(shownLast) > 0 ? Number(shownLast) : 0;
  const meterRgb = hasTps ? tpsColor(shownLast, pal) : pal.teal;

  const buildRight2 = (mode) => {
    if (mode === 'none') return { spans: [], width: 0 };
    const meter = mode === 'full-ecg' ? buildTpsMeterSpan(prefs.tpsMeter, isBusy, tpsNum, phase, meterRgb, prefs.pixel, pal) : null;
    const meterPrefix = meter ? [meter.span, { text: ' ', rgb: pal.dim, sheen: 0 }] : [];
    const meterW = meter ? meter.width + 1 : 0;
    if (hasTps) {
      if (mode === 'no-avg') {
        return {
          spans: [
            { text: shownLast, rgb: tpsColor(shownLast, pal), sheen: 0.78, bold: true },
            { text: ' tps', rgb: pal.dim, sheen: 0.32 },
          ],
          width: displayWidth(`${shownLast} tps`),
        };
      }
      return {
        spans: [
          ...meterPrefix,
          { text: shownLast, rgb: tpsColor(shownLast, pal), sheen: 0.78, bold: true },
          { text: ` tps${tpsGap}avg `, rgb: pal.dim, sheen: 0.32 },
          { text: shownAvg, rgb: pal.yellow, sheen: 0.72 },
        ],
        width: meterW + displayWidth(`${shownLast} tps${tpsGap}avg ${shownAvg}`),
      };
    }
    return {
      spans: [...meterPrefix, { text: 'ready', rgb: pal.dim, sheen: 0.55 }],
      width: meterW + displayWidth('ready'),
    };
  };

  const badgeGlyph = prefs.badge !== 'off' ? buildBadgeGlyph(prefs.badge, phase, prefs.pixel) : '';
  const badgeW = badgeGlyph ? displayWidth(badgeGlyph) : 0;
  const badgeRgb = isBusy ? badgeColor(prefs.badge, pal) : lerpRgb(badgeColor(prefs.badge, pal), pal.dim, 0.28);
  const effBadgePos = prefs.badgePos === 'footer' ? 'mid' : prefs.badgePos;
  const useMidBadge = effBadgePos === 'mid' && badgeW > 0 && rowWidth >= 46;
  const useLeftBadge = effBadgePos === 'left' && badgeW > 0 && rowWidth >= 46;
  const useRightBadge = effBadgePos === 'right' && badgeW > 0 && rowWidth >= 50;
  const leftBadgeReserve = useLeftBadge ? badgeW + 1 : 0;
  const rightBadgeReserve = useRightBadge ? badgeW + 3 : 0;

  const planned1 = planLine1(
    modelLabel,
    effort,
    modelProvider,
    tokensText,
    Math.max(1, rowWidth - leftBadgeReserve - rightBadgeReserve),
    minGap,
    useMidBadge ? { glyph: badgeGlyph, rgb: badgeRgb } : null,
    pal,
  );
  const left1Spans = useLeftBadge
    ? [{ text: badgeGlyph, rgb: badgeRgb, sheen: 0.72 }, { text: ' ', rgb: pal.dim, sheen: 0 }, ...planned1.left1Spans]
    : planned1.left1Spans;
  const left1W = planned1.left1W + leftBadgeReserve;
  const right1Spans = useRightBadge && planned1.right1Spans.length > 0
    ? [{ text: badgeGlyph, rgb: badgeRgb, sheen: 0.72 }, { text: ' · ', rgb: pal.rule, sheen: 0.28 }, ...planned1.right1Spans]
    : planned1.right1Spans;
  const right1W = useRightBadge && planned1.right1Spans.length > 0
    ? planned1.right1W + rightBadgeReserve
    : planned1.right1W;

  const hasCache = cachePct !== null;
  const cacheW = hasCache ? displayWidth(` · cache ${cachePct}%`) : 0;
  const maxW = displayWidth(maxText);
  const pctW = displayWidth(pctText);
  const minBarFull = cols < 80 ? 6 : MIN_BAR_WIDTH;

  const stages = [
    { showContext: true, showMax: true, showCache: hasCache, hasBar: true, minBar: minBarFull, right2Mode: 'full-ecg' },
    { showContext: false, showMax: true, showCache: hasCache, hasBar: true, minBar: 5, right2Mode: 'full-ecg' },
    { showContext: false, showMax: true, showCache: hasCache, hasBar: true, minBar: 5, right2Mode: 'full' },
    { showContext: false, showMax: true, showCache: false, hasBar: true, minBar: 5, right2Mode: 'full' },
    { showContext: false, showMax: false, showCache: false, hasBar: true, minBar: 4, right2Mode: 'full' },
    { showContext: false, showMax: false, showCache: false, hasBar: true, minBar: 4, right2Mode: 'no-avg' },
    { showContext: false, showMax: false, showCache: false, hasBar: false, minBar: 0, right2Mode: 'no-avg' },
    { showContext: false, showMax: false, showCache: false, hasBar: false, minBar: 0, right2Mode: 'none' },
  ];

  const fixedWidthFor = (s) => {
    let w = 0;
    if (s.showMax) w += maxW + (s.showContext ? displayWidth(' Context') : 0);
    if (s.hasBar) w += (w > 0 ? 1 : 0) + 1;
    else if (w > 0) w += 1;
    w += pctW;
    if (s.showCache) w += cacheW;
    return w;
  };

  let chosen = stages[stages.length - 1];
  let right2 = buildRight2(chosen.right2Mode);
  let ctxFixed = fixedWidthFor(chosen);
  let maxBar = 0;

  for (const stage of stages) {
    const r2 = buildRight2(stage.right2Mode);
    const availLeft2 = rowWidth - (r2.width > 0 ? minGap + r2.width : 0);
    const fx = fixedWidthFor(stage);
    const room = availLeft2 - fx;
    if ((stage.hasBar && room >= stage.minBar) || (!stage.hasBar && room >= 0)) {
      chosen = stage;
      right2 = r2;
      ctxFixed = fx;
      maxBar = Math.max(0, room);
      break;
    }
  }

  let barWidth = 0;
  if (chosen.hasBar) {
    if (left1W - ctxFixed >= chosen.minBar && left1W - ctxFixed <= maxBar) {
      barWidth = left1W - ctxFixed;
    } else if (left1W - ctxFixed > maxBar) {
      barWidth = maxBar;
    } else {
      barWidth = Math.max(chosen.minBar, Math.min(SHORT_MODEL_BAR, maxBar));
    }
  }

  const left2Spans = [];
  if (chosen.showMax) {
    left2Spans.push({ text: maxText, rgb: pal.teal, sheen: 0.74, bold: true });
    if (chosen.showContext) {
      left2Spans.push({ text: ' Context', rgb: pal.dim, sheen: 0.32 });
    }
    left2Spans.push({ text: ' ', rgb: pal.dim, sheen: 0 });
  }
  if (chosen.hasBar && barWidth > 0) {
    left2Spans.push(...buildBarSpans(ctxPct, barWidth, phase, prefs.bar, prefs.lowRed, prefs.doppler, prefs.phaseShift, prefs.pixel, pal, prefs.barMode));
    left2Spans.push({ text: ' ', rgb: pal.dim, sheen: 0 });
  }
  left2Spans.push({ text: pctText, rgb: pctRgb, sheen: 0.74, bold: true });
  if (chosen.showCache && cachePct !== null) {
    left2Spans.push(
      { text: ' · ', rgb: pal.rule, sheen: 0.3 },
      { text: 'cache ', rgb: pal.dim, sheen: 0.32 },
      {
        text: `${cachePct}%`,
        rgb: cachePct >= 50 ? pal.green : pal.modelSub,
        sheen: 0.74,
      },
    );
  }

  const left2W = ctxFixed + barWidth;
  const leftSheenW = Math.max(left1W, left2W);
  const rightMaxW = Math.max(right1W, right2.width);

  const line1 = right1Spans.length > 0
    ? indent +
      renderSheenAnsi(left1Spans, 0, leftSheenW, phase, 0, pal) +
      ' '.repeat(Math.max(minGap, rowWidth - left1W - right1W)) +
      renderSheenAnsi(right1Spans, 0, rightMaxW, phase, 0.38, pal)
    : indent + renderSheenAnsi(left1Spans, 0, leftSheenW, phase, 0, pal);

  const line2 = right2.spans.length > 0
    ? indent +
      renderSheenAnsi(left2Spans, 1, leftSheenW, phase, 0, pal) +
      ' '.repeat(Math.max(minGap, rowWidth - left2W - right2.width)) +
      renderSheenAnsi(right2.spans, 1, rightMaxW, phase, 0.38, pal)
    : indent + renderSheenAnsi(left2Spans, 1, leftSheenW, phase, 0, pal);

  return `${line1}\n${line2}`;
}

function readStdin() {
  return fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, '').trim();
}

if (require.main === module) {
  try {
    const raw = readStdin();
    const state = raw ? JSON.parse(raw) : {};
    process.stdout.write(render(state));
  } catch {
    process.stdout.write('');
  }
}

module.exports = {
  render,
  readConvStats,
  parseDbStats,
  parseDbStatsIncremental,
  fmtTokens,
  fmtTps,
  modelInfo,
  pbGet,
  pbNum,
  pbDur,
  buildBarSpans,
  charWidth,
  displayWidth,
  truncateDisplay,
  readStdin,
  resolvePrefsPath,
  loadSciencePrefs,
  resolvePalette,
  resolvePaletteName,
  normalizePaletteName,
  writeJsonAtomic,
  PALETTES,
  PALETTE_ALIASES,
  PRESETS,
  SHORT_MODEL_BAR,
};
