#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { stripVTControlCharacters } = require('node:util');

const VERSION = 'v2.2';
const PAGES_BASE = 'https://aschenbath.github.io/aurora-cli-statusline';
const RESET = '\x1b[0m';
const MIN_BAR_WIDTH = 8;
const SHORT_MODEL_BAR = 20;
const SEP_TEXT = ' • ';

const BARS = [
  'pcb', 'dna', 'ecg', 'quantum', 'solenoid', 'vernier',
  'eye', 'fiber', 'tape', 'polymer', 'axon', 'chirp',
  'vortex', 'gears', 'feynman', 'warp',
];

const BADGES = [
  'off', 'atom', 'planet', 'cradle', 'radar', 'benzene',
  'isotope', 'helix', 'prism', 'pulsar', 'pendulum', 'magnet', 'crystal',
];

const BADGE_POSITIONS = ['mid', 'left', 'right', 'footer'];
const TPS_METERS = ['off', 'ecg', 'fft', 'gyro', 'cradle', 'osc', 'gauge', 'binary'];
const PALETTES = ['aurora', 'borealis', 'corona', 'glacier', 'sakura', 'mono', 'latte', 'auto'];
const PALETTE_ALIASES = Object.freeze({ amber: 'corona', nord: 'glacier' });
const PALETTE_INPUT_CANDIDATES = [...PALETTES, ...Object.keys(PALETTE_ALIASES)];
const BAR_MODES = ['drain', 'used'];

const PRESETS = {
  lab:   { pixel: false, bar: 'pcb',     badge: 'atom',    badgePos: 'mid', tpsMeter: 'ecg',    lowRed: true, doppler: false, phaseShift: false, cycle: false },
  cyber: { pixel: false, bar: 'chirp',   badge: 'pulsar',  badgePos: 'mid', tpsMeter: 'gauge',  lowRed: true, doppler: true,  phaseShift: false, cycle: false },
  swiss: { pixel: false, bar: 'gears',   badge: 'crystal', badgePos: 'mid', tpsMeter: 'gauge',  lowRed: true, doppler: false, phaseShift: false, cycle: false },
  bio:   { pixel: false, bar: 'polymer', badge: 'helix',   badgePos: 'mid', tpsMeter: 'ecg',    lowRed: true, doppler: false, phaseShift: false, cycle: false },
  retro: { pixel: true,  bar: 'tape',    badge: 'radar',   badgePos: 'mid', tpsMeter: 'binary', lowRed: true, doppler: false, phaseShift: false, cycle: false },
  morph: { pixel: false, bar: 'warp',    badge: 'prism',   badgePos: 'mid', tpsMeter: 'gauge',  lowRed: true, doppler: true,  phaseShift: true,  cycle: false },
  zen:   { pixel: false, bar: 'vernier', badge: 'off',     badgePos: 'mid', tpsMeter: 'off',    lowRed: true, doppler: false, phaseShift: false, cycle: false },
};

const DEFAULT_PREFS = Object.freeze({
  bar: 'pcb',
  badge: 'atom',
  badgePos: 'mid',
  tpsMeter: 'ecg',
  pixel: false,
  palette: 'aurora',
  barMode: 'drain',
  lowRed: true,
  doppler: false,
  phaseShift: false,
  cycle: false,
  telemetry: true,
  taskbar: false,
  saved: {},
});

const POS_TO_SHORT = { left: 'l', mid: 'm', right: 'r', footer: 'f' };
const SHORT_TO_POS = { l: 'left', m: 'mid', r: 'right', f: 'footer' };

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

const COLOR_THEMES = {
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
      [148, 226, 213],
      [137, 180, 250],
      [224, 168, 248],
      [243, 139, 168],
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
      [214, 255, 248],
      [255, 224, 250],
      [255, 244, 216],
      [224, 236, 255],
    ],
  },
  borealis: {
    model: [236, 250, 245],
    modelMuted: [148, 172, 166],
    modelSub: [178, 204, 196],
    modelTag: [120, 146, 142],
    effortFg: [168, 249, 162],
    teal: [110, 242, 200],
    blue: [116, 215, 255],
    green: [168, 249, 162],
    orange: [250, 190, 142],
    gold: [232, 246, 176],
    yellow: [232, 246, 176],
    coral: [243, 139, 168],
    dim: [132, 154, 152],
    rule: [68, 86, 96],
    barEmpty: [68, 86, 96],
    ecgIdle: [82, 102, 112],
    barTip: [242, 255, 248],
    barStops: [
      [168, 249, 162],
      [110, 242, 200],
      [116, 215, 255],
      [147, 180, 255],
    ],
    ecgBarStops: [
      [168, 249, 162],
      [110, 242, 200],
      [116, 215, 255],
      [168, 249, 162],
    ],
    dangerStops: [
      [243, 139, 168],
      [250, 179, 135],
      [243, 139, 168],
      [220, 90, 126],
    ],
    sheenTints: [
      [242, 255, 248],
      [168, 249, 162],
      [110, 242, 200],
      [116, 215, 255],
    ],
  },
  corona: {
    model: [245, 240, 238],
    modelMuted: [164, 156, 178],
    modelSub: [188, 178, 202],
    modelTag: [132, 126, 152],
    effortFg: [247, 120, 186],
    teal: [255, 216, 158],
    blue: [255, 155, 179],
    green: [184, 235, 198],
    orange: [255, 182, 148],
    gold: [255, 226, 168],
    yellow: [255, 226, 168],
    coral: [255, 118, 138],
    dim: [148, 142, 168],
    rule: [86, 76, 102],
    barEmpty: [86, 76, 102],
    ecgIdle: [100, 90, 118],
    barTip: [255, 246, 244],
    barStops: [
      [255, 216, 158],
      [255, 155, 179],
      [247, 120, 186],
      [198, 149, 255],
    ],
    ecgBarStops: [
      [255, 216, 158],
      [255, 172, 188],
      [247, 120, 186],
      [198, 149, 255],
    ],
    dangerStops: [
      [255, 118, 138],
      [255, 178, 128],
      [255, 118, 138],
      [230, 88, 116],
    ],
    sheenTints: [
      [255, 246, 244],
      [255, 216, 158],
      [255, 155, 179],
      [198, 149, 255],
    ],
  },
  glacier: {
    model: [238, 244, 255],
    modelMuted: [158, 172, 198],
    modelSub: [188, 202, 224],
    modelTag: [128, 144, 172],
    effortFg: [196, 181, 253],
    teal: [142, 240, 232],
    blue: [130, 200, 255],
    green: [166, 235, 208],
    orange: [248, 196, 148],
    gold: [248, 228, 176],
    yellow: [248, 228, 176],
    coral: [243, 139, 168],
    dim: [136, 152, 178],
    rule: [72, 84, 108],
    barEmpty: [72, 84, 108],
    ecgIdle: [86, 98, 124],
    barTip: [242, 248, 255],
    barStops: [
      [142, 240, 232],
      [130, 200, 255],
      [165, 180, 252],
      [196, 181, 253],
    ],
    ecgBarStops: [
      [142, 240, 232],
      [166, 235, 218],
      [130, 200, 255],
      [165, 180, 252],
    ],
    dangerStops: [
      [243, 139, 168],
      [250, 179, 135],
      [243, 139, 168],
      [215, 92, 128],
    ],
    sheenTints: [
      [242, 248, 255],
      [142, 240, 232],
      [130, 200, 255],
      [196, 181, 253],
    ],
  },
  sakura: {
    model: [248, 240, 248],
    modelMuted: [168, 154, 182],
    modelSub: [196, 180, 208],
    modelTag: [136, 124, 154],
    effortFg: [255, 146, 194],
    teal: [255, 196, 221],
    blue: [154, 200, 255],
    green: [184, 238, 208],
    orange: [255, 182, 168],
    gold: [252, 226, 184],
    yellow: [252, 226, 184],
    coral: [255, 118, 148],
    dim: [148, 138, 168],
    rule: [86, 76, 104],
    barEmpty: [86, 76, 104],
    ecgIdle: [100, 90, 120],
    barTip: [255, 244, 252],
    barStops: [
      [255, 196, 221],
      [255, 146, 194],
      [212, 165, 255],
      [154, 200, 255],
    ],
    ecgBarStops: [
      [255, 196, 221],
      [212, 165, 255],
      [154, 200, 255],
      [255, 146, 194],
    ],
    dangerStops: [
      [255, 118, 148],
      [255, 174, 158],
      [255, 118, 148],
      [225, 84, 122],
    ],
    sheenTints: [
      [255, 244, 252],
      [255, 196, 221],
      [212, 165, 255],
      [154, 200, 255],
    ],
  },
  mono: {
    model: [244, 247, 255],
    modelMuted: [164, 172, 190],
    modelSub: [198, 206, 222],
    modelTag: [134, 142, 160],
    effortFg: [228, 214, 240],
    teal: [214, 226, 242],
    blue: [192, 208, 232],
    green: [166, 227, 161],
    orange: [234, 210, 184],
    gold: [234, 226, 204],
    yellow: [234, 226, 204],
    coral: [243, 139, 168],
    dim: [134, 142, 160],
    rule: [74, 80, 98],
    barEmpty: [74, 80, 98],
    ecgIdle: [88, 94, 112],
    barTip: [255, 255, 255],
    barStops: [
      [244, 247, 255],
      [200, 211, 232],
      [154, 168, 196],
      [220, 232, 245],
    ],
    ecgBarStops: [
      [244, 247, 255],
      [206, 224, 232],
      [244, 247, 255],
      [186, 198, 220],
    ],
    dangerStops: [
      [243, 139, 168],
      [250, 179, 135],
      [243, 139, 168],
      [215, 85, 120],
    ],
    sheenTints: [
      [255, 255, 255],
      [220, 232, 245],
      [244, 247, 255],
      [200, 211, 232],
    ],
  },
  latte: {
    model: [44, 48, 68],
    modelMuted: [108, 111, 133],
    modelSub: [76, 79, 105],
    modelTag: [124, 127, 147],
    effortFg: [136, 57, 239],
    teal: [23, 146, 153],
    blue: [30, 102, 245],
    green: [64, 160, 43],
    orange: [254, 100, 11],
    gold: [223, 142, 29],
    yellow: [194, 120, 18],
    coral: [210, 15, 57],
    dim: [108, 111, 133],
    rule: [134, 138, 156],
    barEmpty: [134, 138, 156],
    ecgIdle: [134, 138, 156],
    barTip: [30, 32, 48],
    barStops: [
      [4, 165, 229],
      [30, 102, 245],
      [136, 57, 239],
      [210, 15, 57],
    ],
    ecgBarStops: [
      [23, 146, 153],
      [64, 160, 43],
      [23, 146, 153],
      [30, 102, 245],
    ],
    dangerStops: [
      [210, 15, 57],
      [223, 142, 29],
      [210, 15, 57],
      [190, 18, 60],
    ],
    sheenTints: [
      [30, 32, 48],
      [30, 102, 245],
      [136, 57, 239],
      [23, 146, 153],
    ],
  },
};

function normalizePaletteId(name) {
  const raw = String(name || '').trim().toLowerCase();
  if (!raw) return null;
  const mapped = Object.prototype.hasOwnProperty.call(PALETTE_ALIASES, raw) ? PALETTE_ALIASES[raw] : raw;
  return PALETTES.includes(mapped) ? mapped : null;
}

function resolvePaletteName(name, env = process.env) {
  const raw = String(name || 'aurora').trim().toLowerCase();
  const n = Object.prototype.hasOwnProperty.call(PALETTE_ALIASES, raw) ? PALETTE_ALIASES[raw] : raw;
  if (n !== 'auto') {
    return Object.prototype.hasOwnProperty.call(COLOR_THEMES, n) ? n : 'aurora';
  }
  const explicit = String(env.AURORA_THEME || env.TERM_THEME || '').trim().toLowerCase();
  if (explicit === 'light') return 'latte';
  if (explicit === 'dark') return 'aurora';
  const fgbg = String(env.COLORFGBG || '').trim();
  if (fgbg) {
    const parts = fgbg.split(';').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) {
      const last = parts[parts.length - 1];
      if (/^\d+$/.test(last)) {
        const bg = parseInt(last, 10);
        if (bg >= 0 && bg <= 15) {
          return (bg === 7 || (bg >= 9 && bg <= 15)) ? 'latte' : 'aurora';
        }
        if (bg >= 16 && bg <= 231) {
          const levels = [0, 95, 135, 175, 215, 255];
          const idx = bg - 16;
          const r = levels[Math.floor(idx / 36)];
          const g = levels[Math.floor((idx % 36) / 6)];
          const b = levels[idx % 6];
          return (0.299 * r + 0.587 * g + 0.114 * b >= 145) ? 'latte' : 'aurora';
        }
        if (bg >= 232 && bg <= 255) {
          return bg >= 244 ? 'latte' : 'aurora';
        }
      }
    }
  }
  return 'aurora';
}

function getTheme(paletteName, env = process.env) {
  return COLOR_THEMES[resolvePaletteName(paletteName, env)] || COLOR_THEMES.aurora;
}

// ---------------------------------------------------------------------------
// Path & Prefs helpers
// ---------------------------------------------------------------------------

function resolveHomeDir(env = process.env) {
  return env.AURORA_HOME || os.homedir();
}

function expandTildePath(p, home) {
  if (p === '~') return home;
  if (p.startsWith('~/') || p.startsWith('~\\')) return path.join(home, p.slice(2));
  return p;
}

function resolvePrefsPath(env = process.env) {
  const home = resolveHomeDir(env);
  const override = String(env.AURORA_PREFS_PATH || '').trim();
  if (override) return path.resolve(expandTildePath(override, home));
  const claudeDir = path.join(home, '.claude');
  const claudePrefs = path.join(claudeDir, 'plugins', 'local', 'aurora-statusline', 'prefs.json');
  const xdgPrefs = path.join(home, '.config', 'aurora-statusline', 'prefs.json');
  if (fs.existsSync(claudePrefs)) return claudePrefs;
  if (fs.existsSync(xdgPrefs)) return xdgPrefs;
  if (fs.existsSync(claudeDir)) return claudePrefs;
  return xdgPrefs;
}

function parseJsonC(raw) {
  if (!raw || !raw.trim()) return {};
  const s = raw.replace(/^\uFEFF/, '');
  let out = '';
  let inStr = false;
  let esc = false;
  const n = s.length;
  for (let i = 0; i < n; i += 1) {
    const c = s[i];
    if (inStr) {
      out += c;
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') {
      inStr = true;
      out += c;
      continue;
    }
    if (c === '/' && i + 1 < n && s[i + 1] === '/') {
      i += 2;
      while (i < n && s[i] !== '\n') i += 1;
      if (i < n && s[i] === '\n') out += '\n';
      continue;
    }
    if (c === '/' && i + 1 < n && s[i + 1] === '*') {
      i += 2;
      while (i + 1 < n && !(s[i] === '*' && s[i + 1] === '/')) i += 1;
      i += 1;
      continue;
    }
    if (c === ',') {
      let j = i + 1;
      while (j < n) {
        const ch = s[j];
        if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
          j += 1;
        } else if (ch === '/' && j + 1 < n && s[j + 1] === '/') {
          j += 2;
          while (j < n && s[j] !== '\n') j += 1;
        } else if (ch === '/' && j + 1 < n && s[j + 1] === '*') {
          j += 2;
          while (j + 1 < n && !(s[j] === '*' && s[j + 1] === '/')) j += 1;
          j += 2;
        } else {
          break;
        }
      }
      if (j < n && (s[j] === '}' || s[j] === ']')) {
        continue;
      }
    }
    out += c;
  }
  const trimmed = out.trim();
  return trimmed ? JSON.parse(trimmed) : {};
}

