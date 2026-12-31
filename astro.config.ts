import { cpSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'astro/config'
import sitemap from '@astrojs/sitemap'

const site = process.env.PUBLIC_SITE_URL ?? 'https://makostar.github.io'
const base = process.env.PUBLIC_BASE_PATH ?? '/ss-gacha-pool/'
const outDir = 'dist'

export default defineConfig({
  site,
  base,
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory'
  },
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport'
  },
  integrations: [sitemap()],
  vite: {
    customLogger: {
      info: (msg: string) => console.info(msg),
      warn: (msg: string) => { if (!msg.includes("new URL('./assets/'")) console.warn(msg) },
      warnOnce: (msg: string) => { if (!msg.includes("doesn't exist at build time")) console.warn(msg) },
      error: (msg: string) => console.error(msg),
      clearScreen: () => {},
      hasErrorLogged: () => false,
      hasWarned: false
    },
    plugins: [{
      name: 'ss-cursor-assets',
      closeBundle() {
        cpSync(
          resolve(process.cwd(), 'node_modules/@makostar/ss-cursor/dist/assets'),
          resolve(process.cwd(), outDir, '_astro/assets'),
          { recursive: true, force: true }
        )
      }
    }]
  }
})
