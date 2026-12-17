import type { AgentInfo, EngineInterface, Register, Timer, TurnUsage } from 'claude-code'

type Rgb = readonly [number, number, number]

type Span = {
  text: string
  rgb: Rgb
  sheen: number
  bold?: boolean
}

type StyledRun = {
  text: string
  color: string
  weight?: 'semibold'
}

type ParsedStatus = {
  modelHead: string
  provider: string | null
  effort: string
  tokensText: string
  maxText: string
  percent: number | null
  cachePct: number | null
  lastTps: string | null
  avgTps: string | null
  isReady: boolean
}

type ActiveStep = {
  id: number
  isSubagent: boolean
  reqStartMs: number
  firstChunkMs: number | null
  estOutputTokens: number
}

type SubagentTrack = {
  engineUsageTotal: number
  engineTokenCount: number
  stepTotal: number
  pendingStepTokens: number
}

type LiveState = {
  sessionGeneration: number
  stepSeq: number
  activeSteps: Map<number, ActiveStep>
  nowMs: number
  bucketTicks: Int32Array
  bucketTokens: Float64Array
  windowStartMs: number | null
  liveTps: number | null
  calibration: number

  lastSettledTps: number | null
  settledSignature: string | null
  pendingMainTokens: number
  subagentTracks: Map<string, SubagentTrack>
  runningAgentCount: number
  hasRunningAgents: boolean
  hasSubagentSettled: boolean
  sessionOutTokens: number
  sessionDurSec: number

  startedFresh: boolean
  lastSignature: string | null
}

type BarStyle = 'pcb' | 'dna' | 'ecg' | 'quantum' | 'solenoid' | 'vernier'
type BadgeStyle = 'atom' | 'planet' | 'cradle' | 'radar' | 'benzene' | 'isotope' | 'off'
type BadgePos = 'mid' | 'left' | 'right' | 'footer'
type TpsMeterStyle = 'ecg' | 'fft' | 'gyro' | 'cradle' | 'off'

type ThemePrefs = {
  bar: BarStyle
  badge: BadgeStyle
  badgePos: BadgePos
  tpsMeter: TpsMeterStyle
  lowRed: boolean
}

type AnimState = {
  ticker: Timer | null
  phase: number
  ecgPhase: number
  atomPhase: number
  lastWorking: boolean
  agentSyncTicks: number
  agentSyncInFlight: boolean
  commandRegistered: boolean
  prefsLoaded: boolean
}

const ANSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g

const PALETTE = {
  model: [228, 234, 252] as Rgb,
  modelMuted: [152, 160, 188] as Rgb,
  modelSub: [172, 180, 208] as Rgb,
  modelTag: [126, 134, 160] as Rgb,
  effortFg: [248, 178, 224] as Rgb,
  teal: [148, 226, 213] as Rgb,
  blue: [137, 180, 250] as Rgb,
  green: [166, 227, 161] as Rgb,
  orange: [250, 179, 135] as Rgb,
  gold: [249, 210, 149] as Rgb,
  yellow: [249, 226, 175] as Rgb,
  coral: [243, 139, 168] as Rgb,
  dim: [136, 143, 168] as Rgb,
  rule: [84, 90, 114] as Rgb,
  barEmpty: [76, 82, 106] as Rgb,
  ecgIdle: [92, 99, 126] as Rgb,
  barTip: [255, 242, 252] as Rgb,
  barStops: [
    [148, 226, 213] as Rgb, // teal
    [137, 180, 250] as Rgb, // sky blue
    [224, 168, 248] as Rgb, // lavender magenta
    [243, 139, 168] as Rgb, // coral pink
  ],
  ecgBarStops: [
    [148, 226, 213] as Rgb, // teal
    [166, 227, 161] as Rgb, // emerald green
    [148, 226, 213] as Rgb, // teal
    [137, 180, 250] as Rgb, // sky blue
  ],
  dangerStops: [
    [243, 139, 168] as Rgb, // coral red
    [250, 179, 135] as Rgb, // warm amber
    [243, 139, 168] as Rgb, // coral red
    [220, 90, 126] as Rgb,  // deep crimson
  ],
  sheenTints: [
    [214, 255, 248] as Rgb, // pearl cyan
    [255, 224, 250] as Rgb, // soft orchid
    [255, 244, 216] as Rgb, // warm champagne
    [224, 236, 255] as Rgb, // ice periwinkle
  ],
}

const MIN_BAR_WIDTH = 8
const SHORT_MODEL_BAR = 14
const DNA_CLASSIC_BASE = 0xe900
const DNA_GHOST_BASE = 0xe920
const ECG_BASE = 0xe940
const ECG_FLAT = 0xe950
const QUANTUM_BASE = 0xe960
const QUANTUM_FLAT = 0xe970
const SOLENOID_ON_BASE = 0xe980
const SOLENOID_OFF_BASE = 0xe990
const VERNIER_MINOR = 0xe9a0
const VERNIER_MAJOR = 0xe9a1
const VERNIER_NEEDLE = 0xe9a2
const VERNIER_EMPTY = 0xe9a3
const PCB_ON_BASE = 0xe9a8
const PCB_OFF_BASE = 0xe9ac
const PCB_TILES = 4
const ATOM_L_BASE = 0xe9b0
const ATOM_R_BASE = 0xe9c0
const PLANET_L_BASE = 0xe9d0
const PLANET_R_BASE = 0xe9e0
const BENZENE_BASE = 0xe9f0
const GYRO_BASE = 0xea00
const FFT_BASE = 0xea10
const RADAR_L_BASE = 0xea20
const RADAR_R_BASE = 0xea30
const CRADLE_L_BASE = 0xea50
const CRADLE_R_BASE = 0xea60
const ISOTOPE_BASE = 0xea70
const ANIM_PHASES_16 = 16
const ANIM_PHASES_8 = 8
const ECG_WIDTH = 4
const SEP_TEXT = ' • '

const BAR_ORDER: readonly BarStyle[] = ['pcb', 'dna', 'ecg', 'quantum', 'solenoid', 'vernier']
const BADGE_ORDER: readonly BadgeStyle[] = ['atom', 'planet', 'cradle', 'radar', 'benzene', 'isotope', 'off']
const BADGE_POS_ORDER: readonly BadgePos[] = ['mid', 'left', 'right', 'footer']
const TPS_METER_ORDER: readonly TpsMeterStyle[] = ['ecg', 'fft', 'gyro', 'cradle', 'off']

const BAR_LABELS: Record<BarStyle, string> = {
  pcb: 'PCB 示波电路板',
  dna: 'DNA 双螺旋',
  ecg: '心电监护 ECG',
  quantum: '量子干涉波包',
  solenoid: '粒子对撞电磁线圈',
  vernier: '实验室游标刻度尺',
}

const BADGE_LABELS: Record<BadgeStyle, string> = {
  atom: '卢瑟福原子核',
  planet: '黑洞吸积盘',
  cradle: '牛顿摆',
  radar: '实验室雷达',
  benzene: '苯环共轭 π 键',
  isotope: '同位素三叶',
  off: '关闭',
}

const TPS_METER_LABELS: Record<TpsMeterStyle, string> = {
  ecg: '迷你心电示波器',
  fft: '8 通道科研频谱',
  gyro: '离心机转子',
  cradle: '牛顿摆节拍',
  off: '关闭',
}

function createDefaultPrefs(): ThemePrefs {
  return {
    bar: 'pcb',
    badge: 'atom',
    badgePos: 'mid',
    tpsMeter: 'ecg',
    lowRed: true,
  }
}

function applyPartialPrefs(target: ThemePrefs, raw: unknown): void {
  if (!raw || typeof raw !== 'object') return
  const obj = raw as Record<string, unknown>
  if (typeof obj.bar === 'string' && (BAR_ORDER as readonly string[]).includes(obj.bar)) {
    target.bar = obj.bar as BarStyle
  }
  if (typeof obj.badge === 'string' && (BADGE_ORDER as readonly string[]).includes(obj.badge)) {
    target.badge = obj.badge as BadgeStyle
  }
  if (typeof obj.badgePos === 'string' && (BADGE_POS_ORDER as readonly string[]).includes(obj.badgePos)) {
    target.badgePos = obj.badgePos as BadgePos
  }
  if (typeof obj.tpsMeter === 'string' && (TPS_METER_ORDER as readonly string[]).includes(obj.tpsMeter)) {
    target.tpsMeter = obj.tpsMeter as TpsMeterStyle
  }
  if (typeof obj.lowRed === 'boolean') {
    target.lowRed = obj.lowRed
  }
}
const TICK_MS = 100
const AGENT_SYNC_ACTIVE_TICKS = 10
const AGENT_SYNC_IDLE_TICKS = 30
const MIN_LIVE_ELAPSED_SEC = 0.25
const WINDOW_MS = 3000
const WINDOW_BUCKETS = WINDOW_MS / TICK_MS
const KNOWN_EFFORT_RE = /^(?:low|medium|high|xhigh|max|none|minimal|auto)$/i
const WEAK_MODEL_SUFFIX_RE = /(-cc-format|-preview|-thinking|-latest)$/i