function writeTextAtomic(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now().toString(36)}.aurora.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    try {
      fs.renameSync(tmpPath, filePath);
    } catch {
      fs.copyFileSync(tmpPath, filePath);
      try { fs.unlinkSync(tmpPath); } catch {}
    }
  } catch (err) {
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

function backupOnce(filePath) {
  if (fs.existsSync(filePath)) {
    const bak = `${filePath}.aurora.bak`;
    if (!fs.existsSync(bak)) {
      fs.copyFileSync(filePath, bak);
    }
  }
}

function normalizePrefs(raw) {
  const out = {
    bar: DEFAULT_PREFS.bar,
    badge: DEFAULT_PREFS.badge,
    badgePos: DEFAULT_PREFS.badgePos,
    tpsMeter: DEFAULT_PREFS.tpsMeter,
    pixel: DEFAULT_PREFS.pixel,
    palette: DEFAULT_PREFS.palette,
    barMode: DEFAULT_PREFS.barMode,
    lowRed: DEFAULT_PREFS.lowRed,
    doppler: DEFAULT_PREFS.doppler,
    phaseShift: DEFAULT_PREFS.phaseShift,
    cycle: DEFAULT_PREFS.cycle,
    telemetry: DEFAULT_PREFS.telemetry,
    taskbar: DEFAULT_PREFS.taskbar,
    saved: {},
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  if (typeof raw.bar === 'string' && BARS.includes(raw.bar)) out.bar = raw.bar;
  if (typeof raw.badge === 'string' && BADGES.includes(raw.badge)) out.badge = raw.badge;
  if (typeof raw.badgePos === 'string' && BADGE_POSITIONS.includes(raw.badgePos)) out.badgePos = raw.badgePos;
  if (typeof raw.tpsMeter === 'string' && TPS_METERS.includes(raw.tpsMeter)) out.tpsMeter = raw.tpsMeter;
  if (typeof raw.pixel === 'boolean') out.pixel = raw.pixel;
  if (typeof raw.palette === 'string') {
    const pal = normalizePaletteId(raw.palette);
    if (pal) out.palette = pal;
  }
  if (typeof raw.barMode === 'string' && BAR_MODES.includes(raw.barMode.toLowerCase())) out.barMode = raw.barMode.toLowerCase();
  if (typeof raw.lowRed === 'boolean') out.lowRed = raw.lowRed;
  if (typeof raw.doppler === 'boolean') out.doppler = raw.doppler;
  if (typeof raw.phaseShift === 'boolean') out.phaseShift = raw.phaseShift;
  if (typeof raw.cycle === 'boolean') out.cycle = raw.cycle;
  if (typeof raw.telemetry === 'boolean') out.telemetry = raw.telemetry;
  if (typeof raw.taskbar === 'boolean') out.taskbar = raw.taskbar;
  if (raw.saved && typeof raw.saved === 'object' && !Array.isArray(raw.saved)) {
    const cleanSaved = {};
    for (const [k, v] of Object.entries(raw.saved)) {
      if (typeof k === 'string' && k.trim() && (typeof v === 'string' || (v && typeof v === 'object'))) {
        cleanSaved[k] = v;
      }
    }
    out.saved = cleanSaved;
  }
  return out;
}

function readPrefs(prefsPath = resolvePrefsPath()) {
  if (!fs.existsSync(prefsPath)) return normalizePrefs(null);
  try {
    const raw = parseJsonC(fs.readFileSync(prefsPath, 'utf8'));
    return normalizePrefs(raw);
  } catch {
    return normalizePrefs(null);
  }
}

function savePrefs(prefs, prefsPath = resolvePrefsPath()) {
  let existing = {};
  if (fs.existsSync(prefsPath)) {
    try {
      const parsed = parseJsonC(fs.readFileSync(prefsPath, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        existing = parsed;
      }
    } catch {}
  }
  const merged = { ...existing, ...normalizePrefs(prefs) };
  writeTextAtomic(prefsPath, JSON.stringify(merged, null, 2) + '\n');
  return merged;
}

function applyProjectOverride(prefs, cwd = process.cwd()) {
  const localFile = path.join(cwd, '.aurora.json');
  if (!fs.existsSync(localFile)) return prefs;
  try {
    const raw = parseJsonC(fs.readFileSync(localFile, 'utf8'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return prefs;
    const next = { ...prefs };
    if (typeof raw.preset === 'string' && PRESETS[raw.preset.toLowerCase()]) {
      Object.assign(next, PRESETS[raw.preset.toLowerCase()]);
    }
    if (typeof raw.code === 'string') {
      const decoded = decodeRecipeCode(raw.code);
      if (decoded) Object.assign(next, decoded);
    }
    if (typeof raw.bar === 'string' && BARS.includes(raw.bar)) next.bar = raw.bar;
    if (typeof raw.badge === 'string' && BADGES.includes(raw.badge)) next.badge = raw.badge;
    if (typeof raw.badgePos === 'string' && BADGE_POSITIONS.includes(raw.badgePos)) next.badgePos = raw.badgePos;
    if (typeof raw.tpsMeter === 'string' && TPS_METERS.includes(raw.tpsMeter)) next.tpsMeter = raw.tpsMeter;
    if (typeof raw.pixel === 'boolean') next.pixel = raw.pixel;
    if (typeof raw.palette === 'string') {
      const pal = normalizePaletteId(raw.palette);
      if (pal) next.palette = pal;
    }
    if (typeof raw.barMode === 'string' && BAR_MODES.includes(raw.barMode.toLowerCase())) next.barMode = raw.barMode.toLowerCase();
    if (typeof raw.lowRed === 'boolean') next.lowRed = raw.lowRed;
    if (typeof raw.doppler === 'boolean') next.doppler = raw.doppler;
    if (typeof raw.phaseShift === 'boolean') next.phaseShift = raw.phaseShift;
    if (typeof raw.cycle === 'boolean') next.cycle = raw.cycle;
    return next;
  } catch {
    return prefs;
  }
}

// ---------------------------------------------------------------------------
// Short Recipe Code: <V|P>:<bar>/<badge>[-<l|m|r|f>]/<tps>[/<flags>][@<palette>]
// ---------------------------------------------------------------------------

function encodeRecipeCode(prefs) {
  const p = normalizePrefs(prefs);
  const mode = p.pixel ? 'P' : 'V';
  const pos = POS_TO_SHORT[p.badgePos] || 'm';
  let flags = '';
  if (p.lowRed) flags += 'r';
  if (p.doppler) flags += 'd';
  if (p.phaseShift) flags += 'p';
  if (p.cycle) flags += 'c';
  if (p.barMode === 'used') flags += 'u';
  const flagPart = flags ? `/${flags}` : '/-';
  const palPart = p.palette && p.palette !== 'aurora' ? `@${p.palette}` : '';
  return `${mode}:${p.bar}/${p.badge}-${pos}/${p.tpsMeter}${flagPart}${palPart}`;
}

function decodeRecipeCode(code) {
  if (typeof code !== 'string') return null;
  const trimmed = code.trim();
  const re = /^([vp]):([a-z0-9]+)\/([a-z0-9]+)(?:-([lmrf]))?\/([a-z0-9]+)(?:\/(-|[rdpcu]*))?(?:@([a-z0-9]+))?$/i;
  const m = trimmed.match(re);
  if (!m) return null;
  const mode = m[1].toUpperCase();
  const bar = m[2].toLowerCase();
  const badge = m[3].toLowerCase();
  const posShort = (m[4] || 'm').toLowerCase();
  const tpsMeter = m[5].toLowerCase();
  const flagsRaw = m[6];
  const paletteRaw = (m[7] || 'aurora').toLowerCase();
  const palette = normalizePaletteId(paletteRaw);

  if (!BARS.includes(bar)) return null;
  if (!BADGES.includes(badge)) return null;
  const badgePos = SHORT_TO_POS[posShort];
  if (!badgePos) return null;
  if (!TPS_METERS.includes(tpsMeter)) return null;
  if (!palette) return null;

  const f = (flagsRaw || '').toLowerCase();
  const lowRed = f.includes('r');
  const doppler = f.includes('d');
  const phaseShift = f.includes('p');
  const cycle = f.includes('c');
  const barMode = f.includes('u') ? 'used' : 'drain';

  return {
    pixel: mode === 'P',
    bar,
    badge,
    badgePos,
    tpsMeter,
    palette,
    barMode,
    lowRed,
    doppler,
    phaseShift,
    cycle,
  };
}

function resolveUniquePrefix(input, list) {
  const lc = String(input || '').toLowerCase();
  if (!lc) return null;
  if (list.includes(lc)) return lc;
  const matches = list.filter((item) => item.startsWith(lc));
  return matches.length === 1 ? matches[0] : null;
}

function parseBoolArg(tok) {
  if (tok === undefined || tok === null) return null;
  const v = resolveUniquePrefix(tok, ['on', 'off', 'true', 'false', 'toggle']) || String(tok).toLowerCase();
  if (v === 'on' || v === 'true' || v === '1') return true;
  if (v === 'off' || v === 'false' || v === '0') return false;
  if (v === 'toggle') return 'toggle';
  return null;
}

function applyBarTokens(prefs, tokens) {
  const next = normalizePrefs(prefs);
  let changed = false;
  let explicitPhase = false;
  const unknown = [];

  const TOP_LEVEL = [
    ...BARS,
    'pixel', '8bit', 'vector', 'preset', 'theme', 'palette', 'color',
    'fill', 'barmode', 'drain', 'used',
    'random', 'shuffle', 'next', 'cycle', 'doppler', 'phase', 'reset',
    'badge', 'pos', 'tps', 'red', 'danger', 'telemetry', 'taskbar',
    ...BADGES.filter((b) => b !== 'off'),
  ];

  let i = 0;
  while (i < tokens.length) {
    const rawTok = String(tokens[i] || '').trim();
    if (!rawTok || rawTok === '/bar' || rawTok === 'bar' || rawTok === 'set' || rawTok === 'apply') {
      i += 1;
      continue;
    }

    // Check short recipe code directly
    const recipe = decodeRecipeCode(rawTok);
    if (recipe) {
      Object.assign(next, recipe);
      explicitPhase = recipe.phaseShift;
      changed = true;
      i += 1;
      continue;
    }

    const lowTok = rawTok.toLowerCase();
    const eqIdx = lowTok.indexOf('=');
    if (eqIdx > 0 && eqIdx < lowTok.length - 1) {
      const k = lowTok.slice(0, eqIdx);
      const v = lowTok.slice(eqIdx + 1);
      if (k === 'bar') {
        const b = /^([1-9]|1[0-6])$/.test(v) ? BARS[Number(v) - 1] : (resolveUniquePrefix(v, BARS) || v);
        if (BARS.includes(b)) {
          next.bar = b;
          if (!explicitPhase) next.phaseShift = false;
          changed = true;
        } else {
          unknown.push(rawTok);
        }
      } else if (k === 'badge') {
        const b = resolveUniquePrefix(v, BADGES) || v;
        if (BADGES.includes(b)) { next.badge = b; changed = true; } else unknown.push(rawTok);
      } else if (k === 'pos' || k === 'badgepos') {
        const p = resolveUniquePrefix(v, BADGE_POSITIONS) || v;
        if (BADGE_POSITIONS.includes(p)) { next.badgePos = p; changed = true; } else unknown.push(rawTok);
      } else if (k === 'tps' || k === 'tpsmeter') {
        const m = resolveUniquePrefix(v, TPS_METERS) || v;
        if (TPS_METERS.includes(m)) { next.tpsMeter = m; changed = true; } else unknown.push(rawTok);
      } else if (k === 'palette' || k === 'color') {
        const matched = resolveUniquePrefix(v, PALETTE_INPUT_CANDIDATES) || v;
        const pal = normalizePaletteId(matched);
        if (pal) { next.palette = pal; changed = true; } else unknown.push(rawTok);
      } else if (k === 'fill' || k === 'barmode' || k === 'mode') {
        const bm = resolveUniquePrefix(v, BAR_MODES) || v;
        if (BAR_MODES.includes(bm)) { next.barMode = bm; changed = true; } else unknown.push(rawTok);
      } else if (k === 'red' || k === 'danger' || k === 'lowred') {
        const bv = parseBoolArg(v);
        if (bv !== null) { next.lowRed = bv === 'toggle' ? !next.lowRed : bv; changed = true; } else unknown.push(rawTok);
      } else if (k === 'doppler') {
        const bv = parseBoolArg(v);
        if (bv !== null) { next.doppler = bv === 'toggle' ? !next.doppler : bv; changed = true; } else unknown.push(rawTok);
      } else if (k === 'phase' || k === 'phaseshift') {
        const bv = parseBoolArg(v);
        if (bv !== null) { next.phaseShift = bv === 'toggle' ? !next.phaseShift : bv; explicitPhase = true; changed = true; } else unknown.push(rawTok);
      } else if (k === 'cycle') {
        const bv = parseBoolArg(v);
        if (bv !== null) { next.cycle = bv === 'toggle' ? !next.cycle : bv; changed = true; } else unknown.push(rawTok);
      } else if (k === 'telemetry') {
        const bv = parseBoolArg(v);
        if (bv !== null) { next.telemetry = bv === 'toggle' ? !next.telemetry : bv; changed = true; } else unknown.push(rawTok);
      } else if (k === 'taskbar') {
        const bv = parseBoolArg(v);
        if (bv !== null) { next.taskbar = bv === 'toggle' ? !next.taskbar : bv; changed = true; } else unknown.push(rawTok);
      } else if (k === 'pixel' || k === '8bit') {
        const bv = parseBoolArg(v);
        if (bv !== null) { next.pixel = bv === 'toggle' ? !next.pixel : bv; changed = true; } else unknown.push(rawTok);
      } else if (k === 'style' || k === 'font') {
        if (v === 'pixel' || v === '8bit') { next.pixel = true; changed = true; }
        else if (v === 'vector' || v === 'vec' || v === 'lab') { next.pixel = false; changed = true; }
        else unknown.push(rawTok);
      } else if (k === 'preset' || k === 'theme') {
        const pk = PRESETS[v];
        if (pk) { Object.assign(next, pk); explicitPhase = pk.phaseShift; changed = true; }
        else unknown.push(rawTok);
      } else {
        unknown.push(rawTok);
      }
      i += 1;
      continue;
    }

    const cmd = /^([1-9]|1[0-6])$/.test(lowTok)
      ? lowTok
      : (resolveUniquePrefix(lowTok, TOP_LEVEL) || lowTok);

    if (cmd === 'preset' || cmd === 'theme') {
      const kitName = String(tokens[i + 1] || '').toLowerCase();
      const pk = PRESETS[kitName];
      if (pk) {
        Object.assign(next, pk);
        explicitPhase = pk.phaseShift;
        changed = true;
        i += 2;
      } else {
        unknown.push(kitName || rawTok);
        i += kitName ? 2 : 1;
      }
    } else if (cmd === 'palette' || cmd === 'color') {
      const palRaw = String(tokens[i + 1] || '').toLowerCase();
      const matched = resolveUniquePrefix(palRaw, PALETTE_INPUT_CANDIDATES) || palRaw;
      const pal = normalizePaletteId(matched);
      if (pal) {
        next.palette = pal;
        changed = true;
        i += 2;
      } else {
        unknown.push(palRaw || rawTok);
        i += palRaw ? 2 : 1;
      }
    } else if (cmd === 'fill' || cmd === 'barmode') {
      const bmRaw = String(tokens[i + 1] || '').toLowerCase();
      const bm = resolveUniquePrefix(bmRaw, BAR_MODES) || bmRaw;
      if (BAR_MODES.includes(bm)) {
        next.barMode = bm;
        changed = true;
        i += 2;
      } else {
        unknown.push(bmRaw || rawTok);
        i += bmRaw ? 2 : 1;
      }
    } else if (cmd === 'drain' || cmd === 'used') {
      next.barMode = cmd;
      changed = true;
      i += 1;
    } else if (cmd === 'random' || cmd === 'shuffle') {
      const visBadges = BADGES.filter((b) => b !== 'off');
      const visTps = TPS_METERS.filter((m) => m !== 'off');
      const seed = Date.now() ^ (process.pid << 7);
      next.bar = BARS[Math.abs(seed * 2654435761) % BARS.length];
      next.badge = visBadges[Math.abs((seed >>> 3) * 2246822519 + 7) % visBadges.length];
      next.tpsMeter = visTps[Math.abs((seed >>> 5) * 3266489917 + 13) % visTps.length];
      next.phaseShift = false;
      changed = true;
      i += 1;
    } else if (cmd === 'next') {
      const idx = BARS.indexOf(next.bar);
      next.bar = BARS[(idx + 1) % BARS.length];
      if (!explicitPhase) next.phaseShift = false;
      changed = true;
      i += 1;
    } else if (cmd === 'reset') {
      const savedKeep = next.saved;
      Object.assign(next, normalizePrefs(null), { saved: savedKeep });
      explicitPhase = false;
      changed = true;
      i += 1;
    } else if (/^([1-9]|1[0-6])$/.test(cmd)) {
      next.bar = BARS[Number(cmd) - 1];
      if (!explicitPhase) next.phaseShift = false;
      changed = true;
      i += 1;
    } else if (BARS.includes(cmd)) {
      next.bar = cmd;
      if (!explicitPhase) next.phaseShift = false;
      changed = true;
      i += 1;
    } else if (cmd === 'badge') {
      i += 1;
      const targets = [...BADGES, ...BADGE_POSITIONS];
      let consumed = 0;
      while (i < tokens.length && consumed < 2) {
        const nt = String(tokens[i] || '').toLowerCase();
        if (!nt || nt.includes('=')) break;
        const resolved = resolveUniquePrefix(nt, targets) || nt;
        if (BADGES.includes(resolved)) {
          next.badge = resolved;
          changed = true;
          consumed += 1;
          i += 1;
        } else if (BADGE_POSITIONS.includes(resolved)) {
          next.badgePos = resolved;
          changed = true;
          consumed += 1;
          i += 1;
        } else {
          break;
        }
      }
      if (consumed === 0) unknown.push(rawTok);
    } else if (cmd === 'pos') {
      const posRaw = String(tokens[i + 1] || '').toLowerCase();
      const pos = resolveUniquePrefix(posRaw, BADGE_POSITIONS) || posRaw;
      if (BADGE_POSITIONS.includes(pos)) {
        next.badgePos = pos;
        changed = true;
        i += 2;
      } else {
        unknown.push(posRaw || rawTok);
        i += posRaw ? 2 : 1;
      }
    } else if (cmd === 'tps') {
      const mRaw = String(tokens[i + 1] || '').toLowerCase();
      const m = resolveUniquePrefix(mRaw, TPS_METERS) || mRaw;
      if (TPS_METERS.includes(m)) {
        next.tpsMeter = m;
        changed = true;
        i += 2;
      } else {
        unknown.push(mRaw || rawTok);
        i += mRaw ? 2 : 1;
      }
    } else if (cmd === 'pixel' || cmd === '8bit') {
      const bv = parseBoolArg(tokens[i + 1]);
      if (bv !== null) {
        next.pixel = bv === 'toggle' ? !next.pixel : bv;
        i += 2;
      } else {
        next.pixel = true;
        i += 1;
      }
      changed = true;
    } else if (cmd === 'vector') {
      next.pixel = false;
      changed = true;
      i += 1;
    } else if (['red', 'danger', 'doppler', 'phase', 'cycle', 'telemetry', 'taskbar'].includes(cmd)) {
      const keyMap = {
        red: 'lowRed',
        danger: 'lowRed',
        doppler: 'doppler',
        phase: 'phaseShift',
        cycle: 'cycle',
        telemetry: 'telemetry',
        taskbar: 'taskbar',
      };
      const prop = keyMap[cmd];
      const bv = parseBoolArg(tokens[i + 1]);
      if (bv !== null) {
        next[prop] = bv === 'toggle' ? !next[prop] : bv;
        i += 2;
      } else {
        next[prop] = !next[prop];
        i += 1;
      }
      if (prop === 'phaseShift') explicitPhase = true;
      changed = true;
    } else if (BADGES.includes(cmd) && cmd !== 'off') {
      next.badge = cmd;
      changed = true;
      i += 1;
    } else {
      unknown.push(rawTok);
      i += 1;
    }
  }

  return { prefs: next, changed, unknown };
}

// ---------------------------------------------------------------------------
// Pure-JS TrueType / OpenType cmap inspector (Zero dependencies)
// ---------------------------------------------------------------------------

const VECTOR_PROBE_CPS = [0xe900, 0xe940, 0xe9a8, 0xe9b0, 0xeb60, 0xebd0, 0xec6a];
const PIXEL_PROBE_CPS = [0xec90, 0xecb0, 0xecf6, 0xecfe, 0xee53, 0xee9a, 0xef34, 0xef59];

function inspectTtfCmap(filePath) {
  const result = {
    path: filePath,
    exists: false,
    valid: false,
    magic: '',
    hasVector: false,
    hasPixel: false,
    vectorCount: 0,
    pixelCount: 0,
    missingVectorProbes: [],
    missingPixelProbes: [],
    error: '',
  };
  if (!filePath || !fs.existsSync(filePath)) {
    result.error = 'file not found';
    return result;
  }
  result.exists = true;
  let buf;
  try {
    buf = fs.readFileSync(filePath);
  } catch (err) {
    result.error = String(err.message || err);
    return result;
  }
  if (buf.length < 12) {
    result.error = 'file too small (<12 bytes)';
    return result;
  }
  const sfnt = buf.readUInt32BE(0);
  const magicHex = sfnt.toString(16).padStart(8, '0').toUpperCase();
  result.magic = magicHex;
  if (sfnt !== 0x00010000 && sfnt !== 0x4f54544f && sfnt !== 0x74727565) {
    result.error = `invalid SFNT magic 0x${magicHex}`;
    return result;
  }
  const numTables = buf.readUInt16BE(4);
  let cmapOffset = -1;
  let cmapLength = 0;
  for (let i = 0; i < numTables; i += 1) {
    const off = 12 + i * 16;
    if (off + 16 > buf.length) break;
    const tag = buf.toString('ascii', off, off + 4);
    if (tag === 'cmap') {
      cmapOffset = buf.readUInt32BE(off + 8);
      cmapLength = buf.readUInt32BE(off + 12);
      break;
    }
  }
  if (cmapOffset < 0 || cmapOffset + 4 > buf.length) {
    result.error = 'cmap table not found';
    return result;
  }
  const cmapEnd = Math.min(buf.length, cmapOffset + (cmapLength || buf.length));
  const numSubtables = buf.readUInt16BE(cmapOffset + 2);
  const codepoints = new Set();

  const collectInRange = (start, end) => {
    const lo = Math.max(0xe900, start);
    const hi = Math.min(0xef59, end);
    for (let cp = lo; cp <= hi; cp += 1) codepoints.add(cp);
  };

  for (let i = 0; i < numSubtables; i += 1) {
    const recOff = cmapOffset + 4 + i * 8;
    if (recOff + 8 > cmapEnd) break;
    const platformId = buf.readUInt16BE(recOff);
    const encodingId = buf.readUInt16BE(recOff + 2);
    const isUnicodeSubtable = platformId === 0 || (platformId === 3 && (encodingId === 1 || encodingId === 10));
    if (!isUnicodeSubtable) continue;
    const subOff = cmapOffset + buf.readUInt32BE(recOff + 4);
    if (subOff + 4 > cmapEnd) continue;
    const format = buf.readUInt16BE(subOff);

    if (format === 4) {
      if (subOff + 14 > cmapEnd) continue;
      const segCountX2 = buf.readUInt16BE(subOff + 6);
      const segCount = segCountX2 >>> 1;
      const endCodesOff = subOff + 14;
      const startCodesOff = endCodesOff + segCountX2 + 2;
      const idDeltaOff = startCodesOff + segCountX2;
      const idRangeOff = idDeltaOff + segCountX2;
      if (idRangeOff + segCountX2 > cmapEnd) continue;

      for (let s = 0; s < segCount; s += 1) {
        const endCode = buf.readUInt16BE(endCodesOff + s * 2);
        const startCode = buf.readUInt16BE(startCodesOff + s * 2);
        if (startCode === 0xffff && endCode === 0xffff) break;
        if (endCode < 0xe900 || startCode > 0xef59) continue;
        const idDelta = buf.readInt16BE(idDeltaOff + s * 2);
        const rangeOffset = buf.readUInt16BE(idRangeOff + s * 2);
        const lo = Math.max(0xe900, startCode);
        const hi = Math.min(0xef59, endCode);
        for (let cp = lo; cp <= hi; cp += 1) {
          let gid = 0;
          if (rangeOffset === 0) {
            gid = (cp + idDelta) & 0xffff;
          } else {
            const addr = idRangeOff + s * 2 + rangeOffset + (cp - startCode) * 2;
            if (addr + 2 <= cmapEnd) {
              const rawGid = buf.readUInt16BE(addr);
              gid = rawGid !== 0 ? ((rawGid + idDelta) & 0xffff) : 0;
            }
          }
          if (gid !== 0) codepoints.add(cp);
        }
      }
    } else if (format === 12) {
      if (subOff + 16 > cmapEnd) continue;
      const numGroups = buf.readUInt32BE(subOff + 12);
      for (let g = 0; g < numGroups; g += 1) {
        const gOff = subOff + 16 + g * 12;
        if (gOff + 12 > cmapEnd) break;
        let startCp = buf.readUInt32BE(gOff);
        const endCp = buf.readUInt32BE(gOff + 4);
        const startGid = buf.readUInt32BE(gOff + 8);
        if (startCp > endCp) continue;
        if (startGid === 0) {
          if (startCp === endCp) continue;
          startCp += 1;
        }
        if (endCp < 0xe900 || startCp > 0xef59) continue;
        collectInRange(startCp, endCp);
      }
    }
  }

  let vCount = 0;
  let pCount = 0;
  for (const cp of codepoints) {
    if (cp >= 0xe900 && cp <= 0xec8f) vCount += 1;
    else if (cp >= 0xec90 && cp <= 0xef59) pCount += 1;
  }

  result.valid = true;
  result.vectorCount = vCount;
  result.pixelCount = pCount;
  result.missingVectorProbes = VECTOR_PROBE_CPS.filter((cp) => !codepoints.has(cp));
  result.missingPixelProbes = PIXEL_PROBE_CPS.filter((cp) => !codepoints.has(cp));
  result.hasVector = result.missingVectorProbes.length === 0 && vCount > 0;
  result.hasPixel = result.missingPixelProbes.length === 0 && pCount > 0;
  return result;
}

// ---------------------------------------------------------------------------
// TOML safe section merger/remover for ~/.codex/config.toml
// ---------------------------------------------------------------------------

function quoteTomlLiteral(str) {
  const s = String(str);
  if (!s.includes("'")) return `'${s}'`;
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function unquoteTomlScalar(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    return s.slice(1, -1);
  }
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    try { return JSON.parse(s); } catch { return s.slice(1, -1); }
  }
  return s;
}

function parseTomlKeyPath(inner) {
  const parts = [];
  let i = 0;
  const n = inner.length;
  while (i < n) {
    while (i < n && /\s/.test(inner[i])) i += 1;
    if (i >= n) break;
    let seg = '';
    if (inner[i] === '"') {
      i += 1;
      while (i < n) {
        if (inner[i] === '\\' && i + 1 < n) {
          seg += inner[i + 1];
          i += 2;
        } else if (inner[i] === '"') {
          i += 1;
          break;
        } else {
          seg += inner[i];
          i += 1;
        }
      }
    } else if (inner[i] === "'") {
      i += 1;
      while (i < n && inner[i] !== "'") {
        seg += inner[i];
        i += 1;
      }
      if (i < n && inner[i] === "'") i += 1;
    } else {
      while (i < n && inner[i] !== '.' && !/\s/.test(inner[i])) {
        seg += inner[i];
        i += 1;
      }
    }
    parts.push(seg);
    while (i < n && /\s/.test(inner[i])) i += 1;
    if (i < n && inner[i] === '.') i += 1;
  }
  return parts;
}

function parseTomlHeader(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('[')) return null;
  const isArray = trimmed.startsWith('[[');
  const openLen = isArray ? 2 : 1;
  let i = openLen;
  const n = trimmed.length;
  let inQ = null;
  let closeIdx = -1;
  while (i < n) {
    const c = trimmed[i];
    if (inQ === '"') {
      if (c === '\\' && i + 1 < n) { i += 2; continue; }
      if (c === '"') inQ = null;
      i += 1;
      continue;
    }
    if (inQ === "'") {
      if (c === "'") inQ = null;
      i += 1;
      continue;
    }
    if (c === '"' || c === "'") { inQ = c; i += 1; continue; }
    if (c === '#') return null;
    if (isArray && c === ']' && i + 1 < n && trimmed[i + 1] === ']') {
      closeIdx = i;
      break;
    }
    if (!isArray && c === ']') {
      closeIdx = i;
      break;
    }
    i += 1;
  }
  if (closeIdx < openLen) return null;
  const rest = trimmed.slice(closeIdx + openLen).trim();
  if (rest && !rest.startsWith('#')) return null;
  const inner = trimmed.slice(openLen, closeIdx).trim();
  if (!inner) return null;
  const parts = parseTomlKeyPath(inner);
  if (parts.length === 0) return null;
  return { isArray, parts, raw: inner };
}

function updateTomlState(line, state) {
  let i = 0;
  const n = line.length;
  while (i < n) {
    if (state.mlStr === '"""') {
      if (line[i] === '\\' && i + 1 < n) { i += 2; continue; }
      if (line.slice(i, i + 3) === '"""') { state.mlStr = null; i += 3; continue; }
      i += 1;
      continue;
    }
    if (state.mlStr === "'''") {
      if (line.slice(i, i + 3) === "'''") { state.mlStr = null; i += 3; continue; }
      i += 1;
      continue;
    }
    const c = line[i];
    if (c === '#') break;
    if (line.slice(i, i + 3) === '"""') { state.mlStr = '"""'; i += 3; continue; }
    if (line.slice(i, i + 3) === "'''") { state.mlStr = "'''"; i += 3; continue; }
    if (c === '"') {
      i += 1;
      while (i < n) {
        if (line[i] === '\\' && i + 1 < n) { i += 2; continue; }
        if (line[i] === '"') { i += 1; break; }
        i += 1;
      }
      continue;
    }
    if (c === "'") {
      i += 1;
      while (i < n && line[i] !== "'") i += 1;
      if (i < n && line[i] === "'") i += 1;
      continue;
    }
    if (c === '[') state.bracketDepth += 1;
    else if (c === ']') state.bracketDepth = Math.max(0, state.bracketDepth - 1);
    else if (c === '{') state.braceDepth += 1;
    else if (c === '}') state.braceDepth = Math.max(0, state.braceDepth - 1);
    i += 1;
  }
}

function parseTomlSections(lines) {
  const sections = [];
  let cur = { header: null, start: 0, end: lines.length };
  const state = { mlStr: null, bracketDepth: 0, braceDepth: 0 };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (state.mlStr === null && state.bracketDepth === 0 && state.braceDepth === 0) {
      const hdr = parseTomlHeader(line);
      if (hdr) {
        cur.end = i;
        sections.push(cur);
        cur = { header: hdr, start: i, end: lines.length };
        continue;
      }
    }
    updateTomlState(line, state);
  }
  cur.end = lines.length;
  sections.push(cur);
  return sections;
}

function isTuiHeader(hdr) {
  return Boolean(hdr && !hdr.isArray && hdr.parts.length === 1 && hdr.parts[0] === 'tui');
}

function isMcpAuroraExact(hdr) {
  return Boolean(hdr && !hdr.isArray && hdr.parts.length === 2 && hdr.parts[0] === 'mcp_servers' && hdr.parts[1] === 'aurora');
}

function isMcpAuroraSubtree(hdr) {
  return Boolean(hdr && hdr.parts.length >= 2 && hdr.parts[0] === 'mcp_servers' && hdr.parts[1] === 'aurora');
}

function extractTomlStmtKey(line) {
  const m = line.match(/^\s*([A-Za-z0-9_.-]+|"[^"]+"|'[^']+')\s*=/);
  if (!m) return null;
  const parts = parseTomlKeyPath(m[1]);
  return parts.length > 0 ? parts.join('.') : null;
}

function splitTomlStatements(bodyLines) {
  const blocks = [];
  let curBlock = null;
  const st = { mlStr: null, bracketDepth: 0, braceDepth: 0 };
  for (const line of bodyLines) {
    if (curBlock === null) {
      const tr = line.trim();
      if (!tr || tr.startsWith('#')) {
        blocks.push({ key: null, lines: [line] });
        continue;
      }
      const key = extractTomlStmtKey(line);
      curBlock = { key, lines: [line] };
      updateTomlState(line, st);
      if (st.mlStr === null && st.bracketDepth === 0 && st.braceDepth === 0) {
        blocks.push(curBlock);
        curBlock = null;
      }
    } else {
      curBlock.lines.push(line);
      updateTomlState(line, st);
      if (st.mlStr === null && st.bracketDepth === 0 && st.braceDepth === 0) {
        blocks.push(curBlock);
        curBlock = null;
      }
    }
  }
  if (curBlock !== null) blocks.push(curBlock);
  return blocks;
}

function extractCodexMcpCommand(rawToml) {
  if (!rawToml) return '';
  const lines = rawToml.replace(/^\uFEFF/, '').split(/\r?\n/);
  const sections = parseTomlSections(lines);
  for (const sec of sections) {
    if (isMcpAuroraExact(sec.header)) {
      for (let i = sec.start + 1; i < sec.end; i += 1) {
        const m = lines[i].match(/^\s*command\s*=\s*('(?:[^']*)'|"(?:\\.|[^"\\])*")/);
        if (m) return unquoteTomlScalar(m[1]);
      }
    }
  }
  return '';
}

function mergeCodexToml(rawToml, pyExe, codexScriptPath) {
  const eol = rawToml.includes('\r\n') ? '\r\n' : '\n';
  const lines = rawToml ? rawToml.replace(/^\uFEFF/, '').split(/\r?\n/) : [];
  const sections = parseTomlSections(lines);

  const tuiSections = sections.filter((s) => isTuiHeader(s.header));
  const providerLine = 'status_line_provider = { server = "aurora", tool = "statusline" }';
  const defaultTuiBody = [
    providerLine,
    'status_line = ["model", "reasoning", "provider"]',
    'status_line_use_colors = true',
    'terminal_title = ["spinner", "project", "thread"]',
  ];
  const mcpBlock = [
    '[mcp_servers.aurora]',
    `command = ${quoteTomlLiteral(pyExe || (process.platform === 'win32' ? 'python.exe' : 'python3'))}`,
    `args = ['-I', '-B', '-u', ${quoteTomlLiteral(codexScriptPath)}]`,
  ];

  // Collect complete statement blocks from duplicate [tui] sections (preserving multiline arrays!)
  const extraTuiBlocks = [];
  if (tuiSections.length > 1) {
    for (let t = 1; t < tuiSections.length; t += 1) {
      const dupBody = lines.slice(tuiSections[t].start + 1, tuiSections[t].end);
      for (const blk of splitTomlStatements(dupBody)) {
        if (blk.key !== null) extraTuiBlocks.push(blk);
      }
    }
  }

  const keptLines = [];
  let seenTui = false;
  let seenMcpAurora = false;

  for (const sec of sections) {
    if (sec.header === null) {
      for (let i = sec.start; i < sec.end; i += 1) keptLines.push(lines[i]);
      continue;
    }
    if (isMcpAuroraExact(sec.header)) {
      if (!seenMcpAurora) {
        seenMcpAurora = true;
        keptLines.push(...mcpBlock, '');
      }
      continue;
    }
    if (isTuiHeader(sec.header)) {
      if (seenTui) continue;
      seenTui = true;
      const bodyBlocks = splitTomlStatements(lines.slice(sec.start + 1, sec.end));
      const existingKeys = new Set(bodyBlocks.map((b) => b.key).filter(Boolean));
      for (const ex of extraTuiBlocks) {
        if (ex.key && !existingKeys.has(ex.key)) {
          bodyBlocks.push(ex);
          existingKeys.add(ex.key);
        }
      }
      let replacedProvider = false;
      const finalBlocks = [];
      for (const blk of bodyBlocks) {
        if (blk.key === 'status_line_provider') {
          if (!replacedProvider) {
            finalBlocks.push({ key: 'status_line_provider', lines: [providerLine] });
            replacedProvider = true;
          }
          continue;
        }
        finalBlocks.push(blk);
      }
      if (!replacedProvider) {
        finalBlocks.unshift({ key: 'status_line_provider', lines: [providerLine] });
      }
      if (!finalBlocks.some((b) => b.key === 'status_line_use_colors')) {
        finalBlocks.push({ key: 'status_line_use_colors', lines: ['status_line_use_colors = true'] });
      }
      keptLines.push('[tui]');
      for (const blk of finalBlocks) keptLines.push(...blk.lines);
      continue;
    }
    for (let i = sec.start; i < sec.end; i += 1) keptLines.push(lines[i]);
  }

  while (keptLines.length > 0 && keptLines[keptLines.length - 1].trim() === '') {
    keptLines.pop();
  }
  if (!seenTui) {
    if (keptLines.length > 0) keptLines.push('');
    keptLines.push('[tui]', ...defaultTuiBody);
  }
  if (!seenMcpAurora) {
    if (keptLines.length > 0) keptLines.push('');
    keptLines.push(...mcpBlock);
  }
  return keptLines.join(eol) + eol;
}

function removeCodexAuroraFromToml(rawToml) {
  if (!rawToml) return '';
  const eol = rawToml.includes('\r\n') ? '\r\n' : '\n';
  const lines = rawToml.replace(/^\uFEFF/, '').split(/\r?\n/);
  const sections = parseTomlSections(lines);
  const out = [];
  for (const sec of sections) {
    if (sec.header === null) {
      for (let i = sec.start; i < sec.end; i += 1) out.push(lines[i]);
      continue;
    }
    if (isMcpAuroraSubtree(sec.header)) continue;
    if (isTuiHeader(sec.header)) {
      out.push(lines[sec.start]);
      const blocks = splitTomlStatements(lines.slice(sec.start + 1, sec.end));
      for (const blk of blocks) {
        if (blk.key === 'status_line_provider' && /aurora/i.test(blk.lines.join('\n'))) continue;
        out.push(...blk.lines);
      }
      continue;
    }
    for (let i = sec.start; i < sec.end; i += 1) out.push(lines[i]);
  }
  while (out.length > 0 && out[out.length - 1].trim() === '') out.pop();
  return out.length > 0 ? out.join(eol) + eol : '';
}

function inspectCodexToml(rawToml) {
  const lines = rawToml.replace(/^\uFEFF/, '').split(/\r?\n/);
  const sections = parseTomlSections(lines);
  let tuiCount = 0;
  let hasProvider = false;
  let hasMcpAurora = false;
  for (const sec of sections) {
    if (isTuiHeader(sec.header)) {
      tuiCount += 1;
      const blocks = splitTomlStatements(lines.slice(sec.start + 1, sec.end));
      if (blocks.some((b) => b.key === 'status_line_provider')) hasProvider = true;
    } else if (isMcpAuroraExact(sec.header)) {
      hasMcpAurora = true;
    }
  }
  return { tuiCount, hasDuplicateTui: tuiCount > 1, hasProvider, hasMcpAurora };
}

// ---------------------------------------------------------------------------
// Glyph & ANSI renderer (16 bars / 12 badges / 7 TPS meters / 7 palettes + auto)
// ---------------------------------------------------------------------------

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

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function scaleRgb(rgb, factor) {
  return [
    Math.max(0, Math.min(255, Math.round(rgb[0] * factor))),
    Math.max(0, Math.min(255, Math.round(rgb[1] * factor))),
    Math.max(0, Math.min(255, Math.round(rgb[2] * factor))),
  ];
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
  if (cp === undefined || cp === 0) return 0;
  if (
    (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0x1ab0 && cp <= 0x1aff) ||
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
      (cp >= 0x1f300 && cp <= 0x1faf8) ||
      (cp >= 0x20000 && cp <= 0x3fffd))
  ) {
    return 2;
  }
  return 1;
}

function displayWidth(text) {
  let w = 0;
  for (const ch of text) w += charWidth(ch);
  return w;
}

function truncateDisplay(text, maxWidth) {
  if (maxWidth <= 0) return '';
  if (displayWidth(text) <= maxWidth) return text;
  if (maxWidth === 1) return '…';
  const out = [];
  let used = 0;
  const limit = maxWidth - 1;
  for (const ch of text) {
    const w = charWidth(ch);
    if (used + w > limit) break;
    out.push(ch);
    used += w;
  }
  return `${out.join('').trimEnd()}…`;
}

function cleanText(value) {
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
    return Number.isInteger(scaled) ? `${scaled}M` : `${scaled.toFixed(2)}M`;
  }
  if (tokens >= 1_000) {
    const scaled = tokens / 1_000;
    return Number.isInteger(scaled) ? `${scaled}K` : `${scaled.toFixed(1)}K`;
  }
  return `${Math.floor(tokens)}`;
}

function fmtTps(value) {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return null;
  return value >= 10 ? `${Math.round(value)}` : value.toFixed(1);
}

function badgeColor(style, theme) {
  if (style === 'planet' || style === 'prism') return theme.effortFg;
  if (style === 'cradle' || style === 'pendulum') return theme.yellow;
  if (style === 'radar' || style === 'helix') return theme.green;
  if (style === 'benzene' || style === 'magnet') return theme.orange;
  if (style === 'isotope' || style === 'pulsar') return theme.coral;
  if (style === 'crystal') return theme.blue;
  return theme.teal;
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

function buildTpsMeterSpan(style, isActive, tpsVal, phase, activeRgb, theme, pixel = false) {
  if (style === 'off') return null;
  const speed = isActive ? 0.35 + Math.min(1.45, ((tpsVal || 20) / 120) * 1.45) : 0;
  const f16 = ((Math.floor(phase * (4.0 + speed * 4.5)) % 16) + 16) % 16;
  if (style === 'ecg') {
    if (!isActive) {
      return { span: { text: pxStr(pixel, 0xe950).repeat(4), rgb: theme.ecgIdle, sheen: 0.22 }, width: 4 };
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
    return { span: { text, rgb: isActive ? activeRgb : theme.ecgIdle, sheen: isActive ? 0.78 : 0.22 }, width: 4 };
  }
  if (style === 'gyro') {
    return {
      span: { text: pxStr(pixel, 0xea00 + (isActive ? f16 : 0)), rgb: isActive ? activeRgb : theme.ecgIdle, sheen: isActive ? 0.78 : 0.22 },
      width: 1,
    };
  }
  if (style === 'osc') {
    if (!isActive) {
      return { span: { text: pxStr(pixel, 0xe950).repeat(4), rgb: theme.ecgIdle, sheen: 0.22 }, width: 4 };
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
      span: { text: pxStr(pixel, 0xec60 + lvl, 0xec70 + lvl), rgb: isActive ? activeRgb : theme.ecgIdle, sheen: isActive ? 0.78 : 0.22 },
      width: 2,
    };
  }
  if (style === 'binary') {
    const f2 = ((f16 + 7) % 16 + 16) % 16;
    return {
      span: { text: pxStr(pixel, 0xec80 + (isActive ? f16 : 0), 0xec80 + (isActive ? f2 : 0)), rgb: isActive ? activeRgb : theme.ecgIdle, sheen: isActive ? 0.78 : 0.22 },
      width: 2,
    };
  }
  const cf = isActive ? f16 : 0;
  return {
    span: { text: pxStr(pixel, 0xea50 + cf, 0xea60 + cf), rgb: isActive ? activeRgb : theme.ecgIdle, sheen: isActive ? 0.78 : 0.22 },
    width: 2,
  };
}

function dopplerBarStops(percent, theme) {
  const p = Number(percent) || 0;
  if (p < 35) return [[120, 165, 255], [148, 226, 255], [160, 140, 255], [137, 180, 250]];
  if (p < 65) return [[148, 226, 213], [166, 227, 161], [249, 226, 155], [148, 226, 213]];
  if (p < 80) return [[249, 210, 149], [250, 179, 135], [245, 155, 130], [249, 210, 149]];
  return theme.dangerStops;
}

function buildBarSpans(percent, width, phase, prefs, theme) {
  const style = prefs.bar || 'pcb';
  const barMode = prefs.barMode === 'used' ? 'used' : 'drain';
  const lowRed = prefs.lowRed !== false;
  const doppler = Boolean(prefs.doppler);
  const phaseShift = Boolean(prefs.phaseShift);
  const pixel = Boolean(prefs.pixel);

  const numPct = percent !== null && percent !== undefined ? Number(percent) : 0;
  const effStyle = phaseShift ? (numPct < 40 ? 'warp' : (numPct < 75 ? 'eye' : 'chirp')) : style;

  let filled = barMode === 'used' ? 0 : width;
  if (percent !== null && percent !== undefined) {
    const clamped = Math.max(0, Math.min(100, numPct));
    const ratio = barMode === 'used' ? clamped : (100 - clamped);
    filled = Math.round((ratio / 100) * width);
    if (ratio > 0 && filled === 0) filled = 1;
    if (ratio < 100 && filled === width && width > 1) filled = width - 1;
  }
  filled = Math.max(0, Math.min(width, filled));

  const isCritical = lowRed && percent !== null && percent !== undefined && numPct >= 80;
  const stops = doppler
    ? dopplerBarStops(numPct, theme)
    : (isCritical ? theme.dangerStops : (effStyle === 'ecg' ? theme.ecgBarStops : theme.barStops));
  const denom = Math.max(1, width - 1);
  const colorPhase = (phase * 0.24) % 1;
  const pulse = 0.35 + 0.35 * Math.sin(phase * Math.PI * 1.4);
  const dangerBreath = isCritical ? 0.72 + 0.28 * Math.sin(phase * 2.4) : 1.0;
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
      const wave = Math.pow(0.5 + 0.5 * Math.sin(i * 0.65 - phase * 2.1), 5);
      col = lerpRgb(col, theme.barTip, wave * 0.5);
    }
    if (isCritical) col = scaleRgb(col, dangerBreath);
    if (isTip) {
      spans.push({
        text: glyph,
        rgb: lerpRgb(col, theme.barTip, effStyle === 'vernier' || effStyle === 'feynman' ? 0.78 : pulse),
        sheen: 0.85,
      });
    } else {
      spans.push({ text: glyph, rgb: col, sheen: effStyle === 'pcb' ? 0.72 : 0.78 });
    }
  }
  if (filled < width) {
    let emptyChars = '';
    for (let i = filled; i < width; i += 1) {
      emptyChars += String.fromCodePoint(mapGlyphCp(pickCp(i, false, false), pixel));
    }
    spans.push({ text: emptyChars, rgb: theme.barEmpty, sheen: 0.34 });
  }
  return spans;
}

function renderSheenAnsi(spans, row, blockWidth, phase, phaseOffset, theme) {
  const cycle = (((phase * 0.42 + phaseOffset) % 1.45) + 1.45) % 1.45;
  const beamCenter = cycle - 0.22;
  const halfWidth = 0.22;
  const tint = gradientRgb(theme.sheenTints, phase * 0.11 + row * 0.18);
  const denom = Math.max(1, blockWidth);

  const out = [];
  let col = 0;
  let lastKey = '';
  let lastBold = false;

  for (const span of spans) {
    for (const ch of span.text) {
      const w = charWidth(ch);
      if (ch === ' ') {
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
          if (intensity > 0.65 && span.sheen >= 0.55) isBold = true;
        }
      }
      const rgbKey = `${rgb[0]};${rgb[1]};${rgb[2]}`;
      if (rgbKey !== lastKey || isBold !== lastBold) {
        if (isBold && !lastBold) out.push(`\x1b[1;38;2;${rgbKey}m`);
        else if (!isBold && lastBold) out.push(`\x1b[22;38;2;${rgbKey}m`);
        else out.push(`\x1b[38;2;${rgbKey}m`);
        lastKey = rgbKey;
        lastBold = isBold;
      }
      out.push(ch);
      col += w;
    }
  }
  if (lastKey || lastBold) out.push(RESET);
  return out.join('');
}

