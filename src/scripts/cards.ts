import { bannerProgress, formatPeriod, formatRelative, getBannerStatus, sinceTier, statusText } from '../lib/date'
import { findBanner, getFilters, getLang, getSearch, groupGrids } from './state'

/** 按实时状态把卡片移入对应分组 */
export function regroupCards(): void {
  for (const card of document.querySelectorAll<HTMLElement>('.banner-card')) {
    if (card.closest('.current-section, .hero')) continue
    const target = groupGrids.get(card.dataset.status ?? '')
    if (target && card.parentElement !== target) target.appendChild(card)
  }
  for (const grid of groupGrids.values()) {
    const group = grid.closest<HTMLElement>('[data-group]')
    if (!group) continue
    const count = grid.querySelectorAll('.banner-card').length
    const countNode = group.querySelector<HTMLElement>('[data-group-count]')
    if (countNode) countNode.textContent = String(count)
    const emptyNode = group.querySelector<HTMLElement>('[data-group-empty]')
    if (emptyNode) emptyNode.hidden = count !== 0
    group.style.display = count === 0 ? 'none' : ''
  }
}

/** 刷新卡片状态周期与倒计时 */
export function updateLiveState(): void {
  const now = new Date()
  const lang = getLang()
  for (const card of document.querySelectorAll<HTMLElement>('[data-banner-card]')) {
    const banner = findBanner(Number(card.dataset.bannerId))
    if (!banner) continue
    const status = getBannerStatus(banner, now)
    const pill = card.querySelector<HTMLElement>('[data-status-pill]')
    const period = card.querySelector<HTMLElement>('[data-period]')
    const relative = card.querySelector<HTMLElement>('[data-relative]')
    const progress = card.querySelector<HTMLElement>('[data-progress]')
    card.dataset.status = status
    if (pill) {
      pill.textContent = statusText(status, lang)
      pill.dataset.statusText = status
    }
    if (period) period.textContent = formatPeriod(banner, lang)
    if (relative) relative.textContent = formatRelative(banner, now, lang)
    if (progress) progress.style.width = `${bannerProgress(banner, now)}%`
    for (const className of ['status-ongoing', 'status-upcoming', 'status-ended', 'status-permanent']) {
      card.classList.remove(className)
    }
    card.classList.add(`status-${status}`)
  }
}

/** 距今天数 */
function daysSince(date: string): number | null {
  const stamp = Date.parse(date)
  return Number.isFinite(stamp) ? Math.max(0, Math.floor((Date.now() - stamp) / 86400000)) : null
}

/** 距今的天 时 分 */
function elapsedLabel(date: string): { days: number, rest: string } | null {
  const stamp = Date.parse(date)
  if (!Number.isFinite(stamp)) return null
  const diff = Math.max(0, Date.now() - stamp)
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor((diff % 86400000) / 3600000)
  const minutes = Math.floor((diff % 3600000) / 60000)
  return { days, rest: `${hours} 小时 ${minutes} 分` }
}

/** 刷新复刻等待时间 构建期写入的数值会随日期过期 */
export function updateSinceCounters(): void {
  for (const node of document.querySelectorAll<HTMLElement>('[data-since-date]')) {
    const date = node.dataset.sinceDate ?? ''
    const elapsed = elapsedLabel(date)
    const days = daysSince(date)
    if (elapsed === null || days === null) continue
    node.innerHTML = `距上次 UP ${elapsed.days} 天<span class="hr-since-rest"> ${elapsed.rest}</span>`
    node.dataset.sinceTier = String(sinceTier(elapsed.days))
    const bar = node.closest('.hr-main')?.querySelector<HTMLElement>('[data-since-bar]')
    if (bar) bar.style.width = `${Math.min(100, (days / 400) * 100)}%`
  }
  for (const node of document.querySelectorAll<HTMLElement>('[data-since-days]')) {
    const days = daysSince(node.dataset.sinceDays ?? '')
    if (days !== null) node.textContent = `${days} 天`
  }
  for (const bar of document.querySelectorAll<HTMLElement>('.hr-bar-fill[data-period-start][data-period-end]')) {
    const start = Date.parse(bar.dataset.periodStart ?? '')
    const end = Date.parse(bar.dataset.periodEnd ?? '')
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
    const left = Math.max(0, Math.min(100, ((end - Date.now()) / (end - start)) * 100))
    bar.style.width = `${left}%`
  }
}

/** 多选筛选条件 同维度取或 跨维度取且 */
function matchesFilter(card: HTMLElement, filters: Set<string>): boolean {
  if (filters.size === 0) return true
  const status = card.dataset.status ?? ''
  const statuses = ['ongoing', 'upcoming', 'ended', 'permanent'].filter((key) => filters.has(key))
  if (statuses.length > 0 && !statuses.includes(status)) return false
  const kinds = ['trekker', 'disc'].filter((key) => filters.has(key))
  if (kinds.length > 0 && !kinds.includes(card.dataset.kind ?? '')) return false
  const badges = (card.dataset.badges ?? '').split(',').filter(Boolean)
  const badgeFilters = ['standard', 'limited', 'rerun', 'special'].filter((key) => filters.has(key))
  if (badgeFilters.length > 0 && !badgeFilters.some((key) => badges.includes(key))) return false
  return true
}

/** 应用类型筛选与搜索条件 */
export function applyFilters(): void {
  const filters = getFilters()
  let visibleCount = 0
  if (groupGrids.size === 0) return
  const searchQuery = getSearch()

  for (const card of document.querySelectorAll<HTMLElement>('.archive-grid .banner-card, .current-section .banner-card')) {
    const visible = matchesFilter(card, filters)
      && (searchQuery === '' || (card.dataset.search ?? '').includes(searchQuery))
    card.classList.toggle('is-filtered', !visible)
    if (visible) visibleCount += 1
  }
  for (const button of document.querySelectorAll<HTMLElement>('[data-filter]')) {
    const key = button.dataset.filter ?? ''
    const active = key === 'all' ? filters.size === 0 : filters.has(key)
    button.classList.toggle('is-active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  for (const grid of groupGrids.values()) {
    const group = grid.closest<HTMLElement>('[data-group]')
    if (!group) continue
    const shown = [...grid.querySelectorAll<HTMLElement>('.banner-card')]
      .filter((card) => !card.classList.contains('is-filtered')).length
    group.style.display = shown === 0 ? 'none' : ''
    const countNode = group.querySelector<HTMLElement>('[data-group-count]')
    if (countNode) countNode.textContent = String(shown)
    const emptyNode = group.querySelector<HTMLElement>('[data-group-empty]')
    if (emptyNode) emptyNode.hidden = shown !== 0
  }
  const archiveCount = document.querySelector<HTMLElement>('[data-archive-count]')
  if (archiveCount) archiveCount.textContent = String(visibleCount)
  const searchEmpty = document.querySelector<HTMLElement>('[data-search-empty]')
  if (searchEmpty) searchEmpty.hidden = visibleCount !== 0
  const searchClear = document.querySelector<HTMLElement>('[data-search-clear]')
  if (searchClear) searchClear.hidden = searchQuery === ''
}
