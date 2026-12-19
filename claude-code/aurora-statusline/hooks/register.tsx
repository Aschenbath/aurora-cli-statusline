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

type ThemePrefs = {
  bar: BarStyle
  badge: BadgeStyle
  badgePos: BadgePos
  tpsMeter: TpsMeterStyle
  pixel: boolean
  lowRed: boolean
  cycle: boolean
  doppler: boolean
  phaseShift: boolean
}

type AnimState = {
  ticker: Timer | null
  phase: number
  ecgPhase: number
  atomPhase: number
  lastWorking: boolean
  lastPercent: number | null
  cycleArmed: boolean
  agentSyncTicks: number
  agentSyncInFlight: boolean
  baselineSyncInFlight: boolean
  commandRegistered: boolean
  prefsLoaded: boolean
}

type PickerTab = 'bar' | 'badge' | 'tps' | 'opts'

type PickerState = {
  open: boolean
  tab: PickerTab
  index: number
  scroll: number
  previewStage: 0 | 1 | 2
  backup: ThemePrefs
  committed: boolean
}

const BAR_PANE_ID = 'bar-studio'
const PICKER_TABS: readonly PickerTab[] = ['bar', 'badge', 'tps', 'opts']
const PICKER_TAB_LABELS: Record<PickerTab, string> = {
  bar: '进度条 16',
  badge: '小挂件 12',
  tps: 'TPS 仪 7',
  opts: '位置与开关',
}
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
const PICKER_VIEW_ROWS = 7
const PICKER_OPTS_ITEMS: readonly {
  readonly kind: 'pos' | 'toggle'
  readonly key: BadgePos | 'pixel' | 'lowRed' | 'doppler' | 'phaseShift' | 'cycle'
  readonly label: string
  readonly desc: string
}[] = [
  { kind: 'toggle', key: 'pixel', label: '8-BIT 像素画风', desc: '零重启热切 8-BIT 像素 ↔ 矢量原版（快捷键 v）' },
  { kind: 'pos', key: 'mid', label: '挂件位置 · 强度与供应商之间', desc: 'mid（默认：xhigh · 挂件 · Google）' },
  { kind: 'pos', key: 'left', label: '挂件位置 · 模型名最左侧', desc: 'left（挂件 · gemini-4-neon）' },
  { kind: 'pos', key: 'right', label: '挂件位置 · Token 计数左侧', desc: 'right（挂件 · 51.40M tokens）' },
  { kind: 'pos', key: 'footer', label: '挂件位置 · 底部会话模式栏', desc: 'footer（SessionMode 代理行）' },
  { kind: 'toggle', key: 'lowRed', label: '残血红橙呼吸告警', desc: '上下文 ≥80% 自动变暖红脉冲' },
  { kind: 'toggle', key: 'doppler', label: '多普勒红移光谱', desc: '0% 蓝移 → 50% 翠金 → 80%+ 深红' },
  { kind: 'toggle', key: 'phaseShift', label: '物理相变模式', desc: '0% 曲速 → 40% 眼图 → 75%+ 引力波' },
  { kind: 'toggle', key: 'cycle', label: '满载自动轮换', desc: '≥95% 满载或 /compact /clear 切下款' },
]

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
  readonly prefs: ThemePrefs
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
    badge: 'atom',
    badgePos: 'mid',
    tpsMeter: 'ecg',
    pixel: false,
    lowRed: true,
    cycle: false,
    doppler: false,
    phaseShift: false,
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
  if (typeof obj.pixel === 'boolean') {
    target.pixel = obj.pixel
  }
  if (typeof obj.lowRed === 'boolean') {
    target.lowRed = obj.lowRed
  }
  if (typeof obj.cycle === 'boolean') {
    target.cycle = obj.cycle
  }
  if (typeof obj.doppler === 'boolean') {
    target.doppler = obj.doppler
  }
  if (typeof obj.phaseShift === 'boolean') {
    target.phaseShift = obj.phaseShift
  }
}

