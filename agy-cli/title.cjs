#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stripVTControlCharacters } = require('node:util');

const MAX_TITLE_WIDTH = 72;

const GRAPHEME_SEGMENTER =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('en', { granularity: 'grapheme' })
    : null;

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

function clean(value) {
  return stripVTControlCharacters(String(value ?? ''))
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

function unescapePbtxtBytes(raw) {
  if (!raw) return Buffer.alloc(0);
  const chunks = [];
  const singleMap = {
    a: 7,
    b: 8,
    f: 12,
    n: 10,
    r: 13,
    t: 9,
    v: 11,
    '"': 34,
    "'": 39,
    '\\': 92,
    '?': 63,
  };
  let plainStart = 0;
  const flushPlain = (end) => {
    if (end > plainStart) {
      chunks.push(Buffer.from(raw.slice(plainStart, end), 'utf8'));
    }
  };

  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] !== '\\' || i + 1 >= raw.length) continue;
    flushPlain(i);
    const next = raw[i + 1];
    if (next >= '0' && next <= '7') {
      const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)[0];
      chunks.push(Buffer.from([parseInt(oct, 8) & 0xff]));
      i += oct.length;
    } else if (next === 'x' && i + 2 < raw.length) {
      const hex = raw.slice(i + 2, i + 4).match(/^[0-9a-fA-F]{1,2}/)?.[0];
      if (hex) {
        chunks.push(Buffer.from([parseInt(hex, 16) & 0xff]));
        i += 1 + hex.length;
      } else {
        chunks.push(Buffer.from('x', 'utf8'));
        i += 1;
      }
    } else if (next === 'u' && i + 5 < raw.length && /^[0-9a-fA-F]{4}$/.test(raw.slice(i + 2, i + 6))) {
      const cp = parseInt(raw.slice(i + 2, i + 6), 16);
      if (
        cp >= 0xd800 &&
        cp <= 0xdbff &&
        i + 11 < raw.length &&
        raw[i + 6] === '\\' &&
        raw[i + 7] === 'u' &&
        /^[0-9a-fA-F]{4}$/.test(raw.slice(i + 8, i + 12))
      ) {
        const low = parseInt(raw.slice(i + 8, i + 12), 16);
        if (low >= 0xdc00 && low <= 0xdfff) {
          const fullCp = 0x10000 + ((cp - 0xd800) << 10) + (low - 0xdc00);
          chunks.push(Buffer.from(String.fromCodePoint(fullCp), 'utf8'));
          i += 11;
          plainStart = i + 1;
          continue;
        }
      }
      chunks.push(Buffer.from(String.fromCodePoint(cp), 'utf8'));
      i += 5;
    } else if (next === 'U' && i + 9 < raw.length && /^[0-9a-fA-F]{8}$/.test(raw.slice(i + 2, i + 10))) {
      const cp = parseInt(raw.slice(i + 2, i + 10), 16);
      if (cp <= 0x10ffff) {
        chunks.push(Buffer.from(String.fromCodePoint(cp), 'utf8'));
      }
      i += 9;
    } else if (singleMap[next] !== undefined) {
      chunks.push(Buffer.from([singleMap[next]]));
      i += 1;
    } else {
      const cp = raw.codePointAt(i + 1);
      chunks.push(Buffer.from(String.fromCodePoint(cp), 'utf8'));
      i += cp > 0xffff ? 2 : 1;
    }
    plainStart = i + 1;
  }
  flushPlain(raw.length);
  return Buffer.concat(chunks);
}

function unescapePbtxtString(raw) {
  if (!raw) return '';
  return unescapePbtxtBytes(raw).toString('utf8');
}

function extractPbtxtTitle(raw) {
  if (!raw) return '';
  const fieldRe = /(?:^|[\s{;,])title\s*:\s*/g;
  let match;
  while ((match = fieldRe.exec(raw)) !== null) {
    let pos = match.index + match[0].length;
    const byteChunks = [];
    let foundLiteral = false;
    while (pos < raw.length) {
      while (pos < raw.length) {
        const ch = raw[pos];
        if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
          pos += 1;
        } else if (ch === '#') {
          const nl = raw.indexOf('\n', pos);
          pos = nl === -1 ? raw.length : nl + 1;
        } else {
          break;
        }
      }
      if (pos >= raw.length) break;
      const quote = raw[pos];
      if (quote !== '"' && quote !== "'") break;
      pos += 1;
      const start = pos;
      let closed = false;
      while (pos < raw.length) {
        const ch = raw[pos];
        if (ch === '\\' && pos + 1 < raw.length) {
          pos += 2;
          continue;
        }
        if (ch === quote) {
          closed = true;
          break;
        }
        pos += 1;
      }
      if (!closed) break;
      foundLiteral = true;
      byteChunks.push(unescapePbtxtBytes(raw.slice(start, pos)));
      pos += 1;
    }
    if (foundLiteral) {
      const title = clean(Buffer.concat(byteChunks).toString('utf8'));
      if (title) return title;
    }
  }
  return '';
}

function readAnnotationTitle(appDataDirs, cid) {
  if (!cid) return '';
  for (const dir of appDataDirs) {
    try {
      const raw = fs.readFileSync(path.join(dir, 'annotations', `${cid}.pbtxt`), 'utf8');
      const title = extractPbtxtTitle(raw);
      if (title) return title;
    } catch {}
  }
  return '';
}