function clearWindow(live: LiveState): void {
  live.bucketTicks.fill(-1)
  live.bucketTokens.fill(0)
  live.windowStartMs = null
  live.liveTps = null
}

function createLiveState(): LiveState {
  const bucketTicks = new Int32Array(WINDOW_BUCKETS)
  bucketTicks.fill(-1)
  return {
    sessionGeneration: 0,
    stepSeq: 0,
    activeSteps: new Map(),
    nowMs: 0,
    bucketTicks,
    bucketTokens: new Float64Array(WINDOW_BUCKETS),
    windowStartMs: null,
    liveTps: null,
    calibration: 1.0,

    lastSettledTps: null,
    settledSignature: null,
    pendingMainTokens: 0,
    subagentTracks: new Map(),
    runningAgentCount: 0,
    hasRunningAgents: false,
    hasSubagentSettled: false,
    sessionOutTokens: 0,
    sessionDurSec: 0,

    startedFresh: false,
    lastSignature: null,
  }
}

function resetLiveState(live: LiveState): void {
  live.sessionGeneration += 1
  live.activeSteps.clear()
  live.nowMs = 0
  clearWindow(live)
  live.lastSettledTps = null
  live.settledSignature = null
  live.pendingMainTokens = 0
  live.subagentTracks.clear()
  live.runningAgentCount = 0
  live.hasRunningAgents = false
  live.hasSubagentSettled = false
  live.sessionOutTokens = 0
  live.sessionDurSec = 0
  live.startedFresh = false
  live.lastSignature = null
}

function statusSignature(parsed: ParsedStatus): string {
  return `${parsed.tokensText}|${parsed.lastTps ?? ''}|${parsed.avgTps ?? ''}|${parsed.isReady ? '1' : '0'}`
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function lerpRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp01(t)
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ]
}

function rgbHex(rgb: Rgb): string {
  const h = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')
  return `#${h(rgb[0])}${h(rgb[1])}${h(rgb[2])}`
}

function gradientRgb(stops: readonly Rgb[], pos: number): Rgb {
  const count = stops.length
  if (count === 0) return [255, 255, 255]
  if (count === 1) return stops[0]!
  const wrapped = ((pos % 1) + 1) % 1
  const scaled = wrapped * count
  const idx = Math.floor(scaled) % count
  const nxt = (idx + 1) % count
  return lerpRgb(stops[idx]!, stops[nxt]!, scaled - Math.floor(scaled))
}

function charWidth(ch: string): number {
  const cp = ch.codePointAt(0)
  if (cp === undefined || cp === 0) return 0
  if (
    (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0x1ab0 && cp <= 0x1aff) ||
    (cp >= 0x20d0 && cp <= 0x20ff) ||
    (cp >= 0xfe20 && cp <= 0xfe2f)
  ) {
    return 0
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
    return 2
  }
  return 1
}

function displayWidth(text: string): number {
  let w = 0
  for (const ch of text) w += charWidth(ch)
  return w
}

function truncateDisplay(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return ''
  if (displayWidth(text) <= maxWidth) return text
  if (maxWidth === 1) return '…'
  const out: string[] = []
  let used = 0
  const limit = maxWidth - 1
  for (const ch of text) {
    const w = charWidth(ch)
    if (used + w > limit) break
    out.push(ch)
    used += w
  }
  return `${out.join('').trimEnd()}…`
}

export function estimateTokens(text: string): number {
  if (!text) return 0
  let total = 0
  for (const ch of text) {
    const cp = ch.codePointAt(0)
    if (cp === undefined) continue
    total += cp > 0x7f ? 0.75 : 0.26
  }
  return total
}

export function fmtTokens(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens < 0) return '--'
  if (tokens >= 1_000_000) {
    const scaled = tokens / 1_000_000
    if (Number.isInteger(scaled)) return `${scaled}M`
    return `${scaled.toFixed(2)}M`
  }
  if (tokens >= 1_000) {
    const scaled = tokens / 1_000
    if (Number.isInteger(scaled)) return `${scaled}K`
    return `${scaled.toFixed(1)}K`
  }
  return `${Math.floor(tokens)}`
}

export function parseTokensText(text: string): number | null {
  const trimmed = text.trim()
  if (!trimmed || trimmed === '--') return null
  const match = trimmed.match(/^(\d+(?:\.\d+)?)([KM]?)$/i)
  if (!match) return null
  const num = Number(match[1])
  if (!Number.isFinite(num)) return null
  const unit = match[2]!.toUpperCase()
  if (unit === 'M') return num * 1_000_000
  if (unit === 'K') return num * 1_000
  return num
}

export function fmtTps(value: number | null): string | null {
  if (value === null || !Number.isFinite(value) || value <= 0) return null
  if (value >= 10) return `${Math.round(value)}`
  return value.toFixed(1)
}

function usageTotal(usage: TurnUsage): number {
  let total = 0
  if (Number.isFinite(usage.input_tokens)) total += usage.input_tokens
  if (Number.isFinite(usage.output_tokens)) total += usage.output_tokens
  if (Number.isFinite(usage.cache_creation_input_tokens)) total += usage.cache_creation_input_tokens
  if (Number.isFinite(usage.cache_read_input_tokens)) total += usage.cache_read_input_tokens
  return total
}

function agentUsageSum(agent: AgentInfo): number {
  if (!agent.usage || agent.usage.length === 0) return 0
  let sum = 0
  for (const u of agent.usage) {
    sum += usageTotal(u)
  }
  return sum
}

function isAgentRunning(agent: AgentInfo): boolean {
  return (
    agent.taskStatus === 'running' ||
    agent.taskStatus === 'pending' ||
    agent.status === 'running'
  )
}

function getOrCreateSubagentTrack(live: LiveState, agentId: string): SubagentTrack {
  let track = live.subagentTracks.get(agentId)
  if (!track) {
    track = {
      engineUsageTotal: 0,
      engineTokenCount: 0,
      stepTotal: 0,
      pendingStepTokens: 0,
    }
    live.subagentTracks.set(agentId, track)
  }
  return track
}

function subagentTrackTokens(track: SubagentTrack): number {
  const settled = Math.max(track.stepTotal, track.engineUsageTotal + track.pendingStepTokens)
  return Math.max(settled, track.engineTokenCount)
}

function totalSubagentTokens(live: LiveState): number {
  let total = 0
  for (const track of live.subagentTracks.values()) {
    total += subagentTrackTokens(track)
  }
  return total
}

function recordWindowTokens(live: LiveState, nowMs: number, rawDelta: number): void {
  if (rawDelta <= 0) return
  if (nowMs > live.nowMs) live.nowMs = nowMs
  if (live.windowStartMs === null) live.windowStartMs = nowMs
  const calibrated = rawDelta * live.calibration
  const tick = Math.floor(nowMs / TICK_MS)
  const slot = ((tick % WINDOW_BUCKETS) + WINDOW_BUCKETS) % WINDOW_BUCKETS
  if (live.bucketTicks[slot] !== tick) {
    live.bucketTicks[slot] = tick
    live.bucketTokens[slot] = calibrated
  } else {
    live.bucketTokens[slot] = (live.bucketTokens[slot] ?? 0) + calibrated
  }
}

function computeLiveTps(live: LiveState): number | null {
  if (live.activeSteps.size === 0 || live.windowStartMs === null) return null
  const curTick = Math.floor(live.nowMs / TICK_MS)
  let sum = 0
  for (let i = 0; i < WINDOW_BUCKETS; i += 1) {
    const t = live.bucketTicks[i]!
    if (t >= 0 && curTick - t >= 0 && curTick - t < WINDOW_BUCKETS) {
      sum += live.bucketTokens[i]!
    }
  }
  if (sum < 1) return null
  const spanMs = Math.min(WINDOW_MS, Math.max(MIN_LIVE_ELAPSED_SEC * 1000, live.nowMs - live.windowStartMs))
  return sum / (spanMs / 1000)
}

function activeEstOutputTokens(live: LiveState): number {
  let sum = 0
  for (const step of live.activeSteps.values()) {
    sum += step.estOutputTokens
  }
  return Math.round(sum * live.calibration)
}

export function stripAnsi(text: string): string {
  return text.replace(ANSI_RE, '')
}

