const defaults = { theme: null, size: 21, leading: 1.75, font: 'serif' }

export function createReadingState(getStorage = () => window.localStorage) {
  const unsaved = new Map()

  function read(key, fallback) {
    if (unsaved.has(key)) return unsaved.get(key)
    try { return JSON.parse(getStorage().getItem('stillread.' + key)) ?? fallback }
    catch { return fallback }
  }

  function write(key, value) {
    try {
      getStorage().setItem('stillread.' + key, JSON.stringify(value))
      unsaved.delete(key)
    } catch { unsaved.set(key, value) }
  }

  // Earlier releases kept all favorites and all positions in two shared records.
  const previousFavorites = read('favorites', [])
  const previousPositions = read('positions', {})
  const legacyFavorites = new Set(Array.isArray(previousFavorites) ? previousFavorites : [])

  function preferences() {
    const p = read('preferences', defaults)
    return {
      theme: p.theme === 'light' || p.theme === 'dark' ? p.theme : null,
      size: Number.isInteger(p.size) && p.size >= 16 && p.size <= 32 ? p.size : defaults.size,
      leading: [1.5, 1.75, 2].includes(p.leading) ? p.leading : defaults.leading,
      font: p.font === 'sans' ? 'sans' : 'serif',
    }
  }

  return {
    preferences,
    sidebarCollapsed() { return read('sidebarCollapsed', false) === true },
    setSidebarCollapsed(collapsed) { write('sidebarCollapsed', collapsed) },
    setPreference(key, value) {
      const updated = { ...preferences(), [key]: value }
      write('preferences', updated)
      return updated
    },
    isFavorite(id) {
      return read('favorite.' + id, legacyFavorites.has(id)) === true
    },
    setFavorite(id, value) { write('favorite.' + id, value) },
    position(id) {
      const value = read('position.' + id, previousPositions?.[id])
      return Number.isFinite(value?.y) && value.y >= 0 ? value : null
    },
    setPosition(id, position) { write('position.' + id, position) },
    last() { return read('last', null) },
    setLast(id) { write('last', id) },
  }
}