export function completeBarSuggestions(
  draftText: string,
  cursor: number,
  token: string,
  start: number,
  prefs: ThemePrefs,
): PromptAutocompleteSuggestion[] {
  const beforeToken = draftText.slice(0, start)
  const headMatch = beforeToken.match(/^\s*\/bar\s+(.*)$/i)
  if (!headMatch) return []

  const priorArgs = headMatch[1]!.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const prefix = token.toLowerCase()
  const candidates: PromptAutocompleteSuggestion[] = []

  const pushOpt = (text: string, description: string): void => {
    candidates.push({ text, label: text, description })
  }

  if (priorArgs.length === 0) {
    for (const style of BAR_ORDER) {
      pushOpt(style, `进度条 · ${BAR_LABELS[style]}${prefs.bar === style ? ' ✓' : ''}`)
    }
    pushOpt('pixel', `8-BIT 像素画风（当前：${prefs.pixel ? '像素 ✓' : '矢量'}，零重启热切）`)
    pushOpt('vector', `矢量科学原版（当前：${!prefs.pixel ? '矢量 ✓' : '像素'}，零重启热切）`)
    pushOpt('preset', '一键套用设计师精选套装（lab / cyber / swiss / bio / retro / morph / zen）')
    pushOpt('random', '盲盒摇号：随机组合一套科学皮肤')
    pushOpt('next', '进度条 · 顺切下一个样式')
    pushOpt('cycle', `满载自动换肤（当前：${prefs.cycle ? '开' : '关'}）`)
    pushOpt('badge', `切换科学徽章 / 位置（当前：${prefs.badge}/${prefs.badgePos}）`)
    pushOpt('tps', `切换 TPS 示波仪（当前：${prefs.tpsMeter}）`)
    pushOpt('red', `≥80% 残血告警开关（当前：${prefs.lowRed ? '开' : '关'}）`)
    pushOpt('doppler', `多普勒红移光谱（当前：${prefs.doppler ? '开' : '关'}）`)
    pushOpt('phase', `物理相变模式（当前：${prefs.phaseShift ? '开' : '关'}）`)
    pushOpt('doctor', '字形与配置健康自检（排查方块 □ 问题）')
    pushOpt('status', '查看当前贴纸配置')
    pushOpt('reset', '恢复默认贴纸配置')
    for (const b of BADGE_ORDER) {
      if (b === 'off') continue
      pushOpt(b, `快捷切徽章 · ${BADGE_LABELS[b]}${prefs.badge === b ? ' ✓' : ''}`)
    }
  } else {
    const sub = priorArgs[0]!
    if (sub === 'badge') {
      const usedStyle = priorArgs.slice(1).some((a) => (BADGE_ORDER as readonly string[]).includes(a))
      const usedPos = priorArgs.slice(1).some((a) => (BADGE_POS_ORDER as readonly string[]).includes(a))
      if (!usedStyle) {
        for (const b of BADGE_ORDER) {
          pushOpt(b, `徽章 · ${BADGE_LABELS[b]}${prefs.badge === b ? ' ✓' : ''}`)
        }
      }
      if (!usedPos) {
        for (const pos of BADGE_POS_ORDER) {
          pushOpt(pos, `徽章位置 · ${BADGE_POS_LABELS[pos]}${prefs.badgePos === pos ? ' ✓' : ''}`)
        }
      }
    } else if ((BADGE_ORDER as readonly string[]).includes(sub) && priorArgs.length === 1) {
      for (const pos of BADGE_POS_ORDER) {
        pushOpt(pos, `徽章位置 · ${BADGE_POS_LABELS[pos]}${prefs.badgePos === pos ? ' ✓' : ''}`)
      }
    } else if (sub === 'tps' && priorArgs.length === 1) {
      for (const m of TPS_METER_ORDER) {
        pushOpt(m, `TPS 示波仪 · ${TPS_METER_LABELS[m]}${prefs.tpsMeter === m ? ' ✓' : ''}`)
      }
    } else if ((sub === 'red' || sub === 'danger') && priorArgs.length === 1) {
      pushOpt('on', `开启 ≥80% 残血红橙呼吸告警${prefs.lowRed ? ' ✓' : ''}`)
      pushOpt('off', `关闭残血红橙呼吸告警${!prefs.lowRed ? ' ✓' : ''}`)
    } else if (sub === 'cycle' && priorArgs.length === 1) {
      pushOpt('on', `开启上下文满载自动切换下一个样式${prefs.cycle ? ' ✓' : ''}`)
      pushOpt('off', `关闭自动轮换${!prefs.cycle ? ' ✓' : ''}`)
    } else if (sub === 'doppler' && priorArgs.length === 1) {
      pushOpt('on', `开启多普勒红移光谱配色${prefs.doppler ? ' ✓' : ''}`)
      pushOpt('off', `恢复极光渐变配色${!prefs.doppler ? ' ✓' : ''}`)
    } else if ((sub === 'preset' || sub === 'theme') && priorArgs.length === 1) {
      for (const kit of PRESET_KITS) {
        pushOpt(kit.id, `${kit.name} · ${kit.desc}`)
      }
    } else if ((sub === 'pixel' || sub === '8bit') && priorArgs.length === 1) {
      pushOpt('on', `开启 8-BIT 像素画风${prefs.pixel ? ' ✓' : ''}`)
      pushOpt('off', `切回矢量科学原版${!prefs.pixel ? ' ✓' : ''}`)
    } else if (sub === 'phase' && priorArgs.length === 1) {
      pushOpt('on', `开启物理相变（0-39%曲速→40-74%眼图→75%+引力波）${prefs.phaseShift ? ' ✓' : ''}`)
      pushOpt('off', `关闭物理相变${!prefs.phaseShift ? ' ✓' : ''}`)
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

function triggerCycleAdvance($: EngineInterface, prefs: ThemePrefs): void {
  if (!prefs.cycle) return
  advanceBarStyle(prefs)
  void savePrefs($, prefs)
  $.ui.invalidate('ui.render')
}
const TICK_MS = 100
const AGENT_SYNC_ACTIVE_TICKS = 10
const AGENT_SYNC_IDLE_TICKS = 30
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

function dopplerBarStops(percent: number | null): readonly Rgb[] {
  const p = percent ?? 0
  if (p < 35) return [[120, 165, 255], [148, 226, 255], [160, 140, 255], [137, 180, 250]]
  if (p < 65) return [[148, 226, 213], [166, 227, 161], [249, 226, 155], [148, 226, 213]]
  if (p < 80) return [[249, 210, 149], [250, 179, 135], [245, 155, 130], [249, 210, 149]]
  return PALETTE.dangerStops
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
): Span[] {
  const effStyle: BarStyle = phaseShift
    ? ((percent ?? 0) < 40 ? 'warp' : (percent ?? 0) < 75 ? 'eye' : 'chirp')
    : style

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
  const stops = doppler
    ? dopplerBarStops(percent)
    : isCritical
      ? PALETTE.dangerStops
      : effStyle === 'ecg'
        ? PALETTE.ecgBarStops
        : PALETTE.barStops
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
      col = lerpRgb(col, PALETTE.barTip, wave * 0.5)
    }
    if (isCritical) {
      col = scaleRgb(col, dangerBreath)
    }
    if (isTip) {
      spans.push({
        text: glyph,
        rgb: lerpRgb(col, PALETTE.barTip, effStyle === 'vernier' || effStyle === 'feynman' ? 0.78 : pulse),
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
      rgb: PALETTE.barEmpty,
      sheen: 0.34,
    })
  }
  return spans
}

function badgeColor(style: BadgeStyle): Rgb {
  if (style === 'planet' || style === 'prism') return PALETTE.effortFg
  if (style === 'cradle' || style === 'pendulum') return PALETTE.yellow
  if (style === 'radar' || style === 'helix') return PALETTE.green
  if (style === 'benzene' || style === 'magnet') return PALETTE.orange
  if (style === 'isotope' || style === 'pulsar') return PALETTE.coral
  if (style === 'crystal') return PALETTE.blue
  return PALETTE.teal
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
): { span: Span; width: number } | null {
  if (style === 'off') return null
  const f16 = ((Math.floor(ecgPhase) % ANIM_PHASES_16) + ANIM_PHASES_16) % ANIM_PHASES_16
  if (style === 'ecg') {
    if (!isActive) {
      return {
        span: { text: glyphFromCp(pixel, ECG_FLAT).repeat(ECG_WIDTH), rgb: PALETTE.ecgIdle, sheen: 0.22 },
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
      span: { text, rgb: isActive ? activeRgb : PALETTE.ecgIdle, sheen: isActive ? 0.78 : 0.22 },
      width: ECG_WIDTH,
    }
  }
  if (style === 'gyro') {
    return {
      span: {
        text: glyphFromCp(pixel, GYRO_BASE + (isActive ? f16 : 0)),
        rgb: isActive ? activeRgb : PALETTE.ecgIdle,
        sheen: isActive ? 0.78 : 0.22,
      },
      width: 1,
    }
  }
  if (style === 'osc') {
    if (!isActive) {
      return {
        span: { text: glyphFromCp(pixel, ECG_FLAT).repeat(ECG_WIDTH), rgb: PALETTE.ecgIdle, sheen: 0.22 },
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
        rgb: isActive ? activeRgb : PALETTE.ecgIdle,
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
        rgb: isActive ? activeRgb : PALETTE.ecgIdle,
        sheen: isActive ? 0.78 : 0.22,
      },
      width: 2,
    }
  }
  const cf = isActive ? f16 : 0
  return {
    span: {
      text: glyphFromCp(pixel, CRADLE_L_BASE + cf, CRADLE_R_BASE + cf),
      rgb: isActive ? activeRgb : PALETTE.ecgIdle,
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

function formatPrefsSummary(prefs: ThemePrefs): string {
  const onOff = (v: boolean) => (v ? '开' : '关')
  const badgeIcon = prefs.badge === 'off' ? '•' : buildBadgeGlyph(prefs.badge, 0, prefs.pixel)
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
    `Aurora 科学状态栏 · 当前配置（直接输入 /bar 可打开交互式预览展板，按 v 零重启热切像素/矢量）`,
    `  进度条  ${padDisplay(`${BAR_LABELS[prefs.bar]} (${prefs.bar})`, 28)}  挂件    ${badgeIcon} ${BADGE_LABELS[prefs.badge]} (${prefs.badge}/${prefs.badgePos})`,
    `  TPS 仪  ${padDisplay(`${TPS_METER_LABELS[prefs.tpsMeter]} (${prefs.tpsMeter})`, 28)}  画风    ${prefs.pixel ? '8-BIT 像素' : '矢量原版'} · 残血:${onOff(prefs.lowRed)} · 多普勒:${onOff(prefs.doppler)} · 相变:${onOff(prefs.phaseShift)} · 轮换:${onOff(prefs.cycle)}`,
    `  进度条列表（/bar <名或编号> | /bar next）：`,
    ...barGridLines,
    `  挂件    atom | planet | cradle | radar | benzene | isotope | helix | prism | pulsar | pendulum | magnet | crystal | off`,
    `  TPS 仪  ecg | fft | gyro | cradle | osc | gauge | binary | off    位置  mid | left | right | footer`,
    `  画风    /bar pixel (8-BIT 像素) · /bar vector (矢量原版) · 零重启秒切`,
    `  动态    /bar red [on|off] · /bar doppler [on|off] · /bar phase [on|off] · /bar cycle [on|off] · /bar reset`,
    `  快捷    /bar preset [lab|cyber|swiss|bio|retro|morph|zen] · /bar random · /bar doctor`,
  ].join('\n')
}

function formatPresetList(): string {
  const rows = PRESET_KITS.map((k, idx) => `  ${idx + 1}. ${padDisplay(k.id, 8)} ${padDisplay(k.name, 18)} ${k.desc}`)
  return [`Aurora 精选套装（输入 /bar preset <名称> 一键套用）：`, ...rows].join('\n')
}

function formatDoctorReport(prefs: ThemePrefs, pluginRoot: string): string {
  const sampleRow = (pixel: boolean) => {
    const dna = glyphFromCp(pixel, DNA_CLASSIC_BASE, DNA_CLASSIC_BASE + 4, DNA_CLASSIC_BASE + 8, DNA_CLASSIC_BASE + 12)
    const gear = glyphFromCp(pixel, GEAR_BASE, GEAR_BASE + 8, GEAR_BASE, GEAR_BASE + 8)
    const atom = buildBadgeGlyph('atom', 0, pixel)
    const prism = buildBadgeGlyph('prism', 0, pixel)
    const gauge = glyphFromCp(pixel, GAUGE_L_BASE + 10, GAUGE_R_BASE + 10)
    return `DNA ${dna}  齿轮 ${gear}  原子 ${atom}  三棱镜 ${prism}  转速表 ${gauge}`
  }
  const prefsPath = pluginRoot ? `${pluginRoot}/prefs.json` : '~/.claude/plugins/local/aurora-statusline/prefs.json'
  return [
    `Aurora 科学状态栏 · 自检报告 (v2.1 Dual-Bank)`,
    `  矢量验真：${sampleRow(false)}`,
    `  像素验真：${sampleRow(true)}`,
    `  判断标准：上面两行 10 组都能看到清晰图形 = 双字库字体生效，可用 /bar pixel ↔ /bar vector 零重启热切；若像素行见 □，请运行 .\\install.ps1 升级字体后重开终端一次`,
    `  当前配置：style=${prefs.pixel ? 'pixel' : 'vector'} · bar=${prefs.bar} · badge=${prefs.badge}/${prefs.badgePos} · tps=${prefs.tpsMeter} · red=${prefs.lowRed ? 'on' : 'off'} · doppler=${prefs.doppler ? 'on' : 'off'} · phase=${prefs.phaseShift ? 'on' : 'off'} · cycle=${prefs.cycle ? 'on' : 'off'}`,
    `  同步文件：${prefsPath}（Codex CLI 与 agy CLI 共用）`,
  ].join('\n')
}

export function createPickerState(prefs: ThemePrefs): PickerState {
  return {
    open: false,
    tab: 'bar',
    index: Math.max(0, BAR_ORDER.indexOf(prefs.bar)),
    scroll: 0,
    previewStage: 0,
    backup: { ...prefs },
    committed: false,
  }
}

function pickerItemCount(tab: PickerTab): number {
  if (tab === 'bar') return BAR_ORDER.length
  if (tab === 'badge') return BADGE_ORDER.length
  if (tab === 'tps') return TPS_METER_ORDER.length
  return PICKER_OPTS_ITEMS.length
}

function pickerSelectedIndexForTab(tab: PickerTab, prefs: ThemePrefs): number {
  if (tab === 'bar') return Math.max(0, BAR_ORDER.indexOf(prefs.bar))
  if (tab === 'badge') return Math.max(0, BADGE_ORDER.indexOf(prefs.badge))
  if (tab === 'tps') return Math.max(0, TPS_METER_ORDER.indexOf(prefs.tpsMeter))
  return Math.max(0, PICKER_OPTS_ITEMS.findIndex((it) => it.kind === 'pos' && it.key === prefs.badgePos))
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
  } else if (picker.tab === 'badge') {
    const nextBadge = BADGE_ORDER[picker.index]
    if (nextBadge) prefs.badge = nextBadge
  } else if (picker.tab === 'tps') {
    const nextTps = TPS_METER_ORDER[picker.index]
    if (nextTps) prefs.tpsMeter = nextTps
  } else {
    const item = PICKER_OPTS_ITEMS[picker.index]
    if (item && item.kind === 'pos') {
      prefs.badgePos = item.key as BadgePos
    }
  }
}

function togglePickerCurrentOpt(picker: PickerState, prefs: ThemePrefs): boolean {
  if (picker.tab !== 'opts') return false
  const item = PICKER_OPTS_ITEMS[picker.index]
  if (!item) return false
  if (item.kind === 'pos') {
    prefs.badgePos = item.key as BadgePos
    return true
  }
  const k = item.key as 'pixel' | 'lowRed' | 'doppler' | 'phaseShift' | 'cycle'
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
  picker.index = (((picker.index + delta) % total) + total) % total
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
    return 'redraw'
  }
  if (key === 'p' || key === 'P') {
    picker.previewStage = ((picker.previewStage + 1) % 3) as 0 | 1 | 2
    return 'redraw'
  }
  if (key === 'r' || key === 'R') {
    Object.assign(prefs, createDefaultPrefs())
    picker.index = pickerSelectedIndexForTab(picker.tab, prefs)
    clampPickerScroll(picker)
    return 'redraw'
  }
  if (key === 's' || key === 'S') {
    randomizePrefs(prefs, Date.now() + picker.index * 97 + picker.scroll * 31)
    picker.index = pickerSelectedIndexForTab(picker.tab, prefs)
    clampPickerScroll(picker)
    return 'redraw'
  }
  if (/^[1-7]$/.test(key)) {
    const kit = PRESET_KITS[Number(key) - 1]
    if (kit) {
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
): Promise<boolean> {
  if (!picker.open) {
    picker.backup = { ...prefs }
  }
  picker.committed = false
  picker.tab = 'bar'
  picker.index = Math.max(0, BAR_ORDER.indexOf(prefs.bar))
  picker.scroll = 0
  clampPickerScroll(picker)
  picker.previewStage = 0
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
      rows: 16,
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
  prefs: ThemePrefs,
  picker: PickerState,
): void {
  picker.committed = true
  picker.open = false
  void savePrefs($, prefs)
  void $.ui.close({ id: BAR_PANE_ID, value: 'saved' }).catch(() => {})
  $.ui.invalidate('ui.render')
}

function cancelAndCloseBarStudio(
  $: EngineInterface,
  prefs: ThemePrefs,
  picker: PickerState,
): void {
  if (!picker.committed) {
    Object.assign(prefs, picker.backup)
  }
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

function loadPrefsOnce($: EngineInterface, anim: AnimState, prefs: ThemePrefs): void {
  if (anim.prefsLoaded) return
  anim.prefsLoaded = true
  const root = $.plugin.root
  if (!root) return
  $.fs
    .read(`${root}/prefs.json`)
    .then((raw) => {
      if (typeof raw === 'string') {
        applyPartialPrefs(prefs, JSON.parse(raw.replace(/^\uFEFF/, '')))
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
      description: '打开交互式科学贴纸展板（按 v 零重启切 8-BIT 像素/矢量），或单行组合命令一键套用整套皮肤',
      argumentHint: '[pixel|vector | <风格> badge <挂件> [位置] tps <仪表> | preset <套装> | status | doctor]',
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
  loadPrefsOnce($, anim, prefs)
  registerBarCommandOnce($, anim)
  if (anim.ticker) return
  syncAgents($, anim, live)
  anim.ticker = $.clock.every(TICK_MS, () => {
    const streaming = live.activeSteps.size > 0
    const activeAgents = Math.max(live.runningAgentCount, countActiveSubagentSteps(live))
    const studioOpen = Boolean(picker && picker.open)
    const busy = anim.lastWorking || streaming || activeAgents > 0
    anim.phase += busy || studioOpen ? 0.16 : 0.09
    if (streaming) {
      live.nowMs += TICK_MS
      live.liveTps = computeLiveTps(live)
      const tpsForEcg = live.liveTps ?? live.lastSettledTps ?? 20
      anim.ecgPhase += 0.35 + Math.min(1.45, (tpsForEcg / 120) * 1.45)
    } else if (studioOpen) {
      anim.ecgPhase += 0.72
    } else if (busy) {
      anim.ecgPhase += 0.35
    }
    anim.atomPhase += busy || studioOpen ? 0.72 : 0.24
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
    lastPercent: null,
    cycleArmed: true,
    agentSyncTicks: 0,
    agentSyncInFlight: false,
    baselineSyncInFlight: false,
    commandRegistered: false,
    prefsLoaded: false,
  }
  const live: LiveState = createLiveState()
  const prefs: ThemePrefs = createDefaultPrefs()
  const picker: PickerState = createPickerState(prefs)

  on('session.start', ($, e, next) => {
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
      triggerCycleAdvance($, prefs)
    }
    if (e.reason !== 'clear' && e.reason !== 'resume') {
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
        triggerCycleAdvance($, prefs)
      }
      // After compaction, context drops back down; re-arm for the next full fill.
      anim.cycleArmed = true
      anim.lastPercent = null
    }
    return res
  }).catch((_, e, next) => next(e))

  on('prompt.autocomplete', async (_, e, next) => {
    const beneath = await next(e)
    const mine = completeBarSuggestions(e.text, e.cursor, e.token, e.start, prefs)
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
    const suggestions = completeBarSuggestions(box.text, box.cursor, token, prefixStart, prefs)
    if (suggestions.length === 0) return next(e)
    const picked = suggestions[0]!
    const afterCursor = box.text.slice(box.cursor)
    const needsSpace =
      (picked.text === 'badge' ||
        picked.text === 'tps' ||
        picked.text === 'red' ||
        picked.text === 'cycle' ||
        picked.text === 'doppler' ||
        picked.text === 'phase' ||
        picked.text === 'preset') &&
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
    const rawArgs = (e.args ?? '').trim().toLowerCase()
    if (!rawArgs) {
      const opened = await openBarStudio($, anim, live, prefs, picker)
      if (opened) return {}
      return { text: formatPrefsSummary(prefs) }
    }
    if (rawArgs === 'list' || rawArgs === 'help' || rawArgs === 'status') {
      return { text: formatPrefsSummary(prefs) }
    }
    if (rawArgs === 'doctor' || rawArgs === 'check') {
      return { text: formatDoctorReport(prefs, $.plugin.root ?? '') }
    }
    if (rawArgs === 'preset' || rawArgs === 'presets' || rawArgs === 'theme' || rawArgs === 'themes') {
      return { text: formatPresetList() }
    }

    const tokens = rawArgs.replace(/[\r\n;]+/g, ' ').trim().split(/\s+/).filter(Boolean)
    const TOP_LEVEL_CMDS: readonly string[] = [
      ...BAR_ORDER,
      'pixel',
      '8bit',
      'vector',
      'preset',
      'theme',
      'random',
      'shuffle',
      'next',
      'cycle',
      'doppler',
      'phase',
      'reset',
      'badge',
      'pos',
      'tps',
      'red',
      'danger',
      ...BADGE_ORDER.filter((b) => b !== 'off'),
    ]
    const parseBoolVal = (tok: string | undefined): boolean | 'toggle' | null => {
      if (!tok) return null
      const v = resolveUniqueBarPrefix(tok, ['on', 'off', 'true', 'false', 'toggle']) ?? tok
      if (v === 'on' || v === 'true' || v === '1') return true
      if (v === 'off' || v === 'false' || v === '0') return false
      if (v === 'toggle') return 'toggle'
      return null
    }

    let changed = false
    let explicitPhase = false
    const unknown: string[] = []
    let i = 0

    while (i < tokens.length) {
      const rawTok = tokens[i]!
      if (rawTok === '/bar' || rawTok === 'set' || rawTok === 'apply') {
        i += 1
        continue
      }

      const eqIdx = rawTok.indexOf('=')
      if (eqIdx > 0 && eqIdx < rawTok.length - 1) {
        const k = rawTok.slice(0, eqIdx)
        const v = rawTok.slice(eqIdx + 1)
        if (k === 'bar') {
          const b = /^([1-9]|1[0-6])$/.test(v)
            ? BAR_ORDER[Number(v) - 1]
            : (resolveUniqueBarPrefix(v, BAR_ORDER) ?? v)
          if (b && (BAR_ORDER as readonly string[]).includes(b)) {
            prefs.bar = b as BarStyle
            if (!explicitPhase) prefs.phaseShift = false
            changed = true
          } else {
            unknown.push(rawTok)
          }
        } else if (k === 'badge') {
          const b = resolveUniqueBarPrefix(v, BADGE_ORDER) ?? v
          if ((BADGE_ORDER as readonly string[]).includes(b)) {
            prefs.badge = b as BadgeStyle
            changed = true
          } else {
            unknown.push(rawTok)
          }
        } else if (k === 'pos' || k === 'badgepos') {
          const p = resolveUniqueBarPrefix(v, BADGE_POS_ORDER) ?? v
          if ((BADGE_POS_ORDER as readonly string[]).includes(p)) {
            prefs.badgePos = p as BadgePos
            changed = true
          } else {
            unknown.push(rawTok)
          }
        } else if (k === 'tps' || k === 'tpsmeter') {
          const m = resolveUniqueBarPrefix(v, TPS_METER_ORDER) ?? v
          if ((TPS_METER_ORDER as readonly string[]).includes(m)) {
            prefs.tpsMeter = m as TpsMeterStyle
            changed = true
          } else {
            unknown.push(rawTok)
          }
        } else if (k === 'red' || k === 'danger' || k === 'lowred') {
          const bv = parseBoolVal(v)
          if (bv !== null) {
            prefs.lowRed = bv === 'toggle' ? !prefs.lowRed : bv
            changed = true
          } else {
            unknown.push(rawTok)
          }
        } else if (k === 'doppler') {
          const bv = parseBoolVal(v)
          if (bv !== null) {
            prefs.doppler = bv === 'toggle' ? !prefs.doppler : bv
            changed = true
          } else {
            unknown.push(rawTok)
          }
        } else if (k === 'phase' || k === 'phaseshift') {
          const bv = parseBoolVal(v)
          if (bv !== null) {
            prefs.phaseShift = bv === 'toggle' ? !prefs.phaseShift : bv
            explicitPhase = true
            changed = true
          } else {
            unknown.push(rawTok)
          }
        } else if (k === 'cycle') {
          const bv = parseBoolVal(v)
          if (bv !== null) {
            prefs.cycle = bv === 'toggle' ? !prefs.cycle : bv
            if (prefs.cycle) {
              anim.cycleArmed = anim.lastPercent === null || anim.lastPercent < CYCLE_TRIGGER_PCT
            }
            changed = true
          } else {
            unknown.push(rawTok)
          }
        } else if (k === 'pixel' || k === '8bit') {
          const bv = parseBoolVal(v)
          if (bv !== null) {
            prefs.pixel = bv === 'toggle' ? !prefs.pixel : bv
            changed = true
          } else {
            unknown.push(rawTok)
          }
        } else if (k === 'style' || k === 'font') {
          if (v === 'pixel' || v === '8bit') {
            prefs.pixel = true
            changed = true
          } else if (v === 'vector' || v === 'vec' || v === 'lab') {
            prefs.pixel = false
            changed = true
          } else {
            unknown.push(rawTok)
          }
        } else if (k === 'preset' || k === 'theme') {
          const kit = findPresetKit(v)
          if (kit) {
            Object.assign(prefs, kit.prefs)
            explicitPhase = kit.prefs.phaseShift
            changed = true
          } else {
            unknown.push(rawTok)
          }
        } else {
          unknown.push(rawTok)
        }
        i += 1
        continue
      }

      const cmd = /^([1-9]|1[0-6])$/.test(rawTok)
        ? rawTok
        : (resolveUniqueBarPrefix(rawTok, TOP_LEVEL_CMDS) ?? rawTok)

      if (cmd === 'preset' || cmd === 'theme') {
        i += 1
        const kitName = tokens[i]
        const kit = kitName ? findPresetKit(kitName) : null
        if (kit) {
          Object.assign(prefs, kit.prefs)
          explicitPhase = kit.prefs.phaseShift
          changed = true
          i += 1
        } else {
          unknown.push(kitName ?? rawTok)
          if (kitName) i += 1
        }
      } else if (cmd === 'random' || cmd === 'shuffle') {
        randomizePrefs(prefs, Date.now() + Math.floor(anim.phase * 1000))
        explicitPhase = false
        changed = true
        i += 1
      } else if (cmd === 'next') {
        advanceBarStyle(prefs)
        if (!explicitPhase) prefs.phaseShift = false
        changed = true
        i += 1
      } else if (cmd === 'reset') {
        Object.assign(prefs, createDefaultPrefs())
        anim.cycleArmed = true
        explicitPhase = false
        changed = true
        i += 1
      } else if (/^([1-9]|1[0-6])$/.test(cmd)) {
        prefs.bar = BAR_ORDER[Number(cmd) - 1]!
        if (!explicitPhase) prefs.phaseShift = false
        changed = true
        i += 1
      } else if ((BAR_ORDER as readonly string[]).includes(cmd)) {
        prefs.bar = cmd as BarStyle
        if (!explicitPhase) prefs.phaseShift = false
        changed = true
        i += 1
      } else if (cmd === 'badge') {
        i += 1
        const badgeTargets: readonly string[] = [...BADGE_ORDER, ...BADGE_POS_ORDER]
        let consumed = 0
        while (i < tokens.length && consumed < 2) {
          const nextRaw = tokens[i]!
          if (nextRaw.includes('=') || nextRaw === '/bar') break
          const arg = resolveUniqueBarPrefix(nextRaw, badgeTargets) ?? nextRaw
          if ((BADGE_ORDER as readonly string[]).includes(arg)) {
            prefs.badge = arg as BadgeStyle
            changed = true
            consumed += 1
            i += 1
          } else if ((BADGE_POS_ORDER as readonly string[]).includes(arg)) {
            prefs.badgePos = arg as BadgePos
            changed = true
            consumed += 1
            i += 1
          } else {
            break
          }
        }
        if (consumed === 0) unknown.push(rawTok)
      } else if (cmd === 'pos') {
        i += 1
        const nextRaw = tokens[i]
        const pos = nextRaw ? (resolveUniqueBarPrefix(nextRaw, BADGE_POS_ORDER) ?? nextRaw) : undefined
        if (pos && (BADGE_POS_ORDER as readonly string[]).includes(pos)) {
          prefs.badgePos = pos as BadgePos
          changed = true
          i += 1
        } else {
          unknown.push(rawTok)
        }
      } else if ((BADGE_ORDER as readonly string[]).includes(cmd)) {
        prefs.badge = cmd as BadgeStyle
        changed = true
        i += 1
        const nextRaw = tokens[i]
        if (nextRaw && !nextRaw.includes('=')) {
          const pos = resolveUniqueBarPrefix(nextRaw, BADGE_POS_ORDER) ?? nextRaw
          if ((BADGE_POS_ORDER as readonly string[]).includes(pos)) {
            prefs.badgePos = pos as BadgePos
            i += 1
          }
        }
      } else if (cmd === 'tps') {
        i += 1
        const nextRaw = tokens[i]
        const val = nextRaw ? (resolveUniqueBarPrefix(nextRaw, TPS_METER_ORDER) ?? nextRaw) : undefined
        if (val && (TPS_METER_ORDER as readonly string[]).includes(val)) {
          prefs.tpsMeter = val as TpsMeterStyle
          changed = true
          i += 1
        } else {
          unknown.push(rawTok)
        }
      } else if (cmd === 'red' || cmd === 'danger') {
        i += 1
        const bv = parseBoolVal(tokens[i])
        if (bv !== null) {
          prefs.lowRed = bv === 'toggle' ? !prefs.lowRed : bv
          changed = true
          i += 1
        } else {
          const nextRaw = tokens[i]
          const nextKnown =
            !nextRaw ||
            nextRaw === '/bar' ||
            nextRaw.includes('=') ||
            /^([1-9]|1[0-6])$/.test(nextRaw) ||
            resolveUniqueBarPrefix(nextRaw, TOP_LEVEL_CMDS) !== null
          if (nextKnown) {
            prefs.lowRed = !prefs.lowRed
            changed = true
          } else {
            unknown.push(rawTok)
          }
        }
      } else if (cmd === 'cycle') {
        i += 1
        const bv = parseBoolVal(tokens[i])
        if (bv !== null) {
          prefs.cycle = bv === 'toggle' ? !prefs.cycle : bv
          i += 1
        } else {
          prefs.cycle = !prefs.cycle
        }
        if (prefs.cycle) {
          anim.cycleArmed = anim.lastPercent === null || anim.lastPercent < CYCLE_TRIGGER_PCT
        }
        changed = true
      } else if (cmd === 'doppler') {
        i += 1
        const bv = parseBoolVal(tokens[i])
        if (bv !== null) {
          prefs.doppler = bv === 'toggle' ? !prefs.doppler : bv
          i += 1
        } else {
          prefs.doppler = !prefs.doppler
        }
        changed = true
      } else if (cmd === 'pixel' || cmd === '8bit') {
        i += 1
        const bv = parseBoolVal(tokens[i])
        if (bv !== null) {
          prefs.pixel = bv === 'toggle' ? !prefs.pixel : bv
          i += 1
        } else {
          prefs.pixel = true
        }
        changed = true
      } else if (cmd === 'vector') {
        prefs.pixel = false
        changed = true
        i += 1
      } else if (cmd === 'phase') {
        i += 1
        const bv = parseBoolVal(tokens[i])
        if (bv !== null) {
          prefs.phaseShift = bv === 'toggle' ? !prefs.phaseShift : bv
          i += 1
        } else {
          prefs.phaseShift = !prefs.phaseShift
        }
        explicitPhase = true
        changed = true
      } else {
        unknown.push(rawTok)
        i += 1
      }
    }

    if (!changed) {
      return { text: `未识别参数 "${e.args}"。\n${formatPrefsSummary(prefs)}` }
    }

    if (picker.open) {
      picker.backup = { ...prefs }
      picker.index = pickerSelectedIndexForTab(picker.tab, prefs)
      clampPickerScroll(picker)
    }
    await savePrefs($, prefs)
    $.ui.invalidate('ui.render')
    const warnSuffix = unknown.length > 0 ? `（已忽略未识别项：${unknown.join(' ')}）` : ''
    return {
      text: `已切换：画风=${prefs.pixel ? '8-BIT像素' : '矢量'} · 进度条=${BAR_LABELS[prefs.bar]}(${prefs.bar}) · 徽章=${BADGE_LABELS[prefs.badge]}(${prefs.badge}/${prefs.badgePos}) · TPS仪=${TPS_METER_LABELS[prefs.tpsMeter]}(${prefs.tpsMeter}) · 残血告警=${prefs.lowRed ? '开' : '关'} · 满载轮换=${prefs.cycle ? '开' : '关'} · 多普勒=${prefs.doppler ? '开' : '关'} · 相变=${prefs.phaseShift ? '开' : '关'}${warnSuffix}`,
    }
  })

  on('ui.close', { id: BAR_PANE_ID }, ($, e, next) => {
    if (picker.open) {
      if (!picker.committed) {
        Object.assign(prefs, picker.backup)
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
      confirmAndCloseBarStudio($, prefs, picker)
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
    const cols = Math.max(44, Math.min(104, e.props.bodyColumns || 80))
    const rule = '─'.repeat(cols)
    const dashed = '╌'.repeat(cols)
    const phase = anim.phase
    const stage = PICKER_PREVIEW_STAGES[picker.previewStage]!
    const previewPct = stage.pct
    const previewTps = stage.tps
    const previewAvg = stage.avg

    const renderPlainSpans = (spans: readonly Span[]) =>
      spans.map((s) => (
        <Text color={rgbHex(s.rgb)} weight={s.bold ? 'semibold' : undefined} wrap="clip">
          {s.text}
        </Text>
      ))

    // 1. Header + Tabs
    const tabNodes = PICKER_TABS.map((t, idx) => {
      const active = t === picker.tab
      const label = active ? `[${PICKER_TAB_LABELS[t]}]` : ` ${PICKER_TAB_LABELS[t]} `
      return (
        <Text
          color={active ? rgbHex(PALETTE.teal) : rgbHex(PALETTE.dim)}
          weight={active ? 'semibold' : undefined}
          wrap="clip"
        >
          {idx > 0 ? '  ' : ''}
          {label}
        </Text>
      )
    })

    // 2. Visible 7-row viewport list with LIVE 10fps inline preview per row!
    const total = pickerItemCount(picker.tab)
    const end = Math.min(total, picker.scroll + PICKER_VIEW_ROWS)
    const listRows = []
    const miniBarW = Math.max(8, Math.min(18, cols - 35))

    for (let idx = picker.scroll; idx < end; idx += 1) {
      const focused = idx === picker.index
      const pointer = focused ? '> ' : '  '
      const nameColor = focused ? rgbHex(PALETTE.blue) : rgbHex(PALETTE.model)
      const slugColor = focused ? rgbHex(PALETTE.teal) : rgbHex(PALETTE.dim)

      if (picker.tab === 'bar') {
        const b = BAR_ORDER[idx]!
        const active = b === prefs.bar
        const num = String(idx + 1).padStart(2, '0')
        const mark = active ? '✓' : ' '
        const label = padDisplay(`${num} ${BAR_LABELS[b]}`, 20)
        const slug = padDisplay(b, 10)
        const barSpans = buildBarSpans(previewPct, miniBarW, phase, b, prefs.lowRed, prefs.doppler, false, prefs.pixel)
        listRows.push(
          <Box flexDirection="row" width={cols}>
            <Text color={focused ? rgbHex(PALETTE.teal) : rgbHex(PALETTE.dim)} weight={focused ? 'semibold' : undefined} wrap="clip">
              {pointer}
            </Text>
            <Text color={active ? rgbHex(PALETTE.effortFg) : rgbHex(PALETTE.dim)} wrap="clip">
              {mark}{' '}
            </Text>
            <Text color={nameColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {label}
            </Text>
            <Text color={slugColor} wrap="clip">
              {slug}
            </Text>
            {renderPlainSpans(barSpans)}
          </Box>,
        )
      } else if (picker.tab === 'badge') {
        const b = BADGE_ORDER[idx]!
        const active = b === prefs.badge
        const mark = active ? '✓' : ' '
        const glyph = b === 'off' ? '• ' : padDisplay(buildBadgeGlyph(b, anim.atomPhase, prefs.pixel), 2)
        const gCol = b === 'off' ? PALETTE.dim : badgeColor(b)
        const label = padDisplay(BADGE_LABELS[b], 18)
        const slug = padDisplay(b, 11)
        const widthTag = b === 'off' ? '无' : displayWidth(buildBadgeGlyph(b, 0)) >= 2 ? '2 格无缝' : '1 格紧凑'
        listRows.push(
          <Box flexDirection="row" width={cols}>
            <Text color={focused ? rgbHex(PALETTE.teal) : rgbHex(PALETTE.dim)} weight={focused ? 'semibold' : undefined} wrap="clip">
              {pointer}
            </Text>
            <Text color={active ? rgbHex(PALETTE.effortFg) : rgbHex(PALETTE.dim)} wrap="clip">
              {mark}{' '}
            </Text>
            <Text color={rgbHex(gCol)} wrap="clip">
              {glyph}{'  '}
            </Text>
            <Text color={nameColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {label}
            </Text>
            <Text color={slugColor} wrap="clip">
              {slug}
            </Text>
            <Text color={rgbHex(PALETTE.dim)} wrap="clip">
              {truncateDisplay(widthTag, Math.max(0, cols - 37))}
            </Text>
          </Box>,
        )
      } else if (picker.tab === 'tps') {
        const m = TPS_METER_ORDER[idx]!
        const active = m === prefs.tpsMeter
        const mark = active ? '✓' : ' '
        const meter = buildTpsMeterSpan(m, true, previewTps, anim.ecgPhase, tpsColor(String(previewTps)), prefs.pixel)
        const meterPad = meter ? ' '.repeat(Math.max(0, 5 - meter.width)) : '     '
        const label = padDisplay(TPS_METER_LABELS[m], 18)
        const slug = padDisplay(m, 10)
        listRows.push(
          <Box flexDirection="row" width={cols}>
            <Text color={focused ? rgbHex(PALETTE.teal) : rgbHex(PALETTE.dim)} weight={focused ? 'semibold' : undefined} wrap="clip">
              {pointer}
            </Text>
            <Text color={active ? rgbHex(PALETTE.effortFg) : rgbHex(PALETTE.dim)} wrap="clip">
              {mark}{' '}
            </Text>
            {meter ? (
              <Text color={rgbHex(meter.span.rgb)} wrap="clip">
                {meter.span.text}
                {meterPad}
              </Text>
            ) : (
              <Text color={rgbHex(PALETTE.dim)} wrap="clip">
                {'--   '}
              </Text>
            )}
            <Text color={nameColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {label}
            </Text>
            <Text color={slugColor} wrap="clip">
              {slug}
            </Text>
          </Box>,
        )
      } else {
        const item = PICKER_OPTS_ITEMS[idx]!
        const isPos = item.kind === 'pos'
        const active = isPos
          ? prefs.badgePos === item.key
          : Boolean(prefs[item.key as 'pixel' | 'lowRed' | 'doppler' | 'phaseShift' | 'cycle'])
        const pill = isPos ? (active ? '  ●  ' : '  ○  ') : active ? '[开] ' : '[关] '
        const pillCol = active ? rgbHex(PALETTE.green) : rgbHex(PALETTE.dim)
        const label = padDisplay(item.label, 28)
        listRows.push(
          <Box flexDirection="row" width={cols}>
            <Text color={focused ? rgbHex(PALETTE.teal) : rgbHex(PALETTE.dim)} weight={focused ? 'semibold' : undefined} wrap="clip">
              {pointer}
            </Text>
            <Text color={pillCol} weight={active ? 'semibold' : undefined} wrap="clip">
              {pill}
            </Text>
            <Text color={nameColor} weight={focused ? 'semibold' : undefined} wrap="clip">
              {label}
            </Text>
            <Text color={rgbHex(PALETTE.dim)} wrap="clip">
              {truncateDisplay(item.desc, Math.max(6, cols - 36))}
            </Text>
          </Box>,
        )
      }
    }

    const moreAbove = picker.scroll > 0 ? '↑' : ' '
    const moreBelow = end < total ? '↓' : ' '
    const scrollHint = `${moreAbove}${moreBelow} ${picker.index + 1}/${total}   ${prefs.pixel ? '8-BIT 像素' : '矢量原版'} · ${stage.label}`

    // 3. Full Live 2-Line StatusLine Preview (exact real-time combo!)
    const prevBadgeGlyph = prefs.badge !== 'off' ? buildBadgeGlyph(prefs.badge, anim.atomPhase, prefs.pixel) : ''
    const prevBadgeCol = badgeColor(prefs.badge)
    const prevL1: Span[] = []
    if (prevBadgeGlyph && prefs.badgePos === 'left') {
      prevL1.push({ text: prevBadgeGlyph, rgb: prevBadgeCol, sheen: 0 }, { text: ' ', rgb: PALETTE.dim, sheen: 0 })
    }
    prevL1.push({ text: 'gemini-4-neon', rgb: PALETTE.model, sheen: 0, bold: true })
    if (cols >= 62) {
      prevL1.push({ text: '-cc-format ', rgb: PALETTE.modelMuted, sheen: 0 })
    } else {
      prevL1.push({ text: ' ', rgb: PALETTE.dim, sheen: 0 })
    }
    prevL1.push({ text: 'xhigh', rgb: PALETTE.effortFg, sheen: 0, bold: true })
    if (prevBadgeGlyph && prefs.badgePos === 'mid') {
      prevL1.push(
        { text: ' ', rgb: PALETTE.dim, sheen: 0 },
        { text: prevBadgeGlyph, rgb: prevBadgeCol, sheen: 0 },
        { text: ' ', rgb: PALETTE.dim, sheen: 0 },
        { text: 'Google', rgb: PALETTE.modelSub, sheen: 0 },
      )
    } else {
      prevL1.push({ text: SEP_TEXT, rgb: PALETTE.rule, sheen: 0 }, { text: 'Google', rgb: PALETTE.modelSub, sheen: 0 })
    }

    const prevR1: Span[] = []
    if (prevBadgeGlyph && prefs.badgePos === 'right') {
      prevR1.push({ text: prevBadgeGlyph, rgb: prevBadgeCol, sheen: 0 }, { text: ' · ', rgb: PALETTE.rule, sheen: 0 })
    }
    prevR1.push(
      { text: '51.40M', rgb: PALETTE.blue, sheen: 0, bold: true },
      { text: cols >= 54 ? ' tokens' : ' tok', rgb: PALETTE.dim, sheen: 0 },
    )

    const prevMeter = buildTpsMeterSpan(prefs.tpsMeter, true, previewTps, anim.ecgPhase, tpsColor(String(previewTps)), prefs.pixel)
    const prevR2: Span[] = []
    if (prevMeter) {
      prevR2.push(prevMeter.span, { text: ' ', rgb: PALETTE.dim, sheen: 0 })
    }
    prevR2.push(
      { text: String(previewTps), rgb: tpsColor(String(previewTps)), sheen: 0, bold: true },
      { text: ' tps  ', rgb: PALETTE.dim, sheen: 0 },
      { text: 'avg ', rgb: PALETTE.dim, sheen: 0 },
      { text: String(previewAvg), rgb: PALETTE.yellow, sheen: 0 },
    )

    const showCache = cols >= 68
    const prevR2W = prevR2.reduce((sum, s) => sum + displayWidth(s.text), 0)
    const fixedL2W =
      displayWidth('1M Context ') +
      displayWidth(` ${previewPct}%`) +
      (showCache ? displayWidth(' · cache 63%') : 0)
    const prevBarW = Math.max(6, Math.min(20, cols - fixedL2W - prevR2W - 3))
    const prevL2: Span[] = [
      { text: '1M ', rgb: PALETTE.teal, sheen: 0, bold: true },
      { text: 'Context ', rgb: PALETTE.dim, sheen: 0 },
      ...buildBarSpans(previewPct, prevBarW, phase, prefs.bar, prefs.lowRed, prefs.doppler, prefs.phaseShift, prefs.pixel),
      { text: ` ${previewPct}%`, rgb: previewPct >= 80 ? PALETTE.coral : PALETTE.orange, sheen: 0, bold: true },
    ]
    if (showCache) {
      prevL2.push(
        { text: ' · ', rgb: PALETTE.rule, sheen: 0 },
        { text: 'cache ', rgb: PALETTE.dim, sheen: 0 },
        { text: '63%', rgb: PALETTE.green, sheen: 0 },
      )
    }

    const footerHelp = !e.props.isFocused
      ? '展板未聚焦 · 点击展板或按 Ctrl+X Tab 切回聚焦操作 · Esc 关闭'
      : picker.tab === 'opts'
        ? '↑/↓ 移动 · Space 切换 · v 像素/矢量 · ←/→/Tab 换页 · 1-7 套装 · s 盲盒 · Enter 保存 · Esc 取消'
        : '↑/↓ 预览 · v 像素/矢量 · ←/→/Tab 换页 · 1-7 套装 · s 盲盒 · p 负载 · Enter 保存 · Esc 取消'

    return (
      <Box flexDirection="column" width={cols}>
        <Box flexDirection="row" justifyContent="space-between" width={cols}>
          <Box flexDirection="row" flexShrink={0}>
            <Text color={rgbHex(PALETTE.model)} weight="semibold" wrap="clip">
              Aurora 科学贴纸展板
            </Text>
            <Text color={prefs.pixel ? rgbHex(PALETTE.effortFg) : rgbHex(PALETTE.teal)} weight="semibold" wrap="clip">
              {prefs.pixel ? ' [8-BIT像素]' : ' [矢量]'}
            </Text>
          </Box>
          <Text color={rgbHex(PALETTE.dim)} wrap="clip">
            {truncateDisplay(
              `${BAR_LABELS[prefs.bar]}${prefs.phaseShift ? '[相变]' : ''} · ${BADGE_LABELS[prefs.badge]} · ${TPS_METER_LABELS[prefs.tpsMeter]}`,
              Math.max(10, cols - (prefs.pixel ? 34 : 29)),
            )}
          </Text>
        </Box>
        <Box flexDirection="row" width={cols}>
          {tabNodes}
        </Box>
        <Text color={rgbHex(PALETTE.rule)} wrap="clip">
          {rule}
        </Text>
        {listRows}
        <Box flexDirection="row" justifyContent="space-between" width={cols}>
          <Text color={rgbHex(PALETTE.dim)} wrap="clip">
            {truncateDisplay(scrollHint, prevBadgeGlyph && prefs.badgePos === 'footer' ? Math.max(20, cols - 22) : cols)}
          </Text>
          {prevBadgeGlyph && prefs.badgePos === 'footer' ? (
            <Box flexDirection="row" flexShrink={0}>
              <Text color={rgbHex(PALETTE.dim)} wrap="clip">
                {'底部栏 '}
              </Text>
              <Text color={rgbHex(prevBadgeCol)} wrap="clip">
                {prevBadgeGlyph}
              </Text>
              <Text color={rgbHex(PALETTE.dim)} wrap="clip">
                {' · 3 agents'}
              </Text>
            </Box>
          ) : null}
        </Box>
        <Text color={rgbHex(PALETTE.rule)} wrap="clip">
          {dashed}
        </Text>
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
        <Text color={rgbHex(PALETTE.rule)} wrap="clip">
          {dashed}
        </Text>
        <Text color={rgbHex(PALETTE.dim)} wrap="clip">
          {truncateDisplay(footerHelp, cols)}
        </Text>
      </Box>
    )
  })

  on('ui.render', { component: 'SessionMode' }, ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    if (prefs.badge === 'off' || prefs.badgePos !== 'footer') return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const activeAgents = Math.max(live.runningAgentCount, countActiveSubagentSteps(live))
    const busy = anim.lastWorking || live.activeSteps.size > 0 || activeAgents > 0
    const glyph = buildBadgeGlyph(prefs.badge, anim.atomPhase, prefs.pixel)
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
      estOutputTokens: 0,
    }
    if (stepGen === live.sessionGeneration) {
      live.activeSteps.set(stepId, step)
      if (reqStartMs > live.nowMs) live.nowMs = reqStartMs
    }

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

        if (delta > 0 && stepGen === live.sessionGeneration) {
          const chunkMs = await $.clock.now()
          if (stepGen === live.sessionGeneration) {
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
        }

        yield chunk
      }

      const result = await stream.result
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

    const parsed = parseStatusText(text)
    if (!parsed) return next(e)

    if (parsed.percent !== null) {
      const prevPct = anim.lastPercent
      const curPct = parsed.percent
      anim.lastPercent = curPct
      if (prefs.cycle) {
        if (curPct >= CYCLE_TRIGGER_PCT && anim.cycleArmed) {
          anim.cycleArmed = false
          triggerCycleAdvance($, prefs)
        } else if (curPct <= CYCLE_RESET_PCT) {
          if (prevPct !== null && prevPct >= CYCLE_TRIGGER_PCT && anim.cycleArmed) {
            triggerCycleAdvance($, prefs)
          }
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

    ensureTicker($, anim, live, prefs)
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
          ? buildTpsMeterSpan(prefs.tpsMeter, isBusy, tpsNum, anim.ecgPhase, meterRgb, prefs.pixel)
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

    const badgeGlyph = prefs.badge !== 'off' ? buildBadgeGlyph(prefs.badge, anim.atomPhase, prefs.pixel) : ''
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
      left2Spans.push(
        ...buildBarSpans(parsed.percent, barWidth, phase, prefs.bar, prefs.lowRed, prefs.doppler, prefs.phaseShift, prefs.pixel),
      )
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