function splitHeadEffort(seg0: string): { head: string; effort: string } | null {
  const m = seg0.match(/^(.*?)\s+([^\s]+)$/)
  if (!m) return null
  const head = m[1]!.trim()
  const effort = m[2]!.trim()
  if (!head || !effort) return null
  return { head, effort }
}

export function parseStatusText(raw: string): ParsedStatus | null {
  const clean = stripAnsi(raw)
  const lines = clean
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  if (lines.length < 2) return null
  const line1 = lines[0]!
  const line2 = lines[1]!

  const tokMatch =
    line1.match(/^(.*?)\s+([^\s]+)\s+(?:tokens|tok)$/) ??
    line1.match(/^(.*?)\s{2,}(\d+(?:\.\d+)?[KM]?|--)$/)
  if (!tokMatch) return null
  const tokensText = tokMatch[2]!
  const left1Raw = tokMatch[1]!.replace(/\s*│\s*$/, '').trim()
  if (!left1Raw) return null

  const segs = left1Raw
    .split(/\s+[•·]\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  if (segs.length === 0) return null

  let modelHead = ''
  let provider: string | null = null
  let effort = ''

  if (segs.length === 1) {
    const split = splitHeadEffort(segs[0]!)
    if (!split) return null
    modelHead = split.head
    effort = split.effort
  } else {
    const seg0Split = splitHeadEffort(segs[0]!)
    const lastSeg = segs[segs.length - 1]!
    const seg0HasKnownEffort = seg0Split !== null && KNOWN_EFFORT_RE.test(seg0Split.effort)
    const lastIsLegacyEffort =
      !seg0HasKnownEffort &&
      !/\s/.test(lastSeg) &&
      (KNOWN_EFFORT_RE.test(lastSeg) || seg0Split === null)

    if (lastIsLegacyEffort) {
      modelHead = segs[0]!
      effort = lastSeg
      provider = segs.length > 2 ? segs.slice(1, -1).join(' · ') : null
    } else if (seg0Split) {
      modelHead = seg0Split.head
      effort = seg0Split.effort
      provider = segs[1] ?? null
    } else {
      return null
    }
  }

  if (!modelHead || !effort) return null

  let left2Raw = ''
  let lastTps: string | null = null
  let avgTps: string | null = null
  let isReady = false

  const tpsMatch = line2.match(/^(.*?)\s+([^\s]+)\s+tps\s+avg\s+([^\s]+)$/)
  if (tpsMatch) {
    left2Raw = tpsMatch[1]!
    lastTps = tpsMatch[2]!
    avgTps = tpsMatch[3]!
  } else {
    const singleTpsMatch = line2.match(/^(.*?)\s+([^\s]+)\s+tps$/)
    if (singleTpsMatch) {
      left2Raw = singleTpsMatch[1]!
      lastTps = singleTpsMatch[2]!
    } else {
      const readyMatch = line2.match(/^(.*?)\s+ready$/)
      if (!readyMatch) return null
      left2Raw = readyMatch[1]!
      isReady = true
    }
  }

  left2Raw = left2Raw.replace(/\s*│\s*$/, '').trim()
  const ctxMatch = left2Raw.match(
    /^(?:([^\s]+)\s+(?:Context\s+)?)?(?:[━╸─]+\s+)?(--|\d+)%(?:\s+[·•]\s+cache\s+(\d+)%)?$/,
  )
  if (!ctxMatch) return null

  const maxText = ctxMatch[1] ?? '--'
  const pctStr = ctxMatch[2]!
  const percent = pctStr === '--' ? null : Number(pctStr)
  const cachePct = ctxMatch[3] !== undefined ? Number(ctxMatch[3]) : null

  return {
    modelHead,
    provider,
    effort,
    tokensText,
    maxText,
    percent: Number.isFinite(percent) ? percent : null,
    cachePct: Number.isFinite(cachePct) ? cachePct : null,
    lastTps,
    avgTps,
    isReady,
  }
}

function stripWeakModelSuffix(head: string): string {
  const match = head.match(WEAK_MODEL_SUFFIX_RE)
  if (match && match.index !== undefined && match.index > 0) {
    return head.slice(0, match.index)
  }
  return head
}

function buildHeadSpans(head: string): Span[] {
  const match = head.match(WEAK_MODEL_SUFFIX_RE)
  if (match && match.index !== undefined && match.index > 0) {
    const mainPart = head.slice(0, match.index)
    const suffix = head.slice(match.index)
    return [
      { text: mainPart, rgb: PALETTE.model, sheen: 0.72, bold: true },
      { text: suffix, rgb: PALETTE.modelMuted, sheen: 0.45 },
    ]
  }
  return [{ text: head, rgb: PALETTE.model, sheen: 0.72, bold: true }]
}

function buildTailSpans(tail: string): Span[] {
  const bracketRe = /(\s*\[[^\]]+\])$/
  const match = tail.match(bracketRe)
  if (match && match.index !== undefined && match.index > 0) {
    return [
      { text: tail.slice(0, match.index), rgb: PALETTE.modelSub, sheen: 0.58 },
      { text: tail.slice(match.index), rgb: PALETTE.modelTag, sheen: 0.36 },
    ]
  }
  return [{ text: tail, rgb: PALETTE.modelSub, sheen: 0.58 }]
}

function fitLine1Parts(
  head: string,
  effort: string,
  provider: string | null,
  maxLeftW: number,
): { head: string; provider: string | null } {
  const sepW = displayWidth(SEP_TEXT)
  const effortW = displayWidth(effort)
  const fullHeadEffW = displayWidth(head) + 1 + effortW

  if (provider && fullHeadEffW + sepW + displayWidth(provider) <= maxLeftW) {
    return { head, provider }
  }

  if (provider) {
    const availProv = maxLeftW - fullHeadEffW - sepW
    if (availProv >= 8) {
      return { head, provider: truncateDisplay(provider, availProv) }
    }
  }

  if (fullHeadEffW <= maxLeftW) {
    return { head, provider: null }
  }

  const stripped = stripWeakModelSuffix(head)
  if (stripped !== head && displayWidth(stripped) + 1 + effortW <= maxLeftW) {
    return { head: stripped, provider: null }
  }

  const baseHead = stripped !== head ? stripped : head
  const maxHeadW = Math.max(4, maxLeftW - 1 - effortW)
  return { head: truncateDisplay(baseHead, maxHeadW), provider: null }
}

function buildLine1Spans(
  head: string,
  effortSpan: Span,
  provider: string | null,
  midBadge?: { glyph: string; rgb: Rgb } | null,
): Span[] {
  const spans: Span[] = [
    ...buildHeadSpans(head),
    { text: ' ', rgb: PALETTE.dim, sheen: 0 },
    effortSpan,
  ]
  if (provider) {
    if (midBadge) {
      spans.push(
        { text: ' ', rgb: PALETTE.dim, sheen: 0 },
        { text: midBadge.glyph, rgb: midBadge.rgb, sheen: 0.72 },
        { text: ' ', rgb: PALETTE.dim, sheen: 0 },
        ...buildTailSpans(provider),
      )
    } else {
      spans.push({ text: SEP_TEXT, rgb: PALETTE.rule, sheen: 0.3 }, ...buildTailSpans(provider))
    }
  } else if (midBadge) {
    spans.push(
      { text: ' ', rgb: PALETTE.dim, sheen: 0 },
      { text: midBadge.glyph, rgb: midBadge.rgb, sheen: 0.72 },
    )
  }
  return spans
}

function buildRight1Spans(
  tokensText: string,
  mode: 'full' | 'tok' | 'bare' | 'none',
): { spans: Span[]; width: number } {
  if (mode === 'none') return { spans: [], width: 0 }
  if (mode === 'bare') {
    return {
      spans: [{ text: tokensText, rgb: PALETTE.blue, sheen: 0.74, bold: true }],
      width: displayWidth(tokensText),
    }
  }
  const suffix = mode === 'tok' ? ' tok' : ' tokens'
  return {
    spans: [
      { text: tokensText, rgb: PALETTE.blue, sheen: 0.74, bold: true },
      { text: suffix, rgb: PALETTE.dim, sheen: 0.34 },
    ],
    width: displayWidth(`${tokensText}${suffix}`),
  }
}