function tpsColor(tpsVal, theme) {
  const num = Number(tpsVal);
  if (!Number.isFinite(num)) return theme.coral;
  if (num >= 45) return theme.teal;
  if (num >= 15) return theme.gold;
  return theme.coral;
}

function renderStatusline(rawInput = {}, rawOptions = {}) {
  const input = rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput) ? rawInput : {};
  const options = rawOptions && typeof rawOptions === 'object' && !Array.isArray(rawOptions) ? rawOptions : {};
  const env = options.env || process.env;
  const cwd = options.cwd || process.cwd();
  const basePrefs = options.prefs ? normalizePrefs(options.prefs) : readPrefs(resolvePrefsPath(env));
  const prefs = options.ignoreLocalOverride ? basePrefs : applyProjectOverride(basePrefs, cwd);
  const theme = getTheme(prefs.palette, env);
  const nowMs = options.nowMs ?? toNum(input.now_ms) ?? Date.now();
  const phase = nowMs / 1000;

  const rawCols =
    toNum(options.cols) ??
    toNum(input.cols) ??
    toNum(input.terminal_width) ??
    toNum(env.COLUMNS) ??
    (process.stdout.columns || 100);
  const cols = Math.min(1000, Math.max(20, Math.floor(rawCols)));
  const indent = cols >= 36 ? '  ' : '';
  const rowWidth = Math.max(18, cols - indent.length - 2);
  const minGap = rowWidth < 36 ? 1 : 2;

  const modelObj = typeof input.model === 'object' && input.model !== null ? input.model : null;
  const modelHead = cleanText(modelObj ? (modelObj.display_name || modelObj.id || 'unknown') : (input.model || 'unknown')) || 'unknown';
  const effort = cleanText(input.effort || (modelObj ? modelObj.effort : '') || '').toLowerCase();
  const provider = cleanText(input.provider || (modelObj ? modelObj.provider : '') || '');

  const ctxObj = input.context_window && typeof input.context_window === 'object' ? input.context_window : {};
  const maxTokens = toNum(input.max_tokens) ?? toNum(ctxObj.context_window_size);
  let ctxPct = toNum(input.context_pct) ?? toNum(ctxObj.used_percentage);
  const tokens = toNum(input.tokens) ?? toNum(ctxObj.total_tokens) ?? toNum(ctxObj.used_tokens);
  if (ctxPct === null && tokens !== null && maxTokens && maxTokens > 0) {
    ctxPct = (tokens / maxTokens) * 100;
  }

  const cachePctRaw = toNum(input.cache_pct);
  const cachePct = cachePctRaw !== null ? Math.round(Math.max(0, Math.min(100, cachePctRaw))) : null;
  const tpsVal = toNum(input.tps);
  const avgTpsVal = toNum(input.avg_tps);
  const lastTpsText = fmtTps(tpsVal);
  const avgTpsText = fmtTps(avgTpsVal);
  const hasTps = lastTpsText !== null || avgTpsText !== null;
  const isBusy = Boolean(input.working || input.is_working || input.isWorking || input.status === 'running' || input.status === 'working');

  const tokensText = fmtTokens(tokens);
  const maxText = maxTokens ? fmtTokens(maxTokens) : '--';
  const pctText = ctxPct === null ? '--%' : `${Math.round(Math.max(0, Math.min(100, ctxPct)))}%`;
  const pctRgb = ctxPct !== null && ctxPct >= 80 ? theme.coral : theme.orange;

  const tpsGap = cols < 80 ? ' ' : '  ';
  const shownLast = lastTpsText ?? avgTpsText ?? '--';
  const shownAvg = avgTpsText ?? lastTpsText ?? '--';
  const tpsNum = Number.isFinite(Number(shownLast)) && Number(shownLast) > 0 ? Number(shownLast) : 0;
  const meterRgb = hasTps ? tpsColor(shownLast, theme) : theme.teal;

  const badgeGlyph = prefs.badge !== 'off' ? buildBadgeGlyph(prefs.badge, phase, prefs.pixel) : '';
  const badgeW = badgeGlyph ? displayWidth(badgeGlyph) : 0;
  const badgeRgb = isBusy ? badgeColor(prefs.badge, theme) : lerpRgb(badgeColor(prefs.badge, theme), theme.dim, 0.28);
  const effBadgePos = prefs.badgePos === 'footer' ? 'mid' : prefs.badgePos;
  const useMidBadge = effBadgePos === 'mid' && badgeW > 0 && rowWidth >= 46;
  const useLeftBadge = effBadgePos === 'left' && badgeW > 0 && rowWidth >= 46;
  const useRightBadge = effBadgePos === 'right' && badgeW > 0 && rowWidth >= 50;
  const leftBadgeReserve = useLeftBadge ? badgeW + 1 : 0;
  const rightBadgeReserve = useRightBadge ? badgeW + 3 : 0;

  const buildL1 = (head, eff, prov, midB) => {
    const sp = [{ text: head, rgb: theme.model, sheen: 0.72, bold: true }];
    if (eff) {
      sp.push({ text: ' ', rgb: theme.dim, sheen: 0 }, { text: eff, rgb: theme.effortFg, sheen: 0.72, bold: true });
    }
    if (prov) {
      if (midB) {
        sp.push(
          { text: ' ', rgb: theme.dim, sheen: 0 },
          { text: midB.glyph, rgb: midB.rgb, sheen: 0.72 },
          { text: ' ', rgb: theme.dim, sheen: 0 },
          { text: prov, rgb: theme.modelSub, sheen: 0.58 },
        );
      } else {
        sp.push({ text: SEP_TEXT, rgb: theme.rule, sheen: 0.3 }, { text: prov, rgb: theme.modelSub, sheen: 0.58 });
      }
    } else if (midB) {
      sp.push({ text: ' ', rgb: theme.dim, sheen: 0 }, { text: midB.glyph, rgb: midB.rgb, sheen: 0.72 });
    }
    return sp;
  };

  const buildR1 = (mode) => {
    if (mode === 'none') return { spans: [], width: 0 };
    if (mode === 'bare') {
      return { spans: [{ text: tokensText, rgb: theme.blue, sheen: 0.74, bold: true }], width: displayWidth(tokensText) };
    }
    const suffix = mode === 'tok' ? ' tok' : ' tokens';
    return {
      spans: [
        { text: tokensText, rgb: theme.blue, sheen: 0.74, bold: true },
        { text: suffix, rgb: theme.dim, sheen: 0.34 },
      ],
      width: displayWidth(`${tokensText}${suffix}`),
    };
  };

  const availRow1 = Math.max(18, rowWidth - leftBadgeReserve - rightBadgeReserve);
  const midObj = useMidBadge ? { glyph: badgeGlyph, rgb: badgeRgb } : null;
  const sepW = midObj ? displayWidth(midObj.glyph) + 2 : displayWidth(SEP_TEXT);
  const soloBadgeW = midObj ? displayWidth(midObj.glyph) + 1 : 0;
  const effW = effort ? 1 + displayWidth(effort) : 0;
  const headW = displayWidth(modelHead) + effW;

  let planned1;
  const r1Full = buildR1('full');
  const availFull = availRow1 - minGap - r1Full.width;
  if (provider && headW + sepW + displayWidth(provider) <= availFull) {
    planned1 = { left: buildL1(modelHead, effort, provider, midObj), leftW: headW + sepW + displayWidth(provider), right: r1Full.spans, rightW: r1Full.width };
  } else if (provider && availFull - headW - sepW >= 8) {
    const trProv = truncateDisplay(provider, availFull - headW - sepW);
    planned1 = { left: buildL1(modelHead, effort, trProv, midObj), leftW: headW + sepW + displayWidth(trProv), right: r1Full.spans, rightW: r1Full.width };
  } else if (midObj && headW + soloBadgeW <= availFull) {
    planned1 = { left: buildL1(modelHead, effort, '', midObj), leftW: headW + soloBadgeW, right: r1Full.spans, rightW: r1Full.width };
  } else if (headW <= availFull) {
    planned1 = { left: buildL1(modelHead, effort, '', null), leftW: headW, right: r1Full.spans, rightW: r1Full.width };
  } else {
    const r1Tok = buildR1('tok');
    const r1Bare = buildR1('bare');
    if (headW <= availRow1 - minGap - r1Tok.width) {
      planned1 = { left: buildL1(modelHead, effort, '', null), leftW: headW, right: r1Tok.spans, rightW: r1Tok.width };
    } else if (headW <= availRow1 - minGap - r1Bare.width) {
      planned1 = { left: buildL1(modelHead, effort, '', null), leftW: headW, right: r1Bare.spans, rightW: r1Bare.width };
    } else if (availRow1 - minGap - r1Bare.width >= 4 + effW) {
      const trHead = truncateDisplay(modelHead, availRow1 - minGap - r1Bare.width - effW);
      planned1 = { left: buildL1(trHead, effort, '', null), leftW: displayWidth(trHead) + effW, right: r1Bare.spans, rightW: r1Bare.width };
    } else if (effort && availRow1 - effW >= 4) {
      const trHead = truncateDisplay(modelHead, availRow1 - effW);
      const leftSp = buildL1(trHead, effort, '', null);
      const lw = leftSp.reduce((s, x) => s + displayWidth(x.text), 0);
      planned1 = { left: leftSp, leftW: lw, right: [], rightW: 0 };
    } else {
      const trHead = truncateDisplay(modelHead, availRow1);
      const leftSp = buildL1(trHead, '', '', null);
      const lw = leftSp.reduce((s, x) => s + displayWidth(x.text), 0);
      planned1 = { left: leftSp, leftW: lw, right: [], rightW: 0 };
    }
  }

  const left1Spans = useLeftBadge
    ? [{ text: badgeGlyph, rgb: badgeRgb, sheen: 0.72 }, { text: ' ', rgb: theme.dim, sheen: 0 }, ...planned1.left]
    : planned1.left;
  const left1W = planned1.leftW + leftBadgeReserve;
  const right1Spans = useRightBadge && planned1.right.length > 0
    ? [{ text: badgeGlyph, rgb: badgeRgb, sheen: 0.72 }, { text: ' · ', rgb: theme.rule, sheen: 0.28 }, ...planned1.right]
    : planned1.right;
  const right1W = useRightBadge && planned1.right.length > 0 ? planned1.rightW + rightBadgeReserve : planned1.rightW;

  const buildRight2 = (mode) => {
    if (mode === 'none') return { spans: [], width: 0 };
    const meter = mode === 'full-ecg'
      ? buildTpsMeterSpan(prefs.tpsMeter, isBusy || hasTps, tpsNum, phase, meterRgb, theme, prefs.pixel)
      : null;
    const meterPrefix = meter ? [meter.span, { text: ' ', rgb: theme.dim, sheen: 0 }] : [];
    const meterW = meter ? meter.width + 1 : 0;
    if (hasTps) {
      if (mode === 'no-avg') {
        return {
          spans: [
            { text: shownLast, rgb: tpsColor(shownLast, theme), sheen: 0.78, bold: true },
            { text: ' tps', rgb: theme.dim, sheen: 0.32 },
          ],
          width: displayWidth(`${shownLast} tps`),
        };
      }
      return {
        spans: [
          ...meterPrefix,
          { text: shownLast, rgb: tpsColor(shownLast, theme), sheen: 0.78, bold: true },
          { text: ` tps${tpsGap}avg `, rgb: theme.dim, sheen: 0.32 },
          { text: shownAvg, rgb: theme.yellow, sheen: 0.72 },
        ],
        width: meterW + displayWidth(`${shownLast} tps${tpsGap}avg ${shownAvg}`),
      };
    }
    return {
      spans: [...meterPrefix, { text: 'ready', rgb: theme.dim, sheen: 0.55 }],
      width: meterW + displayWidth('ready'),
    };
  };

  const hasCache = cachePct !== null;
  const cacheW = hasCache ? displayWidth(` · cache ${cachePct}%`) : 0;
  const maxW = displayWidth(maxText);
  const pctW = displayWidth(pctText);
  const minBarFull = cols < 80 ? 6 : MIN_BAR_WIDTH;

  const stages = [
    { showContext: true,  showMax: true,  showCache: hasCache, hasBar: true,  minBar: minBarFull, right2Mode: 'full-ecg' },
    { showContext: false, showMax: true,  showCache: hasCache, hasBar: true,  minBar: 5,          right2Mode: 'full-ecg' },
    { showContext: false, showMax: true,  showCache: hasCache, hasBar: true,  minBar: 5,          right2Mode: 'full' },
    { showContext: false, showMax: true,  showCache: false,    hasBar: true,  minBar: 5,          right2Mode: 'full' },
    { showContext: false, showMax: false, showCache: false,    hasBar: true,  minBar: 4,          right2Mode: 'full' },
    { showContext: false, showMax: false, showCache: false,    hasBar: true,  minBar: 4,          right2Mode: 'no-avg' },
    { showContext: false, showMax: false, showCache: false,    hasBar: false, minBar: 0,          right2Mode: 'no-avg' },
    { showContext: false, showMax: false, showCache: false,    hasBar: false, minBar: 0,          right2Mode: 'none' },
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
    if (left1W - ctxFixed >= chosen.minBar && left1W - ctxFixed <= maxBar) barWidth = left1W - ctxFixed;
    else if (left1W - ctxFixed > maxBar) barWidth = maxBar;
    else barWidth = Math.max(chosen.minBar, Math.min(SHORT_MODEL_BAR, maxBar));
  }

  const left2Spans = [];
  if (chosen.showMax) {
    left2Spans.push({ text: maxText, rgb: theme.teal, sheen: 0.74, bold: true });
    if (chosen.showContext) left2Spans.push({ text: ' Context', rgb: theme.dim, sheen: 0.32 });
    left2Spans.push({ text: ' ', rgb: theme.dim, sheen: 0 });
  }
  if (chosen.hasBar && barWidth > 0) {
    left2Spans.push(...buildBarSpans(ctxPct, barWidth, phase, prefs, theme));
    left2Spans.push({ text: ' ', rgb: theme.dim, sheen: 0 });
  }
  left2Spans.push({ text: pctText, rgb: pctRgb, sheen: 0.74, bold: true });
  if (chosen.showCache && cachePct !== null) {
    left2Spans.push(
      { text: ' · ', rgb: theme.rule, sheen: 0.3 },
      { text: 'cache ', rgb: theme.dim, sheen: 0.32 },
      { text: `${cachePct}%`, rgb: cachePct >= 50 ? theme.green : theme.modelSub, sheen: 0.74 },
    );
  }

  const left2W = ctxFixed + barWidth;
  const leftSheenW = Math.max(left1W, left2W);
  const rightMaxW = Math.max(right1W, right2.width);

  const line1 = right1Spans.length > 0
    ? indent +
      renderSheenAnsi(left1Spans, 0, leftSheenW, phase, 0, theme) +
      ' '.repeat(Math.max(minGap, rowWidth - left1W - right1W)) +
      renderSheenAnsi(right1Spans, 0, rightMaxW, phase, 0.38, theme)
    : indent + renderSheenAnsi(left1Spans, 0, leftSheenW, phase, 0, theme);

  const line2 = right2.spans.length > 0
    ? indent +
      renderSheenAnsi(left2Spans, 1, leftSheenW, phase, 0, theme) +
      ' '.repeat(Math.max(minGap, rowWidth - left2W - right2.width)) +
      renderSheenAnsi(right2.spans, 1, rightMaxW, phase, 0.38, theme)
    : indent + renderSheenAnsi(left2Spans, 1, leftSheenW, phase, 0, theme);

  return `${line1}\n${line2}`;
}

