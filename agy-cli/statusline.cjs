#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stripVTControlCharacters } = require('node:util');

const RESET = '\x1b[0m';
const MIN_BAR_WIDTH = 8;
const SHORT_MODEL_BAR = 20;
const SEP_TEXT = ' • ';
const CACHE_VERSION = 1;
const CACHE_MAX_ENTRIES = 30;

// Aurora pastel palette matching Claude Code CLI aurora-statusline
const PALETTE = {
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
  barEmpty: [76, 82, 106],
  ecgIdle: [92, 99, 126],
  barTip: [255, 242, 252],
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
};

const PREFS_PATH = path.join(os.homedir(), '.claude', 'plugins', 'local', 'aurora-statusline', 'prefs.json');
const BAR_ORDER = [
  'pcb', 'dna', 'ecg', 'quantum', 'solenoid', 'vernier',
  'eye', 'fiber', 'tape', 'polymer', 'axon', 'chirp', 'vortex', 'gears', 'feynman', 'warp',
];
const BADGE_SET = ['atom', 'planet', 'cradle', 'radar', 'benzene', 'isotope', 'helix', 'prism', 'pulsar', 'pendulum', 'magnet', 'crystal', 'off'];
const TPS_SET = ['ecg', 'fft', 'gyro', 'cradle', 'osc', 'gauge', 'binary', 'off'];
const CYCLE_TRIGGER_PCT = 95;
const CYCLE_RESET_PCT = 80;
const DEFAULT_PREFS = { bar: 'pcb', badge: 'atom', badgePos: 'mid', tpsMeter: 'ecg', pixel: false, lowRed: true, cycle: false, doppler: false, phaseShift: false };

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

function loadSciencePrefs() {
  try {
    const raw = JSON.parse(fs.readFileSync(PREFS_PATH, 'utf8').replace(/^\uFEFF/, ''));
    const prefs = { ...DEFAULT_PREFS };
    if (raw && typeof raw === 'object') {
      if (BAR_ORDER.includes(raw.bar)) prefs.bar = raw.bar;
      if (BADGE_SET.includes(raw.badge)) prefs.badge = raw.badge;
      if (['mid', 'left', 'right', 'footer'].includes(raw.badgePos)) prefs.badgePos = raw.badgePos;
      if (TPS_SET.includes(raw.tpsMeter)) prefs.tpsMeter = raw.tpsMeter;
      if (typeof raw.pixel === 'boolean') prefs.pixel = raw.pixel;
      if (typeof raw.lowRed === 'boolean') prefs.lowRed = raw.lowRed;
      if (typeof raw.cycle === 'boolean') prefs.cycle = raw.cycle;
      if (typeof raw.doppler === 'boolean') prefs.doppler = raw.doppler;
      if (typeof raw.phaseShift === 'boolean') prefs.phaseShift = raw.phaseShift;
    }
    return prefs;
  } catch {
    return DEFAULT_PREFS;
  }
}