function planLine1(
  modelHead: string,
  effortText: string,
  effortSpan: Span,
  provider: string | null,
  tokensText: string,
  rowWidth: number,
  minGap: number,
  midBadge?: { glyph: string; rgb: Rgb } | null,
): { left1Spans: Span[]; left1W: number; right1Spans: Span[]; right1W: number } {
  const sepW = midBadge ? displayWidth(midBadge.glyph) + 2 : displayWidth(SEP_TEXT)
  const soloBadgeW = midBadge ? displayWidth(midBadge.glyph) + 1 : 0
  const effortW = displayWidth(effortText)
  const fullHeadEffW = displayWidth(modelHead) + 1 + effortW
  const strippedHead = stripWeakModelSuffix(modelHead)
  const strippedHeadEffW = displayWidth(strippedHead) + 1 + effortW

  const fullR1 = buildRight1Spans(tokensText, 'full')
  const availFull = rowWidth - minGap - fullR1.width

  // Stage 0-3: keep full "X tokens" on right, gracefully narrow/drop provider or weak suffix on left.
  if (provider && fullHeadEffW + sepW + displayWidth(provider) <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effortSpan, provider, midBadge)
    return {
      left1Spans,
      left1W: fullHeadEffW + sepW + displayWidth(provider),
      right1Spans: fullR1.spans,
      right1W: fullR1.width,
    }
  }
  if (provider) {
    const availProv = availFull - fullHeadEffW - sepW
    if (availProv >= 8) {
      const shownProv = truncateDisplay(provider, availProv)
      const left1Spans = buildLine1Spans(modelHead, effortSpan, shownProv, midBadge)
      return {
        left1Spans,
        left1W: fullHeadEffW + sepW + displayWidth(shownProv),
        right1Spans: fullR1.spans,
        right1W: fullR1.width,
      }
    }
  }
  if (midBadge && fullHeadEffW + soloBadgeW <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effortSpan, null, midBadge)
    return {
      left1Spans,
      left1W: fullHeadEffW + soloBadgeW,
      right1Spans: fullR1.spans,
      right1W: fullR1.width,
    }
  }
  if (fullHeadEffW <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effortSpan, null)
    return { left1Spans, left1W: fullHeadEffW, right1Spans: fullR1.spans, right1W: fullR1.width }
  }
  if (strippedHead !== modelHead && strippedHeadEffW <= availFull) {
    const left1Spans = buildLine1Spans(strippedHead, effortSpan, null)
    return {
      left1Spans,
      left1W: strippedHeadEffW,
      right1Spans: fullR1.spans,
      right1W: fullR1.width,
    }
  }

  // Stage 4-5: shorten right1 ("tok", then bare number) before truncating stripped model name.
  for (const mode of ['tok', 'bare'] as const) {
    const r1 = buildRight1Spans(tokensText, mode)
    const avail = rowWidth - minGap - r1.width
    if (strippedHeadEffW <= avail) {
      const left1Spans = buildLine1Spans(strippedHead, effortSpan, null)
      return { left1Spans, left1W: strippedHeadEffW, right1Spans: r1.spans, right1W: r1.width }
    }
  }

  // Stage 6: truncate stripped model head while preserving effort + bare tokens.
  const bareR1 = buildRight1Spans(tokensText, 'bare')
  const availBare = rowWidth - minGap - bareR1.width
  if (availBare >= 4 + 1 + effortW) {
    const shownHead = truncateDisplay(strippedHead, availBare - 1 - effortW)
    const left1Spans = buildLine1Spans(shownHead, effortSpan, null)
    return {
      left1Spans,
      left1W: displayWidth(shownHead) + 1 + effortW,
      right1Spans: bareR1.spans,
      right1W: bareR1.width,
    }
  }

  // Stage 7: ultra-narrow pane, drop right1 so line 1 never wraps.
  const shownHead = truncateDisplay(strippedHead, Math.max(4, rowWidth - 1 - effortW))
  const left1Spans = buildLine1Spans(shownHead, effortSpan, null)
  const left1W = left1Spans.reduce((sum, s) => sum + displayWidth(s.text), 0)
  return { left1Spans, left1W, right1Spans: [], right1W: 0 }
}

function tpsColor(lastTps: string | null): Rgb {
  if (!lastTps) return PALETTE.coral
  const num = Number(lastTps)
  if (!Number.isFinite(num)) return PALETTE.coral
  if (num >= 45) return PALETTE.teal
  if (num >= 15) return PALETTE.gold
  return PALETTE.coral
}

function scaleRgb(rgb: Rgb, factor: number): Rgb {
  return [
    Math.max(0, Math.min(255, Math.round(rgb[0] * factor))),
    Math.max(0, Math.min(255, Math.round(rgb[1] * factor))),
    Math.max(0, Math.min(255, Math.round(rgb[2] * factor))),
  ]
}

