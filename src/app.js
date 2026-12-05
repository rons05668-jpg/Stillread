import { byId, catalog, levels, topics } from './catalog.js'
import { icon } from './icons.js'
import { bindReaderTools } from './reader-tools.js'
import { articleMarkup, levelDot, readingLink, enhanceProse } from './article-view.js'
import { bindQuiz } from './quiz.js'
import { createReadingState } from './reading-state.js'

const get = id => document.getElementById(id)
const root = document.documentElement
const article = get('article')
const reader = get('reader')
const library = get('library')
const directory = get('directory-dialog')
const sidebar = get('sidebar')
const sidebarToggle = get('sidebar-toggle')
const mediaTheme = matchMedia('(prefers-color-scheme: dark)')
const saved = createReadingState()
let preferences = saved.preferences()
const filters = { search: '', level: '', topic: '', favorites: false }
const cache = new Map()
const lastRead = () => byId.get(saved.last())?.id ?? catalog[0].id
let last = lastRead()
let current = ''
let routeNumber = 0
let readingReady = false
let disposeTools
let saveTimer
let showNotes = false
let focusMode = false
let focusEntry
let scrollGeneration = 0
let filterLibrary

history.scrollRestoration = 'manual'

function applyPreferences() {
  const dark = preferences.theme === 'dark' || (preferences.theme === null && mediaTheme.matches)
  root.dataset.theme = dark ? 'dark' : 'light'
  root.dataset.font = preferences.font
  root.style.setProperty('--reading-size', (preferences.size / 16) + 'rem')
  root.style.setProperty('--reading-leading', preferences.leading)
  const themeButton = get('theme-toggle')
  themeButton.innerHTML = icon(dark ? 'sun' : 'moon')
  themeButton.title = dark ? '切换到白天模式' : '切换到夜间模式'
  themeButton.setAttribute('aria-label', themeButton.title)
}

function changePreference(key, value) {
  const anchor = key === 'theme' ? null : capturePosition()
  preferences = saved.setPreference(key, value)
  applyPreferences()
  if (anchor) restorePosition(anchor)
  updateSettings()
}

mediaTheme.addEventListener('change', applyPreferences)
applyPreferences()

get('exit-focus').innerHTML = icon('shrink')
get('theme-toggle').addEventListener('click', () => {
  changePreference('theme', root.dataset.theme === 'dark' ? 'light' : 'dark')
})

function setFocus(active, returnFocus = false) {
  focusMode = active
  document.body.classList.toggle('in-focus', active)
  get('focus-toggle').hidden = active || !current
  get('focus-toggle').setAttribute('aria-pressed', String(active))
  get('exit-focus').hidden = !active
  if (returnFocus) (active ? get('exit-focus') : get('focus-toggle')).focus({ preventScroll: true })
}

function toggleFocus(active) {
  const anchor = readingPosition()
  focusEntry = undefined
  setFocus(active, true)
  if (!active) updateReaderDirectory()
  if (anchor) restorePosition(anchor, active ? () => {
    // Hiding the quiz can limit how far the shorter page can scroll.
    focusEntry = { anchor, scrollY: window.scrollY }
  } : undefined)
}

get('focus-toggle').addEventListener('click', () => toggleFocus(true))
get('exit-focus').addEventListener('click', () => toggleFocus(false))

// Keep this breakpoint in sync with the compact reader layout in style.css.
const compactReader = matchMedia('(max-width: 49.99rem), (max-width: 64rem) and (orientation: portrait) and (pointer: coarse)')

function renderDirectory(container) {
  if (!container.firstElementChild) {
    const isDialog = container === directory
    const heading = isDialog
      ? `<h2 class="sidebar-label" id="directory-dialog-title">文章目录</h2><button class="icon-button" id="directory-close" type="button" aria-label="关闭文章目录">${icon('close')}</button>`
      : `<h2 class="sidebar-label">文章目录</h2><span class="sidebar-count">${catalog.length} 篇</span>`
    container.innerHTML = `<div class="sidebar-heading${isDialog ? ' directory-heading' : ''}">${heading}</div>
      <nav class="directory-list" aria-label="文章列表">
        ${catalog.map(item => `<a class="directory-link" href="${readingLink(item.id)}" data-article="${item.id}">
          <span class="directory-title" lang="en">${item.title}</span>
          <span class="directory-meta">${levelDot(item.level)}${item.level}<span class="meta-dot" aria-hidden="true">·</span>${item.topic}</span>
        </a>`).join('')}
      </nav>
      <div class="sidebar-footer"><a href="#library">${icon('book')} 浏览文库</a></div>`
    if (isDialog) get('directory-close').onclick = () => directory.close()
  }
  container.querySelector('[aria-current="page"]')?.removeAttribute('aria-current')
  container.querySelector(`[data-article="${current}"]`)?.setAttribute('aria-current', 'page')
}

