import type { AgentInfo } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import {
  completeBarSuggestions,
  computeOverlapLastTps,
  createDefaultPrefs,
  createPickerState,
  decodeRecipeCode,
  displayWidth,
  encodeRecipeCode,
  formatOsc94Progress,
  intervalsDurationMs,
  mapGlyphCp,
  mergeIntervals,
  normalizePalettePref,
  parseProjectOverride,
  parseStatusText,
  resolvePaletteId,
  resolveUniqueBarPrefix,
  sampleDemoTelemetry,
  stepPickerKey,
  truncateDisplay,
} from './register.tsx'

const ACTIVE_TEXT = [
  '\x1b[38;2;226;232;250mgemini-4-neon-cc-format\x1b[0m \x1b[38;2;243;166;214mxhigh\x1b[0m \x1b[38;2;69;71;90m•\x1b[0m \x1b[38;2;166;173;200mGoogle [demo]\x1b[0m              \x1b[38;2;137;180;250m5.45M\x1b[0m tokens',
  '\x1b[38;2;148;226;213m1M\x1b[0m Context ━━━━━━────────── 38% · cache 94%                    24 tps  avg 31',
].join('\n')

const READY_SHORT_TEXT = [
  'opus high                                                     0 tokens',
  '1M Context ────────────── 0%                                   ready',
].join('\n')

const READY_SHORT_ALT_ANSI = [
  '\x1b[38;2;255;250;255mopus\x1b[0m \x1b[38;2;243;166;214mhigh\x1b[0m                                                     \x1b[38;2;137;180;250m0\x1b[0m tokens',
  '\x1b[38;2;148;226;213m1M\x1b[0m Context ────────────── 0%                                   ready',
].join('\n')

const SETTLED_FROM_SCRIPT_TEXT = [
  'opus high                                                  5.1K tokens',
  '1M Context ━───────────── 5% · cache 80%                59 tps  avg 59',
].join('\n')

const CJK_FALLBACK_TEXT = [
  'GPT-6.3 Astra medium • 星光 2  │  12.4K tokens',
  '1M Context ━━──────── 18% · cache 81%  │  52 tps  avg 46',
].join('\n')

const LEGACY_TEXT = [
  '\x1b[38;2;226;232;250mgemini-4-neon-cc-format · google [demo]\x1b[0m · \x1b[38;2;243;166;214mhigh\x1b[0m                    \x1b[38;2;137;180;250m5.45M\x1b[0m tokens',
  '\x1b[38;2;148;226;213m1M\x1b[0m Context ━━━━━━────────── 38% · cache 94%                    24 tps  avg 31',
].join('\n')

function collectText(nodes: readonly { text: string }[]): string {
  return nodes.map((n) => n.text).join('')
}

test('renders active status line and animates shimmer on clock ticks', async ($, on) => {
  const clock = mock.clock(on)
  let invalidations = 0
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.invalidate', (_, e, next) => {
    invalidations += 1
    return next(e)
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: ACTIVE_TEXT,
      isManaged: false,
      isWorking: true,
      maxRows: 3,
      columns: 120,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  const beforeTree = JSON.stringify(await ui.drawn())
  const fullText = collectText(await ui.findAll({ type: 'Text' }))
  expect(fullText).toContain('gemini-4-neon-cc-format xhigh')
  expect(fullText).toContain('Google [demo]')
  expect(fullText).toMatch(/xhigh [\uE9B0-\uE9BF][\uE9C0-\uE9CF] Google/)
  expect(fullText).toContain('5.45M')
  expect(fullText).toContain('1M Context')
  expect(fullText).toContain('38%')
  expect(fullText).toContain('cache 94%')
  expect(fullText).toContain('24 tps')
  expect(fullText).toContain('avg 31')
  expect(fullText).toMatch(/[\uE9A8-\uE9AB]+[\uE9AC-\uE9AF]+/)
  expect(fullText).toMatch(/[\uE940-\uE94F]{4}/)

  await clock.advance(500)
  expect(invalidations).toBeGreaterThanOrEqual(4)
  const afterTree = JSON.stringify(await ui.drawn())
  expect(afterTree).not.toBe(beforeTree)
  const afterText = collectText(await ui.findAll({ type: 'Text' }))
  expect(afterText).toMatch(/xhigh [\uE9B0-\uE9BF][\uE9C0-\uE9CF] Google/)
  expect(afterText).toMatch(/[\uE9A8-\uE9AB]+[\uE9AC-\uE9AF]+/)
  expect(afterText).toMatch(/[\uE940-\uE94F]{4}/)
  expect(afterText).not.toBe(fullText)

  await ui.unmount()
})

test('streams live TPS mid-turn and settles exact usage with zero delay', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  let releaseSecondChunk!: () => void
  let releaseFinish!: () => void
  const waitSecondChunk = new Promise<void>((resolve) => {
    releaseSecondChunk = resolve
  })
  const waitFinish = new Promise<void>((resolve) => {
    releaseFinish = resolve
  })

  on('turn.step', async function* (_, e) {
    yield { kind: 'thinking', index: 0, text: 'a'.repeat(100) }
    await waitSecondChunk
    yield { kind: 'text', index: 1, text: '中文实时流式输出测试内容'.repeat(4) }
    await waitFinish
    const usage = {
      input_tokens: 1000,
      output_tokens: 120,
      cache_read_input_tokens: 4000,
      cache_creation_input_tokens: 0,
      model: e.model,
    }
    yield { kind: 'stop', stopReason: 'end_turn', usage }
    return {
      turnId: e.turnId,
      index: e.index,
      answer: '中文实时流式输出测试内容'.repeat(4),
      toolUses: [],
      stopReason: 'end_turn',
      usage,
    }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: READY_SHORT_TEXT,
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 100,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  expect(collectText(await ui.findAll({ type: 'Text' }))).toContain('ready')

  const stream = $.turn.step({
    turnId: 'turn-1',
    index: 0,
    model: 'opus',
    messageCount: 1,
  })

  const first = await stream.next()
  expect(first.done).toBe(false)
  if (!first.done) {
    expect(first.value.kind).toBe('thinking')
  }

  // Advance 1s during streaming: live TPS should already replace "ready"
  await clock.advance(1000)
  const midText = collectText(await ui.findAll({ type: 'Text' }))
  expect(midText).not.toContain('ready')
  expect(midText).toMatch(/\d+(?:\.\d)? tps\s+avg --/)

  // Emit CJK chunk and advance another 1s, then finish at 2.0s total with exact 120 output tokens -> 60 tps
  releaseSecondChunk()
  const second = await stream.next()
  expect(second.done).toBe(false)

  await clock.advance(1000)
  releaseFinish()

  const stopChunk = await stream.next()
  expect(stopChunk.done).toBe(false)
  const doneChunk = await stream.next()
  expect(doneChunk.done).toBe(true)

  // Even while statusline.py props still hold READY_SHORT_TEXT, exact usage settles with zero delay
  await clock.advance(100)
  const settledText = collectText(await ui.findAll({ type: 'Text' }))
  expect(settledText).toContain('60 tps')
  expect(settledText).toContain('avg 60')
  expect(settledText).toContain('5.1K tokens')

  // If statusline.py re-emits the same stale numbers with new ANSI sheen colors, keep settled overlay
  await ui.redraw({
    text: READY_SHORT_ALT_ANSI,
    isManaged: false,
    isWorking: false,
    maxRows: 2,
    columns: 100,
  })
  const sameDataText = collectText(await ui.findAll({ type: 'Text' }))
  expect(sameDataText).toContain('60 tps')
  expect(sameDataText).toContain('avg 60')
  expect(sameDataText).toContain('5.1K tokens')

  // Once statusline.py catches up with the flushed transcript, hand off cleanly without double-counting
  await ui.redraw({
    text: SETTLED_FROM_SCRIPT_TEXT,
    isManaged: false,
    isWorking: false,
    maxRows: 2,
    columns: 100,
  })
  const handoffText = collectText(await ui.findAll({ type: 'Text' }))
  expect(handoffText).toContain('59 tps')
  expect(handoffText).toContain('avg 59')
  expect(handoffText).toContain('5.1K tokens')
  expect(handoffText).not.toContain('10.2K')

  await ui.unmount()
})

test('resets live metrics cleanly on aborted turn.step and /clear', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))

  let shouldFail = true
  on('turn.step', async function* (_, e) {
    yield { kind: 'text', index: 0, text: 'streaming chunk '.repeat(20) }
    if (shouldFail) {
      throw new Error('aborted')
    }
    const usage = {
      input_tokens: 2000,
      output_tokens: 100,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
      model: e.model,
    }
    yield { kind: 'stop', stopReason: 'end_turn', usage }
    return {
      turnId: e.turnId,
      index: e.index,
      answer: 'ok',
      toolUses: [],
      stopReason: 'end_turn',
      usage,
    }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: READY_SHORT_TEXT,
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 100,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  // Aborted turn should not leave the status line stuck in streaming mode
  const aborted = $.turn.step({
    turnId: 'turn-abort',
    index: 0,
    model: 'opus',
    messageCount: 1,
  })
  aborted.result?.catch(() => {})
  await aborted.next()
  await expect(aborted.next()).rejects.toThrow()
  await clock.advance(200)
  expect(collectText(await ui.findAll({ type: 'Text' }))).toContain('ready')

  // Completed turn settles, then /clear resets back to ready
  shouldFail = false
  const ok = $.turn.step({
    turnId: 'turn-ok',
    index: 0,
    model: 'opus',
    messageCount: 1,
  })
  await ok.next()
  await clock.advance(1000)
  for await (const _chunk of ok) {
    // drain
  }
  await clock.advance(100)
  expect(collectText(await ui.findAll({ type: 'Text' }))).toContain('100 tps')

  await $.session.end({
    reason: 'clear',
    sessionId: 'sess-1',
    resume: { id: 'sess-1' },
  })
  await clock.advance(100)
  expect(collectText(await ui.findAll({ type: 'Text' }))).toContain('ready')

  await ui.unmount()
})