function buildBarSpans(
  percent: number | null,
  width: number,
  phase: number,
  style: BarStyle,
  lowRed: boolean,
): Span[] {
  let filled = width
  if (percent !== null) {
    const clamped = Math.max(0, Math.min(100, percent))
    const remaining = 100 - clamped
    filled = Math.round((remaining / 100) * width)
    if (remaining > 0 && filled === 0) filled = 1
    if (remaining < 100 && filled === width && width > 1) filled = width - 1
  }
  filled = Math.max(0, Math.min(width, filled))

  const isCritical = lowRed && percent !== null && percent >= 80
  const stops = isCritical
    ? PALETTE.dangerStops
    : style === 'ecg'
      ? PALETTE.ecgBarStops
      : PALETTE.barStops
  const denom = Math.max(1, width - 1)
  const colorPhase = (phase * 0.24) % 1
  const pulse = 0.35 + 0.35 * Math.sin(phase * Math.PI * 1.4)
  const dangerBreath = isCritical ? 0.72 + 0.28 * Math.sin(phase * 2.4) : 1.0
  const step16 = ((Math.floor(phase * 3.4) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
  const tileShift = Math.floor(phase * 0.85)
  const spans: Span[] = []

  const pickCp = (i: number, lit: boolean, isTip: boolean): number => {
    if (style === 'dna') {
      const idx = (((i * 4 - step16) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
      return (lit ? DNA_CLASSIC_BASE : DNA_GHOST_BASE) + idx
    }
    if (style === 'ecg') {
      const idx = (((i * 4 + step16) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
      return lit ? ECG_BASE + idx : ECG_FLAT
    }
    if (style === 'quantum') {
      const idx = (((i * 4 - step16) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
      return lit ? QUANTUM_BASE + idx : QUANTUM_FLAT
    }
    if (style === 'solenoid') {
      const idx = ((-step16 % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
      return (lit ? SOLENOID_ON_BASE : SOLENOID_OFF_BASE) + idx
    }
    if (style === 'vernier') {
      if (isTip) return VERNIER_NEEDLE
      if (lit) return i % 4 === 0 ? VERNIER_MAJOR : VERNIER_MINOR
      return VERNIER_EMPTY
    }
    const idx = (((i - tileShift) % PCB_TILES) + PCB_TILES) % PCB_TILES
    return (lit ? PCB_ON_BASE : PCB_OFF_BASE) + idx
  }

  for (let i = 0; i < filled; i += 1) {
    const pos = i / denom
    const isTip = i === filled - 1 && filled < width
    const glyph = String.fromCodePoint(pickCp(i, true, isTip))
    let col = gradientRgb(stops, pos * 0.85 - colorPhase)
    if (style === 'pcb') {
      const wave = Math.pow(0.5 + 0.5 * Math.sin(i * 0.65 - phase * 2.1), 5)
      col = lerpRgb(col, PALETTE.barTip, wave * 0.52)
    }
    if (isCritical) {
      col = scaleRgb(col, dangerBreath)
    }
    if (isTip) {
      spans.push({
        text: glyph,
        rgb: lerpRgb(col, PALETTE.barTip, style === 'vernier' ? 0.78 : pulse),
        sheen: 0.85,
      })
    } else {
      spans.push({ text: glyph, rgb: col, sheen: style === 'pcb' ? 0.72 : 0.78 })
    }
  }
  if (filled < width) {
    let emptyChars = ''
    for (let i = filled; i < width; i += 1) {
      emptyChars += String.fromCodePoint(pickCp(i, false, false))
    }
    spans.push({
      text: emptyChars,
      rgb: PALETTE.barEmpty,
      sheen: 0.34,
    })
  }
  return spans
}

function badgeColor(style: BadgeStyle): Rgb {
  if (style === 'planet') return PALETTE.effortFg
  if (style === 'cradle') return PALETTE.yellow
  if (style === 'radar') return PALETTE.green
  if (style === 'benzene') return PALETTE.orange
  if (style === 'isotope') return PALETTE.coral
  return PALETTE.teal
}

function buildBadgeGlyph(style: BadgeStyle, atomPhase: number): string {
  if (style === 'off') return ''
  const f16 = ((Math.floor(atomPhase) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
  const f8 = ((Math.floor(atomPhase * 0.6) % ANIM_PHASES_8) + ANIM_PHASES_8) % ANIM_PHASES_8
  if (style === 'atom') return String.fromCodePoint(ATOM_L_BASE + f16, ATOM_R_BASE + f16)
  if (style === 'planet') return String.fromCodePoint(PLANET_L_BASE + f16, PLANET_R_BASE + f16)
  if (style === 'cradle') return String.fromCodePoint(CRADLE_L_BASE + f16, CRADLE_R_BASE + f16)
  if (style === 'radar') return String.fromCodePoint(RADAR_L_BASE + f16, RADAR_R_BASE + f16)
  if (style === 'benzene') return String.fromCodePoint(BENZENE_BASE + f8)
  return String.fromCodePoint(ISOTOPE_BASE + f16)
}

function buildTpsMeterSpan(
  style: TpsMeterStyle,
  isActive: boolean,
  tpsNum: number,
  ecgPhase: number,
  activeRgb: Rgb,
): { span: Span; width: number } | null {
  if (style === 'off') return null
  const f16 = ((Math.floor(ecgPhase) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
  if (style === 'ecg') {
    if (!isActive) {
      return {
        span: { text: String.fromCodePoint(ECG_FLAT).repeat(ECG_WIDTH), rgb: PALETTE.ecgIdle, sheen: 0.22 },
        width: ECG_WIDTH,
      }
    }
    let text = ''
    for (let i = 0; i < ECG_WIDTH; i += 1) {
      const idx = (((i * 4 + f16) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
      text += String.fromCodePoint(ECG_BASE + idx)
    }
    return { span: { text, rgb: activeRgb, sheen: 0.78 }, width: ECG_WIDTH }
  }
  if (style === 'fft') {
    const norm = Math.min(1, Math.max(0.15, tpsNum / 90))
    let text = ''
    for (let i = 0; i < ECG_WIDTH; i += 1) {
      const osc = isActive ? 0.5 + 0.5 * Math.sin(ecgPhase * 0.75 + i * 1.45) : 0
      const lvl = isActive ? Math.min(15, Math.max(1, Math.round((0.18 + 0.82 * norm * osc) * 15))) : 0
      text += String.fromCodePoint(FFT_BASE + lvl)
    }
    return {
      span: { text, rgb: isActive ? activeRgb : PALETTE.ecgIdle, sheen: isActive ? 0.78 : 0.22 },
      width: ECG_WIDTH,
    }
  }
  if (style === 'gyro') {
    return {
      span: {
        text: String.fromCodePoint(GYRO_BASE + (isActive ? f16 : 0)),
        rgb: isActive ? activeRgb : PALETTE.ecgIdle,
        sheen: isActive ? 0.78 : 0.22,
      },
      width: 1,
    }
  }
  const cf = isActive ? f16 : 0
  return {
    span: {
      text: String.fromCodePoint(CRADLE_L_BASE + cf, CRADLE_R_BASE + cf),
      rgb: isActive ? activeRgb : PALETTE.ecgIdle,
      sheen: isActive ? 0.78 : 0.22,
    },
    width: 2,
  }
}

function formatPrefsSummary(prefs: ThemePrefs): string {
  const barList = BAR_ORDER.map((b, idx) => `${idx + 1}:${b}${b === prefs.bar ? '✓' : ''}`).join('  ')
  return [
    `当前状态栏贴纸：进度条=${BAR_LABELS[prefs.bar]}(${prefs.bar}) · 徽章=${BADGE_LABELS[prefs.badge]}(${prefs.badge}/${prefs.badgePos}) · TPS仪=${TPS_METER_LABELS[prefs.tpsMeter]}(${prefs.tpsMeter}) · 残血告警=${prefs.lowRed ? '开' : '关'}`,
    `进度条：${barList}（直接输 /bar dna 或 /bar 2 或 /bar next）`,
    `徽章：/bar badge atom|planet|cradle|radar|benzene|isotope|off  位置：/bar badge mid|left|right|footer`,
    `TPS仪：/bar tps ecg|fft|gyro|cradle|off   残血告警：/bar red on|off`,
  ].join('\n')
}

function countActiveSubagentSteps(live: LiveState): number {
  let count = 0
  for (const step of live.activeSteps.values()) {
    if (step.isSubagent) count += 1
  }
  return count
}

function renderSheenRuns(
  spans: readonly Span[],
  row: number,
  blockWidth: number,
  phase: number,
  phaseOffset: number,
): StyledRun[] {
  const cycle = (((phase * 0.42 + phaseOffset) % 1.45) + 1.45) % 1.45
  const beamCenter = cycle - 0.22
  const halfWidth = 0.22
  const tint = gradientRgb(PALETTE.sheenTints, phase * 0.11 + row * 0.18)
  const denom = Math.max(1, blockWidth)

  const runs: StyledRun[] = []
  let col = 0

  for (const span of spans) {
    for (const ch of span.text) {
      const w = charWidth(ch)
      let rgb = span.rgb
      let isBold = Boolean(span.bold)

      if (ch !== ' ' && span.sheen > 0) {
        const u = (col + row * 5.0) / denom
        const dist = absDiff(u, beamCenter) / halfWidth
        if (dist < 1) {
          const wave = Math.cos(dist * Math.PI * 0.5)
          const intensity = wave * wave
          rgb = lerpRgb(span.rgb, tint, intensity * span.sheen)
          if (intensity > 0.65 && span.sheen >= 0.55) {
            isBold = true
          }
        }
      }

      const color = rgbHex(rgb)
      const weight = isBold ? 'semibold' : undefined
      const prev = runs[runs.length - 1]
      if (prev && prev.color === color && prev.weight === weight) {
        prev.text += ch
      } else {
        runs.push({ text: ch, color, weight })
      }
      col += w
    }
  }

  return runs
}

function absDiff(a: number, b: number): number {
  return a > b ? a - b : b - a
}

function syncAgents($: EngineInterface, anim: AnimState, live: LiveState): void {
  if (anim.agentSyncInFlight) return
  anim.agentSyncInFlight = true
  const gen = live.sessionGeneration
  $.agent
    .list()
    .then((agents) => {
      if (gen !== live.sessionGeneration) return
      let changed = false
      let runningCount = 0
      for (const agent of agents) {
        if (isAgentRunning(agent)) runningCount += 1
        const usageSum = agentUsageSum(agent)
        const tokenCount =
          Number.isFinite(agent.tokenCount) && agent.tokenCount > 0 ? agent.tokenCount : 0
        if (usageSum <= 0 && tokenCount <= 0) continue

        const track = getOrCreateSubagentTrack(live, agent.id)
        const prev = subagentTrackTokens(track)
        if (usageSum > track.engineUsageTotal) {
          const delta = usageSum - track.engineUsageTotal
          track.engineUsageTotal = usageSum
          if (track.pendingStepTokens > 0) {
            track.pendingStepTokens = Math.max(0, track.pendingStepTokens - delta)
          }
        }
        if (tokenCount > track.engineTokenCount) {
          track.engineTokenCount = tokenCount
        }
        if (subagentTrackTokens(track) !== prev) {
          changed = true
        }
      }
      if (live.runningAgentCount !== runningCount) {
        changed = true
      }
      live.runningAgentCount = runningCount
      live.hasRunningAgents = runningCount > 0
      if (changed) {
        $.ui.invalidate('ui.render')
      }
    })
    .catch(() => {
      // Host or unit test without agent.list mock: keep turn.step tracking unaffected.
    })
    .finally(() => {
      anim.agentSyncInFlight = false
    })
}

function loadPrefsOnce($: EngineInterface, anim: AnimState, prefs: ThemePrefs): void {
  if (anim.prefsLoaded) return
  anim.prefsLoaded = true
  const root = $.plugin.root
  if (!root) return
  $.fs
    .read(`${root}/prefs.json`)
    .then((raw) => {
      if (typeof raw === 'string') {
        applyPartialPrefs(prefs, JSON.parse(raw))
        $.ui.invalidate('ui.render')
      }
    })
    .catch(() => {
      // Missing prefs.json or unit test without fs mock: keep defaults.
    })
}

async function savePrefs($: EngineInterface, prefs: ThemePrefs): Promise<void> {
  const root = $.plugin.root
  if (!root) return
  try {
    await $.fs.write(`${root}/prefs.json`, JSON.stringify(prefs, null, 2))
  } catch {
    // Ignore write failures in read-only or test sandboxes.
  }
}

function registerBarCommandOnce($: EngineInterface, anim: AnimState): void {
  if (anim.commandRegistered) return
  anim.commandRegistered = true
  $.command
    .register({
      name: 'bar',
      description: '实时切换状态栏科学贴纸（进度条 / 徽章 / TPS 示波器）',
      argumentHint: '[dna|pcb|ecg|quantum|solenoid|vernier|next | badge ... | tps ...]',
      immediate: true,
      isTerminalOnly: true,
    })
    .catch(() => {
      // Command registration may be unmocked in unit tests.
    })
}

function ensureTicker($: EngineInterface, anim: AnimState, live: LiveState, prefs: ThemePrefs): void {
  loadPrefsOnce($, anim, prefs)
  registerBarCommandOnce($, anim)
  if (anim.ticker) return
  syncAgents($, anim, live)
  anim.ticker = $.clock.every(TICK_MS, () => {
    const streaming = live.activeSteps.size > 0
    const activeAgents = Math.max(live.runningAgentCount, countActiveSubagentSteps(live))
    const busy = anim.lastWorking || streaming || activeAgents > 0
    anim.phase += busy ? 0.16 : 0.09
    if (streaming) {
      live.nowMs += TICK_MS
      live.liveTps = computeLiveTps(live)
      const tpsForEcg = live.liveTps ?? live.lastSettledTps ?? 20
      anim.ecgPhase += 0.35 + Math.min(1.45, (tpsForEcg / 120) * 1.45)
    } else if (busy) {
      anim.ecgPhase += 0.35
    }
    anim.atomPhase += busy ? 0.72 : 0.24
    anim.agentSyncTicks += 1
    const syncEvery = busy ? AGENT_SYNC_ACTIVE_TICKS : AGENT_SYNC_IDLE_TICKS
    if (anim.agentSyncTicks >= syncEvery) {
      anim.agentSyncTicks = 0
      syncAgents($, anim, live)
    }
    $.ui.invalidate('ui.render')
  })
}

export const register: Register = (on) => {
  const anim: AnimState = {
    ticker: null,
    phase: 0,
    ecgPhase: 0,
    atomPhase: 0,
    lastWorking: false,
    agentSyncTicks: 0,
    agentSyncInFlight: false,
    commandRegistered: false,
    prefsLoaded: false,
  }
  const live: LiveState = createLiveState()
  const prefs: ThemePrefs = createDefaultPrefs()

  on('session.start', ($, e, next) => {
    if (e.surface === 'terminal') {
      ensureTicker($, anim, live, prefs)
    }
    return next(e)
  })

  on('session.end', (_, e, next) => {
    resetLiveState(live)
    anim.agentSyncTicks = 0
    if (e.reason !== 'clear' && e.reason !== 'resume' && anim.ticker) {
      anim.ticker.cancel()
      anim.ticker = null
    }
    return next(e)
  })

  on('command.run', { command: 'bar' }, async ($, e) => {
    const rawArgs = (e.args ?? '').trim().toLowerCase()
    if (!rawArgs || rawArgs === 'list' || rawArgs === 'help' || rawArgs === 'status') {
      return { text: formatPrefsSummary(prefs) }
    }

    const tokens = rawArgs.split(/\s+/)
    const cmd = tokens[0]!
    let changed = false

    if (cmd === 'next') {
      const idx = BAR_ORDER.indexOf(prefs.bar)
      prefs.bar = BAR_ORDER[(idx + 1) % BAR_ORDER.length]!
      changed = true
    } else if (cmd === 'reset') {
      Object.assign(prefs, createDefaultPrefs())
      changed = true
    } else if (/^[1-6]$/.test(cmd)) {
      prefs.bar = BAR_ORDER[Number(cmd) - 1]!
      changed = true
    } else if ((BAR_ORDER as readonly string[]).includes(cmd)) {
      prefs.bar = cmd as BarStyle
      changed = true
    } else if (cmd === 'badge') {
      for (const arg of tokens.slice(1)) {
        if ((BADGE_ORDER as readonly string[]).includes(arg)) {
          prefs.badge = arg as BadgeStyle
          changed = true
        } else if ((BADGE_POS_ORDER as readonly string[]).includes(arg)) {
          prefs.badgePos = arg as BadgePos
          changed = true
        }
      }
    } else if ((BADGE_ORDER as readonly string[]).includes(cmd)) {
      prefs.badge = cmd as BadgeStyle
      if (tokens[1] && (BADGE_POS_ORDER as readonly string[]).includes(tokens[1])) {
        prefs.badgePos = tokens[1] as BadgePos
      }
      changed = true
    } else if (cmd === 'tps') {
      const val = tokens[1]
      if (val && (TPS_METER_ORDER as readonly string[]).includes(val)) {
        prefs.tpsMeter = val as TpsMeterStyle
        changed = true
      }
    } else if (cmd === 'red' || cmd === 'danger') {
      const val = tokens[1]
      if (val === 'on' || val === 'true' || val === '1') {
        prefs.lowRed = true
        changed = true
      } else if (val === 'off' || val === 'false' || val === '0') {
        prefs.lowRed = false
        changed = true
      }
    }

    if (!changed) {
      return { text: `未识别参数 "${e.args}"。\n${formatPrefsSummary(prefs)}` }
    }

    await savePrefs($, prefs)
    $.ui.invalidate('ui.render')
    return {
      text: `已切换：进度条=${BAR_LABELS[prefs.bar]}(${prefs.bar}) · 徽章=${BADGE_LABELS[prefs.badge]}(${prefs.badge}/${prefs.badgePos}) · TPS仪=${TPS_METER_LABELS[prefs.tpsMeter]}(${prefs.tpsMeter}) · 残血告警=${prefs.lowRed ? '开' : '关'}`,
    }
  })

  on('ui.render', { component: 'SessionMode' }, ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    if (prefs.badge === 'off' || prefs.badgePos !== 'footer') return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const activeAgents = Math.max(live.runningAgentCount, countActiveSubagentSteps(live))
    const busy = anim.lastWorking || live.activeSteps.size > 0 || activeAgents > 0
    const glyph = buildBadgeGlyph(prefs.badge, anim.atomPhase)
    const rgb = busy ? badgeColor(prefs.badge) : lerpRgb(badgeColor(prefs.badge), PALETTE.dim, 0.35)
    const existing = e.props.modes.length > 0 ? `${e.props.modes.join(' & ')} · ` : ''
    const agentSuffix = activeAgents > 0 ? ` ${activeAgents}` : ''
    return (
      <Box flexDirection="row">
        {existing ? <Text dimColor>{existing}</Text> : null}
        <Text color={rgbHex(rgb)}>{glyph}</Text>
        {agentSuffix ? <Text color={rgbHex(PALETTE.dim)}>{agentSuffix}</Text> : null}
      </Box>
    )
  })

  on('turn.step', async function* ($, e, next) {
    const agentId = e.agentId
    const isSubagent = agentId !== undefined
    const reqStartMs = await $.clock.now()
    const stepId = live.stepSeq + 1
    live.stepSeq = stepId

    const step: ActiveStep = {
      id: stepId,
      isSubagent,
      reqStartMs,
      firstChunkMs: null,
      estOutputTokens: 0,
    }
    live.activeSteps.set(stepId, step)
    if (reqStartMs > live.nowMs) live.nowMs = reqStartMs

    let stopUsage: TurnUsage | null = null
    const stream = next(e)
    // Prevent unhandled rejection on stream.result if the stream aborts mid-iteration.
    stream.result?.catch(() => {})

    try {
      for await (const chunk of stream) {
        let delta = 0
        if (chunk.kind === 'text' || chunk.kind === 'thinking') {
          delta = estimateTokens(chunk.text)
        } else if (chunk.kind === 'input') {
          delta = estimateTokens(chunk.json)
        } else if (chunk.kind === 'tool') {
          delta = estimateTokens(chunk.name) + 4
        } else if (chunk.kind === 'stop') {
          stopUsage = chunk.usage
        }

        if (delta > 0) {
          const chunkMs = await $.clock.now()
          let isFirstOutput = false
          if (step.firstChunkMs === null) {
            step.firstChunkMs = chunkMs
            isFirstOutput = true
          }
          step.estOutputTokens += delta
          recordWindowTokens(live, chunkMs, delta)
          live.liveTps = computeLiveTps(live)
          if (isFirstOutput) {
            $.ui.invalidate('ui.render')
          }
        }

        yield chunk
      }

      const result = await stream.result
      const endMs = await $.clock.now()
      if (endMs > live.nowMs) live.nowMs = endMs
      const usage = result.usage ?? stopUsage

      if (usage) {
        const durSec = (endMs - reqStartMs) / 1000
        const outTokens = usage.output_tokens
        let updated = false
        if (outTokens > 0 && durSec > 0) {
          const exactTps = outTokens / durSec
          if (step.estOutputTokens >= 12 && outTokens >= 12) {
            const ratio = Math.max(0.4, Math.min(2.5, outTokens / step.estOutputTokens))
            live.calibration = live.calibration * 0.65 + ratio * 0.35
          }
          live.lastSettledTps = exactTps
          live.sessionOutTokens += outTokens
          live.sessionDurSec += durSec
          if (isSubagent) live.hasSubagentSettled = true
          updated = true
        }
        const stepTotal = usageTotal(usage)
        if (stepTotal > 0) {
          if (isSubagent && agentId !== undefined) {
            const track = getOrCreateSubagentTrack(live, agentId)
            track.stepTotal += stepTotal
            track.pendingStepTokens += stepTotal
            live.hasSubagentSettled = true
            anim.agentSyncTicks = Math.max(anim.agentSyncTicks, AGENT_SYNC_ACTIVE_TICKS - 2)
            updated = true
          } else if (live.lastSignature !== null) {
            live.pendingMainTokens += stepTotal
            updated = true
          }
        }
        if (updated && live.lastSignature !== null) {
          live.settledSignature = live.lastSignature
        }
      }

      return result
    } finally {
      live.activeSteps.delete(stepId)
      if (live.activeSteps.size === 0) {
        clearWindow(live)
      } else {
        live.liveTps = computeLiveTps(live)
      }
      $.ui.invalidate('ui.render')
    }
  })

  on('ui.render', { component: 'StatusLine' }, ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const { text, maxRows, columns, isWorking } = e.props
    anim.lastWorking = isWorking

    if (maxRows <= 0) return <Box />
    if (!text) return next(e)

    const parsed = parseStatusText(text)
    if (!parsed) return next(e)

    // Sync baseline vs in-process overlay using data signature (ignoring volatile ANSI sheen colors).
    const sig = statusSignature(parsed)
    if (
      parsed.isReady &&
      (parsed.tokensText === '0' || parsed.tokensText === '--') &&
      live.sessionDurSec === 0
    ) {
      live.startedFresh = true
    }
    if (live.settledSignature !== null && sig !== live.settledSignature) {
      live.pendingMainTokens = 0
      live.settledSignature = null
    }
    live.lastSignature = sig

    ensureTicker($, anim, live, prefs)
    const { phase } = anim

    const baseTokens = parseTokensText(parsed.tokensText)
    const streamingEst = activeEstOutputTokens(live)
    const extraTokens = live.pendingMainTokens + totalSubagentTokens(live) + streamingEst
    const displayTokensText =
      extraTokens > 0
        ? fmtTokens((baseTokens ?? 0) + extraTokens)
        : parsed.tokensText

    const liveTpsText = live.activeSteps.size > 0 ? fmtTps(live.liveTps) : null
    const settledTpsText = fmtTps(live.lastSettledTps)
    const isUsingSettled =
      settledTpsText !== null &&
      (live.settledSignature === sig || (parsed.isReady && live.sessionDurSec > 0))

    const isLiveStreamingTps = liveTpsText !== null
    const displayLastTps = liveTpsText ?? (isUsingSettled ? settledTpsText : parsed.lastTps)

    const sessionAvgText =
      live.sessionDurSec > 0 ? fmtTps(live.sessionOutTokens / live.sessionDurSec) : null
    let displayAvgTps: string | null
    if ((live.startedFresh && isUsingSettled && sessionAvgText !== null) || (live.hasSubagentSettled && sessionAvgText !== null)) {
      displayAvgTps = sessionAvgText
    } else if (parsed.avgTps !== null) {
      displayAvgTps = parsed.avgTps
    } else if (sessionAvgText !== null) {
      displayAvgTps = sessionAvgText
    } else if (displayLastTps !== null) {
      displayAvgTps = '--'
    } else {
      displayAvgTps = null
    }

    const renderRuns = (runs: readonly StyledRun[]) =>
      runs.map((run) => (
        <Text color={run.color} weight={run.weight} wrap="clip">
          {run.text}
        </Text>
      ))

    const rowWidth = Math.max(20, columns - 2)
    const minGap = rowWidth < 36 ? 1 : 2
    const pctText = parsed.percent === null ? '--%' : `${Math.round(parsed.percent)}%`
    const pctRgb =
      parsed.percent !== null && parsed.percent >= 80 ? PALETTE.coral : PALETTE.orange

    const effortText = parsed.effort
    const effortSpan: Span = {
      text: effortText,
      rgb: PALETTE.effortFg,
      sheen: 0.72,
      bold: true,
    }

    const hasTps = displayLastTps !== null && displayAvgTps !== null
    const tpsGap = columns < 80 ? ' ' : '  '
    const activeAgents = Math.max(live.runningAgentCount, countActiveSubagentSteps(live))
    const isBusy = isLiveStreamingTps || anim.lastWorking || activeAgents > 0
    const parsedTpsNum = displayLastTps !== null ? Number(displayLastTps) : 0
    const tpsNum = Number.isFinite(parsedTpsNum) && parsedTpsNum > 0 ? parsedTpsNum : 0
    const meterRgb = displayLastTps !== null ? tpsColor(displayLastTps) : PALETTE.teal
    type Right2Mode = 'full-ecg' | 'full' | 'no-avg' | 'none'
    const buildRight2 = (mode: Right2Mode): { spans: Span[]; width: number } => {
      if (mode === 'none') return { spans: [], width: 0 }
      const meter =
        mode === 'full-ecg'
          ? buildTpsMeterSpan(prefs.tpsMeter, isBusy, tpsNum, anim.ecgPhase, meterRgb)
          : null
      const meterPrefix: Span[] = meter
        ? [meter.span, { text: ' ', rgb: PALETTE.dim, sheen: 0 }]
        : []
      const meterW = meter ? meter.width + 1 : 0
      if (displayLastTps !== null && displayAvgTps !== null) {
        if (mode === 'no-avg') {
          return {
            spans: [
              {
                text: displayLastTps,
                rgb: tpsColor(displayLastTps),
                sheen: isLiveStreamingTps ? 0.94 : 0.78,
                bold: true,
              },
              { text: ' tps', rgb: PALETTE.dim, sheen: 0.32 },
            ],
            width: displayWidth(`${displayLastTps} tps`),
          }
        }
        return {
          spans: [
            ...meterPrefix,
            {
              text: displayLastTps,
              rgb: tpsColor(displayLastTps),
              sheen: isLiveStreamingTps ? 0.94 : 0.78,
              bold: true,
            },
            { text: ` tps${tpsGap}avg `, rgb: PALETTE.dim, sheen: 0.32 },
            { text: displayAvgTps, rgb: PALETTE.yellow, sheen: 0.72 },
          ],
          width: meterW + displayWidth(`${displayLastTps} tps${tpsGap}avg ${displayAvgTps}`),
        }
      }
      return {
        spans: [...meterPrefix, { text: 'ready', rgb: PALETTE.dim, sheen: 0.55 }],
        width: meterW + displayWidth('ready'),
      }
    }

    if (maxRows === 1) {
      const fullR1 = buildRight1Spans(displayTokensText, 'full')
      const compactRightFull: Span[] = hasTps
        ? [
            ...fullR1.spans,
            { text: ' · ', rgb: PALETTE.rule, sheen: 0.28 },
            {
              text: `${displayLastTps} tps`,
              rgb: tpsColor(displayLastTps),
              sheen: isLiveStreamingTps ? 0.94 : 0.75,
            },
          ]
        : fullR1.spans
      const compactRightFullW = compactRightFull.reduce((sum, s) => sum + displayWidth(s.text), 0)
      const useShortRight = rowWidth - compactRightFullW - minGap < displayWidth(pctText) + 12
      const compactRight = useShortRight
        ? buildRight1Spans(displayTokensText, 'bare').spans
        : compactRightFull
      const compactRightW = compactRight.reduce((sum, s) => sum + displayWidth(s.text), 0)
      const availLeft = Math.max(8, rowWidth - compactRightW - minGap)
      const pctGap = availLeft < 18 ? ' ' : '  '
      const compactFitted = fitLine1Parts(
        parsed.modelHead,
        effortText,
        parsed.provider,
        Math.max(6, availLeft - displayWidth(pctText) - pctGap.length),
      )
      const compactLeft: Span[] = [
        ...buildLine1Spans(compactFitted.head, effortSpan, compactFitted.provider),
        { text: pctGap, rgb: PALETTE.dim, sheen: 0 },
        { text: pctText, rgb: pctRgb, sheen: 0.72 },
      ]
      const compactLeftW = compactLeft.reduce((sum, s) => sum + displayWidth(s.text), 0)
      return (
        <Box flexDirection="row" justifyContent="space-between" width={rowWidth}>
          <Box flexDirection="row" flexShrink={0}>
            {renderRuns(renderSheenRuns(compactLeft, 0, compactLeftW, phase, 0))}
          </Box>
          {compactRight.length > 0 ? (
            <Box flexDirection="row" flexShrink={0}>
              {renderRuns(renderSheenRuns(compactRight, 0, compactRightW, phase, 0.35))}
            </Box>
          ) : null}
        </Box>
      )
    }

    const badgeGlyph = prefs.badge !== 'off' ? buildBadgeGlyph(prefs.badge, anim.atomPhase) : ''
    const badgeW = badgeGlyph ? displayWidth(badgeGlyph) : 0
    const badgeRgb = isBusy
      ? badgeColor(prefs.badge)
      : lerpRgb(badgeColor(prefs.badge), PALETTE.dim, 0.32)

    const useMidBadge = prefs.badgePos === 'mid' && badgeW > 0 && rowWidth >= 46
    const useLeftBadge = prefs.badgePos === 'left' && badgeW > 0 && rowWidth >= 46
    const useRightBadge = prefs.badgePos === 'right' && badgeW > 0 && rowWidth >= 50
    const leftBadgeReserve = useLeftBadge ? badgeW + 1 : 0
    const rightAgentSuffix = useRightBadge && activeAgents > 0 ? ` ${activeAgents}` : ''
    const rightBadgeReserve = useRightBadge ? badgeW + displayWidth(rightAgentSuffix) + 3 : 0

    const planned1 = planLine1(
      parsed.modelHead,
      effortText,
      effortSpan,
      parsed.provider,
      displayTokensText,
      Math.max(20, rowWidth - leftBadgeReserve - rightBadgeReserve),
      minGap,
      useMidBadge ? { glyph: badgeGlyph, rgb: badgeRgb } : null,
    )
    const left1Spans: Span[] = useLeftBadge
      ? [{ text: badgeGlyph, rgb: badgeRgb, sheen: 0.72 }, { text: ' ', rgb: PALETTE.dim, sheen: 0 }, ...planned1.left1Spans]
      : planned1.left1Spans
    const left1W = planned1.left1W + leftBadgeReserve
    const right1Spans: Span[] =
      useRightBadge && planned1.right1Spans.length > 0
        ? [
            { text: badgeGlyph, rgb: badgeRgb, sheen: 0.72 },
            ...(rightAgentSuffix ? [{ text: rightAgentSuffix, rgb: PALETTE.dim, sheen: 0.34 }] : []),
            { text: ' · ', rgb: PALETTE.rule, sheen: 0.28 },
            ...planned1.right1Spans,
          ]
        : planned1.right1Spans
    const right1W =
      useRightBadge && planned1.right1Spans.length > 0
        ? planned1.right1W + rightBadgeReserve
        : planned1.right1W

    const hasCache = parsed.cachePct !== null
    const cacheStr = hasCache ? ` · cache ${Math.round(parsed.cachePct!)}%` : ''
    const cacheW = hasCache ? displayWidth(cacheStr) : 0
    const maxW = displayWidth(parsed.maxText)
    const pctW = displayWidth(pctText)
    const minBarFull = columns < 80 ? 6 : MIN_BAR_WIDTH

    type Line2Stage = {
      showContext: boolean
      showMax: boolean
      showCache: boolean
      hasBar: boolean
      minBar: number
      right2Mode: Right2Mode
    }

    const stages: Line2Stage[] = [
      { showContext: true, showMax: true, showCache: hasCache, hasBar: true, minBar: minBarFull, right2Mode: 'full-ecg' },
      { showContext: false, showMax: true, showCache: hasCache, hasBar: true, minBar: 5, right2Mode: 'full-ecg' },
      { showContext: false, showMax: true, showCache: hasCache, hasBar: true, minBar: 5, right2Mode: 'full' },
      { showContext: false, showMax: true, showCache: false, hasBar: true, minBar: 5, right2Mode: 'full' },
      { showContext: false, showMax: false, showCache: false, hasBar: true, minBar: 4, right2Mode: 'full' },
      { showContext: false, showMax: false, showCache: false, hasBar: true, minBar: 4, right2Mode: 'no-avg' },
      { showContext: false, showMax: false, showCache: false, hasBar: false, minBar: 0, right2Mode: 'no-avg' },
      { showContext: false, showMax: false, showCache: false, hasBar: false, minBar: 0, right2Mode: 'none' },
    ]

    const fixedWidthFor = (s: Line2Stage): number => {
      let w = 0
      if (s.showMax) {
        w += maxW + (s.showContext ? displayWidth(' Context') : 0)
      }
      if (s.hasBar) {
        w += (w > 0 ? 1 : 0) + 1
      } else if (w > 0) {
        w += 1
      }
      w += pctW
      if (s.showCache) w += cacheW
      return w
    }

    let chosen = stages[stages.length - 1]!
    let right2 = buildRight2(chosen.right2Mode)
    let ctxFixed = fixedWidthFor(chosen)
    let maxBar = 0

    for (const stage of stages) {
      const r2 = buildRight2(stage.right2Mode)
      const availLeft2 = rowWidth - (r2.width > 0 ? minGap + r2.width : 0)
      const fx = fixedWidthFor(stage)
      const room = availLeft2 - fx
      if ((stage.hasBar && room >= stage.minBar) || (!stage.hasBar && room >= 0)) {
        chosen = stage
        right2 = r2
        ctxFixed = fx
        maxBar = Math.max(0, room)
        break
      }
    }

    let barWidth = 0
    if (chosen.hasBar) {
      if (left1W - ctxFixed >= chosen.minBar && left1W - ctxFixed <= maxBar) {
        barWidth = left1W - ctxFixed
      } else if (left1W - ctxFixed > maxBar) {
        barWidth = maxBar
      } else {
        barWidth = Math.max(chosen.minBar, Math.min(SHORT_MODEL_BAR, maxBar))
      }
    }

    const left2Spans: Span[] = []
    if (chosen.showMax) {
      left2Spans.push({ text: parsed.maxText, rgb: PALETTE.teal, sheen: 0.74, bold: true })
      if (chosen.showContext) {
        left2Spans.push({ text: ' Context', rgb: PALETTE.dim, sheen: 0.32 })
      }
      left2Spans.push({ text: ' ', rgb: PALETTE.dim, sheen: 0 })
    }
    if (chosen.hasBar && barWidth > 0) {
      left2Spans.push(...buildBarSpans(parsed.percent, barWidth, phase, prefs.bar, prefs.lowRed))
      left2Spans.push({ text: ' ', rgb: PALETTE.dim, sheen: 0 })
    }
    left2Spans.push({ text: pctText, rgb: pctRgb, sheen: 0.74, bold: true })
    if (chosen.showCache && parsed.cachePct !== null) {
      left2Spans.push(
        { text: ' · ', rgb: PALETTE.rule, sheen: 0.3 },
        { text: 'cache ', rgb: PALETTE.dim, sheen: 0.32 },
        {
          text: `${Math.round(parsed.cachePct)}%`,
          rgb: parsed.cachePct >= 50 ? PALETTE.green : PALETTE.modelSub,
          sheen: 0.74,
        },
      )
    }

    const left2W = ctxFixed + barWidth
    const leftSheenW = Math.max(left1W, left2W)
    const rightMaxW = Math.max(right1W, right2.width)

    const left1Runs = renderSheenRuns(left1Spans, 0, leftSheenW, phase, 0)
    const left2Runs = renderSheenRuns(left2Spans, 1, leftSheenW, phase, 0)
    const right1Runs = right1Spans.length > 0 ? renderSheenRuns(right1Spans, 0, rightMaxW, phase, 0.38) : []
    const right2Runs = right2.spans.length > 0 ? renderSheenRuns(right2.spans, 1, rightMaxW, phase, 0.38) : []

    return (
      <Box flexDirection="column" width={rowWidth}>
        <Box flexDirection="row" justifyContent="space-between" width={rowWidth}>
          <Box flexDirection="row" flexShrink={0}>
            {renderRuns(left1Runs)}
          </Box>
          {right1Runs.length > 0 ? (
            <Box flexDirection="row" flexShrink={0}>
              {renderRuns(right1Runs)}
            </Box>
          ) : null}
        </Box>
        <Box flexDirection="row" justifyContent="space-between" width={rowWidth}>
          <Box flexDirection="row" flexShrink={0}>
            {renderRuns(left2Runs)}
          </Box>
          {right2Runs.length > 0 ? (
            <Box flexDirection="row" flexShrink={0}>
              {renderRuns(right2Runs)}
            </Box>
          ) : null}
        </Box>
      </Box>
    )
  })
}
