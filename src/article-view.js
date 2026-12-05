import { catalog, levels } from './catalog.js'
import { icon } from './icons.js'

export const readingLink = id => id + '.html'
export const levelDot = level => `<span class="level-dot level-${levels.indexOf(level)}" aria-hidden="true"></span>`

export function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

export function directoryMarkup(activeId, { dialog = false } = {}) {
  const heading = dialog
    ? `<h2 class="sidebar-label" id="directory-dialog-title">文章目录</h2><button class="icon-button" id="directory-close" type="button" aria-label="关闭文章目录">${icon('close')}</button>`
    : `<h2 class="sidebar-label">文章目录</h2><span class="sidebar-count">${catalog.length} 篇</span>`
  return `<div class="sidebar-heading${dialog ? ' directory-heading' : ''}">${heading}</div>
    <nav class="directory-list" aria-label="文章列表">
      ${catalog.map(item => `<a class="directory-link" href="${readingLink(item.id)}" data-article="${item.id}"${item.id === activeId ? ' aria-current="page"' : ''}>
        <span class="directory-title" lang="en">${escapeHtml(item.title)}</span>
        <span class="directory-meta">${levelDot(item.level)}${escapeHtml(item.level)}<span class="meta-dot" aria-hidden="true">·</span>${escapeHtml(item.topic)}</span>
      </a>`).join('')}
    </nav>
    <div class="sidebar-footer"><a href="#sidebar" data-view="library">${icon('book')} 浏览文库</a></div>`
}

function sentenceNote(id, name, glyph, value, grammar = false) {
  const kind = grammar ? ' sentence-tool--grammar' : ''
  const noteKind = grammar ? ' sentence-note--grammar' : ''
  const toggle = `<button class="sentence-tool${kind}" type="button" lang="zh-CN" aria-label="${name}" aria-controls="${id}" aria-expanded="false">${glyph}</button>`
  const note = `<span class="sentence-note${noteKind}" id="${id}" lang="zh-CN" hidden>${escapeHtml(value)}</span>`
  return { toggle, note }
}

