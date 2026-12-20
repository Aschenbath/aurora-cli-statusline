import type {
  AgentInfo,
  EngineInterface,
  PromptAutocompleteSuggestion,
  Register,
  Timer,
  TurnUsage,
} from 'claude-code'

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

type TimeInterval = {
  start: number
  end: number
}

type StepSample = {
  startMs: number
  endMs: number
  outTokens: number
}

type SettledStep = StepSample & {
  sourceId: string
  totalTokens: number
}

type DiskSnapshot = {
  tsMs: number
  modelHead: string
  provider: string | null
  effort: string
  maxText: string
  percent: number | null
  cachePct: number | null
  tokensText: string
  lastTps: string | null
  avgTps: string | null
}

type DiskBaseline = {
  tokens: number
  totalOut: number
  activeWallMs: number
  lastTps: number | null
  avgTps: number | null
  sourceTokens: Record<string, number>
  sourceWatermarks: Record<string, readonly [number, number]>
  mergedTail: TimeInterval[]
  tailSteps: StepSample[]
  lastSnapshot: DiskSnapshot | null
}

type WorkPhase = 'waiting' | 'thinking' | 'text' | 'tool'

type ActiveStep = {
  id: number
  isSubagent: boolean
  reqStartMs: number
  firstChunkMs: number | null
  lastActivityMs: number
  phase: WorkPhase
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
  idleSinceStopMs: number | null
  bucketTicks: Int32Array
  bucketTokens: Float64Array
  windowStartMs: number | null
  liveTps: number | null
  calibration: number

  lastSettledTps: number | null
  settledSteps: SettledStep[]
  inProcMergedIntervals: TimeInterval[]
  inProcOutTokens: number
  inProcTailSteps: StepSample[]
  diskBaseline: DiskBaseline | null
  baselineLoadedSig: string | null
  baselineAttemptedSig: string | null

  settledSignature: string | null
  pendingMainTokens: number
  subagentTracks: Map<string, SubagentTrack>
  runningAgentCount: number
  hasRunningAgents: boolean
  hasSubagentSettled: boolean

  startedFresh: boolean
  lastSignature: string | null
}

type BarStyle =
  | 'pcb'
  | 'dna'
  | 'ecg'
  | 'quantum'
  | 'solenoid'
  | 'vernier'
  | 'eye'
  | 'fiber'
  | 'tape'
  | 'polymer'
  | 'axon'
  | 'chirp'
  | 'vortex'
  | 'gears'
  | 'feynman'
  | 'warp'
type BadgeStyle =
  | 'atom'
  | 'planet'
  | 'cradle'
  | 'radar'
  | 'benzene'
  | 'isotope'
  | 'helix'
  | 'prism'
  | 'pulsar'
  | 'pendulum'
  | 'magnet'
  | 'crystal'
  | 'off'
type BadgePos = 'mid' | 'left' | 'right' | 'footer'
type TpsMeterStyle = 'ecg' | 'fft' | 'gyro' | 'cradle' | 'osc' | 'gauge' | 'binary' | 'off'
type PaletteId = 'aurora' | 'borealis' | 'corona' | 'glacier' | 'sakura' | 'mono' | 'latte'
type PalettePref = PaletteId | 'auto'
type BarMode = 'drain' | 'used'

type AutoThemeEnv = {
  auroraTheme?: string
  termTheme?: string
}

type StyleFields = {
  bar: BarStyle
  barMode: BarMode
  badge: BadgeStyle
  badgePos: BadgePos
  tpsMeter: TpsMeterStyle
  pixel: boolean
  lowRed: boolean
  cycle: boolean
  doppler: boolean
  phaseShift: boolean
  palette: PalettePref
  telemetry: boolean
  taskbar: boolean
}

type SavedSlot = StyleFields

type ThemePrefs = StyleFields & {
  saved: Record<string, SavedSlot>
}

type ThemePrefsLike = Partial<ThemePrefs> &
  Pick<
    ThemePrefs,
    'bar' | 'badge' | 'badgePos' | 'tpsMeter' | 'pixel' | 'lowRed' | 'cycle' | 'doppler' | 'phaseShift'
  >

type AnimState = {
  ticker: Timer | null
  phase: number
  ecgPhase: number
  atomPhase: number
  lastWorking: boolean
  lastPercent: number | null
  cycleArmed: boolean
  agentSyncTicks: number
  prefsSyncTicks: number
  idleTicks: number
  agentSyncInFlight: boolean
  baselineSyncInFlight: boolean
  prefsSyncInFlight: boolean
  commandRegistered: boolean
  prefsLoaded: boolean
  prefsLastRaw: string | null
  envLoaded: boolean
  envPromise: Promise<void> | null
  envPrefsPath: string | undefined
  colorFgBg: string | undefined
  auroraTheme: string | undefined
  termTheme: string | undefined
  platform: string | undefined
  cwd: string | undefined
  projectOverride: Partial<StyleFields> | null
  projectOverrideLoadedCwd: string | null
  savePrefsChain: Promise<void>
}

type PickerTab = 'bar' | 'color' | 'context' | 'preset' | 'badge' | 'tps' | 'opts'

type PickerState = {
  open: boolean
  tab: PickerTab
  index: number
  scroll: number
  previewStage: 0 | 1 | 2
  demoActive: boolean
  demoTick: number
  demoAutoCycle: boolean
  demoKitIndex: number
  backup: ThemePrefs
  committed: boolean
}

type DemoSample = {
  readonly pct: number
  readonly tps: number
  readonly avg: number
  readonly label: string
  readonly phaseTag: string
  readonly active: boolean
}

export function sampleDemoTelemetry(tick: number): DemoSample {
  const f = ((Math.floor(tick) % 120) + 120) % 120
  if (f < 16) {
    const t = f / 15
    const pct = Math.round(t * t * 12)
    const tps = f < 5 ? 0 : Math.min(72, Math.round(((f - 4) / 11) * 72))
    const avg = f < 5 ? 0 : Math.round(14 + ((f - 4) / 11) * 24)
    return {
      pct,
      tps,
      avg,
      label: `演示 · 加速 ${pct}% · ${tps} tps`,
      phaseTag: f < 5 ? '待命起步' : '加速中',
      active: tps > 0,
    }
  }
  if (f < 63) {
    const t = (f - 16) / 46
    const pct = Math.round(12 + t * 66)
    const surge = Math.round(6 * Math.sin(f * 0.45))
    const tps = Math.max(68, Math.min(120, Math.round(72 + t * 48) + surge))
    const avg = Math.round(38 + t * 28)
    return {
      pct,
      tps,
      avg,
      label: `演示 · 高速 ${pct}% · ${tps} tps`,
      phaseTag: '全速输出',
      active: true,
    }
  }
  if (f < 96) {
    const t = (f - 63) / 32
    const pct = Math.min(99, Math.round(78 + t * 21))
    const tps = Math.max(88, Math.min(120, Math.round(112 + 8 * Math.sin(f * 0.6))))
    const avg = Math.round(66 + t * 8)
    return {
      pct,
      tps,
      avg,
      label: `演示 · 告警 ${pct}% · ${tps} tps`,
      phaseTag: '残血预警',
      active: true,
    }
  }
  const t = (f - 96) / 23
  const pct = t < 0.45 ? Math.max(0, Math.round(99 * (1 - t / 0.45))) : 0
  const tps = t < 0.55 ? Math.max(0, Math.round(115 * (1 - t / 0.55))) : 0
  const avg = t < 0.65 ? Math.max(0, Math.round(72 * (1 - t / 0.65))) : 0
  return {
    pct,
    tps,
    avg,
    label: `演示 · 重置 ${pct}% · ${tps} tps`,
    phaseTag: tps > 0 ? '回落' : '已重置',
    active: tps > 0,
  }
}

const BAR_PANE_ID = 'bar-studio'
const PICKER_TABS: readonly PickerTab[] = ['bar', 'color', 'context', 'preset', 'badge', 'tps', 'opts']
const PICKER_TAB_LABELS: Record<PickerTab, string> = {
  bar: '进度条 16',
  color: '配色 8',
  context: 'Context 6',
  preset: '套装 7',
  badge: '挂件 12',
  tps: 'TPS 仪 7',
  opts: '位置与开关',
}
const PICKER_TAB_SHORT_LABELS: Record<PickerTab, string> = {
  bar: '条',
  color: '配色',
  context: 'Ctx',
  preset: '套装',
  badge: '挂件',
  tps: 'TPS',
  opts: '开关',
}
const PICKER_CONTEXT_ITEMS: readonly {
  readonly id: string
  readonly barMode: BarMode
  readonly doppler: boolean
  readonly phaseShift: boolean
  readonly label: string
  readonly desc: string
}[] = [
  {
    id: 'drain',
    barMode: 'drain',
    doppler: false,
    phaseShift: false,
    label: '满血递减 · 经典极光',
    desc: '0% 全亮、越用越少，数字显示已用 %（默认）',
  },
  {
    id: 'used',
    barMode: 'used',
    doppler: false,
    phaseShift: false,
    label: '正向已用 · 经典极光',
    desc: '用了多少亮多少，未亮段保留暗影轨道',
  },
  {
    id: 'drain-doppler',
    barMode: 'drain',
    doppler: true,
    phaseShift: false,
    label: '满血递减 · 多普勒红移',
    desc: '能量递减 + 随用量 0% 蓝移 → 50% 翠金 → 80%+ 深红',
  },
  {
    id: 'used-doppler',
    barMode: 'used',
    doppler: true,
    phaseShift: false,
    label: '正向已用 · 多普勒红移',
    desc: '正向填充 + 随上下文用量自动光谱红移',
  },
  {
    id: 'drain-phase',
    barMode: 'drain',
    doppler: false,
    phaseShift: true,
    label: '满血递减 · 物理相变',
    desc: '能量递减 + 低载曲速 → 中载眼图 → 高载引力波',
  },
  {
    id: 'used-phase',
    barMode: 'used',
    doppler: false,
    phaseShift: true,
    label: '正向已用 · 物理相变',
    desc: '正向填充 + 随上下文负载自动切换物理形态',
  },
]
const PICKER_PREVIEW_STAGES: readonly {
  readonly pct: number
  readonly tps: number
  readonly avg: number
  readonly label: string
}[] = [
  { pct: 36, tps: 58, avg: 32, label: '日常 36% · 58 tps' },
  { pct: 62, tps: 74, avg: 38, label: '中载 62% · 74 tps' },
  { pct: 86, tps: 92, avg: 41, label: '残血 86% · 92 tps' },
]
const PICKER_VIEW_ROWS = 8

type PickerOptToggleKey = 'pixel' | 'lowRed' | 'doppler' | 'phaseShift' | 'cycle' | 'telemetry' | 'taskbar'

const PICKER_OPTS_ITEMS: readonly {
  readonly kind: 'pos' | 'toggle' | 'palette' | 'barMode'
  readonly key: BadgePos | PickerOptToggleKey | 'palette' | 'barMode'
  readonly label: string
  readonly desc: string
}[] = [
  { kind: 'toggle', key: 'pixel', label: '8-BIT 像素画风', desc: '零重启热切 8-BIT 像素 ↔ 矢量原版（快捷键 v）' },
  { kind: 'palette', key: 'palette', label: '色彩主题色板', desc: 'Space 轮换 aurora / borealis / corona / glacier / sakura / mono / latte / auto' },
  { kind: 'barMode', key: 'barMode', label: '进度条填充方向', desc: 'Space 切换 drain（满血递减）↔ used（正向已用）' },
  { kind: 'pos', key: 'mid', label: '挂件位置 · 强度与供应商之间', desc: 'Space 选中 mid（默认：xhigh · 挂件 · Anthropic）' },
  { kind: 'pos', key: 'left', label: '挂件位置 · 模型名最左侧', desc: 'Space 选中 left（挂件 · Fable 5.2）' },
  { kind: 'pos', key: 'right', label: '挂件位置 · Token 计数左侧', desc: 'Space 选中 right（挂件 · 51.40M tokens）' },
  { kind: 'pos', key: 'footer', label: '挂件位置 · 底部会话模式栏', desc: 'Space 选中 footer（SessionMode 代理行）' },
  { kind: 'toggle', key: 'lowRed', label: '残血红橙呼吸告警', desc: '上下文 ≥80% 自动变暖红脉冲' },
  { kind: 'toggle', key: 'doppler', label: '多普勒红移光谱', desc: '0% 蓝移 → 50% 翠金 → 80%+ 深红' },
  { kind: 'toggle', key: 'phaseShift', label: '物理相变模式', desc: '0% 曲速 → 40% 眼图 → 75%+ 引力波' },
  { kind: 'toggle', key: 'cycle', label: '满载自动轮换', desc: '≥95% 满载或 /compact /clear 切下款' },
  { kind: 'toggle', key: 'telemetry', label: '物理相位微语义', desc: 'Cache 5m 余温 · 思考/工具色温 · 多子代理 ×N' },
  { kind: 'toggle', key: 'taskbar', label: '任务栏进度环 (OSC 9;4)', desc: '写入共享配置供原生 TTY 宿主同步（沙箱内不直写 TTY）' },
]

const ANSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g

type ThemePalette = {
  readonly model: Rgb
  readonly modelMuted: Rgb
  readonly modelSub: Rgb
  readonly modelTag: Rgb
  readonly effortFg: Rgb
  readonly teal: Rgb
  readonly blue: Rgb
  readonly green: Rgb
  readonly orange: Rgb
  readonly gold: Rgb
  readonly yellow: Rgb
  readonly coral: Rgb
  readonly dim: Rgb
  readonly rule: Rgb
  readonly barEmpty: Rgb
  readonly ecgIdle: Rgb
  readonly barTip: Rgb
  readonly barStops: readonly Rgb[]
  readonly ecgBarStops: readonly Rgb[]
  readonly dangerStops: readonly Rgb[]
  readonly sheenTints: readonly Rgb[]
  readonly thinkingTint: Rgb
  readonly toolTint: Rgb
  readonly stallTint: Rgb
}

const PALETTE: ThemePalette = {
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
  barEmpty: [78, 84, 108] as Rgb,
  ecgIdle: [92, 99, 126] as Rgb,
  barTip: [244, 248, 255] as Rgb,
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
  thinkingTint: [203, 166, 247] as Rgb,
  toolTint: [250, 179, 135] as Rgb,
  stallTint: [136, 143, 168] as Rgb,
}

const PALETTES: Record<PaletteId, ThemePalette> = {
  aurora: PALETTE,
  borealis: {
    model: [236, 250, 245] as Rgb,
    modelMuted: [150, 178, 174] as Rgb,
    modelSub: [180, 212, 206] as Rgb,
    modelTag: [120, 148, 146] as Rgb,
    effortFg: [168, 249, 162] as Rgb,   // #a8f9a2
    teal: [110, 242, 200] as Rgb,       // #6ef2c8
    blue: [116, 215, 255] as Rgb,       // #74d7ff
    green: [168, 249, 162] as Rgb,
    orange: [250, 186, 140] as Rgb,
    gold: [232, 246, 176] as Rgb,
    yellow: [232, 246, 176] as Rgb,
    coral: [243, 139, 168] as Rgb,
    dim: [130, 158, 156] as Rgb,
    rule: [68, 86, 96] as Rgb,
    barEmpty: [68, 86, 96] as Rgb,
    ecgIdle: [80, 100, 112] as Rgb,
    barTip: [242, 255, 248] as Rgb,
    barStops: [
      [168, 249, 162] as Rgb,
      [110, 242, 200] as Rgb,
      [116, 215, 255] as Rgb,
      [147, 180, 255] as Rgb,
    ],
    ecgBarStops: [
      [168, 249, 162] as Rgb,
      [110, 242, 200] as Rgb,
      [116, 215, 255] as Rgb,
      [168, 249, 162] as Rgb,
    ],
    dangerStops: [
      [243, 139, 168] as Rgb,
      [250, 179, 135] as Rgb,
      [243, 139, 168] as Rgb,
      [220, 90, 126] as Rgb,
    ],
    sheenTints: [
      [242, 255, 248] as Rgb,
      [168, 249, 162] as Rgb,
      [110, 242, 200] as Rgb,
      [116, 215, 255] as Rgb,
    ],
    thinkingTint: [147, 180, 255] as Rgb,
    toolTint: [232, 246, 176] as Rgb,
    stallTint: [130, 158, 156] as Rgb,
  },
  corona: {
    model: [245, 240, 238] as Rgb,
    modelMuted: [164, 156, 178] as Rgb,
    modelSub: [188, 178, 202] as Rgb,
    modelTag: [132, 126, 152] as Rgb,
    effortFg: [247, 120, 186] as Rgb,   // #f778ba
    teal: [255, 216, 158] as Rgb,       // #ffd89e
    blue: [255, 155, 179] as Rgb,       // #ff9bb3
    green: [184, 235, 198] as Rgb,
    orange: [255, 182, 148] as Rgb,
    gold: [255, 226, 168] as Rgb,
    yellow: [255, 226, 168] as Rgb,
    coral: [255, 118, 138] as Rgb,
    dim: [148, 142, 168] as Rgb,
    rule: [86, 76, 102] as Rgb,
    barEmpty: [86, 76, 102] as Rgb,
    ecgIdle: [98, 88, 116] as Rgb,
    barTip: [255, 246, 244] as Rgb,
    barStops: [
      [255, 216, 158] as Rgb,
      [255, 155, 179] as Rgb,
      [247, 120, 186] as Rgb,
      [198, 149, 255] as Rgb,
    ],
    ecgBarStops: [
      [255, 216, 158] as Rgb,
      [255, 172, 188] as Rgb,
      [247, 120, 186] as Rgb,
      [198, 149, 255] as Rgb,
    ],
    dangerStops: [
      [255, 118, 138] as Rgb,
      [255, 178, 128] as Rgb,
      [255, 118, 138] as Rgb,
      [230, 88, 116] as Rgb,
    ],
    sheenTints: [
      [255, 246, 244] as Rgb,
      [255, 216, 158] as Rgb,
      [255, 155, 179] as Rgb,
      [198, 149, 255] as Rgb,
    ],
    thinkingTint: [198, 149, 255] as Rgb,
    toolTint: [255, 216, 158] as Rgb,
    stallTint: [148, 142, 168] as Rgb,
  },
  glacier: {
    model: [238, 244, 255] as Rgb,
    modelMuted: [158, 172, 198] as Rgb,
    modelSub: [188, 202, 224] as Rgb,
    modelTag: [128, 144, 172] as Rgb,
    effortFg: [196, 181, 253] as Rgb,   // #c4b5fd
    teal: [142, 240, 232] as Rgb,       // #8ef0e8
    blue: [130, 200, 255] as Rgb,       // #82c8ff
    green: [166, 235, 208] as Rgb,
    orange: [248, 196, 148] as Rgb,
    gold: [248, 228, 176] as Rgb,
    yellow: [248, 228, 176] as Rgb,
    coral: [243, 139, 168] as Rgb,
    dim: [136, 152, 178] as Rgb,
    rule: [72, 84, 108] as Rgb,
    barEmpty: [72, 84, 108] as Rgb,
    ecgIdle: [86, 98, 124] as Rgb,
    barTip: [242, 248, 255] as Rgb,
    barStops: [
      [142, 240, 232] as Rgb,
      [130, 200, 255] as Rgb,
      [165, 180, 252] as Rgb,
      [196, 181, 253] as Rgb,
    ],
    ecgBarStops: [
      [142, 240, 232] as Rgb,
      [166, 235, 218] as Rgb,
      [130, 200, 255] as Rgb,
      [165, 180, 252] as Rgb,
    ],
    dangerStops: [
      [243, 139, 168] as Rgb,
      [250, 179, 135] as Rgb,
      [243, 139, 168] as Rgb,
      [215, 92, 128] as Rgb,
    ],
    sheenTints: [
      [242, 248, 255] as Rgb,
      [142, 240, 232] as Rgb,
      [130, 200, 255] as Rgb,
      [196, 181, 253] as Rgb,
    ],
    thinkingTint: [196, 181, 253] as Rgb,
    toolTint: [248, 228, 176] as Rgb,
    stallTint: [136, 152, 178] as Rgb,
  },
  sakura: {
    model: [248, 240, 248] as Rgb,
    modelMuted: [170, 156, 186] as Rgb,
    modelSub: [202, 186, 218] as Rgb,
    modelTag: [138, 126, 158] as Rgb,
    effortFg: [255, 146, 194] as Rgb,   // #ff92c2
    teal: [255, 196, 221] as Rgb,       // #ffc4dd
    blue: [154, 200, 255] as Rgb,       // #9ac8ff
    green: [184, 238, 208] as Rgb,
    orange: [255, 184, 168] as Rgb,
    gold: [252, 226, 184] as Rgb,
    yellow: [252, 226, 184] as Rgb,
    coral: [255, 118, 148] as Rgb,
    dim: [148, 138, 168] as Rgb,
    rule: [86, 76, 104] as Rgb,
    barEmpty: [86, 76, 104] as Rgb,
    ecgIdle: [98, 88, 118] as Rgb,
    barTip: [255, 244, 252] as Rgb,
    barStops: [
      [255, 196, 221] as Rgb,
      [255, 146, 194] as Rgb,
      [212, 165, 255] as Rgb,
      [154, 200, 255] as Rgb,
    ],
    ecgBarStops: [
      [255, 196, 221] as Rgb,
      [212, 165, 255] as Rgb,
      [154, 200, 255] as Rgb,
      [255, 146, 194] as Rgb,
    ],
    dangerStops: [
      [255, 118, 148] as Rgb,
      [255, 174, 158] as Rgb,
      [255, 118, 148] as Rgb,
      [225, 84, 122] as Rgb,
    ],
    sheenTints: [
      [255, 244, 252] as Rgb,
      [255, 196, 221] as Rgb,
      [212, 165, 255] as Rgb,
      [154, 200, 255] as Rgb,
    ],
    thinkingTint: [212, 165, 255] as Rgb,
    toolTint: [252, 226, 184] as Rgb,
    stallTint: [148, 138, 168] as Rgb,
  },
  mono: {
    model: [244, 247, 255] as Rgb,
    modelMuted: [164, 172, 190] as Rgb,
    modelSub: [198, 206, 222] as Rgb,
    modelTag: [134, 142, 160] as Rgb,
    effortFg: [228, 214, 240] as Rgb,   // #e4d6f0
    teal: [214, 226, 242] as Rgb,       // #d6e2f2
    blue: [192, 208, 232] as Rgb,       // #c0d0e8
    green: [166, 227, 161] as Rgb,      // #a6e3a1
    orange: [234, 210, 184] as Rgb,
    gold: [234, 226, 204] as Rgb,       // #eae2cc
    yellow: [234, 226, 204] as Rgb,
    coral: [243, 139, 168] as Rgb,      // #f38ba8
    dim: [134, 142, 160] as Rgb,
    rule: [74, 80, 98] as Rgb,
    barEmpty: [74, 80, 98] as Rgb,
    ecgIdle: [88, 94, 112] as Rgb,
    barTip: [255, 255, 255] as Rgb,
    barStops: [
      [244, 247, 255] as Rgb,
      [200, 211, 232] as Rgb,
      [154, 168, 196] as Rgb,
      [220, 232, 245] as Rgb,
    ],
    ecgBarStops: [
      [244, 247, 255] as Rgb,
      [206, 224, 232] as Rgb,
      [244, 247, 255] as Rgb,
      [186, 198, 220] as Rgb,
    ],
    dangerStops: [
      [243, 139, 168] as Rgb,
      [250, 179, 135] as Rgb,
      [243, 139, 168] as Rgb,
      [215, 85, 120] as Rgb,
    ],
    sheenTints: [
      [255, 255, 255] as Rgb,
      [220, 232, 245] as Rgb,
      [244, 247, 255] as Rgb,
      [200, 211, 232] as Rgb,
    ],
    thinkingTint: [228, 214, 240] as Rgb,
    toolTint: [234, 226, 204] as Rgb,
    stallTint: [134, 142, 160] as Rgb,
  },
  latte: {
    model: [76, 79, 105] as Rgb,       // #4c4f69
    modelMuted: [108, 111, 133] as Rgb, // #6c6f85
    modelSub: [108, 111, 133] as Rgb,   // #6c6f85
    modelTag: [140, 143, 161] as Rgb,   // #8c8fa1
    effortFg: [234, 118, 203] as Rgb,   // #ea76cb
    teal: [23, 146, 153] as Rgb,        // #179299
    blue: [30, 102, 245] as Rgb,        // #1e66f5
    green: [64, 160, 43] as Rgb,        // #40a02b
    orange: [223, 142, 29] as Rgb,      // #df8e1d
    gold: [223, 142, 29] as Rgb,        // #df8e1d
    yellow: [223, 142, 29] as Rgb,      // #df8e1d
    coral: [210, 15, 57] as Rgb,        // #d20f39
    dim: [140, 143, 161] as Rgb,        // #8c8fa1
    rule: [172, 176, 190] as Rgb,
    barEmpty: [134, 138, 156] as Rgb,
    ecgIdle: [134, 138, 156] as Rgb,
    barTip: [30, 32, 48] as Rgb,
    barStops: [
      [4, 165, 229] as Rgb,
      [30, 102, 245] as Rgb,
      [136, 57, 239] as Rgb,
      [210, 15, 57] as Rgb,
    ],
    ecgBarStops: [
      [23, 146, 153] as Rgb,
      [64, 160, 43] as Rgb,
      [23, 146, 153] as Rgb,
      [30, 102, 245] as Rgb,
    ],
    dangerStops: [
      [210, 15, 57] as Rgb,
      [223, 142, 29] as Rgb,
      [210, 15, 57] as Rgb,
      [190, 18, 60] as Rgb,
    ],
    sheenTints: [
      [30, 102, 245] as Rgb,
      [136, 57, 239] as Rgb,
      [23, 146, 153] as Rgb,
      [76, 79, 105] as Rgb,
    ],
    thinkingTint: [136, 57, 239] as Rgb,
    toolTint: [223, 142, 29] as Rgb,
    stallTint: [140, 143, 161] as Rgb,
  },
}

const DARK_PALETTE_CYCLE: readonly PalettePref[] = ['aurora', 'borealis', 'corona', 'glacier', 'sakura', 'mono']

const PALETTE_PREF_ORDER: readonly PalettePref[] = ['aurora', 'borealis', 'corona', 'glacier', 'sakura', 'mono', 'latte', 'auto']
const PALETTE_ALIASES: Record<string, PaletteId> = {
  amber: 'corona',
  nord: 'glacier',
}
const PALETTE_LABELS: Record<PalettePref, string> = {
  aurora: '原版极光',
  borealis: '翡翠北极光',
  corona: '磁暴红极光',
  glacier: '极夜冰川',
  sakura: '夜樱星云',
  mono: '月光银盐',
  latte: '白昼浅底',
  auto: '自动跟随',
}
const PALETTE_DESCS: Record<PalettePref, string> = {
  aurora: '经典极光 · 翡翠青绿 → 海蓝 → 珊瑚金',
  borealis: '极地绿幕 · 薄荷翠绿 → 青蓝 → 冰青',
  corona: '日冕磁暴 · 鎏金琥珀 → 炽橙 → 品红',
  glacier: '极夜冰川 · 冰晶天蓝 → 靛蓝 → 寒银',
  sakura: '夜樱星云 · 柔樱绯粉 → 紫罗兰 → 星蓝',
  mono: '月光银盐 · 纯净银白 → 雾灰 → 冷白',
  latte: '浅色晨曦 · 浅色终端专用高对比配色',
  auto: '自动跟随 · 依终端深浅背景自动切换',
}

