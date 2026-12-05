import { readFile } from 'node:fs/promises'
import { articleMarkup, escapeHtml } from '../src/article-view.js'
import { icon } from '../src/icons.js'

const root = new URL('../', import.meta.url)

export function readShell() {
  return Promise.all([
    readFile(new URL('index.html', root), 'utf8'),
    readFile(new URL('src/style.css', root), 'utf8'),
  ])
}

export async function renderPage(item, [template, css]) {
  const data = JSON.parse(await readFile(new URL('src/articles/' + item.id + '.json', root), 'utf8'))
  const slots = {
    PAGE_ID: item.id,
    TOOLS: JSON.stringify(data).replaceAll('<', '\\u003c'),
    ICON_BOOK: icon('book'),
    ICON_MOON: icon('moon'),
    ICON_LIST: icon('list'),
    ICON_SIDEBAR: icon('sidebar'),
    ICON_FOCUS: icon('focus'),
    PAGE_TITLE: escapeHtml(item.title),
    ARTICLE: articleMarkup(item, data),
  }
  return template.replace(/<!--([A-Z_]+)-->/g, (_, name) => slots[name])
    .replace('/* PAGE_STYLES */', () => css)
}