function wordMarkup(text, glossary) {
  // Escape punctuation separately so entities never become clickable words.
  const chunks = text.split(/(\p{L}+(?:['’\-]\p{L}+)*)/gu)
  return chunks.map((value, index) => {
    if (index % 2 === 0) return escapeHtml(value)
    const defined = Object.hasOwn(glossary, value.toLowerCase()) ? ' word--defined' : ''
    return `<span class="word${defined}">${escapeHtml(value)}</span>`
  }).join('')
}

function proseMarkup(article) {
  const paragraphs = article.paragraphs.map((paragraph, p) => {
    const text = paragraph.map(({ en, zh, grammar }, s) => {
      const suffix = p + '-' + s
      const phrases = article.phrases?.filter(phrase => en.toLowerCase().includes(phrase.en.toLowerCase())) ?? []
      const analysis = [grammar, ...phrases.map(phrase => phrase.en + ' — ' + phrase.zh)].filter(Boolean).join(' ')
      const translation = sentenceNote('translation-' + suffix, '查看中文译文', '译', zh)
      const structure = analysis ? sentenceNote('grammar-' + suffix, '查看句式或短语解析', '析', analysis, true) : null
      return `<span class="sentence">${wordMarkup(en, article.glossary)}</span>` + translation.toggle +
        (structure?.toggle ?? '') + translation.note + (structure?.note ?? '')
    }).join(' ')
    return `<p class="reader-paragraph" data-paragraph="${p}" lang="en">${text}</p>`
  }).join('')

  const headwords = Object.entries(article.headwords).map(([form, headword]) =>
    `<p><strong lang="en">${escapeHtml(form === headword ? form : form + ' (' + headword + ')')}</strong> · ${escapeHtml(article.glossary[form])}</p>`
  ).join('')
  return `<span id="glossary-keyboard-help" class="sr-only" lang="zh-CN" hidden>用左右方向键切换可查词汇，按回车查看释义。</span>${paragraphs}
    <aside class="focus-words" aria-label="本篇重点词"><h2>本篇重点词</h2>${headwords}</aside>`
}

function examMarkup(exam) {
  const { paper, pdf, part, page, first, notes } = exam
  return `<section class="exam-source">
      <h2>${paper} · 仔细阅读</h2>
      <p lang="en">Section C · ${part}</p>
      <p>在原卷第 ${page} 页找到文章和第 ${first}–${first + 4} 题。读完后回到这里选择答案。</p>
      <a class="secondary-button" href="${pdf}#page=${page}" target="_blank" rel="noopener">打开原卷 PDF（新标签页）</a>
      <details class="exam-notes">
        <summary>词句提示</summary>
        <p>${notes.terms}</p><p>${notes.phrase}</p>
        <h3>句式练习</h3><p lang="en">${notes.example}</p>
        <p>${notes.translation}</p><p>${notes.grammar}</p>
      </details>
    </section>`
}

function quizMarkup(data) {
  const letters = ['A', 'B', 'C', 'D']
  const fields = data.questions.map((question, index) => {
    const number = (data.exam?.first ?? 1) + index
    const choices = question.options.map((option, i) =>
      `<label class="quiz-option"><input type="radio" name="question-${index}" value="${i}"><span class="option-text" lang="en">${letters[i]}. ${escapeHtml(option)}</span></label>`
    ).join('')
    return `<fieldset class="quiz-question"><legend lang="en">${number}. ${escapeHtml(question.prompt)}</legend>${choices}<div class="quiz-result" hidden></div></fieldset>`
  }).join('')
  return `<h2 id="quiz-title">阅读理解</h2>
    <p class="quiz-intro">${data.exam ? '题干和选项由本站用英文转述，题号、选项顺序与原卷一致。提交后可查看解析和原卷定位。' : '完成全部题目后提交，即可查看解析与原文依据。'}</p>
    <p class="quiz-summary" tabindex="-1" hidden></p>
    <form class="quiz-form" novalidate>${fields}<div class="quiz-actions">
      <button type="submit" class="primary-button" disabled>提交答案</button>
      <button type="reset" class="secondary-button" hidden>重新作答</button>
      <p class="quiz-status" role="status"></p></div></form>`
}

export function articleMarkup(item, data) {
  const next = catalog[catalog.indexOf(item) + 1]
  return `<header class="article-header">
    <div class="article-context">
      <span class="article-topic" lang="en">${item.topicEn}</span>
      <span class="context-divider" aria-hidden="true"></span>
      <span class="article-level">${levelDot(item.level)}${item.level}</span>
      ${item.minutes ? `<span class="read-time">${icon('clock')}约 ${item.minutes} 分钟</span>` : ''}
    </div>
    <h1 id="article-title" lang="en" tabindex="-1">${item.title}</h1>
    <p class="article-dek" lang="en">${item.dek}</p>
  </header>
  <div class="article-controls">
    <div class="reading-actions">
      ${data.exam ? '' : `<button class="text-action" id="notes-toggle" type="button" aria-controls="reader-text" aria-pressed="false" disabled>${icon('translate')}<span>翻译与解析</span></button>`}
      <button class="icon-button" id="article-bookmark" type="button" aria-label="收藏文章" aria-pressed="false" disabled>${icon('bookmark')}</button>
    </div>
    <div class="settings-wrap">
      <button class="icon-button settings-toggle" type="button" id="settings-toggle" aria-label="阅读设置" title="阅读设置" aria-expanded="false" aria-controls="settings" disabled><span aria-hidden="true">Aa</span></button>
      <section class="popover-panel" id="settings" aria-label="阅读设置" hidden>
        <h2>阅读设置</h2>
        <div class="settings-row"><span>字号</span><div class="size-control">
          <button type="button" id="size-down" aria-label="减小字号">−</button>
          <output id="reading-size" aria-live="polite"></output>
          <button type="button" id="size-up" aria-label="增大字号">+</button>
        </div></div>
        <label class="settings-row">行距<select id="reading-leading"><option value="1.5">紧凑</option><option value="1.75">舒适</option><option value="2">宽松</option></select></label>
        <label class="settings-row">字体<select id="reading-font"><option value="serif">衬线</option><option value="sans">无衬线</option></select></label>
      </section>
    </div>
  </div>
  <div class="reader-text" id="reader-text">${data.exam ? examMarkup(data.exam) : proseMarkup(data)}</div>
  <section class="quiz-section" id="reading-quiz" aria-labelledby="quiz-title">${quizMarkup(data)}</section>
  <footer class="reading-next">
    ${next ? `<a href="${readingLink(next.id)}"><span>下一篇</span><strong lang="en">${next.title}</strong></a>` : '<a href="#sidebar" data-view="library">返回文库</a>'}
  </footer>`
}
