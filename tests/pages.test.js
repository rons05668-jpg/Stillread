import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { catalog } from '../src/catalog.js'
import { escapeHtml, readingLink } from '../src/article-view.js'
import { readShell, renderPage } from '../scripts/render-page.mjs'

test('every static page carries its own complete reading, quiz and matching interactive data', async () => {
  const shell = await readShell()
  for (const item of catalog) {
    const html = await renderPage(item, shell)
    const raw = await readFile(new URL('../src/articles/' + item.id + '.json', import.meta.url), 'utf8')
    const data = JSON.parse(raw)
    assert.ok(html.includes('data-rendered="' + item.id + '"'), item.id)
    const directory = html.match(/<aside class="sidebar"[^>]*>([\s\S]*?)<\/aside>/)[1]
    const entries = [...directory.matchAll(/<a class="directory-link" href="([^"]+)" data-article="([^"]+)"( aria-current="page")?>/g)]
    assert.deepEqual(entries.map(entry => entry[1]), catalog.map(article => readingLink(article.id)), item.id)
    assert.deepEqual(entries.filter(entry => entry[3]).map(entry => entry[2]), [item.id], item.id)
    assert.match(html, /<a href="#sidebar" data-view="library" id="library-nav">/, item.id)
    const payload = html.match(/<script type="application\/json" id="initial-tools">([\s\S]*?)<\/script>/)
    assert.deepEqual(JSON.parse(payload[1]), data, item.id)
    assert.equal((html.match(/class="quiz-question"/g) ?? []).length, data.questions.length, item.id)
    if (data.exam) {
      assert.ok(html.includes(data.exam.pdf + '#page=' + data.exam.page), item.id)
    } else {
      const sentences = [...html.matchAll(/<span class="sentence">([\s\S]*?)<\/span><button class="sentence-tool"/g)]
      const rendered = sentences.map(match => match[1].replace(/<\/?span[^>]*>/g, ''))
      assert.deepEqual(rendered, data.paragraphs.flat().map(sentence => escapeHtml(sentence.en)), item.id)
      assert.equal((html.match(/class="reader-paragraph"/g) ?? []).length, data.paragraphs.length, item.id)
      assert.equal((html.match(/id="translation-\d+-\d+"/g) ?? []).length, rendered.length, item.id)
      assert.match(html, /class="word word--defined"/, item.id)
    }
    assert.doesNotMatch(html, /<!--[A-Z_]+-->/)
  }
})