test('tracks concurrent subagent streaming TPS and settles subagent tokens and avg', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  let releaseSub!: () => void
  const waitSub = new Promise<void>((resolve) => {
    releaseSub = resolve
  })

  on('turn.step', async function* (_, e) {
    yield { kind: 'text', index: 0, text: 'subagent output '.repeat(25) }
    await waitSub
    const usage = {
      input_tokens: 500,
      output_tokens: 200,
      cache_read_input_tokens: 1500,
      cache_creation_input_tokens: 0,
      model: e.model,
    }
    yield { kind: 'stop', stopReason: 'end_turn', usage }
    return {
      turnId: e.turnId,
      index: e.index,
      answer: 'subagent',
      toolUses: [],
      stopReason: 'end_turn',
      usage,
    }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: READY_SHORT_TEXT,
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 100,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  const stream = $.turn.step({
    turnId: 'turn-sub',
    index: 0,
    model: 'haiku',
    messageCount: 1,
    agentId: 'sub-1',
  })

  const first = await stream.next()
  expect(first.done).toBe(false)

  // Mid-stream: subagent live TPS should replace "ready"
  await clock.advance(1000)
  const midText = collectText(await ui.findAll({ type: 'Text' }))
  expect(midText).not.toContain('ready')
  expect(midText).toMatch(/\d+(?:\.\d)? tps/)

  // Finish after 2s total with 200 output tokens -> 100 tps, 2.2K total tokens
  await clock.advance(1000)
  releaseSub()
  for await (const _chunk of stream) {
    // drain
  }

  await clock.advance(100)
  const settledText = collectText(await ui.findAll({ type: 'Text' }))
  expect(settledText).toContain('100 tps')
  expect(settledText).toContain('avg 100')
  expect(settledText).toContain('2.2K tokens')

  await ui.unmount()
})

test('uses a 3s sliding window so live TPS responds quickly after idle or TTFT gaps', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  let releaseBurst!: () => void
  let releaseDone!: () => void
  const waitBurst = new Promise<void>((resolve) => {
    releaseBurst = resolve
  })
  const waitDone = new Promise<void>((resolve) => {
    releaseDone = resolve
  })

  on('turn.step', async function* (_, e) {
    yield { kind: 'thinking', index: 0, text: 'a'.repeat(40) }
    await waitBurst
    // Burst ~260 estimated tokens (1000 ASCII chars * 0.26) after a 5s pause
    yield { kind: 'text', index: 1, text: 'x'.repeat(1000) }
    await waitDone
    const usage = {
      input_tokens: 100,
      output_tokens: 270,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
      model: e.model,
    }
    yield { kind: 'stop', stopReason: 'end_turn', usage }
    return {
      turnId: e.turnId,
      index: e.index,
      answer: 'done',
      toolUses: [],
      stopReason: 'end_turn',
      usage,
    }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: READY_SHORT_TEXT,
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 100,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  const stream = $.turn.step({
    turnId: 'turn-window',
    index: 0,
    model: 'opus',
    messageCount: 1,
  })
  await stream.next()

  // Wait 5 seconds so initial tiny chunk ages completely out of the 3s window
  await clock.advance(5000)
  releaseBurst()
  await stream.next()
  await clock.advance(100)

  // Over 3s window, ~260 tokens -> ~87 tps (vs ~45 tps if diluted over full 5.1s!)
  const text = collectText(await ui.findAll({ type: 'Text' }))
  const match = text.match(/(\d+(?:\.\d)?) tps/)
  expect(match).not.toBeNull()
  expect(Number(match![1])).toBeGreaterThanOrEqual(75)

  releaseDone()
  for await (const _chunk of stream) {
    // drain
  }
  await ui.unmount()
})

test('renders short model and ready state cleanly at narrow width', async ($, on) => {
  mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: READY_SHORT_TEXT,
      isManaged: false,
      isWorking: false,
      maxRows: 2,
      columns: 76,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  const fullText = collectText(await ui.findAll({ type: 'Text' }))
  expect(fullText).toContain('opus')
  expect(fullText).toContain('high')
  expect(fullText).toContain('0%')
  expect(fullText).toContain('ready')
  // At 0% used (100% remaining), the PCB bar starts fully lit with no dim cells and idle ECG flatline
  expect(fullText).toMatch(/[\uE9A8-\uE9AB]+/)
  expect(fullText).not.toMatch(/[\uE9AC-\uE9AF]/)
  expect(fullText).toContain('\uE950\uE950\uE950\uE950')

  await ui.unmount()
})

test('parses CJK model names and fallback divider output', async ($, on) => {
  mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: CJK_FALLBACK_TEXT,
      isManaged: false,
      isWorking: false,
      maxRows: 2,
      columns: 110,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  const fullText = collectText(await ui.findAll({ type: 'Text' }))
  expect(fullText).toMatch(/GPT-6\.3 Astra medium [\uE9B0-\uE9BF][\uE9C0-\uE9CF] 星光 2/)
  expect(fullText).toContain('52 tps')
  expect(fullText).toContain('avg 46')

  await ui.unmount()
})

test('keeps legacy format compatibility and puts effort right after model', async ($, on) => {
  mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  const legacy = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: LEGACY_TEXT,
      isManaged: false,
      isWorking: false,
      maxRows: 2,
      columns: 120,
    },
  })
  expect(await legacy.keepsBeneath()).toBe(false)
  const legacyText = collectText(await legacy.findAll({ type: 'Text' }))
  expect(legacyText).toMatch(/gemini-4-neon-cc-format high [\uE9B0-\uE9BF][\uE9C0-\uE9CF] google \[demo\]/)
  const parsedLegacy = parseStatusText(LEGACY_TEXT)
  expect(parsedLegacy?.provider).toBe('google [demo]')
  await legacy.unmount()
})

test('respects maxRows 1 compact layout and falls back on null text', async ($, on) => {
  mock.clock(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine-fallback</Text>
  })

  const compact = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: ACTIVE_TEXT,
      isManaged: false,
      isWorking: false,
      maxRows: 1,
      columns: 100,
    },
  })
  const compactText = collectText(await compact.findAll({ type: 'Text' }))
  expect(compactText).toContain('gemini-4-neon')
  expect(compactText).toContain('38%')
  await compact.unmount()

  const fallback = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: null,
      isManaged: false,
      isWorking: false,
      maxRows: 2,
      columns: 100,
    },
  })
  expect((await fallback.find({ type: 'Text', text: /engine-fallback/ }))?.text).toBe(
    'engine-fallback',
  )
  await fallback.unmount()
})

test('degrades cleanly on quarter-screen widths while keeping tps and avg', async ($, on) => {
  mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  const narrowInput = [
    'gemini-4-neon-cc-format xhigh • Google [demo]      136.40M tokens',
    '1M Context ━━━━━━━━━━ 81% · cache 86%                    5.2 tps avg 28',
  ].join('\n')

  for (const cols of [45, 40, 34]) {
    const ui = await $.ui.mount({
      plugin: 'aurora-statusline',
      component: 'StatusLine',
      surface: 'terminal',
      props: {
        text: narrowInput,
        isManaged: false,
        isWorking: true,
        maxRows: 2,
        columns: cols,
      },
    })
    expect(await ui.keepsBeneath()).toBe(false)
    const fullText = collectText(await ui.findAll({ type: 'Text' }))
    expect(fullText).toContain('gemini-4-neon xhigh')
    expect(fullText).toContain('81%')
    expect(fullText).toContain('5.2 tps avg 28')
    expect(fullText).not.toContain('Context')
    if (cols === 45) {
      expect(fullText).toContain('cache 86%')
    }
    if (cols === 34) {
      expect(fullText).not.toContain('cache')
    }
    await ui.unmount()
  }

  // Also ensure parser accepts degraded statusline.py outputs (no Context, no cache, tok)
  const degradedScriptOut = [
    'gemini-4-neon xhigh    136.40M tok',
    '1M ━━━━━━━━ 81%     5.2 tps avg 28',
  ].join('\n')
  const parsed = parseStatusText(degradedScriptOut)
  expect(parsed?.modelHead).toBe('gemini-4-neon')
  expect(parsed?.effort).toBe('xhigh')
  expect(parsed?.tokensText).toBe('136.40M')
  expect(parsed?.maxText).toBe('1M')
  expect(parsed?.percent).toBe(81)
  expect(parsed?.lastTps).toBe('5.2')
  expect(parsed?.avgTps).toBe('28')
})

test('syncs already-running subagents via $.agent.list() without double-counting turn.step', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))

  let agents: AgentInfo[] = [
    {
      id: 'sub-preexisting',
      description: 'WinVForm work',
      type: 'general-purpose',
      status: 'running' as const,
      kind: 'local_agent' as const,
      taskStatus: 'running' as const,
      label: 'WinVForm.cs',
      startTime: 1_000,
      cwd: '/',
      tokenCount: 231_200,
      tokenSamples: [120_000, 231_200],
      usage: [
        {
          input_tokens: 100_000,
          output_tokens: 50_000,
          cache_read_input_tokens: 850_000,
          cache_creation_input_tokens: 0,
          model: 'opus',
        },
      ],
      hasRow: true,
    },
    {
      id: 'sub-mid-first',
      description: 'New explorer',
      type: 'Explore',
      status: 'running' as const,
      kind: 'local_agent' as const,
      taskStatus: 'running' as const,
      label: 'Explore',
      startTime: 2_000,
      cwd: '/',
      tokenCount: 50_000,
      tokenSamples: [50_000],
      hasRow: true,
    },
  ]

  on('agent.list', () => ({ value: agents }))
  on('turn.step', async function* (_, e) {
    yield { kind: 'text', index: 0, text: 'step reply' }
    const usage = {
      input_tokens: 10_000,
      output_tokens: 5_000,
      cache_read_input_tokens: 85_000,
      cache_creation_input_tokens: 0,
      model: e.model,
    }
    yield { kind: 'stop', stopReason: 'end_turn', usage }
    return {
      turnId: e.turnId,
      index: e.index,
      answer: 'step reply',
      toolUses: [],
      stopReason: 'end_turn',
      usage,
    }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: READY_SHORT_TEXT,
      isManaged: false,
      isWorking: false,
      maxRows: 2,
      columns: 100,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  // Initial sync picks up 1.00M (from sub-preexisting usage) + 50K (from sub-mid-first tokenCount) = 1.05M
  await clock.advance(100)
  expect(collectText(await ui.findAll({ type: 'Text' }))).toContain('1.05M tokens')

  // sub-preexisting completes a new 100K turn.step -> immediately jumps to 1.15M
  const stream = $.turn.step({
    turnId: 'turn-sub-next',
    index: 0,
    model: 'opus',
    messageCount: 1,
    agentId: 'sub-preexisting',
  })
  for await (const _chunk of stream) {
    // drain
  }
  await clock.advance(100)
  expect(collectText(await ui.findAll({ type: 'Text' }))).toContain('1.15M tokens')

  // Engine ledger catches up with that 100K step -> stays 1.15M (no double-counting!)
  agents = [
    {
      ...agents[0]!,
      usage: [
        {
          input_tokens: 110_000,
          output_tokens: 55_000,
          cache_read_input_tokens: 935_000,
          cache_creation_input_tokens: 0,
          model: 'opus',
        },
      ],
    },
    agents[1]!,
  ]
  await clock.advance(1000)
  expect(collectText(await ui.findAll({ type: 'Text' }))).toContain('1.15M tokens')

  // Even after the engine drops finished agents from $.agent.list(), total does not drop backward
  agents = []
  await clock.advance(1000)
  expect(collectText(await ui.findAll({ type: 'Text' }))).toContain('1.15M tokens')

  // /clear resets the subagent ledger
  await $.session.end({
    reason: 'clear',
    sessionId: 'sess-clear',
    resume: { id: 'sess-clear' },
  })
  await clock.advance(100)
  expect(collectText(await ui.findAll({ type: 'Text' }))).toContain('0 tokens')

  await ui.unmount()
})

test('switches Context bars, badges, and TPS meters live via /bar command', async ($, on) => {
  mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let savedJson = ''
  on('fs.write', (_, e) => {
    if (typeof e.text === 'string') savedJson = e.text
    return { value: undefined }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: ACTIVE_TEXT,
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 120,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  // Switch bar to DNA via /bar dna
  const rDna = await runBar('dna')
  expect(rDna.text).toContain('DNA')
  expect(savedJson).toContain('"bar": "dna"')
  expect(collectText(await ui.findAll({ type: 'Text' }))).toMatch(/[\uE900-\uE90F]+[\uE920-\uE92F]+/)

  // Cycle via /bar next -> ecg
  const rNext = await runBar('next')
  expect(rNext.text).toContain('ecg')
  expect(collectText(await ui.findAll({ type: 'Text' }))).toMatch(/[\uE940-\uE94F]+\uE950+/)

  // Switch bar to quantum, badge to planet, TPS meter to fft
  await runBar('quantum')
  await runBar('badge planet')
  await runBar('tps fft')
  const txt = collectText(await ui.findAll({ type: 'Text' }))
  expect(txt).toMatch(/[\uE960-\uE96F]+\uE970+/)
  expect(txt).toMatch(/xhigh [\uE9D0-\uE9DF][\uE9E0-\uE9EF] Google/)
  expect(txt).toMatch(/[\uEA10-\uEA1F]{4}/)

  // Move badge to SessionMode footer
  await runBar('badge atom footer')
  const modeUi = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'SessionMode',
    surface: 'terminal',
    props: { modes: ['focus'] },
  })
  expect(await modeUi.keepsBeneath()).toBe(false)
  const modeText = collectText(await modeUi.findAll({ type: 'Text' }))
  expect(modeText).toContain('focus')
  expect(modeText).toMatch(/[\uE9B0-\uE9BF][\uE9C0-\uE9CF]/)

  await modeUi.unmount()
  await ui.unmount()
})

