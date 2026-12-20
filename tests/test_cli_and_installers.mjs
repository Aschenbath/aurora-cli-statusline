import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(REPO_ROOT, 'cli', 'aurora.cjs');
const FONT_PATH = path.join(REPO_ROOT, 'font', 'ScienceLabBar.ttf');

const require = createRequire(import.meta.url);
const aurora = require(CLI_PATH);

function makeTmpDir(prefix = 'aurora-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function runCli(args, { env = {}, input = undefined, cwd = REPO_ROOT } = {}) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    env: { ...process.env, ...env },
    input,
    encoding: 'utf8',
  });
}

test('prefs.json path priority: AURORA_PREFS_PATH (with ~ expand) > existing ~/.claude > existing ~/.config > ~/.claude dir', () => {
  const tmp = makeTmpDir('aurora-path-');
  try {
    const customPath = path.join(tmp, 'custom', 'prefs.json');
    assert.equal(
      aurora.resolvePrefsPath({ AURORA_HOME: tmp, AURORA_PREFS_PATH: customPath }),
      path.resolve(customPath),
    );
    // ~ expansion in AURORA_PREFS_PATH
    assert.equal(
      aurora.resolvePrefsPath({ AURORA_HOME: tmp, AURORA_PREFS_PATH: '~/my-prefs/prefs.json' }),
      path.resolve(path.join(tmp, 'my-prefs', 'prefs.json')),
    );

    // Without ~/.claude or existing files -> ~/.config/aurora-statusline/prefs.json
    const xdgPrefs = path.join(tmp, '.config', 'aurora-statusline', 'prefs.json');
    const claudePrefs = path.join(tmp, '.claude', 'plugins', 'local', 'aurora-statusline', 'prefs.json');
    assert.equal(
      aurora.resolvePrefsPath({ AURORA_HOME: tmp, AURORA_PREFS_PATH: '' }),
      xdgPrefs,
    );

    // If ~/.config/aurora-statusline/prefs.json already exists AND ~/.claude dir exists (but claude prefs does NOT), prefer existing xdg prefs!
    fs.mkdirSync(path.dirname(xdgPrefs), { recursive: true });
    fs.writeFileSync(xdgPrefs, '{}');
    fs.mkdirSync(path.join(tmp, '.claude'), { recursive: true });
    assert.equal(
      aurora.resolvePrefsPath({ AURORA_HOME: tmp, AURORA_PREFS_PATH: '' }),
      xdgPrefs,
    );

    // Once claude prefs exists -> claude prefs wins
    fs.mkdirSync(path.dirname(claudePrefs), { recursive: true });
    fs.writeFileSync(claudePrefs, '{}');
    assert.equal(
      aurora.resolvePrefsPath({ AURORA_HOME: tmp, AURORA_PREFS_PATH: '' }),
      claudePrefs,
    );

    // When neither prefs file exists, presence of ~/.claude dir selects claude prefs
    fs.unlinkSync(claudePrefs);
    fs.unlinkSync(xdgPrefs);
    assert.equal(
      aurora.resolvePrefsPath({ AURORA_HOME: tmp, AURORA_PREFS_PATH: '' }),
      claudePrefs,
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('short recipe code encode/decode round-trip (all modes, positions, flags including u, @auto, /- vs omitted)', () => {
  const cases = [
    {
      prefs: { pixel: false, bar: 'pcb', badge: 'atom', badgePos: 'mid', tpsMeter: 'ecg', lowRed: true, doppler: false, phaseShift: false, cycle: false, barMode: 'drain', palette: 'aurora' },
      code: 'V:pcb/atom-m/ecg/r',
    },
    {
      prefs: { pixel: true, bar: 'chirp', badge: 'pulsar', badgePos: 'left', tpsMeter: 'gauge', lowRed: true, doppler: true, phaseShift: false, cycle: true, barMode: 'used', palette: 'glacier' },
      code: 'P:chirp/pulsar-l/gauge/rdcu@glacier',
    },
    {
      prefs: { pixel: false, bar: 'dna', badge: 'helix', badgePos: 'mid', tpsMeter: 'ecg', lowRed: true, doppler: false, phaseShift: false, cycle: false, barMode: 'drain', palette: 'borealis' },
      code: 'V:dna/helix-m/ecg/r@borealis',
    },
    {
      prefs: { pixel: false, bar: 'polymer', badge: 'prism', badgePos: 'mid', tpsMeter: 'osc', lowRed: true, doppler: false, phaseShift: false, cycle: false, barMode: 'drain', palette: 'sakura' },
      code: 'V:polymer/prism-m/osc/r@sakura',
    },
    {
      prefs: { pixel: false, bar: 'warp', badge: 'prism', badgePos: 'right', tpsMeter: 'binary', lowRed: false, doppler: false, phaseShift: false, cycle: false, barMode: 'drain', palette: 'latte' },
      code: 'V:warp/prism-r/binary/-@latte',
    },
    {
      prefs: { pixel: true, bar: 'gears', badge: 'off', badgePos: 'footer', tpsMeter: 'off', lowRed: true, doppler: true, phaseShift: true, cycle: true, barMode: 'used', palette: 'auto' },
      code: 'P:gears/off-f/off/rdpcu@auto',
    },
  ];

  for (const tc of cases) {
    const encoded = aurora.encodeRecipeCode(tc.prefs);
    assert.equal(encoded, tc.code);
    const decoded = aurora.decodeRecipeCode(encoded);
    assert.ok(decoded);
    for (const k of Object.keys(tc.prefs)) {
      assert.equal(decoded[k], tc.prefs[k], `field ${k} mismatch for ${tc.code}`);
    }
  }

  // Omitted flags and /- MUST BOTH decode to all 5 flags false (never silently flip lowRed to true!)
  const minimal = aurora.decodeRecipeCode('P:tape/radar/binary');
  assert.deepEqual(minimal, {
    pixel: true,
    bar: 'tape',
    badge: 'radar',
    badgePos: 'mid',
    tpsMeter: 'binary',
    palette: 'aurora',
    barMode: 'drain',
    lowRed: false,
    doppler: false,
    phaseShift: false,
    cycle: false,
  });
  assert.deepEqual(aurora.decodeRecipeCode('P:tape/radar-m/binary/-'), minimal);

  // Case-insensitive parsing including @AUTO and U flag
  const ci = aurora.decodeRecipeCode('v:PCB/ATOM-L/ECG/RU@AUTO');
  assert.deepEqual(ci, {
    pixel: false,
    bar: 'pcb',
    badge: 'atom',
    badgePos: 'left',
    tpsMeter: 'ecg',
    palette: 'auto',
    barMode: 'used',
    lowRed: true,
    doppler: false,
    phaseShift: false,
    cycle: false,
  });

  // Legacy palette aliases in recipe codes: @amber -> corona, @nord -> glacier
  assert.equal(aurora.decodeRecipeCode('P:chirp/pulsar-l/gauge/rdcu@nord')?.palette, 'glacier');
  assert.equal(aurora.decodeRecipeCode('V:pcb/atom-m/ecg/r@AMBER')?.palette, 'corona');

  // Invalid codes return null
  assert.equal(aurora.decodeRecipeCode('X:pcb/atom-m/ecg/r'), null);
  assert.equal(aurora.decodeRecipeCode('V:invalidbar/atom-m/ecg/r'), null);
  assert.equal(aurora.decodeRecipeCode('V:pcb/atom-m/ecg/r@unknownpal'), null);
  assert.equal(aurora.decodeRecipeCode('V:pcb/atom-m/ecg/-r'), null);
});

test('CLI commands: preset, palette, bar combo, save/use/code, switches without clobbering unrelated fields', () => {
  const tmp = makeTmpDir('aurora-cli-');
  const prefsFile = path.join(tmp, 'prefs.json');
  const env = { AURORA_PREFS_PATH: prefsFile, AURORA_HOME: tmp };
  try {
    // Seed an extra custom field to verify read-merge-atomic-write preserves it
    fs.writeFileSync(prefsFile, JSON.stringify({ customMeta: 'keep-me', telemetry: false }, null, 2));

    // Apply preset cyber
    let r = runCli(['preset', 'cyber'], { env });
    assert.equal(r.status, 0, r.stderr);
    let saved = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    assert.equal(saved.bar, 'chirp');
    assert.equal(saved.badge, 'pulsar');
    assert.equal(saved.tpsMeter, 'gauge');
    assert.equal(saved.doppler, true);
    assert.equal(saved.lowRed, true);
    assert.equal(saved.telemetry, false); // preserved!
    assert.equal(saved.customMeta, 'keep-me'); // preserved!

    // Palette change (legacy alias nord -> glacier, plus new palettes borealis/sakura)
    r = runCli(['palette', 'nord'], { env });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(fs.readFileSync(prefsFile, 'utf8')).palette, 'glacier');

    // Direct combo without `bar` prefix
    r = runCli(['gears', 'badge', 'atom', 'right', 'tps', 'osc', 'pixel'], { env });
    assert.equal(r.status, 0, r.stderr);
    saved = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    assert.equal(saved.bar, 'gears');
    assert.equal(saved.badge, 'atom');
    assert.equal(saved.badgePos, 'right');
    assert.equal(saved.tpsMeter, 'osc');
    assert.equal(saved.pixel, true);

    // Code export & save
    r = runCli(['code'], { env });
    assert.equal(r.status, 0);
    const exportedCode = r.stdout.trim();
    assert.equal(exportedCode, 'P:gears/atom-r/osc/rd@glacier');

    r = runCli(['save', 'fav1'], { env });
    assert.equal(r.status, 0);

    // Switch to another preset + toggle flags
    r = runCli(['preset', 'zen'], { env });
    assert.equal(r.status, 0);
    r = runCli(['taskbar', 'on'], { env });
    assert.equal(r.status, 0);
    r = runCli(['red', 'off'], { env });
    assert.equal(r.status, 0);
    saved = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    assert.equal(saved.bar, 'vernier');
    assert.equal(saved.taskbar, true);
    assert.equal(saved.lowRed, false);

    // Restore saved preset
    r = runCli(['use', 'fav1'], { env });
    assert.equal(r.status, 0);
    saved = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    assert.equal(saved.bar, 'gears');
    assert.equal(saved.badge, 'atom');
    assert.equal(saved.badgePos, 'right');
    assert.equal(saved.tpsMeter, 'osc');
    assert.equal(saved.pixel, true);
    assert.equal(saved.palette, 'glacier');

    // Apply recipe code directly via CLI (legacy alias @amber -> corona)
    r = runCli(['P:chirp/pulsar-m/gauge/rd@amber'], { env });
    assert.equal(r.status, 0);
    saved = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    assert.equal(saved.bar, 'chirp');
    assert.equal(saved.pixel, true);
    assert.equal(saved.palette, 'corona');
    assert.equal(saved.doppler, true);

    // Apply new aurora spectrum palettes directly via CLI
    for (const [inputPal, expectedPal] of [
      ['borealis', 'borealis'],
      ['corona', 'corona'],
      ['glacier', 'glacier'],
      ['sakura', 'sakura'],
      ['amber', 'corona'],
      ['nord', 'glacier'],
    ]) {
      r = runCli(['palette', inputPal], { env });
      assert.equal(r.status, 0, r.stderr);
      assert.equal(JSON.parse(fs.readFileSync(prefsFile, 'utf8')).palette, expectedPal);
    }

    // Reset preserves saved recipes
    r = runCli(['reset'], { env });
    assert.equal(r.status, 0);
    saved = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    assert.equal(saved.bar, 'pcb');
    assert.equal(saved.palette, 'aurora');
    assert.equal(saved.saved.fav1, exportedCode);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('aurora render: stdin JSON with BOM, narrow cols degradation, 7 palettes + auto, and .aurora.json override', () => {
  const tmp = makeTmpDir('aurora-render-');
  const prefsFile = path.join(tmp, 'prefs.json');
  const env = { AURORA_PREFS_PATH: prefsFile, AURORA_HOME: tmp };
  try {
    const payload = {
      model: 'claude-opus-4-6',
      effort: 'high',
      provider: 'anthropic',
      tokens: 184200,
      max_tokens: 1000000,
      context_pct: 42,
      cache_pct: 78,
      tps: 64.2,
      avg_tps: 48.5,
      working: true,
    };

    // With UTF-8 BOM on stdin across all 7 palettes + auto (8 entries)
    assert.equal(aurora.PALETTES.length, 8);
    for (const pal of aurora.PALETTES) {
      aurora.savePrefs({ ...aurora.DEFAULT_PREFS, palette: pal }, prefsFile);
      const r = runCli(['render', '--cols', '100'], {
        env: { ...env, COLORFGBG: pal === 'auto' ? '0;15' : '15;0' },
        input: '\uFEFF' + JSON.stringify(payload),
        cwd: tmp,
      });
      assert.equal(r.status, 0, r.stderr);
      const outLines = r.stdout.replace(/\r?\n$/, '').split('\n');
      assert.equal(outLines.length, 2, `palette ${pal} must emit exactly 2 lines`);
      assert.ok(outLines[0].includes('\x1b['), `palette ${pal} must contain ANSI escapes`);
      const plain1 = stripVTControlCharacters(outLines[0]);
      const plain2 = stripVTControlCharacters(outLines[1]);
      assert.ok(plain1.includes('claude-opus-4-6'));
      assert.ok(plain2.includes('42%'));
      assert.ok(plain2.includes('64 tps'));
    }

    // Narrow screen degradation (--cols 36): must stay 2 lines and never overflow width
    const narrow = runCli(['render', '--cols', '36'], {
      env,
      input: JSON.stringify(payload),
      cwd: tmp,
    });
    assert.equal(narrow.status, 0);
    const narrowLines = narrow.stdout.replace(/\r?\n$/, '').split('\n');
    assert.equal(narrowLines.length, 2);
    for (const ln of narrowLines) {
      assert.ok(stripVTControlCharacters(ln).length <= 36, `line overflowed 36 cols: ${stripVTControlCharacters(ln)}`);
    }

    // Project .aurora.json whitelist override: switches to pixel bank (U+EC90..U+EF59)
    aurora.savePrefs({ ...aurora.DEFAULT_PREFS, pixel: false, bar: 'dna' }, prefsFile);
    fs.writeFileSync(path.join(tmp, '.aurora.json'), JSON.stringify({ pixel: true, bar: 'dna', palette: 'amber' }));
    const over = runCli(['render', '--cols', '90'], {
      env,
      input: JSON.stringify(payload),
      cwd: tmp,
    });
    assert.equal(over.status, 0);
    const plainOver = stripVTControlCharacters(over.stdout);
    // DNA pixel bank starts at U+EC90..U+EC9F
    const hasPixelGlyph = [...plainOver].some((ch) => {
      const cp = ch.codePointAt(0);
      return cp >= 0xec90 && cp <= 0xef59;
    });
    assert.equal(hasPixelGlyph, true, 'expected pixel bank glyphs from .aurora.json override');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('pure-JS TTF cmap inspector validates real font/ScienceLabBar.ttf dual-bank glyphs', () => {
  assert.ok(fs.existsSync(FONT_PATH), `missing ${FONT_PATH}`);
  const info = aurora.inspectTtfCmap(FONT_PATH);
  assert.equal(info.valid, true, info.error);
  assert.equal(info.hasVector, true, `missing vector probes: ${info.missingVectorProbes}`);
  assert.equal(info.hasPixel, true, `missing pixel probes: ${info.missingPixelProbes}`);
  assert.ok(info.vectorCount >= 500, `unexpectedly low vector glyph count: ${info.vectorCount}`);
  assert.ok(info.pixelCount >= 500, `unexpectedly low pixel glyph count: ${info.pixelCount}`);

  // Reject HTML masquerading as TTF
  const tmp = makeTmpDir('aurora-ttf-');
  try {
    const fakeFont = path.join(tmp, 'Fake.ttf');
    fs.writeFileSync(fakeFont, '<!DOCTYPE html><html><body>Proxy Error</body></html>');
    const bad = aurora.inspectTtfCmap(fakeFont);
    assert.equal(bad.valid, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('aurora doctor & --fix: detects real font, Nerd Font conflict, duplicate [tui], and upgrades Ghostty/Kitty', () => {
  const tmp = makeTmpDir('aurora-doc-');
  try {
    // Seed fake home with duplicate [tui] in Codex config.toml and legacy Ghostty range
    const codexDir = path.join(tmp, '.codex');
    fs.mkdirSync(codexDir, { recursive: true });
    fs.writeFileSync(path.join(codexDir, 'aurora-statusline.py'), '# stub\n');
    const dupToml = [
      'model = "gpt-5"',
      '[tui]',
      'status_line_use_colors = true',
      '[tui]',
      'status_line = ["model"]',
      '',
    ].join('\n');
    const codexCfg = path.join(codexDir, 'config.toml');
    fs.writeFileSync(codexCfg, dupToml);

    const ghosttyDir = path.join(tmp, '.config', 'ghostty');
    fs.mkdirSync(ghosttyDir, { recursive: true });
    const ghosttyCfg = path.join(ghosttyDir, 'config');
    fs.writeFileSync(ghosttyCfg, 'font-family = JetBrainsMono Nerd Font\nfont-codepoint-map = U+E900-U+EC8F=ScienceLabBar\n');

    const env = {
      AURORA_HOME: tmp,
      XDG_CONFIG_HOME: path.join(tmp, '.config'),
      AURORA_FONT_DIR: path.join(REPO_ROOT, 'font'),
      TERM_PROGRAM: 'ghostty',
      GHOSTTY_RESOURCES_DIR: '/tmp/ghostty',
    };

    // Diagnose before fix
    const before = aurora.runDoctor({ fix: false, env });
    assert.ok(before.includes('双字库完整 ScienceLabBar.ttf'), before);
    assert.ok(before.includes('存在重复的 [tui] 表头'), before);
    assert.ok(before.includes('Ghostty 配置缺少完整双字库映射 U+E900-U+EF59=ScienceLabBar'), before);
    assert.ok(before.includes('矢量字形实测') && before.includes('像素字形实测'));

    // Nerd Font conflict detector helper
    assert.equal(aurora.hasNerdFontConflict('JetBrainsMono Nerd Font, ScienceLabBar'), true);
    assert.equal(aurora.hasNerdFontConflict('ScienceLabBar, JetBrainsMono Nerd Font'), false);
    assert.equal(aurora.hasNerdFontConflict('AuroraMono'), false);

    // Run --fix
    const after = aurora.runDoctor({ fix: true, env });
    assert.ok(after.includes('[FIXED]'), after);

    const fixedToml = fs.readFileSync(codexCfg, 'utf8');
    const tomlInfo = aurora.inspectCodexToml(fixedToml);
    assert.equal(tomlInfo.hasDuplicateTui, false);
    assert.equal(tomlInfo.tuiCount, 1);
    assert.equal(tomlInfo.hasProvider, true);
    assert.equal(tomlInfo.hasMcpAurora, true);

    const fixedGhostty = fs.readFileSync(ghosttyCfg, 'utf8');
    assert.ok(fixedGhostty.includes('# >>> aurora-statusline >>>'));
    assert.ok(fixedGhostty.includes('font-codepoint-map = U+E900-U+EF59=ScienceLabBar'));
    assert.ok(!fixedGhostty.includes('U+E900-U+EC8F'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('aurora on|off toggles claude, codex, agy cleanly with backup', () => {
  const tmp = makeTmpDir('aurora-toggle-');
  const env = { AURORA_HOME: tmp };
  try {
    // Prepare stub scripts
    fs.mkdirSync(path.join(tmp, '.claude', 'plugins', 'local', 'aurora-statusline'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.claude', 'statusline.py'), '# stub\n');
    fs.mkdirSync(path.join(tmp, '.codex'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.codex', 'aurora-statusline.py'), '# stub\n');
    fs.mkdirSync(path.join(tmp, '.gemini', 'antigravity-cli'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.gemini', 'antigravity-cli', 'statusline.cjs'), '// stub\n');
    fs.writeFileSync(path.join(tmp, '.gemini', 'antigravity-cli', 'title.cjs'), '// stub\n');

    for (const target of ['claude', 'codex', 'agy']) {
      assert.equal(aurora.toggleClient(true, target, env).ok, true);
      assert.equal(aurora.toggleClient(false, target, env).ok, true);
    }

    const cc = JSON.parse(fs.readFileSync(path.join(tmp, '.claude', 'settings.json'), 'utf8'));
    assert.equal(cc.env?.CLAUDE_CODE_PLUGIN_DIRS, undefined);
    assert.equal(cc.statusLine, undefined);

    const cx = fs.readFileSync(path.join(tmp, '.codex', 'config.toml'), 'utf8');
    assert.ok(!cx.includes('[mcp_servers.aurora]'));
    assert.ok(!cx.includes('status_line_provider'));

    const ag = JSON.parse(fs.readFileSync(path.join(tmp, '.gemini', 'antigravity-cli', 'settings.json'), 'utf8'));
    assert.equal(ag.statusLine.enabled, false);
    assert.equal(ag.title.enabled, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('JSONC state machine strips trailing commas without corrupting string literals containing ,} or ,]', () => {
  const sample = `\uFEFF{
    // line comment
    "note": "keep ,} and ,] inside string!",
    /* block comment */
    "arr": [1, 2, /* trailing */ ],
    "nested": { "a": "x,}", },
  }`;
  const parsed = aurora.parseJsonC(sample);
  assert.equal(parsed.note, 'keep ,} and ,] inside string!');
  assert.deepEqual(parsed.arr, [1, 2]);
  assert.deepEqual(parsed.nested, { a: 'x,}' });
});

test('Installer encodings, line endings, ASCII-only i.ps1, and PowerShell/Bash syntax checks', () => {
  // 1. install.ps1 must have UTF-8 BOM
  const ps1Buf = fs.readFileSync(path.join(REPO_ROOT, 'install.ps1'));
  assert.equal(ps1Buf[0], 0xef, 'install.ps1 missing UTF-8 BOM byte 0');
  assert.equal(ps1Buf[1], 0xbb, 'install.ps1 missing UTF-8 BOM byte 1');
  assert.equal(ps1Buf[2], 0xbf, 'install.ps1 missing UTF-8 BOM byte 2');

  // 2. i.ps1 must be pure ASCII without BOM
  const ips1Buf = fs.readFileSync(path.join(REPO_ROOT, 'i.ps1'));
  for (let i = 0; i < ips1Buf.length; i += 1) {
    assert.ok(ips1Buf[i] < 128, `i.ps1 contains non-ASCII byte 0x${ips1Buf[i].toString(16)} at offset ${i}`);
  }
  const ips1Text = ips1Buf.toString('ascii');
  assert.ok(ips1Text.includes('SecurityProtocolType]::Tls12'), 'i.ps1 must force TLS 1.2');

  // 3. install.sh & i.sh must use LF line endings only and no UTF-8 BOM
  for (const name of ['install.sh', 'i.sh']) {
    const buf = fs.readFileSync(path.join(REPO_ROOT, name));
    assert.ok(!(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf), `${name} must not have UTF-8 BOM`);
    assert.equal(buf.includes(0x0d), false, `${name} must use LF line endings (no CR)`);
  }

  // 4. PowerShell AST parser check on Windows (or if powershell/pwsh is installed)
  const psRunner = process.platform === 'win32' ? 'powershell.exe' : 'pwsh';
  const checkCmd = `
    $ErrorActionPreference = 'Stop'
    foreach ($f in @('${path.join(REPO_ROOT, 'install.ps1').replace(/'/g, "''")}', '${path.join(REPO_ROOT, 'i.ps1').replace(/'/g, "''")}')) {
      $t = $null; $e = $null
      [void][System.Management.Automation.Language.Parser]::ParseFile($f, [ref]$t, [ref]$e)
      if ($e -and $e.Count -gt 0) {
        $e | ForEach-Object { Write-Error "$f line $($_.Extent.StartLineNumber): $($_.Message)" }
        exit 1
      }
    }
    Write-Output 'PS_OK'
  `;
  const psRes = spawnSync(psRunner, ['-NoProfile', '-Command', checkCmd], { encoding: 'utf8' });
  if (psRes.error && psRes.error.code === 'ENOENT') {
    // Non-Windows without pwsh: skip AST check
  } else {
    assert.equal(psRes.status, 0, psRes.stderr || psRes.stdout);
    assert.ok(psRes.stdout.includes('PS_OK'));
  }

  // 5. Bash syntax check if bash is available (use cwd + relative filename so WSL/Git Bash/POSIX all work)
  const bashCheck = spawnSync('bash', ['-n', 'install.sh'], { cwd: REPO_ROOT, encoding: 'utf8' });
  if (!(bashCheck.error && bashCheck.error.code === 'ENOENT')) {
    assert.equal(bashCheck.status, 0, bashCheck.stderr);
  }
  const shCheck = spawnSync('sh', ['-n', 'i.sh'], { cwd: REPO_ROOT, encoding: 'utf8' });
  if (!(shCheck.error && shCheck.error.code === 'ENOENT')) {
    assert.equal(shCheck.status, 0, shCheck.stderr);
  }
});

test('install.ps1 -PresetOnly does not overwrite unspecified boolean flags in prefs.json', () => {
  if (process.platform !== 'win32') return;
  const tmp = makeTmpDir('aurora-ps1-');
  const prefsPath = path.join(tmp, 'prefs.json');
  try {
    // Seed prefs with pixel=true, doppler=true, lowRed=false
    fs.writeFileSync(
      prefsPath,
      JSON.stringify({
        bar: 'pcb', badge: 'atom', badgePos: 'mid', tpsMeter: 'ecg',
        pixel: true, palette: 'nord', lowRed: false, doppler: true, phaseShift: false, cycle: true,
        telemetry: false, taskbar: true, saved: { k: 'P:pcb/atom-m/ecg/dc@nord' },
      }, null, 2),
      'utf8',
    );
    const res = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(REPO_ROOT, 'install.ps1'), '-PresetOnly', '-Bar', 'gears'],
      { env: { ...process.env, AURORA_PREFS_PATH: prefsPath }, encoding: 'utf8' },
    );
    assert.equal(res.status, 0, res.stderr || res.stdout);
    const updated = JSON.parse(fs.readFileSync(prefsPath, 'utf8'));
    assert.equal(updated.bar, 'gears');
    assert.equal(updated.pixel, true, 'pixel must not be clobbered when -Pixel/-Vector not passed');
    assert.equal(updated.doppler, true, 'doppler must not be clobbered');
    assert.equal(updated.lowRed, false, 'lowRed must not be clobbered');
    assert.equal(updated.cycle, true, 'cycle must not be clobbered');
    assert.equal(updated.palette, 'nord', 'palette must not be clobbered');
    assert.equal(updated.telemetry, false, 'telemetry must not be clobbered');
    assert.equal(updated.taskbar, true, 'taskbar must not be clobbered');
    assert.equal(updated.saved.k, 'P:pcb/atom-m/ecg/dc@nord');

    // Explicit -Vector switches pixel to false while keeping other flags; legacy alias -Palette amber -> corona
    const res2 = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(REPO_ROOT, 'install.ps1'), '-PresetOnly', '-Vector', '-Palette', 'amber', '-BarMode', 'used'],
      { env: { ...process.env, AURORA_PREFS_PATH: prefsPath }, encoding: 'utf8' },
    );
    assert.equal(res2.status, 0, res2.stderr || res2.stdout);
    const updated2 = JSON.parse(fs.readFileSync(prefsPath, 'utf8'));
    assert.equal(updated2.pixel, false);
    assert.equal(updated2.palette, 'corona');
    assert.equal(updated2.barMode, 'used');
    assert.equal(updated2.doppler, true);

    // Explicit new aurora spectrum palette -Palette sakura
    const res3 = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(REPO_ROOT, 'install.ps1'), '-PresetOnly', '-Palette', 'sakura'],
      { env: { ...process.env, AURORA_PREFS_PATH: prefsPath }, encoding: 'utf8' },
    );
    assert.equal(res3.status, 0, res3.stderr || res3.stdout);
    const updated3 = JSON.parse(fs.readFileSync(prefsPath, 'utf8'));
    assert.equal(updated3.palette, 'sakura');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('7 aurora spectrum palettes exact RGB match spec/theme-manifest.json, legacy aliases, and COLORFGBG/auto rules', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'spec', 'theme-manifest.json'), 'utf8'));
  assert.equal(manifest.palettes.length, 7);
  assert.deepEqual(
    manifest.palettes.map((p) => p.id),
    ['aurora', 'borealis', 'corona', 'glacier', 'sakura', 'mono', 'latte'],
  );
  assert.deepEqual(manifest.paletteAliases, { amber: 'corona', nord: 'glacier' });
  for (const p of manifest.palettes) {
    const t = aurora.COLOR_THEMES[p.id];
    assert.ok(t, `missing palette ${p.id} in cli/aurora.cjs`);
    assert.deepEqual(t.barStops, p.stops, `${p.id}.barStops mismatch`);
    assert.deepEqual(t.dangerStops, p.danger, `${p.id}.dangerStops mismatch`);
    assert.deepEqual(t.ecgBarStops, p.ecg, `${p.id}.ecgBarStops mismatch`);
    assert.deepEqual(t.barEmpty, p.dim, `${p.id}.barEmpty (dim) mismatch`);
    assert.deepEqual(t.barTip, p.tip, `${p.id}.barTip (tip) mismatch`);
  }
  // Explicitly verify mono keeps crimson dangerStops and latte.barEmpty is darkened [134,138,156]
  assert.deepEqual(aurora.COLOR_THEMES.mono.dangerStops[0], [243, 139, 168]);
  assert.deepEqual(aurora.COLOR_THEMES.latte.barEmpty, [134, 138, 156]);

  // Legacy palette aliases resolve cleanly
  assert.equal(aurora.normalizePaletteId('amber'), 'corona');
  assert.equal(aurora.normalizePaletteId('NORD'), 'glacier');
  assert.equal(aurora.resolvePaletteName('amber'), 'corona');
  assert.equal(aurora.resolvePaletteName('nord'), 'glacier');
  assert.equal(aurora.normalizePrefs({ palette: 'amber' }).palette, 'corona');
  assert.equal(aurora.normalizePrefs({ palette: 'nord' }).palette, 'glacier');

  // COLORFGBG detection edge cases
  assert.equal(aurora.resolvePaletteName('auto', { COLORFGBG: '15;16' }), 'aurora');
  assert.equal(aurora.resolvePaletteName('auto', { COLORFGBG: '15;232' }), 'aurora');
  assert.equal(aurora.resolvePaletteName('auto', { COLORFGBG: '0;15;' }), 'latte');
  assert.equal(aurora.resolvePaletteName('auto', { COLORFGBG: '0;11' }), 'latte');
  assert.equal(aurora.resolvePaletteName('auto', { COLORFGBG: '0;231' }), 'latte');
  assert.equal(aurora.resolvePaletteName('auto', { COLORFGBG: '0;244' }), 'latte');
  assert.equal(aurora.resolvePaletteName('auto', { COLORFGBG: '15;243' }), 'aurora');
  assert.equal(aurora.resolvePaletteName('auto', { AURORA_THEME: 'light', COLORFGBG: '15;0' }), 'latte');
  assert.equal(aurora.resolvePaletteName('auto', { TERM_THEME: 'dark', COLORFGBG: '0;15' }), 'aurora');
});

test('aurora render: null stdin resilience, cols=20 long effort no-overflow, and barMode drain vs used', () => {
  const tmp = makeTmpDir('aurora-edge-');
  const prefsFile = path.join(tmp, 'prefs.json');
  const env = { AURORA_PREFS_PATH: prefsFile, AURORA_HOME: tmp };
  try {
    // echo null | aurora render must never crash
    const nullRes = runCli(['render', '--cols', '80'], { env, input: 'null\n', cwd: tmp });
    assert.equal(nullRes.status, 0, nullRes.stderr);
    assert.equal(nullRes.stdout.replace(/\r?\n$/, '').split('\n').length, 2);
    assert.equal(aurora.renderStatusline(null, { env, cwd: tmp }).split('\n').length, 2);

    // cols=20 with overly long effort must not overflow 20 columns
    const tightOut = aurora.renderStatusline(
      { model: 'claude-opus-4-6-extended', effort: 'super-extremely-long-effort-value', context_pct: 55, tokens: 90000, max_tokens: 200000 },
      { cols: 20, env, cwd: tmp },
    );
    const tightLines = tightOut.split('\n');
    assert.equal(tightLines.length, 2);
    for (const ln of tightLines) {
      assert.ok(stripVTControlCharacters(ln).length <= 20, `overflowed 20 cols: "${stripVTControlCharacters(ln)}"`);
    }

    // barMode drain vs used: via CLI `aurora fill used` / `aurora drain` and render comparison
    let r = runCli(['fill', 'used'], { env });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(fs.readFileSync(prefsFile, 'utf8')).barMode, 'used');
    r = runCli(['drain'], { env });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(fs.readFileSync(prefsFile, 'utf8')).barMode, 'drain');
    r = runCli(['used'], { env });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(fs.readFileSync(prefsFile, 'utf8')).barMode, 'used');

    const payload = { model: 'claude-opus-4-6', context_pct: 20, tokens: 40000, max_tokens: 200000, tps: 50, working: true };
    const drainOut = stripVTControlCharacters(
      aurora.renderStatusline(payload, { cols: 100, nowMs: 1000, prefs: { ...aurora.DEFAULT_PREFS, bar: 'vernier', barMode: 'drain' }, ignoreLocalOverride: true }),
    );
    const usedOut = stripVTControlCharacters(
      aurora.renderStatusline(payload, { cols: 100, nowMs: 1000, prefs: { ...aurora.DEFAULT_PREFS, bar: 'vernier', barMode: 'used' }, ignoreLocalOverride: true }),
    );
    assert.ok(drainOut.includes('20%'));
    assert.ok(usedOut.includes('20%'));
    const countLitVernier = (s) => [...s].filter((ch) => {
      const cp = ch.codePointAt(0);
      return cp === 0xe9a0 || cp === 0xe9a1 || cp === 0xe9a2;
    }).length;
    const countEmptyVernier = (s) => [...s].filter((ch) => ch.codePointAt(0) === 0xe9a3).length;
    assert.ok(countLitVernier(drainOut) > countLitVernier(usedOut), 'drain at 20% used should have more lit cells than used mode');
    assert.ok(countEmptyVernier(usedOut) > countEmptyVernier(drainOut), 'used at 20% used should have more empty cells than drain mode');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Codex TOML merger/remover preserves [[projects]], quoted headers, multiline [tui] arrays, subtables, and Python path in doctor --fix', () => {
  const sampleToml = [
    'model = "gpt-5"',
    '',
    '[tui]',
    'status_line_provider = { server = "old", tool = "old" }',
    'status_line_provider = { server = "dup", tool = "dup" }',
    '',
    '[tui]',
    'status_line = [',
    '  "model",',
    '  "reasoning",',
    '  "provider",',
    ']',
    '',
    '[mcp_servers."aurora"]',
    "command = 'C:\\CustomPy\\python.exe'",
    "args = ['-I', '-B', '-u', 'old.py']",
    '',
    '[mcp_servers.aurora.env]',
    'FOO = "bar"',
    '',
    '[[projects]]',
    'path = "/repo/alpha"',
    'trust = true',
    '',
    '[mcp_servers.other]',
    'command = "node"',
    '',
  ].join('\n');

  const merged = aurora.mergeCodexToml(sampleToml, 'C:\\CustomPy\\python.exe', 'C:\\Users\\demo\\.codex\\aurora-statusline.py');
  const info = aurora.inspectCodexToml(merged);
  assert.equal(info.tuiCount, 1);
  assert.equal(info.hasDuplicateTui, false);
  assert.equal(info.hasProvider, true);
  assert.equal(info.hasMcpAurora, true);
  assert.equal((merged.match(/status_line_provider\s*=/g) || []).length, 1, 'duplicate status_line_provider must be collapsed to 1');
  assert.ok(merged.includes('status_line = [\n  "model",\n  "reasoning",\n  "provider",\n]'), 'multiline array in duplicate [tui] must be preserved intact');
  assert.ok(merged.includes('[[projects]]\npath = "/repo/alpha"\ntrust = true'), '[[projects]] must never be swallowed');
  assert.ok(merged.includes('[mcp_servers.other]\ncommand = "node"'));

  const removed = aurora.removeCodexAuroraFromToml(merged);
  assert.ok(!removed.includes('[mcp_servers.aurora]'));
  assert.ok(!removed.includes('[mcp_servers.aurora.env]'), 'subtable [mcp_servers.aurora.env] must be removed on uninstall');
  assert.ok(!removed.includes('status_line_provider'));
  assert.ok(removed.includes('[[projects]]\npath = "/repo/alpha"\ntrust = true'), '[[projects]] must survive removal');
  assert.ok(removed.includes('[mcp_servers.other]\ncommand = "node"'));

  // doctor --fix must preserve existing custom Python path in [mcp_servers.aurora]
  const tmp = makeTmpDir('aurora-doc-py-');
  try {
    const codexDir = path.join(tmp, '.codex');
    fs.mkdirSync(codexDir, { recursive: true });
    fs.writeFileSync(path.join(codexDir, 'aurora-statusline.py'), '# stub\n');
    const cfgPath = path.join(codexDir, 'config.toml');
    fs.writeFileSync(cfgPath, sampleToml, 'utf8');
    aurora.runDoctor({ fix: true, env: { AURORA_HOME: tmp, AURORA_FONT_DIR: path.join(REPO_ROOT, 'font') } });
    const fixed = fs.readFileSync(cfgPath, 'utf8');
    assert.ok(fixed.includes("command = 'C:\\CustomPy\\python.exe'"), `doctor --fix overwrote custom Python path:\n${fixed}`);
    assert.ok(fixed.includes('[[projects]]'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('aurora on|off resilience: preserves user non-Aurora statusLine and handles env: null / broken JSON', () => {
  const tmp = makeTmpDir('aurora-resil-');
  const env = { AURORA_HOME: tmp };
  try {
    const ccDir = path.join(tmp, '.claude');
    fs.mkdirSync(path.join(ccDir, 'plugins', 'local', 'aurora-statusline'), { recursive: true });
    const ccSettings = path.join(ccDir, 'settings.json');
    // Custom non-Aurora statusLine + env: null
    fs.writeFileSync(ccSettings, JSON.stringify({
      env: null,
      statusLine: { type: 'command', command: 'python3 /opt/my-tools/statusline.py' },
    }, null, 2));
    assert.equal(aurora.toggleClient(false, 'claude', env).ok, true);
    const afterOff = JSON.parse(fs.readFileSync(ccSettings, 'utf8'));
    assert.equal(afterOff.statusLine.command, 'python3 /opt/my-tools/statusline.py', 'must not delete custom non-Aurora statusLine');

    // Enabling with env: null must not crash
    assert.equal(aurora.toggleClient(true, 'claude', env).ok, true);
    const afterOn = JSON.parse(fs.readFileSync(ccSettings, 'utf8'));
    assert.ok(afterOn.env.CLAUDE_CODE_PLUGIN_DIRS.includes('aurora-statusline'));

    // Broken JSON returns ok: false without throwing
    fs.writeFileSync(ccSettings, '{ broken json');
    const bad = aurora.toggleClient(false, 'claude', env);
    assert.equal(bad.ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('i.ps1 colon argument forwarding (-Pixel:$false, -Preset:cyber, -BarMode:used) and install.ps1 has no host-killing exit 0', () => {
  const ps1Text = fs.readFileSync(path.join(REPO_ROOT, 'install.ps1'), 'utf8');
  assert.equal(/^\s*exit\b/m.test(ps1Text), false, 'install.ps1 must use return instead of top-level exit');

  if (process.platform !== 'win32') return;
  const ips1Path = path.join(REPO_ROOT, 'i.ps1');
  const testPs = `
    $ErrorActionPreference = 'Continue'
    $src = [System.IO.File]::ReadAllText('${ips1Path.replace(/'/g, "''")}', [System.Text.Encoding]::ASCII)
    # Replace download block with a local probe scriptblock that emits JSON of bound params
    $dummy = @'
param(
  [switch]$Pixel,
  [string]$Preset = '',
  [string]$BarMode = ''
)
[pscustomobject]@{
  Pixel = [bool]$Pixel
  HasPixel = $PSBoundParameters.ContainsKey('Pixel')
  Preset = $Preset
  BarMode = $BarMode
} | ConvertTo-Json -Compress
'@
    $patched = [regex]::Replace($src, '(?s)\\$code = \\$null.*?if \\(-not \\$code\\) \\{.*?\\}', ('$code = @''' + "\`n" + $dummy + "\`n" + '''@'))
    $sb = [scriptblock]::Create($patched)
    $out = & $sb -Pixel:$false -Preset:cyber -BarMode:used
    Write-Output "EAP=$ErrorActionPreference"
    Write-Output "JSON=$out"
  `;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', testPs], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.ok(r.stdout.includes('EAP=Continue'), `i.ps1 polluted caller ErrorActionPreference:\n${r.stdout}`);
  const m = r.stdout.match(/JSON=(\{.*\})/);
  assert.ok(m, `missing JSON output:\n${r.stdout}`);
  const parsed = JSON.parse(m[1]);
  assert.equal(parsed.Pixel, false, '-Pixel:$false must forward as false');
  assert.equal(parsed.HasPixel, true);
  assert.equal(parsed.Preset, 'cyber');
  assert.equal(parsed.BarMode, 'used');
});

test('Sandboxed E2E install.ps1 -> verify TOML/VSCode/Cursor/NerdFont/REG_EXPAND_SZ/aurora.cmd -> uninstall', () => {
  if (process.platform !== 'win32') return;
  const tmp = makeTmpDir('aurora-e2e-win-');
  const homeDir = path.join(tmp, 'home');
  const appData = path.join(tmp, 'AppData', 'Roaming');
  const localAppData = path.join(tmp, 'AppData', 'Local');
  const regRootSub = `Software\\AuroraStatuslineTest_${process.pid}_${Date.now().toString(36)}`;
  const fontRegKey = `HKCU:\\${regRootSub}\\Fonts`;
  const envRegSubKey = `${regRootSub}\\Environment`;

  const cleanupReg = () => {
    spawnSync('powershell.exe', [
      '-NoProfile', '-Command',
      `Remove-Item -LiteralPath 'HKCU:\\${regRootSub}' -Recurse -Force -ErrorAction SilentlyContinue`,
    ], { encoding: 'utf8' });
  };

  try {
    // Seed sandboxed environment: REG_EXPAND_SZ Path, Codex TOML with [[projects]] + dup [tui] multiline array, VS Code JSONC with comments + Nerd Font, Cursor dir without settings.json
    const seedRegCmd = `
      $k = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('${envRegSubKey}')
      $k.SetValue('Path', '%USERPROFILE%\\custom\\bin', [Microsoft.Win32.RegistryValueKind]::ExpandString)
      $k.Dispose()
    `;
    const seedRes = spawnSync('powershell.exe', ['-NoProfile', '-Command', seedRegCmd], { encoding: 'utf8' });
    assert.equal(seedRes.status, 0, seedRes.stderr);

    const codexDir = path.join(homeDir, '.codex');
    fs.mkdirSync(codexDir, { recursive: true });
    const codexTomlPath = path.join(codexDir, 'config.toml');
    fs.writeFileSync(codexTomlPath, [
      'model = "gpt-5"',
      '[tui]',
      'status_line_provider = { server = "old", tool = "old" }',
      '[tui]',
      'status_line = [',
      '  "model",',
      '  "reasoning",',
      ']',
      '[[projects]]',
      'path = "/work/demo"',
      '',
    ].join('\n'), 'utf8');

    const vscodeDir = path.join(appData, 'Code', 'User');
    fs.mkdirSync(vscodeDir, { recursive: true });
    const vscodeSettings = path.join(vscodeDir, 'settings.json');
    fs.writeFileSync(vscodeSettings, [
      '{',
      '  // keep this comment!',
      '  "editor.fontSize": 14,',
      '  "terminal.integrated.fontFamily": "JetBrainsMono Nerd Font,",',
      '}',
      '',
    ].join('\n'), 'utf8');

    const cursorDir = path.join(appData, 'Cursor', 'User');
    fs.mkdirSync(cursorDir, { recursive: true });
    const cursorSettings = path.join(cursorDir, 'settings.json');

    const env = {
      ...process.env,
      AURORA_HOME: homeDir,
      USERPROFILE: homeDir,
      APPDATA: appData,
      LOCALAPPDATA: localAppData,
      AURORA_PREFS_PATH: '',
      AURORA_FONT_REG_KEY: fontRegKey,
      AURORA_ENV_REG_SUBKEY: envRegSubKey,
    };

    // 1. Install
    const instRes = spawnSync(
      'powershell.exe',
      [
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(REPO_ROOT, 'install.ps1'),
        '-SkipWT', '-Only', 'claude,codex,agy', '-BarMode', 'used', '-Palette', 'nord',
      ],
      { env, encoding: 'utf8' },
    );
    assert.equal(instRes.status, 0, instRes.stderr || instRes.stdout);

    // Verify aurora.cmd uses relative path %~dp0..\aurora.cjs and runs cleanly
    const cmdPath = path.join(localAppData, 'aurora-statusline', 'bin', 'aurora.cmd');
    assert.ok(fs.existsSync(cmdPath), 'aurora.cmd not created');
    const cmdText = fs.readFileSync(cmdPath, 'utf8');
    assert.ok(cmdText.includes('%~dp0..\\aurora.cjs'), `aurora.cmd must use relative path:\n${cmdText}`);
    const cmdRun = spawnSync('cmd.exe', ['/c', cmdPath, '--version'], { env, encoding: 'utf8' });
    assert.equal(cmdRun.status, 0, cmdRun.stderr || cmdRun.stdout);
    assert.ok(cmdRun.stdout.includes('aurora v2.2'));

    // Verify REG_EXPAND_SZ preserved %USERPROFILE%\custom\bin unexpanded
    const checkRegCmd = `
      $k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('${envRegSubKey}', $false)
      $kind = $k.GetValueKind('Path').ToString()
      $val = $k.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
      $k.Dispose()
      Write-Output "KIND=$kind"
      Write-Output "VAL=$val"
    `;
    const regAfterInst = spawnSync('powershell.exe', ['-NoProfile', '-Command', checkRegCmd], { encoding: 'utf8' });
    assert.equal(regAfterInst.status, 0, regAfterInst.stderr);
    assert.ok(regAfterInst.stdout.includes('KIND=ExpandString'), regAfterInst.stdout);
    assert.ok(regAfterInst.stdout.includes('%USERPROFILE%\\custom\\bin'), `REG_EXPAND_SZ was expanded! ${regAfterInst.stdout}`);
    assert.ok(regAfterInst.stdout.includes(path.join(localAppData, 'aurora-statusline', 'bin')), regAfterInst.stdout);

    // Verify VS Code preserved comment, placed 'ScienceLabBar' BEFORE Nerd Font, no trailing/double comma, no \u0027
    const vsAfter = fs.readFileSync(vscodeSettings, 'utf8');
    assert.ok(vsAfter.includes('// keep this comment!'), `VS Code comment was stripped:\n${vsAfter}`);
    assert.ok(!vsAfter.includes('\\u0027'), `VS Code settings polluted with \\u0027:\n${vsAfter}`);
    const vsParsed = aurora.parseJsonC(vsAfter);
    assert.equal(vsParsed['terminal.integrated.fontFamily'], "'ScienceLabBar', JetBrainsMono Nerd Font");

    // Verify Cursor default font written without \u0027
    const curAfter = fs.readFileSync(cursorSettings, 'utf8');
    assert.ok(!curAfter.includes('\\u0027'));
    assert.equal(aurora.parseJsonC(curAfter)['terminal.integrated.fontFamily'], "Consolas, 'ScienceLabBar'");

    // Verify Codex TOML merged cleanly and kept [[projects]] + multiline status_line
    const tomlAfter = fs.readFileSync(codexTomlPath, 'utf8');
    assert.ok(tomlAfter.includes('[[projects]]\npath = "/work/demo"'), tomlAfter);
    assert.ok(tomlAfter.includes('status_line = [\n  "model",\n  "reasoning",\n]'), tomlAfter);
    assert.ok(tomlAfter.includes('[mcp_servers.aurora]'), tomlAfter);

    // Verify prefs.json got barMode=used & palette=glacier (mapped from legacy alias -Palette nord)
    const prefsFile = path.join(homeDir, '.claude', 'plugins', 'local', 'aurora-statusline', 'prefs.json');
    const savedPrefs = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    assert.equal(savedPrefs.barMode, 'used');
    assert.equal(savedPrefs.palette, 'glacier');

    // 2. Uninstall in same sandbox
    const uninstRes = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(REPO_ROOT, 'install.ps1'), '-Uninstall', '-SkipWT'],
      { env, encoding: 'utf8' },
    );
    assert.equal(uninstRes.status, 0, uninstRes.stderr || uninstRes.stdout);

    // Verify Codex [[projects]] survived and Aurora blocks gone
    const tomlAfterUninst = fs.readFileSync(codexTomlPath, 'utf8');
    assert.ok(tomlAfterUninst.includes('[[projects]]\npath = "/work/demo"'), tomlAfterUninst);
    assert.ok(!tomlAfterUninst.includes('[mcp_servers.aurora]'), tomlAfterUninst);
    assert.ok(!tomlAfterUninst.includes('status_line_provider'), tomlAfterUninst);

    // Verify VS Code reverted while keeping comment
    const vsAfterUninst = fs.readFileSync(vscodeSettings, 'utf8');
    assert.ok(vsAfterUninst.includes('// keep this comment!'), vsAfterUninst);
    assert.equal(aurora.parseJsonC(vsAfterUninst)['terminal.integrated.fontFamily'], 'JetBrainsMono Nerd Font');

    // Verify Cursor auto-default removed
    const curAfterUninst = aurora.parseJsonC(fs.readFileSync(cursorSettings, 'utf8'));
    assert.equal(curAfterUninst['terminal.integrated.fontFamily'], undefined);

    // Verify REG_EXPAND_SZ cleaned aurora bin while keeping %USERPROFILE%\custom\bin unexpanded
    const regAfterUninst = spawnSync('powershell.exe', ['-NoProfile', '-Command', checkRegCmd], { encoding: 'utf8' });
    assert.ok(regAfterUninst.stdout.includes('KIND=ExpandString'), regAfterUninst.stdout);
    assert.ok(regAfterUninst.stdout.includes('%USERPROFILE%\\custom\\bin'), regAfterUninst.stdout);
    assert.ok(!regAfterUninst.stdout.includes('aurora-statusline'), regAfterUninst.stdout);
    assert.equal(fs.existsSync(path.join(localAppData, 'aurora-statusline')), false);
  } finally {
    cleanupReg();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('install.sh static hygiene (no dead FONT_NAME/_try) and sandboxed --dry-run / --preset-only / full install+uninstall E2E', () => {
  const shText = fs.readFileSync(path.join(REPO_ROOT, 'install.sh'), 'utf8');
  assert.equal(/\bFONT_NAME=/.test(shText), false, 'install.sh must not define unused FONT_NAME');
  assert.equal(/\b_try\b/.test(shText), false, 'install.sh must not define unused _try loop var');

  // Locate Git Bash dynamically on Windows (via where.exe git -> ../bin/bash.exe) or bash on Unix
  let bashBin = 'bash';
  if (process.platform === 'win32') {
    const candidates = ['C:\\Program Files\\Git\\bin\\bash.exe', 'C:\\Program Files\\Git\\usr\\bin\\bash.exe'];
    const wg = spawnSync('where.exe', ['git.exe'], { encoding: 'utf8' });
    if (wg.status === 0 && wg.stdout) {
      for (const line of wg.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
        const gitRoot = path.resolve(path.dirname(line), '..');
        candidates.unshift(path.join(gitRoot, 'bin', 'bash.exe'), path.join(gitRoot, 'usr', 'bin', 'bash.exe'));
      }
    }
    bashBin = candidates.find((p) => fs.existsSync(p)) || '';
  }
  assert.ok(bashBin, 'expected bash binary to be available for install.sh sandbox E2E');

  const tmp = makeTmpDir('aurora-e2e-sh-');
  try {
    const toPosix = (p) => (process.platform === 'win32'
      ? '/' + p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => d.toLowerCase())
      : p);
    const homePosix = toPosix(tmp);
    const prefsFile = path.join(tmp, 'prefs.json');
    const baseEnv = {
      ...process.env,
      HOME: homePosix,
      USERPROFILE: tmp,
      XDG_CONFIG_HOME: `${homePosix}/.config`,
      XDG_DATA_HOME: `${homePosix}/.local/share`,
      AURORA_PREFS_PATH: process.platform === 'win32' ? prefsFile : toPosix(prefsFile),
    };

    // 1. --dry-run
    const dry = spawnSync(bashBin, ['install.sh', '--dry-run', '--only', 'codex', '--bar-mode', 'used'], { cwd: REPO_ROOT, env: baseEnv, encoding: 'utf8' });
    assert.equal(dry.status, 0, dry.stderr || dry.stdout);
    assert.ok(dry.stdout.includes('[DryRun]'));

    // 2. --preset-only --bar-mode used --palette amber (legacy alias -> corona) and --palette borealis
    const pre = spawnSync(bashBin, ['install.sh', '--preset-only', '--bar-mode', 'used', '--palette', 'amber', '--bar', 'gears'], { cwd: REPO_ROOT, env: baseEnv, encoding: 'utf8' });
    assert.equal(pre.status, 0, pre.stderr || pre.stdout);
    const saved = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    assert.equal(saved.barMode, 'used');
    assert.equal(saved.palette, 'corona');
    assert.equal(saved.bar, 'gears');

    const pre2 = spawnSync(bashBin, ['install.sh', '--preset-only', '--palette', 'borealis'], { cwd: REPO_ROOT, env: baseEnv, encoding: 'utf8' });
    assert.equal(pre2.status, 0, pre2.stderr || pre2.stdout);
    assert.equal(JSON.parse(fs.readFileSync(prefsFile, 'utf8')).palette, 'borealis');

    // 3. Full sandboxed install -> verify -> uninstall (with env: null in Claude, [[projects]] + multiline [tui] in Codex, Nerd Font in VS Code, and Ghostty CRLF config)
    fs.mkdirSync(path.join(tmp, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.claude', 'settings.json'), JSON.stringify({ env: null }, null, 2));

    fs.mkdirSync(path.join(tmp, '.codex'), { recursive: true });
    const codexToml = path.join(tmp, '.codex', 'config.toml');
    fs.writeFileSync(codexToml, [
      '[tui]',
      'status_line_provider = { server = "old", tool = "old" }',
      '[tui]',
      'status_line = [',
      '  "model",',
      '  "reasoning",',
      ']',
      '[[projects]]',
      'path = "/repo/unix-demo"',
      '',
    ].join('\n'));

    const ghosttyCfg = path.join(tmp, '.config', 'ghostty', 'config');
    fs.mkdirSync(path.dirname(ghosttyCfg), { recursive: true });
    fs.writeFileSync(ghosttyCfg, 'font-size = 13\r\nfont-codepoint-map = U+E900-U+EC8F=ScienceLabBar\r\n');

    const e2eEnv = { ...baseEnv, AURORA_PREFS_PATH: '' };
    const inst = spawnSync(bashBin, ['install.sh', '--only', 'claude,codex,agy', '--bar-mode', 'used', '--palette', 'nord'], { cwd: REPO_ROOT, env: e2eEnv, encoding: 'utf8' });
    assert.equal(inst.status, 0, inst.stderr || inst.stdout);

    // Verify Claude settings survived env: null
    const ccAfter = JSON.parse(fs.readFileSync(path.join(tmp, '.claude', 'settings.json'), 'utf8'));
    assert.ok(ccAfter.env && ccAfter.env.CLAUDE_CODE_PLUGIN_DIRS.includes('aurora-statusline'));

    // Verify Codex TOML kept [[projects]] and multiline status_line
    const cxAfter = fs.readFileSync(codexToml, 'utf8');
    assert.ok(cxAfter.includes('[[projects]]\npath = "/repo/unix-demo"'), cxAfter);
    assert.ok(cxAfter.includes('status_line = [\n  "model",\n  "reasoning",\n]'), cxAfter);

    // Verify Ghostty CRLF block upgraded cleanly
    const ghAfter = fs.readFileSync(ghosttyCfg, 'utf8');
    assert.ok(ghAfter.includes('font-codepoint-map = U+E900-U+EF59=ScienceLabBar'), ghAfter);
    assert.ok(!ghAfter.includes('U+E900-U+EC8F'), ghAfter);

    // Verify aurora wrapper uses single-quoted paths
    const wrapper = fs.readFileSync(path.join(tmp, '.local', 'bin', 'aurora'), 'utf8');
    assert.ok(wrapper.includes("aurora.cjs'"), `expected single-quoted wrapper:\n${wrapper}`);

    // 4. Uninstall cleanly
    const uninst = spawnSync(bashBin, ['install.sh', '--uninstall'], { cwd: REPO_ROOT, env: e2eEnv, encoding: 'utf8' });
    assert.equal(uninst.status, 0, uninst.stderr || uninst.stdout);
    const cxUninst = fs.readFileSync(codexToml, 'utf8');
    assert.ok(cxUninst.includes('[[projects]]\npath = "/repo/unix-demo"'), cxUninst);
    assert.ok(!cxUninst.includes('[mcp_servers.aurora]'), cxUninst);
    assert.ok(!cxUninst.includes('status_line_provider'), cxUninst);
    const ghUninst = fs.readFileSync(ghosttyCfg, 'utf8');
    assert.ok(!ghUninst.includes('ScienceLabBar'), ghUninst);
    assert.ok(ghUninst.includes('font-size = 13'), ghUninst);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('aurora demo --once renders full showcase frame and sampleDemoTelemetry ramps 0->99% and 0->120 tps', () => {
  const s0 = aurora.sampleDemoTelemetry(0);
  const s55 = aurora.sampleDemoTelemetry(55);
  const s88 = aurora.sampleDemoTelemetry(88);
  const s118 = aurora.sampleDemoTelemetry(118);
  assert.equal(s0.pct, 0);
  assert.equal(s0.tps, 0);
  assert.ok(s55.tps >= 85 && s55.tps <= 120);
  assert.ok(s88.pct >= 80);
  assert.equal(s118.pct, 0);

  const res = runCli(['demo', '--once', '--cols', '96']);
  assert.equal(res.status, 0, res.stderr);
  const plain = stripVTControlCharacters(res.stdout);
  assert.ok(plain.includes('Aurora 一键演示'), plain);
  assert.ok(plain.includes('tps'), plain);
  assert.ok(plain.includes('Space 下套皮肤'), plain);
});
