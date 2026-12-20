import importlib.util
import io
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock


REPO_ROOT = Path(__file__).resolve().parent.parent
CODEX_SCRIPT = REPO_ROOT / 'codex-cli' / 'statusline.py'


def load_codex_module():
    spec = importlib.util.spec_from_file_location('codex_statusline_mod', CODEX_SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def collect_texts(node):
    if isinstance(node, str):
        return [node]
    if not isinstance(node, dict):
        return []
    out = []
    for ch in node.get('children') or []:
        out.extend(collect_texts(ch))
    return out


def collect_colors(node):
    colors = []
    if isinstance(node, dict):
        props = node.get('props') or {}
        if 'color' in props:
            colors.append(props['color'])
        for ch in node.get('children') or []:
            colors.extend(collect_colors(ch))
    return colors


def measure_tree_lines(mod, tree):
    """Compute (line1_width, line2_width, total_width) for the two-line statusline layout tree.

    Because the outer layout is `row(column(l1, l2), right_block)`, the true rendered
    width is governed by max(l1, l2) + outer_gap + max(r1, r2) + pad_extra.
    """
    def node_w(n):
        if isinstance(n, str):
            return mod.width(n)
        if not isinstance(n, dict):
            return 0
        t = n.get('type')
        children = n.get('children') or []
        if t == 'text':
            return sum(node_w(c) for c in children)
        if t == 'row':
            gap = (n.get('props') or {}).get('gap', 1) or 0
            ws = [node_w(c) for c in children]
            return sum(ws) + (gap * (len(ws) - 1) if len(ws) > 1 else 0)
        return 0

    if tree.get('type') == 'col':
        rows = tree.get('children') or []
        w1, w2 = node_w(rows[0]), node_w(rows[1])
        return w1, w2, max(w1, w2)

    outer_gap = (tree.get('props') or {}).get('gap', 2)
    left_col, right_block = tree['children']
    l1, l2 = left_col['children']
    if right_block.get('type') == 'row':
        r_col, r_pad = right_block['children']
        r_gap = (right_block.get('props') or {}).get('gap', 1)
        pad_extra = r_gap + node_w(r_pad)
        r1, r2 = r_col['children']
    else:
        pad_extra = 0
        r1, r2 = right_block['children']

    l1_w = node_w(l1)
    l2_w = node_w(l2)
    r1_w = node_w(r1)
    r2_w = node_w(r2)
    right_col_w = max(r1_w, r2_w)
    w1 = l1_w + (outer_gap + r1_w if r1_w > 0 else 0) + pad_extra
    w2 = l2_w + (outer_gap + r2_w if r2_w > 0 else 0) + pad_extra
    total_w = max(l1_w, l2_w) + (outer_gap + right_col_w if right_col_w > 0 else 0) + pad_extra
    return w1, w2, total_w


class TestCodexStatusline(unittest.TestCase):
    def setUp(self):
        self.mod = load_codex_module()
        self.tmpdir = tempfile.TemporaryDirectory()
        self.tmp_path = Path(self.tmpdir.name)
        self.prefs_file = self.tmp_path / 'prefs.json'
        self._env_patch = mock.patch.dict(os.environ, {'AURORA_PREFS_PATH': str(self.prefs_file)}, clear=False)
        self._env_patch.start()

    def tearDown(self):
        self._env_patch.stop()
        self.tmpdir.cleanup()

    def test_explicit_null_json_fields_never_crash(self):
        null_states = [
            None,
            {},
            {'thread': None, 'config': None, 'cwd': None, 'workspace': None},
            {
                'thread': {
                    'id': None,
                    'model': None,
                    'agent': None,
                    'usage': None,
                },
            },
            {
                'thread': {
                    'id': '12345678-1234-1234-1234-123456789abc',
                    'model': {
                        'id': None,
                        'display_name': None,
                        'provider': None,
                        'reasoning_level': None,
                    },
                    'agent': {'state': None},
                    'usage': {
                        'context': {
                            'context_window_size': None,
                            'used_tokens': None,
                            'used_percentage': None,
                        },
                        'total': {
                            'total_input_tokens': None,
                            'output_tokens': None,
                            'cache_read_input_tokens': None,
                        },
                    },
                },
                'config': {'profile': None},
            },
        ]
        for st in null_states:
            tree = self.mod.render(st)
            self.assertIsInstance(tree, dict)
            self.assertIn('children', tree)

        # respond() with null _meta / null params
        res = self.mod.respond('resources/read', {'uri': self.mod.URI, '_meta': None})
        self.assertIn('contents', res)
        res2 = self.mod.respond('ping', None)
        self.assertEqual(res2, {})

        # Rates.event() with explicit null token values
        r = self.mod.Rates()
        tur_null = (
            b'{"timestamp":"2026-01-01T00:00:00Z","type":"token_usage_record","payload":'
            b'{"usage":{"input_tokens":null,"output_tokens":null,"total_tokens":null},'
            b'"thread_token_usage":{"input_tokens":null,"output_tokens":null,"cached_input_tokens":null}}}\n'
        )
        r.event(tur_null)
        tc_null = (
            b'{"timestamp":"2026-01-01T00:00:01Z","type":"event_msg","payload":{"type":"token_count","info":'
            b'{"total_token_usage":{"input_tokens":null,"output_tokens":null,"cached_input_tokens":null},'
            b'"last_token_usage":{"input_tokens":null,"output_tokens":null,"total_tokens":null}}}}\n'
        )
        r.event(tc_null)

    def test_mcp_main_loop_survives_exceptions_and_bom_utf8(self):
        # 1. Subprocess test: BOM, malformed JSON, unknown method, resources/read (no \uXXXX bloat), ping
        requests = [
            '\ufeff{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}',
            '{not valid json',
            '{"jsonrpc":"2.0","id":2,"method":"unknown/method","params":{}}',
            json.dumps({
                'jsonrpc': '2.0',
                'id': 3,
                'method': 'resources/read',
                'params': {
                    'uri': 'ui://aurora/footer',
                    '_meta': {
                        'com.openai/codex-statusline-state': {
                            'thread': {
                                'model': {'display_name': 'gpt-5 • OpenAI', 'reasoning_level': 'high'},
                                'usage': {
                                    'context': {'context_window_size': 200000, 'used_tokens': 50000},
                                    'total': {'total_input_tokens': 50000, 'output_tokens': 1200, 'cache_read_input_tokens': 30000},
                                },
                            }
                        }
                    },
                },
            }),
            '{"jsonrpc":"2.0","id":4,"method":"ping"}',
        ]
        env = dict(os.environ)
        env['AURORA_PREFS_PATH'] = str(self.prefs_file)
        proc = subprocess.run(
            [sys.executable, '-I', '-B', '-u', str(CODEX_SCRIPT)],
            input=('\n'.join(requests) + '\n').encode('utf-8'),
            capture_output=True,
            timeout=10,
            env=env,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr.decode('utf-8', 'replace'))
        raw_lines = [ln for ln in proc.stdout.decode('utf-8').splitlines() if ln.strip()]
        self.assertEqual(len(raw_lines), 5)
        parsed = [json.loads(ln) for ln in raw_lines]
        self.assertEqual(parsed[0]['id'], 1)
        self.assertEqual(parsed[1]['error']['code'], -32700)
        self.assertEqual(parsed[2]['error']['code'], -32601)
        self.assertEqual(parsed[3]['id'], 3)
        self.assertIn('contents', parsed[3]['result'])
        # Ensure UTF-8 PUA/Unicode glyphs are not double-escaped as \\uXXXX
        self.assertNotIn('\\ue9', raw_lines[3].lower())
        self.assertEqual(parsed[4]['id'], 4)
        self.assertEqual(parsed[4]['result'], {})

        # 2. In-process test: unexpected RuntimeError inside respond() must return -32603 and keep loop alive
        stdin_bytes = (
            b'{"jsonrpc":"2.0","id":10,"method":"boom","params":{}}\n'
            b'{"jsonrpc":"2.0","id":11,"method":"ping","params":{}}\n'
        )
        fake_stdin = mock.Mock()
        fake_stdin.buffer = io.BytesIO(stdin_bytes)
        fake_stdout = io.StringIO()

        orig_respond = self.mod.respond
        def flaky_respond(method, params):
            if method == 'boom':
                raise RuntimeError('simulated crash')
            return orig_respond(method, params)

        with mock.patch.object(self.mod, 'respond', side_effect=flaky_respond), \
             mock.patch.object(sys, 'stdin', fake_stdin), \
             mock.patch.object(sys, 'stdout', fake_stdout):
            self.mod.main()

        lines = [json.loads(ln) for ln in fake_stdout.getvalue().splitlines() if ln.strip()]
        self.assertEqual(len(lines), 2)
        self.assertEqual(lines[0]['id'], 10)
        self.assertEqual(lines[0]['error']['code'], -32603)
        self.assertEqual(lines[1]['id'], 11)
        self.assertEqual(lines[1]['result'], {})

    def test_tomllib_none_fallback(self):
        cfg = self.tmp_path / 'config.toml'
        cfg.write_text(
            'profile = "work"\n'
            'model_catalog_json = "root-catalog.json"\n'
            '\n'
            '[profiles.work]\n'
            'model_catalog_json = "work-catalog.json"\n',
            encoding='utf-8',
        )
        self.mod.configured_catalog.cache_clear()
        with mock.patch.object(self.mod, 'HOME', self.tmp_path), \
             mock.patch.object(self.mod, 'tomllib', None):
            p_default = self.mod.configured_catalog(None, 1)
            self.assertEqual(p_default, self.tmp_path / 'work-catalog.json')
            p_other = self.mod.configured_catalog('other', 1)
            self.assertEqual(p_other, self.tmp_path / 'root-catalog.json')

        # Missing key returns None cleanly
        cfg.write_text('profile = "empty"\n', encoding='utf-8')
        self.mod.configured_catalog.cache_clear()
        with mock.patch.object(self.mod, 'HOME', self.tmp_path), \
             mock.patch.object(self.mod, 'tomllib', None):
            self.assertIsNone(self.mod.configured_catalog(None, 2))

    def test_narrow_screen_never_exceeds_columns(self):
        state_base = {
            'thread': {
                'model': {
                    'display_name': 'claude-opus-4-6-cc-format • Anthropic [Enterprise]',
                    'reasoning_level': 'xhigh',
                },
                'agent': {'state': 'working'},
                'usage': {
                    'context': {'context_window_size': 1000000, 'used_tokens': 420000},
                    'total': {
                        'total_input_tokens': 420000,
                        'output_tokens': 18500,
                        'cache_read_input_tokens': 310000,
                    },
                },
            }
        }
        for cols in (20, 24, 30, 32, 40, 42, 50, 55, 60, 72, 90, 120):
            st = dict(state_base, columns=cols)
            tree = self.mod.render(st)
            w1, w2, total_w = measure_tree_lines(self.mod, tree)
            self.assertLessEqual(w1, cols, f'Line 1 overflow at cols={cols}: {w1} > {cols}')
            self.assertLessEqual(w2, cols, f'Line 2 overflow at cols={cols}: {w2} > {cols}')
            self.assertLessEqual(total_w, cols, f'Cross-column overflow at cols={cols}: {total_w} > {cols}')

        # Also test when right column line 2 (active TPS + avg) is much wider than line 1 tokens
        tid = '12345678-1234-1234-1234-123456789def'
        fake_rates = self.mod.Rates()
        fake_rates.snapshot = mock.Mock(return_value=(128.4, 86.2, 0))
        with mock.patch.object(self.mod, 'speeds', return_value=fake_rates):
            for cols in (30, 40, 50, 60):
                st = {
                    'columns': cols,
                    'thread': {
                        'id': tid,
                        'model': {
                            'display_name': 'claude-opus-4-6-cc-format • Anthropic [Enterprise]',
                            'reasoning_level': 'xhigh',
                        },
                        'agent': {'state': 'working'},
                        'usage': {
                            'context': {'context_window_size': 1000000, 'used_tokens': 420000},
                            'total': {
                                'total_input_tokens': 500,
                                'output_tokens': 120,
                                'cache_read_input_tokens': 400,
                            },
                        },
                    },
                }
                tree = self.mod.render(st)
                w1, w2, total_w = measure_tree_lines(self.mod, tree)
                self.assertLessEqual(total_w, cols, f'Cross-column TPS overflow at cols={cols}: {total_w} > {cols}')

    def test_seven_palettes_aliases_and_auto(self):
        expected_ids = {'aurora', 'borealis', 'corona', 'glacier', 'sakura', 'mono', 'latte'}
        self.assertEqual(set(self.mod.PALETTES.keys()), expected_ids)

        expected_teal = {
            'aurora': '#94e2d5',
            'borealis': '#6ef2c8',
            'corona': '#ffd89e',
            'glacier': '#8ef0e8',
            'sakura': '#ffc4dd',
            'mono': '#d6e2f2',
            'latte': '#179299',
        }
        for name, hex_teal in expected_teal.items():
            pal = self.mod.resolve_palette(name)
            self.assertEqual(pal['teal'], hex_teal)
            self.prefs_file.write_text(json.dumps({'palette': name}), encoding='utf-8')
            self.mod._PREFS_CACHE['mtime'] = None
            tree = self.mod.render({
                'thread': {
                    'model': {'display_name': 'gpt-5'},
                    'usage': {'context': {'context_window_size': 200000, 'used_tokens': 20000}},
                }
            })
            self.assertIn(hex_teal, collect_colors(tree))

        # Verify full RGB contract for the 4 aurora-spectrum dark palettes
        def to_hex(rgb):
            return f'#{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}'

        expected_full = {
            'borealis': {
                'model': (236, 250, 245), 'sub': (180, 212, 206), 'dim': (130, 158, 156),
                'teal': (110, 242, 200), 'blue': (116, 215, 255), 'effort': (168, 249, 162),
                'gold': (232, 246, 176), 'green': (168, 249, 162), 'coral': (243, 139, 168),
                'bar_empty': (68, 86, 96), 'bar_tip': (242, 255, 248),
            },
            'corona': {
                'model': (245, 240, 238), 'sub': (188, 178, 202), 'dim': (148, 142, 168),
                'teal': (255, 216, 158), 'blue': (255, 155, 179), 'effort': (247, 120, 186),
                'gold': (255, 226, 168), 'green': (184, 235, 198), 'coral': (255, 118, 138),
                'bar_empty': (86, 76, 102), 'bar_tip': (255, 246, 244),
            },
            'glacier': {
                'model': (238, 244, 255), 'sub': (188, 202, 224), 'dim': (136, 152, 178),
                'teal': (142, 240, 232), 'blue': (130, 200, 255), 'effort': (196, 181, 253),
                'gold': (248, 228, 176), 'green': (166, 235, 208), 'coral': (243, 139, 168),
                'bar_empty': (72, 84, 108), 'bar_tip': (242, 248, 255),
            },
            'sakura': {
                'model': (248, 240, 248), 'sub': (202, 186, 218), 'dim': (148, 138, 168),
                'teal': (255, 196, 221), 'blue': (154, 200, 255), 'effort': (255, 146, 194),
                'gold': (252, 226, 184), 'green': (184, 238, 208), 'coral': (255, 118, 148),
                'bar_empty': (86, 76, 104), 'bar_tip': (255, 244, 252),
            },
        }
        for pid, fields in expected_full.items():
            pal = self.mod.PALETTES[pid]
            for field, rgb in fields.items():
                self.assertEqual(pal[field], to_hex(rgb), f'{pid}.{field} mismatch')

        # Legacy aliases: amber -> corona, nord -> glacier (resolve_palette & prefs.json)
        for alias, target in (('amber', 'corona'), ('nord', 'glacier'), ('AMBER', 'corona'), ('Nord', 'glacier')):
            self.assertEqual(self.mod.resolve_palette_name(alias), target)
            self.assertEqual(self.mod.resolve_palette(alias), self.mod.PALETTES[target])
            self.prefs_file.write_text(json.dumps({'palette': alias}), encoding='utf-8')
            self.mod._PREFS_CACHE['mtime'] = None
            loaded = self.mod.load_science_prefs()
            self.assertEqual(loaded['palette'], target)
            tree = self.mod.render({
                'thread': {
                    'model': {'display_name': 'gpt-5'},
                    'usage': {'context': {'context_window_size': 200000, 'used_tokens': 20000}},
                }
            })
            self.assertIn(expected_teal[target], collect_colors(tree))

        with mock.patch.dict(os.environ, {'COLORFGBG': '0;15'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'latte')
        with mock.patch.dict(os.environ, {'COLORFGBG': '15;0'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'aurora')
        with mock.patch.dict(os.environ, {'COLORFGBG': '15;8'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'aurora')

    def test_project_aurora_json_whitelist_override(self):
        self.prefs_file.write_text(json.dumps({'bar': 'pcb', 'palette': 'aurora'}), encoding='utf-8')
        proj_dir = self.tmp_path / 'proj'
        proj_dir.mkdir()
        (proj_dir / '.aurora.json').write_text(
            json.dumps({
                'preset': 'retro',
                'palette': 'nord',  # legacy alias smoothly maps to 'glacier'
                'bar': 'dna',  # explicit key overrides preset bar ('tape')
                'malicious_cmd': 'rm -rf /',
                'unknown_key': 123,
            }),
            encoding='utf-8',
        )
        prefs = self.mod.load_science_prefs(str(proj_dir))
        self.assertEqual(prefs['bar'], 'dna')
        self.assertEqual(prefs['badge'], 'radar')
        self.assertEqual(prefs['tpsMeter'], 'binary')
        self.assertTrue(prefs['pixel'])
        self.assertEqual(prefs['palette'], 'glacier')
        self.assertNotIn('malicious_cmd', prefs)
        self.assertNotIn('unknown_key', prefs)

        # Legacy alias 'amber' -> 'corona' and direct new palette 'sakura' in .aurora.json
        (proj_dir / '.aurora.json').write_text(json.dumps({'palette': 'amber'}), encoding='utf-8')
        self.assertEqual(self.mod.load_science_prefs(str(proj_dir))['palette'], 'corona')
        (proj_dir / '.aurora.json').write_text(json.dumps({'palette': 'sakura'}), encoding='utf-8')
        self.assertEqual(self.mod.load_science_prefs(str(proj_dir))['palette'], 'sakura')

        # Invalid JSON in .aurora.json is silently ignored
        bad_dir = self.tmp_path / 'bad_proj'
        bad_dir.mkdir()
        (bad_dir / '.aurora.json').write_text('{broken json', encoding='utf-8')
        prefs_bad = self.mod.load_science_prefs(str(bad_dir))
        self.assertEqual(prefs_bad['bar'], 'pcb')

    def test_atomic_save_retry_and_no_orphan_tmp(self):
        # Normal save leaves no .tmp files
        ok = self.mod.save_science_prefs({'bar': 'dna'}, self.prefs_file)
        self.assertTrue(ok)
        self.assertEqual(list(self.tmp_path.glob('*.tmp')), [])

        # Retry succeeds on 3rd attempt
        real_replace = os.replace
        calls = {'n': 0}
        def flaky_replace(src, dst):
            calls['n'] += 1
            if calls['n'] < 3:
                raise PermissionError('locked')
            return real_replace(src, dst)

        with mock.patch.object(os, 'replace', side_effect=flaky_replace):
            ok2 = self.mod.save_science_prefs({'bar': 'warp'}, self.prefs_file)
        self.assertTrue(ok2)
        self.assertEqual(calls['n'], 3)
        self.assertEqual(list(self.tmp_path.glob('*.tmp')), [])

        # Persistent failure still cleans up orphan .tmp
        with mock.patch.object(os, 'replace', side_effect=PermissionError('always locked')):
            ok3 = self.mod.save_science_prefs({'bar': 'ecg'}, self.prefs_file)
        self.assertFalse(ok3)
        self.assertEqual(list(self.tmp_path.glob('*.tmp')), [])

    def test_zero_width_characters_and_fit(self):
        for ch in ('\u200d', '\ufe0e', '\ufe0f', '\u200b'):
            self.assertEqual(self.mod.char_width(ch), 0, f'Expected 0 width for U+{ord(ch):04X}')
            self.assertEqual(self.mod.width(ch), 0)
        self.assertEqual(self.mod.width('a\u200bb'), 2)
        self.assertEqual(self.mod.width('❤️'), 2)
        self.assertEqual(self.mod.width('👨‍👩‍👧‍👦'), 2)
        fitted = self.mod.fit('🚀👨‍👩‍👧‍👦abcdef', 5)
        self.assertLessEqual(self.mod.width(fitted), 5)
        self.assertNotIn('\u200d…', fitted)

    def test_prompt_cache_warmth_cue(self):
        now = time.time()
        def render_cache_color(age_sec):
            tree = self.mod.render({
                'last_response_at': now - age_sec,
                'thread': {
                    'model': {'display_name': 'gpt-5'},
                    'usage': {
                        'context': {'context_window_size': 200000, 'used_tokens': 50000},
                        'total': {'total_input_tokens': 50000, 'output_tokens': 1000, 'cache_read_input_tokens': 40000},
                    },
                },
            })
            return collect_colors(tree)

        pal = self.mod.PALETTES['aurora']
        self.assertIn(pal['green'], render_cache_color(30))
        self.assertIn(pal['gold'], render_cache_color(260))
        # Expired (>300s) uses dim color rather than green/gold for cache hit
        self.assertNotIn(pal['green'], render_cache_color(350))

    def test_launch_catalog_fast_no_subprocess(self):
        self.mod.launch_catalog.cache_clear()
        t0 = time.perf_counter()
        self.mod.launch_catalog()
        elapsed_ms = (time.perf_counter() - t0) * 1000
        self.assertLess(elapsed_ms, 200.0, f'launch_catalog too slow: {elapsed_ms:.1f}ms')

    def test_toml_fallback_array_table_does_not_hijack_root(self):
        raw = (
            'model_catalog_json = "root-catalog.json"\n'
            '\n'
            '[[plugins]]\n'
            'profile = "hijacked"\n'
            'model_catalog_json = "plugin-hijack.json"\n'
            '\n'
            '[profiles.work]\n'
            'model_catalog_json = "work-catalog.json"\n'
            '\n'
            '[[profiles.work]]\n'
            'model_catalog_json = "array-hijack.json"\n'
        )
        self.assertEqual(self.mod._parse_toml_catalog_fallback(raw, None), 'root-catalog.json')
        self.assertEqual(self.mod._parse_toml_catalog_fallback(raw, 'work'), 'work-catalog.json')

    def test_negative_cache_read_tokens_ignored_and_clamped(self):
        tree = self.mod.render({
            'thread': {
                'model': {'display_name': 'gpt-5'},
                'usage': {
                    'context': {'context_window_size': 200000, 'used_tokens': 50000},
                    'total': {
                        'total_input_tokens': 50000,
                        'output_tokens': 1000,
                        'cache_read_input_tokens': -25000,
                    },
                },
            },
        })
        all_text = ' '.join(collect_texts(tree))
        self.assertNotIn('-50%', all_text)
        self.assertNotIn('cache', all_text)

        tree_over = self.mod.render({
            'thread': {
                'model': {'display_name': 'gpt-5'},
                'usage': {
                    'context': {'context_window_size': 200000, 'used_tokens': 50000},
                    'total': {
                        'total_input_tokens': 50000,
                        'output_tokens': 1000,
                        'cache_read_input_tokens': 999999,
                    },
                },
            },
        })
        self.assertIn('100%', collect_texts(tree_over))

    def test_colorfgbg_256_and_theme_env_overrides(self):
        base_env = {'AURORA_THEME': '', 'TERM_THEME': '', 'COLORFGBG': ''}
        with mock.patch.dict(os.environ, {**base_env, 'COLORFGBG': '15;16'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'aurora')
        with mock.patch.dict(os.environ, {**base_env, 'COLORFGBG': '15;232'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'aurora')
        with mock.patch.dict(os.environ, {**base_env, 'COLORFGBG': '0;231'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'latte')
        with mock.patch.dict(os.environ, {**base_env, 'COLORFGBG': '0;244'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'latte')
        with mock.patch.dict(os.environ, {**base_env, 'COLORFGBG': '0;15;'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'latte')
        with mock.patch.dict(os.environ, {**base_env, 'COLORFGBG': '15;15px'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'aurora')
        with mock.patch.dict(os.environ, {**base_env, 'AURORA_THEME': 'light', 'COLORFGBG': '15;0'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'latte')
        with mock.patch.dict(os.environ, {**base_env, 'AURORA_THEME': 'dark', 'COLORFGBG': '0;15'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'aurora')
        with mock.patch.dict(os.environ, {**base_env, 'TERM_THEME': 'light', 'COLORFGBG': '15;0'}):
            self.assertEqual(self.mod.resolve_palette_name('auto'), 'latte')

    def test_resolve_prefs_path_claude_dir_fallback(self):
        fake_home = self.tmp_path / 'fake_home'
        fake_home.mkdir()
        with mock.patch.dict(os.environ, {'AURORA_PREFS_PATH': ''}), \
             mock.patch.object(Path, 'home', return_value=fake_home):
            # Neither prefs nor ~/.claude exists -> ~/.config/...
            self.assertEqual(
                self.mod.resolve_prefs_path(),
                fake_home / '.config' / 'aurora-statusline' / 'prefs.json',
            )
            # ~/.claude dir exists -> primary claude plugin path
            (fake_home / '.claude').mkdir()
            self.assertEqual(
                self.mod.resolve_prefs_path(),
                fake_home / '.claude' / 'plugins' / 'local' / 'aurora-statusline' / 'prefs.json',
            )

    def test_bar_mode_used_vs_drain_and_whitelist(self):
        pal = self.mod.PALETTES['aurora']
        drain_nodes = list(self.mod.bar(20, 10, 0.0, 'pcb', True, False, False, False, pal, 'drain'))
        used_nodes = list(self.mod.bar(20, 10, 0.0, 'pcb', True, False, False, False, pal, 'used'))
        # Lit cells are individual 1-char text nodes; remaining empty cells are grouped in 1 trailing node with bar_empty
        drain_lit = sum(len(n['children'][0]) for n in drain_nodes if n['props']['color'] != pal['bar_empty'])
        used_lit = sum(len(n['children'][0]) for n in used_nodes if n['props']['color'] != pal['bar_empty'])
        self.assertEqual(drain_lit, 8)
        self.assertEqual(used_lit, 2)

        # >= 80% triggers danger breath in used mode while keeping used percentage text
        self.prefs_file.write_text(json.dumps({'barMode': 'used', 'palette': 'aurora', 'bar': 'pcb'}), encoding='utf-8')
        self.mod._PREFS_CACHE['mtime'] = None
        tree = self.mod.render({
            'thread': {
                'model': {'display_name': 'gpt-5'},
                'usage': {'context': {'context_window_size': 100000, 'used_tokens': 85000}},
            },
        })
        self.assertIn('85%', collect_texts(tree))
        self.assertIn(pal['coral'], collect_colors(tree))

        # .aurora.json whitelist allows barMode
        proj_dir = self.tmp_path / 'proj_barmode'
        proj_dir.mkdir()
        (proj_dir / '.aurora.json').write_text(json.dumps({'barMode': 'used'}), encoding='utf-8')
        self.prefs_file.write_text(json.dumps({'barMode': 'drain'}), encoding='utf-8')
        self.mod._PREFS_CACHE['mtime'] = None
        self.assertEqual(self.mod.load_science_prefs(str(proj_dir))['barMode'], 'used')

    def test_mcp_internal_keyerror_valueerror_returns_32603(self):
        stdin_bytes = (
            b'{"jsonrpc":"2.0","id":1,"method":"resources/read","params":{"uri":"ui://aurora/footer"}}\n'
            b'{"jsonrpc":"2.0","id":2,"method":"resources/read","params":{"uri":"ui://aurora/footer"}}\n'
            b'{"jsonrpc":"2.0","id":3,"method":"resources/read","params":{"uri":"ui://aurora/bad"}}\n'
            b'{"jsonrpc":"2.0","id":4,"method":"no/such/method","params":{}}\n'
        )
        fake_stdin = mock.Mock()
        fake_stdin.buffer = io.BytesIO(stdin_bytes)
        fake_stdout = io.StringIO()

        calls = {'n': 0}
        def crashing_render(_state):
            calls['n'] += 1
            if calls['n'] == 1:
                raise KeyError('internal_missing_key')
            raise ValueError('internal_bad_value')

        with mock.patch.object(self.mod, 'render', side_effect=crashing_render), \
             mock.patch.object(sys, 'stdin', fake_stdin), \
             mock.patch.object(sys, 'stdout', fake_stdout):
            self.mod.main()

        lines = [json.loads(ln) for ln in fake_stdout.getvalue().splitlines() if ln.strip()]
        self.assertEqual(len(lines), 4)
        self.assertEqual(lines[0]['error']['code'], -32603)
        self.assertEqual(lines[1]['error']['code'], -32603)
        self.assertEqual(lines[2]['error']['code'], -32602)
        self.assertEqual(lines[3]['error']['code'], -32601)

    def test_seven_palettes_match_theme_manifest_rgb(self):
        manifest = json.loads((REPO_ROOT / 'spec' / 'theme-manifest.json').read_text(encoding='utf-8'))
        def to_hex(rgb):
            return f'#{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}'

        manifest_ids = [entry['id'] for entry in manifest['palettes']]
        self.assertEqual(len(manifest_ids), 7)
        self.assertEqual(set(manifest_ids), set(self.mod.PALETTES.keys()))

        for entry in manifest['palettes']:
            pid = entry['id']
            pal = self.mod.PALETTES[pid]
            self.assertEqual(pal['stops'], tuple(to_hex(c) for c in entry['stops']), f'{pid}.stops mismatch')
            self.assertEqual(pal['danger_stops'], tuple(to_hex(c) for c in entry['danger']), f'{pid}.danger mismatch')
            self.assertEqual(pal['ecg_stops'], tuple(to_hex(c) for c in entry['ecg']), f'{pid}.ecg mismatch')
            self.assertEqual(pal['bar_empty'], to_hex(entry['dim']), f'{pid}.dim mismatch')
            self.assertEqual(pal['bar_tip'], to_hex(entry['tip']), f'{pid}.tip mismatch')

        aliases = manifest.get('paletteAliases') or {}
        self.assertEqual(aliases, self.mod.PALETTE_ALIASES)
        for alias, target in aliases.items():
            self.assertEqual(self.mod.resolve_palette_name(alias), target)
            self.assertEqual(self.mod.resolve_palette(alias), self.mod.PALETTES[target])


if __name__ == '__main__':
    unittest.main()
