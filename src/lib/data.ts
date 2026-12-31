import raw from '../../public/data/gacha-data.json'
import type { BannerEntry, GachaData, GoodsEntry } from './types'
import { getBannerStatus, type BannerStatus } from './date'

export const gacha = raw as unknown as GachaData
/** 固定语言 预留多语言接口 */
export const lang = 'CN' as const

export const bannerMap = new Map(gacha.banners.map((banner) => [banner.id, banner]))

/** 归档分组 进行中卡池只在首屏「当期卡池」展示 避免与归档「开放中」重复 */
export const groupOrder: BannerStatus[] = ['upcoming', 'permanent', 'ended']

export const filterItems = [
  { key: 'all', i18n: 'filter.all' },
  { key: 'ongoing', i18n: 'filter.ongoing' },
  { key: 'upcoming', i18n: 'filter.upcoming' },
  { key: 'ended', i18n: 'filter.ended' },
  { key: 'permanent', i18n: 'filter.permanent' },
  { key: 'standard', i18n: 'filter.standard' },
  { key: 'trekker', i18n: 'filter.trekker' },
  { key: 'disc', i18n: 'filter.disc' },
  { key: 'limited', i18n: 'filter.limited' },
  { key: 'rerun', i18n: 'filter.rerun' },
  { key: 'special', i18n: 'filter.special' }
]

/** 当期卡池 UP 优先复刻随后 */
export function currentPools(): BannerEntry[] {
  const now = new Date()
  return gacha.banners
    .filter((banner) => getBannerStatus(banner, now) === 'ongoing')
    .sort((a, b) => {
      if (a.isRerun !== b.isRerun) return a.isRerun ? 1 : -1
      const kindA = a.poolKind === 'trekker' ? 0 : a.poolKind === 'disc' ? 1 : 0.5
      const kindB = b.poolKind === 'trekker' ? 0 : b.poolKind === 'disc' ? 1 : 0.5
      if (kindA !== kindB) return kindA - kindB
      return b.sort - a.sort || b.id - a.id
    })
}

/** 首屏主推卡池 */
export function featuredBanner(): BannerEntry | null {
  const pools = currentPools().filter((banner) => !banner.isRerun)
  const fresh = pools.find((banner) => banner.poolKind === 'trekker') ?? pools[0]
  if (fresh) return fresh
  const upcoming = gacha.banners
    .filter((banner) => banner.bucket === 'upcoming' && !banner.isRerun)
    .sort((a, b) => Date.parse(a.startTime ?? '') - Date.parse(b.startTime ?? ''))
  return upcoming[0] ?? null
}

/** 归档分组 */
export function archiveGroups() {
  const now = new Date()
  return groupOrder.map((key) => ({
    key,
    banners: gacha.banners.filter((banner) => getBannerStatus(banner, now) === key)
  }))
}

/** 卡池全部 UP 货物 无 UP 时回退前三个 */
export function upGoods(banner: BannerEntry) {
  const featured = banner.goods.filter((goods) => goods.featured)
  return featured.length > 0 ? featured : banner.goods.slice(0, 3)
}

/** UP 类型徽章 限定 限时 常驻 特殊 */
export interface UpTypeBadge {
  key: 'limited' | 'standard' | 'permanent' | 'special'
  text: string
}

/** 根据卡池徽章返回 UP 类型 */
export function upTypeBadge(banner: BannerEntry): UpTypeBadge {
  const list = banner.badges ?? []
  if (list.includes('limited')) return { key: 'limited', text: '限定' }
  if (list.includes('permanent')) return { key: 'permanent', text: '常驻' }
  if (list.includes('special')) return { key: 'special', text: '特殊' }
  return { key: 'standard', text: '限时' }
}

/** 卡池 5★ UP 数量徽章 单UP 双UP 多UP */
export function upCountBadge(banner: BannerEntry): { key: 'single' | 'double' | 'multi', text: string } | null {
  const count = banner.goods.filter((goods) => goods.featured && goods.rarity === 5).length
  if (count === 1) return { key: 'single', text: '单UP' }
  if (count === 2) return { key: 'double', text: '双UP' }
  if (count > 2) return { key: 'multi', text: '多UP' }
  return null
}