// ---------------------------------------------------------------------------
// Doctor: Terminal detection, Font cmap check, Terminal & CLI config checks, --fix
// ---------------------------------------------------------------------------

function detectTerminal(env = process.env) {
  if (env.WT_SESSION) return { id: 'windows-terminal', label: 'Windows Terminal' };
  if (env.VSCODE_IPC_HOOK_CLI || env.TERM_PROGRAM === 'vscode') {
    const isCursor = String(env.VSCODE_GIT_ASKPASS_NODE || env.TERM_PROGRAM_VERSION || '').toLowerCase().includes('cursor');
    return { id: 'vscode', label: isCursor ? 'Cursor Integrated Terminal' : 'VS Code / Cursor Integrated Terminal' };
  }
  if (env.GHOSTTY_RESOURCES_DIR || env.TERM_PROGRAM === 'ghostty') return { id: 'ghostty', label: 'Ghostty' };
  if (env.KITTY_WINDOW_ID || env.TERM_PROGRAM === 'kitty') return { id: 'kitty', label: 'Kitty' };
  if (env.TERM_PROGRAM === 'Apple_Terminal') return { id: 'apple-terminal', label: 'macOS Terminal.app' };
  if (env.TERM_PROGRAM === 'iTerm.app') return { id: 'iterm2', label: 'iTerm2' };
  if (env.TERM_PROGRAM === 'WarpTerminal') return { id: 'warp', label: 'Warp' };
  if (env.TERM_PROGRAM === 'WezTerm') return { id: 'wezterm', label: 'WezTerm' };
  if (env.LC_TERMINAL) return { id: env.LC_TERMINAL.toLowerCase(), label: env.LC_TERMINAL };
  return { id: 'unknown', label: env.TERM_PROGRAM || env.TERM || 'unknown' };
}

