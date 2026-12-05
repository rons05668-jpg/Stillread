import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { access, appendFile, cp, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { catalog } from '../src/catalog.js'

const run = promisify(execFile)
const root = new URL('../', import.meta.url)

test('the Pages artifact shares versioned assets and exposes every canonical reading URL', async t => {
  const workspace = await mkdtemp(join(tmpdir(), 'stillread-build-'))
  t.after(() => rm(workspace, { recursive: true, force: true }))
  const siteUrl = 'https://stillread.example/project/'
  for (const path of ['package.json', 'index.html', 'src', 'scripts']) {
    await cp(new URL(path, root), join(workspace, path), { recursive: true })
  }
  const build = () => run(process.execPath, ['scripts/build.mjs'], {
    cwd: workspace,
    env: { ...process.env, STILLREAD_SITE_URL: siteUrl.slice(0, -1) },
  })
  const output = join(workspace, 'dist')
  const read = path => readFile(join(output, path), 'utf8')

  await build()
  const [version] = await readdir(join(output, 'assets'))
  assert.match(version, /^[a-f0-9]{20}$/)
  const sitemapUrls = [...(await read('sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])
  assert.deepEqual(sitemapUrls, catalog.map(({ id }) => `${siteUrl}${id}.html`))
  assert.ok((await read('robots.txt')).includes(`Sitemap: ${siteUrl}sitemap.xml`))
  assert.ok((await read('404.html')).includes('href="/project/#sidebar"'))
  assert.ok((await read('index.html')).includes(`rel="canonical" href="${sitemapUrls[0]}"`))

  const assetPrefix = `./assets/${version}/`
  for (const [index, { id }] of catalog.entries()) {
    const html = await read(`${id}.html`)
    assert.ok(html.includes(`rel="canonical" href="${sitemapUrls[index]}"`), id)
    assert.ok(html.includes(`rel="stylesheet" href="${assetPrefix}style.css"`), id)
    assert.ok(html.includes(`type="module" src="${assetPrefix}app.js"`), id)
    assert.doesNotMatch(html, /(?:href|src)="\.\/src\//, id)
    await access(join(output, assetPrefix, 'articles', `${id}.json`))
  }
  for (const [, path] of (await read('index.html')).matchAll(/(?:href|src)="(\.\/assets\/[^"]+)"/g)) {
    await access(join(output, path))
  }
  for (const directory of ['.', assetPrefix, `${assetPrefix}articles`]) {
    const files = await readdir(join(output, directory))
    assert.ok(files.every(path => !/\.(?:br|gz)$/.test(path)))
  }

  await appendFile(join(workspace, 'src', 'articles', `${catalog[0].id}.json`), '\n')
  await build()
  const [updatedVersion] = await readdir(join(output, 'assets'))
  assert.notEqual(updatedVersion, version)
  assert.ok((await read('index.html')).includes(`./assets/${updatedVersion}/app.js`))
})