/** 卡池持续天数 */
export function bannerDays(banner: BannerEntry): number {
  if (!banner.startTime || !banner.endTime) return 0
  return Math.max(1, Math.round((Date.parse(banner.endTime) - Date.parse(banner.startTime)) / 86400000))
}

export interface PeriodPool {
  banner: BannerEntry
  up: ReturnType<typeof upGoods>
}

export interface TimelinePeriod {
  key: string
  start: string
  end: string
  days: number
  status: BannerStatus
  pools: PeriodPool[]
}

/** 同期分组 旅人池与对应的秘纹池归为一期 */
export function buildPeriods(): { periods: TimelinePeriod[], total: number, ongoing: number, avgDays: number } {
  const now = new Date()
  const timed = gacha.banners.filter((banner) => banner.startTime && banner.endTime)
  const kindRank: Record<string, number> = { trekker: 0, disc: 1, mixed: 2 }
  const buckets = new Map<string, BannerEntry[]>()
  for (const banner of timed) {
    const key = `${banner.startTime}|${banner.endTime}`
    const list = buckets.get(key) ?? []
    list.push(banner)
    buckets.set(key, list)
  }
  const periods: TimelinePeriod[] = [...buckets.entries()].map(([key, list]) => {
    const poolOrder = (a: BannerEntry, b: BannerEntry) =>
      (kindRank[a.poolKind] ?? 3) - (kindRank[b.poolKind] ?? 3) || b.id - a.id
    list.sort(poolOrder)
    const days = bannerDays(list[0])
    return {
      key,
      start: list[0].startTime as string,
      end: list[0].endTime as string,
      days,
      status: getBannerStatus(list[0], now),
      pools: list.map((banner) => ({ banner, up: upGoods(banner) }))
    }
  })
  periods.sort((a, b) => Date.parse(b.start) - Date.parse(a.start))
  const ongoing = periods.filter((period) => period.status === 'ongoing').length
  const avgDays = Math.round(periods.reduce((sum, period) => sum + period.days, 0) / Math.max(1, periods.length))
  return { periods, total: periods.length, ongoing, avgDays }
}

/** 期窗口到卡池的索引 用于找同期配对池 */
function windowIndex(): Map<string, BannerEntry[]> {
  const map = new Map<string, BannerEntry[]>()
  for (const banner of gacha.banners) {
    if (!banner.startTime || !banner.endTime) continue
    const key = `${banner.startTime}|${banner.endTime}`
    const list = map.get(key) ?? []
    list.push(banner)
    map.set(key, list)
  }
  return map
}

/** 卡池结束时间 缺失时回退开始时间 */
function endOf(banner: BannerEntry): string {
  return banner.endTime ?? banner.startTime ?? ''
}

/** 距结束日期的天数 未来结束的卡池按 0 计 */
function daysSinceEnd(now: number, end: string): number {
  return Math.max(0, Math.floor((now - Date.parse(end)) / 86400000))
}

export interface SuitePair {
  trekker: GoodsEntry
  disc: GoodsEntry
  appearances: { date: string, banner: BannerEntry, partner: BannerEntry, partnerDisc?: GoodsEntry, historyUp: boolean }[]
  ongoing: boolean
  upcoming: boolean
  sinceDate: string
  sinceLast: number
  /** 是否属于常驻池 5★ 阵容 */
  permanent: boolean
  /** 加入常驻池的日期 初始常驻为 null */
  permanentDate: string | null
}