function findInstalledFonts(env = process.env) {
  const candidates = [];
  const addDir = (dir) => {
    if (!dir || !fs.existsSync(dir)) return;
    try {
      for (const entry of fs.readdirSync(dir)) {
        if (/^(ScienceLabBar|AuroraMono-Regular|AuroraMono-Bold|SciencePixelBar).*\.ttf$/i.test(entry)) {
          candidates.push(path.join(dir, entry));
        }
      }
    } catch {}
  };
  if (env.AURORA_FONT_DIR) addDir(env.AURORA_FONT_DIR);
  const home = resolveHomeDir(env);
  if (process.platform === 'win32') {
    const localApp = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    addDir(path.join(localApp, 'Microsoft', 'Windows', 'Fonts'));
    if (env.WINDIR) addDir(path.join(env.WINDIR, 'Fonts'));
  } else if (process.platform === 'darwin') {
    addDir(path.join(home, 'Library', 'Fonts'));
    addDir('/Library/Fonts');
  } else {
    addDir(path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'fonts'));
    addDir('/usr/local/share/fonts');
    addDir('/usr/share/fonts');
  }
  // Deduplicate case-insensitively on win32
  const seen = new Set();
  const out = [];
  for (const p of candidates) {
    const key = process.platform === 'win32' ? p.toLowerCase() : p;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

function findWTSettingsPaths(env = process.env) {
  if (process.platform !== 'win32') return [];
  const localApp = env.LOCALAPPDATA || path.join(resolveHomeDir(env), 'AppData', 'Local');
  const found = [];
  const pkgRoot = path.join(localApp, 'Packages');
  if (fs.existsSync(pkgRoot)) {
    try {
      for (const name of fs.readdirSync(pkgRoot)) {
        if (name.startsWith('Microsoft.WindowsTerminal')) {
          const p = path.join(pkgRoot, name, 'LocalState', 'settings.json');
          if (fs.existsSync(p)) found.push(p);
        }
      }
    } catch {}
  }
  const unpackaged = path.join(localApp, 'Microsoft', 'Windows Terminal', 'settings.json');
  if (fs.existsSync(unpackaged)) found.push(unpackaged);
  return found;
}

function findEditorSettingsPaths(env = process.env) {
  const home = resolveHomeDir(env);
  const paths = [];
  if (process.platform === 'win32') {
    const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
    paths.push(
      { name: 'VS Code', dir: path.join(appData, 'Code', 'User'), path: path.join(appData, 'Code', 'User', 'settings.json') },
      { name: 'VS Code Insiders', dir: path.join(appData, 'Code - Insiders', 'User'), path: path.join(appData, 'Code - Insiders', 'User', 'settings.json') },
      { name: 'Cursor', dir: path.join(appData, 'Cursor', 'User'), path: path.join(appData, 'Cursor', 'User', 'settings.json') },
      { name: 'Windsurf', dir: path.join(appData, 'Windsurf', 'User'), path: path.join(appData, 'Windsurf', 'User', 'settings.json') },
    );
  } else if (process.platform === 'darwin') {
    const base = path.join(home, 'Library', 'Application Support');
    paths.push(
      { name: 'VS Code', dir: path.join(base, 'Code', 'User'), path: path.join(base, 'Code', 'User', 'settings.json') },
      { name: 'VS Code Insiders', dir: path.join(base, 'Code - Insiders', 'User'), path: path.join(base, 'Code - Insiders', 'User', 'settings.json') },
      { name: 'Cursor', dir: path.join(base, 'Cursor', 'User'), path: path.join(base, 'Cursor', 'User', 'settings.json') },
      { name: 'Windsurf', dir: path.join(base, 'Windsurf', 'User'), path: path.join(base, 'Windsurf', 'User', 'settings.json') },
    );
  } else {
    const cfg = env.XDG_CONFIG_HOME || path.join(home, '.config');
    paths.push(
      { name: 'VS Code', dir: path.join(cfg, 'Code', 'User'), path: path.join(cfg, 'Code', 'User', 'settings.json') },
      { name: 'VS Code Insiders', dir: path.join(cfg, 'Code - Insiders', 'User'), path: path.join(cfg, 'Code - Insiders', 'User', 'settings.json') },
      { name: 'Cursor', dir: path.join(cfg, 'Cursor', 'User'), path: path.join(cfg, 'Cursor', 'User', 'settings.json') },
      { name: 'Windsurf', dir: path.join(cfg, 'Windsurf', 'User'), path: path.join(cfg, 'Windsurf', 'User', 'settings.json') },
    );
  }
  return paths.filter((e) => fs.existsSync(e.path) || fs.existsSync(e.dir));
}

function findGhosttyConfigs(env = process.env) {
  const home = resolveHomeDir(env);
  const candidates = [
    path.join(home, 'Library', 'Application Support', 'com.mitchellh.ghostty', 'config'),
    path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'ghostty', 'config'),
  ];
  return candidates.filter((p) => fs.existsSync(p));
}

