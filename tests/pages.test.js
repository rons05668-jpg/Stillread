import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { catalog } from '../src/catalog.js'
import { escapeHtml } from '../src/article-view.js'
import { readShell, renderPage } from '../scripts/render-page.mjs'

test('every static page carries its own complete reading, quiz and matching interactive data', async () => {
  const shell = await readShell()
  for (const item of catalog) {
    const html = await renderPage(item, shell)
    const raw = await readFile(new URL('../src/articles/' + item.id + '.json', import.meta.url), 'utf8')
    const data = JSON.parse(raw)
    assert.ok(html.includes('data-rendered="' + item.id + '"'), item.id)
    const payload = html.match(/<script type="application\/json" id="initial-tools">([\s\S]*?)<\/script>/)
    assert.deepEqual(JSON.parse(payload[1]), data, item.id)
    assert.equal((html.match(/class="quiz-question"/g) ?? []).length, data.questions.length, item.id)
    if (data.exam) {
      assert.ok(html.includes(data.exam.pdf + '#page=' + data.exam.page), item.id)
    } else {
      for (const paragraph of data.paragraphs) {
        assert.ok(html.includes(escapeHtml(paragraph.map(s => s.en).join(' '))), item.id)
      }
    }
    assert.doesNotMatch(html, /<!--[A-Z_]+-->/)
  }
})
