import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { stripVTControlCharacters } from 'node:util';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const STATUSLINE_PATH = path.join(REPO_ROOT, 'agy-cli', 'statusline.cjs');
const TITLE_PATH = path.join(REPO_ROOT, 'agy-cli', 'title.cjs');

const require = createRequire(import.meta.url);
const agyStatus = require(STATUSLINE_PATH);
const agyTitle = require(TITLE_PATH);

function encodeVarint(val) {
  let n = BigInt(val);
  if (n < 0n) {
    n = (1n << 64n) + n;
  }
  const bytes = [];
  do {
    let b = Number(n & 0x7fn);
    n >>= 7n;
    if (n > 0n) b |= 0x80;
    bytes.push(b);
  } while (n > 0n);
  return Buffer.from(bytes);
}

function encodeTag(fieldNum, wireType) {
  return encodeVarint((BigInt(fieldNum) << 3n) | BigInt(wireType));
}

function encodeLenField(fieldNum, buf) {
  return Buffer.concat([encodeTag(fieldNum, 2), encodeVarint(buf.length), buf]);
}

function encodeVarintField(fieldNum, val) {
  return Buffer.concat([encodeTag(fieldNum, 0), encodeVarint(val)]);
}

function withTempPrefs(prefsObj, fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-agy-test-'));
  const prefsPath = path.join(tmpDir, 'prefs.json');
  fs.writeFileSync(prefsPath, JSON.stringify(prefsObj), 'utf8');
  const prev = process.env.AURORA_PREFS_PATH;
  process.env.AURORA_PREFS_PATH = prefsPath;
  try {
    return fn(tmpDir, prefsPath);
  } finally {
    if (prev === undefined) delete process.env.AURORA_PREFS_PATH;
    else process.env.AURORA_PREFS_PATH = prev;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test('agent_state idle flattens TPS meter even with historical TPS; busy animates it', () => {
  withTempPrefs({ bar: 'pcb', badge: 'atom', tpsMeter: 'ecg', pixel: false, palette: 'aurora' }, () => {
    const convStats = {
      calls: 4,
      cumTokens: 120000,
      lastTps: 68.5,
      avgTps: 52.0,
      cachePct: 80,
      lastContextUsed: 40000,
    };
    const baseState = {
      terminal_width: 110,
      model: { display_name: 'gemini-3-pro • Google', effort: 'high' },
      context_window: { context_window_size: 200000, used_tokens: 40000 },
    };

    // Idle state: ECG flatline (\uE950 repeated 4x)
    const idleOut = agyStatus.render({ ...baseState, agent_state: 'idle' }, { nowMs: 12345, convStats });
    const idlePlain = stripVTControlCharacters(idleOut);
    assert.ok(idlePlain.includes('\ue950\ue950\ue950\ue950'), `Expected idle flatline ECG, got: ${JSON.stringify(idlePlain)}`);

    // Busy states aligned with title.cjs: working / tool_use / initializing
    for (const busyState of ['working', 'tool_use', 'initializing']) {
      const busyOut = agyStatus.render({ ...baseState, agent_state: busyState }, { nowMs: 12345, convStats });
      const busyPlain = stripVTControlCharacters(busyOut);
      assert.ok(!busyPlain.includes('\ue950\ue950\ue950\ue950'), `Expected active ECG for agent_state=${busyState}`);
      assert.match(busyPlain, /[\ue940-\ue94f]{4}/, `Expected active ECG wave glyphs for agent_state=${busyState}`);
    }
  });
});

test('stdin with UTF-8 BOM works cleanly in both statusline.cjs and title.cjs', () => {
  withTempPrefs({ bar: 'pcb', palette: 'aurora' }, (_tmpDir, prefsPath) => {
    const payload = JSON.stringify({
      terminal_width: 100,
      agent_state: 'working',
      cwd: '/workspace/aurora-demo',
      conversation_title: '🚀 BOM Title Test',
      model: { display_name: 'gemini-3-pro' },
      context_window: { context_window_size: 200000, used_tokens: 25000 },
    });
    const bomInput = `\uFEFF${payload}`;
    const env = { ...process.env, AURORA_PREFS_PATH: prefsPath };

    const stRes = spawnSync(process.execPath, ['--no-warnings', STATUSLINE_PATH], {
      input: bomInput,
      encoding: 'utf8',
      env,
    });
    assert.equal(stRes.status, 0, stRes.stderr);
    const stPlain = stripVTControlCharacters(stRes.stdout);
    assert.ok(stPlain.includes('gemini-3-pro'), `Expected model in statusline output, got: ${stPlain}`);

    const titleRes = spawnSync(process.execPath, ['--no-warnings', TITLE_PATH], {
      input: bomInput,
      encoding: 'utf8',
      env,
    });
    assert.equal(titleRes.status, 0, titleRes.stderr);
    assert.ok(titleRes.stdout.includes('🚀 BOM Title Test'), `Expected decoded title, got: ${titleRes.stdout}`);
    assert.ok(titleRes.stdout.startsWith('● '), `Expected working glyph in title, got: ${titleRes.stdout}`);
  });
});

test('Protobuf parser handles >53-bit varint alignment, truncated fixed fields, and negative Duration', () => {
  // Field 1: 60-bit varint (> 53-bit safe integer), Field 2: 4242
  const big60 = (1n << 58n) + 123456789n;
  const buf = Buffer.concat([
    encodeVarintField(1, big60),
    encodeVarintField(2, 4242),
  ]);
  assert.equal(agyStatus.pbGet(buf, 2), 4242, 'Field after >53-bit varint must stay aligned');

  // Truncated fixed64 (wt=1) and fixed32 (wt=5) must not overrun
  const truncFixed64 = Buffer.concat([encodeTag(1, 1), Buffer.from([1, 2, 3])]);
  assert.equal(agyStatus.pbGet(truncFixed64, 2), undefined);
  const truncFixed32 = Buffer.concat([encodeTag(1, 5), Buffer.from([1, 2])]);
  assert.equal(agyStatus.pbGet(truncFixed32, 2), undefined);

  // Negative 10-byte two's complement varint Duration (-5 seconds) must return 0
  const negDurBuf = encodeVarintField(1, -5n);
  assert.equal(agyStatus.pbDur(negDurBuf), 0, 'Negative duration must clamp to 0');

  // Negative nanos must also return 0
  const negNanosBuf = Buffer.concat([encodeVarintField(1, 2), encodeVarintField(2, -100n)]);
  assert.equal(agyStatus.pbDur(negNanosBuf), 0);

  // Valid positive duration: 2s + 500_000_000ns = 2.5s
  const posDurBuf = Buffer.concat([encodeVarintField(1, 2), encodeVarintField(2, 500_000_000)]);
  assert.equal(agyStatus.pbDur(posDurBuf), 2.5);
});

test('Incremental SQLite rowid cursor scan accumulates gen_metadata accurately', () => {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = require('node:sqlite'));
  } catch {
    return; // Skip if node:sqlite unavailable
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-sqlite-test-'));
  const dbPath = path.join(tmpDir, 'conv.db');
  const makeRow = (rid, inp, out, cr, sec) => {
    const usage = Buffer.concat([
      encodeVarintField(2, inp),
      encodeVarintField(3, out),
      encodeVarintField(5, cr),
      encodeLenField(11, Buffer.from(rid, 'utf8')),
    ]);
    const dur = encodeVarintField(1, sec);
    const cm = Buffer.concat([
      encodeLenField(4, usage),
      encodeLenField(11, dur),
    ]);
    return encodeLenField(1, cm);
  };

  const db = new DatabaseSync(dbPath);
  try {
    db.exec('CREATE TABLE gen_metadata (data BLOB)');
    const ins = db.prepare('INSERT INTO gen_metadata (data) VALUES (?)');
    ins.run(makeRow('req-1', 1000, 100, 500, 2));

    const first = agyStatus.parseDbStatsIncremental(dbPath, null);
    assert.ok(first);
    assert.equal(first.stats.calls, 1);
    assert.equal(first.stats.cumTokens, 1600);
    assert.equal(first.cursor.lastRowid, 1);

    ins.run(makeRow('req-2', 2000, 200, 1000, 4));
    const second = agyStatus.parseDbStatsIncremental(dbPath, first.cursor);
    assert.ok(second);
    assert.equal(second.stats.calls, 2);
    assert.equal(second.stats.cumTokens, 4800);
    assert.equal(second.cursor.lastRowid, 2);
    assert.equal(Math.round(second.stats.avgTps), 50);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('unescapePbtxtString decodes Emoji, ZWJ sequences, octal, and trailing 1-digit hex without U+FFFD', () => {
  const input = '🚀 Launch 👨‍👩‍👧‍👦 中文 \\344\\270\\255 \\x41\\n\\x9';
  const decoded = agyTitle.unescapePbtxtString(input);
  assert.ok(!decoded.includes('\uFFFD'), `Decoded string must not contain U+FFFD: ${JSON.stringify(decoded)}`);
  assert.equal(decoded, '🚀 Launch 👨‍👩‍👧‍👦 中文 中 A\n\t');

  // Pure raw emoji + surrogate pairs
  const emojiOnly = agyTitle.unescapePbtxtString('🎉🔥🚀✨');
  assert.equal(emojiOnly, '🎉🔥🚀✨');
});

test('Zero-width charWidth and Intl.Segmenter grapheme truncation prevent splitting Emoji', () => {
  for (const mod of [agyStatus, agyTitle]) {
    for (const ch of ['\u200d', '\ufe0e', '\ufe0f', '\u200b']) {
      assert.equal(mod.charWidth(ch), 0, `Expected charWidth 0 for U+${ch.codePointAt(0).toString(16)}`);
      assert.equal(mod.displayWidth(ch), 0, `Expected displayWidth 0 for U+${ch.codePointAt(0).toString(16)}`);
    }
    assert.equal(mod.displayWidth('a\u200bb'), 2);
    assert.equal(mod.displayWidth('👨‍👩‍👧‍👦'), 2);
    assert.equal(mod.displayWidth('❤️'), 2);

    const truncated = mod.truncateDisplay('🚀👨‍👩‍👧‍👦测试文本', 6);
    assert.ok(mod.displayWidth(truncated) <= 6, `Width exceeded 6: ${mod.displayWidth(truncated)}`);
    // Must not contain lone surrogates or trailing ZWJ
    assert.ok(!/[\uD800-\uDFFF]/.test(truncated.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')));
    assert.ok(!truncated.includes('\u200d…'));
    assert.equal(truncated, '🚀👨‍👩‍👧‍👦…');
  }
});

test('7 color palettes, legacy aliases, auto COLORFGBG detection, SHORT_MODEL_BAR alignment, and .aurora.json override', () => {
  assert.equal(agyStatus.SHORT_MODEL_BAR, 14);
  assert.deepEqual(
    Object.keys(agyStatus.PALETTES).sort(),
    ['aurora', 'borealis', 'corona', 'glacier', 'latte', 'mono', 'sakura'],
  );

  const expectedTeal = {
    aurora: '148;226;213',
    borealis: '110;242;200',
    corona: '255;216;158',
    glacier: '142;240;232',
    sakura: '255;196;221',
    mono: '214;226;242',
    latte: '23;146;153',
  };

  for (const [name, rgbStr] of Object.entries(expectedTeal)) {
    assert.equal(agyStatus.PALETTES[name].teal.join(';'), rgbStr);
    withTempPrefs({ palette: name }, () => {
      const out = agyStatus.render({
        terminal_width: 100,
        model: { display_name: 'gemini-3-pro' },
        context_window: { context_window_size: 200000, used_tokens: 40000 },
      }, { nowMs: 0, convStats: null });
      assert.ok(out.includes(`38;2;${rgbStr}m`), `Expected palette ${name} teal ${rgbStr} in ANSI output`);
    });
  }

  // Exact RGB contract check for the 4 aurora-spectrum dark palettes
  const expectedFull = {
    borealis: {
      model: [236, 250, 245], modelSub: [180, 212, 206], dim: [130, 158, 156],
      teal: [110, 242, 200], blue: [116, 215, 255], effortFg: [168, 249, 162],
      gold: [232, 246, 176], green: [168, 249, 162], coral: [243, 139, 168],
      barEmpty: [68, 86, 96], barTip: [242, 255, 248],
    },
    corona: {
      model: [245, 240, 238], modelSub: [188, 178, 202], dim: [148, 142, 168],
      teal: [255, 216, 158], blue: [255, 155, 179], effortFg: [247, 120, 186],
      gold: [255, 226, 168], green: [184, 235, 198], coral: [255, 118, 138],
      barEmpty: [86, 76, 102], barTip: [255, 246, 244],
    },
    glacier: {
      model: [238, 244, 255], modelSub: [188, 202, 224], dim: [136, 152, 178],
      teal: [142, 240, 232], blue: [130, 200, 255], effortFg: [196, 181, 253],
      gold: [248, 228, 176], green: [166, 235, 208], coral: [243, 139, 168],
      barEmpty: [72, 84, 108], barTip: [242, 248, 255],
    },
    sakura: {
      model: [248, 240, 248], modelSub: [202, 186, 218], dim: [148, 138, 168],
      teal: [255, 196, 221], blue: [154, 200, 255], effortFg: [255, 146, 194],
      gold: [252, 226, 184], green: [184, 238, 208], coral: [255, 118, 148],
      barEmpty: [86, 76, 104], barTip: [255, 244, 252],
    },
  };
  for (const [pid, fields] of Object.entries(expectedFull)) {
    const pal = agyStatus.PALETTES[pid];
    for (const [field, rgb] of Object.entries(fields)) {
      assert.deepEqual(pal[field], rgb, `${pid}.${field} mismatch`);
    }
  }

  // Legacy aliases: amber -> corona, nord -> glacier (resolvePaletteName, resolvePalette, prefs.json)
  for (const [alias, target] of [['amber', 'corona'], ['nord', 'glacier'], ['AMBER', 'corona'], ['Nord', 'glacier']]) {
    assert.equal(agyStatus.resolvePaletteName(alias), target);
    assert.equal(agyStatus.resolvePalette(alias), agyStatus.PALETTES[target]);
    withTempPrefs({ palette: alias }, () => {
      assert.equal(agyStatus.loadSciencePrefs().palette, target);
      const out = agyStatus.render({
        terminal_width: 100,
        model: { display_name: 'gemini-3-pro' },
        context_window: { context_window_size: 200000, used_tokens: 40000 },
      }, { nowMs: 0, convStats: null });
      assert.ok(out.includes(`38;2;${expectedTeal[target]}m`), `Expected alias ${alias} -> ${target} teal in ANSI output`);
    });
  }

  // auto palette via COLORFGBG
  const prevFgBg = process.env.COLORFGBG;
  try {
    process.env.COLORFGBG = '0;15';
    assert.equal(agyStatus.resolvePaletteName('auto'), 'latte');
    process.env.COLORFGBG = '15;0';
    assert.equal(agyStatus.resolvePaletteName('auto'), 'aurora');
    process.env.COLORFGBG = '15;8';
    assert.equal(agyStatus.resolvePaletteName('auto'), 'aurora');
  } finally {
    if (prevFgBg === undefined) delete process.env.COLORFGBG;
    else process.env.COLORFGBG = prevFgBg;
  }

  // .aurora.json project override + preset expansion + whitelist filtering + alias mapping
  withTempPrefs({ bar: 'pcb', palette: 'aurora' }, (tmpDir) => {
    const projDir = path.join(tmpDir, 'my-project');
    fs.mkdirSync(projDir, { recursive: true });
    fs.writeFileSync(
      path.join(projDir, '.aurora.json'),
      JSON.stringify({
        preset: 'retro',
        palette: 'amber', // legacy alias smoothly maps to 'corona'
        bar: 'gears', // explicit overrides preset's 'tape'
        unsafeField: 'ignored',
      }),
      'utf8',
    );
    const prefs = agyStatus.loadSciencePrefs({ cwd: projDir });
    assert.equal(prefs.bar, 'gears');
    assert.equal(prefs.badge, 'radar');
    assert.equal(prefs.tpsMeter, 'binary');
    assert.equal(prefs.pixel, true);
    assert.equal(prefs.palette, 'corona');
    assert.equal(prefs.unsafeField, undefined);

    // Legacy alias 'nord' -> 'glacier' and direct new palette 'borealis' in .aurora.json
    fs.writeFileSync(path.join(projDir, '.aurora.json'), JSON.stringify({ palette: 'nord' }), 'utf8');
    assert.equal(agyStatus.loadSciencePrefs({ cwd: projDir }).palette, 'glacier');
    fs.writeFileSync(path.join(projDir, '.aurora.json'), JSON.stringify({ palette: 'borealis' }), 'utf8');
    assert.equal(agyStatus.loadSciencePrefs({ cwd: projDir }).palette, 'borealis');

    // Invalid JSON in .aurora.json is silently ignored
    const badDir = path.join(tmpDir, 'bad-project');
    fs.mkdirSync(badDir, { recursive: true });
    fs.writeFileSync(path.join(badDir, '.aurora.json'), '{not-valid', 'utf8');
    const fallbackPrefs = agyStatus.loadSciencePrefs({ cwd: badDir });
    assert.equal(fallbackPrefs.bar, 'pcb');
  });
});

test('writeJsonAtomic writes cleanly without orphan tmp files', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-atomic-'));
  try {
    const target = path.join(tmpDir, 'data.json');
    const ok = agyStatus.writeJsonAtomic(target, { ok: true });
    assert.equal(ok, true);
    assert.deepEqual(JSON.parse(fs.readFileSync(target, 'utf8')), { ok: true });
    const tmps = fs.readdirSync(tmpDir).filter((f) => f.endsWith('.tmp'));
    assert.equal(tmps.length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Incremental cursor resets on DB rebuild with more rows and computes accurate cumTokens', () => {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = require('node:sqlite'));
  } catch {
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-sqlite-rebuild-'));
  const dbPath = path.join(tmpDir, 'conv.db');
  const makeRow = (rid, inp, out, cr, sec) => {
    const usage = Buffer.concat([
      encodeVarintField(2, inp),
      encodeVarintField(3, out),
      encodeVarintField(5, cr),
      encodeLenField(11, Buffer.from(rid, 'utf8')),
    ]);
    const dur = encodeVarintField(1, sec);
    const cm = Buffer.concat([
      encodeLenField(4, usage),
      encodeLenField(11, dur),
    ]);
    return encodeLenField(1, cm);
  };

  try {
    // Original DB with 2 rows: cumTokens = 1600 + 3200 = 4800
    let db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE gen_metadata (data BLOB)');
    let ins = db.prepare('INSERT INTO gen_metadata (data) VALUES (?)');
    ins.run(makeRow('old-1', 1000, 100, 500, 2));
    ins.run(makeRow('old-2', 2000, 200, 1000, 2));
    db.close();

    const first = agyStatus.parseDbStatsIncremental(dbPath, null);
    assert.ok(first);
    assert.equal(first.stats.calls, 2);
    assert.equal(first.stats.cumTokens, 4800);
    assert.ok(first.cursor.firstAnchor);
    assert.ok(first.cursor.lastAnchor);

    // Delete and recreate DB with MORE rows (3 rows) so rowCount & maxRowid both >= old cursor
    fs.unlinkSync(dbPath);
    db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE gen_metadata (data BLOB)');
    ins = db.prepare('INSERT INTO gen_metadata (data) VALUES (?)');
    ins.run(makeRow('new-1', 300, 30, 70, 1));
    ins.run(makeRow('new-2', 400, 40, 60, 1));
    ins.run(makeRow('new-3', 500, 50, 50, 1));
    db.close();

    // Must detect anchor mismatch, reset cursor, and rescan all 3 rows: 400 + 500 + 600 = 1500
    const rebuilt = agyStatus.parseDbStatsIncremental(dbPath, first.cursor);
    assert.ok(rebuilt);
    assert.equal(rebuilt.stats.calls, 3);
    assert.equal(rebuilt.stats.cumTokens, 1500);

    // Also test in-place DELETE + re-INSERT (same file inode!) with >= rowCount
    db = new DatabaseSync(dbPath);
    db.exec('DELETE FROM gen_metadata');
    ins = db.prepare('INSERT INTO gen_metadata (data) VALUES (?)');
    ins.run(makeRow('wipe-1', 100, 10, 0, 1));
    ins.run(makeRow('wipe-2', 200, 20, 0, 1));
    ins.run(makeRow('wipe-3', 300, 30, 0, 1));
    ins.run(makeRow('wipe-4', 400, 40, 0, 1));
    db.close();

    const wiped = agyStatus.parseDbStatsIncremental(dbPath, rebuilt.cursor);
    assert.ok(wiped);
    assert.equal(wiped.stats.calls, 4);
    assert.equal(wiped.stats.cumTokens, 1100);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Protobuf truncated varint, >10-byte varint, and wire-type 2 non-numeric fields never produce NaN', () => {
  // Truncated varint: tag for field 1 wt=0 (0x08), followed by continuation bytes with MSB=1
  const truncVarint = Buffer.from([0x08, 0x80, 0x80]);
  assert.equal(agyStatus.pbGet(truncVarint, 1), undefined);
  assert.equal(agyStatus.pbNum(truncVarint, 1), 0);

  // Overlong varint (>10 bytes): 11 bytes with MSB=1 on first 10
  const overlong = Buffer.from([0x08, 0x81, 0x81, 0x81, 0x81, 0x81, 0x81, 0x81, 0x81, 0x81, 0x81, 0x01]);
  assert.equal(agyStatus.pbGet(overlong, 1), undefined);
  assert.equal(agyStatus.pbNum(overlong, 1), 0);

  // Wire-type 2 (Buffer) in numeric field must yield 0 from pbNum and never NaN in pbDur / parseDbStats
  const wt2Field = encodeLenField(2, Buffer.from('not-a-number', 'utf8'));
  assert.ok(Buffer.isBuffer(agyStatus.pbGet(wt2Field, 2)));
  assert.equal(agyStatus.pbNum(wt2Field, 2), 0);

  const badDur = Buffer.concat([
    encodeLenField(1, Buffer.from('bad-sec')),
    encodeLenField(2, Buffer.from('bad-nano')),
  ]);
  assert.equal(agyStatus.pbDur(badDur), 0);

  let DatabaseSync;
  try {
    ({ DatabaseSync } = require('node:sqlite'));
  } catch {
    return;
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-sqlite-nan-'));
  const dbPath = path.join(tmpDir, 'conv.db');
  try {
    const db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE gen_metadata (data BLOB)');
    // Field 2 (inp) is wire-type 2 Buffer, Field 3 (out) is valid 50
    const badUsage = Buffer.concat([
      encodeLenField(2, Buffer.from('corrupt-bytes')),
      encodeVarintField(3, 50),
      encodeLenField(5, Buffer.from('corrupt-cache')),
    ]);
    const cm = encodeLenField(4, badUsage);
    const row = encodeLenField(1, cm);
    db.prepare('INSERT INTO gen_metadata (data) VALUES (?)').run(row);
    db.close();

    const res = agyStatus.parseDbStatsIncremental(dbPath, null);
    assert.ok(res);
    assert.equal(Number.isFinite(res.stats.cumTokens), true);
    assert.equal(res.stats.cumTokens, 50);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Narrow screen cols=20 with long effort never overflows terminal width', () => {
  withTempPrefs({ bar: 'pcb', badge: 'atom', tpsMeter: 'ecg', palette: 'aurora' }, () => {
    const convStats = {
      calls: 5,
      cumTokens: 987654,
      lastTps: 112.4,
      avgTps: 84.1,
      cachePct: 76,
      lastContextUsed: 50000,
    };
    for (const cols of [20, 24, 30, 40, 50, 60]) {
      const out = agyStatus.render({
        terminal_width: cols,
        agent_state: 'working',
        model: {
          display_name: 'claude-opus-4-6-cc-format • Anthropic [Enterprise]',
          effort: 'ultra-extra-maximum-effort-tier',
        },
        context_window: { context_window_size: 1000000, used_tokens: 420000 },
      }, { nowMs: 12345, convStats });
      const lines = stripVTControlCharacters(out).split('\n');
      assert.equal(lines.length, 2);
      for (const [idx, line] of lines.entries()) {
        const w = agyStatus.displayWidth(line);
        assert.ok(w <= cols, `Line ${idx + 1} overflow at cols=${cols}: width=${w} > ${cols} (${JSON.stringify(line)})`);
      }
    }
  });
});

test('title.cjs decodes UTF-16 surrogate escapes, multiline/single-quoted pbtxt, and >16KB transcript first line', () => {
  // UTF-16 surrogate pair escape \uD83D\uDE00 -> 😀
  const decodedEmoji = agyTitle.unescapePbtxtString('Hello \\uD83D\\uDE00 world \\uD83D\\uDE80!');
  assert.equal(decodedEmoji, 'Hello 😀 world 🚀!');
  assert.ok(!decodedEmoji.includes('\uFFFD'));

  // Multiline concatenated pbtxt + single quotes + comments + split UTF-8 octal bytes
  const pbtxtMulti = [
    'subtitle: "should ignore"',
    'title: "foo "',
    '  # comment between adjacent string literals',
    '  "bar \\uD83D\\uDE00"',
  ].join('\n');
  assert.equal(agyTitle.extractPbtxtTitle(pbtxtMulti), 'foo bar 😀');

  const pbtxtSingle = "title: 'single '\n  'quoted title'";
  assert.equal(agyTitle.extractPbtxtTitle(pbtxtSingle), 'single quoted title');

  // Transcript first line > 16KB (e.g. 28KB) without newline before 16KB
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-title-long-'));
  try {
    const transcriptPath = path.join(tmpDir, 'transcript.jsonl');
    const pad = 'x'.repeat(24000);
    const line1 = JSON.stringify({
      type: 'USER_INPUT',
      padding: pad,
      content: '<USER_REQUEST>Long first line prompt title</USER_REQUEST>',
    });
    assert.ok(Buffer.byteLength(line1, 'utf8') > 20000);
    fs.writeFileSync(transcriptPath, `${line1}\n`, 'utf8');

    const title = agyTitle.readTranscriptTitle({ transcript_path: transcriptPath }, [], '');
    assert.equal(title, 'Long first line prompt title');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('barMode used vs drain, 256-color COLORFGBG/theme envs, resolvePrefsPath, and 7-palette RGB match manifest', () => {
  // barMode used vs drain
  const pal = agyStatus.PALETTES.aurora;
  const drainSpans = agyStatus.buildBarSpans(20, 10, 0, 'pcb', true, false, false, false, pal, 'drain');
  const usedSpans = agyStatus.buildBarSpans(20, 10, 0, 'pcb', true, false, false, false, pal, 'used');
  const countLit = (spans) => spans
    .filter((s) => s.rgb !== pal.barEmpty)
    .reduce((acc, s) => acc + agyStatus.displayWidth(s.text), 0);
  assert.equal(countLit(drainSpans), 8);
  assert.equal(countLit(usedSpans), 2);

  // >= 80% in used mode uses dangerStops while showing 85%
  withTempPrefs({ barMode: 'used', palette: 'aurora', bar: 'pcb' }, (tmpDir) => {
    const out = agyStatus.render({
      terminal_width: 100,
      model: { display_name: 'gemini-3-pro' },
      context_window: { context_window_size: 100000, used_tokens: 85000 },
    }, { nowMs: 0, convStats: null });
    assert.ok(stripVTControlCharacters(out).includes('85%'));
    // .aurora.json whitelist allows barMode
    const projDir = path.join(tmpDir, 'proj-barmode');
    fs.mkdirSync(projDir, { recursive: true });
    fs.writeFileSync(path.join(projDir, '.aurora.json'), JSON.stringify({ barMode: 'drain' }), 'utf8');
    assert.equal(agyStatus.loadSciencePrefs({ cwd: projDir }).barMode, 'drain');
  });

  // COLORFGBG 256-color + AURORA_THEME / TERM_THEME
  const prevEnv = {
    COLORFGBG: process.env.COLORFGBG,
    AURORA_THEME: process.env.AURORA_THEME,
    TERM_THEME: process.env.TERM_THEME,
  };
  try {
    delete process.env.AURORA_THEME;
    delete process.env.TERM_THEME;
    process.env.COLORFGBG = '15;16';
    assert.equal(agyStatus.resolvePaletteName('auto'), 'aurora');
    process.env.COLORFGBG = '15;232';
    assert.equal(agyStatus.resolvePaletteName('auto'), 'aurora');
    process.env.COLORFGBG = '0;231';
    assert.equal(agyStatus.resolvePaletteName('auto'), 'latte');
    process.env.COLORFGBG = '0;244';
    assert.equal(agyStatus.resolvePaletteName('auto'), 'latte');
    process.env.COLORFGBG = '0;15;';
    assert.equal(agyStatus.resolvePaletteName('auto'), 'latte');
    process.env.COLORFGBG = '15;0';
    process.env.AURORA_THEME = 'light';
    assert.equal(agyStatus.resolvePaletteName('auto'), 'latte');
    process.env.AURORA_THEME = 'dark';
    process.env.COLORFGBG = '0;15';
    assert.equal(agyStatus.resolvePaletteName('auto'), 'aurora');
    delete process.env.AURORA_THEME;
    process.env.TERM_THEME = 'light';
    process.env.COLORFGBG = '15;0';
    assert.equal(agyStatus.resolvePaletteName('auto'), 'latte');
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  // resolvePrefsPath: AURORA_PREFS_PATH (~ expansion) and fallback with/without ~/.claude
  const prevPrefsEnv = process.env.AURORA_PREFS_PATH;
  try {
    process.env.AURORA_PREFS_PATH = '~/custom-aurora/prefs.json';
    assert.equal(
      agyStatus.resolvePrefsPath(),
      path.resolve(path.join(os.homedir(), 'custom-aurora', 'prefs.json')),
    );
  } finally {
    if (prevPrefsEnv === undefined) delete process.env.AURORA_PREFS_PATH;
    else process.env.AURORA_PREFS_PATH = prevPrefsEnv;
  }

  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-home-test-'));
  try {
    const childEnv = { ...process.env, HOME: fakeHome, USERPROFILE: fakeHome };
    delete childEnv.AURORA_PREFS_PATH;
    const script = `const s = require(${JSON.stringify(STATUSLINE_PATH)}); console.log(s.resolvePrefsPath());`;
    const r1 = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', env: childEnv });
    assert.equal(r1.status, 0, r1.stderr);
    assert.equal(r1.stdout.trim(), path.join(fakeHome, '.config', 'aurora-statusline', 'prefs.json'));

    fs.mkdirSync(path.join(fakeHome, '.claude'), { recursive: true });
    const r2 = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', env: childEnv });
    assert.equal(r2.status, 0, r2.stderr);
    assert.equal(
      r2.stdout.trim(),
      path.join(fakeHome, '.claude', 'plugins', 'local', 'aurora-statusline', 'prefs.json'),
    );
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }

  // Exact 7-palette RGB alignment & alias alignment with spec/theme-manifest.json
  const manifest = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, 'spec', 'theme-manifest.json'), 'utf8'),
  );
  assert.equal(manifest.palettes.length, 7);
  assert.deepEqual(
    manifest.palettes.map((e) => e.id).sort(),
    Object.keys(agyStatus.PALETTES).sort(),
  );
  for (const entry of manifest.palettes) {
    const p = agyStatus.PALETTES[entry.id];
    assert.ok(p, `Missing palette ${entry.id}`);
    assert.deepEqual(p.barStops, entry.stops, `${entry.id}.stops mismatch`);
    assert.deepEqual(p.dangerStops, entry.danger, `${entry.id}.danger mismatch`);
    assert.deepEqual(p.ecgBarStops, entry.ecg, `${entry.id}.ecg mismatch`);
    assert.deepEqual(p.barEmpty, entry.dim, `${entry.id}.dim mismatch`);
    assert.deepEqual(p.barTip, entry.tip, `${entry.id}.tip mismatch`);
  }
  assert.deepEqual(manifest.paletteAliases, agyStatus.PALETTE_ALIASES);
  for (const [alias, target] of Object.entries(manifest.paletteAliases || {})) {
    assert.equal(agyStatus.resolvePaletteName(alias), target);
    assert.equal(agyStatus.resolvePalette(alias), agyStatus.PALETTES[target]);
  }
});