test('computes interval-union avg and overlap-weighted last TPS across parallel subagents', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  // Unit check pure interval helpers first
  const merged = mergeIntervals([
    { start: 1000, end: 5000 },
    { start: 3000, end: 8000 },
    { start: 10000, end: 12000 },
  ])
  expect(merged).toEqual([
    { start: 1000, end: 8000 },
    { start: 10000, end: 12000 },
  ])
  expect(intervalsDurationMs(merged)).toBe(9000)

  // Partial overlap: A runs [0, 20s] at 30 tps (600 tok), B runs [10s, 20s] at 40 tps (400 tok)
  // During latest step [10s, 20s]: aggregate throughput = 30 + 40 = 70 tps
  const overlapTps = computeOverlapLastTps([
    { startMs: 0, endMs: 20_000, outTokens: 600 },
    { startMs: 10_000, endMs: 20_000, outTokens: 400 },
  ])
  expect(overlapTps).not.toBeNull()
  expect(Math.abs((overlapTps ?? 0) - 70)).toBeLessThan(0.001)

  let releaseAll!: () => void
  const waitAll = new Promise<void>((resolve) => {
    releaseAll = resolve
  })

  on('turn.step', async function* (_, e) {
    yield { kind: 'text', index: 0, text: 'parallel output '.repeat(10) }
    await waitAll
    const usage = {
      input_tokens: 1000,
      output_tokens: 100,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
      model: e.model,
    }
    yield { kind: 'stop', stopReason: 'end_turn', usage }
    return {
      turnId: e.turnId,
      index: e.index,
      answer: 'done',
      toolUses: [],
      stopReason: 'end_turn',
      usage,
    }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: READY_SHORT_TEXT,
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 100,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  // Start 3 subagents in parallel over the exact same 2.0s wall-clock span (each 100 tok -> 50 tps individually)
  const s1 = $.turn.step({ turnId: 't1', index: 0, model: 'opus', messageCount: 1, agentId: 'sub-1' })
  const s2 = $.turn.step({ turnId: 't2', index: 0, model: 'opus', messageCount: 1, agentId: 'sub-2' })
  const s3 = $.turn.step({ turnId: 't3', index: 0, model: 'opus', messageCount: 1, agentId: 'sub-3' })
  await Promise.all([s1.next(), s2.next(), s3.next()])

  await clock.advance(2000)
  releaseAll()
  await Promise.all([
    (async () => {
      for await (const _c of s1) {}
    })(),
    (async () => {
      for await (const _c of s2) {}
    })(),
    (async () => {
      for await (const _c of s3) {}
    })(),
  ])

  await clock.advance(100)
  const settledText = collectText(await ui.findAll({ type: 'Text' }))
  // Aggregate concurrent throughput = 300 tokens / 2.0s union wall time = 150 tps (NOT 300 / 6s = 50!)
  expect(settledText).toContain('150 tps')
  expect(settledText).toContain('avg 150')
  expect(settledText).toContain('3.3K tokens')

  await ui.unmount()
})

test('preserves v4 disk baseline on resumed session and merges pending subagents without double-counting', async ($, on) => {
  const clock = mock.clock(on, { now: 1_700_000_100_000 })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  const transcriptPath = 'C:\\Users\\demo\\.claude\\projects\\C--Users-demo\\sess-resume.jsonl'
  const t0 = clock.now()

  let cachePayload: Record<string, unknown> = {
    [transcriptPath]: {
      version: 4,
      tokens: 10_000_000,
      total_out: 1_000,
      active_wall_ms: 20_000,
      last_tps: 50,
      avg_tps: 50,
      source_tokens: { __main__: 8_000_000, 'sub-old': 2_000_000 },
      source_watermarks: { __main__: [t0 - 5000, t0 - 1000], 'sub-old': [t0 - 4000, t0 - 1000] },
      merged_tail: [[t0 - 5000, t0 - 1000]],
      tail_steps: [[t0 - 5000, t0 - 1000, 200]],
    },
  }

  let cacheReads = 0
  on('session.info', () => ({ value: { transcriptPath } }))
  on('fs.read', (_, e) => {
    if (e.path.replace(/\\/g, '/').endsWith('/.claude/statusline-token-cache.json')) {
      cacheReads += 1
      return { value: JSON.stringify(cachePayload) }
    }
    return { value: '{}' }
  })

  let releaseStep!: () => void
  const waitStep = new Promise<void>((resolve) => {
    releaseStep = resolve
  })

  on('turn.step', async function* (_, e) {
    yield { kind: 'text', index: 0, text: 'fast subagent burst' }
    await waitStep
    const usage = {
      input_tokens: 99_600,
      output_tokens: 400,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
      model: e.model,
    }
    yield { kind: 'stop', stopReason: 'end_turn', usage }
    return {
      turnId: e.turnId,
      index: e.index,
      answer: 'fast subagent burst',
      toolUses: [],
      stopReason: 'end_turn',
      usage,
    }
  })

  const RESUMED_SCRIPT_TEXT = [
    'opus high                                                   10M tokens',
    '1M Context ━━━━────────── 30% · cache 85%               50 tps  avg 50',
  ].join('\n')

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: RESUMED_SCRIPT_TEXT,
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 100,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  // Allow initial syncBaseline to resolve
  await clock.advance(100)
  expect(cacheReads).toBeGreaterThanOrEqual(1)
  const initialText = collectText(await ui.findAll({ type: 'Text' }))
  expect(initialText).toContain('10M tokens')
  expect(initialText).toContain('avg 50')

  // Run a 2s subagent step with 400 out tokens (200 tps) and 100K total tokens
  await clock.advance(900)
  const subStart = clock.now()
  const subStream = $.turn.step({
    turnId: 'turn-sub-fast',
    index: 0,
    model: 'opus',
    messageCount: 1,
    agentId: 'sub-new',
  })
  await subStream.next()
  await clock.advance(2_000)
  releaseStep()
  for await (const _c of subStream) {}
  const subEnd = clock.now()
  await clock.advance(100)

  const afterSubText = collectText(await ui.findAll({ type: 'Text' }))
  // tokens immediately reflects 10M + 100K = 10.10M
  expect(afterSubText).toContain('10.10M tokens')
  // last tps reflects the just-finished 200 tps subagent step
  expect(afterSubText).toContain('200 tps')
  // avg MUST merge with disk history: (1_000 + 400) / (20 + 2) = 63.64 -> avg 64 (neither stale 50 nor partial 200!)
  expect(afterSubText).toContain('avg 64')

  // Now simulate statusline.py catching up and absorbing sub-new into disk v4 cache
  cachePayload = {
    [transcriptPath]: {
      version: 4,
      tokens: 10_100_000,
      total_out: 1_400,
      active_wall_ms: 22_000,
      last_tps: 200,
      avg_tps: 1_400 / 22,
      source_tokens: { __main__: 8_000_000, 'sub-old': 2_000_000, 'sub-new': 100_000 },
      source_watermarks: {
        __main__: [t0 - 5000, t0 - 1000],
        'sub-old': [t0 - 4000, t0 - 1000],
        'sub-new': [subStart + 10, subEnd - 10],
      },
      merged_tail: [
        [t0 - 5000, t0 - 1000],
        [subStart, subEnd],
      ],
      tail_steps: [
        [t0 - 5000, t0 - 1000, 200],
        [subStart, subEnd, 400],
      ],
    },
  }
  await ui.redraw({
    text: [
      'opus high                                                10.10M tokens',
      '1M Context ━━━━────────── 30% · cache 85%              200 tps  avg 64',
    ].join('\n'),
    isManaged: false,
    isWorking: false,
    maxRows: 2,
    columns: 100,
  })
  await clock.advance(100)

  const handoffText = collectText(await ui.findAll({ type: 'Text' }))
  // Zero double-counting: stays 10.10M (NOT 10.20M!) and stays avg 64
  expect(handoffText).toContain('10.10M tokens')
  expect(handoffText).not.toContain('10.20M')
  expect(handoffText).toContain('200 tps')
  expect(handoffText).toContain('avg 64')

  await ui.unmount()
})

test('autocompletes /bar arguments on prefix and accepts Tab via prompt.fill + prefix command matching', async ($, on) => {
  mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let savedJson = ''
  on('fs.write', (_, e) => {
    if (typeof e.text === 'string') savedJson = e.text
    return { value: undefined }
  })

  // Direct suggestion helper checks
  const basePrefs = {
    bar: 'pcb' as const,
    badge: 'atom' as const,
    badgePos: 'mid' as const,
    tpsMeter: 'ecg' as const,
    pixel: false,
    lowRed: true,
    cycle: false,
    doppler: false,
    phaseShift: false,
  }
  const pSugs = completeBarSuggestions('/bar p', 6, 'p', 5, basePrefs)
  expect(pSugs[0]?.text).toBe('preset')
  expect(pSugs.some((s) => s.text === 'pcb')).toBe(true)
  expect(pSugs.some((s) => s.text === 'planet')).toBe(true)

  const qSugs = completeBarSuggestions('/bar q', 6, 'q', 5, basePrefs)
  expect(qSugs[0]?.text).toBe('quantum')

  const badgePosSugs = completeBarSuggestions('/bar badge pl', 13, 'pl', 11, basePrefs)
  expect(badgePosSugs[0]?.text).toBe('planet')

  const tpsSugs = completeBarSuggestions('/bar tps f', 10, 'f', 9, basePrefs)
  expect(tpsSugs[0]?.text).toBe('fft')

  const cycleSugs = completeBarSuggestions('/bar cy', 7, 'cy', 5, basePrefs)
  expect(cycleSugs[0]?.text).toBe('cycle')

  const nonBarSugs = completeBarSuggestions('hello p', 7, 'p', 6, basePrefs)
  expect(nonBarSugs).toEqual([])

  expect(resolveUniqueBarPrefix('q', ['pcb', 'dna', 'quantum'])).toBe('quantum')
  expect(resolveUniqueBarPrefix('p', ['pcb', 'planet'])).toBeNull()

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  // Running /bar with unambiguous prefix directly works too (e.g. /bar q -> quantum, /bar badge pl -> planet)
  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  const rQ = await runBar('q')
  expect(rQ.text).toContain('quantum')
  expect(savedJson).toContain('"bar": "quantum"')

  const rBadge = await runBar('badge pl')
  expect(rBadge.text).toContain('planet')
  expect(savedJson).toContain('"badge": "planet"')

  const rTps = await runBar('tps f')
  expect(rTps.text).toContain('fft')
  expect(savedJson).toContain('"tpsMeter": "fft"')
})

test('auto-cycles bar style when context fills up, compacts, or clears with hysteresis', async ($, on) => {
  mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  const sampleCompactMessages = [{ role: 'user' as const, text: 'summary', toolUses: [] }]
  on('session.compact', () => ({ messages: sampleCompactMessages }))
  let savedJson = ''
  on('fs.write', (_, e) => {
    if (typeof e.text === 'string') savedJson = e.text
    return { value: undefined }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  const makeStatus = (pct: number) =>
    [
      'opus high                                                   1.2M tokens',
      `1M Context ━━━━━━━━━━━━━━ ${pct}% · cache 88%              42 tps  avg 38`,
    ].join('\n')

  // Enable /bar cycle (default starts at pcb)
  const rOn = await runBar('cycle on')
  expect(rOn.text).toContain('满载轮换=开')
  expect(savedJson).toContain('"cycle": true')

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: makeStatus(40),
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 100,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)
  // Still pcb at 40%
  expect(collectText(await ui.findAll({ type: 'Text' }))).toMatch(/[\uE9A8-\uE9AB]+[\uE9AC-\uE9AF]+/)

  // Hits 96% -> auto-cycles once from pcb -> dna
  await ui.redraw({
    text: makeStatus(96),
    isManaged: false,
    isWorking: true,
    maxRows: 2,
    columns: 100,
  })
  expect(savedJson).toContain('"bar": "dna"')
  expect(collectText(await ui.findAll({ type: 'Text' }))).toMatch(/[\uE900-\uE90F]+[\uE920-\uE92F]+/)

  // Staying at 98% does NOT advance again (hysteresis)
  await ui.redraw({
    text: makeStatus(98),
    isManaged: false,
    isWorking: true,
    maxRows: 2,
    columns: 100,
  })
  expect(savedJson).toContain('"bar": "dna"')

  // After /compact (already advanced at 96%), does not double-advance; re-arms for next full fill
  await $.session.compact({ trigger: 'auto', messages: sampleCompactMessages })
  expect(savedJson).toContain('"bar": "dna"')

  // Drops back to 25%, then fills to 95% again -> advances dna -> ecg
  await ui.redraw({
    text: makeStatus(25),
    isManaged: false,
    isWorking: true,
    maxRows: 2,
    columns: 100,
  })
  await ui.redraw({
    text: makeStatus(95),
    isManaged: false,
    isWorking: true,
    maxRows: 2,
    columns: 100,
  })
  expect(savedJson).toContain('"bar": "ecg"')
  expect(collectText(await ui.findAll({ type: 'Text' }))).toMatch(/[\uE940-\uE94F]+\uE950+/)

  // Manual /compact while at 50% (armed) -> advances ecg -> quantum
  await ui.redraw({
    text: makeStatus(50),
    isManaged: false,
    isWorking: false,
    maxRows: 2,
    columns: 100,
  })
  await $.session.compact({ trigger: 'manual', messages: sampleCompactMessages })
  expect(savedJson).toContain('"bar": "quantum"')

  // Subagent compaction or precompute must NOT advance main bar style
  await $.session.compact({ trigger: 'precompute', messages: sampleCompactMessages })
  await $.session.compact({ trigger: 'auto', agentId: 'sub-1', messages: sampleCompactMessages })
  expect(savedJson).toContain('"bar": "quantum"')

  // /clear advances quantum -> solenoid
  await $.session.end({
    reason: 'clear',
    sessionId: 'sess-cycle-clear',
    resume: { id: 'sess-cycle-clear' },
  })
  expect(savedJson).toContain('"bar": "solenoid"')

  // Turning cycle off stops auto-advancing
  await runBar('cycle off')
  expect(savedJson).toContain('"cycle": false')
  await ui.redraw({
    text: makeStatus(99),
    isManaged: false,
    isWorking: true,
    maxRows: 2,
    columns: 100,
  })
  expect(savedJson).toContain('"bar": "solenoid"')

  await ui.unmount()
})

test('supports Vol.2 bars, badges, TPS meters, doppler and phase-shift modes via /bar', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let savedJson = ''
  on('fs.write', (_, e) => {
    if (typeof e.text === 'string') savedJson = e.text
    return { value: undefined }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  const makeStatus = (pct: number) =>
    [
      'opus high • Google                                           2.1M tokens',
      `1M Context ━━━━━━━━━━━━━━ ${pct}% · cache 90%              64 tps  avg 40`,
    ].join('\n')

  await runBar('gears')
  await runBar('badge prism')
  await runBar('tps gauge')
  await runBar('doppler on')
  expect(savedJson).toContain('"bar": "gears"')
  expect(savedJson).toContain('"badge": "prism"')
  expect(savedJson).toContain('"tpsMeter": "gauge"')
  expect(savedJson).toContain('"doppler": true')

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: makeStatus(36),
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 110,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)
  const txt1 = collectText(await ui.findAll({ type: 'Text' }))
  expect(txt1).toMatch(/[\uEB60-\uEB6F]+\uEB70+/)
  expect(txt1).toMatch(/[\uEBD0-\uEBDF][\uEBE0-\uEBEF]/)
  expect(txt1).toMatch(/[\uEC60-\uEC6F][\uEC70-\uEC7F]/)

  await runBar('phase on')
  await ui.redraw({ text: makeStatus(20), isManaged: false, isWorking: true, maxRows: 2, columns: 110 })
  expect(collectText(await ui.findAll({ type: 'Text' }))).toMatch(/[\uEBA0-\uEBAF]+/)
  await ui.redraw({ text: makeStatus(55), isManaged: false, isWorking: true, maxRows: 2, columns: 110 })
  expect(collectText(await ui.findAll({ type: 'Text' }))).toMatch(/[\uEA80-\uEA8F]+\uEA90+/)
  await ui.redraw({ text: makeStatus(85), isManaged: false, isWorking: true, maxRows: 2, columns: 110 })
  expect(collectText(await ui.findAll({ type: 'Text' }))).toMatch(/[\uEB30-\uEB37]+\uEB38+/)

  await ui.unmount()
})

test('opens lightweight interactive /bar Pane studio with live previews, scroll/key navigation, revert, and fallback', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let writeCount = 0
  on('fs.write', () => {
    writeCount += 1
    return { value: undefined }
  })

  let allowOpen = true
  const openedArgs: Array<{ id: string; focus?: boolean; closeOnEscape?: boolean; rows?: number; backgroundColor?: string }> = []
  on('ui.open', (_, e) => {
    openedArgs.push({
      id: e.id,
      focus: e.focus,
      closeOnEscape: e.closeOnEscape,
      rows: e.rows,
      backgroundColor: typeof e.backgroundColor === 'string' ? e.backgroundColor : undefined,
    })
    if (!allowOpen) return { value: { isPlaced: false as const, reason: 'no-surface' as const } }
    return { value: { isPlaced: true as const } }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  // 1. /bar status prints aligned multi-column table without opening a pane
  const statusRes = await runBar('status')
  expect(statusRes.text).toContain('Aurora 科学状态栏')
  expect(statusRes.text).toContain('1.✓pcb')
  expect(statusRes.text).toContain('16. warp')
  expect(openedArgs.length).toBe(0)

  // 2. /bar (no args) opens native Pane with transparent bg & 18 rows (8-row list = 2 exact pages of 16 bars)
  const openRes = await runBar('')
  expect(openRes.text).toBeUndefined()
  expect(openedArgs.length).toBe(1)
  expect(openedArgs[0]).toEqual({
    id: 'bar-studio',
    focus: true,
    closeOnEscape: true,
    rows: 18,
    backgroundColor: 'transparent',
  })

  const PANE_PROPS = {
    title: 'Aurora 贴纸展板',
    isFocused: true,
    bodyColumns: 92,
    placement: 'inline' as const,
    scroll: { offset: 0, bodyRows: 16, contentRows: 16 },
    view: {},
  }
  const pane = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'Pane',
    requestId: 'bar-studio',
    surface: 'terminal',
    props: PANE_PROPS,
  })
  expect(await pane.keepsBeneath()).toBe(false)

  const initialPaneText = collectText(await pane.findAll({ type: 'Text' }))
  expect(initialPaneText).toContain('[进度条 16]')
  expect(initialPaneText).toContain('PCB 示波电路板')
  expect(initialPaneText).toContain('DNA 双螺旋')
  expect(initialPaneText).toContain('日常 36% · 58 tps')
  // Inline live PCB & DNA bars both render inside the viewport
  expect(initialPaneText).toMatch(/[\uE9A8-\uE9AB]+[\uE9AC-\uE9AF]+/)
  expect(initialPaneText).toMatch(/[\uE900-\uE90F]+[\uE920-\uE92F]+/)

  // 3. Mouse wheel scroll advances cursor live inside the mounted Pane & previews DNA
  await $.ui.scroll({
    component: 'Pane',
    requestId: 'bar-studio',
    offset: 1,
    by: 1,
    bodyRows: 16,
    contentRows: 16,
    origin: { kind: 'person' },
  })
  await clock.advance(100)
  const afterScroll = collectText(await pane.findAll({ type: 'Text' }))
  expect(afterScroll).toContain('2/16')
  expect(afterScroll).toContain('DNA 双螺旋 · 卢瑟福原子核')

  // Narrow width + unfocused hint render cleanly
  await pane.redraw({ ...PANE_PROPS, bodyColumns: 50, isFocused: false })
  const narrowText = collectText(await pane.findAll({ type: 'Text' }))
  expect(narrowText).toContain('展板未聚焦')
  expect(narrowText).toContain('36%')

  // 4. Closing without confirm (via Esc / close mark) does not write prefs.json and keeps backup intact
  // (Verify pure key state machine across all 7 tabs, toggles, 3-stage load preview, reset, confirm, cancel)
  const prefs = createDefaultPrefs()
  const picker = createPickerState(prefs)
  picker.open = true
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw')
  expect(prefs.bar).toBe('dna')
  expect(stepPickerKey(picker, prefs, 'right')).toBe('redraw')
  expect(picker.tab).toBe('color')
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw')
  expect(prefs.palette).toBe('borealis')
  expect(stepPickerKey(picker, prefs, 'right')).toBe('redraw')
  expect(picker.tab).toBe('context')
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw')
  expect(prefs.barMode).toBe('used')
  expect(stepPickerKey(picker, prefs, 'right')).toBe('redraw')
  expect(picker.tab).toBe('preset')
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw')
  expect(prefs.bar).toBe('chirp') // preset #2 cyber
  expect(stepPickerKey(picker, prefs, 'right')).toBe('redraw')
  expect(picker.tab).toBe('badge')
  const badgeBeforeDown = prefs.badge
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw')
  expect(prefs.badge).not.toBe(badgeBeforeDown)
  expect(stepPickerKey(picker, prefs, 'right')).toBe('redraw')
  expect(picker.tab).toBe('tps')
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw')
  expect(stepPickerKey(picker, prefs, 'right')).toBe('redraw')
  expect(picker.tab).toBe('opts')
  expect(picker.index).toBe(0) // pixel (default index 0 on entering opts)
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // palette
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // barMode
  const savedBarModeBeforePass = prefs.barMode
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // mid
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // left
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // right
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // footer
  // Passing cursor over barMode & badgePos items does NOT mutate them until Space is pressed
  expect(prefs.barMode).toBe(savedBarModeBeforePass)
  expect(prefs.badgePos).toBe('mid')
  expect(stepPickerKey(picker, prefs, 'space')).toBe('redraw')
  expect(prefs.badgePos).toBe('footer')
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // lowRed
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // doppler
  const dopplerBefore = prefs.doppler
  expect(stepPickerKey(picker, prefs, 'space')).toBe('redraw')
  expect(prefs.doppler).toBe(!dopplerBefore)
  expect(stepPickerKey(picker, prefs, 'p')).toBe('redraw')
  expect(picker.previewStage).toBe(1)
  expect(stepPickerKey(picker, prefs, 'p')).toBe('redraw')
  expect(picker.previewStage).toBe(2)
  expect(stepPickerKey(picker, prefs, 'return')).toBe('confirm')
  expect(stepPickerKey(picker, prefs, 'escape')).toBe('cancel')
  expect(stepPickerKey(picker, prefs, 'r')).toBe('redraw')
  expect(prefs.bar).toBe('pcb')
  expect(prefs.doppler).toBe(false)
  expect(writeCount).toBe(0)

  // 5. Non-pane surface fallback returns aligned text summary
  allowOpen = false
  const fallbackRes = await runBar('')
  expect(fallbackRes.text).toContain('Aurora 科学状态栏')

  await pane.unmount()
})

test('applies full combo presets in a single /bar line (natural tokens, key=val, and multi-clause)', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let savedJson = ''
  on('fs.write', (_, e) => {
    if (typeof e.text === 'string') savedJson = e.text
    return { value: undefined }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  // 1. Natural single-line combo (exactly what web studio copies for Claude Code!)
  const r1 = await runBar('vortex badge pendulum mid tps osc red off doppler on phase off cycle on')
  expect(r1.text).toContain('(vortex)')
  expect(r1.text).toContain('(pendulum/mid)')
  expect(r1.text).toContain('(osc)')
  expect(r1.text).toContain('残血告警=关')
  expect(r1.text).toContain('多普勒=开')
  expect(r1.text).toContain('满载轮换=开')
  expect(savedJson).toContain('"bar": "vortex"')
  expect(savedJson).toContain('"badge": "pendulum"')
  expect(savedJson).toContain('"badgePos": "mid"')
  expect(savedJson).toContain('"tpsMeter": "osc"')
  expect(savedJson).toContain('"lowRed": false')
  expect(savedJson).toContain('"doppler": true')
  expect(savedJson).toContain('"phaseShift": false')
  expect(savedJson).toContain('"cycle": true')

  // 2. key=val shorthand combo
  const r2 = await runBar('set bar=chirp badge=pulsar pos=right tps=gauge red=on doppler=off phase=on cycle=off')
  expect(r2.text).toContain('(chirp)')
  expect(r2.text).toContain('(pulsar/right)')
  expect(r2.text).toContain('(gauge)')
  expect(r2.text).toContain('相变=开')
  expect(savedJson).toContain('"bar": "chirp"')
  expect(savedJson).toContain('"badge": "pulsar"')
  expect(savedJson).toContain('"badgePos": "right"')
  expect(savedJson).toContain('"tpsMeter": "gauge"')
  expect(savedJson).toContain('"phaseShift": true')

  // 3. Explicit bar combo automatically clears previous phaseShift unless phase on is also passed
  const r3 = await runBar('gears badge crystal left tps binary')
  expect(r3.text).toContain('(gears)')
  expect(r3.text).toContain('相变=关')
  expect(savedJson).toContain('"phaseShift": false')

  // 4. Bare red toggle works cleanly inside multi-clause combo
  const r4 = await runBar('red tps fft')
  expect(r4.text).toContain('残血告警=关')
  expect(r4.text).toContain('(fft)')
  expect(savedJson).toContain('"lowRed": false')
  expect(savedJson).toContain('"tpsMeter": "fft"')
})

test('supports curated /bar preset kits, /bar random blind-box, /bar doctor, and Pane 1-7/s shortcuts', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let savedJson = ''
  on('fs.write', (_, e) => {
    if (typeof e.text === 'string') savedJson = e.text
    return { value: undefined }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  // 1. /bar doctor prints live PUA glyph check & current config
  const doc = await runBar('doctor')
  expect(doc.text).toContain('自检报告')
  expect(doc.text).toMatch(/[\uE900-\uE90F]/)
  expect(doc.text).toMatch(/[\uEBD0-\uEBEF]/)
  expect(doc.text).toMatch(/[\uEC60-\uEC7F]/)

  // 2. /bar preset lists curated kits; /bar preset cyber applies full kit
  const listRes = await runBar('preset')
  expect(listRes.text).toContain('cyber')
  expect(listRes.text).toContain('morph')

  const cyberRes = await runBar('preset cyber')
  expect(cyberRes.text).toContain('(chirp)')
  expect(cyberRes.text).toContain('(pulsar/mid)')
  expect(cyberRes.text).toContain('(gauge)')
  expect(cyberRes.text).toContain('多普勒=开')
  expect(savedJson).toContain('"bar": "chirp"')
  expect(savedJson).toContain('"doppler": true')

  // 3. /bar random picks a different bar & valid visible badge/meter
  const randRes = await runBar('random')
  expect(randRes.text).toContain('已切换：')
  expect(savedJson).not.toContain('"bar": "chirp"')

  // 4. Autocomplete lists preset kits under /bar preset
  const basePrefs = createDefaultPrefs()
  const kitSugs = completeBarSuggestions('/bar preset m', 13, 'm', 12, basePrefs)
  expect(kitSugs[0]?.text).toBe('morph')

  // 5. Pane shortcuts: '1'..'7' select curated kits, 's' shuffles blind-box
  const prefs = createDefaultPrefs()
  const picker = createPickerState(prefs)
  picker.open = true
  expect(stepPickerKey(picker, prefs, '6')).toBe('redraw')
  expect(prefs.bar).toBe('warp')
  expect(prefs.phaseShift).toBe(true)
  expect(prefs.badge).toBe('prism')
  expect(stepPickerKey(picker, prefs, 's')).toBe('redraw')
  expect(prefs.bar).not.toBe('warp')
  expect(prefs.phaseShift).toBe(false)
})

test('hot-switches Vector and 8-BIT Pixel banks live via /bar pixel, /bar vector, combo, and Pane v hotkey', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let savedJson = ''
  on('fs.write', (_, e) => {
    if (typeof e.text === 'string') savedJson = e.text
    return { value: undefined }
  })
  on('ui.open', () => ({ value: { isPlaced: true as const } }))

  // Direct dual-bank BMP PUA mapping checks
  expect(mapGlyphCp(0xe900, false)).toBe(0xe900)
  expect(mapGlyphCp(0xe900, true)).toBe(0xec90)
  expect(mapGlyphCp(0xe9b0, true)).toBe(0xecfe)
  expect(mapGlyphCp(0xec8f, true)).toBe(0xef59)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: ACTIVE_TEXT,
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 120,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  // 1. /bar pixel hot-switches PCB + Atom + ECG into U+EC90..U+EF59 pixel bank
  const rPix = await runBar('pixel')
  expect(rPix.text).toContain('画风=8-BIT像素')
  expect(savedJson).toContain('"pixel": true')
  const pixTxt = collectText(await ui.findAll({ type: 'Text' }))
  expect(pixTxt).toMatch(/[\uECF6-\uECF9]+[\uECFA-\uECFD]+/) // pixel PCB on + off
  expect(pixTxt).toMatch(/[\uECFE-\uED0D][\uED0E-\uED1D]/) // pixel Atom L+R
  expect(pixTxt).toMatch(/[\uECB0-\uECBF]{4}/) // pixel ECG

  // 2. Single-line studio combo with pixel + Vol.2 components
  const rCombo = await runBar('pixel polymer badge prism mid tps osc red on doppler on phase off cycle off')
  expect(rCombo.text).toContain('画风=8-BIT像素')
  expect(rCombo.text).toContain('(polymer)')
  expect(rCombo.text).toContain('(prism/mid)')
  expect(rCombo.text).toContain('(osc)')
  const comboTxt = collectText(await ui.findAll({ type: 'Text' }))
  expect(comboTxt).toMatch(/[\uEDE9-\uEDF8]+[\uEDF9-\uEE08]+/) // pixel Polymer on + off
  expect(comboTxt).toMatch(/[\uEE9A-\uEEA9][\uEEAA-\uEEB9]/) // pixel Prism L+R
  expect(comboTxt).toMatch(/[\uEF1A-\uEF29]{4}/) // pixel OSC

  // 3. /bar vector switches cleanly back to vector bank (U+E900..U+EC8F)
  const rVec = await runBar('vector')
  expect(rVec.text).toContain('画风=矢量')
  expect(savedJson).toContain('"pixel": false')
  const vecTxt = collectText(await ui.findAll({ type: 'Text' }))
  expect(vecTxt).toMatch(/[\uEAE0-\uEAEF]+[\uEAF0-\uEAFF]+/)
  expect(vecTxt).toMatch(/[\uEBD0-\uEBDF][\uEBE0-\uEBEF]/)

  // 4. /bar preset retro activates 8-BIT pixel mode automatically
  const rRetro = await runBar('preset retro')
  expect(rRetro.text).toContain('画风=8-BIT像素')
  expect(savedJson).toContain('"pixel": true')
  expect(savedJson).toContain('"bar": "tape"')

  // 5. /bar doctor includes both vector & pixel sample glyphs
  const doc = await runBar('doctor')
  expect(doc.text).toContain('矢量验真')
  expect(doc.text).toContain('像素验真')
  expect(doc.text).toMatch(/[\uE900-\uE90F]/)
  expect(doc.text).toMatch(/[\uEC90-\uEC9F]/)

  // 6. Pane opens reflecting pixel state and 'v' hotkey toggles Vector <-> Pixel
  await runBar('')
  const pane = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'Pane',
    requestId: 'bar-studio',
    surface: 'terminal',
    props: {
      title: 'Aurora 贴纸展板',
      isFocused: true,
      bodyColumns: 92,
      placement: 'inline' as const,
      scroll: { offset: 0, bodyRows: 16 },
      view: {},
    },
  })
  const panePixText = collectText(await pane.findAll({ type: 'Text' }))
  expect(panePixText).toContain('[8-BIT像素]')
  expect(panePixText).toContain('v 像素/矢量')
  expect(panePixText).toMatch(/[\uEDD8-\uEDE7]+\uEDE8+/) // pixel Tape in viewport

  const p = createDefaultPrefs()
  const pk = createPickerState(p)
  pk.open = true
  expect(stepPickerKey(pk, p, 'v')).toBe('redraw')
  expect(p.pixel).toBe(true)
  expect(stepPickerKey(pk, p, 'V')).toBe('redraw')
  expect(p.pixel).toBe(false)
  expect(stepPickerKey(pk, p, '5')).toBe('redraw') // preset 5 = retro
  expect(p.pixel).toBe(true)

  // Autocomplete suggests pixel & vector
  const pxSugs = completeBarSuggestions('/bar pi', 7, 'pi', 5, p)
  expect(pxSugs[0]?.text).toBe('pixel')
  const vecSugs = completeBarSuggestions('/bar vec', 8, 'vec', 5, p)
  expect(vecSugs[0]?.text).toBe('vector')

  await pane.unmount()
  await ui.unmount()
})

