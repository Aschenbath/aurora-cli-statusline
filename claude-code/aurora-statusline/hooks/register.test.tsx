import type { AgentInfo } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import { parseStatusText } from './register.tsx'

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
  'GPT-6.3 Astra medium • 演示渠道 2  │  12.4K tokens',
  '1M Context ━━──────── 18% · cache 81%  │  52 tps  avg 46',
].join('\n')

const LEGACY_TEXT = [
  '\x1b[38;2;226;232;250mgemini-4-neon-cc-format · google-cloud [demo]\x1b[0m · \x1b[38;2;243;166;214mhigh\x1b[0m                    \x1b[38;2;137;180;250m5.45M\x1b[0m tokens',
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
  expect(fullText).toMatch(/GPT-6\.3 Astra medium [\uE9B0-\uE9BF][\uE9C0-\uE9CF] 演示渠道 2/)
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
  expect(legacyText).toMatch(/gemini-4-neon-cc-format high [\uE9B0-\uE9BF][\uE9C0-\uE9CF] google-cloud \[demo\]/)
  const parsedLegacy = parseStatusText(LEGACY_TEXT)
  expect(parsedLegacy?.provider).toBe('google-cloud [demo]')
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
    'gemini-4-neon-cc-format xhigh • Google [demo]            136.40M tokens',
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
