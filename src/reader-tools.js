const missingDefinition = '这篇文章暂未收录这个词的释义。你可以复制单词，在词典 App 中查询。'

function createWordPopover() {
  const panel = document.createElement('div')
  panel.className = 'word-popover'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-labelledby', 'word-lookup-title')
  panel.setAttribute('aria-describedby', 'word-lookup-definition')
  panel.lang = 'zh-CN'
  panel.hidden = true
  // Fixed, static controls. Article text is always assigned through textContent.
  panel.innerHTML = `
    <div class="word-popover-head">
      <strong class="word-popover-title" id="word-lookup-title" lang="en"></strong>
      <button class="word-popover-close" type="button" aria-label="关闭查词">×</button>
    </div>
    <p class="word-popover-definition" id="word-lookup-definition"></p>
    <button class="word-popover-copy" type="button">复制单词</button>
    <span class="word-popover-status" role="status"></span>
  `
  document.body.append(panel)
  return {
    panel,
    title: panel.querySelector('.word-popover-title'),
    definition: panel.querySelector('.word-popover-definition'),
    copy: panel.querySelector('.word-popover-copy'),
    close: panel.querySelector('.word-popover-close'),
    status: panel.querySelector('.word-popover-status'),
  }
}

function positionWordPopover(panel, word, point) {
  const viewport = window.visualViewport
  const leftEdge = viewport?.offsetLeft ?? 0
  const topEdge = viewport?.offsetTop ?? 0
  const rightEdge = leftEdge + (viewport?.width ?? document.documentElement.clientWidth)
  const bottomEdge = topEdge + (viewport?.height ?? document.documentElement.clientHeight)
  const inset = 12
  const gap = 8

  const bounds = Array.from(word.getClientRects())
  const anchor = (point && bounds.find(rect =>
    point.clientX >= rect.left && point.clientX <= rect.right &&
    point.clientY >= rect.top && point.clientY <= rect.bottom
  )) || bounds[0] || word.getBoundingClientRect()

  panel.style.maxWidth = `${Math.max(0, rightEdge - leftEdge - inset * 2)}px`
  panel.style.maxHeight = `${Math.max(0, bottomEdge - topEdge - inset * 2)}px`
  const { width, height } = panel.getBoundingClientRect()
  const left = Math.max(leftEdge + inset, Math.min(anchor.left, rightEdge - width - inset))
  const below = anchor.bottom + gap
  const above = anchor.top - height - gap
  const preferredTop = below + height <= bottomEdge - inset ? below : above
  const top = Math.max(topEdge + inset, Math.min(preferredTop, bottomEdge - height - inset))
  panel.style.left = `${left}px`
  panel.style.top = `${top}px`
}

/** Attach lookup and sentence interactions to the rendered article. */
export function bindReaderTools(content, article, onLayoutChange = update => update()) {
  const definedWords = [...content.querySelectorAll('.word--defined')]
  const keyboardHelp = content.querySelector('#glossary-keyboard-help')
  definedWords.forEach((word, index) => {
    word.tabIndex = index === 0 ? 0 : -1
    word.setAttribute('role', 'button')
    word.setAttribute('aria-haspopup', 'dialog')
    word.setAttribute('aria-label', `Look up ${word.textContent}`)
    word.setAttribute('aria-describedby', keyboardHelp.id)
  })
  keyboardHelp.hidden = false
  content.dataset.toolsReady = ''
  const listeners = new AbortController()
  const { signal } = listeners
  let popover
  let activeWord
  let tabStop = definedWords[0]

  function closeWord(restoreFocus = false) {
    if (!activeWord) return
    const previous = activeWord
    activeWord = undefined
    popover.panel.hidden = true
    if (restoreFocus && previous.matches('.word--defined')) {
      previous.focus({ preventScroll: true })
    }
  }

  function openWord(word, point) {
    if (word === activeWord) {
      closeWord(!point)
      return
    }
    if (!popover) {
      popover = createWordPopover()
      popover.close.addEventListener('click', () => closeWord(true), { signal })
      popover.copy.addEventListener('click', async () => {
        const copiedWord = activeWord
        if (!copiedWord) return
        try {
          await navigator.clipboard.writeText(copiedWord.textContent)
          if (activeWord === copiedWord) popover.status.textContent = '已复制'
        } catch {
          if (activeWord !== copiedWord) return
          const selection = window.getSelection()
          if (!selection) return
          const range = document.createRange()
          range.selectNodeContents(popover.title)
          selection.removeAllRanges()
          selection.addRange(range)
          popover.status.textContent = '已选中，请使用系统复制。'
        }
      }, { signal })
    }

    activeWord = word
    const key = word.textContent.toLowerCase()
    popover.title.textContent = word.textContent
    popover.definition.textContent = Object.hasOwn(article.glossary, key)
      ? article.glossary[key]
      : missingDefinition
    popover.status.textContent = ''
    popover.panel.hidden = false
    positionWordPopover(popover.panel, word, point)
    if (!point) popover.copy.focus({ preventScroll: true })
  }

  content.addEventListener('click', event => {
    const toggle = event.target.closest('.sentence-tool')
    if (toggle) {
      const note = document.getElementById(toggle.getAttribute('aria-controls'))
      onLayoutChange(() => {
        note.hidden = !note.hidden
        toggle.setAttribute('aria-expanded', String(!note.hidden))
      })
      return
    }

    const word = event.target.closest('.word')
    if (word && window.getSelection()?.isCollapsed !== false) {
      openWord(word, event.detail === 0 ? undefined : event)
    }
  }, { signal })

  content.addEventListener('focusin', event => {
    const word = event.target.closest('.word--defined')
    if (word && word !== tabStop) {
      tabStop.tabIndex = -1
      word.tabIndex = 0
      tabStop = word
    }
  }, { signal })

  content.addEventListener('keydown', event => {
    const word = event.target.closest('.word--defined')
    if (!word || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openWord(word)
      return
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const index = definedWords.indexOf(word)
    const next = index + (event.key === 'ArrowLeft' ? -1 : 1)
    const target = definedWords[next]
    target?.focus()
  }, { signal })

  document.addEventListener('pointerdown', event => {
    if (activeWord && !activeWord.contains(event.target) && !popover.panel.contains(event.target)) {
      closeWord()
    }
  }, { signal })
  document.addEventListener('keydown', event => {
    if (activeWord && event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeWord(true)
    }
  }, { signal, capture: true })
  document.addEventListener('focusin', event => {
    if (activeWord && event.target !== activeWord && !popover.panel.contains(event.target)) {
      closeWord()
    }
  }, { signal })
  window.addEventListener('scroll', event => {
    if (activeWord && (event.target === window || !popover.panel.contains(event.target))) closeWord()
  }, { signal, passive: true, capture: true })
  window.addEventListener('resize', () => closeWord(), { signal })
  window.visualViewport?.addEventListener('resize', () => closeWord(), { signal })

  return {
    close: closeWord,
    dispose() {
      listeners.abort()
      activeWord = undefined
      popover?.panel.remove()
    },
  }
}