test('animates /bar studio Pane after /reload-plugins even without session.start (P0 ticker picker fix)', async ($, on) => {
  const clock = mock.clock(on)
  let invalidations = 0
  on('ui.invalidate', (_, e, next) => {
    invalidations += 1
    return next(e)
  })
  on('ui.open', () => ({ value: { isPlaced: true as const } }))

  // Intentionally skip $.session.start (simulating /reload-plugins where StatusLine mounts first!)
  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: READY_SHORT_TEXT,
      isManaged: false,
      isWorking: false,
      maxRows: 2,
      columns: 100,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  await $.command.run({
    command: 'bar',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

  const pane = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'Pane',
    requestId: 'bar-studio',
    surface: 'terminal',
    props: {
      title: 'Aurora 贴纸展板',
      isFocused: true,
      bodyColumns: 84,
      placement: 'inline' as const,
      scroll: { offset: 0, bodyRows: 16 },
      view: {},
    },
  })

  const beforeText = collectText(await pane.findAll({ type: 'Text' }))
  const invBefore = invalidations
  await clock.advance(500)
  // Studio open MUST keep 10fps redraws active (5 ticks in 500ms) and advance live animations
  expect(invalidations - invBefore).toBeGreaterThanOrEqual(4)
  const afterText = collectText(await pane.findAll({ type: 'Text' }))
  expect(afterText).not.toBe(beforeText)

  await pane.unmount()
  await ui.unmount()
})