/** 复刻套 5 星旅人与同期 5 星秘纹绑定为一套 角色配专武 并覆盖全部常驻 5★ */
export function buildSuites(): { suites: SuitePair[], total: number, recurring: number, avgGap: number, minSince: number } {
  const windows = windowIndex()
  const goodsIndex = new Map<number, GoodsEntry>()
  for (const banner of gacha.banners) {
    for (const goods of banner.goods) {
      if (!goodsIndex.has(goods.id)) goodsIndex.set(goods.id, goods)
    }
  }
  const permanentBanner = gacha.banners.find((banner) => banner.gachaType === 2) ?? null
  const permanentPartnerBanner = gacha.banners.find((banner) => banner.gachaType === 4) ?? null
  const permanentTrekkers = permanentBanner?.poolSnapshot?.fiveStar ?? []
  const permanentDiscs = permanentPartnerBanner?.poolSnapshot?.fiveStar ?? []
  const permanentTrekkerIds = new Set(permanentTrekkers)
  const permanentDiscOf = (trekkerId: number): GoodsEntry | undefined => {
    const index = permanentTrekkers.indexOf(trekkerId)
    if (index < 0) return undefined
    return goodsIndex.get(permanentDiscs[index])
  }
  const arrivals = gacha.standardArrivals ?? {}
  /** 入常驻日期 同期配对的 5★ 秘纹与主 UP 旅人共享日期 */
  const arrivalDateOf = (trekkerId: number): string | null => arrivals[trekkerId]?.date ?? null

  const byTrekker = new Map<number, { goods: GoodsEntry, banners: BannerEntry[] }>()
  for (const banner of gacha.banners) {
    /** 命定奇遇等常驻 UP 池有起止时间 同样计入登场史 仅排除无时间的常驻基准池 */
    if (!banner.startTime) continue
    for (const goods of banner.goods.filter((entry) => entry.featured && entry.rarity === 5 && entry.kind === 'trekker')) {
      const entry = byTrekker.get(goods.id) ?? { goods, banners: [] }
      if (!entry.banners.some((item) => item.id === banner.id)) entry.banners.push(banner)
      byTrekker.set(goods.id, entry)
    }
  }
  /** 同期配对池 双 UP 时按主 UP 与历史 UP 对应配对 */
  const partnerOf = (banner: BannerEntry, goods: GoodsEntry) => {
    const historyUp = banner.goods.find((entry) => entry.id === goods.id)?.historyUp === true
    const sameWindow = windows.get(`${banner.startTime}|${banner.endTime}`) ?? []
    const candidates = sameWindow.filter((item) => item.id !== banner.id)
    const findDisc = (match: boolean) => {
      for (const item of candidates) {
        if (item.poolKind !== 'disc') continue
        const disc = item.goods.find((entry) =>
          entry.featured && entry.rarity === 5 && entry.kind === 'disc' && (entry.historyUp === true) === match)
        if (disc) return { partner: item, partnerDisc: disc }
      }
      return null
    }
    return findDisc(historyUp) ?? findDisc(false)
      ?? { partner: candidates.find((item) => item.poolKind === 'disc') ?? candidates[0] ?? banner }
  }
  const now = Date.now()
  const suites: SuitePair[] = [...byTrekker.values()].map(({ goods, banners }) => {
    const sorted = [...banners].sort((a, b) => Date.parse(a.startTime as string) - Date.parse(b.startTime as string))
    const appearances = sorted.map((banner) => ({
      date: banner.startTime as string,
      banner,
      historyUp: banner.goods.find((entry) => entry.id === goods.id)?.historyUp === true,
      ...partnerOf(banner, goods)
    }))
    const permanent = permanentTrekkerIds.has(goods.id) || arrivalDateOf(goods.id) !== null
    const fallbackDisc = permanentDiscOf(goods.id)
    return {
      trekker: goods,
      disc: fallbackDisc ?? ({ ...goods, id: -goods.id, name: '', kind: 'disc' } as GoodsEntry),
      appearances,
      ongoing: false,
      upcoming: false,
      sinceDate: '',
      sinceLast: 0,
      permanent,
      permanentDate: permanent ? arrivalDateOf(goods.id) : null
    }
  })
  for (const suite of suites) {
    const first = suite.appearances[0]
    if (first?.partnerDisc) suite.disc = first.partnerDisc
    const last = suite.appearances[suite.appearances.length - 1]
    if (!last) continue
    const status = getBannerStatus(last.banner, new Date())
    suite.ongoing = status === 'ongoing'
    suite.upcoming = status === 'upcoming'
    suite.sinceDate = suite.upcoming ? '' : endOf(last.banner)
    suite.sinceLast = suite.upcoming ? 0 : daysSinceEnd(now, suite.sinceDate)
  }
  suites.sort((a, b) => {
    if (a.ongoing !== b.ongoing) return a.ongoing ? -1 : 1
    if (a.ongoing && b.ongoing) return a.sinceLast - b.sinceLast
    return b.sinceLast - a.sinceLast
  })
  const recurring = suites.filter((suite) => suite.appearances.length > 1)
  const gaps = recurring.flatMap((suite) => suite.appearances.slice(1).map((node, index) => (Date.parse(node.date) - Date.parse(suite.appearances[index].date)) / 86400000))
  const avgGap = gaps.length > 0 ? Math.round(gaps.reduce((sum, value) => sum + value, 0) / gaps.length) : 0
  const minSince = suites.length > 0 ? Math.min(...suites.map((suite) => suite.sinceLast)) : 0
  return { suites, total: suites.length, recurring: recurring.length, avgGap, minSince }
}

