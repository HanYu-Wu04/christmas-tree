import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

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
      const captionsPath = resolve(directory, 'captions.json')
      const files = readdirSync(directory, { withFileTypes: true })
        .filter(entry => entry.isFile() && imagePattern.test(entry.name))
        .map(entry => entry.name)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      const captions = existsSync(captionsPath)
        ? JSON.parse(readFileSync(captionsPath, 'utf8'))
        : {}
      return `export default ${JSON.stringify({ files, captions })}`
    },
    configureServer(server) {
      const imageDirectory = resolve(process.cwd(), 'public/image')
      const captionsPath = resolve(imageDirectory, 'captions.json')
      server.watcher.unwatch(captionsPath)
      const refreshAlbum = file => {
        if (dirname(resolve(file)) !== imageDirectory || !imagePattern.test(file)) return
        const module = server.moduleGraph.getModuleById(resolvedId)
        if (module) server.moduleGraph.invalidateModule(module)
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', refreshAlbum)
      server.watcher.on('unlink', refreshAlbum)
      server.middlewares.use('/__album-caption', (request, response, next) => {
        if (request.method !== 'POST') return next()
        let body = ''
        request.setEncoding('utf8')
        request.on('data', chunk => { body += chunk })
        request.on('end', () => {
          try {
            const { name, caption } = JSON.parse(body)
            const directory = resolve(process.cwd(), 'public/image')
            const files = new Set(readdirSync(directory))
            if (!files.has(name) || !imagePattern.test(name) || typeof caption !== 'string') {
              throw new Error('Invalid caption request')
            }
            const captionsPath = resolve(directory, 'captions.json')
            const captions = existsSync(captionsPath)
              ? JSON.parse(readFileSync(captionsPath, 'utf8'))
              : {}
            if (caption.trim()) captions[name] = caption.trim()
            else delete captions[name]
            const sorted = Object.fromEntries(Object.entries(captions).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })))
            writeFileSync(captionsPath, JSON.stringify(sorted, null, 2) + '\n')
            response.statusCode = 204
            response.end()
          } catch (error) {
            response.statusCode = 400
            response.end(error.message)
          }
        })
      })
    },
  }
}

export default defineConfig({ base: './', plugins: [albumImages(), react()] })
