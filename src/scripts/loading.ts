/** 加载屏状态与资源计数 */
import { getLang } from './state'

const started = Date.now()
let dataDone = false
let imagesDone = 0
let imagesTotal = 0
let closed = false

/** 读取加载屏节点 */
function nodes() {
  return {
    screen: document.getElementById('loading-screen'),
    stage: document.getElementById('loading-stage'),
    count: document.getElementById('loading-count'),
    detail: document.getElementById('loading-detail'),
    percent: document.getElementById('loading-percent'),
    bar: document.getElementById('loading-bar')
  }
}

/** 刷新进度文案与进度条 */
function render(): void {
  const { stage, count, detail, percent, bar } = nodes()
  const total = 1 + imagesTotal
  const done = (dataDone ? 1 : 0) + imagesDone
  const value = total > 0 ? Math.round((done / total) * 100) : 0
  const lang = getLang()
  if (count) count.textContent = `${done} / ${total}`
  if (detail) detail.textContent = `${lang === 'CN' ? '数据' : 'Data'} ${dataDone ? 1 : 0} / 1 · ${lang === 'CN' ? '图片' : 'Images'} ${imagesDone} / ${imagesTotal}`
  if (percent) percent.textContent = `${value}%`
  if (bar) bar.style.width = `${value}%`
  if (stage) {
    if (!dataDone) stage.textContent = lang === 'CN' ? '正在载入卡池数据' : 'Loading gacha data'
    else if (imagesDone < imagesTotal) stage.textContent = lang === 'CN' ? '正在载入图片资源' : 'Loading image resources'
    else stage.textContent = lang === 'CN' ? '资源加载完成' : 'Resources ready'
  }
}

/** 启动加载屏 */
export function startLoading(): void {
  render()
}

/** 标记卡池数据已载入 */
export function markDataReady(): void {
  dataDone = true
  render()
}

/** 显示页面内容并移除加载屏 */
function closeLoading(): void {
  if (closed) return
  closed = true
  document.documentElement.classList.remove('is-loading')
  const { screen } = nodes()
  if (!screen) return
  screen.classList.add('is-done')
  window.setTimeout(() => { screen.hidden = true }, 500)
}

/** 等待数据与图片资源载入完成后再展示页面 */
export async function waitForResources(): Promise<void> {
  const images = [...document.querySelectorAll<HTMLImageElement>('img')]
    .filter((img) => !img.closest('#loading-screen'))
    .filter((img) => {
      if (img.loading !== 'lazy') return true
      const rect = img.getBoundingClientRect()
      return rect.bottom > 0 && rect.top < window.innerHeight * 1.5
    })
  imagesTotal = images.length
  imagesDone = images.filter((img) => img.complete).length
  render()

  const remaining = images.filter((img) => !img.complete)
  const pending = remaining.map((img) => new Promise<void>((resolve) => {
    const finish = () => {
      imagesDone++
      render()
      resolve()
    }
    img.addEventListener('load', finish, { once: true })
    img.addEventListener('error', finish, { once: true })
  }))

  const elapsed = Date.now() - started
  const minimum = new Promise<void>((resolve) => window.setTimeout(resolve, Math.max(0, 650 - elapsed)))
  await Promise.race([
    Promise.all([...pending, minimum]),
    new Promise<void>((resolve) => window.setTimeout(resolve, 8000))
  ])
  closeLoading()
}