export interface StarRecord {
  goods: GoodsEntry
  banners: BannerEntry[]
  count: number
  first: string
  last: string
  sinceDate: string
  sinceLast: number
}

/** 4 星陪跑的登场史 旅人与秘纹分列 */
export function buildFourStars(): { trekkers: StarRecord[], discs: StarRecord[] } {
  const collect = (kind: 'trekker' | 'disc') => {
    const byGoods = new Map<number, { goods: GoodsEntry, banners: BannerEntry[] }>()
    for (const banner of gacha.banners) {
      if (!banner.startTime) continue
      for (const goods of banner.goods.filter((entry) => entry.featured && entry.rarity === 4 && entry.kind === kind)) {
        const entry = byGoods.get(goods.id) ?? { goods, banners: [] }
        if (!entry.banners.some((item) => item.id === banner.id)) entry.banners.push(banner)
        byGoods.set(goods.id, entry)
      }
    }
    const now = Date.now()
    return [...byGoods.values()].map(({ goods, banners }) => {
      const sorted = [...banners].sort((a, b) => Date.parse(a.startTime as string) - Date.parse(b.startTime as string))
      const lastBanner = sorted[sorted.length - 1]
      const sinceDate = endOf(lastBanner)
      return {
        goods,
        banners: sorted,
        count: sorted.length,
        first: sorted[0].startTime as string,
        last: lastBanner.startTime as string,
        sinceDate,
        sinceLast: daysSinceEnd(now, sinceDate)
      }
    }).sort((a, b) => b.sinceLast - a.sinceLast)
  }
  return { trekkers: collect('trekker'), discs: collect('disc') }
}

export interface StandardArrivalGroup {
  date: string
  source: string
  reason: string
  kind: 'trekker' | 'disc'
  bannerId: number | null
  bannerFile: string | null
  goods: GoodsEntry[]
}

export interface StandardRarityGroup {
  key: string
  label: string
  goods: GoodsEntry[]
}

export interface StandardPoolInfo {
  id: number
  name: string
  bannerFile: string | null
}

