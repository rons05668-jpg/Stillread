import { byId, catalog } from '../src/catalog.js'
import { readShell, renderPage } from './render-page.mjs'
import { readSiteUrl } from './site-url.mjs'
import { createHash } from 'node:crypto'
import { access, readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { parseArgs, promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'

const { values } = parseArgs({
  options: {
    dist: { type: 'boolean' },
    host: { type: 'string' },
    port: { type: 'string' },
    strictPort: { type: 'boolean' },
  },
})
const host = values.host ?? '127.0.0.1'
const port = Number(values.port ?? process.env.PORT ?? 4173)
const root = new URL(values.dist ? '../dist/' : '../', import.meta.url)
const sitePath = readSiteUrl().pathname
const brotli = promisify(brotliCompress)
const gzipAsync = promisify(gzip)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
}

if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('Port must be an integer between 0 and 65535.')
}

await access(new URL('index.html', root))
const notFoundPage = values.dist ? await readFile(new URL('404.html', root)) : 'Page not found.'

const server = createServer(async (request, response) => {
  const reply = (status, message) => {
    response.writeHead(status, { 'Content-Type': types['.html'], 'X-Content-Type-Options': 'nosniff' })
    response.end(request.method === 'HEAD' ? undefined : message)
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD')
    reply(405, 'Method not allowed.')
    return
  }

  try {
    const { pathname } = new URL(request.url, 'http://localhost')
    if (pathname === sitePath.slice(0, -1)) {
      response.writeHead(308, { Location: sitePath })
      response.end()
      return
    }
    const route = pathname.startsWith(sitePath) ? pathname.slice(sitePath.length - 1) : pathname
    const name = route === '/' ? '/index.html' : route
    const type = types[extname(name)]
    const pageId = /^\/([a-z-]+)\.html$/.exec(name)?.[1]
    const item = name === '/index.html' ? catalog[0] : byId.get(pageId)
    // Serve only public files from the site, even when previewing directly from source.
    const outputFile = values.dist && /^(?:\/(?:404\.html|robots\.txt|sitemap\.xml)|\/assets\/[a-f0-9]{20}\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:js|css|json|svg))$/.test(name)
    const sourceFile = !values.dist && /^\/src\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:js|css|json|svg)$/.test(name)
    if (!type || (!item && !outputFile && !sourceFile)) {
      reply(404, notFoundPage)
      return
    }

    const resource = new URL(name.slice(1), root)
    const file = item && !values.dist
      ? Buffer.from(await renderPage(item, await readShell()))
      : await readFile(resource)
    const headers = {
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Accept-Encoding',
    }
    // A weak validator covers the identical content of gzip and identity responses.
    const hash = createHash('sha256').update(file).digest('base64url')
    const tag = '"' + hash + '"'
    headers.ETag = 'W/' + tag
    const validators = request.headers['if-none-match']?.split(',') ?? []
    if (validators.some(value => value.trim().replace(/^W\//, '') === tag || value.trim() === '*')) {
      response.writeHead(304, headers)
      response.end()
      return
    }
    const encodings = new Map((request.headers['accept-encoding'] ?? '').split(',').map(entry => {
      const [coding, q] = entry.trim().toLowerCase().split(/\s*;\s*/, 2)
      return [coding, q === undefined ? 1 : Number(q.replace(/^q=/, ''))]
    }))
    let body = file
    if (file.length > 512) {
      const br = values.dist ? encodings.get('br') ?? 0 : 0
      const gz = encodings.get('gzip') ?? 0
      const coding = br > 0 && br >= gz ? 'br' : gz > 0 ? 'gzip' : null
      if (coding) {
        body = coding === 'br'
          ? await brotli(file, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } })
          : await gzipAsync(file, { level: 4 })
        headers['Content-Encoding'] = coding
      }
    }
    headers['Content-Type'] = type
    headers['Content-Length'] = body.length
    response.writeHead(200, headers)
    response.end(request.method === 'HEAD' ? undefined : body)
  } catch (error) {
    const missing = error.code === 'ENOENT' || error.code === 'ENOTDIR'
    if (!missing) console.error(error)
    reply(missing ? 404 : 500, missing ? notFoundPage : 'Unable to load this file.')
  }
})

server.listen(port, host, () => {
  const displayHost = host === '0.0.0.0' ? 'localhost' : host
  console.log(`Stillread is available at http://${displayHost}:${server.address().port}`)
})
