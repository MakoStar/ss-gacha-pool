/** 复刻表搜索与多选筛选状态 默认排除常驻 空集合表示全部 */
const rosterFilters = new Set<string>(['exclude-permanent'])
let rosterQuery = ''

/** 切换筛选项 全部按钮清空已选 同维度或 跨维度且 */
export function setRosterFilter(key: string): void {
  if (key === 'all') {
    rosterFilters.clear()
  } else if (rosterFilters.has(key)) {
    rosterFilters.delete(key)
  } else {
    rosterFilters.add(key)
  }
  for (const button of document.querySelectorAll<HTMLElement>('[data-roster-filter]')) {
    const value = button.dataset.rosterFilter ?? ''
    const active = value === 'all' ? rosterFilters.size === 0 : rosterFilters.has(value)
    button.classList.toggle('is-active', active)
    button.setAttribute('aria-pressed', String(active))
  }
}

/** 设置搜索关键词 */
export function setRosterQuery(value: string): void {
  rosterQuery = value.trim().toLowerCase()
  const clear = document.querySelector<HTMLElement>('[data-roster-search-clear]')
  if (clear) clear.hidden = rosterQuery === ''
}

/** 判断是否命中当前筛选条件 常驻历史分组不受排除常驻影响 */
function matchesRow(row: HTMLElement, inPermanentGroup: boolean): boolean {
  const upType = row.dataset.upType ?? ''
  const permanent = row.dataset.permanent === 'true'
  const count = Number(row.dataset.count ?? 0)

  const types = ['limited', 'standard', 'permanent'].filter((key) => rosterFilters.has(key))
  if (types.length > 0 && !types.includes(upType)) return false
  if (!inPermanentGroup && rosterFilters.has('exclude-permanent') && permanent) return false

  const states = ['rerun', 'first'].filter((key) => rosterFilters.has(key))
  if (states.length > 0) {
    const hit = states.some((key) => key === 'rerun' ? count > 1 : count <= 1)
    if (!hit) return false
  }
  const days = ['50', '100', '150', '200', '300'].filter((key) => rosterFilters.has(`days-${key}`))
  if (days.length > 0) {
    const min = Math.min(...days.map(Number))
    if (Number(row.dataset.sinceLast ?? 0) < min) return false
  }
  return rosterQuery === '' || (row.dataset.search ?? '').includes(rosterQuery)
}

/** 应用搜索与筛选并更新分组和标签计数 */
export function applyRosterFilters(): void {
  const panels = [...document.querySelectorAll<HTMLElement>('[data-roster-panel]')]
  if (panels.length === 0) return

  for (const panel of panels) {
    let visible = 0
    for (const row of panel.querySelectorAll<HTMLElement>('.hist-row')) {
      const inPermanentGroup = Boolean(row.closest('[data-roster-group="permanent"]'))
      const shown = matchesRow(row, inPermanentGroup)
      row.hidden = !shown
      if (shown) visible += 1
    }
    for (const group of panel.querySelectorAll<HTMLElement>('.row-group')) {
      const shown = [...group.querySelectorAll<HTMLElement>('.hist-row')].filter((row) => !row.hidden).length
      const countNode = group.querySelector<HTMLElement>('.row-group-count')
      if (countNode) countNode.textContent = String(shown)
      group.hidden = shown === 0
    }
    const tabCount = document.querySelector<HTMLElement>(
      `[data-roster-tab="${panel.dataset.rosterPanel}"] .roster-tab-count`
    )
    if (tabCount) tabCount.textContent = String(visible)
  }

  const active = document.querySelector<HTMLElement>('.roster-panel.is-active')
  const activeCount = active
    ? [...active.querySelectorAll<HTMLElement>('.hist-row')].filter((row) => !row.hidden).length
    : 0
  const empty = document.querySelector<HTMLElement>('[data-roster-empty]')
  if (empty) empty.hidden = activeCount !== 0
}

/** 绑定复刻表搜索输入框 */
export function bindRosterControls(): void {
  const input = document.querySelector<HTMLInputElement>('[data-roster-search]')
  const clear = document.querySelector<HTMLElement>('[data-roster-search-clear]')
  if (!input) return
  input.addEventListener('input', () => {
    setRosterQuery(input.value)
    applyRosterFilters()
  })
  clear?.addEventListener('click', () => {
    input.value = ''
    setRosterQuery('')
    applyRosterFilters()
    input.focus()
  })
}
