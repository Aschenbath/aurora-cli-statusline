import type { AgentInfo } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import {
  completeBarSuggestions,
  computeOverlapLastTps,
  createDefaultPrefs,
  createPickerState,
  intervalsDurationMs,
  mapGlyphCp,
  mergeIntervals,
  parseStatusText,
  resolveUniqueBarPrefix,
  stepPickerKey,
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
  expect(pSugs[0]?.text).toBe('pcb')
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

  // 2. /bar (no args) opens native Pane with transparent bg & 16 rows
  const openRes = await runBar('')
  expect(openRes.text).toBeUndefined()
  expect(openedArgs.length).toBe(1)
  expect(openedArgs[0]).toEqual({
    id: 'bar-studio',
    focus: true,
    closeOnEscape: true,
    rows: 16,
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
  // (Verify pure key state machine across all 4 tabs, toggles, 3-stage load preview, reset, confirm, cancel)
  const prefs = createDefaultPrefs()
  const picker = createPickerState(prefs)
  picker.open = true
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw')
  expect(prefs.bar).toBe('dna')
  expect(stepPickerKey(picker, prefs, 'right')).toBe('redraw')
  expect(picker.tab).toBe('badge')
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw')
  expect(prefs.badge).toBe('planet')
  expect(stepPickerKey(picker, prefs, 'right')).toBe('redraw')
  expect(picker.tab).toBe('tps')
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw')
  expect(prefs.tpsMeter).toBe('fft')
  expect(stepPickerKey(picker, prefs, 'right')).toBe('redraw')
  expect(picker.tab).toBe('opts')
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // left
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // right
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // footer
  expect(prefs.badgePos).toBe('footer')
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // lowRed
  expect(stepPickerKey(picker, prefs, 'down')).toBe('redraw') // doppler
  expect(stepPickerKey(picker, prefs, 'space')).toBe('redraw')
  expect(prefs.doppler).toBe(true)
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
