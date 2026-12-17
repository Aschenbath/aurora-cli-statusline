#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stripVTControlCharacters } = require('node:util');

const MAX_TITLE_WIDTH = 72;

function clean(value) {
  return stripVTControlCharacters(String(value ?? ''))
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

function truncateDisplay(text, maxWidth) {
  if (maxWidth <= 0) return '';
  let total = 0;
  for (const ch of text) total += charWidth(ch);
  if (total <= maxWidth) return text;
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

function unescapePbtxtString(raw) {
  const bytes = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next >= '0' && next <= '7') {
        const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)[0];
        bytes.push(parseInt(oct, 8) & 0xff);
        i += oct.length;
      } else if (next === 'x' && i + 3 < raw.length) {
        const hex = raw.slice(i + 2, i + 4).match(/^[0-9a-fA-F]{1,2}/)?.[0];
        if (hex) {
          bytes.push(parseInt(hex, 16) & 0xff);
          i += 1 + hex.length;
        } else {
          bytes.push(next.charCodeAt(0));
          i += 1;
        }
      } else {
        const map = { n: 10, r: 13, t: 9, '"': 34, "'": 39, '\\': 92 };
        if (map[next] !== undefined) bytes.push(map[next]);
        else bytes.push(...Buffer.from(next, 'utf8'));
        i += 1;
      }
    } else {
      bytes.push(...Buffer.from(raw[i], 'utf8'));
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

function readAnnotationTitle(appDataDirs, cid) {
  if (!cid) return '';
  for (const dir of appDataDirs) {
    try {
      const raw = fs.readFileSync(path.join(dir, 'annotations', `${cid}.pbtxt`), 'utf8');
      const match = raw.match(/(?:^|\s)title\s*:\s*"((?:[^"\\]|\\.)*)"/);
      if (match) {
        const title = clean(unescapePbtxtString(match[1]));
        if (title) return title;
      }
    } catch {}
  }
  return '';
}

function readSummaryTitle(appDataDirs, cid) {
  if (!cid) return { title: '', preview: '' };
  let DatabaseSync;
  try {
    ({ DatabaseSync } = require('node:sqlite'));
  } catch {
    return { title: '', preview: '' };
  }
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
  for (const filePath of candidates) {
    let fd = null;
    try {
      fd = fs.openSync(filePath, 'r');
      const buf = Buffer.allocUnsafe(16384);
      const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
      if (bytesRead <= 0) continue;
      const lines = buf.toString('utf8', 0, bytesRead).split(/\r?\n/);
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
  const glyph = stateGlyph(state);
  const project = resolveProjectName(state);
  const session = resolveSessionName(state);

  const parts = [];
  if (project) parts.push(project);
  if (session && session.toLowerCase() !== project.toLowerCase()) {
    parts.push(truncateDisplay(session, 52));
  }
  const body = parts.length > 0 ? parts.join(' · ') : 'agy';
  const full = glyph ? `${glyph} ${body}` : body;
  return truncateDisplay(full, MAX_TITLE_WIDTH);
}

if (require.main === module) {
  try {
    const raw = fs.readFileSync(0, 'utf8').trim();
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
};
