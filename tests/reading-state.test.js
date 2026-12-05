import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createReadingState } from '../src/reading-state.js'

function testStorage(records = {}) {
  const data = new Map(Object.entries(records))
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  }
}

test('tabs save different articles independently and keep earlier reading data', () => {
  const storage = testStorage({
    'stillread.favorites': '["blue-cup"]',
    'stillread.positions': '{"blue-cup":{"y":310}}',
  })
  const first = createReadingState(() => storage)
  const second = createReadingState(() => storage)
  assert.equal(first.isFavorite('blue-cup'), true)
  assert.deepEqual(first.position('blue-cup'), { y: 310 })
  first.setFavorite('last-roll', true)
  second.setFavorite('blue-cup', false)
  assert.equal(first.isFavorite('blue-cup'), false)
  assert.equal(second.isFavorite('last-roll'), true)
  first.setPosition('blue-cup', { y: 950 })
  second.setPosition('last-roll', { y: 400 })
  assert.deepEqual(second.position('blue-cup'), { y: 950 })
  assert.deepEqual(first.position('last-roll'), { y: 400 })
  first.setPreference('font', 'sans')
  second.setPreference('size', 25)
  assert.deepEqual(first.preferences(), { theme: null, size: 25, leading: 1.75, font: 'sans' })
})

test('malformed records fall back independently', () => {
  const storage = testStorage({
    'stillread.favorites': '{}',
    'stillread.positions': '"broken"',
    'stillread.preferences': '{"theme":"dark","size":-5,"leading":0,"font":"unknown"}',
    'stillread.position.blue-cup': 'invalid JSON',
  })
  const state = createReadingState(() => storage)
  assert.equal(state.isFavorite('blue-cup'), false)
  assert.equal(state.position('blue-cup'), null)
  assert.deepEqual(state.preferences(), { theme: 'dark', size: 21, leading: 1.75, font: 'serif' })
})

test('manual day and night choices survive reopening and keep previous typesetting', () => {
  const storage = testStorage({ 'stillread.preferences': '{"theme":"system","size":24,"font":"sans","leading":2}' })
  const state = createReadingState(() => storage)
  assert.equal(state.preferences().theme, null)
  state.setPreference('theme', 'dark')
  const reopened = createReadingState(() => storage)
  assert.deepEqual(reopened.preferences(), { theme: 'dark', size: 24, leading: 2, font: 'sans' })
  reopened.setPreference('theme', 'light')
  assert.equal(state.preferences().theme, 'light')
})

test('the desktop directory preference survives a reload independently of typography', () => {
  const storage = testStorage({ 'stillread.sidebarCollapsed': '"true"' })
  const state = createReadingState(() => storage)
  assert.equal(state.sidebarCollapsed(), false)
  state.setSidebarCollapsed(true)
  state.setPreference('size', 24)
  const reopened = createReadingState(() => storage)
  assert.equal(reopened.sidebarCollapsed(), true)
  assert.equal(reopened.preferences().size, 24)
  reopened.setSidebarCollapsed(false)
  assert.equal(state.sidebarCollapsed(), false)
})

test('preferences, favorites and position work in a tab with read-only storage', () => {
  const storage = { getItem: () => null, setItem() { throw new Error('Quota exceeded') } }
  const state = createReadingState(() => storage)
  state.setPreference('size', 24)
  state.setSidebarCollapsed(true)
  state.setFavorite('blue-cup', true)
  state.setPosition('blue-cup', { y: 390 })
  state.setLast('blue-cup')
  assert.equal(state.preferences().size, 24)
  assert.equal(state.sidebarCollapsed(), true)
  assert.equal(state.isFavorite('blue-cup'), true)
  assert.deepEqual(state.position('blue-cup'), { y: 390 })
  assert.equal(state.last(), 'blue-cup')
})
