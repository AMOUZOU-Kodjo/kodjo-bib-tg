import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { prerenderSeo } from './scripts/prerender-seo.mjs'

function getBuildMeta(env) {
  const pkg = JSON.parse(readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'))
  const appVersion = env.VITE_APP_VERSION || pkg.version || '0.0.0'
  const buildDate = new Date().toISOString().slice(0, 10)
  let commit = env.VITE_BUILD_ID || process.env.RENDER_GIT_COMMIT || process.env.GITHUB_SHA || process.env.CI_COMMIT_SHA || ''

  if (!commit) {
    try {
      commit = execSync('git rev-parse --short HEAD', { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim()
    } catch {
      commit = ''
    }
  }

  const shortCommit = commit ? String(commit).slice(0, 7) : `local-${Date.now().toString(36).slice(-5)}`
  return {
    appVersion,
    buildId: env.VITE_BUILD_ID || `${buildDate}.${shortCommit}`
  }
}

function seoAssetsPlugin(env) {
  return {
    name: 'seo-assets',
    apply: 'build',
    async closeBundle() {
      const apiUrl = env.VITE_API_URL
      if (!apiUrl) return

      const base = apiUrl.replace(/\/api\/?$/, '').replace(/\/+$/, '')
      const outDir = path.resolve(process.cwd(), 'dist')
      await mkdir(outDir, { recursive: true })

      await Promise.allSettled(['sitemap.xml', 'rss.xml'].map(async (filename) => {
        try {
          const response = await fetch(`${base}/${filename}`, { signal: AbortSignal.timeout(8000) })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const content = await response.text()
          if (!content.trim().startsWith('<?xml')) throw new Error('réponse XML invalide')
          await writeFile(path.join(outDir, filename), content, 'utf8')
          console.log(`seo: ${filename} récupéré depuis ${base}`)
        } catch (err) {
          console.warn(`seo: ${filename} non récupéré (${err.message})`)
        }
      }))
    }
  }
}

function seoPrerenderPlugin(env) {
  return {
    name: 'seo-prerender',
    apply: 'build',
    async closeBundle() {
      await prerenderSeo({
        outDir: path.resolve(process.cwd(), 'dist'),
        salesEnabled: env.VITE_SALES_ENABLED === 'true'
      })
    }
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const buildMeta = getBuildMeta(env)
  return {
    define: {
      __APP_VERSION__: JSON.stringify(buildMeta.appVersion),
      __BUILD_ID__: JSON.stringify(buildMeta.buildId)
    },
    plugins: [react(), seoAssetsPlugin(env), seoPrerenderPlugin(env)],
    build: {
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            if (id.includes('react-router')) return 'router'
            if (id.includes('i18next') || id.includes('react-i18next')) return 'i18n'
            if (id.includes('lucide-react')) return 'icons'
            if (id.includes('react-dom') || id.includes('/react/') || id.includes('scheduler')) return 'react-vendor'
            return undefined
          }
        }
      }
    }
  }
})