function maybeCycleBar(prefs, state, ctxPct) {
  if (!prefs.cycle || ctxPct === null || ctxPct === undefined || !Number.isFinite(Number(ctxPct))) {
    return prefs;
  }
  const pct = Number(ctxPct);
  const dirs = resolveAppDataDirs(state);
  const statePath = path.join(dirs[0] || path.join(os.homedir(), '.gemini', 'antigravity-cli'), 'cache', 'statusline-cycle-state.json');
  const cid = safeConversationId(state) || '__default__';
  const map = readJsonSafe(statePath) || {};
  const armed = map[cid] !== false;
  if (pct >= CYCLE_TRIGGER_PCT && armed) {
    const idx = BAR_ORDER.indexOf(prefs.bar);
    const nextPrefs = { ...prefs, bar: BAR_ORDER[(idx + 1) % BAR_ORDER.length] };
    writeJsonAtomic(PREFS_PATH, nextPrefs);
    map[cid] = false;
    writeJsonAtomic(statePath, map);
    return nextPrefs;
  }
  if (pct <= CYCLE_RESET_PCT && !armed) {
    map[cid] = true;
    writeJsonAtomic(statePath, map);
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

function badgeColor(style) {
  if (style === 'planet' || style === 'prism') return PALETTE.effortFg;
  if (style === 'cradle' || style === 'pendulum') return PALETTE.yellow;
  if (style === 'radar' || style === 'helix') return PALETTE.green;
  if (style === 'benzene' || style === 'magnet') return PALETTE.orange;
  if (style === 'isotope' || style === 'pulsar') return PALETTE.coral;
  if (style === 'crystal') return PALETTE.blue;
  return PALETTE.teal;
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

function buildTpsMeterSpan(style, isActive, tpsVal, phase, activeRgb, pixel = false) {
  if (style === 'off') return null;
  const speed = isActive ? 0.35 + Math.min(1.45, ((tpsVal || 20) / 120) * 1.45) : 0;
  const f16 = ((Math.floor(phase * (4.0 + speed * 4.5)) % 16) + 16) % 16;
  if (style === 'ecg') {
    if (!isActive) {
      return { span: { text: pxStr(pixel, 0xe950).repeat(4), rgb: PALETTE.ecgIdle, sheen: 0.22 }, width: 4 };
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
      span: { text, rgb: isActive ? activeRgb : PALETTE.ecgIdle, sheen: isActive ? 0.78 : 0.22 },
      width: 4,
    };
  }
  if (style === 'gyro') {
    return {
      span: {
        text: pxStr(pixel, 0xea00 + (isActive ? f16 : 0)),
        rgb: isActive ? activeRgb : PALETTE.ecgIdle,
        sheen: isActive ? 0.78 : 0.22,
      },
      width: 1,
    };
  }
  if (style === 'osc') {
    if (!isActive) {
      return { span: { text: pxStr(pixel, 0xe950).repeat(4), rgb: PALETTE.ecgIdle, sheen: 0.22 }, width: 4 };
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
        rgb: isActive ? activeRgb : PALETTE.ecgIdle,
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
        rgb: isActive ? activeRgb : PALETTE.ecgIdle,
        sheen: isActive ? 0.78 : 0.22,
      },
      width: 2,
    };
  }
  const cf = isActive ? f16 : 0;
  return {
    span: {
      text: pxStr(pixel, 0xea50 + cf, 0xea60 + cf),
      rgb: isActive ? activeRgb : PALETTE.ecgIdle,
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

function writeJsonAtomic(filePath, obj) {
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(tmpPath, JSON.stringify(obj), 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    try {
      fs.unlinkSync(tmpPath);
    } catch {}
  }
}

// Minimal protobuf reader for agy gen_metadata
function pbGet(buf, field) {
  let i = 0;
  const len = buf.length;
  const vi = () => {
    let x = 0;
    let m = 1;
    let c;
    do {
      if (i >= len) return x;
      c = buf[i++];
      x += (c & 0x7f) * m;
      m *= 128;
    } while (c & 0x80 && i < len && m < 1e16);
    return x;
  };
  while (i < len) {
    const key = vi();
    const k = Math.floor(key / 8);
    const wt = key % 8;
    if (k === 0) return undefined;
    let v;
    if (wt === 0) {
      v = vi();
    } else if (wt === 2) {
      const n = vi();
      if (n < 0 || i + n > len) return undefined;
      v = buf.subarray(i, i + n);
      i += n;
    } else if (wt === 1) {
      i += 8;
    } else if (wt === 5) {
      i += 4;
    } else {
      return undefined;
    }
    if (k === field && v !== undefined) return v;
  }
  return undefined;
}

const pbDur = (b) => (Buffer.isBuffer(b) ? (pbGet(b, 1) || 0) + (pbGet(b, 2) || 0) / 1e9 : 0);
const pbStr = (b, max = 80) => (Buffer.isBuffer(b) ? b.toString('utf8').slice(0, max) : '');

function parseDbStats(dbPath) {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = require('node:sqlite'));
  } catch {
    return null;
  }

  let db = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: 150 });
    const seen = new Set();
    let cumTokens = 0;
    let calls = 0;
    let totalOut = 0;
    let totalDur = 0;
    let lastTps = null;
    let lastSpeedTps = null;
    let lastCachePct = null;
    let lastContextUsed = null;

    for (const r of db.prepare('SELECT data FROM gen_metadata ORDER BY rowid').iterate()) {
      if (!r?.data) continue;
      const g = Buffer.isBuffer(r.data) ? r.data : Buffer.from(r.data);
      const exec = pbGet(g, 4);
      const cm = pbGet(g, 1);
      if (!Buffer.isBuffer(cm)) continue;
      const u = pbGet(cm, 4);
      if (!Buffer.isBuffer(u)) continue;

      const inp = pbGet(u, 2) || 0;
      const cw = pbGet(u, 4) || 0;
      const cr = pbGet(u, 5) || 0;
      const out = Math.max(pbGet(u, 3) || 0, (pbGet(u, 9) || 0) + (pbGet(u, 10) || 0));
      if (!inp && !cr && !cw && !out) continue;

      const rid = pbStr(pbGet(u, 11), 80);
      const eid = pbStr(exec, 80);
      const dedupKey = rid || `${eid}:${inp}:${cr}:${out}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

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

    const avgTps = totalDur > 0 ? totalOut / totalDur : null;
    return {
      calls,
      cumTokens,
      lastTps: lastSpeedTps ?? lastTps,
      avgTps,
      cachePct: lastCachePct,
      lastContextUsed,
    };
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

  const stats = parseDbStats(dbPath);
  if (stats) {
    cache[cid] = { fp, ts: Date.now(), stats };
    const entries = Object.entries(cache)
      .sort((a, b) => (b[1]?.ts || 0) - (a[1]?.ts || 0))
      .slice(0, CACHE_MAX_ENTRIES);
    writeJsonAtomic(cachePath, Object.fromEntries(entries));
    return stats;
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

function buildHeadSpans(head) {
  const match = head.match(WEAK_MODEL_SUFFIX_RE);
  if (match && match.index > 0) {
    return [
      { text: head.slice(0, match.index), rgb: PALETTE.model, sheen: 0.72, bold: true },
      { text: head.slice(match.index), rgb: PALETTE.modelMuted, sheen: 0.45 },
    ];
  }
  return [{ text: head, rgb: PALETTE.model, sheen: 0.72, bold: true }];
}

function buildTailSpans(tail) {
  const bracketRe = /(\s*\[[^\]]+\])$/;
  const match = tail.match(bracketRe);
  if (match && match.index > 0) {
    return [
      { text: tail.slice(0, match.index), rgb: PALETTE.modelSub, sheen: 0.58 },
      { text: tail.slice(match.index), rgb: PALETTE.modelTag, sheen: 0.36 },
    ];
  }
  return [{ text: tail, rgb: PALETTE.modelSub, sheen: 0.58 }];
}

function buildLine1Spans(head, effort, provider, midBadge = null) {
  const spans = [...buildHeadSpans(head)];
  if (effort) {
    spans.push(
      { text: ' ', rgb: PALETTE.dim, sheen: 0 },
      { text: effort, rgb: PALETTE.effortFg, sheen: 0.72, bold: true },
    );
  }
  if (provider) {
    if (midBadge) {
      spans.push(
        { text: ' ', rgb: PALETTE.dim, sheen: 0 },
        { text: midBadge.glyph, rgb: midBadge.rgb, sheen: 0.72 },
        { text: ' ', rgb: PALETTE.dim, sheen: 0 },
        ...buildTailSpans(provider),
      );
    } else {
      spans.push(
        { text: SEP_TEXT, rgb: PALETTE.rule, sheen: 0.3 },
        ...buildTailSpans(provider),
      );
    }
  } else if (midBadge) {
    spans.push(
      { text: ' ', rgb: PALETTE.dim, sheen: 0 },
      { text: midBadge.glyph, rgb: midBadge.rgb, sheen: 0.72 },
    );
  }
  return spans;
}

function buildRight1Spans(tokensText, mode) {
  if (mode === 'none') return { spans: [], width: 0 };
  if (mode === 'bare') {
    return {
      spans: [{ text: tokensText, rgb: PALETTE.blue, sheen: 0.74, bold: true }],
      width: displayWidth(tokensText),
    };
  }
  const suffix = mode === 'tok' ? ' tok' : ' tokens';
  return {
    spans: [
      { text: tokensText, rgb: PALETTE.blue, sheen: 0.74, bold: true },
      { text: suffix, rgb: PALETTE.dim, sheen: 0.34 },
    ],
    width: displayWidth(`${tokensText}${suffix}`),
  };
}

function planLine1(modelHead, effort, provider, tokensText, rowWidth, minGap, midBadge = null) {
  const prov = provider || '';
  const sepW = midBadge ? displayWidth(midBadge.glyph) + 2 : displayWidth(SEP_TEXT);
  const soloBadgeW = midBadge ? displayWidth(midBadge.glyph) + 1 : 0;
  const effGapW = effort ? 1 + displayWidth(effort) : 0;
  const fullHeW = displayWidth(modelHead) + effGapW;
  const stripped = stripWeakModelSuffix(modelHead);
  const strippedHeW = displayWidth(stripped) + effGapW;

  const fullR1 = buildRight1Spans(tokensText, 'full');
  const availFull = rowWidth - minGap - fullR1.width;

  if (prov && fullHeW + sepW + displayWidth(prov) <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effort, prov, midBadge);
    return { left1Spans, left1W: fullHeW + sepW + displayWidth(prov), right1Spans: fullR1.spans, right1W: fullR1.width };
  }
  if (prov) {
    const availProv = availFull - fullHeW - sepW;
    if (availProv >= 8) {
      const shownProv = truncateDisplay(prov, availProv);
      const left1Spans = buildLine1Spans(modelHead, effort, shownProv, midBadge);
      return { left1Spans, left1W: fullHeW + sepW + displayWidth(shownProv), right1Spans: fullR1.spans, right1W: fullR1.width };
    }
  }
  if (midBadge && fullHeW + soloBadgeW <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effort, '', midBadge);
    return { left1Spans, left1W: fullHeW + soloBadgeW, right1Spans: fullR1.spans, right1W: fullR1.width };
  }
  if (fullHeW <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effort, '');
    return { left1Spans, left1W: fullHeW, right1Spans: fullR1.spans, right1W: fullR1.width };
  }
  if (stripped !== modelHead && strippedHeW <= availFull) {
    const left1Spans = buildLine1Spans(stripped, effort, '');
    return { left1Spans, left1W: strippedHeW, right1Spans: fullR1.spans, right1W: fullR1.width };
  }

  for (const mode of ['tok', 'bare']) {
    const r1 = buildRight1Spans(tokensText, mode);
    if (strippedHeW <= rowWidth - minGap - r1.width) {
      const left1Spans = buildLine1Spans(stripped, effort, '');
      return { left1Spans, left1W: strippedHeW, right1Spans: r1.spans, right1W: r1.width };
    }
  }

  const bareR1 = buildRight1Spans(tokensText, 'bare');
  const availBare = rowWidth - minGap - bareR1.width;
  if (availBare >= 4 + effGapW) {
    const shownHead = truncateDisplay(stripped, availBare - effGapW);
    const left1Spans = buildLine1Spans(shownHead, effort, '');
    return { left1Spans, left1W: displayWidth(shownHead) + effGapW, right1Spans: bareR1.spans, right1W: bareR1.width };
  }

  const shownHead = truncateDisplay(stripped, Math.max(4, rowWidth - effGapW));
  const left1Spans = buildLine1Spans(shownHead, effort, '');
  const left1W = left1Spans.reduce((sum, s) => sum + displayWidth(s.text), 0);
  return { left1Spans, left1W, right1Spans: [], right1W: 0 };
}

function tpsColor(tpsVal) {
  const num = Number(tpsVal);
  if (!Number.isFinite(num)) return PALETTE.coral;
  if (num >= 45) return PALETTE.teal;
  if (num >= 15) return PALETTE.gold;
  return PALETTE.coral;
}

function dopplerBarStops(percent) {
  const p = Number(percent) || 0;
  if (p < 35) return [[120, 165, 255], [148, 226, 255], [160, 140, 255], [137, 180, 250]];
  if (p < 65) return [[148, 226, 213], [166, 227, 161], [249, 226, 155], [148, 226, 213]];
  if (p < 80) return [[249, 210, 149], [250, 179, 135], [245, 155, 130], [249, 210, 149]];
  return PALETTE.dangerStops;
}

function buildBarSpans(percent, width, phase, style = 'pcb', lowRed = true, doppler = false, phaseShift = false, pixel = false) {
  const numPct = percent !== null && percent !== undefined ? Number(percent) : 0;
  const effStyle = phaseShift ? (numPct < 40 ? 'warp' : (numPct < 75 ? 'eye' : 'chirp')) : style;
  let filled = width;
  if (percent !== null && percent !== undefined) {
    const clamped = Math.max(0, Math.min(100, numPct));
    const remaining = 100 - clamped;
    filled = Math.round((remaining / 100) * width);
    if (remaining > 0 && filled === 0) filled = 1;
    if (remaining < 100 && filled === width && width > 1) filled = width - 1;
  }
  filled = Math.max(0, Math.min(width, filled));

  const isCritical = lowRed && percent !== null && percent !== undefined && numPct >= 80;
  const stops = doppler ? dopplerBarStops(numPct) : (isCritical ? PALETTE.dangerStops : (effStyle === 'ecg' ? PALETTE.ecgBarStops : PALETTE.barStops));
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
      col = lerpRgb(col, PALETTE.barTip, wave * 0.5);
    }
    if (isCritical) col = scaleRgb(col, dangerBreath);
    if (isTip) {
      spans.push({ text: glyph, rgb: lerpRgb(col, PALETTE.barTip, effStyle === 'vernier' || effStyle === 'feynman' ? 0.78 : pulse), sheen: 0.85 });
    } else {
      spans.push({ text: glyph, rgb: col, sheen: effStyle === 'pcb' ? 0.72 : 0.78 });
    }
  }
  if (filled < width) {
    let emptyChars = '';
    for (let i = filled; i < width; i += 1) {
      emptyChars += String.fromCodePoint(mapGlyphCp(pickCp(i, false, false), pixel));
    }
    spans.push({ text: emptyChars, rgb: PALETTE.barEmpty, sheen: 0.34 });
  }
  return spans;
}

function renderSheenAnsi(spans, row, blockWidth, phase, phaseOffset) {
  const cycle = (((phase * 0.42 + phaseOffset) % 1.45) + 1.45) % 1.45;
  const beamCenter = cycle - 0.22;
  const halfWidth = 0.22;
  const tint = gradientRgb(PALETTE.sheenTints, phase * 0.11 + row * 0.18);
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
      out.push(ch);
      col += w;
    }
  }

  if (lastKey || lastBold) out.push(RESET);
  return out.join('');
}

function render(state, options = {}) {
  const nowMs = options.nowMs ?? Date.now();
  const phase = nowMs / 1000;

  const rawCols = toNum(state?.terminal_width) ?? toNum(process.env.COLUMNS) ?? 100;
  const cols = Math.min(1000, Math.max(20, Math.floor(rawCols)));
  const indent = cols >= 36 ? '  ' : '';
  const rowWidth = Math.max(18, cols - indent.length - 2);
  const minGap = rowWidth < 36 ? 1 : 2;

  const { label: modelLabel, provider: modelProvider, effort } = modelInfo(state?.model);
  const convStats = options.convStats !== undefined ? options.convStats : readConvStats(state);

  const ctx = state?.context_window ?? {};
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

  const maxText = ctxLimit ? fmtTokens(ctxLimit) : '--';
  const pctText = ctxPct === null ? '--%' : `${Math.round(Math.max(0, Math.min(100, ctxPct)))}%`;
  const pctRgb = ctxPct !== null && ctxPct >= 80 ? PALETTE.coral : PALETTE.orange;

  const cachePct = convStats && convStats.calls > 0 && convStats.cachePct !== null
    ? convStats.cachePct
    : null;

  const prefs = maybeCycleBar(loadSciencePrefs(), state, ctxPct);
  const isBusy = Boolean(state?.is_working || state?.isWorking || state?.status === 'running' || state?.status === 'working');
  const tpsGap = cols < 80 ? ' ' : '  ';
  const shownLast = lastTpsText ?? avgTpsText ?? '--';
  const shownAvg = avgTpsText ?? lastTpsText ?? '--';
  const tpsNum = Number.isFinite(Number(shownLast)) && Number(shownLast) > 0 ? Number(shownLast) : 0;
  const meterRgb = hasTps ? tpsColor(shownLast) : PALETTE.teal;

  const buildRight2 = (mode) => {
    if (mode === 'none') return { spans: [], width: 0 };
    const meter = mode === 'full-ecg' ? buildTpsMeterSpan(prefs.tpsMeter, isBusy || hasTps, tpsNum, phase, meterRgb, prefs.pixel) : null;
    const meterPrefix = meter ? [meter.span, { text: ' ', rgb: PALETTE.dim, sheen: 0 }] : [];
    const meterW = meter ? meter.width + 1 : 0;
    if (hasTps) {
      if (mode === 'no-avg') {
        return {
          spans: [
            { text: shownLast, rgb: tpsColor(shownLast), sheen: 0.78, bold: true },
            { text: ' tps', rgb: PALETTE.dim, sheen: 0.32 },
          ],
          width: displayWidth(`${shownLast} tps`),
        };
      }
      return {
        spans: [
          ...meterPrefix,
          { text: shownLast, rgb: tpsColor(shownLast), sheen: 0.78, bold: true },
          { text: ` tps${tpsGap}avg `, rgb: PALETTE.dim, sheen: 0.32 },
          { text: shownAvg, rgb: PALETTE.yellow, sheen: 0.72 },
        ],
        width: meterW + displayWidth(`${shownLast} tps${tpsGap}avg ${shownAvg}`),
      };
    }
    return {
      spans: [...meterPrefix, { text: 'ready', rgb: PALETTE.dim, sheen: 0.55 }],
      width: meterW + displayWidth('ready'),
    };
  };

  const badgeGlyph = prefs.badge !== 'off' ? buildBadgeGlyph(prefs.badge, phase, prefs.pixel) : '';
  const badgeW = badgeGlyph ? displayWidth(badgeGlyph) : 0;
  const badgeRgb = isBusy ? badgeColor(prefs.badge) : lerpRgb(badgeColor(prefs.badge), PALETTE.dim, 0.28);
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
    Math.max(20, rowWidth - leftBadgeReserve - rightBadgeReserve),
    minGap,
    useMidBadge ? { glyph: badgeGlyph, rgb: badgeRgb } : null,
  );
  const left1Spans = useLeftBadge
    ? [{ text: badgeGlyph, rgb: badgeRgb, sheen: 0.72 }, { text: ' ', rgb: PALETTE.dim, sheen: 0 }, ...planned1.left1Spans]
    : planned1.left1Spans;
  const left1W = planned1.left1W + leftBadgeReserve;
  const right1Spans = useRightBadge && planned1.right1Spans.length > 0
    ? [{ text: badgeGlyph, rgb: badgeRgb, sheen: 0.72 }, { text: ' · ', rgb: PALETTE.rule, sheen: 0.28 }, ...planned1.right1Spans]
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
    left2Spans.push({ text: maxText, rgb: PALETTE.teal, sheen: 0.74, bold: true });
    if (chosen.showContext) {
      left2Spans.push({ text: ' Context', rgb: PALETTE.dim, sheen: 0.32 });
    }
    left2Spans.push({ text: ' ', rgb: PALETTE.dim, sheen: 0 });
  }
  if (chosen.hasBar && barWidth > 0) {
    left2Spans.push(...buildBarSpans(ctxPct, barWidth, phase, prefs.bar, prefs.lowRed, prefs.doppler, prefs.phaseShift, prefs.pixel));
    left2Spans.push({ text: ' ', rgb: PALETTE.dim, sheen: 0 });
  }
  left2Spans.push({ text: pctText, rgb: pctRgb, sheen: 0.74, bold: true });
  if (chosen.showCache && cachePct !== null) {
    left2Spans.push(
      { text: ' · ', rgb: PALETTE.rule, sheen: 0.3 },
      { text: 'cache ', rgb: PALETTE.dim, sheen: 0.32 },
      {
        text: `${cachePct}%`,
        rgb: cachePct >= 50 ? PALETTE.green : PALETTE.modelSub,
        sheen: 0.74,
      },
    );
  }

  const left2W = ctxFixed + barWidth;
  const leftSheenW = Math.max(left1W, left2W);
  const rightMaxW = Math.max(right1W, right2.width);

  const line1 = right1Spans.length > 0
    ? indent +
      renderSheenAnsi(left1Spans, 0, leftSheenW, phase, 0) +
      ' '.repeat(Math.max(minGap, rowWidth - left1W - right1W)) +
      renderSheenAnsi(right1Spans, 0, rightMaxW, phase, 0.38)
    : indent + renderSheenAnsi(left1Spans, 0, leftSheenW, phase, 0);

  const line2 = right2.spans.length > 0
    ? indent +
      renderSheenAnsi(left2Spans, 1, leftSheenW, phase, 0) +
      ' '.repeat(Math.max(minGap, rowWidth - left2W - right2.width)) +
      renderSheenAnsi(right2.spans, 1, rightMaxW, phase, 0.38)
    : indent + renderSheenAnsi(left2Spans, 1, leftSheenW, phase, 0);

  return `${line1}\n${line2}`;
}

if (require.main === module) {
  try {
    const raw = fs.readFileSync(0, 'utf8').trim();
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
  fmtTokens,
  fmtTps,
  modelInfo,
};