function updateReaderDirectory() {
  if (!compactReader.matches) {
    if (directory.open) directory.close()
    if (current && !focusMode && !root.hasAttribute('data-sidebar-collapsed')) {
      renderDirectory(sidebar)
      revealDirectoryEntry(sidebar)
    }
  } else if (directory.open) {
    renderDirectory(directory)
  }
}

function revealDirectoryEntry(container) {
  const link = container.querySelector('[aria-current="page"]')
  if (!link) return
  const list = link.parentElement
  const bounds = list.getBoundingClientRect()
  const entry = link.getBoundingClientRect()
  if (entry.top < bounds.top) list.scrollTop += entry.top - bounds.top
  else if (entry.bottom > bounds.bottom) list.scrollTop += entry.bottom - bounds.bottom
}

function applySidebarLayout(collapsed) {
  const wideReader = current && !compactReader.matches && !focusMode
  const anchor = wideReader ? capturePosition() : null
  if (collapsed && sidebar.contains(document.activeElement)) sidebarToggle.focus({ preventScroll: true })
  root.toggleAttribute('data-sidebar-collapsed', collapsed)
  sidebarToggle.setAttribute('aria-expanded', String(!collapsed))
  sidebarToggle.title = collapsed ? '展开目录' : '收起目录'
  sidebarToggle.setAttribute('aria-label', sidebarToggle.title)
  if (wideReader && !collapsed) updateReaderDirectory()
  if (anchor) restorePosition(anchor)
}

applySidebarLayout(saved.sidebarCollapsed())
sidebarToggle.addEventListener('click', () => {
  const collapsed = !root.hasAttribute('data-sidebar-collapsed')
  saved.setSidebarCollapsed(collapsed)
  applySidebarLayout(collapsed)
})
compactReader.addEventListener('change', updateReaderDirectory)
get('mobile-directory').addEventListener('click', () => {
  renderDirectory(directory)
  directory.showModal()
  revealDirectoryEntry(directory)
})
get('mobile-directory').setAttribute('aria-haspopup', 'dialog')
directory.addEventListener('click', event => {
  if (event.target === directory || event.target.closest('a')) directory.close()
})

function capturePosition() {
  if (!readingReady) return null
  const top = get('topbar').getBoundingClientRect().bottom + 18
  const paragraphs = [...article.querySelectorAll('[data-paragraph]')]
  const paragraph = paragraphs.find(item => {
    const box = item.getBoundingClientRect()
    return box.top <= top && box.bottom > top
  })

  if (paragraph) {
    const rect = paragraph.getBoundingClientRect()
    const position = { y: window.scrollY, paragraph: Number(paragraph.dataset.paragraph), fraction: (top - rect.top) / rect.height }
    const sentences = [...paragraph.querySelectorAll('.sentence')]
    const sentenceIndex = sentences.findIndex(sentence => sentence.getBoundingClientRect().bottom > top)
    const index = sentenceIndex === -1 ? sentences.length - 1 : sentenceIndex
    const sentenceBox = sentences[index]?.getBoundingClientRect()
    if (sentenceBox?.height) {
      position.sentence = index
      position.sentenceFraction = Math.min(1, Math.max(0, (top - sentenceBox.top) / sentenceBox.height))
    }
    return position
  }
  const quiz = get('reading-quiz')
  if (quiz?.getClientRects().length && quiz.getBoundingClientRect().top < top) {
    return { y: window.scrollY, quizOffset: top - quiz.getBoundingClientRect().top }
  }
  return { y: window.scrollY }
}

function readingPosition() {
  if (focusMode && focusEntry?.scrollY === window.scrollY) return focusEntry.anchor
  return capturePosition()
}

function savePosition() {
  const position = readingPosition()
  if (!position || !current) return
  saved.setPosition(current, position)
}