test('does not mutate badgePos when moving cursor in opts tab and degrades narrow studio preview cleanly', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true as const } }))

  const prefs = createDefaultPrefs()
  const picker = createPickerState(prefs)
  picker.open = true

  // Navigate to opts tab -> default index is 0
  expect(stepPickerKey(picker, prefs, 'left')).toBe('redraw')
  expect(picker.tab).toBe('opts')
  expect(picker.index).toBe(0)

  // Move down across palette, barMode, mid, left, right, footer -> barMode & badgePos MUST remain unchanged until Space
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // palette
  expect(stepPickerKey(picker, prefs, 'space')).toBe('redraw') // cycles aurora -> borealis
  expect(prefs.palette).toBe('borealis')
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // barMode
  expect(prefs.barMode).toBe('drain')
  expect(stepPickerKey(picker, prefs, 'space')).toBe('redraw') // toggles drain -> used
  expect(prefs.barMode).toBe('used')
  expect(stepPickerKey(picker, prefs, 'space')).toBe('redraw') // toggles used -> drain
  expect(prefs.barMode).toBe('drain')
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // mid
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // left
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // right
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // footer
  expect(prefs.badgePos).toBe('mid')

  // Only Space selects footer
  expect(stepPickerKey(picker, prefs, 'space')).toBe('redraw')
  expect(prefs.badgePos).toBe('footer')

  // Narrow studio pane preview at 44 cols renders without crashing or overflowing
  await $.command.run({
    command: 'bar',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 44 },
  })
  const pane = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'Pane',
    requestId: 'bar-studio',
    surface: 'terminal',
    props: {
      title: 'Aurora 贴纸展板',
      isFocused: true,
      bodyColumns: 44,
      placement: 'inline' as const,
      scroll: { offset: 0, bodyRows: 16 },
      view: {},
    },
  })
  const narrowText = collectText(await pane.findAll({ type: 'Text' }))
  expect(narrowText).toContain('36%')
  expect(narrowText).toContain('58 tps')
  await pane.unmount()
})

