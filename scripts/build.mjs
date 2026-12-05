import { cp, mkdir, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { precompress } from './compress.mjs'
import { catalog } from '../src/catalog.js'
import { readShell, renderPage } from './render-page.mjs'

const root = new URL('../', import.meta.url)
const output = new URL('dist/', root)
const shell = await readShell()
await rm(output, { recursive: true, force: true })
await mkdir(output, { recursive: true })
await cp(new URL('src/', root), new URL('src/', output), { recursive: true })
await Promise.all(catalog.map(async item => {
  const html = await renderPage(item, shell)
  await writeFile(new URL(item.id + '.html', output), html)
  if (item === catalog[0]) await writeFile(new URL('index.html', output), html)
}))
await precompress(fileURLToPath(output))
console.log('Built ' + catalog.length + ' reading pages into dist/.')
