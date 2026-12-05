import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { escapeHtml } from '../src/article-view.js'
import { catalog } from '../src/catalog.js'
import { readShell, renderPage } from './render-page.mjs'
import { readSiteUrl } from './site-url.mjs'

const root = new URL('../', import.meta.url)
const output = new URL('dist/', root)
const siteUrl = readSiteUrl()

async function readAssets(directory, parent = '') {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(entries.map(async entry => {
    const path = parent + entry.name
    if (entry.isDirectory()) return readAssets(new URL(entry.name + '/', directory), path + '/')
    return [[path, await readFile(new URL(entry.name, directory))]]
  }))
  return files.flat()
}

const [template, assets] = await Promise.all([readShell(), readAssets(new URL('src/', root))])
// Keep relative imports and article fetches within the same content-addressed directory.
assets.sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
const hash = createHash('sha256')
for (const [name, bytes] of assets) hash.update(`${name}\0${bytes.length}\0`).update(bytes)
const assetPath = `assets/${hash.digest('hex').slice(0, 20)}/`
const shell = template.replaceAll('./src/', './' + assetPath)
const readingUrls = catalog.map(({ id }) => new URL(id + '.html', siteUrl).href)
const sitemapUrl = new URL('sitemap.xml', siteUrl)

await rm(output, { recursive: true, force: true })
await Promise.all(assets.map(async ([name, bytes]) => {
  const file = new URL(assetPath + name, output)
  await mkdir(new URL('./', file), { recursive: true })
  await writeFile(file, bytes)
}))
await Promise.all(catalog.map(async (item, index) => {
  const page = await renderPage(item, shell)
  const html = page.replace('<title>', `<link rel="canonical" href="${escapeHtml(readingUrls[index])}">\n  <title>`)
  await writeFile(new URL(item.id + '.html', output), html)
  // The home URL serves the first reading; give the duplicate one canonical URL.
  if (index === 0) await writeFile(new URL('index.html', output), html)
}))

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${readingUrls.map(url => `  <url><loc>${escapeHtml(url)}</loc></url>`).join('\n')}
</urlset>
`
const notFound = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="robots" content="noindex">
  <title>页面未找到 · Stillread</title>
  <style>body { font-family: system-ui, sans-serif; margin: 0; padding: 3rem 1.25rem; } main { max-width: 36rem; margin: auto; }</style>
</head>
<body>
  <main>
    <h1>页面未找到</h1>
    <p>这篇阅读可能已移动。你可以从文章目录继续阅读。</p>
    <p><a href="${escapeHtml(siteUrl.pathname)}#sidebar">返回文章目录</a></p>
  </main>
</body>
</html>
`
await Promise.all([
  writeFile(new URL('sitemap.xml', output), sitemap),
  writeFile(new URL('robots.txt', output), `User-agent: *\nAllow: /\nSitemap: ${sitemapUrl.href}\n`),
  writeFile(new URL('404.html', output), notFound),
])
console.log('Built ' + catalog.length + ' reading pages into dist/.')