function readSummaryTitle(appDataDirs, cid) {
  if (!cid) return { title: '', preview: '' };
  const DatabaseSync = getDatabaseSync();
  if (!DatabaseSync) return { title: '', preview: '' };
  let fallbackPreview = '';
  for (const dir of appDataDirs) {
    const dbPath = path.join(dir, 'conversation_summaries.db');
    if (!tryStat(dbPath)) continue;
    let db = null;
    try {
      db = new DatabaseSync(dbPath, { readOnly: true, timeout: 50 });
      const row = db
        .prepare('SELECT title, preview FROM conversation_summaries WHERE conversation_id = ? LIMIT 1')
        .get(cid);
      if (row) {
        const title = clean(row.title);
        if (title) return { title, preview: '' };
        if (!fallbackPreview && row.preview) {
          fallbackPreview = clean(String(row.preview).replace(/^[❯›>]+\s*/, ''));
        }
      }
    } catch {} finally {
      if (db) {
        try {
          db.close();
        } catch {}
      }
    }
  }
  return { title: '', preview: fallbackPreview };
}

function extractPromptPreview(content) {
  if (!content) return '';
  let text = String(content);
  const reqMatch = text.match(/<USER_REQUEST>\s*([\s\S]*?)(?:<\/USER_REQUEST>|$)/i);
  if (reqMatch) text = reqMatch[1];
  text = text.replace(/<(?:ADDITIONAL_METADATA|USER_SETTINGS_CHANGE)>[\s\S]*/i, '');
  return clean(text.replace(/^[❯›>]+\s*/, ''));
}

function readTranscriptTitle(state, appDataDirs, cid) {
  const candidates = [];
  const add = (p) => {
    if (!p) return;
    const resolved = path.resolve(p);
    if (!candidates.some((x) => x.toLowerCase() === resolved.toLowerCase())) candidates.push(resolved);
  };
  if (cid) {
    for (const dir of appDataDirs) {
      add(path.join(dir, 'brain', cid, '.system_generated', 'logs', 'transcript.jsonl'));
    }
  }
  if (typeof state?.transcript_path === 'string' && state.transcript_path.trim()) {
    add(state.transcript_path.trim());
  }
  const INITIAL_READ_BYTES = 16384;
  const MAX_READ_BYTES = 131072;
  for (const filePath of candidates) {
    let fd = null;
    try {
      fd = fs.openSync(filePath, 'r');
      const chunks = [];
      let totalRead = 0;
      let nextChunkSize = INITIAL_READ_BYTES;
      while (totalRead < MAX_READ_BYTES) {
        const toRead = Math.min(nextChunkSize, MAX_READ_BYTES - totalRead);
        const buf = Buffer.allocUnsafe(toRead);
        const bytesRead = fs.readSync(fd, buf, 0, toRead, totalRead);
        if (bytesRead <= 0) break;
        const slice = buf.subarray(0, bytesRead);
        chunks.push(slice);
        totalRead += bytesRead;
        if (slice.includes(0x0a) || bytesRead < toRead) break;
        nextChunkSize = Math.min(nextChunkSize * 2, MAX_READ_BYTES - totalRead);
      }
      if (totalRead <= 0) continue;
      const content = (chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, totalRead)).toString('utf8');
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < Math.min(lines.length, 10); i++) {
        const line = lines[i];
        if (!line) continue;
        try {
          const item = JSON.parse(line);
          if (item?.type === 'USER_INPUT' && item?.content) {
            const preview = extractPromptPreview(item.content);
            if (preview) return preview;
          }
        } catch {}
      }
    } catch {} finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {}
      }
    }
  }
  return '';
}

function resolveSessionName(state) {
  const direct = clean(state?.conversation_title || state?.session_name || state?.title || '');
  if (direct) return direct;
  const cid = safeConversationId(state);
  const dirs = resolveAppDataDirs(state);
  const annotated = readAnnotationTitle(dirs, cid);
  if (annotated) return annotated;
  const summary = readSummaryTitle(dirs, cid);
  if (summary.title) return summary.title;
  if (summary.preview) return summary.preview;
  return readTranscriptTitle(state, dirs, cid);
}

function resolveProjectName(state) {
  const rawDir = clean(
    state?.workspace?.project_dir ||
    state?.workspace?.current_dir ||
    state?.cwd ||
    ''
  );
  if (!rawDir) return '';
  const trimmed = rawDir.replace(/[\\/]+$/, '');
  if (!trimmed) return rawDir;
  const base = path.basename(trimmed);
  return clean(base || trimmed);
}

function stateGlyph(state) {
  if (state?.tool_confirmation_pending) return '⏸';
  switch (String(state?.agent_state || '').toLowerCase()) {
    case 'working':
    case 'tool_use':
    case 'initializing':
      return '●';
    case 'reviewing':
    case 'authenticating':
      return '⏸';
    case 'error':
      return '✕';
    default:
      return '';
  }
}

function formatTitle(state) {
  const safeState = state && typeof state === 'object' ? state : {};
  const glyph = stateGlyph(safeState);
  const project = resolveProjectName(safeState);
  const session = resolveSessionName(safeState);

  const parts = [];
  if (project) parts.push(project);
  if (session && session.toLowerCase() !== project.toLowerCase()) {
    parts.push(truncateDisplay(session, 52));
  }
  const body = parts.length > 0 ? parts.join(' · ') : 'agy';
  const full = glyph ? `${glyph} ${body}` : body;
  return truncateDisplay(full, MAX_TITLE_WIDTH);
}

function readStdin() {
  return fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, '').trim();
}

if (require.main === module) {
  try {
    const raw = readStdin();
    const state = raw ? JSON.parse(raw) : {};
    process.stdout.write(formatTitle(state));
  } catch {
    process.stdout.write('agy');
  }
}

module.exports = {
  formatTitle,
  resolveSessionName,
  resolveProjectName,
  stateGlyph,
  unescapePbtxtString,
  extractPbtxtTitle,
  readAnnotationTitle,
  readTranscriptTitle,
  charWidth,
  displayWidth,
  truncateDisplay,
  readStdin,
};