function restorePosition(position, afterRestore) {
  const generation = ++scrollGeneration
  requestAnimationFrame(() => {
    if (generation !== scrollGeneration) return
    const top = get('topbar').getBoundingClientRect().bottom + 18
    const block = Number.isInteger(position.paragraph)
      ? article.querySelector(`[data-paragraph="${position.paragraph}"]`)
      : position.quizOffset != null ? get('reading-quiz') : null
    const sentence = block?.querySelectorAll('.sentence')[position.sentence]
    const anchor = sentence ?? block
    const box = anchor?.getClientRects().length ? anchor.getBoundingClientRect() : null
    const fraction = sentence ? position.sentenceFraction : position.fraction
    const offset = position.quizOffset ?? (fraction ?? 0) * (box?.height ?? 0)
    window.scrollTo(0, box ? window.scrollY + box.top + offset - top : position.y)
    afterRestore?.()
  })
}

window.addEventListener('scroll', () => {
  if (!readingReady) return
  clearTimeout(saveTimer)
  saveTimer = setTimeout(savePosition, 150)
}, { passive: true })
window.addEventListener('pagehide', savePosition)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') savePosition()
})

function toggleFavorite(id) {
  const added = !saved.isFavorite(id)
  saved.setFavorite(id, added)
  get('announcement').textContent = added ? '已收藏文章' : '已取消收藏'
}

function updateBookmark(button, id) {
  const active = saved.isFavorite(id)
  button.setAttribute('aria-pressed', String(active))
  button.title = active ? '取消收藏' : '收藏文章'
  if (button.dataset.bookmark) {
    button.setAttribute('aria-label', `收藏文章《${byId.get(id).title}》`)
  } else button.setAttribute('aria-label', '收藏文章')
}

window.addEventListener('storage', event => {
  if (event.key === 'stillread.sidebarCollapsed') {
    applySidebarLayout(saved.sidebarCollapsed())
    return
  }
  if (event.key === 'stillread.preferences') {
    const anchor = readingPosition()
    preferences = saved.preferences()
    applyPreferences()
    updateSettings()
    if (anchor) restorePosition(anchor)
    return
  }
  if (!event.key?.startsWith('stillread.favorite.')) return
  const id = event.key.slice('stillread.favorite.'.length)
  if (!byId.has(id)) return
  const button = library.hidden
    ? current === id && get('article-bookmark')
    : library.querySelector(`[data-bookmark="${id}"]`)
  if (button) updateBookmark(button, id)
  if (!library.hidden) filterLibrary()
})

function updateSettings() {
  if (!get('settings')) return
  get('reading-size').textContent = String(preferences.size)
  get('reading-leading').value = String(preferences.leading)
  get('reading-font').value = preferences.font
  get('size-down').disabled = preferences.size <= 16
  get('size-up').disabled = preferences.size >= 32
}

function setSettingsOpen(open, returnFocus = false) {
  const settings = get('settings')
  if (!settings) return
  settings.hidden = !open
  get('settings-toggle').setAttribute('aria-expanded', String(open))
  if (returnFocus) get('settings-toggle').focus()
}

document.addEventListener('click', event => {
  if (!event.target.closest('.settings-wrap')) setSettingsOpen(false)
})

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.defaultPrevented || directory.open) return
  if (get('settings') && !get('settings').hidden) setSettingsOpen(false, true)
  else if (focusMode) toggleFocus(false)
})

function wireReaderControls(item) {
  const bookmark = get('article-bookmark')
  bookmark.disabled = false
  updateBookmark(bookmark, item.id)
  bookmark.onclick = () => {
    toggleFavorite(item.id)
    updateBookmark(bookmark, item.id)
  }

  const notes = get('notes-toggle')
  if (notes) {
    notes.disabled = false
    notes.setAttribute('aria-pressed', String(showNotes))
    article.classList.toggle('show-notes', showNotes)
    notes.onclick = () => {
      const anchor = capturePosition()
      showNotes = !showNotes
      notes.setAttribute('aria-pressed', String(showNotes))
      article.classList.toggle('show-notes', showNotes)
      if (anchor) restorePosition(anchor)
    }
  }

  const settingsToggle = get('settings-toggle')
  settingsToggle.disabled = false
  settingsToggle.onclick = () => setSettingsOpen(get('settings').hidden)
  get('size-down').onclick = () => changePreference('size', preferences.size - 1)
  get('size-up').onclick = () => changePreference('size', preferences.size + 1)
  get('reading-leading').onchange = event => changePreference('leading', Number(event.target.value))
  get('reading-font').onchange = event => changePreference('font', event.target.value)
  updateSettings()
}