test('supports combo Tab completion, resolves badge r/m without conflict, and guards invalid bool switches', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let savedJson = ''
  on('fs.write', (_, e) => {
    if (typeof e.text === 'string') savedJson = e.text
    return { value: undefined }
  })
  on('session.info', () => ({ value: { transcriptPath: '/tmp/t.jsonl', platform: 'linux' as const } }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  // 1. Combo completion inspects the last control keyword
  const p = createDefaultPrefs()
  const afterBadge = completeBarSuggestions('/bar vortex badge r', 19, 'r', 18, p)
  expect(afterBadge[0]?.text).toBe('radar')
  const afterBadgeStyle = completeBarSuggestions('/bar vortex badge pulsar t', 26, 't', 25, p)
  expect(afterBadgeStyle.some((s) => s.text === 'tps')).toBe(true)
  const afterPal = completeBarSuggestions('/bar vortex palette g', 21, 'g', 20, p)
  expect(afterPal[0]?.text).toBe('glacier')
  const afterPalB = completeBarSuggestions('/bar vortex palette b', 21, 'b', 20, p)
  expect(afterPalB[0]?.text).toBe('borealis')

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  // 2. /bar badge r -> radar (not right), /bar badge m -> magnet (not mid), /bar badge atom r -> right
  const rRadar = await runBar('badge r')
  expect(rRadar.text).toContain('(radar/mid)')
  const rMagnet = await runBar('badge m')
  expect(rMagnet.text).toContain('(magnet/mid)')
  const rAtomRight = await runBar('badge atom r')
  expect(rAtomRight.text).toContain('(atom/right)')

  // 3. Invalid boolean value (/bar doppler foo) must NOT flip doppler
  const rBad = await runBar('doppler foo')
  expect(rBad.text).toContain('未识别参数')
  expect(savedJson).not.toContain('"doppler": true')

  // 4. Platform-aware /bar doctor with aurora doctor --fix & Nerd Font v3 Codicons guidance
  const doc = await runBar('doc')
  expect(doc.text).toContain('v2.2')
  expect(doc.text).toContain('aurora doctor --fix')
  expect(doc.text).toContain('U+EA60..U+EC1E')
  expect(doc.text).not.toContain('.\\install.ps1')
})

test('switches 7 curated aurora spectrum palettes including COLORFGBG auto-detection and legacy amber/nord aliases', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('env.get', (_, e) => {
    if (e.name === 'COLORFGBG') return { value: '0;15' }
    return { value: undefined }
  })
  let savedJson = ''
  on('fs.write', (_, e) => {
    if (typeof e.text === 'string') savedJson = e.text
    return { value: undefined }
  })

  expect(normalizePalettePref('amber')).toBe('corona')
  expect(normalizePalettePref('nord')).toBe('glacier')
  expect(normalizePalettePref('BOREALIS')).toBe('borealis')
  expect(normalizePalettePref('sakura')).toBe('sakura')
  expect(normalizePalettePref('auto')).toBe('auto')
  expect(normalizePalettePref('unknown')).toBeNull()

  expect(resolvePaletteId('auto', '0;15')).toBe('latte')
  expect(resolvePaletteId('auto', '15;0')).toBe('aurora')
  expect(resolvePaletteId('auto', '15;8')).toBe('aurora')
  expect(resolvePaletteId('borealis', '0;15')).toBe('borealis')
  expect(resolvePaletteId('corona', '0;15')).toBe('corona')
  expect(resolvePaletteId('glacier', '0;15')).toBe('glacier')
  expect(resolvePaletteId('sakura', '0;15')).toBe('sakura')
  expect(resolvePaletteId('amber', '0;15')).toBe('corona')
  expect(resolvePaletteId('nord', '0;15')).toBe('glacier')

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: ACTIVE_TEXT,
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 120,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  // Switch to borealis -> verify borealis hex (#6ef2c8 teal / #a8f9a2 effort)
  const rBorealis = await runBar('palette borealis')
  expect(rBorealis.text).toContain('色板=borealis')
  expect(savedJson).toContain('"palette": "borealis"')
  const borealisDrawn = JSON.stringify(await ui.drawn())
  expect(borealisDrawn).toContain('#6ef2c8')
  expect(borealisDrawn).toContain('#a8f9a2')

  // Switch to corona -> verify corona hex (#ffd89e teal / #f778ba effort)
  const rCorona = await runBar('palette corona')
  expect(rCorona.text).toContain('色板=corona')
  expect(savedJson).toContain('"palette": "corona"')
  const coronaDrawn = JSON.stringify(await ui.drawn())
  expect(coronaDrawn).toContain('#ffd89e')
  expect(coronaDrawn).toContain('#f778ba')

  // Switch to glacier -> verify glacier hex (#8ef0e8 teal / #c4b5fd effort)
  const rGlacier = await runBar('palette glacier')
  expect(rGlacier.text).toContain('色板=glacier')
  expect(savedJson).toContain('"palette": "glacier"')
  const glacierDrawn = JSON.stringify(await ui.drawn())
  expect(glacierDrawn).toContain('#8ef0e8')
  expect(glacierDrawn).toContain('#c4b5fd')

  // Switch to sakura -> verify sakura hex (#ffc4dd teal / #ff92c2 effort)
  const rSakura = await runBar('palette sakura')
  expect(rSakura.text).toContain('色板=sakura')
  expect(savedJson).toContain('"palette": "sakura"')
  const sakuraDrawn = JSON.stringify(await ui.drawn())
  expect(sakuraDrawn).toContain('#ffc4dd')
  expect(sakuraDrawn).toContain('#ff92c2')

  // Switch to mono -> verify mono hex (#d6e2f2 teal / #e4d6f0 effort)
  await runBar('palette mono')
  expect(savedJson).toContain('"palette": "mono"')
  const monoDrawn = JSON.stringify(await ui.drawn())
  expect(monoDrawn).toContain('#d6e2f2')
  expect(monoDrawn).toContain('#e4d6f0')

  // Switch to latte -> verify latte palette hex (#179299 teal / #4c4f69 primary)
  const rLatte = await runBar('palette latte')
  expect(rLatte.text).toContain('色板=latte')
  expect(savedJson).toContain('"palette": "latte"')
  const latteDrawn = JSON.stringify(await ui.drawn())
  expect(latteDrawn).toContain('#179299')
  expect(latteDrawn).toContain('#4c4f69')

  // Legacy alias amber -> corona
  const rAmberAlias = await runBar('palette amber')
  expect(rAmberAlias.text).toContain('色板=corona')
  expect(savedJson).toContain('"palette": "corona"')
  const amberAliasDrawn = JSON.stringify(await ui.drawn())
  expect(amberAliasDrawn).toContain('#ffd89e')
  expect(amberAliasDrawn).toContain('#f778ba')

  // Legacy alias nord -> glacier
  const rNordAlias = await runBar('palette nord')
  expect(rNordAlias.text).toContain('色板=glacier')
  expect(savedJson).toContain('"palette": "glacier"')
  const nordAliasDrawn = JSON.stringify(await ui.drawn())
  expect(nordAliasDrawn).toContain('#8ef0e8')
  expect(nordAliasDrawn).toContain('#c4b5fd')

  // Switch to auto (COLORFGBG=0;15 -> latte)
  await runBar('palette auto')
  expect(savedJson).toContain('"palette": "auto"')
  expect(JSON.stringify(await ui.drawn())).toContain('#179299')

  await ui.unmount()
})

test('supports saved slots (/bar save & /bar use), short recipe codes (/bar code & /bar <code>), and preserves unknown prefs fields', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let diskPrefs = JSON.stringify({ bar: 'pcb', customExternalFlag: 'keep-me' })
  on('fs.read', (_, e) => {
    if (e.path.replace(/\\/g, '/').endsWith('/prefs.json')) {
      return { value: diskPrefs }
    }
    throw new Error('ENOENT')
  })
  on('fs.write', (_, e) => {
    if (e.path.replace(/\\/g, '/').endsWith('/prefs.json') && typeof e.text === 'string') {
      diskPrefs = e.text
    }
    return { value: undefined }
  })

  // Pure round-trip recipe code tests
  const sample = {
    ...createDefaultPrefs(),
    pixel: true,
    bar: 'chirp' as const,
    badge: 'pulsar' as const,
    badgePos: 'mid' as const,
    tpsMeter: 'gauge' as const,
    lowRed: true,
    doppler: true,
    palette: 'glacier' as const,
  }
  const encoded = encodeRecipeCode(sample)
  expect(encoded).toBe('P:chirp/pulsar-m/gauge/rd@glacier')
  const decoded = decodeRecipeCode(encoded)
  expect(decoded).toEqual({
    pixel: true,
    bar: 'chirp',
    barMode: 'drain',
    badge: 'pulsar',
    badgePos: 'mid',
    tpsMeter: 'gauge',
    lowRed: true,
    doppler: true,
    phaseShift: false,
    cycle: false,
    palette: 'glacier',
  })
  // Legacy recipe aliases (@nord -> glacier, @amber -> corona) and new aurora palettes decode cleanly
  expect(decodeRecipeCode('P:chirp/pulsar-m/gauge/rd@nord')?.palette).toBe('glacier')
  expect(decodeRecipeCode('P:chirp/pulsar-m/gauge/rd@amber')?.palette).toBe('corona')
  expect(decodeRecipeCode('P:chirp/pulsar-m/gauge/rd@borealis')?.palette).toBe('borealis')
  expect(decodeRecipeCode('P:chirp/pulsar-m/gauge/rd@sakura')?.palette).toBe('sakura')
  expect(encodeRecipeCode({ ...createDefaultPrefs(), badge: 'off', tpsMeter: 'off' })).toBe(
    'V:pcb/off/off/r',
  )
  expect(decodeRecipeCode('V:pcb/off/off/r')?.badge).toBe('off')

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  // Apply short recipe code with legacy @nord alias -> smoothly upgrades to glacier
  const rApply = await runBar('P:chirp/pulsar-m/gauge/rd@nord')
  expect(rApply.text).toContain('画风=8-BIT像素')
  expect(rApply.text).toContain('色板=glacier')
  expect(rApply.text).toContain('(chirp)')
  expect(rApply.text).toContain('(pulsar/mid)')
  expect(rApply.text).toContain('(gauge)')
  expect(diskPrefs).toContain('"customExternalFlag": "keep-me"')

  // /bar code shows canonical glacier recipe code
  const rCode = await runBar('code')
  expect(rCode.text).toContain('P:chirp/pulsar-m/gauge/rd@glacier')

  // /bar save night -> change skin -> /bar use night restores it cleanly (without nested saved)
  const rSave = await runBar('save night')
  expect(rSave.text).toContain('已保存收藏槽 "night"')
  const parsedDisk = JSON.parse(diskPrefs) as { saved?: Record<string, Record<string, unknown>> }
  expect(parsedDisk.saved?.night?.bar).toBe('chirp')
  expect(parsedDisk.saved?.night?.saved).toBeUndefined()

  await runBar('reset')
  expect(JSON.parse(diskPrefs).bar).toBe('pcb')

  const rUse = await runBar('use night')
  expect(rUse.text).toContain('已套用收藏槽 "night"')
  expect(rUse.text).toContain('(chirp)')
  expect(rUse.text).toContain('色板=glacier')
})