function findKittyConfig(env = process.env) {
  const home = resolveHomeDir(env);
  const p = path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'kitty', 'kitty.conf');
  return fs.existsSync(p) ? p : null;
}

function hasNerdFontConflict(fontListStr) {
  if (!fontListStr) return false;
  const parts = fontListStr.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  let nfIdx = -1;
  let auroraIdx = -1;
  for (let i = 0; i < parts.length; i += 1) {
    const p = parts[i];
    if (nfIdx < 0 && /(nerd\s*font|\bNFM?\b|\bNFP\b)/i.test(p)) nfIdx = i;
    if (auroraIdx < 0 && /ScienceLabBar|AuroraMono/i.test(p)) auroraIdx = i;
  }
  if (nfIdx < 0) return false;
  // Conflict exists when Nerd Font appears before ScienceLabBar (or ScienceLabBar not present)
  return auroraIdx < 0 || nfIdx < auroraIdx;
}

function insertFontWithNerdOrder(fontListStr, fontToken, defaultPrefix = '') {
  const rawParts = String(fontListStr || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && !/^['"]?(Science(Lab|Pixel)Bar|DNAHelixBar)['"]?$/i.test(s));
  if (rawParts.length === 0) {
    return defaultPrefix ? `${defaultPrefix}, ${fontToken}` : fontToken;
  }
  const nfIdx = rawParts.findIndex((p) => /(nerd\s*font|\bNFM?\b|\bNFP\b)/i.test(p.replace(/^['"]|['"]$/g, '')));
  if (nfIdx >= 0) {
    rawParts.splice(nfIdx, 0, fontToken);
  } else {
    rawParts.push(fontToken);
  }
  return rawParts.join(', ');
}

function patchMarkedBlock(filePath, markerName, newBlockLines) {
  const startMark = `# >>> ${markerName} >>>`;
  const endMark = `# <<< ${markerName} <<<`;
  const raw = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw ? raw.split(/\r?\n/) : [];
  const filtered = [];
  let inBlock = false;
  for (const line of lines) {
    if (line.trim() === startMark) { inBlock = true; continue; }
    if (line.trim() === endMark) { inBlock = false; continue; }
    if (inBlock) continue;
    // Also clean legacy single-line Aurora entries without markers
    if (/^\s*#\s*Aurora Science CLI Statusline\s*$/i.test(line)) continue;
    if (/^\s*(font-codepoint-map\s*=.*ScienceLabBar|symbol_map\s+.*ScienceLabBar)\s*$/i.test(line)) continue;
    filtered.push(line);
  }
  while (filtered.length > 0 && filtered[filtered.length - 1].trim() === '') filtered.pop();
  if (filtered.length > 0) filtered.push('');
  filtered.push(startMark, ...newBlockLines, endMark);
  backupOnce(filePath);
  writeTextAtomic(filePath, filtered.join(eol) + eol);
}

function runDoctor(options = {}) {
  const fix = Boolean(options.fix);
  const env = options.env || process.env;
  const home = resolveHomeDir(env);
  const prefsPath = resolvePrefsPath(env);
  const term = detectTerminal(env);
  const lines = [];
  let needRestartTerminal = false;
  let nerdFontWarned = false;

  const warnNerdFont = (where) => {
    if (nerdFontWarned) return;
    nerdFontWarned = true;
    lines.push(
      `  [TIP] 检测到 ${where} 主字体含 Nerd Font（U+EA60..U+EC1E 与 Nerd Font v3 Codicons 重叠）：`,
      '        可选方案：① 将 ScienceLabBar 放到主字体之前；② 切到零冲突像素模式 `aurora pixel`；③ 主字体改用 `AuroraMono`。',
    );
  };

  lines.push(`=== Aurora Science CLI Statusline ${VERSION} · 环境自检${fix ? ' (--fix)' : ''} ===`);
  lines.push(`  [Terminal] 当前终端: ${term.label} (${term.id})`);

  // 1. Font TTF cmap check
  const fonts = findInstalledFonts(env);
  if (fonts.length === 0) {
    lines.push('  [!!] 未找到已安装的 ScienceLabBar.ttf / AuroraMono-Regular.ttf（请运行 install.ps1 / install.sh 安装字体）');
  } else {
    const inspected = fonts.map((fp) => ({ fp, base: path.basename(fp), info: inspectTtfCmap(fp) }));
    const hasCompleteDual = inspected.some((x) => x.info.valid && x.info.hasVector && x.info.hasPixel);
    for (const { fp, base, info } of inspected) {
      if (!info.valid) {
        lines.push(`  [!!] 字体损坏 ${base}: ${info.error} (${fp})`);
      } else if (info.hasVector && info.hasPixel) {
        lines.push(`  [OK] 双字库完整 ${base}: 矢量 ${info.vectorCount} 字形 (U+E900..EC8F) + 像素 ${info.pixelCount} 字形 (U+EC90..EF59)`);
      } else if (hasCompleteDual && /^ScienceLabBar/i.test(base)) {
        if (fix) {
          try {
            fs.unlinkSync(fp);
            lines.push(`  [FIXED] 已清理旧版残留字体 ${base}`);
            continue;
          } catch {
            // Still locked by a running terminal; fall through to friendly notice
          }
        }
        lines.push(`  [--] 旧版占用残留 ${base}（矢量=${info.vectorCount}, 像素=${info.pixelCount}）：已由新版双字库接管，重开终端后可运行 aurora doctor --fix 清理`);
      } else if (info.hasVector && !info.hasPixel) {
        lines.push(`  [!!] 旧版单区字体 ${base}: 仅含矢量 (${info.vectorCount})，缺少像素区 U+EC90..EF59，请执行 aurora update 升级`);
      } else {
        lines.push(`  [!!] 字体码位不全 ${base}: 矢量=${info.vectorCount}, 像素=${info.pixelCount} (${fp})`);
      }
    }
  }

  // 2. Terminal font configuration (focus current terminal, plus existing configs)
  if (process.platform === 'win32') {
    const wtPaths = findWTSettingsPaths(env);
    if (wtPaths.length === 0) {
      if (term.id === 'windows-terminal') {
        lines.push('  [!!] 未找到 Windows Terminal settings.json');
      }
    } else {
      for (const wtPath of wtPaths) {
        try {
          const wt = parseJsonC(fs.readFileSync(wtPath, 'utf8'));
          const defFace = String(wt?.profiles?.defaults?.font?.face || '');
          let wtChanged = false;
          if (/Science(Lab|Pixel)Bar|AuroraMono/i.test(defFace)) {
            lines.push(`  [OK] Windows Terminal defaults.font.face = "${defFace}"`);
            if (hasNerdFontConflict(defFace)) warnNerdFont('Windows Terminal');
          } else {
            lines.push(`  [!!] Windows Terminal defaults.font.face 未含 ScienceLabBar ("${defFace}")`);
            if (fix) {
              wt.profiles = wt.profiles || {};
              wt.profiles.defaults = wt.profiles.defaults || {};
              wt.profiles.defaults.font = wt.profiles.defaults.font || {};
              wt.profiles.defaults.font.face = insertFontWithNerdOrder(defFace, 'ScienceLabBar', 'Consolas');
              wtChanged = true;
            }
          }
          if (Array.isArray(wt?.profiles?.list)) {
            for (const prof of wt.profiles.list) {
              const pfFace = String(prof?.font?.face || '');
              if (pfFace && !/Science(Lab|Pixel)Bar|AuroraMono/i.test(pfFace)) {
                lines.push(`  [!!] Windows Terminal 配置 "${prof.name || 'unnamed'}" 覆盖了 font.face = "${pfFace}"`);
                if (fix) {
                  prof.font.face = insertFontWithNerdOrder(pfFace, 'ScienceLabBar');
                  wtChanged = true;
                }
              } else if (pfFace && hasNerdFontConflict(pfFace)) {
                warnNerdFont(`Windows Terminal (${prof.name || 'profile'})`);
              }
            }
          }
          if (wtChanged) {
            backupOnce(wtPath);
            writeTextAtomic(wtPath, JSON.stringify(wt, null, 2) + '\n');
            lines.push(`  [FIXED] 已补齐 Windows Terminal 回退字体 -> ${wtPath}`);
            needRestartTerminal = true;
          }
        } catch (err) {
          lines.push(`  [!!] Windows Terminal settings.json 解析失败 (${wtPath}): ${err.message}`);
        }
      }
    }
  }

  // VS Code / VS Code Insiders / Cursor / Windsurf terminal.integrated.fontFamily
  const defaultEditorFont = process.platform === 'win32'
    ? "Consolas, 'ScienceLabBar'"
    : (process.platform === 'darwin'
      ? "'AuroraMono', 'Menlo', 'ScienceLabBar'"
      : "monospace, 'ScienceLabBar'");
  for (const ed of findEditorSettingsPaths(env)) {
    try {
      const cfg = fs.existsSync(ed.path) ? parseJsonC(fs.readFileSync(ed.path, 'utf8')) : {};
      const ff = String(cfg['terminal.integrated.fontFamily'] || '').trim();
      if (ff) {
        if (/ScienceLabBar|AuroraMono/i.test(ff)) {
          lines.push(`  [OK] ${ed.name} terminal.integrated.fontFamily = ${ff}`);
          if (hasNerdFontConflict(ff)) warnNerdFont(ed.name);
        } else {
          lines.push(`  [!!] ${ed.name} terminal.integrated.fontFamily 未含 ScienceLabBar (${ff})`);
          if (fix) {
            if (fs.existsSync(ed.path)) backupOnce(ed.path);
            cfg['terminal.integrated.fontFamily'] = insertFontWithNerdOrder(ff, "'ScienceLabBar'");
            writeTextAtomic(ed.path, JSON.stringify(cfg, null, 2) + '\n');
            lines.push(`  [FIXED] 已为 ${ed.name} 补写 'ScienceLabBar'（需完全退出编辑器所有窗口再重开）`);
            needRestartTerminal = true;
          }
        }
      } else {
        lines.push(`  [!!] ${ed.name} 未设置 terminal.integrated.fontFamily（缺省会落入系统图标字体导致乱码，建议设为 "${defaultEditorFont}"；运行 aurora doctor --fix 可自动补写）`);
        if (fix) {
          if (fs.existsSync(ed.path)) backupOnce(ed.path);
          cfg['terminal.integrated.fontFamily'] = defaultEditorFont;
          writeTextAtomic(ed.path, JSON.stringify(cfg, null, 2) + '\n');
          lines.push(`  [FIXED] 已为 ${ed.name} 写入 terminal.integrated.fontFamily = ${defaultEditorFont}（需完全退出编辑器所有窗口再重开）`);
          needRestartTerminal = true;
        }
      }
    } catch (err) {
      lines.push(`  [!!] ${ed.name} settings.json 解析失败: ${err.message}`);
    }
  }

  // Ghostty config check
  const ghosttyCfgs = findGhosttyConfigs(env);
  for (const gCfg of ghosttyCfgs) {
    const raw = fs.readFileSync(gCfg, 'utf8');
    const hasFullRange = /font-codepoint-map\s*=\s*U\+E900-U\+EF59\s*=\s*ScienceLabBar/i.test(raw);
    if (hasFullRange) {
      lines.push(`  [OK] Ghostty 码位映射已覆盖 U+E900-U+EF59 (${gCfg})`);
    } else {
      lines.push(`  [!!] Ghostty 配置缺少完整双字库映射 U+E900-U+EF59=ScienceLabBar (${gCfg})`);
      if (fix) {
        patchMarkedBlock(gCfg, 'aurora-statusline', ['font-codepoint-map = U+E900-U+EF59=ScienceLabBar']);
        lines.push(`  [FIXED] 已更新 Ghostty 码位映射到 U+E900-U+EF59 -> ${gCfg}`);
        needRestartTerminal = true;
      }
    }
  }

  // Kitty config check
  const kittyCfg = findKittyConfig(env);
  if (kittyCfg) {
    const raw = fs.readFileSync(kittyCfg, 'utf8');
    const hasFullRange = /symbol_map\s+U\+E900-U\+EF59\s+ScienceLabBar/i.test(raw);
    if (hasFullRange) {
      lines.push(`  [OK] Kitty symbol_map 已覆盖 U+E900-U+EF59 (${kittyCfg})`);
    } else {
      lines.push(`  [!!] Kitty 配置缺少完整双字库映射 symbol_map U+E900-U+EF59 ScienceLabBar (${kittyCfg})`);
      if (fix) {
        patchMarkedBlock(kittyCfg, 'aurora-statusline', ['symbol_map U+E900-U+EF59 ScienceLabBar']);
        lines.push(`  [FIXED] 已更新 Kitty symbol_map 到 U+E900-U+EF59 -> ${kittyCfg}`);
        needRestartTerminal = true;
      }
    }
  }

  // 3. Shared prefs.json validation
  if (fs.existsSync(prefsPath)) {
    try {
      const rawObj = parseJsonC(fs.readFileSync(prefsPath, 'utf8'));
      const norm = normalizePrefs(rawObj);
      lines.push(`  [OK] 共享皮肤 prefs.json (${prefsPath}): ${encodeRecipeCode(norm)}`);
    } catch (err) {
      lines.push(`  [!!] prefs.json JSON 损坏 (${prefsPath}): ${err.message}`);
      if (fix) {
        backupOnce(prefsPath);
        savePrefs(DEFAULT_PREFS, prefsPath);
        lines.push(`  [FIXED] 已重置损坏的 prefs.json 为默认配置`);
      }
    }
  } else {
    lines.push(`  [--] prefs.json 尚未创建（默认位置: ${prefsPath}）`);
  }

  // 4. Deep check 3 CLIs: Claude Code / Codex CLI / agy CLI
  const ccSettings = path.join(home, '.claude', 'settings.json');
  if (fs.existsSync(ccSettings)) {
    try {
      const cc = parseJsonC(fs.readFileSync(ccSettings, 'utf8'));
      const dirsRaw = String(cc?.env?.CLAUDE_CODE_PLUGIN_DIRS || '');
      const sep = process.platform === 'win32' ? ';' : ':';
      const dirs = dirsRaw.split(sep).map((s) => s.trim()).filter(Boolean);
      const auroraPlugin = dirs.find((d) => /aurora-statusline/i.test(d));
      const hasStatus = Boolean(cc?.statusLine?.command);
      if (auroraPlugin && fs.existsSync(auroraPlugin)) {
        lines.push(`  [OK] Claude Code 插件就绪: ${auroraPlugin}${hasStatus ? ' + statusLine' : ''}`);
      } else if (auroraPlugin) {
        lines.push(`  [!!] Claude Code 插件目录不存在: ${auroraPlugin}`);
      } else {
        lines.push(`  [--] Claude Code settings.json 未启用 aurora-statusline（可运行 aurora on claude）`);
      }
    } catch (err) {
      lines.push(`  [!!] Claude Code settings.json 解析失败: ${err.message}`);
    }
  } else {
    lines.push('  [--] 未检测到 Claude Code 配置 (~/.claude/settings.json)');
  }

  const codexCfg = path.join(home, '.codex', 'config.toml');
  const codexScript = path.join(home, '.codex', 'aurora-statusline.py');
  if (fs.existsSync(codexCfg)) {
    const raw = fs.readFileSync(codexCfg, 'utf8');
    const info = inspectCodexToml(raw);
    const resolveCodexPy = () => {
      const existing = extractCodexMcpCommand(raw);
      if (existing && !(process.platform === 'win32' && /WindowsApps/i.test(existing))) {
        return existing;
      }
      return resolveExecutable(process.platform === 'win32' ? ['python.exe', 'python3.exe'] : ['python3', 'python']);
    };
    if (info.hasDuplicateTui) {
      lines.push(`  [!!] Codex config.toml 存在重复的 [tui] 表头 (${info.tuiCount} 处)`);
      if (fix) {
        const pyExe = resolveCodexPy();
        backupOnce(codexCfg);
        writeTextAtomic(codexCfg, mergeCodexToml(raw, pyExe, codexScript));
        lines.push('  [FIXED] 已合并去重 Codex config.toml 中的重复 [tui] 表头');
      }
    } else if (info.hasProvider && info.hasMcpAurora && fs.existsSync(codexScript)) {
      lines.push(`  [OK] Codex CLI 配置完整: [tui] status_line_provider + [mcp_servers.aurora]`);
    } else if (info.hasProvider || info.hasMcpAurora) {
      lines.push(`  [!!] Codex CLI 配置不完整 (provider=${info.hasProvider}, mcp=${info.hasMcpAurora}, script=${fs.existsSync(codexScript)})`);
      if (fix && fs.existsSync(codexScript)) {
        const pyExe = resolveCodexPy();
        if (pyExe) {
          backupOnce(codexCfg);
          writeTextAtomic(codexCfg, mergeCodexToml(raw, pyExe, codexScript));
          lines.push('  [FIXED] 已补齐 Codex config.toml 中的 Aurora 状态栏段');
        } else {
          lines.push('  [!!] 未检测到可用的 Python 3，跳过写入 Codex [mcp_servers.aurora]');
        }
      }
    } else {
      lines.push('  [--] Codex CLI 未启用 Aurora（可运行 aurora on codex）');
    }
  } else if (fs.existsSync(codexScript)) {
    lines.push('  [!!] 存在 ~/.codex/aurora-statusline.py 但缺少 ~/.codex/config.toml（可运行 aurora on codex）');
  }

  const agySettings = path.join(home, '.gemini', 'antigravity-cli', 'settings.json');
  const agyScript = path.join(home, '.gemini', 'antigravity-cli', 'statusline.cjs');
  if (fs.existsSync(agySettings)) {
    try {
      const agy = parseJsonC(fs.readFileSync(agySettings, 'utf8'));
      const cmd = String(agy?.statusLine?.command || '');
      const enabled = agy?.statusLine?.enabled !== false;
      if (cmd && /statusline\.cjs/i.test(cmd) && enabled && fs.existsSync(agyScript)) {
        lines.push(`  [OK] agy CLI 状态栏已启用 (${agySettings})`);
      } else if (cmd && !enabled) {
        lines.push('  [--] agy CLI 状态栏当前已暂停（可运行 aurora on agy 重新启用）');
      } else {
        lines.push(`  [!!] agy CLI 状态栏配置不完整或脚本缺失 (${agyScript})`);
      }
    } catch (err) {
      lines.push(`  [!!] agy CLI settings.json 解析失败: ${err.message}`);
    }
  } else if (fs.existsSync(agyScript)) {
    lines.push('  [!!] 存在 agy statusline.cjs 但缺少 settings.json（可运行 aurora on agy）');
  }

  if (needRestartTerminal) {
    lines.push('  [!] 已修补终端字体配置，请完全关闭并重新打开终端窗口使字体缓存生效。');
  }

  // 5. Dual-bank live visual glyph test
  const vDna = pxStr(false, 0xe900, 0xe904, 0xe908, 0xe90c);
  const vGear = pxStr(false, 0xeb60, 0xeb68, 0xeb60, 0xeb68);
  const vAtom = pxStr(false, 0xe9b0, 0xe9c0);
  const vPrism = pxStr(false, 0xebd0, 0xebe0);
  const vGauge = pxStr(false, 0xec6a, 0xec7a);

  const pDna = pxStr(true, 0xe900, 0xe904, 0xe908, 0xe90c);
  const pGear = pxStr(true, 0xeb60, 0xeb68, 0xeb60, 0xeb68);
  const pAtom = pxStr(true, 0xe9b0, 0xe9c0);
  const pPrism = pxStr(true, 0xebd0, 0xebe0);
  const pGauge = pxStr(true, 0xec6a, 0xec7a);

  lines.push('');
  lines.push(`  矢量字形实测：DNA ${vDna}   齿轮 ${vGear}   原子 ${vAtom}   三棱镜 ${vPrism}   转速表 ${vGauge}`);
  lines.push(`  像素字形实测：DNA ${pDna}   齿轮 ${pGear}   原子 ${pAtom}   三棱镜 ${pPrism}   转速表 ${pGauge}`);
  lines.push('  判断标准：两行 10 组均显示清晰科学图标（非 □）即双字库生效；若见 □，请重开终端后重测。');

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Single-CLI toggle: aurora on|off claude|codex|agy
// ---------------------------------------------------------------------------

function quoteShellArg(p) {
  const s = String(p ?? '');
  if (process.platform === 'win32') {
    if (!s) return '""';
    return /[&^()!\s%<>|"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  if (!s) return "''";
  return /[^A-Za-z0-9_./:@%+=,-]/.test(s) ? `'${s.replace(/'/g, "'\\''")}'` : s;
}

function isAuroraClaudeStatusCmd(cmd, scriptPath) {
  const normCmd = String(cmd || '').replace(/\\/g, '/').toLowerCase();
  const normScript = String(scriptPath || '').replace(/\\/g, '/').toLowerCase();
  return (
    (normScript && normCmd.includes(normScript)) ||
    /(?:^|[\\/\s'"])\.claude\/statusline\.py(?:$|[\s'"])/.test(normCmd) ||
    /aurora-statusline/i.test(normCmd)
  );
}

function isAuroraAgyCmd(cmd, scriptPath, fileName) {
  const normCmd = String(cmd || '').replace(/\\/g, '/').toLowerCase();
  const normScript = String(scriptPath || '').replace(/\\/g, '/').toLowerCase();
  const fnRe = new RegExp(`(?:^|[\\\\/\\s'"])antigravity-cli/${fileName.replace('.', '\\.')}(?:$|[\\s'"])`);
  return (
    (normScript && normCmd.includes(normScript)) ||
    fnRe.test(normCmd) ||
    /aurora-statusline/i.test(normCmd)
  );
}

function resolveExecutable(names) {
  const cmd = process.platform === 'win32' ? 'where.exe' : 'which';
  for (const n of names) {
    const res = spawnSync(cmd, [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    if (res.status === 0 && res.stdout) {
      const candidates = res.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      for (const c of candidates) {
        if (process.platform === 'win32' && /WindowsApps/i.test(c)) continue;
        if (fs.existsSync(c)) return c;
      }
    }
  }
  return '';
}

function toggleClient(enable, target, env = process.env) {
  const home = resolveHomeDir(env);
  const t = String(target || '').toLowerCase();
  if (!['claude', 'codex', 'agy'].includes(t)) {
    return { ok: false, message: `未知目标 "${target}"，有效值：claude | codex | agy` };
  }

  if (t === 'claude') {
    const ccDir = path.join(home, '.claude');
    const settingsPath = path.join(ccDir, 'settings.json');
    const pluginDir = path.join(ccDir, 'plugins', 'local', 'aurora-statusline');
    const scriptPath = path.join(ccDir, 'statusline.py');
    const sep = process.platform === 'win32' ? ';' : ':';
    if (enable && !fs.existsSync(pluginDir) && !fs.existsSync(scriptPath)) {
      return { ok: false, message: `未找到 Claude Code Aurora 插件或脚本 (${pluginDir})，请先运行安装脚本。` };
    }
    let data = {};
    if (fs.existsSync(settingsPath)) {
      try {
        const parsed = parseJsonC(fs.readFileSync(settingsPath, 'utf8'));
        data = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      } catch (err) {
        return { ok: false, message: `Claude Code settings.json 解析失败 (${settingsPath}): ${err.message}` };
      }
    }
    if (!data.env || typeof data.env !== 'object' || Array.isArray(data.env)) {
      data.env = {};
    }
    const curDirs = String(data.env.CLAUDE_CODE_PLUGIN_DIRS || '').split(sep).map((s) => s.trim()).filter(Boolean);
    const normPlugin = process.platform === 'win32' ? pluginDir.replace(/\\/g, '/') : pluginDir;

    if (enable) {
      backupOnce(settingsPath);
      if (fs.existsSync(pluginDir)) {
        const hasIt = curDirs.some((d) => d.replace(/\\/g, '/').toLowerCase() === normPlugin.toLowerCase());
        if (!hasIt) curDirs.push(normPlugin);
        data.env.CLAUDE_CODE_PLUGIN_DIRS = curDirs.join(sep);
      }
      if (fs.existsSync(scriptPath)) {
        const pyExe = resolveExecutable(process.platform === 'win32' ? ['python.exe', 'python3.exe'] : ['python3', 'python']);
        if (pyExe) {
          const pyArg = quoteShellArg(process.platform === 'win32' ? pyExe.replace(/\\/g, '/') : pyExe);
          const scArg = quoteShellArg(process.platform === 'win32' ? scriptPath.replace(/\\/g, '/') : scriptPath);
          data.statusLine = { type: 'command', command: `${pyArg} -B -X utf8 ${scArg}` };
        }
      }
      writeTextAtomic(settingsPath, JSON.stringify(data, null, 2) + '\n');
      return { ok: true, message: `[OK] 已启用 Claude Code Aurora 状态栏 (${settingsPath})，执行 /reload-plugins 或重开会话生效。` };
    } else {
      let changed = false;
      const nextDirs = curDirs.filter((d) => !/aurora-statusline/i.test(d));
      if (nextDirs.length !== curDirs.length) {
        if (nextDirs.length > 0) data.env.CLAUDE_CODE_PLUGIN_DIRS = nextDirs.join(sep);
        else delete data.env.CLAUDE_CODE_PLUGIN_DIRS;
        changed = true;
      }
      if (data.statusLine && typeof data.statusLine.command === 'string' && isAuroraClaudeStatusCmd(data.statusLine.command, scriptPath)) {
        delete data.statusLine;
        changed = true;
      }
      if (changed) {
        backupOnce(settingsPath);
        writeTextAtomic(settingsPath, JSON.stringify(data, null, 2) + '\n');
      }
      return { ok: true, message: `[OK] 已关闭 Claude Code Aurora 状态栏 (${settingsPath})。` };
    }
  }

  if (t === 'codex') {
    const codexDir = path.join(home, '.codex');
    const cfgPath = path.join(codexDir, 'config.toml');
    const scriptPath = path.join(codexDir, 'aurora-statusline.py');
    const raw = fs.existsSync(cfgPath) ? fs.readFileSync(cfgPath, 'utf8') : '';
    if (enable) {
      if (!fs.existsSync(scriptPath)) {
        return { ok: false, message: `未找到 Codex CLI Aurora 状态栏脚本 (${scriptPath})，请先运行安装脚本。` };
      }
      const existingPy = extractCodexMcpCommand(raw);
      const pyExe = (existingPy && !(process.platform === 'win32' && /WindowsApps/i.test(existingPy)))
        ? existingPy
        : resolveExecutable(process.platform === 'win32' ? ['python.exe', 'python3.exe'] : ['python3', 'python']);
      if (!pyExe) {
        return { ok: false, message: '未检测到可用的 Python 3，无法启用 Codex CLI Aurora 状态栏。' };
      }
      const merged = mergeCodexToml(raw, pyExe, scriptPath);
      if (merged !== raw) {
        backupOnce(cfgPath);
        writeTextAtomic(cfgPath, merged);
      }
      return { ok: true, message: `[OK] 已启用 Codex CLI Aurora 状态栏 (${cfgPath})。` };
    } else {
      const cleaned = removeCodexAuroraFromToml(raw);
      if (cleaned !== raw) {
        backupOnce(cfgPath);
        writeTextAtomic(cfgPath, cleaned);
      }
      return { ok: true, message: `[OK] 已关闭 Codex CLI Aurora 状态栏 (${cfgPath})。` };
    }
  }

  // agy
  const agyDir = path.join(home, '.gemini', 'antigravity-cli');
  const agySettings = path.join(agyDir, 'settings.json');
  const statusScript = path.join(agyDir, 'statusline.cjs');
  const titleScript = path.join(agyDir, 'title.cjs');
  if (enable && !fs.existsSync(statusScript)) {
    return { ok: false, message: `未找到 agy CLI Aurora 状态栏脚本 (${statusScript})，请先运行安装脚本。` };
  }
  let data = {};
  if (fs.existsSync(agySettings)) {
    try {
      const parsed = parseJsonC(fs.readFileSync(agySettings, 'utf8'));
      data = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (err) {
      return { ok: false, message: `agy CLI settings.json 解析失败 (${agySettings}): ${err.message}` };
    }
  }
  if (enable) {
    backupOnce(agySettings);
    const nodeExe = process.execPath || 'node';
    const nodeArg = quoteShellArg(nodeExe);
    data.statusLine = {
      type: 'command',
      command: `${nodeArg} --no-warnings ${quoteShellArg(statusScript)}`,
      enabled: true,
    };
    if (fs.existsSync(titleScript)) {
      data.title = {
        type: 'command',
        command: `${nodeArg} --no-warnings ${quoteShellArg(titleScript)}`,
        enabled: true,
      };
    }
    writeTextAtomic(agySettings, JSON.stringify(data, null, 2) + '\n');
    return { ok: true, message: `[OK] 已启用 agy CLI Aurora 状态栏 (${agySettings})。` };
  } else {
    let changed = false;
    if (data.statusLine && typeof data.statusLine === 'object' && isAuroraAgyCmd(data.statusLine.command, statusScript, 'statusline.cjs')) {
      data.statusLine.enabled = false;
      changed = true;
    }
    if (data.title && typeof data.title === 'object' && isAuroraAgyCmd(data.title.command, titleScript, 'title.cjs')) {
      data.title.enabled = false;
      changed = true;
    }
    if (changed) {
      backupOnce(agySettings);
      writeTextAtomic(agySettings, JSON.stringify(data, null, 2) + '\n');
    }
    return { ok: true, message: `[OK] 已关闭 agy CLI Aurora 状态栏 (${agySettings})。` };
  }
}

// ---------------------------------------------------------------------------
// Update & Uninstall helpers
// ---------------------------------------------------------------------------

function runLifecycleCommand(action, extraArgs = []) {
  const isWin = process.platform === 'win32';
  const scriptName = isWin ? 'install.ps1' : 'install.sh';
  const localCandidates = [
    path.resolve(__dirname, '..', scriptName),
    path.resolve(__dirname, scriptName),
  ];
  const localInstaller = localCandidates.find((p) => fs.existsSync(p));
  const dry = extraArgs.includes('--dry-run') || extraArgs.includes('-DryRun');

  if (localInstaller) {
    const passArgs = action === 'uninstall'
      ? (isWin ? ['-Uninstall', ...(dry ? ['-DryRun'] : [])] : ['--uninstall', ...(dry ? ['--dry-run'] : [])])
      : (isWin ? (dry ? ['-DryRun'] : []) : (dry ? ['--dry-run'] : []));
    console.log(`[aurora ${action}] 调用本地安装脚本: ${localInstaller} ${passArgs.join(' ')}`);
    const runner = isWin ? 'powershell.exe' : 'bash';
    const runnerArgs = isWin
      ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', localInstaller, ...passArgs]
      : [localInstaller, ...passArgs];
    const r = spawnSync(runner, runnerArgs, { stdio: 'inherit' });
    return r.status ?? 0;
  }

  if (isWin) {
    const psFlag = action === 'uninstall' ? '-Uninstall' : '';
    const dryFlag = dry ? '-DryRun' : '';
    const psCmd = `[Net.ServicePointManager]::SecurityProtocol=[Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12; $s=irm '${PAGES_BASE}/i.ps1'; & ([scriptblock]::Create($s)) ${psFlag} ${dryFlag}`.trim();
    console.log(`[aurora ${action}] 正在拉取官方远程脚本 ${PAGES_BASE}/i.ps1 ...`);
    const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCmd], { stdio: 'inherit' });
    return r.status ?? 0;
  }

  const shFlags = [action === 'uninstall' ? '--uninstall' : '', dry ? '--dry-run' : ''].filter(Boolean).join(' ');
  const shCmd = `curl -fsSL "${PAGES_BASE}/i.sh" | sh -s -- ${shFlags}`.trim();
  console.log(`[aurora ${action}] 正在拉取官方远程脚本 ${PAGES_BASE}/i.sh ...`);
  const r = spawnSync('sh', ['-c', shCmd], { stdio: 'inherit' });
  return r.status ?? 0;
}

// ---------------------------------------------------------------------------
// CLI Status & Main Entrypoint
// ---------------------------------------------------------------------------

function formatStatus(prefs, prefsPath) {
  const code = encodeRecipeCode(prefs);
  const styleLabel = prefs.pixel ? '8-BIT 像素 (pixel)' : '矢量原版 (vector)';
  const onOff = (b) => (b ? '开' : '关');
  const savedKeys = Object.keys(prefs.saved || {});
  const savedLine = savedKeys.length > 0 ? `  收藏配方: ${savedKeys.join(', ')}` : '';
  const lines = [
    `Aurora Science CLI Statusline ${VERSION}`,
    `  当前配置: ${styleLabel} · 色板=${prefs.palette} · 进度条=${prefs.bar} (${prefs.barMode}) · 挂件=${prefs.badge}/${prefs.badgePos} · TPS=${prefs.tpsMeter}`,
    `  动态开关: red=${onOff(prefs.lowRed)} · doppler=${onOff(prefs.doppler)} · phase=${onOff(prefs.phaseShift)} · cycle=${onOff(prefs.cycle)} · telemetry=${onOff(prefs.telemetry)} · taskbar=${onOff(prefs.taskbar)}`,
    `  短配方码: ${code}`,
    `  配置文件: ${prefsPath}`,
  ];
  if (savedLine) lines.push(savedLine);
  lines.push(
    '',
    '常用速查：',
    '  aurora pixel | vector | random | reset      切换画风 / 摇号 / 重置',
    '  aurora fill <drain|used> (或 drain / used)  切换消耗条(满血消耗) / 已用条(正向增长)',
    '  aurora preset <lab|cyber|swiss|bio|retro|morph|zen>  一键套装',
    '  aurora palette <aurora|borealis|corona|glacier|sakura|mono|latte|auto>  切换调色板',
    '  aurora gears badge atom tps gauge           任意组合或粘贴短配方码',
    '  aurora save <name> / use <name> / code      收藏、载入或导出配方码',
    '  aurora doctor [--fix] | on|off claude|codex|agy      自检修复 / 单端启停',
  );
  return lines.join('\n');
}

function main(argv = process.argv.slice(2)) {
  const prefsPath = resolvePrefsPath();
  const cmd = String(argv[0] || '').toLowerCase();

  if (!cmd || cmd === 'status' || cmd === '-h' || cmd === '--help' || cmd === 'help') {
    const prefs = readPrefs(prefsPath);
    console.log(formatStatus(prefs, prefsPath));
    return 0;
  }

  if (cmd === '-v' || cmd === '--version' || cmd === 'version') {
    console.log(`aurora ${VERSION}`);
    return 0;
  }

  if (cmd === 'code') {
    const prefs = readPrefs(prefsPath);
    console.log(encodeRecipeCode(prefs));
    return 0;
  }

  if (cmd === 'save') {
    const name = String(argv[1] || '').trim();
    if (!name) {
      console.error('用法: aurora save <name>');
      return 1;
    }
    const prefs = readPrefs(prefsPath);
    const code = encodeRecipeCode(prefs);
    prefs.saved = { ...(prefs.saved || {}), [name]: code };
    savePrefs(prefs, prefsPath);
    console.log(`[OK] 已保存配方 "${name}" = ${code}`);
    return 0;
  }

  if (cmd === 'use') {
    const name = String(argv[1] || '').trim();
    const prefs = readPrefs(prefsPath);
    if (!name) {
      const names = Object.keys(prefs.saved || {});
      console.log(names.length ? `已保存配方: ${names.join(', ')}` : '尚未保存任何配方（用 aurora save <name> 保存当前配置）。');
      return 0;
    }
    const entry = prefs.saved && prefs.saved[name];
    if (!entry) {
      console.error(`未找到配方 "${name}"`);
      return 1;
    }
    const patch = typeof entry === 'string' ? decodeRecipeCode(entry) : entry;
    if (!patch) {
      console.error(`配方 "${name}" 格式无效`);
      return 1;
    }
    const next = { ...prefs, ...patch, saved: prefs.saved };
    savePrefs(next, prefsPath);
    console.log(`[OK] 已载入配方 "${name}" -> ${encodeRecipeCode(next)}`);
    return 0;
  }

  if (cmd === 'preset' && argv.length === 1) {
    console.log('精选套装 (aurora preset <名称>):');
    for (const [k, v] of Object.entries(PRESETS)) {
      console.log(`  ${k.padEnd(7)} ${encodeRecipeCode({ ...DEFAULT_PREFS, ...v })}`);
    }
    return 0;
  }

  if (cmd === 'palette' && argv.length === 1) {
    const cur = readPrefs(prefsPath).palette;
    console.log(`可用色板 (aurora palette <名称>): ${PALETTES.map((p) => (p === cur ? `${p}*` : p)).join(' | ')}`);
    return 0;
  }

  if ((cmd === 'fill' || cmd === 'barmode') && argv.length === 1) {
    const cur = readPrefs(prefsPath).barMode;
    console.log(`进度条方向 (aurora fill <drain|used>): ${BAR_MODES.map((m) => (m === cur ? `${m}*` : m)).join(' | ')}`);
    return 0;
  }

  if (cmd === 'doctor' || cmd === 'check') {
    const fix = argv.includes('--fix') || argv.includes('-f');
    console.log(runDoctor({ fix }));
    return 0;
  }

  if (cmd === 'on' || cmd === 'off') {
    const target = argv[1];
    if (!target) {
      console.error(`用法: aurora ${cmd} <claude|codex|agy>`);
      return 1;
    }
    const res = toggleClient(cmd === 'on', target);
    if (res.ok) {
      console.log(res.message);
      return 0;
    }
    console.error(res.message);
    return 1;
  }

  if (cmd === 'demo' || cmd === 'showcase' || cmd === 'play') {
    return runDemo(argv.slice(1), prefsPath);
  }

  if (cmd === 'render') {
    let colsArg = null;
    for (let i = 1; i < argv.length; i += 1) {
      if (argv[i] === '--cols' && argv[i + 1]) {
        colsArg = Number(argv[i + 1]);
        i += 1;
      } else if (argv[i].startsWith('--cols=')) {
        colsArg = Number(argv[i].slice('--cols='.length));
      }
    }
    let rawIn = '';
    try {
      if (!process.stdin.isTTY) {
        rawIn = fs.readFileSync(0, 'utf8');
      }
    } catch {}
    let state = {};
    if (rawIn && rawIn.trim()) {
      try {
        const parsed = JSON.parse(rawIn.replace(/^\uFEFF/, ''));
        state = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      } catch {
        state = {};
      }
    }
    const out = renderStatusline(state, { cols: colsArg });
    process.stdout.write(out + '\n');
    return 0;
  }

  if (cmd === 'update' || cmd === 'uninstall') {
    return runLifecycleCommand(cmd, argv.slice(1));
  }

  // Otherwise treat arguments as /bar-isomorphic style mutation (with or without leading `bar`)
  const tokens = cmd === 'bar' ? argv.slice(1) : argv;
  if (tokens.length === 0) {
    console.log(formatStatus(readPrefs(prefsPath), prefsPath));
    return 0;
  }
  const curPrefs = readPrefs(prefsPath);
  const { prefs: nextPrefs, changed, unknown } = applyBarTokens(curPrefs, tokens);
  if (unknown.length > 0 && !changed) {
    console.error(`无法识别的参数: ${unknown.join(', ')}\n运行 aurora help 查看用法。`);
    return 1;
  }
  if (changed) {
    savePrefs(nextPrefs, prefsPath);
    console.log(`[OK] 已更新配置 -> ${encodeRecipeCode(nextPrefs)}`);
    if (unknown.length > 0) {
      console.error(`[WARN] 已忽略未识别参数: ${unknown.join(', ')}`);
    }
    return 0;
  }
  console.log(formatStatus(curPrefs, prefsPath));
  return 0;
}

function sampleDemoTelemetry(tick) {
  const f = ((Math.floor(tick) % 120) + 120) % 120;
  if (f < 16) {
    const t = f / 15;
    const pct = Math.round(t * t * 12);
    const tps = f < 5 ? 0 : Math.min(72, Math.round(((f - 4) / 11) * 72));
    const avg = f < 5 ? 0 : Math.round(14 + ((f - 4) / 11) * 24);
    return { pct, tps, avg, phase: f < 5 ? '待命点火' : '涡轮拉升', active: tps > 0 };
  }
  if (f < 63) {
    const t = (f - 16) / 46;
    const pct = Math.round(12 + t * 66);
    const surge = Math.round(6 * Math.sin(f * 0.45));
    const tps = Math.max(68, Math.min(120, Math.round(72 + t * 48) + surge));
    const avg = Math.round(38 + t * 28);
    return { pct, tps, avg, phase: '全速输出', active: true };
  }
  if (f < 96) {
    const t = (f - 63) / 32;
    const pct = Math.min(99, Math.round(78 + t * 21));
    const tps = Math.max(88, Math.min(120, Math.round(112 + 8 * Math.sin(f * 0.6))));
    const avg = Math.round(66 + t * 8);
    return { pct, tps, avg, phase: '残血告警', active: true };
  }
  const t = (f - 96) / 23;
  const pct = t < 0.45 ? Math.max(0, Math.round(99 * (1 - t / 0.45))) : 0;
  const tps = t < 0.55 ? Math.max(0, Math.round(115 * (1 - t / 0.55))) : 0;
  const avg = t < 0.65 ? Math.max(0, Math.round(72 * (1 - t / 0.65))) : 0;
  return { pct, tps, avg, phase: tps > 0 ? '泄压回落' : '压缩重置', active: tps > 0 };
}

function runDemo(args = [], prefsPath = resolvePrefsPath()) {
  const once = args.includes('--once');
  const noCycle = args.includes('--no-cycle');
  let colsArg = null;
  let presetArg = null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--cols' && args[i + 1]) { colsArg = Number(args[i + 1]); i += 1; }
    else if (args[i].startsWith('--cols=')) colsArg = Number(args[i].slice('--cols='.length));
    else if (args[i] === '--preset' && args[i + 1]) { presetArg = String(args[i + 1]).toLowerCase(); i += 1; }
  }
  const kitOrder = ['cyber', 'swiss', 'retro', 'morph', 'bio', 'lab'];
  let kitIdx = presetArg && PRESETS[presetArg] ? Math.max(0, kitOrder.indexOf(presetArg)) : 0;
  let curPrefs = normalizePrefs(presetArg && PRESETS[presetArg] ? { ...DEFAULT_PREFS, ...PRESETS[presetArg] } : readPrefs(prefsPath));
  let autoCycle = !noCycle && !presetArg;
  const palCycle = ['aurora', 'borealis', 'corona', 'glacier', 'sakura', 'mono'];

  const buildFrame = (tick, nowMs) => {
    const d = sampleDemoTelemetry(tick);
    const cols = Number.isFinite(colsArg) && colsArg >= 30
      ? Math.floor(colsArg)
      : Math.max(44, Math.min(116, Number(process.stdout.columns) || 96));
    const status = renderStatusline({
      model: 'claude-opus-5-5',
      effort: 'xhigh',
      provider: 'AuroraLab',
      tokens: 1280000 + tick * 24000,
      max_tokens: 1000000,
      context_pct: d.pct,
      cache_pct: d.pct >= 80 ? 74 : 94,
      tps: d.tps,
      avg_tps: d.avg,
      working: d.active,
      now_ms: nowMs,
      cols,
    }, { cols, prefs: curPrefs, cwd: null });
    const header = `\x1b[1;38;2;148;226;213mAurora 一键演示\x1b[0m \x1b[38;2;166;173;200m[${curPrefs.pixel ? '8-BIT像素' : '矢量'} · ${curPrefs.palette} · ${curPrefs.barMode} · ${d.phase}]\x1b[0m \x1b[38;2;249;226;175m${encodeRecipeCode(curPrefs)}\x1b[0m`;
    const rule = `\x1b[38;2;84;90;114m${'─'.repeat(Math.min(cols, 96))}\x1b[0m`;
    const hint = `\x1b[38;2;127;132;156m  v 像素/矢量 · f 填充方向(drain/used) · c 色板 · Space 下套皮肤 · q 退出\x1b[0m`;
    return `${header}\n${rule}\n${status}\n${rule}\n${hint}`;
  };

  if (once) {
    process.stdout.write(buildFrame(48, Date.now()) + '\n');
    return 0;
  }

  let tick = 0;
  const startMs = Date.now();
  let drawnLines = 0;
  let stopped = false;

  const paint = () => {
    if (stopped) return;
    if (autoCycle && tick > 0 && tick % 120 === 0) {
      kitIdx = (kitIdx + 1) % kitOrder.length;
      const k = PRESETS[kitOrder[kitIdx]];
      if (k) curPrefs = normalizePrefs({ ...curPrefs, ...k });
    }
    const frame = buildFrame(tick, startMs + tick * 100);
    const lines = frame.split('\n');
    if (drawnLines > 0) {
      process.stdout.write(`\x1b[${drawnLines}A\r`);
    }
    for (const line of lines) {
      process.stdout.write(`\x1b[2K${line}\n`);
    }
    drawnLines = lines.length;
    tick += 1;
  };

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
      try { process.stdin.setRawMode(false); } catch {}
    }
    try { process.stdin.pause(); } catch {}
    process.stdout.write('\x1b[?25h');
  };

  process.stdout.write('\x1b[?25l');
  paint();
  const timer = setInterval(paint, 100);

  if (process.stdin.isTTY) {
    try {
      if (typeof process.stdin.setRawMode === 'function') process.stdin.setRawMode(true);
      process.stdin.resume();
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', (chunk) => {
        const key = String(chunk);
        if (key === 'q' || key === 'Q' || key === '\u0003' || key === '\u001b') {
          cleanup();
          return;
        }
        if (key === 'v' || key === 'V') {
          curPrefs = normalizePrefs({ ...curPrefs, pixel: !curPrefs.pixel });
          autoCycle = false;
          paint();
        } else if (key === 'f' || key === 'F') {
          curPrefs = normalizePrefs({ ...curPrefs, barMode: curPrefs.barMode === 'used' ? 'drain' : 'used' });
          autoCycle = false;
          paint();
        } else if (key === 'c' || key === 'C') {
          const i = palCycle.indexOf(curPrefs.palette);
          curPrefs = normalizePrefs({ ...curPrefs, palette: palCycle[(i + 1) % palCycle.length] });
          autoCycle = false;
          paint();
        } else if (key === ' ') {
          kitIdx = (kitIdx + 1) % kitOrder.length;
          curPrefs = normalizePrefs({ ...curPrefs, ...PRESETS[kitOrder[kitIdx]] });
          autoCycle = false;
          paint();
        }
      });
    } catch {}
  }

  process.once('SIGINT', cleanup);
  process.once('SIGTERM', cleanup);
  return 0;
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = {
  VERSION,
  BARS,
  BADGES,
  BADGE_POSITIONS,
  TPS_METERS,
  PALETTES,
  PALETTE_ALIASES,
  BAR_MODES,
  PRESETS,
  DEFAULT_PREFS,
  COLOR_THEMES,
  normalizePaletteId,
  resolvePrefsPath,
  parseJsonC,
  normalizePrefs,
  readPrefs,
  savePrefs,
  applyProjectOverride,
  encodeRecipeCode,
  decodeRecipeCode,
  applyBarTokens,
  inspectTtfCmap,
  extractCodexMcpCommand,
  mergeCodexToml,
  removeCodexAuroraFromToml,
  inspectCodexToml,
  resolvePaletteName,
  renderStatusline,
  sampleDemoTelemetry,
  runDemo,
  detectTerminal,
  hasNerdFontConflict,
  insertFontWithNerdOrder,
  quoteShellArg,
  runDoctor,
  toggleClient,
  main,
};