function renderArticle(item, data) {
  if (article.dataset.rendered !== item.id) {
    article.innerHTML = articleMarkup(item, data)
  }
  delete article.dataset.rendered
  if (!data.exam) {
    const content = get('reader-text')
    enhanceProse(content, data)
    disposeTools = bindReaderTools(content, data)
  }
  bindQuiz(get('reading-quiz'), data)
  wireReaderControls(item)
}

function renderLibrary() {
  last = lastRead()
  const resume = byId.get(last)
  library.innerHTML = `<header class="library-top">
    <h1 id="library-title" tabindex="-1">文章文库</h1>
    <p class="library-lede">按主题或难度，挑一篇想读的文章。</p>
  </header>
  <a class="continue-reading" href="${readingLink(resume.id)}">${icon('book')}<div><span class="continue-label">${saved.position(resume.id) ? '继续阅读' : '开始阅读'}</span><strong lang="en">${resume.title}</strong></div></a>
  <div class="library-controls">
    <label class="search-box">${icon('search')}<span class="sr-only">搜索文章</span><input type="search" id="library-search" placeholder="搜索标题、主题或介绍" autocomplete="off"></label>
    <select class="filter-select" id="filter-level" aria-label="筛选阅读难度"><option value="">全部难度</option>${levels.map(level => `<option>${level}</option>`).join('')}</select>
    <select class="filter-select" id="filter-topic" aria-label="筛选阅读主题"><option value="">全部主题</option>${topics.map(topic => `<option>${topic}</option>`).join('')}</select>
    <button class="text-action favorites-filter" type="button" id="favorites-filter" aria-pressed="${filters.favorites}">${icon('bookmark')}<span>已收藏</span></button>
  </div>
  <div class="library-results"><p class="library-status" id="library-status" role="status"></p><ul class="library-list" id="library-list"></ul></div>`

  const list = get('library-list')
  list.innerHTML = catalog.map(item => `<li class="library-row">
    <a class="library-item" href="${readingLink(item.id)}">
      <span class="library-row-meta">${levelDot(item.level)}${item.level}<span aria-hidden="true">·</span>${item.topic}<span aria-hidden="true">·</span>${item.minutes} 分钟</span>
      <strong lang="en">${item.title}</strong>
      <span class="library-description">${item.description}</span>
    </a>
    <button class="icon-button library-bookmark" type="button" data-bookmark="${item.id}">${icon('bookmark')}</button>
  </li>`).join('')

  const rows = catalog.map((item, index) => {
    const row = list.children[index]
    const button = row.querySelector('button')
    updateBookmark(button, item.id)
    const searchable = [item.title, item.dek, item.description, item.topic, item.topicEn].join(' ').toLowerCase()
    return { item, row, button, searchable }
  })

  filterLibrary = () => {
    const query = filters.search.trim().toLowerCase()
    let count = 0
    for (const { item, row, button, searchable } of rows) {
      const visible = (!filters.level || item.level === filters.level) &&
        (!filters.topic || item.topic === filters.topic) &&
        (!filters.favorites || button.getAttribute('aria-pressed') === 'true') &&
        searchable.includes(query)
      if (row.hidden === visible) row.hidden = !visible
      if (visible) count++
    }
    get('library-status').textContent = count ? `${count} 篇文章` : '没有符合条件的文章'
  }

  list.addEventListener('click', event => {
    const button = event.target.closest('[data-bookmark]')
    if (!button) return
    const id = button.dataset.bookmark
    toggleFavorite(id)
    updateBookmark(button, id)
    if (filters.favorites) {
      const visible = [...list.querySelectorAll('li:not([hidden]) button')]
      const index = visible.indexOf(button)
      filterLibrary()
      const replacement = visible[index + 1] ?? visible[index - 1] ?? get('favorites-filter')
      replacement.focus()
    }
  })

  const inputs = { search: get('library-search'), level: get('filter-level'), topic: get('filter-topic') }
  for (const [key, input] of Object.entries(inputs)) {
    input.value = filters[key]
    input.addEventListener('input', () => {
      filters[key] = input.value
      filterLibrary()
    })
  }
  get('favorites-filter').onclick = event => {
    filters.favorites = !filters.favorites
    event.currentTarget.setAttribute('aria-pressed', String(filters.favorites))
    filterLibrary()
  }
  filterLibrary()
}