export function normalizePalettePref(raw: unknown): PalettePref | null {
  if (typeof raw !== 'string') return null
  const key = raw.trim().toLowerCase()
  if (!key) return null
  const mapped = PALETTE_ALIASES[key] ?? key
  if ((PALETTE_PREF_ORDER as readonly string[]).includes(mapped)) {
    return mapped as PalettePref
  }
  return null
}
const BAR_MODE_ORDER: readonly BarMode[] = ['drain', 'used']
const BAR_MODE_LABELS: Record<BarMode, string> = {
  drain: '满血递减',
  used: '正向已用',
}

function isLightBgCode(bg: number): boolean {
  if (bg >= 0 && bg <= 15) {
    return bg === 7 || (bg >= 9 && bg <= 15)
  }
  if (bg >= 16 && bg <= 231) {
    const idx = bg - 16
    const r6 = Math.floor(idx / 36)
    const g6 = Math.floor((idx % 36) / 6)
    const b6 = idx % 6
    const r = r6 === 0 ? 0 : 55 + r6 * 40
    const g = g6 === 0 ? 0 : 55 + g6 * 40
    const b = b6 === 0 ? 0 : 55 + b6 * 40
    return 0.299 * r + 0.587 * g + 0.114 * b >= 145
  }
  if (bg >= 232 && bg <= 255) {
    return bg >= 244
  }
  return false
}

export function resolvePaletteId(
  pref: PalettePref | string | undefined,
  colorFgBg?: string,
  env?: AutoThemeEnv,
): PaletteId {
  const norm = normalizePalettePref(pref)
  if (norm && norm !== 'auto' && norm in PALETTES) {
    return norm as PaletteId
  }
  if (norm === 'auto') {
    for (const rawHint of [env?.auroraTheme, env?.termTheme]) {
      if (typeof rawHint === 'string') {
        const hint = rawHint.trim().toLowerCase()
        if (hint === 'light') return 'latte'
        if (hint === 'dark') return 'aurora'
      }
    }
    if (typeof colorFgBg === 'string' && colorFgBg.trim()) {
      const parts = colorFgBg
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
      const last = parts[parts.length - 1]
      if (last !== undefined && /^\d+$/.test(last)) {
        const bg = Number(last)
        if (Number.isInteger(bg) && isLightBgCode(bg)) {
          return 'latte'
        }
      }
    }
  }
  return 'aurora'
}

function getAnimThemeEnv(anim: AnimState): AutoThemeEnv {
  return { auroraTheme: anim.auroraTheme, termTheme: anim.termTheme }
}

function getActivePalette(
  pref: PalettePref | undefined,
  colorFgBg?: string,
  env?: AutoThemeEnv,
): ThemePalette {
  return PALETTES[resolvePaletteId(pref, colorFgBg, env)]
}

export function formatOsc94Progress(active: boolean, percent: number | null): string {
  if (!active || percent === null || !Number.isFinite(percent)) {
    return '\x1b]9;4;0\x07'
  }
  const pct = Math.max(0, Math.min(100, Math.round(percent)))
  const state = pct >= 80 ? 2 : 1
  return `\x1b]9;4;${state};${pct}\x07`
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
// Vol.2 Bars (0xEA80..0xEBB3)
const EYE_BASE = 0xea80
const EYE_EMPTY = 0xea90
const FIBER_BASE = 0xeaa0
const FIBER_EMPTY = 0xeab0
const TAPE_BASE = 0xeac0
const TAPE_EMPTY = 0xead0
const POLYMER_ON_BASE = 0xeae0
const POLYMER_OFF_BASE = 0xeaf0
const AXON_ON_BASE = 0xeb00
const AXON_OFF_BASE = 0xeb10
const CHIRP_BASE = 0xeb20
const CHIRP_EMPTY = 0xeb38
const VORTEX_BASE = 0xeb40
const VORTEX_EMPTY = 0xeb50
const GEAR_BASE = 0xeb60
const GEAR_EMPTY = 0xeb70
const FEYNMAN_BASE = 0xeb80
const FEYNMAN_TIP = 0xeb90
const FEYNMAN_EMPTY = 0xeb91
const WARP_BASE = 0xeba0
const WARP_EMPTY_BASE = 0xebb0
// Vol.2 Badges & TPS Meters (0xEBC0..0xEC8F)
const HELIX_BASE = 0xebc0
const PRISM_L_BASE = 0xebd0
const PRISM_R_BASE = 0xebe0
const PULSAR_L_BASE = 0xebf0
const PULSAR_R_BASE = 0xec00
const PENDULUM_L_BASE = 0xec10
const PENDULUM_R_BASE = 0xec20
const MAGNET_BASE = 0xec30
const CRYSTAL_BASE = 0xec40
const OSC_BASE = 0xec50
const GAUGE_L_BASE = 0xec60
const GAUGE_R_BASE = 0xec70
const BINARY_BASE = 0xec80

// Dual-bank 8-BIT Pixel PUA bank (U+EC90..U+EF59, 714 glyphs, zero Nerd Font overlap)
const PIXEL_RANGE_TABLE: readonly (readonly [number, number, number])[] = [
  [0xe900, 0xe90f, 0xec90],
  [0xe920, 0xe92f, 0xeca0],
  [0xe940, 0xe950, 0xecb0],
  [0xe960, 0xe970, 0xecc1],
  [0xe980, 0xe99f, 0xecd2],
  [0xe9a0, 0xe9a3, 0xecf2],
  [0xe9a8, 0xe9af, 0xecf6],
  [0xe9b0, 0xe9cf, 0xecfe],
  [0xe9d0, 0xe9ef, 0xed1e],
  [0xe9f0, 0xe9f7, 0xed3e],
  [0xea00, 0xea0f, 0xed46],
  [0xea10, 0xea1f, 0xed56],
  [0xea20, 0xea3f, 0xed66],
  [0xea50, 0xea6f, 0xed86],
  [0xea70, 0xea7f, 0xeda6],
  [0xea80, 0xea90, 0xedb6],
  [0xeaa0, 0xeab0, 0xedc7],
  [0xeac0, 0xead0, 0xedd8],
  [0xeae0, 0xeaff, 0xede9],
  [0xeb00, 0xeb1f, 0xee09],
  [0xeb20, 0xeb38, 0xee29],
  [0xeb40, 0xeb50, 0xee42],
  [0xeb60, 0xeb70, 0xee53],
  [0xeb80, 0xeb91, 0xee64],
  [0xeba0, 0xebb3, 0xee76],
  [0xebc0, 0xebcf, 0xee8a],
  [0xebd0, 0xebef, 0xee9a],
  [0xebf0, 0xec0f, 0xeeba],
  [0xec10, 0xec2f, 0xeeda],
  [0xec30, 0xec3f, 0xeefa],
  [0xec40, 0xec4f, 0xef0a],
  [0xec50, 0xec5f, 0xef1a],
  [0xec60, 0xec7f, 0xef2a],
  [0xec80, 0xec8f, 0xef4a],
]

export function mapGlyphCp(cp: number, pixel: boolean): number {
  if (!pixel) return cp
  let lo = 0
  let hi = PIXEL_RANGE_TABLE.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    const r = PIXEL_RANGE_TABLE[mid]!
    if (cp < r[0]) hi = mid - 1
    else if (cp > r[1]) lo = mid + 1
    else return r[2] + (cp - r[0])
  }
  return cp
}

function glyphFromCp(pixel: boolean, ...cps: number[]): string {
  return pixel
    ? String.fromCodePoint(...cps.map((c) => mapGlyphCp(c, true)))
    : String.fromCodePoint(...cps)
}

const ANIM_PHASES_16 = 16
const ANIM_PHASES_8 = 8
const ECG_WIDTH = 4
const SEP_TEXT = ' • '

const BAR_ORDER: readonly BarStyle[] = [
  'pcb',
  'dna',
  'ecg',
  'quantum',
  'solenoid',
  'vernier',
  'eye',
  'fiber',
  'tape',
  'polymer',
  'axon',
  'chirp',
  'vortex',
  'gears',
  'feynman',
  'warp',
]
const BADGE_ORDER: readonly BadgeStyle[] = [
  'atom',
  'planet',
  'cradle',
  'radar',
  'benzene',
  'isotope',
  'helix',
  'prism',
  'pulsar',
  'pendulum',
  'magnet',
  'crystal',
  'off',
]
const BADGE_POS_ORDER: readonly BadgePos[] = ['mid', 'left', 'right', 'footer']
const TPS_METER_ORDER: readonly TpsMeterStyle[] = [
  'ecg',
  'fft',
  'gyro',
  'cradle',
  'osc',
  'gauge',
  'binary',
  'off',
]

const BAR_LABELS: Record<BarStyle, string> = {
  pcb: 'PCB 示波电路板',
  dna: 'DNA 双螺旋',
  ecg: '心电监护 ECG',
  quantum: '量子干涉波包',
  solenoid: '粒子对撞电磁线圈',
  vernier: '实验室游标刻度尺',
  eye: '高速差分眼图',
  fiber: '光纤全反射波导',
  tape: '图灵穿孔纸带',
  polymer: '共轭苯环碳链',
  axon: '神经元髓鞘传导',
  chirp: 'LIGO 引力波啁啾',
  vortex: '卡门涡街',
  gears: '透明咬合齿轮链',
  feynman: '费曼粒子传播子',
  warp: '曲速星轨',
}

const BADGE_LABELS: Record<BadgeStyle, string> = {
  atom: '卢瑟福原子核',
  planet: '黑洞吸积盘',
  cradle: '牛顿摆',
  radar: '实验室雷达',
  benzene: '苯环共轭 π 键',
  isotope: '同位素三叶',
  helix: '竖版迷你 DNA',
  prism: '牛顿三棱镜色散',
  pulsar: '灯塔脉冲星',
  pendulum: '混沌双摆',
  magnet: '磁场双极子',
  crystal: '3D 旋转晶格',
  off: '关闭',
}

const TPS_METER_LABELS: Record<TpsMeterStyle, string> = {
  ecg: '迷你心电示波器',
  fft: '8 通道科研频谱',
  gyro: '离心机转子',
  cradle: '牛顿摆节拍',
  osc: '李萨如示波驻波',
  gauge: '模拟指针转速表',
  binary: '矩阵 LED 流水灯',
  off: '关闭',
}

const BADGE_POS_LABELS: Record<BadgePos, string> = {
  mid: '强度与供应商之间',
  left: '模型名左侧',
  right: 'Token 计数左侧',
  footer: '底部会话模式栏',
}

const CYCLE_TRIGGER_PCT = 95
const CYCLE_RESET_PCT = 80

type PresetKit = {
  readonly id: string
  readonly name: string
  readonly desc: string
  readonly prefs: Omit<StyleFields, 'palette' | 'telemetry' | 'taskbar' | 'barMode'>
}

const PRESET_KITS: readonly PresetKit[] = [
  {
    id: 'lab',
    name: '经典极光实验室',
    desc: 'PCB 示波电路板 + 卢瑟福原子核 + 心电示波',
    prefs: { bar: 'pcb', badge: 'atom', badgePos: 'mid', tpsMeter: 'ecg', pixel: false, lowRed: true, cycle: false, doppler: false, phaseShift: false },
  },
  {
    id: 'cyber',
    name: '星际高能红移',
    desc: 'LIGO 引力波啁啾 + 灯塔脉冲星 + 模拟转速表 + 多普勒红移',
    prefs: { bar: 'chirp', badge: 'pulsar', badgePos: 'mid', tpsMeter: 'gauge', pixel: false, lowRed: true, cycle: false, doppler: true, phaseShift: false },
  },
  {
    id: 'swiss',
    name: '瑞士精密机械',
    desc: '透明咬合齿轮链 + 3D 旋转晶格 + 模拟转速表',
    prefs: { bar: 'gears', badge: 'crystal', badgePos: 'mid', tpsMeter: 'gauge', pixel: false, lowRed: true, cycle: false, doppler: false, phaseShift: false },
  },
  {
    id: 'bio',
    name: '分子生化双绝',
    desc: '共轭苯环碳链 + 竖版迷你 DNA + 心电示波',
    prefs: { bar: 'polymer', badge: 'helix', badgePos: 'mid', tpsMeter: 'ecg', pixel: false, lowRed: true, cycle: false, doppler: false, phaseShift: false },
  },
  {
    id: 'retro',
    name: '阿波罗复古像素',
    desc: '图灵穿孔纸带 + 圆盘雷达 + 矩阵 LED（自带 8-BIT 像素画风）',
    prefs: { bar: 'tape', badge: 'radar', badgePos: 'mid', tpsMeter: 'binary', pixel: true, lowRed: true, cycle: false, doppler: false, phaseShift: false },
  },
  {
    id: 'morph',
    name: '全自动物理相变',
    desc: '0% 曲速 → 40% 眼图 → 75%+ 引力波 + 牛顿三棱镜 + 红移',
    prefs: { bar: 'warp', badge: 'prism', badgePos: 'mid', tpsMeter: 'gauge', pixel: false, lowRed: true, cycle: false, doppler: true, phaseShift: true },
  },
  {
    id: 'zen',
    name: '极简游标专注',
    desc: '实验室游标刻度尺 + 纯净数字，低干扰长文编码',
    prefs: { bar: 'vernier', badge: 'off', badgePos: 'mid', tpsMeter: 'off', pixel: false, lowRed: true, cycle: false, doppler: false, phaseShift: false },
  },
]

const PRESET_IDS: readonly string[] = PRESET_KITS.map((k) => k.id)

function findPresetKit(raw: string): PresetKit | null {
  const key = resolveUniqueBarPrefix(raw, PRESET_IDS) ?? raw
  return PRESET_KITS.find((k) => k.id === key) ?? null
}

function randomizePrefs(prefs: ThemePrefs, seed: number): void {
  const s = Math.abs(Math.floor(seed)) + 1
  const otherBars = BAR_ORDER.filter((b) => b !== prefs.bar)
  const visBadges = BADGE_ORDER.filter((b) => b !== 'off')
  const visMeters = TPS_METER_ORDER.filter((m) => m !== 'off')
  prefs.bar = otherBars[(s * 2654435761) % otherBars.length] ?? BAR_ORDER[0]!
  prefs.badge = visBadges[((s >>> 3) * 2246822519 + 7) % visBadges.length] ?? 'atom'
  prefs.tpsMeter = visMeters[((s >>> 5) * 3266489917 + 13) % visMeters.length] ?? 'ecg'
  prefs.phaseShift = false
}

export function createDefaultPrefs(): ThemePrefs {
  return {
    bar: 'pcb',
    barMode: 'drain',
    badge: 'atom',
    badgePos: 'mid',
    tpsMeter: 'ecg',
    pixel: false,
    lowRed: true,
    cycle: false,
    doppler: false,
    phaseShift: false,
    palette: 'aurora',
    telemetry: true,
    taskbar: false,
    saved: {},
  }
}

function extractStyleFields(prefs: ThemePrefsLike): StyleFields {
  return {
    bar: prefs.bar,
    barMode: prefs.barMode ?? 'drain',
    badge: prefs.badge,
    badgePos: prefs.badgePos,
    tpsMeter: prefs.tpsMeter,
    pixel: prefs.pixel,
    lowRed: prefs.lowRed,
    cycle: prefs.cycle,
    doppler: prefs.doppler,
    phaseShift: prefs.phaseShift,
    palette: normalizePalettePref(prefs.palette) ?? 'aurora',
    telemetry: prefs.telemetry ?? true,
    taskbar: prefs.taskbar ?? false,
  }
}

function clonePrefs(prefs: ThemePrefs): ThemePrefs {
  const savedCopy: Record<string, SavedSlot> = {}
  for (const [k, v] of Object.entries(prefs.saved)) {
    savedCopy[k] = { ...v }
  }
  return { ...extractStyleFields(prefs), saved: savedCopy }
}

const POS_TO_SHORT: Record<BadgePos, string> = {
  left: 'l',
  mid: 'm',
  right: 'r',
  footer: 'f',
}

const SHORT_TO_POS: Record<string, BadgePos> = {
  l: 'left',
  m: 'mid',
  r: 'right',
  f: 'footer',
}

export function encodeRecipeCode(prefs: ThemePrefsLike): string {
  const mode = prefs.pixel ? 'P' : 'V'
  const badgeSeg =
    prefs.badge === 'off' ? 'off' : `${prefs.badge}-${POS_TO_SHORT[prefs.badgePos]}`
  const flags =
    (prefs.lowRed ? 'r' : '') +
    (prefs.doppler ? 'd' : '') +
    (prefs.phaseShift ? 'p' : '') +
    (prefs.cycle ? 'c' : '') +
    ((prefs.barMode ?? 'drain') === 'used' ? 'u' : '')
  const flagsSeg = flags ? `/${flags}` : '/-'
  const pal = normalizePalettePref(prefs.palette) ?? 'aurora'
  const palSuffix = pal !== 'aurora' ? `@${pal}` : ''
  return `${mode}:${prefs.bar}/${badgeSeg}/${prefs.tpsMeter}${flagsSeg}${palSuffix}`
}

export function decodeRecipeCode(raw: string): Partial<StyleFields> | null {
  const trimmed = raw.trim()
  const m = trimmed.match(/^([vp]):([^@\s]+?)(?:@([a-z]+))?$/i)
  if (!m) return null
  const mode = m[1]!.toUpperCase()
  const body = m[2]!.toLowerCase()
  const palRaw = m[3]?.toLowerCase()
  const palette: PalettePref | null = palRaw ? normalizePalettePref(palRaw) : 'aurora'
  if (!palette) return null

  const parts = body.split('/')
  if (parts.length < 3 || parts.length > 4) return null
  const [barRaw, badgeRaw, tpsRaw, flagsRaw] = parts
  if (!barRaw || !(BAR_ORDER as readonly string[]).includes(barRaw)) return null
  if (!tpsRaw || !(TPS_METER_ORDER as readonly string[]).includes(tpsRaw)) return null

  let badge: BadgeStyle
  let badgePos: BadgePos | undefined
  if (badgeRaw === 'off') {
    badge = 'off'
  } else {
    const bm = badgeRaw?.match(/^([a-z]+)(?:-([lmrf]))?$/)
    if (!bm || !(BADGE_ORDER as readonly string[]).includes(bm[1]!)) return null
    badge = bm[1] as BadgeStyle
    if (bm[2]) {
      badgePos = SHORT_TO_POS[bm[2]]
    }
  }

  let lowRed = false
  let doppler = false
  let phaseShift = false
  let cycle = false
  let barMode: BarMode = 'drain'
  if (flagsRaw !== undefined && flagsRaw !== '' && flagsRaw !== '-') {
    if (!/^[rdpcu]+$/.test(flagsRaw)) return null
    lowRed = flagsRaw.includes('r')
    doppler = flagsRaw.includes('d')
    phaseShift = flagsRaw.includes('p')
    cycle = flagsRaw.includes('c')
    barMode = flagsRaw.includes('u') ? 'used' : 'drain'
  }

  const result: Partial<StyleFields> = {
    pixel: mode === 'P',
    bar: barRaw as BarStyle,
    barMode,
    badge,
    tpsMeter: tpsRaw as TpsMeterStyle,
    lowRed,
    doppler,
    phaseShift,
    cycle,
    palette,
  }
  if (badgePos !== undefined) {
    result.badgePos = badgePos
  }
  return result
}

const SLOT_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,23}$/i

function parseStyleFieldsPartial(raw: unknown): Partial<StyleFields> {
  const out: Partial<StyleFields> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  const obj = raw as Record<string, unknown>
  if (typeof obj.bar === 'string' && (BAR_ORDER as readonly string[]).includes(obj.bar)) {
    out.bar = obj.bar as BarStyle
  }
  if (typeof obj.barMode === 'string' && (BAR_MODE_ORDER as readonly string[]).includes(obj.barMode)) {
    out.barMode = obj.barMode as BarMode
  }
  if (typeof obj.badge === 'string' && (BADGE_ORDER as readonly string[]).includes(obj.badge)) {
    out.badge = obj.badge as BadgeStyle
  }
  if (typeof obj.badgePos === 'string' && (BADGE_POS_ORDER as readonly string[]).includes(obj.badgePos)) {
    out.badgePos = obj.badgePos as BadgePos
  }
  if (typeof obj.tpsMeter === 'string' && (TPS_METER_ORDER as readonly string[]).includes(obj.tpsMeter)) {
    out.tpsMeter = obj.tpsMeter as TpsMeterStyle
  }
  const normPalette = normalizePalettePref(obj.palette)
  if (normPalette) {
    out.palette = normPalette
  }
  if (typeof obj.pixel === 'boolean') out.pixel = obj.pixel
  if (typeof obj.lowRed === 'boolean') out.lowRed = obj.lowRed
  if (typeof obj.cycle === 'boolean') out.cycle = obj.cycle
  if (typeof obj.doppler === 'boolean') out.doppler = obj.doppler
  if (typeof obj.phaseShift === 'boolean') out.phaseShift = obj.phaseShift
  if (typeof obj.telemetry === 'boolean') out.telemetry = obj.telemetry
  if (typeof obj.taskbar === 'boolean') out.taskbar = obj.taskbar
  return out
}

export function parseProjectOverride(raw: unknown): Partial<StyleFields> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>
  const out: Partial<StyleFields> = {}
  if (typeof obj.preset === 'string') {
    const kit = PRESET_KITS.find((k) => k.id === obj.preset)
    if (kit) {
      Object.assign(out, kit.prefs)
    }
  }
  Object.assign(out, parseStyleFieldsPartial(obj))
  return Object.keys(out).length > 0 ? out : null
}

function resolveEffectivePrefs(
  prefs: ThemePrefs,
  override: Partial<StyleFields> | null,
): ThemePrefs {
  if (!override) return prefs
  return { ...prefs, ...override }
}

function applyPartialPrefs(target: ThemePrefs, raw: unknown): void {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
  const obj = raw as Record<string, unknown>
  Object.assign(target, parseStyleFieldsPartial(obj))
  if (obj.saved && typeof obj.saved === 'object' && !Array.isArray(obj.saved)) {
    const nextSaved: Record<string, SavedSlot> = {}
    for (const [rawKey, rawVal] of Object.entries(obj.saved as Record<string, unknown>)) {
      const slotName = rawKey.trim().toLowerCase()
      if (!SLOT_NAME_RE.test(slotName)) continue
      if (!rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) continue
      const slot: SavedSlot = {
        ...extractStyleFields(createDefaultPrefs()),
        ...parseStyleFieldsPartial(rawVal),
      }
      nextSaved[slotName] = slot
    }
    target.saved = nextSaved
  }
}

const BOOL_SWITCH_CMDS = new Set([
  'red',
  'danger',
  'cycle',
  'doppler',
  'phase',
  'pixel',
  '8bit',
  'telemetry',
  'taskbar',
])

export function completeBarSuggestions(
  draftText: string,
  _cursor: number,
  token: string,
  start: number,
  prefs: ThemePrefsLike,
): PromptAutocompleteSuggestion[] {
  const beforeToken = draftText.slice(0, start)
  const headMatch = beforeToken.match(/^\s*\/bar\s+(.*)$/i)
  if (!headMatch) return []

  const priorArgs = headMatch[1]!.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const prefix = token.toLowerCase()
  const candidates: PromptAutocompleteSuggestion[] = []
  const pal = prefs.palette ?? 'aurora'
  const barMode: BarMode = prefs.barMode ?? 'drain'
  const telemetry = prefs.telemetry ?? true
  const taskbar = prefs.taskbar ?? false
  const savedMap = prefs.saved ?? {}

  const pushOpt = (text: string, description: string): void => {
    candidates.push({ text, label: text, description })
  }

  const pushComboClauses = (): void => {
    pushOpt('color', `Color palette (${pal})`)
    pushOpt('context', `Context bar mode (${barMode})`)
    pushOpt('fill', `Bar direction: drain / used (${barMode})`)
    pushOpt('badge', `Badge & position (${prefs.badge}/${prefs.badgePos})`)
    pushOpt('tps', `TPS meter (${prefs.tpsMeter})`)
    pushOpt('palette', `Color palette (${pal})`)
    pushOpt('red', `Low-context red alert (${prefs.lowRed ? 'on' : 'off'})`)
    pushOpt('doppler', `Doppler redshift (${prefs.doppler ? 'on' : 'off'})`)
    pushOpt('phase', `Phase-shift morph (${prefs.phaseShift ? 'on' : 'off'})`)
    pushOpt('cycle', `Auto-cycle style at 95% (${prefs.cycle ? 'on' : 'off'})`)
    pushOpt('pixel', `8-BIT pixel style${prefs.pixel ? ' ✓' : ''}`)
    pushOpt('vector', `Vector style${!prefs.pixel ? ' ✓' : ''}`)
    pushOpt('telemetry', `Micro-telemetry (${telemetry ? 'on' : 'off'})`)
    pushOpt('taskbar', `Taskbar progress ring (${taskbar ? 'on' : 'off'})`)
    pushOpt('pos', `Badge position (${prefs.badgePos})`)
  }

  if (priorArgs.length === 0) {
    // Clean, concise top-level command suite (matches Claude Code built-in commands)
    pushOpt('color', `Choose color palette (${pal})`)
    pushOpt('context', `Choose context bar mode (${barMode})`)
    pushOpt('preset', 'Choose a curated preset kit')
    pushOpt('badge', `Choose statusline badge (${prefs.badge})`)
    pushOpt('tps', `Choose TPS speed meter (${prefs.tpsMeter})`)
    pushOpt('demo', 'Run live 0→99% & TPS showcase')
    pushOpt('pixel', `Switch to 8-BIT pixel style${prefs.pixel ? ' ✓' : ''}`)
    pushOpt('vector', `Switch to vector style${!prefs.pixel ? ' ✓' : ''}`)
    pushOpt('opts', 'Configure badge position & switches')
    pushOpt('doctor', 'Check font & config health')
    pushOpt('reset', 'Reset statusline to defaults')

    // Direct style/badge/flag shortcuts appear once the user starts typing a prefix
    if (prefix.length > 0) {
      for (const style of BAR_ORDER) {
        pushOpt(style, `Bar · ${BAR_LABELS[style]}${prefs.bar === style ? ' ✓' : ''}`)
      }
      pushOpt('fill', `Bar direction: drain / used (${barMode})`)
      pushOpt('drain', `Drain remaining energy bar${barMode === 'drain' ? ' ✓' : ''}`)
      pushOpt('used', `Forward used-progress bar${barMode === 'used' ? ' ✓' : ''}`)
      pushOpt('palette', `Choose color palette (${pal})`)
      pushOpt('save', 'Save current setup to a slot')
      pushOpt('use', `Load a saved slot (${Object.keys(savedMap).length})`)
      pushOpt('code', 'Show shareable recipe code')
      pushOpt('random', 'Randomize bar, badge & meter')
      pushOpt('next', 'Cycle to next bar style')
      pushOpt('cycle', `Auto-cycle style at 95% (${prefs.cycle ? 'on' : 'off'})`)
      pushOpt('red', `Low-context red alert (${prefs.lowRed ? 'on' : 'off'})`)
      pushOpt('doppler', `Doppler redshift (${prefs.doppler ? 'on' : 'off'})`)
      pushOpt('phase', `Phase-shift morph (${prefs.phaseShift ? 'on' : 'off'})`)
      pushOpt('telemetry', `Micro-telemetry (${telemetry ? 'on' : 'off'})`)
      pushOpt('taskbar', `Taskbar progress ring (${taskbar ? 'on' : 'off'})`)
      pushOpt('status', 'Show current statusline config')
      for (const b of BADGE_ORDER) {
        if (b === 'off') continue
        pushOpt(b, `Badge · ${BADGE_LABELS[b]}${prefs.badge === b ? ' ✓' : ''}`)
      }
    }
  } else {
    const last = priorArgs[priorArgs.length - 1]!
    const prev = priorArgs.length >= 2 ? priorArgs[priorArgs.length - 2]! : null

    if (last === 'fill' || last === 'barmode' || last === 'context' || last === 'ctx') {
      pushOpt('drain', `Drain remaining energy bar${barMode === 'drain' ? ' ✓' : ''}`)
      pushOpt('used', `Forward used-progress bar${barMode === 'used' ? ' ✓' : ''}`)
      if (last === 'context' || last === 'ctx') {
        pushOpt('doppler', `Doppler redshift (${prefs.doppler ? 'on' : 'off'})`)
        pushOpt('phase', `Phase-shift morph (${prefs.phaseShift ? 'on' : 'off'})`)
      }
    } else if (last === 'badge') {
      for (const b of BADGE_ORDER) {
        pushOpt(b, `Badge · ${BADGE_LABELS[b]}${prefs.badge === b ? ' ✓' : ''}`)
      }
      for (const pos of BADGE_POS_ORDER) {
        pushOpt(pos, `Position · ${BADGE_POS_LABELS[pos]}${prefs.badgePos === pos ? ' ✓' : ''}`)
      }
    } else if (prev === 'badge' && (BADGE_ORDER as readonly string[]).includes(last)) {
      for (const pos of BADGE_POS_ORDER) {
        pushOpt(pos, `Position · ${BADGE_POS_LABELS[pos]}${prefs.badgePos === pos ? ' ✓' : ''}`)
      }
      pushComboClauses()
    } else if (prev === 'badge' && (BADGE_POS_ORDER as readonly string[]).includes(last)) {
      for (const b of BADGE_ORDER) {
        pushOpt(b, `Badge · ${BADGE_LABELS[b]}${prefs.badge === b ? ' ✓' : ''}`)
      }
      pushComboClauses()
    } else if (last === 'pos') {
      for (const pos of BADGE_POS_ORDER) {
        pushOpt(pos, `Position · ${BADGE_POS_LABELS[pos]}${prefs.badgePos === pos ? ' ✓' : ''}`)
      }
    } else if (last === 'tps') {
      for (const m of TPS_METER_ORDER) {
        pushOpt(m, `TPS · ${TPS_METER_LABELS[m]}${prefs.tpsMeter === m ? ' ✓' : ''}`)
      }
    } else if (last === 'palette' || last === 'color') {
      for (const p of PALETTE_PREF_ORDER) {
        pushOpt(p, `${PALETTE_LABELS[p]}${pal === p ? ' ✓' : ''}`)
      }
    } else if (last === 'preset' || last === 'theme') {
      for (const kit of PRESET_KITS) {
        pushOpt(kit.id, `${kit.name} · ${kit.desc}`)
      }
    } else if (last === 'use' || last === 'load') {
      for (const [name, slot] of Object.entries(savedMap)) {
        pushOpt(name, `Slot · ${encodeRecipeCode(slot)}`)
      }
    } else if (BOOL_SWITCH_CMDS.has(last)) {
      const curOn =
        last === 'red' || last === 'danger'
          ? prefs.lowRed
          : last === 'cycle'
            ? prefs.cycle
            : last === 'doppler'
              ? prefs.doppler
              : last === 'phase'
                ? prefs.phaseShift
                : last === 'pixel' || last === '8bit'
                  ? prefs.pixel
                  : last === 'telemetry'
                    ? telemetry
                    : taskbar
      pushOpt('on', `Enable${curOn ? ' ✓' : ''}`)
      pushOpt('off', `Disable${!curOn ? ' ✓' : ''}`)
    } else if (priorArgs.length === 1 && (BADGE_ORDER as readonly string[]).includes(last)) {
      for (const pos of BADGE_POS_ORDER) {
        pushOpt(pos, `Position · ${BADGE_POS_LABELS[pos]}${prefs.badgePos === pos ? ' ✓' : ''}`)
      }
      pushComboClauses()
    } else if (last !== 'save') {
      pushComboClauses()
    }
  }

  const startsWithMatches: PromptAutocompleteSuggestion[] = []
  const includesMatches: PromptAutocompleteSuggestion[] = []
  for (const item of candidates) {
    const low = item.text.toLowerCase()
    if (low === prefix) {
      startsWithMatches.unshift(item)
    } else if (low.startsWith(prefix)) {
      startsWithMatches.push(item)
    } else if (prefix.length > 0 && low.includes(prefix)) {
      includesMatches.push(item)
    }
  }
  return [...startsWithMatches, ...includesMatches]
}