test('renders physical phase micro-semantics: Prompt Cache 5m warm-down and multi-subagent concurrency tag', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  let agents: AgentInfo[] = [
    {
      id: 'sub-a',
      description: 'Worker A',
      type: 'general-purpose',
      status: 'running' as const,
      kind: 'local_agent' as const,
      taskStatus: 'running' as const,
      label: 'A',
      startTime: 1_000,
      cwd: '/',
      tokenCount: 1000,
      tokenSamples: [1000],
      hasRow: true,
    },
    {
      id: 'sub-b',
      description: 'Worker B',
      type: 'general-purpose',
      status: 'running' as const,
      kind: 'local_agent' as const,
      taskStatus: 'running' as const,
      label: 'B',
      startTime: 1_000,
      cwd: '/',
      tokenCount: 1000,
      tokenSamples: [1000],
      hasRow: true,
    },
  ]
  on('agent.list', () => ({ value: agents }))

  on('turn.step', async function* (_, e) {
    yield { kind: 'text', index: 0, text: 'hello world' }
    const usage = {
      input_tokens: 100,
      output_tokens: 20,
      cache_read_input_tokens: 900,
      cache_creation_input_tokens: 0,
      model: e.model,
    }
    yield { kind: 'stop', stopReason: 'end_turn', usage }
    return {
      turnId: e.turnId,
      index: e.index,
      answer: 'hello world',
      toolUses: [],
      stopReason: 'end_turn',
      usage,
    }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: ACTIVE_TEXT,
      isManaged: false,
      isWorking: false,
      maxRows: 2,
      columns: 120,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  // 1. Multi-subagent concurrency tag ×2 appears beside non-footer badge when activeAgents >= 2
  await clock.advance(100)
  expect(collectText(await ui.findAll({ type: 'Text' }))).toContain('×2')

  // Drops to 1 running agent -> ×N disappears cleanly
  agents = [agents[0]!]
  await clock.advance(3100)
  expect(collectText(await ui.findAll({ type: 'Text' }))).not.toContain('×')

  // 2. Prompt Cache 5-minute warm-down after a completed turn.step
  agents = []
  const stream = $.turn.step({
    turnId: 'turn-cache',
    index: 0,
    model: 'opus',
    messageCount: 1,
  })
  for await (const _c of stream) {}

  // Helper to find color of the '9' digit in 'cache 94%' regardless of sheen splitting or run merging
  const findCacheDigitHex = (tree: unknown): string | null => {
    let acc = ''
    const walk = (node: unknown): string | null => {
      if (!node || typeof node !== 'object') return null
      if (Array.isArray(node)) {
        for (const item of node) {
          const hit = walk(item)
          if (hit) return hit
        }
        return null
      }
      const obj = node as { type?: string; props?: { color?: string }; children?: unknown[] }
      if (obj.type === 'Text' && Array.isArray(obj.children) && typeof obj.props?.color === 'string') {
        const txt = obj.children.map((c) => (typeof c === 'string' ? c : '')).join('')
        const before = acc
        acc += txt
        if (!before.includes('cache 9') && acc.includes('cache 9')) {
          return obj.props.color
        }
      }
      return obj.children ? walk(obj.children) : null
    }
    return walk(tree)
  }

  // Immediately after stop: cache 94% is green (#a6e3a1 -> G > R)
  await ui.redraw({
    text: ACTIVE_TEXT,
    isManaged: false,
    isWorking: false,
    maxRows: 2,
    columns: 120,
  })
  const freshHex = findCacheDigitHex(await ui.drawn())
  expect(freshHex).not.toBeNull()
  expect(parseInt(freshHex!.slice(3, 5), 16)).toBeGreaterThan(parseInt(freshHex!.slice(1, 3), 16))

  // Advance 250 seconds (4m10s, inside 240s..300s amber window -> R > G > B)
  await clock.advance(250_000)
  await ui.redraw({
    text: ACTIVE_TEXT,
    isManaged: false,
    isWorking: false,
    maxRows: 2,
    columns: 120,
  })
  const warnHex = findCacheDigitHex(await ui.drawn())
  expect(warnHex).not.toBeNull()
  const wr = parseInt(warnHex!.slice(1, 3), 16)
  const wg = parseInt(warnHex!.slice(3, 5), 16)
  const wb = parseInt(warnHex!.slice(5, 7), 16)
  expect(wr).toBeGreaterThan(wg)
  expect(wg).toBeGreaterThan(wb)

  // Advance another 60 seconds (310s > 300s cold cache -> muted dim #888fa8, B >= R)
  await clock.advance(60_000)
  await ui.redraw({
    text: ACTIVE_TEXT,
    isManaged: false,
    isWorking: false,
    maxRows: 2,
    columns: 120,
  })
  const coldHex = findCacheDigitHex(await ui.drawn())
  expect(coldHex).not.toBeNull()
  const cr = parseInt(coldHex!.slice(1, 3), 16)
  const cb = parseInt(coldHex!.slice(5, 7), 16)
  expect(cb).toBeGreaterThanOrEqual(cr)

  await ui.unmount()
})

test('applies whitelisted project .aurora.json override, parses • in names, handles Unicode ZWJ, and formats OSC 9;4', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let wrotePrefs = false
  on('fs.read', (_, e) => {
    const p = e.path.replace(/\\/g, '/')
    if (p.endsWith('/.aurora.json')) {
      return {
        value: JSON.stringify({
          bar: 'vortex',
          palette: 'nord',
          badge: 'crystal',
          unknownEvilField: 'should-be-ignored',
          bar2: 123,
        }),
      }
    }
    return { value: '{}' }
  })
  on('fs.write', () => {
    wrotePrefs = true
    return { value: undefined }
  })

  // Pure whitelist check (legacy amber -> corona alias)
  const parsedOvr = parseProjectOverride({
    preset: 'cyber',
    palette: 'amber',
    bar: 'not-a-valid-bar',
    exec: 'rm -rf /',
  })
  expect(parsedOvr).toEqual({
    bar: 'chirp',
    badge: 'pulsar',
    badgePos: 'mid',
    tpsMeter: 'gauge',
    pixel: false,
    lowRed: true,
    cycle: false,
    doppler: true,
    phaseShift: false,
    palette: 'corona',
  })
  expect(parseProjectOverride({ palette: 'borealis' })).toEqual({ palette: 'borealis' })
  expect(parseProjectOverride({ palette: 'sakura' })).toEqual({ palette: 'sakura' })

  // parseStatusText with • inside provider and model
  const bulletProvider = [
    'opus xhigh • Google • Vertex [prod]                     12K tokens',
    '1M Context ━━━━────── 20%                                   ready',
  ].join('\n')
  const pProv = parseStatusText(bulletProvider)
  expect(pProv?.modelHead).toBe('opus')
  expect(pProv?.effort).toBe('xhigh')
  expect(pProv?.provider).toBe('Google · Vertex [prod]')

  const bulletModel = [
    'Model • Alpha high • Acme                               12K tokens',
    '1M Context ━━━━────── 20%                                   ready',
  ].join('\n')
  const pMod = parseStatusText(bulletModel)
  expect(pMod?.modelHead).toBe('Model • Alpha')
  expect(pMod?.effort).toBe('high')
  expect(pMod?.provider).toBe('Acme')

  // Unicode width & safe truncation (ZWSP, ZWJ emoji)
  expect(displayWidth('A\u200bB')).toBe(2)
  expect(displayWidth('👨‍💻')).toBe(2)
  expect(truncateDisplay('hello👨‍💻world', 7)).toBe('hello…')

  // OSC 9;4 pure formatter
  expect(formatOsc94Progress(true, 42)).toBe('\x1b]9;4;1;42\x07')
  expect(formatOsc94Progress(true, 85)).toBe('\x1b]9;4;2;85\x07')
  expect(formatOsc94Progress(false, 85)).toBe('\x1b]9;4;0\x07')

  // End-to-end .aurora.json override without polluting global prefs.json
  await $.session.start({ cwd: '/repo/demo', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: ACTIVE_TEXT,
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 120,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)
  await clock.advance(100)
  const txt = collectText(await ui.findAll({ type: 'Text' }))
  expect(txt).toMatch(/[\uEB40-\uEB4F]+\uEB50+/) // vortex bar from .aurora.json
  expect(txt).toMatch(/[\uEC40-\uEC4F]/) // crystal badge from .aurora.json
  expect(JSON.stringify(await ui.drawn())).toContain('#8ef0e8') // nord teal from .aurora.json
  expect(wrotePrefs).toBe(false)

  await ui.unmount()
})

test('toggles barMode drain vs used via /bar fill, shorthand, key=val, Tab completion, saved slots, and .aurora.json', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let diskPrefs = '{}'
  on('fs.read', (_, e) => {
    if (e.path.replace(/\\/g, '/').endsWith('/prefs.json')) {
      return { value: diskPrefs }
    }
    throw new Error('ENOENT')
  })
  on('fs.write', (_, e) => {
    if (e.path.replace(/\\/g, '/').endsWith('/prefs.json') && typeof e.text === 'string') {
      diskPrefs = e.text
    }
    return { value: undefined }
  })

  // Autocomplete covers top-level fill/drain/used and fill sub-options
  const p = createDefaultPrefs()
  expect(completeBarSuggestions('/bar fi', 7, 'fi', 5, p).some((s) => s.text === 'fill')).toBe(true)
  expect(completeBarSuggestions('/bar dr', 7, 'dr', 5, p)[0]?.text).toBe('drain')
  expect(completeBarSuggestions('/bar us', 7, 'us', 5, p).some((s) => s.text === 'used')).toBe(true)
  const fillOpts = completeBarSuggestions('/bar fill ', 10, '', 10, p)
  expect(fillOpts.map((s) => s.text)).toEqual(['drain', 'used'])
  expect(completeBarSuggestions('/bar dna fi', 11, 'fi', 9, p)[0]?.text).toBe('fill')

  // .aurora.json whitelist accepts barMode
  expect(parseProjectOverride({ barMode: 'used' })).toEqual({ barMode: 'used' })
  expect(parseProjectOverride({ barMode: 'invalid' })).toBeNull()

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const status36 = [
    'opus high • Google                                           2.1M tokens',
    '1M Context ━━━━━━━━━━━━━━ 36% · cache 90%              64 tps  avg 40',
  ].join('\n')

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: status36,
      isManaged: false,
      isWorking: true,
      maxRows: 2,
      columns: 110,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)

  const countPcbCells = (txt: string) => {
    const lit = (txt.match(/[\uE9A8-\uE9AB]/g) ?? []).length
    const dim = (txt.match(/[\uE9AC-\uE9AF]/g) ?? []).length
    return { lit, dim }
  }

  // Default drain at 36% used => 64% remaining: more lit cells than dim cells, number stays 36%
  const drainTxt = collectText(await ui.findAll({ type: 'Text' }))
  expect(drainTxt).toContain('36%')
  const drainCounts = countPcbCells(drainTxt)
  expect(drainCounts.lit).toBeGreaterThan(drainCounts.dim)

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  // Switch to /bar fill used => 36% used: fewer lit cells than dim cells, number STILL 36%
  const rUsed = await runBar('fill used')
  expect(rUsed.text).toContain('正向已用(used)')
  expect(diskPrefs).toContain('"barMode": "used"')
  const usedTxt = collectText(await ui.findAll({ type: 'Text' }))
  expect(usedTxt).toContain('36%')
  const usedCounts = countPcbCells(usedTxt)
  expect(usedCounts.lit).toBeGreaterThan(0)
  expect(usedCounts.lit).toBeLessThan(usedCounts.dim)
  expect(usedCounts.lit + usedCounts.dim).toBe(drainCounts.lit + drainCounts.dim)

  // Save slot preserves barMode: 'used'
  await runBar('save forward')
  expect(JSON.parse(diskPrefs).saved.forward.barMode).toBe('used')

  // Shorthand /bar drain & key=val barMode=used / fill=drain
  await runBar('drain')
  expect(JSON.parse(diskPrefs).barMode).toBe('drain')
  await runBar('barMode=used')
  expect(JSON.parse(diskPrefs).barMode).toBe('used')
  await runBar('fill=drain')
  expect(JSON.parse(diskPrefs).barMode).toBe('drain')

  // Restore saved slot restores barMode: 'used'
  const rUse = await runBar('use forward')
  expect(rUse.text).toContain('正向已用(used)')
  expect(JSON.parse(diskPrefs).barMode).toBe('used')

  // At 0% used in 'used' mode, bar renders all dim cells (0 lit)
  await ui.redraw({
    text: READY_SHORT_TEXT,
    isManaged: false,
    isWorking: false,
    maxRows: 2,
    columns: 110,
  })
  const zeroUsedCounts = countPcbCells(collectText(await ui.findAll({ type: 'Text' })))
  expect(zeroUsedCounts.lit).toBe(0)
  expect(zeroUsedCounts.dim).toBeGreaterThan(0)

  await ui.unmount()
})

test('supports unified short recipe protocol (/-, omitted flags, u, @auto, uppercase) and 256-color COLORFGBG / theme env auto-detection', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let diskPrefs = '{}'
  on('fs.write', (_, e) => {
    if (typeof e.text === 'string') diskPrefs = e.text
    return { value: undefined }
  })

  // 1. Recipe code round-trip: all 5 flags false encodes as '/-'
  const allOff = {
    ...createDefaultPrefs(),
    lowRed: false,
    doppler: false,
    phaseShift: false,
    cycle: false,
    barMode: 'drain' as const,
  }
  expect(encodeRecipeCode(allOff)).toBe('V:pcb/atom-m/ecg/-')

  // Decoding '/-' AND omitted '/<flags>' BOTH yield all 5 flags false (never silently re-enabling lowRed!)
  for (const code of ['V:pcb/atom-m/ecg/-', 'V:pcb/atom-m/ecg', 'v:pcb/atom-m/ecg/-@aurora']) {
    const dec = decodeRecipeCode(code)
    expect(dec).toEqual({
      pixel: false,
      bar: 'pcb',
      barMode: 'drain',
      badge: 'atom',
      badgePos: 'mid',
      tpsMeter: 'ecg',
      lowRed: false,
      doppler: false,
      phaseShift: false,
      cycle: false,
      palette: 'aurora',
    })
  }

  // 'u' flag + '@auto' + uppercase tolerance round-trip
  const usedAuto = {
    ...createDefaultPrefs(),
    pixel: true,
    bar: 'chirp' as const,
    barMode: 'used' as const,
    badge: 'pulsar' as const,
    badgePos: 'left' as const,
    tpsMeter: 'gauge' as const,
    lowRed: true,
    doppler: true,
    palette: 'auto' as const,
  }
  expect(encodeRecipeCode(usedAuto)).toBe('P:chirp/pulsar-l/gauge/rdu@auto')
  expect(decodeRecipeCode('P:CHIRP/PULSAR-L/GAUGE/RDU@AUTO')).toEqual({
    pixel: true,
    bar: 'chirp',
    barMode: 'used',
    badge: 'pulsar',
    badgePos: 'left',
    tpsMeter: 'gauge',
    lowRed: true,
    doppler: true,
    phaseShift: false,
    cycle: false,
    palette: 'auto',
  })

  // 2. COLORFGBG 16-color, 256-color cube/grayscale, trailing semicolon, and AURORA_THEME/TERM_THEME precedence
  expect(resolvePaletteId('auto', '15;16')).toBe('aurora')   // 256-color pure black (was misdetected before!)
  expect(resolvePaletteId('auto', '15;232')).toBe('aurora')  // 256-color darkest grayscale
  expect(resolvePaletteId('auto', '15;243')).toBe('aurora')  // 256-color dark gray boundary
  expect(resolvePaletteId('auto', '15;244')).toBe('latte')   // 256-color light gray boundary
  expect(resolvePaletteId('auto', '15;231')).toBe('latte')   // 256-color pure white
  expect(resolvePaletteId('auto', '0;15;')).toBe('latte')    // trailing semicolon
  expect(resolvePaletteId('auto', '15;0', { auroraTheme: 'light' })).toBe('latte')
  expect(resolvePaletteId('auto', '0;15', { termTheme: 'dark' })).toBe('aurora')
  expect(resolvePaletteId('auto', '15;abc')).toBe('aurora')

  // 3. Verify latte darkened barEmpty (#868a9c = [134, 138, 156]) in rendered StatusLine and '/bar V:pcb/atom-m/ecg/-'
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 120 },
    })

  const rAllOff = await runBar('V:pcb/atom-m/ecg/-@latte')
  expect(rAllOff.text).toContain('残血告警=关')
  expect(rAllOff.text).toContain('方向=满血递减(drain)')
  expect(JSON.parse(diskPrefs).lowRed).toBe(false)
  expect(JSON.parse(diskPrefs).palette).toBe('latte')

  const ui = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'StatusLine',
    surface: 'terminal',
    props: {
      text: ACTIVE_TEXT,
      isManaged: false,
      isWorking: false,
      maxRows: 2,
      columns: 120,
    },
  })
  expect(await ui.keepsBeneath()).toBe(false)
  expect(JSON.stringify(await ui.drawn())).toContain('#868a9c')

  // 4. parseStatusText edge cases (empty input + ultra-narrow degraded output)
  expect(parseStatusText('')).toBeNull()
  expect(parseStatusText('   \n  ')).toBeNull()
  const ultraNarrow = parseStatusText('opus xhigh\n1M 38%')
  expect(ultraNarrow?.modelHead).toBe('opus')
  expect(ultraNarrow?.effort).toBe('xhigh')
  expect(ultraNarrow?.percent).toBe(38)

  await ui.unmount()
})