function loadArticle(id) {
  if (!cache.has(id)) {
    const request = fetch(new URL(`./articles/${id}.json`, import.meta.url))
      .then(response => {
        if (!response.ok) throw new Error('无法载入文章')
        return response.json()
      })
      .catch(error => {
        cache.delete(id)
        throw error
      })
    cache.set(id, request)
  }
  return cache.get(id)
}

async function route({ moveFocus = false } = {}) {
  const hash = location.hash
  const inLibrary = hash === '#library'
  const file = location.pathname.split('/').pop()
  const requested = /^#read\/([a-z-]+)$/.exec(hash)?.[1] ??
    (hash === '#read' ? last : /^([a-z-]+)\.html$/.exec(file)?.[1])
  const id = byId.has(requested) ? requested : byId.has(last) ? last : catalog[0].id
  if (!inLibrary && (hash || file !== readingLink(id))) {
    history.replaceState(null, '', readingLink(id))
  }
  if (!inLibrary && current === id && readingReady) return

  savePosition()
  clearTimeout(saveTimer)
  readingReady = false
  focusEntry = undefined
  ++scrollGeneration
  disposeTools?.()
  disposeTools = undefined

  const ticket = ++routeNumber
  current = inLibrary ? '' : id
  delete root.dataset.pendingRoute
  reader.hidden = inLibrary
  library.hidden = !inLibrary
  get('mobile-directory').hidden = inLibrary
  sidebarToggle.hidden = inLibrary
  if (inLibrary) setFocus(false)
  else setFocus(focusMode)
  const activeNav = get(inLibrary ? 'library-nav' : 'read-nav')
  activeNav.setAttribute('aria-current', 'page')
  get(inLibrary ? 'read-nav' : 'library-nav').removeAttribute('aria-current')
  updateReaderDirectory()

  if (inLibrary) {
    renderLibrary()
    document.title = '文章文库 · Stillread'
    if (moveFocus) get('library-title').focus({ preventScroll: true })
    window.scrollTo(0, 0)
    return
  }

  if (article.dataset.rendered !== id) {
    delete article.dataset.rendered
    article.innerHTML = '<p class="load-message" role="status">正在打开文章…</p>'
  }
  article.hidden = false
  article.setAttribute('aria-busy', 'true')
  const item = byId.get(id)
  try {
    const initial = get('initial-tools')
    const alreadyReadable = initial && article.dataset.rendered === id
    if (initial) {
      cache.set(root.dataset.page, Promise.resolve(JSON.parse(initial.textContent)))
      initial.remove()
    }
    const data = await loadArticle(id)
    if (ticket !== routeNumber) return
    renderArticle(item, data)
    last = id
    saved.setLast(last)
    document.title = item.title + ' · Stillread'
    if (moveFocus) get('article-title').focus({ preventScroll: true })
    if (alreadyReadable && window.scrollY > 0) readingReady = true
    else restorePosition(saved.position(id) ?? { y: 0 }, () => { readingReady = true })
  } catch (error) {
    if (ticket !== routeNumber) return
    console.error(error)
    delete article.dataset.rendered
    article.innerHTML = '<p role="alert">暂时无法打开这篇文章。</p><button type="button" class="secondary-button" id="retry-article">重新加载</button>'
    get('retry-article').onclick = () => route({ moveFocus: true })
  } finally {
    if (ticket === routeNumber) article.removeAttribute('aria-busy')
  }
}

document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const href = event.target.closest('a')?.getAttribute('href')
  const linkedId = /^([a-z-]+)\.html$/.exec(href)?.[1]
  if (href !== '#read' && href !== '#library' && !byId.has(linkedId)) return
  event.preventDefault()
  const destination = href === '#read' ? readingLink(current || last) : href
  if (new URL(destination, location.href).href === location.href) return
  history.pushState(null, '', destination)
  route({ moveFocus: true })
})
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault()
  const target = get(reader.hidden ? 'library-title' : 'article-title') ?? get('main')
  target.focus()
  target.scrollIntoView({ block: 'nearest' })
})
window.addEventListener('popstate', () => route({ moveFocus: true }))
for (const button of document.querySelectorAll('.top-actions button, #sidebar-toggle')) button.disabled = false
route()