export function resolveUniqueBarPrefix(
  token: string,
  candidates: readonly string[],
): string | null {
  const low = token.toLowerCase()
  if (!low) return null
  if (candidates.includes(low)) return low
  const hits = candidates.filter((c) => c.startsWith(low))
  return hits.length === 1 ? hits[0]! : null
}

function advanceBarStyle(prefs: ThemePrefs): BarStyle {
  const idx = BAR_ORDER.indexOf(prefs.bar)
  const nextBar = BAR_ORDER[(idx + 1) % BAR_ORDER.length]!
  prefs.bar = nextBar
  return nextBar
}

function triggerCycleAdvance($: EngineInterface, prefs: ThemePrefs, anim: AnimState): void {
  if (!prefs.cycle) return
  advanceBarStyle(prefs)
  if (anim.projectOverride) {
    delete anim.projectOverride.bar
  }
  void savePrefs($, prefs, anim)
  $.ui.invalidate('ui.render')
}
const TICK_MS = 100
const AGENT_SYNC_ACTIVE_TICKS = 10
const AGENT_SYNC_IDLE_TICKS = 30
const PREFS_SYNC_TICKS = 30
const IDLE_REDRAW_STRIDE = 4
const CACHE_WARN_MS = 240_000
const CACHE_COLD_MS = 300_000
const STALL_WAIT_MS = 25_000
const MIN_LIVE_ELAPSED_SEC = 0.25
const WINDOW_MS = 3000
const WINDOW_BUCKETS = WINDOW_MS / TICK_MS
const TAIL_STEPS_LIMIT = 48
const SETTLED_STEPS_LIMIT = 256
const MAIN_SOURCE_ID = '__main__'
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
    idleSinceStopMs: null,
    bucketTicks,
    bucketTokens: new Float64Array(WINDOW_BUCKETS),
    windowStartMs: null,
    liveTps: null,
    calibration: 1.0,

    lastSettledTps: null,
    settledSteps: [],
    inProcMergedIntervals: [],
    inProcOutTokens: 0,
    inProcTailSteps: [],
    diskBaseline: null,
    baselineLoadedSig: null,
    baselineAttemptedSig: null,

    settledSignature: null,
    pendingMainTokens: 0,
    subagentTracks: new Map(),
    runningAgentCount: 0,
    hasRunningAgents: false,
    hasSubagentSettled: false,

    startedFresh: false,
    lastSignature: null,
  }
}

function resetLiveState(live: LiveState): void {
  live.sessionGeneration += 1
  live.activeSteps.clear()
  live.nowMs = 0
  live.idleSinceStopMs = null
  clearWindow(live)
  live.lastSettledTps = null
  live.settledSteps = []
  live.inProcMergedIntervals = []
  live.inProcOutTokens = 0
  live.inProcTailSteps = []
  live.diskBaseline = null
  live.baselineLoadedSig = null
  live.baselineAttemptedSig = null
  live.settledSignature = null
  live.pendingMainTokens = 0
  live.subagentTracks.clear()
  live.runningAgentCount = 0
  live.hasRunningAgents = false
  live.hasSubagentSettled = false
  live.startedFresh = false
  live.lastSignature = null
}

export function mergeIntervals(intervals: readonly TimeInterval[]): TimeInterval[] {
  const valid: TimeInterval[] = []
  for (const iv of intervals) {
    if (Number.isFinite(iv.start) && Number.isFinite(iv.end) && iv.end > iv.start) {
      valid.push({ start: iv.start, end: iv.end })
    }
  }
  if (valid.length === 0) return []
  valid.sort((a, b) => a.start - b.start)
  const merged: TimeInterval[] = [{ start: valid[0]!.start, end: valid[0]!.end }]
  for (let i = 1; i < valid.length; i += 1) {
    const cur = valid[i]!
    const last = merged[merged.length - 1]!
    if (cur.start <= last.end) {
      if (cur.end > last.end) last.end = cur.end
    } else {
      merged.push({ start: cur.start, end: cur.end })
    }
  }
  return merged
}

export function intervalsDurationMs(intervals: readonly TimeInterval[]): number {
  let sum = 0
  for (const iv of intervals) {
    if (iv.end > iv.start) sum += iv.end - iv.start
  }
  return sum
}

export function computeOverlapLastTps(steps: readonly StepSample[]): number | null {
  let latest: StepSample | null = null
  for (const s of steps) {
    if (s.endMs <= s.startMs || s.outTokens <= 0) continue
    if (!latest || s.endMs >= latest.endMs) {
      latest = s
    }
  }
  if (!latest) return null
  const ws = latest.startMs
  const we = latest.endMs
  const wdSec = (we - ws) / 1000
  if (wdSec <= 0) return null

  let tokInWindow = 0
  for (const s of steps) {
    const dur = s.endMs - s.startMs
    if (dur <= 0 || s.outTokens <= 0) continue
    const ov = Math.min(s.endMs, we) - Math.max(s.startMs, ws)
    if (ov > 0) {
      tokInWindow += s.outTokens * (ov / dur)
    }
  }
  return tokInWindow > 0 ? tokInWindow / wdSec : null
}

function isStepAbsorbed(
  step: SettledStep,
  watermarks: Record<string, readonly [number, number]>,
): boolean {
  const wm = watermarks[step.sourceId]
  if (!wm) return false
  const [diskLastStartMs, diskLastEndMs] = wm
  const midMs = (step.startMs + step.endMs) * 0.5
  return diskLastEndMs >= midMs && diskLastStartMs >= step.startMs - 500
}

function normalizePathKey(p: string): string {
  const fwd = p.replace(/\\/g, '/')
  return /^[A-Za-z]:\//.test(fwd) ? fwd.toLowerCase() : fwd
}

function resolveCachePath(transcriptPath: string, pluginRoot: string | undefined): string | null {
  const m = transcriptPath.match(/^(.*)[\\/]+projects[\\/][^\\/]+[\\/][^\\/]+$/)
  if (m && m[1]) {
    return `${m[1]}/statusline-token-cache.json`
  }
  if (pluginRoot) {
    const pm = pluginRoot.match(/^(.*)[\\/]+plugins[\\/].*$/)
    if (pm && pm[1]) {
      return `${pm[1]}/statusline-token-cache.json`
    }
  }
  return null
}

function parseDiskBaseline(entry: unknown): DiskBaseline | null {
  if (!entry || typeof entry !== 'object') return null
  const obj = entry as Record<string, unknown>
  if (obj.version !== 4) return null

  const tokens = typeof obj.tokens === 'number' && Number.isFinite(obj.tokens) ? obj.tokens : 0
  const totalOut =
    typeof obj.total_out === 'number' && Number.isFinite(obj.total_out) ? obj.total_out : 0
  const activeWallMs =
    typeof obj.active_wall_ms === 'number' && Number.isFinite(obj.active_wall_ms)
      ? obj.active_wall_ms
      : 0
  const lastTps =
    typeof obj.last_tps === 'number' && Number.isFinite(obj.last_tps) && obj.last_tps > 0
      ? obj.last_tps
      : null
  const avgTps =
    typeof obj.avg_tps === 'number' && Number.isFinite(obj.avg_tps) && obj.avg_tps > 0
      ? obj.avg_tps
      : null

  const sourceTokens: Record<string, number> = {}
  if (obj.source_tokens && typeof obj.source_tokens === 'object') {
    for (const [k, v] of Object.entries(obj.source_tokens as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        sourceTokens[k] = v
      }
    }
  }

  const sourceWatermarks: Record<string, readonly [number, number]> = {}
  if (obj.source_watermarks && typeof obj.source_watermarks === 'object') {
    for (const [k, v] of Object.entries(obj.source_watermarks as Record<string, unknown>)) {
      if (
        Array.isArray(v) &&
        v.length >= 2 &&
        typeof v[0] === 'number' &&
        typeof v[1] === 'number' &&
        Number.isFinite(v[0]) &&
        Number.isFinite(v[1])
      ) {
        sourceWatermarks[k] = [v[0], v[1]]
      }
    }
  }

  const mergedTail: TimeInterval[] = []
  if (Array.isArray(obj.merged_tail)) {
    for (const iv of obj.merged_tail) {
      if (
        Array.isArray(iv) &&
        iv.length >= 2 &&
        typeof iv[0] === 'number' &&
        typeof iv[1] === 'number' &&
        iv[1] > iv[0]
      ) {
        mergedTail.push({ start: iv[0], end: iv[1] })
      }
    }
  }

  const tailSteps: StepSample[] = []
  if (Array.isArray(obj.tail_steps)) {
    for (const st of obj.tail_steps) {
      if (
        Array.isArray(st) &&
        st.length >= 3 &&
        typeof st[0] === 'number' &&
        typeof st[1] === 'number' &&
        typeof st[2] === 'number' &&
        st[1] > st[0] &&
        st[2] > 0
      ) {
        tailSteps.push({ startMs: st[0], endMs: st[1], outTokens: st[2] })
      }
    }
  }

  let lastSnapshot: DiskSnapshot | null = null
  if (obj.last_snapshot && typeof obj.last_snapshot === 'object' && !Array.isArray(obj.last_snapshot)) {
    const snap = obj.last_snapshot as Record<string, unknown>
    const modelHead = typeof snap.model_head === 'string' ? snap.model_head.trim() : ''
    const effort = typeof snap.effort === 'string' ? snap.effort.trim() : ''
    if (modelHead && effort) {
      const tsSec = typeof snap.ts === 'number' && Number.isFinite(snap.ts) ? snap.ts : 0
      lastSnapshot = {
        tsMs: tsSec > 1e11 ? tsSec : Math.round(tsSec * 1000),
        modelHead,
        provider: typeof snap.provider === 'string' && snap.provider.trim() ? snap.provider.trim() : null,
        effort,
        maxText: typeof snap.max_text === 'string' && snap.max_text.trim() ? snap.max_text.trim() : '--',
        percent:
          typeof snap.percent === 'number' && Number.isFinite(snap.percent) ? snap.percent : null,
        cachePct:
          typeof snap.cache_pct === 'number' && Number.isFinite(snap.cache_pct)
            ? snap.cache_pct
            : null,
        tokensText:
          typeof snap.tokens_text === 'string' && snap.tokens_text.trim()
            ? snap.tokens_text.trim()
            : '--',
        lastTps:
          typeof snap.last_tps === 'string' && snap.last_tps.trim() && snap.last_tps !== '--'
            ? snap.last_tps.trim()
            : null,
        avgTps:
          typeof snap.avg_tps === 'string' && snap.avg_tps.trim() && snap.avg_tps !== '--'
            ? snap.avg_tps.trim()
            : null,
      }
    }
  }

  return {
    tokens,
    totalOut,
    activeWallMs,
    lastTps,
    avgTps,
    sourceTokens,
    sourceWatermarks,
    mergedTail: mergeIntervals(mergedTail),
    tailSteps,
    lastSnapshot,
  }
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

const GRAPHEME_SEGMENTER: { segment(input: string): Iterable<{ segment: string }> } | null = (() => {
  try {
    const IntlAny = Intl as unknown as {
      Segmenter?: new (
        locales?: string,
        options?: { granularity: 'grapheme' },
      ) => { segment(input: string): Iterable<{ segment: string }> }
    }
    return typeof IntlAny?.Segmenter === 'function'
      ? new IntlAny.Segmenter(undefined, { granularity: 'grapheme' })
      : null
  } catch {
    return null
  }
})()

function splitGraphemes(text: string): string[] {
  if (!text) return []
  if (GRAPHEME_SEGMENTER) {
    const out: string[] = []
    for (const seg of GRAPHEME_SEGMENTER.segment(text)) {
      out.push(seg.segment)
    }
    return out
  }
  return Array.from(text)
}

function isZeroWidthCp(cp: number): boolean {
  return (
    cp === 0 ||
    cp === 0x200b ||
    cp === 0x200c ||
    cp === 0x200d ||
    cp === 0x2060 ||
    cp === 0xfe0e ||
    cp === 0xfe0f ||
    cp === 0xfeff ||
    (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0x1ab0 && cp <= 0x1aff) ||
    (cp >= 0x1dc0 && cp <= 0x1dff) ||
    (cp >= 0x20d0 && cp <= 0x20ff) ||
    (cp >= 0xfe20 && cp <= 0xfe2f) ||
    (cp >= 0xe0100 && cp <= 0xe01ef)
  )
}

function charWidth(ch: string): number {
  const cp = ch.codePointAt(0)
  if (cp === undefined || isZeroWidthCp(cp)) return 0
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
      (cp >= 0x1f300 && cp <= 0x1faff) ||
      (cp >= 0x20000 && cp <= 0x3fffd))
  ) {
    return 2
  }
  return 1
}

function graphemeWidth(seg: string): number {
  if (!seg) return 0
  if (seg.includes('\u200d')) return 2
  let baseCp: number | undefined
  let hasVs16 = false
  for (const ch of seg) {
    const cp = ch.codePointAt(0)
    if (cp === undefined) continue
    if (cp === 0xfe0f) {
      hasVs16 = true
      continue
    }
    if (!isZeroWidthCp(cp) && baseCp === undefined) {
      baseCp = cp
    }
  }
  if (baseCp === undefined) return 0
  const baseW = charWidth(String.fromCodePoint(baseCp))
  if (hasVs16 && baseW === 1 && baseCp >= 0x2600) return 2
  return baseW
}

export function displayWidth(text: string): number {
  let w = 0
  for (const seg of splitGraphemes(text)) w += graphemeWidth(seg)
  return w
}

