import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const imagePattern = /\.(avif|gif|jpe?g|png|webp)$/i

function albumImages() {
  const virtualId = 'virtual:album-images'
  const resolvedId = '\0' + virtualId
  return {
    name: 'album-images',
    resolveId(id) {
      if (id === virtualId) return resolvedId
    },
    load(id) {
      if (id !== resolvedId) return
      const directory = resolve(process.cwd(), 'public/image')
      const files = readdirSync(directory, { withFileTypes: true })
        .filter(entry => entry.isFile() && imagePattern.test(entry.name))
        .map(entry => entry.name)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      return `export default ${JSON.stringify(files)}`
    },
  }
}

export default defineConfig({ base: './', plugins: [albumImages(), react()] })