/** 常驻池新增角色与全部货物 以启程卡池货物为默认基准 */
export function buildStandard(): {
  groups: StandardArrivalGroup[]
  additions: GoodsEntry[]
  catalog: { trekker: StandardRarityGroup[], disc: StandardRarityGroup[] }
  pools: { trekker: StandardPoolInfo, disc: StandardPoolInfo }
} {
  const goodsIndex = new Map<number, GoodsEntry>()
  for (const banner of gacha.banners) {
    for (const goods of banner.goods) {
      if (!goodsIndex.has(goods.id)) goodsIndex.set(goods.id, goods)
    }
  }

  const starter = gacha.banners.find((banner) => banner.gachaType === 5)
  const baseline = new Set(starter?.goods
    .filter((goods) => goods.rarity === 5 && goods.kind === 'trekker')
    .map((goods) => goods.id) ?? [])
  const permanent = gacha.banners.find((banner) => banner.gachaType === 2)
  const additions = (permanent?.poolSnapshot?.fiveStar ?? [])
    .filter((id) => !baseline.has(id))
    .map((id) => goodsIndex.get(id))
    .filter((goods): goods is GoodsEntry => Boolean(goods))

  /** 常驻新增的日期与来源 按角色分别记录 已记录过的保持不变 */
  const arrivals = gacha.standardArrivals ?? {}
  type Arrival = { date: string, source: string, bannerId: number | null }
  const arrivalOf = (goods: GoodsEntry): Arrival => arrivals[goods.id] ?? {
    date: gacha.generatedAt.slice(0, 10),
    source: '版本更新',
    bannerId: null
  }

  /** 入池当天把新常驻货物作为陪跑的当期卡池作为封面 */
  const arrivalCover = (goods: GoodsEntry, date: string): BannerEntry | undefined => {
    const matches = gacha.banners.filter((banner) => {
      if (!banner.startTime) return false
      const start = banner.startTime.slice(0, 10)
      const end = banner.endTime?.slice(0, 10) ?? ''
      if (start > date || (end && end < date)) return false
      return banner.goods.some((item) => item.id === goods.id && !item.featured)
    })
    return matches.find((banner) => banner.poolKind === goods.kind && !banner.isRerun)
      ?? matches.find((banner) => banner.poolKind === goods.kind)
      ?? matches.find((banner) => !banner.isRerun)
      ?? matches[0]
  }

  /** 旅人入常驻时 同期限定池的五星秘纹作为伴生入池货物 */
  const discArrivals = new Map<number, Arrival>()
  const pairedDiscs = (items: GoodsEntry[]): GoodsEntry[] => {
    const result: GoodsEntry[] = []
    for (const goods of items) {
      const limited = gacha.banners.find((banner) =>
        !banner.permanent && banner.startTime &&
        banner.goods.some((item) => item.featured && item.rarity === 5 && item.id === goods.id))
      if (!limited) continue
      const paired = gacha.banners.find((banner) =>
        !banner.permanent && banner.id !== limited.id &&
        banner.startTime === limited.startTime && banner.endTime === limited.endTime)
      const disc = paired?.goods.find((item) => item.featured && item.rarity === 5 && item.kind === 'disc')
      if (disc && !result.some((item) => item.id === disc.id)) {
        result.push(disc)
        discArrivals.set(disc.id, arrivalOf(goods))
      }
    }
    return result
  }

  const discAdditions = pairedDiscs(additions)
  const groupMap = new Map<string, StandardArrivalGroup>()
  const addGroup = (goods: GoodsEntry, arrival: Arrival, kind: 'trekker' | 'disc'): void => {
    const key = `${arrival.date}|${arrival.source}|${kind}`
    let group = groupMap.get(key)
    if (!group) {
      /** 秘纹组使用同期限定秘纹池 避免跳转到旅人或混合池 */
      const banner = arrival.bannerId === null || kind === 'disc'
        ? arrivalCover(goods, arrival.date)
        : gacha.banners.find((item) => item.id === arrival.bannerId)
      group = {
        date: arrival.date,
        source: arrival.source,
        reason: `${arrival.source}加入常驻`,
        kind,
        bannerId: banner?.id ?? null,
        bannerFile: banner?.assets.display ?? null,
        goods: []
      }
      groupMap.set(key, group)
    }
    if (!group.goods.some((item) => item.id === goods.id)) group.goods.push(goods)
  }
  for (const goods of additions) addGroup(goods, arrivalOf(goods), 'trekker')
  for (const goods of discAdditions) addGroup(goods, discArrivals.get(goods.id) ?? arrivalOf(goods), 'disc')
  const groups = [...groupMap.values()].sort((a, b) => b.date.localeCompare(a.date))

  const catalogOf = (gachaType: number): StandardRarityGroup[] => {
    const banner = gacha.banners.find((item) => item.gachaType === gachaType)
    const seen = new Set<number>()
    const goods = (banner?.goods ?? []).filter((item) => {
      if (seen.has(item.id)) return false
      seen.add(item.id)
      return true
    })
    const groups: StandardRarityGroup[] = []
    for (const rarity of [5, 4, 3]) {
      for (const kind of ['trekker', 'disc'] as const) {
        const list = goods.filter((item) => item.rarity === rarity && item.kind === kind)
        if (list.length === 0) continue
        groups.push({
          key: `${rarity}-${kind}`,
          label: `可能出现的${rarity}星${kind === 'trekker' ? '旅人' : '秘纹'}`,
          goods: list
        })
      }
    }
    return groups
  }

  const poolInfoOf = (gachaType: number): StandardPoolInfo => {
    const banner = gacha.banners.find((item) => item.gachaType === gachaType)
    return {
      id: banner?.id ?? 0,
      name: banner?.name ?? '',
      bannerFile: banner?.assets.display ?? null
    }
  }

  return {
    groups,
    additions,
    catalog: { trekker: catalogOf(2), disc: catalogOf(4) },
    pools: { trekker: poolInfoOf(2), disc: poolInfoOf(4) }
  }
}

/** 货物在 stelladb 的详情地址 */