export function truncateDisplay(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return ''
  if (displayWidth(text) <= maxWidth) return text
  if (maxWidth === 1) return '…'
  const out: string[] = []
  let used = 0
  const limit = maxWidth - 1
  for (const seg of splitGraphemes(text)) {
    const w = graphemeWidth(seg)
    if (used + w > limit) break
    out.push(seg)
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
  if (typeof raw !== 'string' || !raw.trim()) return null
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
  let tokensText = '--'
  let left1Raw = ''
  if (tokMatch) {
    tokensText = tokMatch[2]!
    left1Raw = tokMatch[1]!.replace(/\s*│\s*$/, '').trim()
  } else {
    // Allow ultra-narrow degraded line1 without right-side tokens only when it ends with a known effort level.
    const cleanLine1 = line1.replace(/\s*│\s*$/, '').trim()
    const maybeSplit = splitHeadEffort(cleanLine1)
    if (!maybeSplit || !KNOWN_EFFORT_RE.test(maybeSplit.effort)) return null
    left1Raw = cleanLine1
  }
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

    // Check if an inner segment carries the known effort (when modelHead itself contains '•' or '·')
    let knownEffIdx = seg0HasKnownEffort ? 0 : -1
    if (knownEffIdx < 0) {
      for (let idx = 1; idx < segs.length; idx += 1) {
        const sp = splitHeadEffort(segs[idx]!)
        if (sp && KNOWN_EFFORT_RE.test(sp.effort)) {
          knownEffIdx = idx
          break
        }
      }
    }

    const lastIsLegacyEffort =
      knownEffIdx < 0 &&
      !/\s/.test(lastSeg) &&
      (KNOWN_EFFORT_RE.test(lastSeg) || seg0Split === null)

    if (lastIsLegacyEffort) {
      modelHead = segs[0]!
      effort = lastSeg
      provider = segs.length > 2 ? segs.slice(1, -1).join(' · ') : null
    } else if (knownEffIdx > 0) {
      const sp = splitHeadEffort(segs[knownEffIdx]!)!
      modelHead = [...segs.slice(0, knownEffIdx), sp.head].join(' • ')
      effort = sp.effort
      const rest = segs.slice(knownEffIdx + 1)
      provider = rest.length > 0 ? rest.join(' · ') : null
    } else if (seg0Split) {
      modelHead = seg0Split.head
      effort = seg0Split.effort
      const rest = segs.slice(1)
      provider = rest.length > 0 ? rest.join(' · ') : null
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
      if (readyMatch) {
        left2Raw = readyMatch[1]!
        isReady = true
      } else {
        // Ultra-narrow degraded line2 with right2 omitted (e.g. "1M 38%" or "38%"): ctxMatch below validates strictly.
        left2Raw = line2
      }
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

function buildHeadSpans(head: string, pal: ThemePalette = PALETTE): Span[] {
  const match = head.match(WEAK_MODEL_SUFFIX_RE)
  if (match && match.index !== undefined && match.index > 0) {
    const mainPart = head.slice(0, match.index)
    const suffix = head.slice(match.index)
    return [
      { text: mainPart, rgb: pal.model, sheen: 0.72, bold: true },
      { text: suffix, rgb: pal.modelMuted, sheen: 0.45 },
    ]
  }
  return [{ text: head, rgb: pal.model, sheen: 0.72, bold: true }]
}

function buildTailSpans(tail: string, pal: ThemePalette = PALETTE): Span[] {
  const bracketRe = /(\s*\[[^\]]+\])$/
  const match = tail.match(bracketRe)
  if (match && match.index !== undefined && match.index > 0) {
    return [
      { text: tail.slice(0, match.index), rgb: pal.modelSub, sheen: 0.58 },
      { text: tail.slice(match.index), rgb: pal.modelTag, sheen: 0.36 },
    ]
  }
  return [{ text: tail, rgb: pal.modelSub, sheen: 0.58 }]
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

type MidBadgeRender = {
  glyph: string
  rgb: Rgb
  tag?: string
}

function buildLine1Spans(
  head: string,
  effortSpan: Span,
  provider: string | null,
  midBadge?: MidBadgeRender | null,
  pal: ThemePalette = PALETTE,
): Span[] {
  const spans: Span[] = [
    ...buildHeadSpans(head, pal),
    { text: ' ', rgb: pal.dim, sheen: 0 },
    effortSpan,
  ]
  if (provider) {
    if (midBadge) {
      spans.push(
        { text: ' ', rgb: pal.dim, sheen: 0 },
        { text: midBadge.glyph, rgb: midBadge.rgb, sheen: 0.72 },
      )
      if (midBadge.tag) {
        spans.push({ text: midBadge.tag, rgb: pal.dim, sheen: 0.34 })
      }
      spans.push(
        { text: ' ', rgb: pal.dim, sheen: 0 },
        ...buildTailSpans(provider, pal),
      )
    } else {
      spans.push({ text: SEP_TEXT, rgb: pal.rule, sheen: 0.3 }, ...buildTailSpans(provider, pal))
    }
  } else if (midBadge) {
    spans.push(
      { text: ' ', rgb: pal.dim, sheen: 0 },
      { text: midBadge.glyph, rgb: midBadge.rgb, sheen: 0.72 },
    )
    if (midBadge.tag) {
      spans.push({ text: midBadge.tag, rgb: pal.dim, sheen: 0.34 })
    }
  }
  return spans
}

function buildRight1Spans(
  tokensText: string,
  mode: 'full' | 'tok' | 'bare' | 'none',
  pal: ThemePalette = PALETTE,
): { spans: Span[]; width: number } {
  if (mode === 'none') return { spans: [], width: 0 }
  if (mode === 'bare') {
    return {
      spans: [{ text: tokensText, rgb: pal.blue, sheen: 0.74, bold: true }],
      width: displayWidth(tokensText),
    }
  }
  const suffix = mode === 'tok' ? ' tok' : ' tokens'
  return {
    spans: [
      { text: tokensText, rgb: pal.blue, sheen: 0.74, bold: true },
      { text: suffix, rgb: pal.dim, sheen: 0.34 },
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
  midBadge?: MidBadgeRender | null,
  pal: ThemePalette = PALETTE,
): { left1Spans: Span[]; left1W: number; right1Spans: Span[]; right1W: number } {
  const badgeInnerW = midBadge
    ? displayWidth(midBadge.glyph) + (midBadge.tag ? displayWidth(midBadge.tag) : 0)
    : 0
  const sepW = midBadge ? badgeInnerW + 2 : displayWidth(SEP_TEXT)
  const soloBadgeW = midBadge ? badgeInnerW + 1 : 0
  const effortW = displayWidth(effortText)
  const fullHeadEffW = displayWidth(modelHead) + 1 + effortW
  const strippedHead = stripWeakModelSuffix(modelHead)
  const strippedHeadEffW = displayWidth(strippedHead) + 1 + effortW

  const fullR1 = buildRight1Spans(tokensText, 'full', pal)
  const availFull = rowWidth - minGap - fullR1.width

  // Stage 0-3: keep full "X tokens" on right, gracefully narrow/drop provider or weak suffix on left.
  if (provider && fullHeadEffW + sepW + displayWidth(provider) <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effortSpan, provider, midBadge, pal)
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
      const left1Spans = buildLine1Spans(modelHead, effortSpan, shownProv, midBadge, pal)
      return {
        left1Spans,
        left1W: fullHeadEffW + sepW + displayWidth(shownProv),
        right1Spans: fullR1.spans,
        right1W: fullR1.width,
      }
    }
  }
  if (midBadge && fullHeadEffW + soloBadgeW <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effortSpan, null, midBadge, pal)
    return {
      left1Spans,
      left1W: fullHeadEffW + soloBadgeW,
      right1Spans: fullR1.spans,
      right1W: fullR1.width,
    }
  }
  if (fullHeadEffW <= availFull) {
    const left1Spans = buildLine1Spans(modelHead, effortSpan, null, null, pal)
    return { left1Spans, left1W: fullHeadEffW, right1Spans: fullR1.spans, right1W: fullR1.width }
  }
  if (strippedHead !== modelHead && strippedHeadEffW <= availFull) {
    const left1Spans = buildLine1Spans(strippedHead, effortSpan, null, null, pal)
    return {
      left1Spans,
      left1W: strippedHeadEffW,
      right1Spans: fullR1.spans,
      right1W: fullR1.width,
    }
  }

  // Stage 4-5: shorten right1 ("tok", then bare number) before truncating stripped model name.
  for (const mode of ['tok', 'bare'] as const) {
    const r1 = buildRight1Spans(tokensText, mode, pal)
    const avail = rowWidth - minGap - r1.width
    if (strippedHeadEffW <= avail) {
      const left1Spans = buildLine1Spans(strippedHead, effortSpan, null, null, pal)
      return { left1Spans, left1W: strippedHeadEffW, right1Spans: r1.spans, right1W: r1.width }
    }
  }

  // Stage 6: truncate stripped model head while preserving effort + bare tokens.
  const bareR1 = buildRight1Spans(tokensText, 'bare', pal)
  const availBare = rowWidth - minGap - bareR1.width
  if (availBare >= 4 + 1 + effortW) {
    const shownHead = truncateDisplay(strippedHead, availBare - 1 - effortW)
    const left1Spans = buildLine1Spans(shownHead, effortSpan, null, null, pal)
    return {
      left1Spans,
      left1W: displayWidth(shownHead) + 1 + effortW,
      right1Spans: bareR1.spans,
      right1W: bareR1.width,
    }
  }

  // Stage 7: ultra-narrow pane, drop right1 so line 1 never wraps.
  const shownHead = truncateDisplay(strippedHead, Math.max(4, rowWidth - 1 - effortW))
  const left1Spans = buildLine1Spans(shownHead, effortSpan, null, null, pal)
  const left1W = left1Spans.reduce((sum, s) => sum + displayWidth(s.text), 0)
  return { left1Spans, left1W, right1Spans: [], right1W: 0 }
}

function tpsColor(lastTps: string | null, pal: ThemePalette = PALETTE): Rgb {
  if (!lastTps) return pal.coral
  const num = Number(lastTps)
  if (!Number.isFinite(num)) return pal.coral
  if (num >= 45) return pal.teal
  if (num >= 15) return pal.gold
  return pal.coral
}

function scaleRgb(rgb: Rgb, factor: number): Rgb {
  return [
    Math.max(0, Math.min(255, Math.round(rgb[0] * factor))),
    Math.max(0, Math.min(255, Math.round(rgb[1] * factor))),
    Math.max(0, Math.min(255, Math.round(rgb[2] * factor))),
  ]
}

function dopplerBarStops(percent: number | null, pal: ThemePalette = PALETTE): readonly Rgb[] {
  const p = percent ?? 0
  if (p < 35) return [[120, 165, 255], [148, 226, 255], [160, 140, 255], [137, 180, 250]]
  if (p < 65) return [[148, 226, 213], [166, 227, 161], [249, 226, 155], [148, 226, 213]]
  if (p < 80) return [[249, 210, 149], [250, 179, 135], [245, 155, 130], [249, 210, 149]]
  return pal.dangerStops
}

function buildBarSpans(
  percent: number | null,
  width: number,
  phase: number,
  style: BarStyle,
  lowRed: boolean,
  doppler = false,
  phaseShift = false,
  pixel = false,
  pal: ThemePalette = PALETTE,
  barMode: BarMode = 'drain',
): Span[] {
  if (width <= 0) return []
  const effStyle: BarStyle = phaseShift
    ? ((percent ?? 0) < 40 ? 'warp' : (percent ?? 0) < 75 ? 'eye' : 'chirp')
    : style

  const useUsedDir = barMode === 'used'
  let filled = useUsedDir ? 0 : width
  if (percent !== null && Number.isFinite(percent)) {
    const clamped = Math.max(0, Math.min(100, percent))
    const ratioPct = useUsedDir ? clamped : 100 - clamped
    filled = Math.round((ratioPct / 100) * width)
    if (ratioPct > 0 && filled === 0) filled = 1
    if (ratioPct < 100 && filled === width && width > 1) filled = width - 1
  }
  filled = Math.max(0, Math.min(width, filled))

  const isCritical = lowRed && percent !== null && percent >= 80
  const stops = doppler
    ? dopplerBarStops(percent, pal)
    : isCritical
      ? pal.dangerStops
      : effStyle === 'ecg'
        ? pal.ecgBarStops
        : pal.barStops
  const denom = Math.max(1, width - 1)
  const colorPhase = (phase * 0.24) % 1
  const pulse = 0.35 + 0.35 * Math.sin(phase * Math.PI * 1.4)
  const dangerBreath = isCritical ? 0.72 + 0.28 * Math.sin(phase * 2.4) : 1.0
  const step16 = ((Math.floor(phase * 3.4) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
  const tileShift = Math.floor(phase * 0.85)
  const spans: Span[] = []
  let chirpPh = ((-step16 % 8) + 8) % 8

  const pickCp = (i: number, lit: boolean, isTip: boolean): number => {
    if (effStyle === 'dna') {
      const idx = (((i * 4 - step16) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
      return (lit ? DNA_CLASSIC_BASE : DNA_GHOST_BASE) + idx
    }
    if (effStyle === 'ecg') {
      const idx = (((i * 4 + step16) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
      return lit ? ECG_BASE + idx : ECG_FLAT
    }
    if (effStyle === 'quantum') {
      const idx = (((i * 4 - step16) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
      return lit ? QUANTUM_BASE + idx : QUANTUM_FLAT
    }
    if (effStyle === 'solenoid') {
      const idx = ((-step16 % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
      return (lit ? SOLENOID_ON_BASE : SOLENOID_OFF_BASE) + idx
    }
    if (effStyle === 'vernier') {
      if (isTip) return VERNIER_NEEDLE
      if (lit) return i % 4 === 0 ? VERNIER_MAJOR : VERNIER_MINOR
      return VERNIER_EMPTY
    }
    if (effStyle === 'eye') {
      return lit ? EYE_BASE + ((((i * 8 - step16) % 16) + 16) % 16) : EYE_EMPTY
    }
    if (effStyle === 'fiber') {
      return lit ? FIBER_BASE + ((((i * 8 - step16) % 16) + 16) % 16) : FIBER_EMPTY
    }
    if (effStyle === 'tape') {
      return lit ? TAPE_BASE + ((((i * 4 - step16) % 16) + 16) % 16) : TAPE_EMPTY
    }
    if (effStyle === 'polymer') {
      return (lit ? POLYMER_ON_BASE : POLYMER_OFF_BASE) + ((((i * 4 - step16) % 16) + 16) % 16)
    }
    if (effStyle === 'axon') {
      return (lit ? AXON_ON_BASE : AXON_OFF_BASE) + ((((i * 8 - step16) % 16) + 16) % 16)
    }
    if (effStyle === 'chirp') {
      if (!lit) return CHIRP_EMPTY
      const frac = filled <= 1 ? 1 : i / (filled - 1)
      const tier = isCritical ? 2 : frac < 0.36 ? 0 : frac < 0.72 ? 1 : 2
      const cp = CHIRP_BASE + tier * 8 + (chirpPh % 8)
      chirpPh = (chirpPh + (tier === 0 ? 2 : tier === 1 ? 4 : 8)) % 8
      return cp
    }
    if (effStyle === 'vortex') {
      return lit ? VORTEX_BASE + ((((i * 8 - step16) % 16) + 16) % 16) : VORTEX_EMPTY
    }
    if (effStyle === 'gears') {
      if (!lit) return GEAR_EMPTY
      const f = i % 2 === 0 ? (((-step16 % 16) + 16) % 16) : (((step16 + 8) % 16) + 16) % 16
      return GEAR_BASE + f
    }
    if (effStyle === 'feynman') {
      if (isTip) return FEYNMAN_TIP
      return lit ? FEYNMAN_BASE + ((((i * 4 - step16) % 16) + 16) % 16) : FEYNMAN_EMPTY
    }
    if (effStyle === 'warp') {
      return lit ? WARP_BASE + ((((i * 4 - step16) % 16) + 16) % 16) : WARP_EMPTY_BASE + (i % 4)
    }
    const idx = (((i - tileShift) % PCB_TILES) + PCB_TILES) % PCB_TILES
    return (lit ? PCB_ON_BASE : PCB_OFF_BASE) + idx
  }

  for (let i = 0; i < filled; i += 1) {
    const pos = i / denom
    const isTip = i === filled - 1 && filled < width
    const glyph = String.fromCodePoint(mapGlyphCp(pickCp(i, true, isTip), pixel))
    let col = gradientRgb(stops, pos * 0.85 - colorPhase)
    if (effStyle === 'pcb' || effStyle === 'axon' || effStyle === 'fiber' || effStyle === 'feynman') {
      const wave = Math.pow(0.5 + 0.5 * Math.sin(i * 0.65 - phase * 2.1), 5)
      col = lerpRgb(col, pal.barTip, wave * 0.5)
    }
    if (isCritical) {
      col = scaleRgb(col, dangerBreath)
    }
    if (isTip) {
      spans.push({
        text: glyph,
        rgb: lerpRgb(col, pal.barTip, effStyle === 'vernier' || effStyle === 'feynman' ? 0.78 : pulse),
        sheen: 0.85,
      })
    } else {
      spans.push({ text: glyph, rgb: col, sheen: effStyle === 'pcb' ? 0.72 : 0.78 })
    }
  }
  if (filled < width) {
    let emptyChars = ''
    for (let i = filled; i < width; i += 1) {
      emptyChars += String.fromCodePoint(mapGlyphCp(pickCp(i, false, false), pixel))
    }
    spans.push({
      text: emptyChars,
      rgb: pal.barEmpty,
      sheen: 0.34,
    })
  }
  return spans
}

function badgeColor(style: BadgeStyle, pal: ThemePalette = PALETTE): Rgb {
  if (style === 'planet' || style === 'prism') return pal.effortFg
  if (style === 'cradle' || style === 'pendulum') return pal.yellow
  if (style === 'radar' || style === 'helix') return pal.green
  if (style === 'benzene' || style === 'magnet') return pal.orange
  if (style === 'isotope' || style === 'pulsar') return pal.coral
  if (style === 'crystal') return pal.blue
  return pal.teal
}

function buildBadgeGlyph(style: BadgeStyle, atomPhase: number, pixel = false): string {
  if (style === 'off') return ''
  const f16 = ((Math.floor(atomPhase) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
  const f8 = ((Math.floor(atomPhase * 0.6) % ANIM_PHASES_8) + ANIM_PHASES_8) % ANIM_PHASES_8
  if (style === 'atom') return glyphFromCp(pixel, ATOM_L_BASE + f16, ATOM_R_BASE + f16)
  if (style === 'planet') return glyphFromCp(pixel, PLANET_L_BASE + f16, PLANET_R_BASE + f16)
  if (style === 'cradle') return glyphFromCp(pixel, CRADLE_L_BASE + f16, CRADLE_R_BASE + f16)
  if (style === 'radar') return glyphFromCp(pixel, RADAR_L_BASE + f16, RADAR_R_BASE + f16)
  if (style === 'benzene') return glyphFromCp(pixel, BENZENE_BASE + f8)
  if (style === 'helix') return glyphFromCp(pixel, HELIX_BASE + f16)
  if (style === 'prism') return glyphFromCp(pixel, PRISM_L_BASE + f16, PRISM_R_BASE + f16)
  if (style === 'pulsar') return glyphFromCp(pixel, PULSAR_L_BASE + f16, PULSAR_R_BASE + f16)
  if (style === 'pendulum') return glyphFromCp(pixel, PENDULUM_L_BASE + f16, PENDULUM_R_BASE + f16)
  if (style === 'magnet') return glyphFromCp(pixel, MAGNET_BASE + f16)
  if (style === 'crystal') return glyphFromCp(pixel, CRYSTAL_BASE + f16)
  return glyphFromCp(pixel, ISOTOPE_BASE + f16)
}

function buildTpsMeterSpan(
  style: TpsMeterStyle,
  isActive: boolean,
  tpsNum: number,
  ecgPhase: number,
  activeRgb: Rgb,
  pixel = false,
  pal: ThemePalette = PALETTE,
): { span: Span; width: number } | null {
  if (style === 'off') return null
  const f16 = ((Math.floor(ecgPhase) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
  if (style === 'ecg') {
    if (!isActive) {
      return {
        span: { text: glyphFromCp(pixel, ECG_FLAT).repeat(ECG_WIDTH), rgb: pal.ecgIdle, sheen: 0.22 },
        width: ECG_WIDTH,
      }
    }
    let text = ''
    for (let i = 0; i < ECG_WIDTH; i += 1) {
      const idx = (((i * 4 + f16) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
      text += glyphFromCp(pixel, ECG_BASE + idx)
    }
    return { span: { text, rgb: activeRgb, sheen: 0.78 }, width: ECG_WIDTH }
  }
  if (style === 'fft') {
    const norm = Math.min(1, Math.max(0.15, tpsNum / 90))
    let text = ''
    for (let i = 0; i < ECG_WIDTH; i += 1) {
      const osc = isActive ? 0.5 + 0.5 * Math.sin(ecgPhase * 0.75 + i * 1.45) : 0
      const lvl = isActive ? Math.min(15, Math.max(1, Math.round((0.18 + 0.82 * norm * osc) * 15))) : 0
      text += glyphFromCp(pixel, FFT_BASE + lvl)
    }
    return {
      span: { text, rgb: isActive ? activeRgb : pal.ecgIdle, sheen: isActive ? 0.78 : 0.22 },
      width: ECG_WIDTH,
    }
  }
  if (style === 'gyro') {
    return {
      span: {
        text: glyphFromCp(pixel, GYRO_BASE + (isActive ? f16 : 0)),
        rgb: isActive ? activeRgb : pal.ecgIdle,
        sheen: isActive ? 0.78 : 0.22,
      },
      width: 1,
    }
  }
  if (style === 'osc') {
    if (!isActive) {
      return {
        span: { text: glyphFromCp(pixel, ECG_FLAT).repeat(ECG_WIDTH), rgb: pal.ecgIdle, sheen: 0.22 },
        width: ECG_WIDTH,
      }
    }
    let text = ''
    for (let i = 0; i < ECG_WIDTH; i += 1) {
      text += glyphFromCp(pixel, OSC_BASE + ((((i * 4 + f16) % 16) + 16) % 16))
    }
    return { span: { text, rgb: activeRgb, sheen: 0.78 }, width: ECG_WIDTH }
  }
  if (style === 'gauge') {
    const lvl = isActive ? Math.min(15, Math.max(1, Math.round((Math.min(120, tpsNum) / 120) * 15))) : 0
    return {
      span: {
        text: glyphFromCp(pixel, GAUGE_L_BASE + lvl, GAUGE_R_BASE + lvl),
        rgb: isActive ? activeRgb : pal.ecgIdle,
        sheen: isActive ? 0.78 : 0.22,
      },
      width: 2,
    }
  }
  if (style === 'binary') {
    const f2 = ((f16 + 7) % 16 + 16) % 16
    return {
      span: {
        text: glyphFromCp(pixel, BINARY_BASE + (isActive ? f16 : 0), BINARY_BASE + (isActive ? f2 : 0)),
        rgb: isActive ? activeRgb : pal.ecgIdle,
        sheen: isActive ? 0.78 : 0.22,
      },
      width: 2,
    }
  }
  const cf = isActive ? f16 : 0
  return {
    span: {
      text: glyphFromCp(pixel, CRADLE_L_BASE + cf, CRADLE_R_BASE + cf),
      rgb: isActive ? activeRgb : pal.ecgIdle,
      sheen: isActive ? 0.78 : 0.22,
    },
    width: 2,
  }
}

function padDisplay(text: string, targetWidth: number): string {
  const w = displayWidth(text)
  if (w >= targetWidth) return truncateDisplay(text, targetWidth)
  return text + ' '.repeat(targetWidth - w)
}

function formatPrefsSummary(prefs: ThemePrefs, colorFgBg?: string, env?: AutoThemeEnv): string {
  const onOff = (v: boolean) => (v ? '开' : '关')
  const badgeIcon = prefs.badge === 'off' ? '•' : buildBadgeGlyph(prefs.badge, 0, prefs.pixel)
  const resolvedPal = resolvePaletteId(prefs.palette, colorFgBg, env)
  const palText =
    prefs.palette === 'auto'
      ? `auto→${resolvedPal}`
      : `${prefs.palette}(${PALETTE_LABELS[prefs.palette]})`
  const savedNames = Object.keys(prefs.saved)
  const barGridLines: string[] = []
  const cols = 4
  for (let r = 0; r < BAR_ORDER.length; r += cols) {
    const row = BAR_ORDER.slice(r, r + cols)
      .map((b, c) => {
        const num = String(r + c + 1).padStart(2, ' ')
        const mark = b === prefs.bar ? '✓' : ' '
        return padDisplay(`${num}.${mark}${b}`, 16)
      })
      .join(' ')
      .trimEnd()
    barGridLines.push(`  ${row}`)
  }
  return [
    `Aurora 科学状态栏 v2.2 · 当前配置（直接输入 /bar 可打开交互式预览展板，按 v 零重启热切像素/矢量）`,
    `  进度条  ${padDisplay(`${BAR_LABELS[prefs.bar]} (${prefs.bar})`, 28)}  挂件    ${badgeIcon} ${BADGE_LABELS[prefs.badge]} (${prefs.badge}/${prefs.badgePos})`,
    `  TPS 仪  ${padDisplay(`${TPS_METER_LABELS[prefs.tpsMeter]} (${prefs.tpsMeter})`, 28)}  色板    ${palText} · 画风:${prefs.pixel ? '8-BIT 像素' : '矢量原版'} · 方向:${BAR_MODE_LABELS[prefs.barMode]}(${prefs.barMode})`,
    `  开关    残血:${onOff(prefs.lowRed)} · 多普勒:${onOff(prefs.doppler)} · 相变:${onOff(prefs.phaseShift)} · 轮换:${onOff(prefs.cycle)} · 相位语义:${onOff(prefs.telemetry)} · 任务栏:${onOff(prefs.taskbar)}`,
    `  配方码  ${encodeRecipeCode(prefs)}${savedNames.length > 0 ? `   收藏槽：${savedNames.join(', ')}` : ''}`,
    `  进度条列表（/bar <名或编号> | /bar next）：`,
    ...barGridLines,
    `  挂件    atom | planet | cradle | radar | benzene | isotope | helix | prism | pulsar | pendulum | magnet | crystal | off`,
    `  TPS 仪  ecg | fft | gyro | cradle | osc | gauge | binary | off    位置  mid | left | right | footer`,
    `  色板    /bar palette aurora|borealis|corona|glacier|sakura|mono|latte|auto    画风  /bar pixel | /bar vector    方向  /bar fill drain|used`,
    `  动态    /bar red|doppler|phase|cycle|telemetry|taskbar [on|off] · /bar reset`,
    `  快捷    /bar preset [lab|cyber|swiss|bio|retro|morph|zen] · /bar save <名> · /bar use <名> · /bar code · /bar random · /bar doctor`,
  ].join('\n')
}

function formatPresetList(): string {
  const rows = PRESET_KITS.map((k, idx) => `  ${idx + 1}. ${padDisplay(k.id, 8)} ${padDisplay(k.name, 18)} ${k.desc}`)
  return [`Aurora 精选套装（输入 /bar preset <名称> 一键套用）：`, ...rows].join('\n')
}

function formatSavedList(prefs: ThemePrefs): string {
  const entries = Object.entries(prefs.saved)
  if (entries.length === 0) {
    return '暂无收藏槽。输入 /bar save <名称> 可将当前皮肤存为收藏槽，后续用 /bar use <名称> 一键切换。'
  }
  const rows = entries.map(
    ([name, slot], idx) => `  ${idx + 1}. ${padDisplay(name, 14)} ${encodeRecipeCode(slot)}`,
  )
  return [`Aurora 收藏槽（/bar use <名称> 套用，/bar save <名称> 覆盖）：`, ...rows].join('\n')
}

function formatPaletteList(prefs: ThemePrefs, colorFgBg?: string, env?: AutoThemeEnv): string {
  const resolved = resolvePaletteId(prefs.palette, colorFgBg, env)
  const rows = PALETTE_PREF_ORDER.map((id) => {
    const mark = prefs.palette === id ? '✓' : ' '
    const extra = id === 'auto' ? `（当前环境判定为 ${resolved}）` : ''
    return `  ${mark} ${padDisplay(id, 9)} ${PALETTE_LABELS[id]}${extra}`
  })
  return [`Aurora 色板主题（输入 /bar palette <名称> 切换）：`, ...rows].join('\n')
}

function formatFillList(prefs: ThemePrefs): string {
  const rows = BAR_MODE_ORDER.map((mode) => {
    const mark = prefs.barMode === mode ? '✓' : ' '
    const desc =
      mode === 'drain'
        ? '满血递减（默认，0% 全亮、越用越少，数字仍显示已用 %）'
        : '正向已用（用了多少亮多少，未亮段保留暗影轨道）'
    return `  ${mark} ${padDisplay(mode, 8)} ${desc}`
  })
  return [`Aurora 进度条填充方向（输入 /bar fill drain|used 或 /bar drain|/bar used 切换）：`, ...rows].join('\n')
}

function formatDoctorReport(
  prefs: ThemePrefs,
  prefsPath: string,
  platform?: string,
  colorFgBg?: string,
  hasProjectOverride = false,
  env?: AutoThemeEnv,
): string {
  const sampleRow = (pixel: boolean) => {
    const dna = glyphFromCp(pixel, DNA_CLASSIC_BASE, DNA_CLASSIC_BASE + 4, DNA_CLASSIC_BASE + 8, DNA_CLASSIC_BASE + 12)
    const gear = glyphFromCp(pixel, GEAR_BASE, GEAR_BASE + 8, GEAR_BASE, GEAR_BASE + 8)
    const atom = buildBadgeGlyph('atom', 0, pixel)
    const prism = buildBadgeGlyph('prism', 0, pixel)
    const gauge = glyphFromCp(pixel, GAUGE_L_BASE + 10, GAUGE_R_BASE + 10)
    return `DNA ${dna}  齿轮 ${gear}  原子 ${atom}  三棱镜 ${prism}  转速表 ${gauge}`
  }
  const isWin =
    platform === 'windows' ||
    (!platform && (/^[A-Za-z]:/.test(prefsPath) || prefsPath.includes('\\')))
  const fixCmd = isWin
    ? 'aurora doctor --fix（或仓库内 .\\install.ps1）'
    : 'aurora doctor --fix（或仓库内 ./install.sh）'
  const resolvedPal = resolvePaletteId(prefs.palette, colorFgBg, env)
  return [
    `Aurora 科学状态栏 · 自检报告 (v2.2 Dual-Bank)`,
    `  矢量验真：${sampleRow(false)}`,
    `  像素验真：${sampleRow(true)}`,
    `  判断标准：上面两行 10 组都能看到清晰图形 = 双字库字体生效，可用 /bar pixel ↔ /bar vector 零重启热切；若任一行见 □，请运行 ${fixCmd} 后重开终端一次`,
    `  字体顺序：若同时使用 Nerd Font v3（Codicons 占用 U+EA60..U+EC1E），请在终端字体回退链中把 ScienceLabBar 排在 Nerd Font 之前（例如 "Consolas, ScienceLabBar, CaskaydiaCove Nerd Font"）`,
    `  当前配置：style=${prefs.pixel ? 'pixel' : 'vector'} · palette=${prefs.palette}${prefs.palette === 'auto' ? `→${resolvedPal}` : ''} · bar=${prefs.bar} · barMode=${prefs.barMode} · badge=${prefs.badge}/${prefs.badgePos} · tps=${prefs.tpsMeter} · red=${prefs.lowRed ? 'on' : 'off'} · doppler=${prefs.doppler ? 'on' : 'off'} · phase=${prefs.phaseShift ? 'on' : 'off'} · cycle=${prefs.cycle ? 'on' : 'off'} · telemetry=${prefs.telemetry ? 'on' : 'off'} · taskbar=${prefs.taskbar ? 'on' : 'off'}`,
    `  短配方码：${encodeRecipeCode(prefs)}${hasProjectOverride ? '（已叠加当前目录 .aurora.json 白名单覆盖）' : ''}`,
    `  任务栏环：Claude Code 插件运行在沙箱内无原生 TTY 逃逸通道，taskbar 开关仅同步写入 prefs.json 供 Codex / agy 等原生 TTY 宿主生效`,
    `  同步文件：${prefsPath || '~/.claude/plugins/local/aurora-statusline/prefs.json'}（Codex CLI 与 agy CLI 共用）`,
  ].join('\n')
}

export function createPickerState(prefs: ThemePrefs): PickerState {
  return {
    open: false,
    tab: 'bar',
    index: Math.max(0, BAR_ORDER.indexOf(prefs.bar)),
    scroll: 0,
    previewStage: 0,
    demoActive: false,
    demoTick: 0,
    demoAutoCycle: true,
    demoKitIndex: 0,
    backup: clonePrefs(prefs),
    committed: false,
  }
}

function pickerItemCount(tab: PickerTab): number {
  if (tab === 'bar') return BAR_ORDER.length
  if (tab === 'color') return PALETTE_PREF_ORDER.length
  if (tab === 'context') return PICKER_CONTEXT_ITEMS.length
  if (tab === 'preset') return PRESET_KITS.length
  if (tab === 'badge') return BADGE_ORDER.length
  if (tab === 'tps') return TPS_METER_ORDER.length
  return PICKER_OPTS_ITEMS.length
}

function findMatchingContextIndex(prefs: ThemePrefs): number {
  const exact = PICKER_CONTEXT_ITEMS.findIndex(
    (item) =>
      item.barMode === prefs.barMode &&
      item.doppler === prefs.doppler &&
      item.phaseShift === prefs.phaseShift,
  )
  if (exact >= 0) return exact
  if (prefs.phaseShift) {
    return prefs.barMode === 'used' ? 5 : 4
  }
  if (prefs.doppler) {
    return prefs.barMode === 'used' ? 3 : 2
  }
  return prefs.barMode === 'used' ? 1 : 0
}

function findMatchingPresetIndex(prefs: ThemePrefs): number {
  const idx = PRESET_KITS.findIndex(
    (kit) =>
      kit.prefs.bar === prefs.bar &&
      kit.prefs.badge === prefs.badge &&
      kit.prefs.tpsMeter === prefs.tpsMeter &&
      kit.prefs.pixel === prefs.pixel,
  )
  return idx >= 0 ? idx : 0
}

function pickerSelectedIndexForTab(tab: PickerTab, prefs: ThemePrefs): number {
  if (tab === 'bar') return Math.max(0, BAR_ORDER.indexOf(prefs.bar))
  if (tab === 'color') return Math.max(0, PALETTE_PREF_ORDER.indexOf(prefs.palette))
  if (tab === 'context') return findMatchingContextIndex(prefs)
  if (tab === 'preset') return findMatchingPresetIndex(prefs)
  if (tab === 'badge') return Math.max(0, BADGE_ORDER.indexOf(prefs.badge))
  if (tab === 'tps') return Math.max(0, TPS_METER_ORDER.indexOf(prefs.tpsMeter))
  return 0
}

function clampPickerScroll(picker: PickerState): void {
  const total = pickerItemCount(picker.tab)
  const maxScroll = Math.max(0, total - PICKER_VIEW_ROWS)
  if (picker.index < picker.scroll) {
    picker.scroll = picker.index
  } else if (picker.index >= picker.scroll + PICKER_VIEW_ROWS) {
    picker.scroll = picker.index - PICKER_VIEW_ROWS + 1
  }
  picker.scroll = Math.max(0, Math.min(maxScroll, picker.scroll))
}

function applyPickerCursorPreview(picker: PickerState, prefs: ThemePrefs): void {
  if (picker.tab === 'bar') {
    const nextBar = BAR_ORDER[picker.index]
    if (nextBar) {
      prefs.bar = nextBar
      prefs.phaseShift = false
    }
  } else if (picker.tab === 'color') {
    const nextPal = PALETTE_PREF_ORDER[picker.index]
    if (nextPal) prefs.palette = nextPal
  } else if (picker.tab === 'context') {
    const nextCtx = PICKER_CONTEXT_ITEMS[picker.index]
    if (nextCtx) {
      prefs.barMode = nextCtx.barMode
      prefs.doppler = nextCtx.doppler
      prefs.phaseShift = nextCtx.phaseShift
    }
  } else if (picker.tab === 'preset') {
    const kit = PRESET_KITS[picker.index]
    if (kit) Object.assign(prefs, kit.prefs)
  } else if (picker.tab === 'badge') {
    const nextBadge = BADGE_ORDER[picker.index]
    if (nextBadge) prefs.badge = nextBadge
  } else if (picker.tab === 'tps') {
    const nextTps = TPS_METER_ORDER[picker.index]
    if (nextTps) prefs.tpsMeter = nextTps
  }
  // Note: in 'opts' tab, moving cursor never mutates badgePos or toggles; press Space to apply.
}

function togglePickerCurrentOpt(picker: PickerState, prefs: ThemePrefs): boolean {
  if (picker.tab !== 'opts') return false
  const item = PICKER_OPTS_ITEMS[picker.index]
  if (!item) return false
  if (item.kind === 'pos') {
    prefs.badgePos = item.key as BadgePos
    return true
  }
  if (item.kind === 'palette') {
    const idx = PALETTE_PREF_ORDER.indexOf(prefs.palette)
    prefs.palette = PALETTE_PREF_ORDER[(idx + 1) % PALETTE_PREF_ORDER.length]!
    return true
  }
  if (item.kind === 'barMode') {
    prefs.barMode = prefs.barMode === 'used' ? 'drain' : 'used'
    return true
  }
  const k = item.key as PickerOptToggleKey
  prefs[k] = !prefs[k]
  return true
}

function movePickerTab(picker: PickerState, prefs: ThemePrefs, delta: number): void {
  const idx = PICKER_TABS.indexOf(picker.tab)
  const nextIdx = (((idx + delta) % PICKER_TABS.length) + PICKER_TABS.length) % PICKER_TABS.length
  picker.tab = PICKER_TABS[nextIdx]!
  picker.index = pickerSelectedIndexForTab(picker.tab, prefs)
  picker.scroll = 0
  clampPickerScroll(picker)
}

function movePickerCursor(picker: PickerState, prefs: ThemePrefs, delta: number): void {
  const total = pickerItemCount(picker.tab)
  if (total <= 0) return
  const nextIdx = Math.max(0, Math.min(total - 1, picker.index + delta))
  if (nextIdx === picker.index) return
  picker.index = nextIdx
  picker.demoAutoCycle = false
  clampPickerScroll(picker)
  applyPickerCursorPreview(picker, prefs)
}

export function stepPickerKey(
  picker: PickerState,
  prefs: ThemePrefs,
  key: string,
  shift = false,
): 'redraw' | 'confirm' | 'cancel' | 'pass' {
  if (key === 'up' || key === 'k') {
    movePickerCursor(picker, prefs, -1)
    return 'redraw'
  }
  if (key === 'down' || key === 'j') {
    movePickerCursor(picker, prefs, 1)
    return 'redraw'
  }
  if (key === 'pageup') {
    movePickerCursor(picker, prefs, -PICKER_VIEW_ROWS)
    return 'redraw'
  }
  if (key === 'pagedown') {
    movePickerCursor(picker, prefs, PICKER_VIEW_ROWS)
    return 'redraw'
  }
  if (key === 'left' || key === 'h' || (key === 'tab' && shift)) {
    movePickerTab(picker, prefs, -1)
    return 'redraw'
  }
  if (key === 'right' || key === 'l' || key === 'tab') {
    movePickerTab(picker, prefs, 1)
    return 'redraw'
  }
  if (key === ' ' || key === 'space') {
    if (picker.tab === 'opts') {
      togglePickerCurrentOpt(picker, prefs)
    }
    return 'redraw'
  }
  if (key === 'v' || key === 'V') {
    prefs.pixel = !prefs.pixel
    picker.demoAutoCycle = false
    return 'redraw'
  }
  if (key === 'f' || key === 'F') {
    prefs.barMode = prefs.barMode === 'used' ? 'drain' : 'used'
    picker.demoAutoCycle = false
    if (picker.tab === 'context') {
      picker.index = pickerSelectedIndexForTab('context', prefs)
      clampPickerScroll(picker)
    }
    return 'redraw'
  }
  if (key === 'c' || key === 'C') {
    const idx = DARK_PALETTE_CYCLE.indexOf(prefs.palette)
    prefs.palette = DARK_PALETTE_CYCLE[(idx + 1) % DARK_PALETTE_CYCLE.length]!
    picker.demoAutoCycle = false
    if (picker.tab === 'color') {
      picker.index = pickerSelectedIndexForTab('color', prefs)
      clampPickerScroll(picker)
    }
    return 'redraw'
  }
  if (key === 'd' || key === 'D') {
    picker.demoActive = !picker.demoActive
    if (picker.demoActive) {
      picker.demoTick = 0
      picker.demoAutoCycle = true
      picker.demoKitIndex = 0
    }
    return 'redraw'
  }
  if (key === 'p' || key === 'P') {
    picker.demoActive = false
    picker.previewStage = ((picker.previewStage + 1) % 3) as 0 | 1 | 2
    return 'redraw'
  }
  if (key === 'r' || key === 'R') {
    picker.demoActive = false
    Object.assign(prefs, extractStyleFields(createDefaultPrefs()))
    picker.index = pickerSelectedIndexForTab(picker.tab, prefs)
    clampPickerScroll(picker)
    return 'redraw'
  }
  if (key === 's' || key === 'S') {
    picker.demoAutoCycle = false
    randomizePrefs(prefs, Date.now() + picker.index * 97 + picker.scroll * 31)
    picker.index = pickerSelectedIndexForTab(picker.tab, prefs)
    clampPickerScroll(picker)
    return 'redraw'
  }
  if (/^[1-7]$/.test(key)) {
    const kit = PRESET_KITS[Number(key) - 1]
    if (kit) {
      picker.demoAutoCycle = false
      Object.assign(prefs, kit.prefs)
      picker.index = pickerSelectedIndexForTab(picker.tab, prefs)
      clampPickerScroll(picker)
      return 'redraw'
    }
  }
  if (key === 'return' || key === 'enter') {
    return 'confirm'
  }
  if (key === 'escape') {
    return 'cancel'
  }
  return 'pass'
}

async function openBarStudio(
  $: EngineInterface,
  anim: AnimState,
  live: LiveState,
  prefs: ThemePrefs,
  picker: PickerState,
  startDemo = false,
  initialTab: PickerTab = 'bar',
): Promise<boolean> {
  if (!picker.open) {
    await syncPrefsFromDisk($, anim, prefs, picker, true)
    picker.backup = clonePrefs(prefs)
  }
  picker.committed = false
  picker.tab = initialTab
  picker.index = pickerSelectedIndexForTab(initialTab, prefs)
  picker.scroll = 0
  clampPickerScroll(picker)
  picker.previewStage = 0
  picker.demoActive = startDemo
  picker.demoTick = 0
  picker.demoAutoCycle = startDemo
  picker.demoKitIndex = 0
  picker.open = true
  ensureTicker($, anim, live, prefs, picker)
  try {
    const res = await $.ui.open({
      id: BAR_PANE_ID,
      title: 'Aurora 贴纸展板',
      focus: true,
      closeOnEscape: true,
      holdToasts: true,
      backgroundColor: 'transparent',
      rows: 18,
    })
    if (!res.isPlaced) {
      picker.open = false
      return false
    }
    $.ui.invalidate('ui.render')
    return true
  } catch {
    picker.open = false
    return false
  }
}

function confirmAndCloseBarStudio(
  $: EngineInterface,
  anim: AnimState,
  prefs: ThemePrefs,
  picker: PickerState,
): void {
  picker.committed = true
  picker.demoActive = false
  picker.open = false
  anim.projectOverride = null
  void savePrefs($, prefs, anim)
  void $.ui.close({ id: BAR_PANE_ID, value: 'saved' }).catch(() => {})
  $.ui.invalidate('ui.render')
}

function cancelAndCloseBarStudio(
  $: EngineInterface,
  prefs: ThemePrefs,
  picker: PickerState,
): void {
  if (!picker.committed) {
    Object.assign(prefs, clonePrefs(picker.backup))
  }
  picker.demoActive = false
  picker.open = false
  void $.ui.close({ id: BAR_PANE_ID }).catch(() => {})
  $.ui.invalidate('ui.render')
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
  pal: ThemePalette = PALETTE,
): StyledRun[] {
  const cycle = (((phase * 0.42 + phaseOffset) % 1.45) + 1.45) % 1.45
  const beamCenter = cycle - 0.22
  const halfWidth = 0.22
  const tint = gradientRgb(pal.sheenTints, phase * 0.11 + row * 0.18)
  const denom = Math.max(1, blockWidth)

  const runs: StyledRun[] = []
  let col = 0

  for (const span of spans) {
    for (const seg of splitGraphemes(span.text)) {
      const w = graphemeWidth(seg)
      let rgb = span.rgb
      let isBold = Boolean(span.bold)

      if (seg !== ' ' && span.sheen > 0) {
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
        prev.text += seg
      } else {
        runs.push({ text: seg, color, weight })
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

function syncBaseline(
  $: EngineInterface,
  anim: AnimState,
  live: LiveState,
  targetSig: string | null,
): void {
  if (anim.baselineSyncInFlight) return
  anim.baselineSyncInFlight = true
  live.baselineAttemptedSig = targetSig
  const gen = live.sessionGeneration
  $.session
    .info()
    .then((info) => {
      if (gen !== live.sessionGeneration) return null
      if (info?.platform) anim.platform = info.platform
      const transcriptPath = info?.transcriptPath
      if (!transcriptPath) return null
      const cachePath = resolveCachePath(transcriptPath, $.plugin.root)
      if (!cachePath) return null
      return $.fs.read(cachePath).then((raw) => ({ raw, transcriptPath }))
    })
    .then((res) => {
      if (!res || gen !== live.sessionGeneration || typeof res.raw !== 'string') return
      const cache = JSON.parse(res.raw.replace(/^\uFEFF/, '')) as Record<string, unknown>
      if (!cache || typeof cache !== 'object') return
      let entry = cache[res.transcriptPath]
      if (entry === undefined) {
        const want = normalizePathKey(res.transcriptPath)
        for (const [k, v] of Object.entries(cache)) {
          if (normalizePathKey(k) === want) {
            entry = v
            break
          }
        }
      }
      const baseline = parseDiskBaseline(entry)
      if (!baseline) return
      live.diskBaseline = baseline
      live.baselineLoadedSig = targetSig
      live.settledSteps = live.settledSteps.filter(
        (step) => !isStepAbsorbed(step, baseline.sourceWatermarks),
      )
      const overlapTps = computeOverlapLastTps([
        ...baseline.tailSteps,
        ...live.settledSteps,
      ])
      if (overlapTps !== null) {
        live.lastSettledTps = overlapTps
      } else if (baseline.lastTps !== null) {
        live.lastSettledTps = baseline.lastTps
      }
      $.ui.invalidate('ui.render')
    })
    .catch(() => {
      // Host or unit test without session.info / fs cache: fall back to in-process overlay.
    })
    .finally(() => {
      anim.baselineSyncInFlight = false
    })
}

function resolvePrefsPath($: EngineInterface, anim: AnimState): string | null {
  if (anim.envPrefsPath && anim.envPrefsPath.trim()) {
    return anim.envPrefsPath.trim()
  }
  const root = $.plugin.root
  if (!root) return null
  return `${root}/prefs.json`
}

function loadEnvOnce(
  $: EngineInterface,
  anim: AnimState,
  prefs: ThemePrefs,
  picker?: PickerState,
): Promise<void> {
  if (anim.envPromise) return anim.envPromise
  anim.envLoaded = true
  anim.envPromise = Promise.all([
    $.env.get('AURORA_PREFS_PATH').catch(() => undefined),
    $.env.get('COLORFGBG').catch(() => undefined),
    $.env.get('AURORA_THEME').catch(() => undefined),
    $.env.get('TERM_THEME').catch(() => undefined),
  ])
    .then(([envPath, colorFgBg, auroraTheme, termTheme]) => {
      let needInvalidate = false
      if (typeof colorFgBg === 'string' && colorFgBg !== anim.colorFgBg) {
        anim.colorFgBg = colorFgBg
        if (prefs.palette === 'auto') needInvalidate = true
      }
      if (typeof auroraTheme === 'string' && auroraTheme !== anim.auroraTheme) {
        anim.auroraTheme = auroraTheme
        if (prefs.palette === 'auto') needInvalidate = true
      }
      if (typeof termTheme === 'string' && termTheme !== anim.termTheme) {
        anim.termTheme = termTheme
        if (prefs.palette === 'auto') needInvalidate = true
      }
      if (typeof envPath === 'string' && envPath.trim() && envPath.trim() !== anim.envPrefsPath) {
        anim.envPrefsPath = envPath.trim()
        anim.prefsLastRaw = null
        void syncPrefsFromDisk($, anim, prefs, picker, true)
      } else if (needInvalidate) {
        $.ui.invalidate('ui.render')
      }
    })
    .catch(() => {
      // Host or unit test without env.get mock: keep defaults.
    })
  return anim.envPromise
}

async function syncPrefsFromDisk(
  $: EngineInterface,
  anim: AnimState,
  prefs: ThemePrefs,
  picker?: PickerState,
  force = false,
): Promise<void> {
  if (anim.prefsSyncInFlight) return
  if (!force && picker?.open) return
  const path = resolvePrefsPath($, anim)
  if (!path) return
  anim.prefsSyncInFlight = true
  try {
    const raw = await $.fs.read(path)
    if (typeof raw !== 'string') return
    if (!force && picker?.open) return
    if (raw === anim.prefsLastRaw) return
    anim.prefsLastRaw = raw
    const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''))
    applyPartialPrefs(prefs, parsed)
    $.ui.invalidate('ui.render')
  } catch {
    // Missing prefs.json or unit test without fs mock: keep current state.
  } finally {
    anim.prefsSyncInFlight = false
  }
}

function loadPrefsOnce(
  $: EngineInterface,
  anim: AnimState,
  prefs: ThemePrefs,
  picker?: PickerState,
): void {
  loadEnvOnce($, anim, prefs, picker)
  if (anim.prefsLoaded) return
  anim.prefsLoaded = true
  void syncPrefsFromDisk($, anim, prefs, picker, true)
}

function loadProjectOverrideOnce($: EngineInterface, anim: AnimState, cwdHint?: string): void {
  const applyForCwd = (cwd: string | undefined): void => {
    const clean = cwd?.trim().replace(/[\\/]+$/, '')
    if (!clean) return
    if (anim.projectOverrideLoadedCwd === clean) return
    anim.projectOverrideLoadedCwd = clean
    anim.cwd = clean
    const filePath = `${clean}/.aurora.json`
    $.fs
      .read(filePath)
      .then((raw) => {
        if (typeof raw !== 'string') return
        const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''))
        const override = parseProjectOverride(parsed)
        anim.projectOverride = override
        if (override) {
          $.ui.invalidate('ui.render')
        }
      })
      .catch(() => {
        // Absent or invalid .aurora.json: silently ignore.
      })
  }

  if (cwdHint) {
    applyForCwd(cwdHint)
    return
  }
  if (anim.cwd) {
    applyForCwd(anim.cwd)
    return
  }
  if (anim.projectOverrideLoadedCwd !== null) return
  $.session
    .cwd()
    .then((cwd) => applyForCwd(cwd))
    .catch(() => {
      // Unmocked session.cwd: silently skip.
    })
}

async function writePrefsSerialized(
  $: EngineInterface,
  prefs: ThemePrefs,
  anim?: AnimState,
): Promise<void> {
  const path = anim ? resolvePrefsPath($, anim) : $.plugin.root ? `${$.plugin.root}/prefs.json` : null
  if (!path) return
  const styleSnapshot = extractStyleFields(prefs)
  const localSavedSnapshot: Record<string, SavedSlot> = {}
  for (const [k, v] of Object.entries(prefs.saved)) {
    localSavedSnapshot[k] = extractStyleFields(v)
  }

  let existingObj: Record<string, unknown> = {}
  let existingSaved: Record<string, SavedSlot> = {}
  try {
    const raw = await $.fs.read(path)
    if (typeof raw === 'string') {
      const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''))
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        existingObj = parsed as Record<string, unknown>
        if (existingObj.saved && typeof existingObj.saved === 'object' && !Array.isArray(existingObj.saved)) {
          const tmp = createDefaultPrefs()
          applyPartialPrefs(tmp, { saved: existingObj.saved })
          existingSaved = tmp.saved
        }
      }
    }
  } catch {
    // Missing or unreadable existing file: start fresh.
  }

  const mergedSaved: Record<string, SavedSlot> = { ...existingSaved, ...localSavedSnapshot }
  prefs.saved = mergedSaved

  const payload: Record<string, unknown> = {
    ...existingObj,
    ...styleSnapshot,
    saved: mergedSaved,
  }
  const serialized = JSON.stringify(payload, null, 2)
  try {
    await $.fs.write(path, serialized)
    if (anim) anim.prefsLastRaw = serialized
  } catch {
    // Ignore write failures in read-only or test sandboxes.
  }
}

function savePrefs(
  $: EngineInterface,
  prefs: ThemePrefs,
  anim?: AnimState,
): Promise<void> {
  if (!anim) {
    return writePrefsSerialized($, prefs)
  }
  const run = anim.savePrefsChain.then(() => writePrefsSerialized($, prefs, anim))
  anim.savePrefsChain = run.catch(() => {})
  return run
}

function registerBarCommandOnce($: EngineInterface, anim: AnimState): void {
  if (anim.commandRegistered) return
  anim.commandRegistered = true
  $.command
    .register({
      name: 'bar',
      description: 'Customize Aurora statusline',
      argumentHint: '[color | context | preset | badge | tps | demo]',
      immediate: true,
      isTerminalOnly: true,
    })
    .catch(() => {
      // Command registration may be unmocked in unit tests.
    })
}

function ensureTicker(
  $: EngineInterface,
  anim: AnimState,
  live: LiveState,
  prefs: ThemePrefs,
  picker?: PickerState,
): void {
  loadPrefsOnce($, anim, prefs, picker)
  loadProjectOverrideOnce($, anim)
  registerBarCommandOnce($, anim)
  if (anim.ticker) return
  syncAgents($, anim, live)
  anim.ticker = $.clock.every(TICK_MS, () => {
    const streaming = live.activeSteps.size > 0
    const activeAgents = Math.max(live.runningAgentCount, countActiveSubagentSteps(live))
    const studioOpen = Boolean(picker && picker.open)
    const demoRunning = Boolean(picker && picker.open && picker.demoActive)
    const busy = anim.lastWorking || streaming || activeAgents > 0
    live.nowMs += TICK_MS
    if (!streaming && live.idleSinceStopMs !== null) {
      live.idleSinceStopMs += TICK_MS
    }
    const hasRecentStream =
      streaming || (live.idleSinceStopMs !== null && live.idleSinceStopMs < 1000)

    if (demoRunning && picker) {
      picker.demoTick += 1
      if (picker.demoAutoCycle && picker.demoTick > 0 && picker.demoTick % 120 === 0) {
        const showcaseKits = PRESET_KITS.slice(0, 6)
        picker.demoKitIndex = (picker.demoKitIndex + 1) % showcaseKits.length
        const kit = showcaseKits[picker.demoKitIndex]
        if (kit) {
          Object.assign(prefs, kit.prefs)
          picker.index = pickerSelectedIndexForTab(picker.tab, prefs)
          clampPickerScroll(picker)
        }
      }
    }

    const demoNow = demoRunning && picker ? sampleDemoTelemetry(picker.demoTick) : null
    const demoBoost = demoNow && demoNow.active ? 0.14 + (demoNow.tps / 120) * 0.14 : 0
    anim.phase += demoRunning ? (demoNow && demoNow.active ? demoBoost : 0.08) : (busy || studioOpen ? 0.16 : 0.09)
    if (demoNow) {
      if (demoNow.active) {
        anim.ecgPhase += 0.35 + Math.min(1.85, (demoNow.tps / 120) * 1.85)
      }
    } else if (streaming) {
      live.liveTps = computeLiveTps(live)
      const tpsForEcg = live.liveTps ?? live.lastSettledTps ?? 20
      anim.ecgPhase += 0.35 + Math.min(1.45, (tpsForEcg / 120) * 1.45)
    } else if (studioOpen) {
      anim.ecgPhase += 0.72
    } else if (busy) {
      anim.ecgPhase += 0.35
    }
    anim.atomPhase += demoNow ? (demoNow.active ? 0.45 + (demoNow.tps / 120) * 0.95 : 0.22) : (busy || studioOpen ? 0.72 : 0.24)

    anim.agentSyncTicks += 1
    const syncEvery = busy ? AGENT_SYNC_ACTIVE_TICKS : AGENT_SYNC_IDLE_TICKS
    if (anim.agentSyncTicks >= syncEvery) {
      anim.agentSyncTicks = 0
      syncAgents($, anim, live)
      if (
        live.lastSignature !== null &&
        (live.diskBaseline === null || live.settledSteps.length > 0 || activeAgents > 0)
      ) {
        syncBaseline($, anim, live, live.lastSignature)
      }
    }

    anim.prefsSyncTicks += 1
    if (anim.prefsSyncTicks >= PREFS_SYNC_TICKS) {
      anim.prefsSyncTicks = 0
      if (!studioOpen) {
        void syncPrefsFromDisk($, anim, prefs, picker, false)
      }
    }

    if (busy || studioOpen || hasRecentStream) {
      anim.idleTicks = 0
      $.ui.invalidate('ui.render')
    } else {
      anim.idleTicks += 1
      if (anim.idleTicks >= IDLE_REDRAW_STRIDE) {
        anim.idleTicks = 0
        $.ui.invalidate('ui.render')
      }
    }
  })
}

export const register: Register = (on) => {
  const anim: AnimState = {
    ticker: null,
    phase: 0,
    ecgPhase: 0,
    atomPhase: 0,
    lastWorking: false,
    lastPercent: null,
    cycleArmed: true,
    agentSyncTicks: 0,
    prefsSyncTicks: 0,
    idleTicks: 0,
    agentSyncInFlight: false,
    baselineSyncInFlight: false,
    prefsSyncInFlight: false,
    commandRegistered: false,
    prefsLoaded: false,
    prefsLastRaw: null,
    envLoaded: false,
    envPromise: null,
    envPrefsPath: undefined,
    colorFgBg: undefined,
    auroraTheme: undefined,
    termTheme: undefined,
    platform: undefined,
    cwd: undefined,
    projectOverride: null,
    projectOverrideLoadedCwd: null,
    savePrefsChain: Promise.resolve(),
  }
  const live: LiveState = createLiveState()
  const prefs: ThemePrefs = createDefaultPrefs()
  const picker: PickerState = createPickerState(prefs)

  on('session.start', ($, e, next) => {
    if (e.cwd) {
      loadProjectOverrideOnce($, anim, e.cwd)
    }
    if (e.surface === 'terminal') {
      ensureTicker($, anim, live, prefs, picker)
    }
    return next(e)
  })

  on('session.end', ($, e, next) => {
    resetLiveState(live)
    anim.agentSyncTicks = 0
    anim.lastPercent = null
    anim.cycleArmed = true
    if (e.reason === 'clear' && prefs.cycle) {
      triggerCycleAdvance($, prefs, anim)
    }
    if (e.reason === 'clear' || e.reason === 'resume') {
      $.ui.invalidate('ui.render')
    } else {
      picker.open = false
      if (anim.ticker) {
        anim.ticker.cancel()
        anim.ticker = null
      }
    }
    return next(e)
  })

  on('session.compact', async ($, e, next) => {
    const res = await next(e)
    if (
      prefs.cycle &&
      e.agentId === undefined &&
      e.trigger !== 'precompute' &&
      !('skip' in res)
    ) {
      if (anim.cycleArmed) {
        triggerCycleAdvance($, prefs, anim)
      }
      // After compaction, context drops back down; re-arm for the next full fill.
      anim.cycleArmed = true
      anim.lastPercent = null
    }
    return res
  }).catch((_, e, next) => next(e))

  on('prompt.autocomplete', async (_, e, next) => {
    const beneath = await next(e)
    const effective = resolveEffectivePrefs(prefs, anim.projectOverride)
    const mine = completeBarSuggestions(e.text, e.cursor, e.token, e.start, effective)
    if (mine.length === 0) return beneath
    return { suggestions: [...mine, ...beneath.suggestions] }
  })

  on('ui.key', { component: 'Prompt', key: 'tab' }, async ($, e, next) => {
    if (e.ctrl || e.shift || e.meta) return next(e)
    const box = await $.prompt.read()
    const beforeCursor = box.text.slice(0, box.cursor)
    const m = beforeCursor.match(/^(\s*\/bar\s+(?:.*\s+)?)([^\s]+)$/i)
    if (!m) return next(e)
    const prefixStart = m[1]!.length
    const token = m[2]!
    const effective = resolveEffectivePrefs(prefs, anim.projectOverride)
    const suggestions = completeBarSuggestions(box.text, box.cursor, token, prefixStart, effective)
    if (suggestions.length === 0) return next(e)
    const picked = suggestions[0]!
    const afterCursor = box.text.slice(box.cursor)
    const needsSpace =
      (picked.text === 'color' ||
        picked.text === 'context' ||
        picked.text === 'fill' ||
        picked.text === 'badge' ||
        picked.text === 'pos' ||
        picked.text === 'tps' ||
        picked.text === 'palette' ||
        picked.text === 'red' ||
        picked.text === 'cycle' ||
        picked.text === 'doppler' ||
        picked.text === 'phase' ||
        picked.text === 'telemetry' ||
        picked.text === 'taskbar' ||
        picked.text === 'preset' ||
        picked.text === 'save' ||
        picked.text === 'use') &&
      !/^\s/.test(afterCursor)
    const replacement = needsSpace ? `${picked.text} ` : picked.text
    const newText = `${box.text.slice(0, prefixStart)}${replacement}${afterCursor}`
    const newCursor = prefixStart + replacement.length
    if (newText === box.text && newCursor === box.cursor) return next(e)
    const filled = await $.prompt.fill({ text: newText, mode: 'replace', cursor: newCursor })
    if (filled.isFilled) return {}
    return next(e)
  })

  on('command.run', { command: 'bar' }, async ($, e) => {
    const envReady = loadEnvOnce($, anim, prefs, picker)
    const rawTrimmed = (e.args ?? '').trim()
    const rawArgs = rawTrimmed.toLowerCase()
    if (!rawArgs) {
      await envReady
      const opened = await openBarStudio($, anim, live, prefs, picker)
      if (opened) return {}
      return {
        text: formatPrefsSummary(
          resolveEffectivePrefs(prefs, anim.projectOverride),
          anim.colorFgBg,
          getAnimThemeEnv(anim),
        ),
      }
    }

    if (rawArgs === 'demo' || rawArgs === 'showcase' || rawArgs === 'play') {
      await envReady
      const opened = await openBarStudio($, anim, live, prefs, picker, true)
      if (opened) return {}
      return {
        text: '一键演示需在交互式终端打开 /bar 展板；独立终端可直接运行 aurora demo。',
      }
    }

    const TOP_LEVEL_CMDS: readonly string[] = [
      'bar',
      'demo',
      'showcase',
      ...BAR_ORDER,
      'context',
      'ctx',
      'fill',
      'drain',
      'used',
      'pixel',
      '8bit',
      'vector',
      'palette',
      'color',
      'preset',
      'theme',
      'opts',
      'save',
      'use',
      'code',
      'status',
      'doctor',
      'check',
      'list',
      'help',
      'random',
      'shuffle',
      'next',
      'cycle',
      'doppler',
      'phase',
      'telemetry',
      'taskbar',
      'reset',
      'badge',
      'pos',
      'tps',
      'red',
      'danger',
      ...BADGE_ORDER.filter((b) => b !== 'off'),
    ]

    const tokens = rawArgs.replace(/[\r\n;]+/g, ' ').trim().split(/\s+/).filter(Boolean)

    // Single-token interactive selectors & inspection commands (with unique prefix support)
    if (tokens.length === 1 && !tokens[0]!.includes('=') && !/^[vp]:/i.test(tokens[0]!)) {
      const singleCmd = resolveUniqueBarPrefix(tokens[0]!, TOP_LEVEL_CMDS) ?? tokens[0]!
      if (singleCmd === 'list' || singleCmd === 'help' || singleCmd === 'status') {
        await envReady
        await syncPrefsFromDisk($, anim, prefs, picker, false)
        return {
          text: formatPrefsSummary(
            resolveEffectivePrefs(prefs, anim.projectOverride),
            anim.colorFgBg,
            getAnimThemeEnv(anim),
          ),
        }
      }
      if (singleCmd === 'doctor' || singleCmd === 'check') {
        await envReady
        await syncPrefsFromDisk($, anim, prefs, picker, false)
        if (!anim.platform) {
          const info = await $.session.info().catch(() => null)
          if (info?.platform) anim.platform = info.platform
        }
        const prefsPath = resolvePrefsPath($, anim) ?? ''
        return {
          text: formatDoctorReport(
            resolveEffectivePrefs(prefs, anim.projectOverride),
            prefsPath,
            anim.platform,
            anim.colorFgBg,
            anim.projectOverride !== null,
            getAnimThemeEnv(anim),
          ),
        }
      }
      if (singleCmd === 'bar') {
        await envReady
        const opened = await openBarStudio($, anim, live, prefs, picker, false, 'bar')
        if (opened) return {}
        return {
          text: formatPrefsSummary(
            resolveEffectivePrefs(prefs, anim.projectOverride),
            anim.colorFgBg,
            getAnimThemeEnv(anim),
          ),
        }
      }
      if (singleCmd === 'palette' || singleCmd === 'color') {
        await envReady
        const opened = await openBarStudio($, anim, live, prefs, picker, false, 'color')
        if (opened) return {}
        return {
          text: formatPaletteList(
            resolveEffectivePrefs(prefs, anim.projectOverride),
            anim.colorFgBg,
            getAnimThemeEnv(anim),
          ),
        }
      }
      if (singleCmd === 'context' || singleCmd === 'ctx' || singleCmd === 'fill') {
        await envReady
        const opened = await openBarStudio($, anim, live, prefs, picker, false, 'context')
        if (opened) return {}
        return { text: formatFillList(resolveEffectivePrefs(prefs, anim.projectOverride)) }
      }
      if (singleCmd === 'preset' || tokens[0] === 'presets' || singleCmd === 'theme' || tokens[0] === 'themes') {
        await envReady
        const opened = await openBarStudio($, anim, live, prefs, picker, false, 'preset')
        if (opened) return {}
        return { text: formatPresetList() }
      }
      if (singleCmd === 'badge') {
        await envReady
        const opened = await openBarStudio($, anim, live, prefs, picker, false, 'badge')
        if (opened) return {}
        return {
          text: formatPrefsSummary(
            resolveEffectivePrefs(prefs, anim.projectOverride),
            anim.colorFgBg,
            getAnimThemeEnv(anim),
          ),
        }
      }
      if (singleCmd === 'tps') {
        await envReady
        const opened = await openBarStudio($, anim, live, prefs, picker, false, 'tps')
        if (opened) return {}
        return {
          text: formatPrefsSummary(
            resolveEffectivePrefs(prefs, anim.projectOverride),
            anim.colorFgBg,
            getAnimThemeEnv(anim),
          ),
        }
      }
      if (singleCmd === 'opts' || singleCmd === 'pos') {
        await envReady
        const opened = await openBarStudio($, anim, live, prefs, picker, false, 'opts')
        if (opened) return {}
        return {
          text: formatPrefsSummary(
            resolveEffectivePrefs(prefs, anim.projectOverride),
            anim.colorFgBg,
            getAnimThemeEnv(anim),
          ),
        }
      }
      if (singleCmd === 'code') {
        const eff = resolveEffectivePrefs(prefs, anim.projectOverride)
        const code = encodeRecipeCode(eff)
        return {
          text: `当前短配方码：${code}\n套用方式：/bar ${code}`,
        }
      }
      if (singleCmd === 'save' || singleCmd === 'use') {
        return { text: formatSavedList(prefs) }
      }
    }

    const parseBoolVal = (tok: string | undefined): boolean | 'toggle' | null => {
      if (!tok) return null
      const v = resolveUniqueBarPrefix(tok, ['on', 'off', 'true', 'false', 'toggle']) ?? tok
      if (v === 'on' || v === 'true' || v === '1') return true
      if (v === 'off' || v === 'false' || v === '0') return false
      if (v === 'toggle') return 'toggle'
      return null
    }

    const isKnownNextToken = (tok: string | undefined): boolean => {
      if (!tok) return true
      if (tok === '/bar' || tok === 'set' || tok === 'apply') return true
      if (tok.includes('=') || /^[vp]:/i.test(tok)) return true
      if (/^([1-9]|1[0-6])$/.test(tok)) return true
      return resolveUniqueBarPrefix(tok, TOP_LEVEL_CMDS) !== null
    }

    const clearOverrideKeys = (...keys: (keyof StyleFields)[]): void => {
      if (!anim.projectOverride) return
      for (const k of keys) {
        delete anim.projectOverride[k]
      }
      if (Object.keys(anim.projectOverride).length === 0) {
        anim.projectOverride = null
      }
    }

    let changed = false
    let explicitPhase = false
    let actionNote = ''
    const unknown: string[] = []

    const applyKeyValue = (rawKey: string, v: string, originalTok: string): boolean => {
      const k = rawKey.toLowerCase()
      if (k === 'bar') {
        const b = /^([1-9]|1[0-6])$/.test(v)
          ? BAR_ORDER[Number(v) - 1]
          : (resolveUniqueBarPrefix(v, BAR_ORDER) ?? v)
        if (b && (BAR_ORDER as readonly string[]).includes(b)) {
          prefs.bar = b as BarStyle
          if (!explicitPhase) prefs.phaseShift = false
          clearOverrideKeys('bar', ...(explicitPhase ? [] : (['phaseShift'] as const)))
          changed = true
          return true
        }
      } else if (k === 'badge') {
        const b = resolveUniqueBarPrefix(v, BADGE_ORDER) ?? v
        if ((BADGE_ORDER as readonly string[]).includes(b)) {
          prefs.badge = b as BadgeStyle
          clearOverrideKeys('badge')
          changed = true
          return true
        }
      } else if (k === 'pos' || k === 'badgepos') {
        const p = resolveUniqueBarPrefix(v, BADGE_POS_ORDER) ?? v
        if ((BADGE_POS_ORDER as readonly string[]).includes(p)) {
          prefs.badgePos = p as BadgePos
          clearOverrideKeys('badgePos')
          changed = true
          return true
        }
      } else if (k === 'tps' || k === 'tpsmeter') {
        const m = resolveUniqueBarPrefix(v, TPS_METER_ORDER) ?? v
        if ((TPS_METER_ORDER as readonly string[]).includes(m)) {
          prefs.tpsMeter = m as TpsMeterStyle
          clearOverrideKeys('tpsMeter')
          changed = true
          return true
        }
      } else if (k === 'fill' || k === 'barmode') {
        const fm = resolveUniqueBarPrefix(v, BAR_MODE_ORDER) ?? v
        if ((BAR_MODE_ORDER as readonly string[]).includes(fm)) {
          prefs.barMode = fm as BarMode
          clearOverrideKeys('barMode')
          changed = true
          return true
        }
      } else if (k === 'palette' || k === 'color') {
        const direct = normalizePalettePref(v)
        const resolved =
          direct ??
          normalizePalettePref(
            resolveUniqueBarPrefix(v, [...PALETTE_PREF_ORDER, ...Object.keys(PALETTE_ALIASES)]),
          )
        if (resolved) {
          prefs.palette = resolved
          clearOverrideKeys('palette')
          changed = true
          return true
        }
      } else if (k === 'red' || k === 'danger' || k === 'lowred') {
        const bv = parseBoolVal(v)
        if (bv !== null) {
          prefs.lowRed = bv === 'toggle' ? !prefs.lowRed : bv
          clearOverrideKeys('lowRed')
          changed = true
          return true
        }
      } else if (k === 'doppler') {
        const bv = parseBoolVal(v)
        if (bv !== null) {
          prefs.doppler = bv === 'toggle' ? !prefs.doppler : bv
          clearOverrideKeys('doppler')
          changed = true
          return true
        }
      } else if (k === 'phase' || k === 'phaseshift') {
        const bv = parseBoolVal(v)
        if (bv !== null) {
          prefs.phaseShift = bv === 'toggle' ? !prefs.phaseShift : bv
          explicitPhase = true
          clearOverrideKeys('phaseShift')
          changed = true
          return true
        }
      } else if (k === 'cycle') {
        const bv = parseBoolVal(v)
        if (bv !== null) {
          prefs.cycle = bv === 'toggle' ? !prefs.cycle : bv
          if (prefs.cycle) {
            anim.cycleArmed = anim.lastPercent === null || anim.lastPercent < CYCLE_TRIGGER_PCT
          }
          clearOverrideKeys('cycle')
          changed = true
          return true
        }
      } else if (k === 'pixel' || k === '8bit') {
        const bv = parseBoolVal(v)
        if (bv !== null) {
          prefs.pixel = bv === 'toggle' ? !prefs.pixel : bv
          clearOverrideKeys('pixel')
          changed = true
          return true
        }
      } else if (k === 'telemetry') {
        const bv = parseBoolVal(v)
        if (bv !== null) {
          prefs.telemetry = bv === 'toggle' ? !prefs.telemetry : bv
          clearOverrideKeys('telemetry')
          changed = true
          return true
        }
      } else if (k === 'taskbar') {
        const bv = parseBoolVal(v)
        if (bv !== null) {
          prefs.taskbar = bv === 'toggle' ? !prefs.taskbar : bv
          clearOverrideKeys('taskbar')
          changed = true
          return true
        }
      } else if (k === 'style' || k === 'font') {
        if (v === 'pixel' || v === '8bit') {
          prefs.pixel = true
          clearOverrideKeys('pixel')
          changed = true
          return true
        }
        if (v === 'vector' || v === 'vec' || v === 'lab') {
          prefs.pixel = false
          clearOverrideKeys('pixel')
          changed = true
          return true
        }
      } else if (k === 'preset' || k === 'theme') {
        const kit = findPresetKit(v)
        if (kit) {
          Object.assign(prefs, kit.prefs)
          explicitPhase = kit.prefs.phaseShift
          anim.projectOverride = null
          changed = true
          return true
        }
      }
      unknown.push(originalTok)
      return false
    }

    const applyBoolClause = (
      field: PickerOptToggleKey,
      idx: number,
      rawTok: string,
      bareValue: boolean,
      onApplied?: () => void,
    ): number => {
      const nextTok = tokens[idx + 1]
      const bv = parseBoolVal(nextTok)
      if (bv !== null) {
        prefs[field] = bv === 'toggle' ? !prefs[field] : bv
        clearOverrideKeys(field)
        changed = true
        onApplied?.()
        return idx + 2
      }
      if (isKnownNextToken(nextTok)) {
        prefs[field] = bareValue
        clearOverrideKeys(field)
        changed = true
        onApplied?.()
        return idx + 1
      }
      unknown.push(`${rawTok} ${nextTok}`)
      return idx + 2
    }

    let i = 0
    while (i < tokens.length) {
      const rawTok = tokens[i]!
      if (rawTok === '/bar' || rawTok === 'set' || rawTok === 'apply') {
        i += 1
        continue
      }

      // Short recipe code: e.g. P:chirp/pulsar-m/gauge/rd@glacier
      if (/^[vp]:/i.test(rawTok)) {
        const decoded = decodeRecipeCode(rawTok)
        if (decoded) {
          Object.assign(prefs, decoded)
          explicitPhase = Boolean(decoded.phaseShift)
          anim.projectOverride = null
          changed = true
          actionNote = `（配方码 ${encodeRecipeCode(prefs)}）`
        } else {
          unknown.push(rawTok)
        }
        i += 1
        continue
      }

      const eqIdx = rawTok.indexOf('=')
      if (eqIdx > 0 && eqIdx < rawTok.length - 1) {
        applyKeyValue(rawTok.slice(0, eqIdx), rawTok.slice(eqIdx + 1), rawTok)
        i += 1
        continue
      }

      const cmd = /^([1-9]|1[0-6])$/.test(rawTok)
        ? rawTok
        : (resolveUniqueBarPrefix(rawTok, TOP_LEVEL_CMDS) ?? rawTok)

      if (cmd === 'preset' || cmd === 'theme') {
        const kitName = tokens[i + 1]
        if (kitName) {
          applyKeyValue('preset', kitName, `${rawTok} ${kitName}`)
          i += 2
        } else {
          unknown.push(rawTok)
          i += 1
        }
      } else if (cmd === 'fill' || cmd === 'context' || cmd === 'ctx') {
        const modeArg = tokens[i + 1]
        if (modeArg) {
          const resolvedMode = resolveUniqueBarPrefix(modeArg, ['drain', 'used', 'doppler', 'phase']) ?? modeArg
          if (resolvedMode === 'drain' || resolvedMode === 'used') {
            applyKeyValue('fill', resolvedMode, `${rawTok} ${modeArg}`)
            i += 2
          } else if (resolvedMode === 'doppler') {
            prefs.doppler = true
            prefs.phaseShift = false
            clearOverrideKeys('doppler', 'phaseShift')
            changed = true
            i += 2
          } else if (resolvedMode === 'phase') {
            prefs.phaseShift = true
            prefs.doppler = false
            clearOverrideKeys('phaseShift', 'doppler')
            changed = true
            i += 2
          } else {
            applyKeyValue('fill', modeArg, `${rawTok} ${modeArg}`)
            i += 2
          }
        } else {
          unknown.push(rawTok)
          i += 1
        }
      } else if (cmd === 'drain' || cmd === 'used') {
        prefs.barMode = cmd as BarMode
        clearOverrideKeys('barMode')
        changed = true
        i += 1
      } else if (cmd === 'palette' || cmd === 'color') {
        const palArg = tokens[i + 1]
        if (palArg) {
          applyKeyValue('palette', palArg, `${rawTok} ${palArg}`)
          i += 2
        } else {
          unknown.push(rawTok)
          i += 1
        }
      } else if (cmd === 'save') {
        const slotRaw = tokens[i + 1]
        if (slotRaw && SLOT_NAME_RE.test(slotRaw)) {
          const slotName = slotRaw.toLowerCase()
          const snapshot = extractStyleFields(resolveEffectivePrefs(prefs, anim.projectOverride))
          prefs.saved = { ...prefs.saved, [slotName]: snapshot }
          changed = true
          actionNote = `（已保存收藏槽 "${slotName}" · ${encodeRecipeCode(snapshot)}）`
          i += 2
        } else {
          unknown.push(slotRaw ? `${rawTok} ${slotRaw}` : rawTok)
          i += slotRaw ? 2 : 1
        }
      } else if (cmd === 'use') {
        const slotRaw = tokens[i + 1]
        const savedKeys = Object.keys(prefs.saved)
        const matched = slotRaw ? (resolveUniqueBarPrefix(slotRaw, savedKeys) ?? slotRaw.toLowerCase()) : null
        const slot = matched ? prefs.saved[matched] : undefined
        if (slot && matched) {
          Object.assign(prefs, extractStyleFields(slot))
          explicitPhase = slot.phaseShift
          anim.projectOverride = null
          changed = true
          actionNote = `（已套用收藏槽 "${matched}"）`
          i += 2
        } else {
          unknown.push(slotRaw ? `${rawTok} ${slotRaw}` : rawTok)
          i += slotRaw ? 2 : 1
        }
      } else if (cmd === 'random' || cmd === 'shuffle') {
        randomizePrefs(prefs, Date.now() + Math.floor(anim.phase * 1000))
        explicitPhase = false
        anim.projectOverride = null
        changed = true
        i += 1
      } else if (cmd === 'next') {
        advanceBarStyle(prefs)
        if (!explicitPhase) prefs.phaseShift = false
        clearOverrideKeys('bar', ...(explicitPhase ? [] : (['phaseShift'] as const)))
        changed = true
        i += 1
      } else if (cmd === 'reset') {
        Object.assign(prefs, extractStyleFields(createDefaultPrefs()))
        anim.cycleArmed = true
        anim.projectOverride = null
        explicitPhase = false
        changed = true
        i += 1
      } else if (/^([1-9]|1[0-6])$/.test(cmd) || (BAR_ORDER as readonly string[]).includes(cmd)) {
        applyKeyValue('bar', cmd, rawTok)
        i += 1
      } else if (cmd === 'badge') {
        i += 1
        let consumed = 0
        let hasStyle = false
        let hasPos = false
        while (i < tokens.length && consumed < 2) {
          const nextRaw = tokens[i]!
          if (nextRaw.includes('=') || nextRaw === '/bar' || /^[vp]:/i.test(nextRaw)) break
          // Slot priority: exact badge -> exact pos -> unique prefix in BADGE_ORDER first (resolves r->radar, m->magnet) -> unique prefix in BADGE_POS_ORDER
          let matchedStyle: BadgeStyle | null = null
          let matchedPos: BadgePos | null = null
          if (!hasStyle && (BADGE_ORDER as readonly string[]).includes(nextRaw)) {
            matchedStyle = nextRaw as BadgeStyle
          } else if (!hasPos && (BADGE_POS_ORDER as readonly string[]).includes(nextRaw)) {
            matchedPos = nextRaw as BadgePos
          } else if (!hasStyle) {
            const sb = resolveUniqueBarPrefix(nextRaw, BADGE_ORDER)
            if (sb) {
              matchedStyle = sb as BadgeStyle
            } else if (!hasPos) {
              const sp = resolveUniqueBarPrefix(nextRaw, BADGE_POS_ORDER)
              if (sp) matchedPos = sp as BadgePos
            }
          } else if (!hasPos) {
            const sp = resolveUniqueBarPrefix(nextRaw, BADGE_POS_ORDER)
            if (sp) matchedPos = sp as BadgePos
          }

          if (matchedStyle) {
            prefs.badge = matchedStyle
            clearOverrideKeys('badge')
            hasStyle = true
            changed = true
            consumed += 1
            i += 1
          } else if (matchedPos) {
            prefs.badgePos = matchedPos
            clearOverrideKeys('badgePos')
            hasPos = true
            changed = true
            consumed += 1
            i += 1
          } else {
            break
          }
        }
        if (consumed === 0) unknown.push(rawTok)
      } else if (cmd === 'pos') {
        const nextRaw = tokens[i + 1]
        if (nextRaw) {
          applyKeyValue('pos', nextRaw, `${rawTok} ${nextRaw}`)
          i += 2
        } else {
          unknown.push(rawTok)
          i += 1
        }
      } else if ((BADGE_ORDER as readonly string[]).includes(cmd)) {
        prefs.badge = cmd as BadgeStyle
        clearOverrideKeys('badge')
        changed = true
        i += 1
        const nextRaw = tokens[i]
        if (nextRaw && !nextRaw.includes('=')) {
          const pos = resolveUniqueBarPrefix(nextRaw, BADGE_POS_ORDER) ?? nextRaw
          if ((BADGE_POS_ORDER as readonly string[]).includes(pos)) {
            prefs.badgePos = pos as BadgePos
            clearOverrideKeys('badgePos')
            i += 1
          }
        }
      } else if (cmd === 'tps') {
        const nextRaw = tokens[i + 1]
        if (nextRaw) {
          applyKeyValue('tps', nextRaw, `${rawTok} ${nextRaw}`)
          i += 2
        } else {
          unknown.push(rawTok)
          i += 1
        }
      } else if (cmd === 'red' || cmd === 'danger') {
        i = applyBoolClause('lowRed', i, rawTok, !prefs.lowRed)
      } else if (cmd === 'cycle') {
        i = applyBoolClause('cycle', i, rawTok, !prefs.cycle, () => {
          if (prefs.cycle) {
            anim.cycleArmed = anim.lastPercent === null || anim.lastPercent < CYCLE_TRIGGER_PCT
          }
        })
      } else if (cmd === 'doppler') {
        i = applyBoolClause('doppler', i, rawTok, !prefs.doppler)
      } else if (cmd === 'pixel' || cmd === '8bit') {
        i = applyBoolClause('pixel', i, rawTok, true)
      } else if (cmd === 'vector') {
        prefs.pixel = false
        clearOverrideKeys('pixel')
        changed = true
        i += 1
      } else if (cmd === 'phase') {
        i = applyBoolClause('phaseShift', i, rawTok, !prefs.phaseShift, () => {
          explicitPhase = true
        })
      } else if (cmd === 'telemetry') {
        i = applyBoolClause('telemetry', i, rawTok, !prefs.telemetry)
      } else if (cmd === 'taskbar') {
        i = applyBoolClause('taskbar', i, rawTok, !prefs.taskbar)
      } else {
        unknown.push(rawTok)
        i += 1
      }
    }

    if (!changed) {
      await envReady
      return {
        text: `未识别参数 "${e.args}"。\n${formatPrefsSummary(resolveEffectivePrefs(prefs, anim.projectOverride), anim.colorFgBg, getAnimThemeEnv(anim))}`,
      }
    }

    if (picker.open) {
      picker.backup = clonePrefs(prefs)
      picker.index = pickerSelectedIndexForTab(picker.tab, prefs)
      clampPickerScroll(picker)
    }
    await savePrefs($, prefs, anim)
    $.ui.invalidate('ui.render')
    const warnSuffix = unknown.length > 0 ? `（已忽略未识别项：${unknown.join(' ')}）` : ''
    return {
      text: `已切换：画风=${prefs.pixel ? '8-BIT像素' : '矢量'} · 色板=${prefs.palette} · 方向=${BAR_MODE_LABELS[prefs.barMode]}(${prefs.barMode}) · 进度条=${BAR_LABELS[prefs.bar]}(${prefs.bar}) · 徽章=${BADGE_LABELS[prefs.badge]}(${prefs.badge}/${prefs.badgePos}) · TPS仪=${TPS_METER_LABELS[prefs.tpsMeter]}(${prefs.tpsMeter}) · 残血告警=${prefs.lowRed ? '开' : '关'} · 满载轮换=${prefs.cycle ? '开' : '关'} · 多普勒=${prefs.doppler ? '开' : '关'} · 相变=${prefs.phaseShift ? '开' : '关'}${actionNote}${warnSuffix}`,
    }
  })

  on('ui.close', { id: BAR_PANE_ID }, ($, e, next) => {
    if (picker.open) {
      if (!picker.committed) {
        Object.assign(prefs, clonePrefs(picker.backup))
      }
      picker.open = false
      $.ui.invalidate('ui.render')
    }
    return next(e)
  }).catch((_, e, next) => next(e))

  on('ui.scroll', { requestId: BAR_PANE_ID }, ($, e, next) => {
    if (!picker.open) return next(e)
    const dir = e.by > 0 ? 1 : e.by < 0 ? -1 : 0
    if (dir !== 0) {
      movePickerCursor(picker, prefs, dir)
      $.ui.invalidate('ui.render')
    }
    return {}
  }).catch((_, e, next) => next(e))

  on('ui.key', { component: 'Pane', requestId: BAR_PANE_ID }, ($, e, next) => {
    if (!picker.open) return next(e)
    if (e.ctrl || e.meta) return next(e)
    const outcome = stepPickerKey(picker, prefs, e.key, Boolean(e.shift))
    if (outcome === 'redraw') {
      $.ui.invalidate('ui.render')
      return {}
    }
    if (outcome === 'confirm') {
      confirmAndCloseBarStudio($, anim, prefs, picker)
      return {}
    }
    if (outcome === 'cancel') {
      cancelAndCloseBarStudio($, prefs, picker)
      return {}
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: BAR_PANE_ID }, ($, e, next) => {
    if (e.surface !== 'terminal' || !picker.open) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const pal = getActivePalette(prefs.palette, anim.colorFgBg, getAnimThemeEnv(anim))
    const activePalId = resolvePaletteId(prefs.palette, anim.colorFgBg, getAnimThemeEnv(anim))
    const isLightPal = activePalId === 'latte'
    const liftForBackdrop = (rgb: Rgb, amount: number): Rgb =>
      isLightPal ? lerpRgb(rgb, [30, 32, 48], amount) : lerpRgb(rgb, [248, 250, 255], amount)
    const paneFocusAccent = isLightPal ? pal.teal : lerpRgb(pal.teal, pal.barTip, 0.18)
    const paneFocusPtr = isLightPal ? pal.teal : pal.barTip
    const paneFocusName = isLightPal
      ? pal.blue
      : activePalId === 'mono'
        ? pal.barTip
        : paneFocusAccent
    const paneFocusSlug = isLightPal
      ? pal.barTip
      : activePalId === 'mono'
        ? pal.effortFg
        : pal.barTip
    const paneItemName = isLightPal ? pal.model : lerpRgb(pal.modelSub, pal.model, 0.65)
    const paneDim = liftForBackdrop(pal.dim, 0.34)
    const paneMuted = liftForBackdrop(pal.dim, 0.48)
    const paneTabInactive = liftForBackdrop(pal.modelSub, 0.24)
    const paneRule = liftForBackdrop(pal.rule, 0.38)
    const rawCols = e.props.bodyColumns && e.props.bodyColumns > 0 ? e.props.bodyColumns : 80
    const cols = Math.max(30, Math.min(136, rawCols))
    const rule = '─'.repeat(cols)
    const dashed = '╌'.repeat(cols)
    const previewLabelTag = ' 实时预览 '
    const previewTailDash = '╌'.repeat(Math.max(2, cols - 2 - displayWidth(previewLabelTag)))
    const phase = anim.phase
    const stage = PICKER_PREVIEW_STAGES[picker.previewStage]!
    const demoSample = picker.demoActive ? sampleDemoTelemetry(picker.demoTick) : null
    const previewPct = demoSample ? demoSample.pct : stage.pct
    const previewTps = demoSample ? demoSample.tps : stage.tps
    const previewAvg = demoSample ? demoSample.avg : stage.avg
    const previewActive = demoSample ? demoSample.active : true
    const previewLabel = demoSample ? `${demoSample.label} (${demoSample.phaseTag})` : stage.label
    const recipeCode = encodeRecipeCode(prefs)
    const wideGrid = cols >= 90
    const sepW = 3
    const leftColW = wideGrid ? Math.floor((cols - sepW) / 2) : cols
    const rightColW = wideGrid ? cols - sepW - leftColW : 0

    const renderPlainSpans = (spans: readonly Span[]) =>
      spans.map((s) => (
        <Text color={rgbHex(s.rgb)} weight={s.bold ? 'semibold' : undefined} wrap="clip">
          {s.text}
        </Text>
      ))

    // 1. Header + Tabs + Common Commands Cheatsheet Row
    const useFullTabLabels = cols >= 84
    const tabGap = cols >= 96 ? '  ' : ' '
    const tabNodes = PICKER_TABS.map((t, idx) => {
      const active = t === picker.tab
      const tabTitle = useFullTabLabels ? PICKER_TAB_LABELS[t] : PICKER_TAB_SHORT_LABELS[t]
      const label = active ? `[${tabTitle}]` : ` ${tabTitle} `
      return (
        <Text
          color={active ? rgbHex(paneFocusAccent) : rgbHex(paneTabInactive)}
          weight={active ? 'semibold' : undefined}
          wrap="clip"
        >
          {idx > 0 ? tabGap : ''}
          {label}
        </Text>
      )
    })

    const headerCmdCandidates = picker.demoActive
      ? [
          '演示中 · 再按 d 停止 · v 像素/矢量 · f 方向(满血/已用) · c 切色板 · 1-7 套装 · s 盲盒',
          '演示中 · d 停止 · v 像素/矢量 · f 方向 · c 色板 · 1-7 套装',
          '演示中 · d 停 · v 像素/矢量 · f 方向 · c 色板',
          '演示中 · d 停 · v 像素 · f 方向',
        ]
      : [
          '按 d 一键演示 · v 像素/矢量 · f 方向(满血/已用) · c 切色板 · 1-7 套装 · s 盲盒 · p 负载',
          '按 d 一键演示 · v 像素/矢量 · f 方向 · c 色板 · 1-7 套装 · s 盲盒 · p 负载',
          '按 d 一键演示 · v 像素/矢量 · f 方向 · c 色板 · 1-7 套装',
          'd 演示 · v 像素 · f 方向 · c 色板',
        ]
    const headerCmdLine =
      headerCmdCandidates.find((c) => displayWidth(c) <= Math.max(20, cols - 2)) ??
      truncateDisplay(headerCmdCandidates[headerCmdCandidates.length - 1]!, Math.max(20, cols - 2))

    // 2. Flat row-by-row renderer (zero nested column-in-row for 100% deterministic Pane layout).
    // Wide terminals (cols >= 90) show ALL items at once in a crisp 2-column × 8-row gallery!
    const total = pickerItemCount(picker.tab)
    const renderCellParts = (tab: PickerTab, idx: number, cellW: number) => {
      if (idx < 0 || idx >= total) {
        return (
          <Box flexDirection="row" width={cellW} flexShrink={0}>
            <Text color={rgbHex(paneDim)} wrap="clip">
              {' '.repeat(cellW)}
            </Text>
          </Box>
        )
      }
      const focused = idx === picker.index
      const pointer = focused ? '▸ ' : '  '
      const ptrColor = focused ? rgbHex(paneFocusPtr) : rgbHex(paneDim)
      const nameColor = focused ? rgbHex(paneFocusName) : rgbHex(paneItemName)
      const slugColor = focused ? rgbHex(paneFocusSlug) : rgbHex(paneDim)

      if (tab === 'bar') {
        const b = BAR_ORDER[idx]!
        const active = b === prefs.bar
        const num = String(idx + 1).padStart(2, '0')
        const mark = active ? '✓' : ' '
        const labelW = cellW >= 54 ? 20 : cellW >= 44 ? 17 : 14
        const slugW = cellW >= 54 ? 9 : cellW >= 44 ? 8 : 7
        const label = padDisplay(truncateDisplay(`${num} ${BAR_LABELS[b]}`, labelW - 1), labelW)
        const slug = padDisplay(truncateDisplay(b, slugW - 1), slugW)
        const usedW = 4 + labelW + slugW
        const miniBarW = Math.max(4, Math.min(18, cellW - usedW))
        const tailPad = Math.max(0, cellW - usedW - miniBarW)
        const barSpans = buildBarSpans(
          previewPct,
          miniBarW,
          phase,
          b,
          prefs.lowRed,
          prefs.doppler,
          false,
          prefs.pixel,
          pal,
          prefs.barMode,
        )
        return (
          <Box flexDirection="row" width={cellW} flexShrink={0}>
            <Text color={ptrColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {pointer}
            </Text>
            <Text color={active ? rgbHex(pal.effortFg) : rgbHex(paneDim)} weight={active ? 'semibold' : undefined} wrap="clip">
              {mark}{' '}
            </Text>
            <Text color={nameColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {label}
            </Text>
            <Text color={slugColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {slug}
            </Text>
            {renderPlainSpans(barSpans)}
            <Text color={rgbHex(paneDim)} wrap="clip">
              {' '.repeat(tailPad)}
            </Text>
          </Box>
        )
      }

      if (tab === 'color') {
        const pId = PALETTE_PREF_ORDER[idx]!
        const active = pId === prefs.palette
        const mark = active ? '✓' : ' '
        const resolvedForRow = resolvePaletteId(pId, anim.colorFgBg, getAnimThemeEnv(anim))
        const rowPal = PALETTES[resolvedForRow]
        const swatchStops: readonly Rgb[] = [
          rowPal.barStops[0] ?? rowPal.teal,
          rowPal.barStops[1] ?? rowPal.blue,
          rowPal.barStops[2] ?? rowPal.green,
          rowPal.barStops[3] ?? rowPal.orange,
          rowPal.barTip,
        ]
        const slugW = 10
        const labelW = cellW >= 68 ? 14 : 12
        const barW = cellW >= 82 ? 12 : cellW >= 62 ? 8 : 0
        const swatchW = 11
        const usedW = 4 + swatchW + slugW + labelW + (barW > 0 ? barW + 2 : 0)
        const descRoom = Math.max(0, cellW - usedW)
        const slug = padDisplay(truncateDisplay(pId, slugW - 1), slugW)
        const label = padDisplay(truncateDisplay(PALETTE_LABELS[pId], labelW - 1), labelW)
        const descRaw =
          pId === 'auto'
            ? `${PALETTE_DESCS[pId]}（当前 → ${PALETTE_LABELS[resolvedForRow]}）`
            : PALETTE_DESCS[pId]
        const descText = descRoom > 0 ? padDisplay(truncateDisplay(descRaw, descRoom), descRoom) : ''
        const sampleBar =
          barW > 0
            ? buildBarSpans(
                previewPct,
                barW,
                phase,
                prefs.bar,
                false,
                false,
                false,
                prefs.pixel,
                rowPal,
                prefs.barMode,
              )
            : null
        return (
          <Box flexDirection="row" width={cellW} flexShrink={0}>
            <Text color={ptrColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {pointer}
            </Text>
            <Text color={active ? rgbHex(pal.effortFg) : rgbHex(paneDim)} weight={active ? 'semibold' : undefined} wrap="clip">
              {mark}{' '}
            </Text>
            {swatchStops.map((rgb) => (
              <Text color={rgbHex(rgb)} wrap="clip">
                {'● '}
              </Text>
            ))}
            <Text color={rgbHex(paneDim)} wrap="clip">
              {' '}
            </Text>
            <Text color={slugColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {slug}
            </Text>
            <Text color={nameColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {label}
            </Text>
            {sampleBar ? renderPlainSpans(sampleBar) : null}
            {sampleBar ? (
              <Text color={rgbHex(paneDim)} wrap="clip">
                {'  '}
              </Text>
            ) : null}
            <Text color={focused ? rgbHex(paneMuted) : rgbHex(paneDim)} wrap="clip">
              {descText}
            </Text>
          </Box>
        )
      }

      if (tab === 'context') {
        const ctxItem = PICKER_CONTEXT_ITEMS[idx]!
        const active =
          ctxItem.barMode === prefs.barMode &&
          ctxItem.doppler === prefs.doppler &&
          ctxItem.phaseShift === prefs.phaseShift
        const mark = active ? '✓' : ' '
        const barW = cellW >= 78 ? 14 : cellW >= 58 ? 10 : 8
        const labelW = cellW >= 78 ? 24 : cellW >= 58 ? 20 : 16
        const usedW = 4 + barW + 2 + labelW
        const descRoom = Math.max(0, cellW - usedW)
        const label = padDisplay(truncateDisplay(ctxItem.label, labelW - 1), labelW)
        const descText = descRoom > 0 ? padDisplay(truncateDisplay(ctxItem.desc, descRoom), descRoom) : ''
        const sampleBar = buildBarSpans(
          previewPct,
          barW,
          phase,
          prefs.bar,
          prefs.lowRed,
          ctxItem.doppler,
          ctxItem.phaseShift,
          prefs.pixel,
          pal,
          ctxItem.barMode,
        )
        return (
          <Box flexDirection="row" width={cellW} flexShrink={0}>
            <Text color={ptrColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {pointer}
            </Text>
            <Text color={active ? rgbHex(pal.effortFg) : rgbHex(paneDim)} weight={active ? 'semibold' : undefined} wrap="clip">
              {mark}{' '}
            </Text>
            {renderPlainSpans(sampleBar)}
            <Text color={rgbHex(paneDim)} wrap="clip">
              {'  '}
            </Text>
            <Text color={nameColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {label}
            </Text>
            <Text color={focused ? rgbHex(paneMuted) : rgbHex(paneDim)} wrap="clip">
              {descText}
            </Text>
          </Box>
        )
      }

      if (tab === 'preset') {
        const kit = PRESET_KITS[idx]!
        const active =
          kit.prefs.bar === prefs.bar &&
          kit.prefs.badge === prefs.badge &&
          kit.prefs.tpsMeter === prefs.tpsMeter &&
          kit.prefs.pixel === prefs.pixel
        const mark = active ? '✓' : ' '
        const kitBadge = kit.prefs.badge === 'off' ? '• ' : padDisplay(buildBadgeGlyph(kit.prefs.badge, anim.atomPhase, kit.prefs.pixel), 2)
        const kitBadgeCol = kit.prefs.badge === 'off' ? paneDim : badgeColor(kit.prefs.badge, pal)
        const idW = 8
        const nameW = cellW >= 78 ? 16 : 14
        const barW = cellW >= 74 ? 12 : 8
        const usedW = 7 + idW + nameW + 3 + barW + 2
        const descRoom = Math.max(0, cellW - usedW)
        const sampleBar = buildBarSpans(
          previewPct,
          barW,
          phase,
          kit.prefs.bar,
          kit.prefs.lowRed,
          kit.prefs.doppler,
          kit.prefs.phaseShift,
          kit.prefs.pixel,
          pal,
          prefs.barMode,
        )
        return (
          <Box flexDirection="row" width={cellW} flexShrink={0}>
            <Text color={ptrColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {pointer}
            </Text>
            <Text color={active ? rgbHex(pal.effortFg) : rgbHex(paneDim)} weight={active ? 'semibold' : undefined} wrap="clip">
              {mark}{' '}
            </Text>
            <Text color={rgbHex(pal.yellow)} weight="semibold" wrap="clip">
              {`${idx + 1}. `}
            </Text>
            <Text color={slugColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {padDisplay(truncateDisplay(kit.id, idW - 1), idW)}
            </Text>
            <Text color={nameColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {padDisplay(truncateDisplay(kit.name, nameW - 1), nameW)}
            </Text>
            <Text color={rgbHex(kitBadgeCol)} wrap="clip">
              {kitBadge}{' '}
            </Text>
            {renderPlainSpans(sampleBar)}
            <Text color={rgbHex(paneDim)} wrap="clip">
              {'  '}
            </Text>
            <Text color={focused ? rgbHex(paneMuted) : rgbHex(paneDim)} wrap="clip">
              {descRoom > 0 ? padDisplay(truncateDisplay(kit.desc, descRoom), descRoom) : ''}
            </Text>
          </Box>
        )
      }

      if (tab === 'badge') {
        const b = BADGE_ORDER[idx]!
        const active = b === prefs.badge
        const mark = active ? '✓' : ' '
        const glyph = b === 'off' ? '• ' : padDisplay(buildBadgeGlyph(b, anim.atomPhase, prefs.pixel), 2)
        const gCol = b === 'off' ? paneDim : badgeColor(b, pal)
        const labelW = cellW >= 50 ? 18 : 15
        const slugW = cellW >= 50 ? 10 : 9
        const label = padDisplay(truncateDisplay(BADGE_LABELS[b], labelW - 1), labelW)
        const slug = padDisplay(truncateDisplay(b, slugW - 1), slugW)
        const widthTag = b === 'off' ? '无' : displayWidth(buildBadgeGlyph(b, 0)) >= 2 ? '2格无缝' : '1格紧凑'
        const remW = Math.max(0, cellW - (8 + labelW + slugW))
        const tagText = remW > 0 ? padDisplay(truncateDisplay(widthTag, remW), remW) : ''
        return (
          <Box flexDirection="row" width={cellW} flexShrink={0}>
            <Text color={ptrColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {pointer}
            </Text>
            <Text color={active ? rgbHex(pal.effortFg) : rgbHex(paneDim)} weight={active ? 'semibold' : undefined} wrap="clip">
              {mark}{' '}
            </Text>
            <Text color={rgbHex(gCol)} wrap="clip">
              {glyph}{'  '}
            </Text>
            <Text color={nameColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {label}
            </Text>
            <Text color={slugColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {slug}
            </Text>
            <Text color={focused ? rgbHex(paneMuted) : rgbHex(paneDim)} wrap="clip">
              {tagText}
            </Text>
          </Box>
        )
      }

      if (tab === 'tps') {
        const m = TPS_METER_ORDER[idx]!
        const active = m === prefs.tpsMeter
        const mark = active ? '✓' : ' '
        const meter = buildTpsMeterSpan(m, previewActive, previewTps, anim.ecgPhase, tpsColor(String(previewTps), pal), prefs.pixel, pal)
        const meterPad = meter ? ' '.repeat(Math.max(0, 5 - meter.width)) : '     '
        const labelW = cellW >= 46 ? 18 : 15
        const slugW = Math.max(6, cellW - (9 + labelW))
        const label = padDisplay(truncateDisplay(TPS_METER_LABELS[m], labelW - 1), labelW)
        const slug = padDisplay(truncateDisplay(m, slugW), slugW)
        return (
          <Box flexDirection="row" width={cellW} flexShrink={0}>
            <Text color={ptrColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {pointer}
            </Text>
            <Text color={active ? rgbHex(pal.effortFg) : rgbHex(paneDim)} weight={active ? 'semibold' : undefined} wrap="clip">
              {mark}{' '}
            </Text>
            {meter ? (
              <Text color={rgbHex(meter.span.rgb)} wrap="clip">
                {meter.span.text}
                {meterPad}
              </Text>
            ) : (
              <Text color={rgbHex(paneDim)} wrap="clip">
                {'--   '}
              </Text>
            )}
            <Text color={nameColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {label}
            </Text>
            <Text color={slugColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {slug}
            </Text>
          </Box>
        )
      }

      const item = PICKER_OPTS_ITEMS[idx]!
      const isPos = item.kind === 'pos'
      const isPal = item.kind === 'palette'
      const isBarMode = item.kind === 'barMode'
      const active = isPos
        ? prefs.badgePos === item.key
        : isPal || isBarMode
          ? true
          : Boolean(prefs[item.key as PickerOptToggleKey])
      const pill = isPos
        ? active
          ? ' ●  '
          : ' ○  '
        : isPal
          ? padDisplay(`[${prefs.palette}]`, 11)
          : isBarMode
            ? padDisplay(`[${prefs.barMode}]`, 8)
            : active
              ? '[开] '
              : '[关] '
      const pillCol = isPal || isBarMode ? rgbHex(paneFocusAccent) : active ? rgbHex(pal.green) : rgbHex(paneDim)
      const pillW = isPal ? 11 : isBarMode ? 8 : isPos ? 4 : 5
      const maxLabelW = wideGrid ? Math.min(25, Math.max(12, cellW - pillW - 2)) : Math.min(28, Math.max(10, cellW - pillW - 3))
      const label = padDisplay(truncateDisplay(item.label, maxLabelW - 1), maxLabelW)
      const descRoom = Math.max(0, cellW - (2 + pillW + maxLabelW))
      const descText = descRoom > 0 ? padDisplay(truncateDisplay(item.desc, descRoom), descRoom) : ''
      return (
        <Box flexDirection="row" width={cellW} flexShrink={0}>
          <Text color={ptrColor} weight={focused ? 'semibold' : undefined} wrap="clip">
            {pointer}
          </Text>
          <Text color={pillCol} weight={active ? 'semibold' : undefined} wrap="clip">
            {pill}
          </Text>
          <Text color={nameColor} weight={focused ? 'semibold' : undefined} wrap="clip">
            {label}
          </Text>
          <Text color={focused ? rgbHex(paneMuted) : rgbHex(paneDim)} wrap="clip">
            {descText}
          </Text>
        </Box>
      )
    }

    const renderPresetSideRow = (rowIdx: number, cellW: number) => {
      if (rowIdx === 0) {
        return (
          <Box flexDirection="row" width={cellW} flexShrink={0}>
            <Text color={rgbHex(paneFocusAccent)} weight="semibold" wrap="clip">
              {padDisplay(truncateDisplay('精选套装（按数字 1-7 秒换 · s 盲盒）', cellW), cellW)}
            </Text>
          </Box>
        )
      }
      const kit = PRESET_KITS[rowIdx - 1]
      if (!kit) {
        return (
          <Box flexDirection="row" width={cellW} flexShrink={0}>
            <Text color={rgbHex(paneDim)} wrap="clip">
              {' '.repeat(cellW)}
            </Text>
          </Box>
        )
      }
      const idW = 8
      const nameW = Math.min(16, Math.max(10, cellW - 12))
      const descW = Math.max(0, cellW - (3 + idW + nameW))
      return (
        <Box flexDirection="row" width={cellW} flexShrink={0}>
          <Text color={rgbHex(pal.yellow)} weight="semibold" wrap="clip">
            {`${rowIdx}. `}
          </Text>
          <Text color={rgbHex(pal.blue)} weight="semibold" wrap="clip">
            {padDisplay(truncateDisplay(kit.id, idW - 1), idW)}
          </Text>
          <Text color={rgbHex(paneItemName)} wrap="clip">
            {padDisplay(truncateDisplay(kit.name, nameW - 1), nameW)}
          </Text>
          <Text color={rgbHex(paneDim)} wrap="clip">
            {descW > 0 ? padDisplay(truncateDisplay(kit.desc, descW), descW) : ''}
          </Text>
        </Box>
      )
    }

    const singleColTab = picker.tab === 'color' || picker.tab === 'context' || picker.tab === 'preset'
    const useTwoColGrid = wideGrid && !singleColTab
    const listRows = []
    const end = useTwoColGrid ? total : Math.min(total, picker.scroll + PICKER_VIEW_ROWS)
    if (useTwoColGrid) {
      const leftCount =
        picker.tab === 'bar' ? 8 : picker.tab === 'badge' ? 7 : picker.tab === 'opts' ? 7 : 8
      for (let r = 0; r < PICKER_VIEW_ROWS; r += 1) {
        const leftIdx = r < leftCount ? r : -1
        let rightNode
        if (picker.tab === 'tps') {
          rightNode = renderPresetSideRow(r, rightColW)
        } else {
          const rightIdx = leftCount + r
          if (rightIdx < total) {
            rightNode = renderCellParts(picker.tab, rightIdx, rightColW)
          } else if (r === PICKER_VIEW_ROWS - 1) {
            rightNode = (
              <Box flexDirection="row" width={rightColW} flexShrink={0}>
                <Text color={rgbHex(pal.yellow)} weight="semibold" wrap="clip">
                  {padDisplay(truncateDisplay(`当前配方码: ${recipeCode}`, rightColW), rightColW)}
                </Text>
              </Box>
            )
          } else {
            rightNode = (
              <Box flexDirection="row" width={rightColW} flexShrink={0}>
                <Text color={rgbHex(paneDim)} wrap="clip">
                  {' '.repeat(rightColW)}
                </Text>
              </Box>
            )
          }
        }
        listRows.push(
          <Box flexDirection="row" width={cols}>
            {renderCellParts(picker.tab, leftIdx, leftColW)}
            <Text color={rgbHex(paneRule)} wrap="clip">
              {' │ '}
            </Text>
            {rightNode}
          </Box>,
        )
      }
    } else {
      for (let idx = picker.scroll; idx < end; idx += 1) {
        listRows.push(
          <Box flexDirection="row" width={cols}>
            {renderCellParts(picker.tab, idx, cols)}
          </Box>,
        )
      }
      while (listRows.length < PICKER_VIEW_ROWS) {
        listRows.push(
          <Box flexDirection="row" width={cols}>
            <Text color={rgbHex(paneDim)} wrap="clip">
              {' '}
            </Text>
          </Box>,
        )
      }
    }

    const moreAbove = !useTwoColGrid && picker.scroll > 0 ? '↑' : ' '
    const moreBelow = !useTwoColGrid && end < total ? '↓' : ' '
    const scrollPrefix = useTwoColGrid ? `${picker.index + 1}/${total}` : `${moreAbove}${moreBelow} ${picker.index + 1}/${total}`
    const scrollHint = `${scrollPrefix}   ${prefs.pixel ? '8-BIT 像素' : '矢量原版'} · ${PALETTE_LABELS[prefs.palette]} · ${BAR_MODE_LABELS[prefs.barMode]} · ${previewLabel}`

    // 3. Full Live 2-Line StatusLine Preview with narrow-pane adaptive degradation
    const prevBadgeGlyph = prefs.badge !== 'off' ? buildBadgeGlyph(prefs.badge, anim.atomPhase, prefs.pixel) : ''
    const prevBadgeCol = badgeColor(prefs.badge, pal)
    const prevBadgeW = prevBadgeGlyph ? displayWidth(prevBadgeGlyph) : 0
    const prevEffortSpan: Span = { text: 'xhigh', rgb: pal.effortFg, sheen: 0, bold: true }
    const usePrevLeft = Boolean(prevBadgeGlyph && prefs.badgePos === 'left' && cols >= 48)
    const usePrevMid = Boolean(prevBadgeGlyph && prefs.badgePos === 'mid' && cols >= 48)
    const usePrevRight = Boolean(prevBadgeGlyph && prefs.badgePos === 'right' && cols >= 52)
    const prevLeftReserve = usePrevLeft ? prevBadgeW + 1 : 0
    const prevRightReserve = usePrevRight ? prevBadgeW + 3 : 0
    const plannedPrev1 = planLine1(
      'Fable 5.2',
      'xhigh',
      prevEffortSpan,
      'Anthropic',
      '51.40M',
      Math.max(20, cols - prevLeftReserve - prevRightReserve),
      cols < 54 ? 1 : 2,
      usePrevMid ? { glyph: prevBadgeGlyph, rgb: prevBadgeCol } : null,
      pal,
    )
    const prevL1: Span[] = usePrevLeft
      ? [{ text: prevBadgeGlyph, rgb: prevBadgeCol, sheen: 0 }, { text: ' ', rgb: pal.dim, sheen: 0 }, ...plannedPrev1.left1Spans]
      : plannedPrev1.left1Spans
    const prevR1: Span[] =
      usePrevRight && plannedPrev1.right1Spans.length > 0
        ? [{ text: prevBadgeGlyph, rgb: prevBadgeCol, sheen: 0 }, { text: ' · ', rgb: pal.rule, sheen: 0 }, ...plannedPrev1.right1Spans]
        : plannedPrev1.right1Spans

    const prevMeter = buildTpsMeterSpan(prefs.tpsMeter, previewActive, previewTps, anim.ecgPhase, tpsColor(String(previewTps), pal), prefs.pixel, pal)
    const tpsGapPrev = cols < 60 ? ' ' : '  '
    const buildPrevR2 = (withMeter: boolean, withAvg: boolean): { spans: Span[]; width: number } => {
      const spans: Span[] = []
      if (withMeter && prevMeter) {
        spans.push(prevMeter.span, { text: ' ', rgb: pal.dim, sheen: 0 })
      }
      if (!previewActive) {
        spans.push({ text: 'ready', rgb: pal.dim, sheen: 0 })
        return { spans, width: spans.reduce((sum, s) => sum + displayWidth(s.text), 0) }
      }
      spans.push(
        { text: String(previewTps), rgb: tpsColor(String(previewTps), pal), sheen: 0, bold: true },
        { text: withAvg ? ` tps${tpsGapPrev}avg ` : ' tps', rgb: pal.dim, sheen: 0 },
      )
      if (withAvg) {
        spans.push({ text: String(previewAvg), rgb: pal.yellow, sheen: 0 })
      }
      return { spans, width: spans.reduce((sum, s) => sum + displayWidth(s.text), 0) }
    }

    const pctStrPrev = ` ${previewPct}%`
    const prevStages: readonly { showCtx: boolean; showMax: boolean; showCache: boolean; withMeter: boolean; withAvg: boolean; minBar: number }[] = [
      { showCtx: true, showMax: true, showCache: cols >= 68, withMeter: true, withAvg: true, minBar: 6 },
      { showCtx: false, showMax: true, showCache: false, withMeter: true, withAvg: true, minBar: 5 },
      { showCtx: false, showMax: true, showCache: false, withMeter: false, withAvg: true, minBar: 5 },
      { showCtx: false, showMax: false, showCache: false, withMeter: false, withAvg: true, minBar: 4 },
      { showCtx: false, showMax: false, showCache: false, withMeter: false, withAvg: false, minBar: 4 },
    ]
    let chosenPrev = prevStages[prevStages.length - 1]!
    let prevR2Obj = buildPrevR2(false, false)
    let prevBarW = 4
    for (const st of prevStages) {
      const r2 = buildPrevR2(st.withMeter, st.withAvg)
      const fixedW =
        (st.showMax ? displayWidth(st.showCtx ? '1M Context ' : '1M ') : 0) +
        displayWidth(pctStrPrev) +
        (st.showCache ? displayWidth(' · cache 63%') : 0)
      const room = cols - fixedW - r2.width - 2
      if (room >= st.minBar) {
        chosenPrev = st
        prevR2Obj = r2
        prevBarW = Math.min(20, room)
        break
      }
    }
    const prevR2 = prevR2Obj.spans
    const prevL2: Span[] = []
    if (chosenPrev.showMax) {
      prevL2.push({ text: '1M ', rgb: pal.teal, sheen: 0, bold: true })
      if (chosenPrev.showCtx) {
        prevL2.push({ text: 'Context ', rgb: pal.dim, sheen: 0 })
      }
    }
    prevL2.push(
      ...buildBarSpans(
        previewPct,
        prevBarW,
        phase,
        prefs.bar,
        prefs.lowRed,
        prefs.doppler,
        prefs.phaseShift,
        prefs.pixel,
        pal,
        prefs.barMode,
      ),
      { text: pctStrPrev, rgb: previewPct >= 80 ? pal.coral : pal.orange, sheen: 0, bold: true },
    )
    if (chosenPrev.showCache) {
      prevL2.push(
        { text: ' · ', rgb: pal.rule, sheen: 0 },
        { text: 'cache ', rgb: pal.dim, sheen: 0 },
        { text: '63%', rgb: pal.green, sheen: 0 },
      )
    }

    const footerHelpCandidates = !e.props.isFocused
      ? [
          '展板未聚焦 · 点击展板或按 Ctrl+X Tab 切回聚焦操作 · Esc 关闭',
          '展板未聚焦 · Ctrl+X Tab 切回 · Esc 关',
        ]
      : picker.tab === 'opts'
        ? [
            '↑/↓ 移动 · Space 选中/切换 · ←/→/Tab 换页 · d 演示 · r 重置 · Enter 保存 · Esc 取消',
            '↑/↓ 移 · Space 切 · ←/→ 换页 · d 演示 · r 重置 · Enter 存 · Esc 退',
            '↑/↓ 移 · Space 切 · Tab 页 · Enter 存 · Esc 退',
            '↑/↓ · Space · Tab · Enter · Esc',
          ]
        : [
            '↑/↓ 浏览预览 · ←/→/Tab 换页 · d 一键演示 · r 重置 · Enter 保存 · Esc 取消',
            '↑/↓ 预览 · ←/→ 换页 · d 演示 · r 重置 · Enter 存 · Esc 退',
            '↑/↓ 选 · Tab 页 · d 演示 · Enter 存 · Esc 退',
            '↑/↓ 选 · Tab 页 · Enter 存 · Esc 退',
          ]
    const footerHelp =
      footerHelpCandidates.find((c) => displayWidth(c) <= cols) ??
      truncateDisplay(footerHelpCandidates[footerHelpCandidates.length - 1]!, cols)
    const demoBadgePill = picker.demoActive ? ' [演示中]' : ''
    const recipeHeaderPill = cols >= 84 ? ` · ${recipeCode}` : ''

    return (
      <Box flexDirection="column" width={cols}>
        <Box flexDirection="row" justifyContent="space-between" width={cols}>
          <Box flexDirection="row" flexShrink={0}>
            <Text color={rgbHex(pal.barTip)} weight="semibold" wrap="clip">
              Aurora 科学贴纸展板
            </Text>
            <Text color={prefs.pixel ? rgbHex(pal.effortFg) : rgbHex(paneFocusAccent)} weight="semibold" wrap="clip">
              {prefs.pixel ? ' [8-BIT像素]' : ' [矢量]'}
            </Text>
            {demoBadgePill ? (
              <Text color={rgbHex(pal.orange)} weight="semibold" wrap="clip">
                {demoBadgePill}
              </Text>
            ) : null}
            {recipeHeaderPill ? (
              <Text color={rgbHex(pal.yellow)} wrap="clip">
                {recipeHeaderPill}
              </Text>
            ) : null}
          </Box>
          <Text color={rgbHex(paneMuted)} wrap="clip">
            {truncateDisplay(
              `${BAR_LABELS[prefs.bar]}${prefs.phaseShift ? '[相变]' : ''} · ${BADGE_LABELS[prefs.badge]} · ${TPS_METER_LABELS[prefs.tpsMeter]}`,
              Math.max(10, cols - (prefs.pixel ? 34 : 29) - displayWidth(demoBadgePill) - displayWidth(recipeHeaderPill)),
            )}
          </Text>
        </Box>
        <Box flexDirection="row" width={cols}>
          {tabNodes}
        </Box>
        <Text color={picker.demoActive ? rgbHex(pal.orange) : rgbHex(paneFocusAccent)} wrap="clip">
          {headerCmdLine}
        </Text>
        <Text color={rgbHex(paneRule)} wrap="clip">
          {rule}
        </Text>
        {listRows}
        <Box flexDirection="row" justifyContent="space-between" width={cols}>
          <Text color={rgbHex(paneMuted)} wrap="clip">
            {truncateDisplay(scrollHint, prevBadgeGlyph && prefs.badgePos === 'footer' ? Math.max(20, cols - 22) : cols)}
          </Text>
          {prevBadgeGlyph && prefs.badgePos === 'footer' ? (
            <Box flexDirection="row" flexShrink={0}>
              <Text color={rgbHex(paneMuted)} wrap="clip">
                {'底部栏 '}
              </Text>
              <Text color={rgbHex(prevBadgeCol)} wrap="clip">
                {prevBadgeGlyph}
              </Text>
              <Text color={rgbHex(paneMuted)} wrap="clip">
                {' · 3 agents'}
              </Text>
            </Box>
          ) : null}
        </Box>
        <Box flexDirection="row" width={cols}>
          <Text color={rgbHex(paneRule)} wrap="clip">
            {'╌╌'}
          </Text>
          <Text color={rgbHex(paneFocusAccent)} weight="semibold" wrap="clip">
            {previewLabelTag}
          </Text>
          <Text color={rgbHex(paneRule)} wrap="clip">
            {previewTailDash}
          </Text>
        </Box>
        <Box flexDirection="row" justifyContent="space-between" width={cols}>
          <Box flexDirection="row" flexShrink={0}>
            {renderPlainSpans(prevL1)}
          </Box>
          <Box flexDirection="row" flexShrink={0}>
            {renderPlainSpans(prevR1)}
          </Box>
        </Box>
        <Box flexDirection="row" justifyContent="space-between" width={cols}>
          <Box flexDirection="row" flexShrink={0}>
            {renderPlainSpans(prevL2)}
          </Box>
          <Box flexDirection="row" flexShrink={0}>
            {renderPlainSpans(prevR2)}
          </Box>
        </Box>
        <Text color={rgbHex(paneRule)} wrap="clip">
          {dashed}
        </Text>
        <Text color={!e.props.isFocused ? rgbHex(pal.orange) : rgbHex(paneMuted)} weight={!e.props.isFocused ? 'semibold' : undefined} wrap="clip">
          {truncateDisplay(footerHelp, cols)}
        </Text>
      </Box>
    )
  })

  on('ui.render', { component: 'SessionMode' }, ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    const effective = resolveEffectivePrefs(prefs, anim.projectOverride)
    if (effective.badge === 'off' || effective.badgePos !== 'footer') return next(e)
    const pal = getActivePalette(effective.palette, anim.colorFgBg, getAnimThemeEnv(anim))
    const { Box, Text } = $.ui.resolve(e)
    const activeAgents = Math.max(live.runningAgentCount, countActiveSubagentSteps(live))
    const busy = anim.lastWorking || live.activeSteps.size > 0 || activeAgents > 0
    const glyph = buildBadgeGlyph(effective.badge, anim.atomPhase, effective.pixel)
    const baseCol = badgeColor(effective.badge, pal)
    const rgb = busy ? baseCol : lerpRgb(baseCol, pal.dim, 0.35)
    const existing = e.props.modes.length > 0 ? `${e.props.modes.join(' & ')} · ` : ''
    const agentSuffix = activeAgents > 0 ? ` ${activeAgents}` : ''
    return (
      <Box flexDirection="row">
        {existing ? <Text dimColor>{existing}</Text> : null}
        <Text color={rgbHex(rgb)}>{glyph}</Text>
        {agentSuffix ? <Text color={rgbHex(pal.dim)}>{agentSuffix}</Text> : null}
      </Box>
    )
  })

  on('turn.step', async function* ($, e, next) {
    const stepGen = live.sessionGeneration
    const agentId = e.agentId
    const isSubagent = agentId !== undefined
    const sourceId = agentId ?? MAIN_SOURCE_ID
    const reqStartMs = await $.clock.now()
    const stepId = live.stepSeq + 1
    live.stepSeq = stepId

    const step: ActiveStep = {
      id: stepId,
      isSubagent,
      reqStartMs,
      firstChunkMs: null,
      lastActivityMs: reqStartMs,
      phase: 'waiting',
      estOutputTokens: 0,
    }
    if (stepGen === live.sessionGeneration) {
      live.activeSteps.set(stepId, step)
      live.idleSinceStopMs = null
      if (reqStartMs > live.nowMs) live.nowMs = reqStartMs
    }

    let stopUsage: TurnUsage | null = null
    let completedNormally = false
    const stream = next(e)
    // Prevent unhandled rejection on stream.result if the stream aborts mid-iteration.
    stream.result?.catch(() => {})

    try {
      for await (const chunk of stream) {
        let delta = 0
        let nextPhase: WorkPhase | null = null
        if (chunk.kind === 'thinking') {
          delta = estimateTokens(chunk.text)
          nextPhase = 'thinking'
        } else if (chunk.kind === 'text') {
          delta = estimateTokens(chunk.text)
          nextPhase = 'text'
        } else if (chunk.kind === 'input') {
          delta = estimateTokens(chunk.json)
          nextPhase = 'tool'
        } else if (chunk.kind === 'tool') {
          delta = estimateTokens(chunk.name) + 4
          nextPhase = 'tool'
        } else if (chunk.kind === 'stop') {
          stopUsage = chunk.usage
        }

        if ((delta > 0 || nextPhase !== null) && stepGen === live.sessionGeneration) {
          const chunkMs = await $.clock.now()
          if (stepGen === live.sessionGeneration) {
            let phaseChanged = false
            if (nextPhase !== null && step.phase !== nextPhase) {
              step.phase = nextPhase
              phaseChanged = true
            }
            step.lastActivityMs = chunkMs
            if (chunkMs > live.nowMs) live.nowMs = chunkMs
            let isFirstOutput = false
            if (delta > 0) {
              if (step.firstChunkMs === null) {
                step.firstChunkMs = chunkMs
                isFirstOutput = true
              }
              step.estOutputTokens += delta
              recordWindowTokens(live, chunkMs, delta)
              live.liveTps = computeLiveTps(live)
            }
            if (isFirstOutput || phaseChanged) {
              $.ui.invalidate('ui.render')
            }
          }
        }

        yield chunk
      }

      const result = await stream.result
      completedNormally = true
      const endMs = await $.clock.now()
      if (stepGen !== live.sessionGeneration) {
        return result
      }
      if (endMs > live.nowMs) live.nowMs = endMs
      const usage = result.usage ?? stopUsage

      if (usage) {
        const durSec = (endMs - reqStartMs) / 1000
        const outTokens = usage.output_tokens
        const stepTotal = usageTotal(usage)
        let updated = false
        if (outTokens > 0 && durSec > 0) {
          if (step.estOutputTokens >= 12 && outTokens >= 12) {
            const ratio = Math.max(0.4, Math.min(3.5, outTokens / step.estOutputTokens))
            live.calibration = live.calibration * 0.65 + ratio * 0.35
          }
          live.inProcOutTokens += outTokens
          live.inProcMergedIntervals = mergeIntervals([
            ...live.inProcMergedIntervals,
            { start: reqStartMs, end: endMs },
          ])
          live.inProcTailSteps.push({ startMs: reqStartMs, endMs, outTokens })
          if (live.inProcTailSteps.length > TAIL_STEPS_LIMIT) {
            live.inProcTailSteps.sort((a, b) => a.endMs - b.endMs)
            live.inProcTailSteps = live.inProcTailSteps.slice(-TAIL_STEPS_LIMIT)
          }
          if (isSubagent) live.hasSubagentSettled = true
          updated = true
        }
        if (endMs > reqStartMs && (outTokens > 0 || stepTotal > 0)) {
          live.settledSteps.push({
            sourceId,
            startMs: reqStartMs,
            endMs,
            outTokens: outTokens > 0 ? outTokens : 0,
            totalTokens: stepTotal > 0 ? stepTotal : 0,
          })
          if (live.settledSteps.length > SETTLED_STEPS_LIMIT) {
            live.settledSteps = live.settledSteps.slice(-SETTLED_STEPS_LIMIT)
          }
          const combinedForLast = live.diskBaseline
            ? [
                ...live.diskBaseline.tailSteps,
                ...live.settledSteps.filter(
                  (s) => !isStepAbsorbed(s, live.diskBaseline!.sourceWatermarks),
                ),
              ]
            : live.inProcTailSteps
          const overlapTps = computeOverlapLastTps(combinedForLast)
          if (overlapTps !== null) {
            live.lastSettledTps = overlapTps
          }
        }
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
      if (stepGen === live.sessionGeneration) {
        live.activeSteps.delete(stepId)
        if (live.activeSteps.size === 0) {
          clearWindow(live)
          if (completedNormally) {
            live.idleSinceStopMs = 0
          }
        } else {
          live.liveTps = computeLiveTps(live)
        }
        $.ui.invalidate('ui.render')
      }
    }
  })

  on('ui.render', { component: 'StatusLine' }, ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const { text, maxRows, columns, isWorking } = e.props
    anim.lastWorking = isWorking

    if (maxRows <= 0) return <Box />
    if (!text) return next(e)

    let parsed = parseStatusText(text)
    const diskSnap = live.diskBaseline?.lastSnapshot ?? null
    if (!parsed && diskSnap) {
      const freshByClock =
        diskSnap.tsMs <= 0 ||
        live.nowMs <= 0 ||
        Math.abs(live.nowMs - diskSnap.tsMs) <= 15_000
      if (freshByClock) {
        parsed = {
          modelHead: diskSnap.modelHead,
          provider: diskSnap.provider,
          effort: diskSnap.effort,
          tokensText: diskSnap.tokensText,
          maxText: diskSnap.maxText,
          percent: diskSnap.percent,
          cachePct: diskSnap.cachePct,
          lastTps: diskSnap.lastTps,
          avgTps: diskSnap.avgTps,
          isReady: diskSnap.lastTps === null && diskSnap.avgTps === null,
        }
      }
    } else if (parsed && diskSnap) {
      // Enrich exact unsplit modelHead/provider when disk snapshot matches this exact render
      const samePct =
        parsed.percent !== null &&
        diskSnap.percent !== null &&
        Math.round(parsed.percent) === Math.round(diskSnap.percent)
      const sameTokens = parsed.tokensText === diskSnap.tokensText
      if (samePct && sameTokens && diskSnap.modelHead) {
        parsed = {
          ...parsed,
          modelHead: diskSnap.modelHead,
          provider: diskSnap.provider,
        }
      }
    }
    if (!parsed) return next(e)

    const effective = resolveEffectivePrefs(prefs, anim.projectOverride)
    const pal = getActivePalette(effective.palette, anim.colorFgBg, getAnimThemeEnv(anim))

    if (parsed.percent !== null) {
      const curPct = parsed.percent
      anim.lastPercent = curPct
      if (prefs.cycle) {
        if (curPct >= CYCLE_TRIGGER_PCT && anim.cycleArmed) {
          anim.cycleArmed = false
          triggerCycleAdvance($, prefs, anim)
        } else if (curPct <= CYCLE_RESET_PCT) {
          anim.cycleArmed = true
        }
      }
    }

    // Sync baseline vs in-process overlay using data signature (ignoring volatile ANSI sheen colors).
    const sig = statusSignature(parsed)
    if (
      parsed.isReady &&
      (parsed.tokensText === '0' || parsed.tokensText === '--') &&
      live.inProcOutTokens === 0
    ) {
      live.startedFresh = true
    }
    if (live.settledSignature !== null && sig !== live.settledSignature) {
      live.pendingMainTokens = 0
      live.settledSignature = null
    }
    const sigChanged = sig !== live.lastSignature
    live.lastSignature = sig

    // Always pass picker so /reload-plugins + /bar studio never freezes animations
    ensureTicker($, anim, live, prefs, picker)
    if (sigChanged || live.baselineAttemptedSig !== sig) {
      syncBaseline($, anim, live, sig)
    }
    const { phase } = anim

    const streamingEst = activeEstOutputTokens(live)
    const liveTpsText = live.activeSteps.size > 0 ? fmtTps(live.liveTps) : null
    const isLiveStreamingTps = liveTpsText !== null

    let displayTokensText: string
    let displayLastTps: string | null
    let displayAvgTps: string | null

    const baseline = live.diskBaseline
    if (baseline !== null) {
      const pendingSteps = live.settledSteps.filter(
        (step) => !isStepAbsorbed(step, baseline.sourceWatermarks),
      )

      let pendingMain = 0
      const pendingBySub = new Map<string, number>()
      let extraOut = 0
      const pendingIntervals: TimeInterval[] = []
      for (const s of pendingSteps) {
        if (s.sourceId === MAIN_SOURCE_ID) {
          pendingMain += s.totalTokens
        } else {
          pendingBySub.set(s.sourceId, (pendingBySub.get(s.sourceId) ?? 0) + s.totalTokens)
        }
        if (s.outTokens > 0 && s.endMs > s.startMs) {
          extraOut += s.outTokens
          pendingIntervals.push({ start: s.startMs, end: s.endMs })
        }
      }

      const subIds = new Set<string>([...live.subagentTracks.keys(), ...pendingBySub.keys()])
      let extraSubTokens = 0
      for (const sid of subIds) {
        const diskTok = baseline.sourceTokens[sid] ?? 0
        const pendTok = pendingBySub.get(sid) ?? 0
        const track = live.subagentTracks.get(sid)
        const engineKnown = track ? subagentTrackTokens(track) : 0
        const bestTotal = Math.max(diskTok + pendTok, engineKnown)
        if (bestTotal > diskTok) {
          extraSubTokens += bestTotal - diskTok
        }
      }

      const totalTokensNum = baseline.tokens + pendingMain + extraSubTokens + streamingEst
      displayTokensText = totalTokensNum > 0 ? fmtTokens(totalTokensNum) : parsed.tokensText

      let addedWallMs = 0
      if (pendingIntervals.length > 0) {
        const tailBeforeMs = intervalsDurationMs(baseline.mergedTail)
        const mergedWithPending = mergeIntervals([...baseline.mergedTail, ...pendingIntervals])
        addedWallMs = Math.max(0, intervalsDurationMs(mergedWithPending) - tailBeforeMs)
      }

      const combinedOut = baseline.totalOut + extraOut
      const combinedWallSec = (baseline.activeWallMs + addedWallMs) / 1000
      const combinedAvgNum =
        combinedWallSec > 0 && combinedOut > 0 ? combinedOut / combinedWallSec : baseline.avgTps

      const combinedTailSteps: StepSample[] = [...baseline.tailSteps, ...pendingSteps]
      const settledTpsNum = computeOverlapLastTps(combinedTailSteps) ?? baseline.lastTps
      const settledTpsText = fmtTps(settledTpsNum)

      displayLastTps = liveTpsText ?? settledTpsText ?? parsed.lastTps
      displayAvgTps = fmtTps(combinedAvgNum) ?? parsed.avgTps
      if (displayAvgTps === null && displayLastTps !== null) {
        displayAvgTps = '--'
      }
    } else {
      const baseTokens = parseTokensText(parsed.tokensText)
      const extraTokens = live.pendingMainTokens + totalSubagentTokens(live) + streamingEst
      displayTokensText =
        extraTokens > 0 ? fmtTokens((baseTokens ?? 0) + extraTokens) : parsed.tokensText

      const inProcWallSec = intervalsDurationMs(live.inProcMergedIntervals) / 1000
      const settledTpsText = fmtTps(computeOverlapLastTps(live.inProcTailSteps))
      const isUsingSettled =
        settledTpsText !== null &&
        (live.settledSignature === sig || (parsed.isReady && live.inProcOutTokens > 0))

      displayLastTps = liveTpsText ?? (isUsingSettled ? settledTpsText : parsed.lastTps)

      const sessionAvgText =
        inProcWallSec > 0 && live.inProcOutTokens > 0
          ? fmtTps(live.inProcOutTokens / inProcWallSec)
          : null
      if (
        (live.startedFresh && isUsingSettled && sessionAvgText !== null) ||
        (parsed.isReady && live.hasSubagentSettled && sessionAvgText !== null)
      ) {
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
      parsed.percent !== null && parsed.percent >= 80 ? pal.coral : pal.orange

    const effortText = parsed.effort
    const effortSpan: Span = {
      text: effortText,
      rgb: pal.effortFg,
      sheen: 0.72,
      bold: true,
    }

    const hasTps = displayLastTps !== null && displayAvgTps !== null
    const tpsGap = columns < 80 ? ' ' : '  '
    const activeAgents = Math.max(live.runningAgentCount, countActiveSubagentSteps(live))
    const isBusy = isLiveStreamingTps || anim.lastWorking || activeAgents > 0
    const parsedTpsNum = displayLastTps !== null ? Number(displayLastTps) : 0
    const tpsNum = Number.isFinite(parsedTpsNum) && parsedTpsNum > 0 ? parsedTpsNum : 0
    const meterRgb = displayLastTps !== null ? tpsColor(displayLastTps, pal) : pal.teal
    type Right2Mode = 'full-ecg' | 'full' | 'no-avg' | 'none'
    const buildRight2 = (mode: Right2Mode): { spans: Span[]; width: number } => {
      if (mode === 'none') return { spans: [], width: 0 }
      const meter =
        mode === 'full-ecg'
          ? buildTpsMeterSpan(effective.tpsMeter, isBusy, tpsNum, anim.ecgPhase, meterRgb, effective.pixel, pal)
          : null
      const meterPrefix: Span[] = meter
        ? [meter.span, { text: ' ', rgb: pal.dim, sheen: 0 }]
        : []
      const meterW = meter ? meter.width + 1 : 0
      if (displayLastTps !== null && displayAvgTps !== null) {
        if (mode === 'no-avg') {
          return {
            spans: [
              {
                text: displayLastTps,
                rgb: tpsColor(displayLastTps, pal),
                sheen: isLiveStreamingTps ? 0.94 : 0.78,
                bold: true,
              },
              { text: ' tps', rgb: pal.dim, sheen: 0.32 },
            ],
            width: displayWidth(`${displayLastTps} tps`),
          }
        }
        return {
          spans: [
            ...meterPrefix,
            {
              text: displayLastTps,
              rgb: tpsColor(displayLastTps, pal),
              sheen: isLiveStreamingTps ? 0.94 : 0.78,
              bold: true,
            },
            { text: ` tps${tpsGap}avg `, rgb: pal.dim, sheen: 0.32 },
            { text: displayAvgTps, rgb: pal.yellow, sheen: 0.72 },
          ],
          width: meterW + displayWidth(`${displayLastTps} tps${tpsGap}avg ${displayAvgTps}`),
        }
      }
      return {
        spans: [...meterPrefix, { text: 'ready', rgb: pal.dim, sheen: 0.55 }],
        width: meterW + displayWidth('ready'),
      }
    }

    if (maxRows === 1) {
      const fullR1 = buildRight1Spans(displayTokensText, 'full', pal)
      const compactRightFull: Span[] = hasTps
        ? [
            ...fullR1.spans,
            { text: ' · ', rgb: pal.rule, sheen: 0.28 },
            {
              text: `${displayLastTps} tps`,
              rgb: tpsColor(displayLastTps, pal),
              sheen: isLiveStreamingTps ? 0.94 : 0.75,
            },
          ]
        : fullR1.spans
      const compactRightFullW = compactRightFull.reduce((sum, s) => sum + displayWidth(s.text), 0)
      const useShortRight = rowWidth - compactRightFullW - minGap < displayWidth(pctText) + 12
      const compactRight = useShortRight
        ? buildRight1Spans(displayTokensText, 'bare', pal).spans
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
        ...buildLine1Spans(compactFitted.head, effortSpan, compactFitted.provider, null, pal),
        { text: pctGap, rgb: pal.dim, sheen: 0 },
        { text: pctText, rgb: pctRgb, sheen: 0.72 },
      ]
      const compactLeftW = compactLeft.reduce((sum, s) => sum + displayWidth(s.text), 0)
      return (
        <Box flexDirection="row" justifyContent="space-between" width={rowWidth}>
          <Box flexDirection="row" flexShrink={0}>
            {renderRuns(renderSheenRuns(compactLeft, 0, compactLeftW, phase, 0, pal))}
          </Box>
          {compactRight.length > 0 ? (
            <Box flexDirection="row" flexShrink={0}>
              {renderRuns(renderSheenRuns(compactRight, 0, compactRightW, phase, 0.35, pal))}
            </Box>
          ) : null}
        </Box>
      )
    }

    const badgeGlyph =
      effective.badge !== 'off' ? buildBadgeGlyph(effective.badge, anim.atomPhase, effective.pixel) : ''
    const badgeW = badgeGlyph ? displayWidth(badgeGlyph) : 0
    const baseBadgeRgb = badgeColor(effective.badge, pal)
    let badgeRgb: Rgb = isBusy ? baseBadgeRgb : lerpRgb(baseBadgeRgb, pal.dim, 0.32)

    // Physical phase micro-color temperature (when telemetry is enabled)
    if (effective.telemetry && live.activeSteps.size > 0) {
      let anyTool = false
      let anyThinking = false
      let anyText = false
      let allStalled = true
      for (const st of live.activeSteps.values()) {
        if (st.phase === 'tool') anyTool = true
        else if (st.phase === 'thinking') anyThinking = true
        else if (st.phase === 'text') anyText = true
        const waitElapsed = live.nowMs - st.lastActivityMs
        if (st.firstChunkMs !== null || waitElapsed < STALL_WAIT_MS) {
          allStalled = false
        }
      }
      if (allStalled && !anyTool && !anyThinking && !anyText) {
        badgeRgb = lerpRgb(baseBadgeRgb, pal.stallTint, 0.65)
      } else if (anyTool) {
        badgeRgb = lerpRgb(baseBadgeRgb, pal.toolTint, 0.45)
      } else if (anyThinking) {
        badgeRgb = lerpRgb(baseBadgeRgb, pal.thinkingTint, 0.45)
      }
    }

    const useMidBadge = effective.badgePos === 'mid' && badgeW > 0 && rowWidth >= 46
    const useLeftBadge = effective.badgePos === 'left' && badgeW > 0 && rowWidth >= 46
    const useRightBadge = effective.badgePos === 'right' && badgeW > 0 && rowWidth >= 50
    const multiAgentTag =
      effective.telemetry && effective.badgePos !== 'footer' && activeAgents >= 2
        ? `×${activeAgents}`
        : ''
    const multiAgentTagW = multiAgentTag ? displayWidth(multiAgentTag) : 0
    const leftBadgeReserve = useLeftBadge ? badgeW + multiAgentTagW + 1 : 0
    const rightBadgeReserve = useRightBadge ? badgeW + multiAgentTagW + 3 : 0

    const planned1 = planLine1(
      parsed.modelHead,
      effortText,
      effortSpan,
      parsed.provider,
      displayTokensText,
      Math.max(20, rowWidth - leftBadgeReserve - rightBadgeReserve),
      minGap,
      useMidBadge
        ? { glyph: badgeGlyph, rgb: badgeRgb, tag: multiAgentTag || undefined }
        : null,
      pal,
    )
    const left1Spans: Span[] = useLeftBadge
      ? [
          { text: badgeGlyph, rgb: badgeRgb, sheen: 0.72 },
          ...(multiAgentTag ? [{ text: multiAgentTag, rgb: pal.dim, sheen: 0.34 }] : []),
          { text: ' ', rgb: pal.dim, sheen: 0 },
          ...planned1.left1Spans,
        ]
      : planned1.left1Spans
    const left1W = planned1.left1W + leftBadgeReserve
    const right1Spans: Span[] =
      useRightBadge && planned1.right1Spans.length > 0
        ? [
            { text: badgeGlyph, rgb: badgeRgb, sheen: 0.72 },
            ...(multiAgentTag ? [{ text: multiAgentTag, rgb: pal.dim, sheen: 0.34 }] : []),
            { text: ' · ', rgb: pal.rule, sheen: 0.28 },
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
      left2Spans.push({ text: parsed.maxText, rgb: pal.teal, sheen: 0.74, bold: true })
      if (chosen.showContext) {
        left2Spans.push({ text: ' Context', rgb: pal.dim, sheen: 0.32 })
      }
      left2Spans.push({ text: ' ', rgb: pal.dim, sheen: 0 })
    }
    if (chosen.hasBar && barWidth > 0) {
      left2Spans.push(
        ...buildBarSpans(
          parsed.percent,
          barWidth,
          phase,
          effective.bar,
          effective.lowRed,
          effective.doppler,
          effective.phaseShift,
          effective.pixel,
          pal,
          effective.barMode,
        ),
      )
      left2Spans.push({ text: ' ', rgb: pal.dim, sheen: 0 })
    }
    left2Spans.push({ text: pctText, rgb: pctRgb, sheen: 0.74, bold: true })
    if (chosen.showCache && parsed.cachePct !== null) {
      // Prompt Cache 5-minute warm-down semantics (when telemetry is enabled)
      let cacheValRgb: Rgb = parsed.cachePct >= 50 ? pal.green : pal.modelSub
      if (effective.telemetry && live.idleSinceStopMs !== null) {
        if (live.idleSinceStopMs >= CACHE_COLD_MS) {
          cacheValRgb = pal.dim
        } else if (live.idleSinceStopMs >= CACHE_WARN_MS) {
          cacheValRgb = pal.orange
        }
      }
      left2Spans.push(
        { text: ' · ', rgb: pal.rule, sheen: 0.3 },
        { text: 'cache ', rgb: pal.dim, sheen: 0.32 },
        {
          text: `${Math.round(parsed.cachePct)}%`,
          rgb: cacheValRgb,
          sheen: 0.74,
        },
      )
    }

    const left2W = ctxFixed + barWidth
    const leftSheenW = Math.max(left1W, left2W)
    const rightMaxW = Math.max(right1W, right2.width)

    const left1Runs = renderSheenRuns(left1Spans, 0, leftSheenW, phase, 0, pal)
    const left2Runs = renderSheenRuns(left2Spans, 1, leftSheenW, phase, 0, pal)
    const right1Runs = right1Spans.length > 0 ? renderSheenRuns(right1Spans, 0, rightMaxW, phase, 0.38, pal) : []
    const right2Runs = right2.spans.length > 0 ? renderSheenRuns(right2.spans, 1, rightMaxW, phase, 0.38, pal) : []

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