test('studio picker clamps cursor without wrap-around, renders wide cheatsheet, and prevents narrow footer clipping', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('clock.every', () => ({ value: undefined }))

  // 1. Clamped cursor: pressing up at top (0) stays 0; pressing down at bottom (15) stays 15
  const prefs = createDefaultPrefs()
  const picker = createPickerState(prefs)
  picker.tab = 'bar'
  picker.index = 0
  stepPickerKey(picker, prefs, 'up')
  expect(picker.index).toBe(0)
  stepPickerKey(picker, prefs, 'pageup')
  expect(picker.index).toBe(0)

  for (let i = 0; i < 30; i += 1) {
    stepPickerKey(picker, prefs, 'down')
  }
  expect(picker.index).toBe(15)
  expect(prefs.bar).toBe('warp')
  stepPickerKey(picker, prefs, 'down')
  expect(picker.index).toBe(15)
  stepPickerKey(picker, prefs, 'pagedown')
  expect(picker.index).toBe(15)

  // 2. Wide pane (112 cols) renders side command cheatsheet & recipe code
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({
    command: 'bar',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 112 },
  })
  const widePane = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'Pane',
    requestId: 'bar-studio',
    surface: 'terminal',
    props: {
      title: 'Aurora 贴纸展板',
      isFocused: true,
      bodyColumns: 112,
      placement: 'inline' as const,
      scroll: { offset: 0, bodyRows: 18 },
      view: {},
    },
  })
  const wideTxt = collectText(await widePane.findAll({ type: 'Text' }))
  const wideDrawn = JSON.stringify(await widePane.drawn())
  expect(wideTxt).toContain('按 d 一键演示')
  expect(wideTxt).toContain('f 方向')
  expect(wideTxt).toContain('c 切色板')
  expect(wideTxt).toContain('V:')
  // High-contrast backdrop readability: crisp '▸ ' focus indicator, inline preview divider, lifted rule & bright tip
  expect(wideTxt).toContain('▸ ')
  expect(wideTxt).toContain('实时预览')
  expect(wideDrawn).toContain('#f4f8ff')
  expect(wideDrawn).toContain('#9297a8')
  // Wide 2-column gallery renders ALL 16 bars at once (both 01 on left and 16 on right)
  expect(wideTxt).toContain('01 PCB')
  expect(wideTxt).toContain('16 曲速星轨')
  expect(wideTxt).toContain(' │ ')

  // 3. Narrow pane (58 cols) picks compact footer help without clipping mid-token
  await widePane.redraw({
    title: 'Aurora 贴纸展板',
    isFocused: true,
    bodyColumns: 58,
    placement: 'inline' as const,
    scroll: { offset: 0, bodyRows: 18 },
    view: {},
  })
  const narrowTxt = collectText(await widePane.findAll({ type: 'Text' }))
  expect(narrowTxt).toContain('Esc 退')
  expect(narrowTxt).not.toMatch(/· p$/)

  await widePane.unmount()
})

test('supports /bar demo showcase mode with 0->99% ramp, 0->120 tps surge, d hotkey toggle, and auto-cycle handover', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  const clock = mock.clock(on)

  // Verify demo telemetry ramp curve (idle ignition -> surge -> overload -> cooldown)
  const s0 = sampleDemoTelemetry(0)
  const s50 = sampleDemoTelemetry(50)
  const s85 = sampleDemoTelemetry(85)
  const s118 = sampleDemoTelemetry(118)
  expect(s0.pct).toBe(0)
  expect(s0.tps).toBe(0)
  expect(s50.pct).toBeGreaterThan(45)
  expect(s50.tps).toBeGreaterThan(80)
  expect(s85.pct).toBeGreaterThanOrEqual(80)
  expect(s118.pct).toBe(0)
  expect(s118.tps).toBe(0)

  // Key 'd' toggles demoActive cleanly and manual cursor moves release auto-cycle
  const prefs = createDefaultPrefs()
  const picker = createPickerState(prefs)
  expect(picker.demoActive).toBe(false)
  expect(stepPickerKey(picker, prefs, 'd')).toBe('redraw')
  expect(picker.demoActive).toBe(true)
  expect(picker.demoAutoCycle).toBe(true)
  // 'f' toggles barMode (drain <-> used) and 'c' cycles all 6 dark aurora palettes directly by single hotkey
  expect(stepPickerKey(picker, prefs, 'f')).toBe('redraw')
  expect(prefs.barMode).toBe('used')
  expect(picker.demoAutoCycle).toBe(false)
  expect(stepPickerKey(picker, prefs, 'c')).toBe('redraw')
  expect(prefs.palette).toBe('borealis')
  expect(stepPickerKey(picker, prefs, 'c')).toBe('redraw')
  expect(prefs.palette).toBe('corona')
  expect(stepPickerKey(picker, prefs, 'c')).toBe('redraw')
  expect(prefs.palette).toBe('glacier')
  expect(stepPickerKey(picker, prefs, 'c')).toBe('redraw')
  expect(prefs.palette).toBe('sakura')
  expect(stepPickerKey(picker, prefs, 'c')).toBe('redraw')
  expect(prefs.palette).toBe('mono')
  expect(stepPickerKey(picker, prefs, 'c')).toBe('redraw')
  expect(prefs.palette).toBe('aurora')
  expect(stepPickerKey(picker, prefs, 'd')).toBe('redraw')
  expect(picker.demoActive).toBe(false)

  // /bar demo opens studio directly in active showcase mode and ramps live on clock ticks
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({
    command: 'bar',
    args: 'demo',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 112 },
  })
  const pane = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'Pane',
    requestId: 'bar-studio',
    surface: 'terminal',
    props: {
      title: 'Aurora 贴纸展板',
      isFocused: true,
      bodyColumns: 112,
      placement: 'inline' as const,
      scroll: { offset: 0, bodyRows: 18 },
      view: {},
    },
  })
  const t0 = collectText(await pane.findAll({ type: 'Text' }))
  expect(t0).toContain('[演示中]')
  expect(t0).toContain('ready')

  await clock.advance(6000) // tick ~60 -> high speed surge
  const t60 = collectText(await pane.findAll({ type: 'Text' }))
  expect(t60).toContain('演示')
  expect(t60).toMatch(/\d+\s+tps/)

  await pane.unmount()
})

test('opens direct interactive visual pickers for /bar color, context, preset, badge, tps, opts with concise English command menu', async ($, on) => {
  const registered: { name?: string; description?: string; argumentHint?: string }[] = []
  on('command.register', (_, e) => {
    registered.push(e as { name?: string; description?: string; argumentHint?: string })
    return { value: { command: e.name } }
  })
  on('clock.every', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.open', () => ({ value: { isPlaced: true as const } }))
  on('ui.close', () => ({ value: undefined }))
  let savedJson = ''
  on('fs.write', (_, e) => {
    if (typeof e.text === 'string') savedJson = e.text
    return { value: undefined }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  // 1. Concise English command description & clean top-level autocomplete (does not flood 40+ items on bare `/bar `)
  const barCmd = registered.find((r) => r.name === 'bar')
  expect(barCmd?.description).toBe('Customize Aurora statusline')
  const basePrefs = createDefaultPrefs()
  const bareSugs = completeBarSuggestions('/bar ', 5, '', 5, basePrefs)
  expect(bareSugs.length).toBeLessThanOrEqual(12)
  expect(bareSugs.map((s) => s.text)).toContain('color')
  expect(bareSugs.map((s) => s.text)).toContain('context')
  expect(bareSugs.map((s) => s.text)).toContain('preset')
  // Typing a prefix still unlocks all 16 bars directly
  const dnaSugs = completeBarSuggestions('/bar dn', 7, 'dn', 5, basePrefs)
  expect(dnaSugs[0]?.text).toBe('dna')

  const runBar = (args: string) =>
    $.command.run({
      command: 'bar',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 112 },
    })

  const PANE_PROPS = {
    title: 'Aurora 贴纸展板',
    isFocused: true,
    bodyColumns: 112,
    placement: 'inline' as const,
    scroll: { offset: 0, bodyRows: 18 },
    view: {},
  }

  // 2. `/bar color` opens directly on Color tab with all 8 palettes & live preview
  await runBar('color')
  const pane = await $.ui.mount({
    plugin: 'aurora-statusline',
    component: 'Pane',
    requestId: 'bar-studio',
    surface: 'terminal',
    props: PANE_PROPS,
  })
  const colorText = collectText(await pane.findAll({ type: 'Text' }))
  expect(colorText).toContain('[配色 8]')
  expect(colorText).toContain('原版极光')
  expect(colorText).toContain('翡翠北极光')
  expect(colorText).toContain('磁暴红极光')
  expect(colorText).toContain('Fable 5.2')

  // Scrolling down in Color tab previews borealis live inside the Pane
  await $.ui.scroll({
    component: 'Pane',
    requestId: 'bar-studio',
    offset: 1,
    by: 1,
    bodyRows: 18,
    contentRows: 18,
    origin: { kind: 'person' },
  })
  await pane.redraw(PANE_PROPS)
  expect(collectText(await pane.findAll({ type: 'Text' }))).toContain('2/8')
  expect(collectText(await pane.findAll({ type: 'Text' }))).toContain('翡翠北极光')

  // 3. `/bar context` opens directly on Context tab (drain / used / doppler / phase)
  await runBar('context')
  await pane.redraw(PANE_PROPS)
  const ctxText = collectText(await pane.findAll({ type: 'Text' }))
  expect(ctxText).toContain('[Context 6]')
  expect(ctxText).toContain('满血递减 · 经典极光')
  expect(ctxText).toContain('正向已用 · 经典极光')
  expect(ctxText).toContain('多普勒红移')
  await $.ui.scroll({
    component: 'Pane',
    requestId: 'bar-studio',
    offset: 1,
    by: 1,
    bodyRows: 18,
    contentRows: 18,
    origin: { kind: 'person' },
  })
  await pane.redraw(PANE_PROPS)
  expect(collectText(await pane.findAll({ type: 'Text' }))).toContain('2/6')
  expect(collectText(await pane.findAll({ type: 'Text' }))).toContain('正向已用')

  // 4. `/bar preset`, `/bar badge`, `/bar tps`, `/bar opts` each open directly on their respective tab
  await runBar('preset')
  await pane.redraw(PANE_PROPS)
  expect(collectText(await pane.findAll({ type: 'Text' }))).toContain('[套装 7]')

  await runBar('badge')
  await pane.redraw(PANE_PROPS)
  expect(collectText(await pane.findAll({ type: 'Text' }))).toContain('[挂件 12]')

  await runBar('tps')
  await pane.redraw(PANE_PROPS)
  expect(collectText(await pane.findAll({ type: 'Text' }))).toContain('[TPS 仪 7]')

  await runBar('opts')
  await pane.redraw(PANE_PROPS)
  expect(collectText(await pane.findAll({ type: 'Text' }))).toContain('[位置与开关]')

  // 5. Verify pure key state machine for color & context selection + Enter confirm
  const p2 = createDefaultPrefs()
  const pk2 = createPickerState(p2)
  pk2.open = true
  pk2.tab = 'color'
  pk2.index = 0
  expect(stepPickerKey(pk2, p2, 'down')).toBe('redraw')
  expect(p2.palette).toBe('borealis')
  expect(stepPickerKey(pk2, p2, 'down')).toBe('redraw')
  expect(p2.palette).toBe('corona')
  expect(stepPickerKey(pk2, p2, 'return')).toBe('confirm')
  pk2.tab = 'context'
  pk2.index = 0
  expect(stepPickerKey(pk2, p2, 'down')).toBe('redraw')
  expect(p2.barMode).toBe('used')
  expect(stepPickerKey(pk2, p2, 'down')).toBe('redraw')
  expect(p2.barMode).toBe('drain')
  expect(p2.doppler).toBe(true)

  await pane.unmount()
  expect(savedJson).toBe('')
})

