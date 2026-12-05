import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { test } from 'node:test'
import { byId, catalog, levels, topics } from '../src/catalog.js'

const articles = new URL('../src/articles/', import.meta.url)
const originalAnswers = JSON.parse(
  await readFile(new URL('./fixtures/original-answers.json', import.meta.url), 'utf8'),
)
const hasText = value => typeof value === 'string' && value.trim().length > 0
const hasChinese = value => hasText(value) && /\p{Script=Han}/u.test(value)

function checkChoices({ prompt, options, answer }) {
  assert.ok(hasText(prompt))
  assert.equal(options.length, 4, prompt)
  assert.equal(new Set(options).size, 4, prompt)
  assert.ok(options.every(hasText), prompt)
  assert.ok(Number.isInteger(answer) && answer >= 0 && answer < 4, prompt)
}

test('the catalog contains 48 unique readings in the requested categories with a payload for each entry', async () => {
  assert.equal(catalog.length, 48)
  assert.deepEqual(levels.map(level => catalog.filter(item => item.level === level).length), [30, 8, 5, 5])
  assert.equal(byId.size, catalog.length)
  assert.equal(new Set(catalog.map(({ title }) => title)).size, catalog.length)
  assert.deepEqual(new Set(catalog.map(({ level }) => level)), new Set(levels))
  assert.equal(topics.length, 7)

  const expectedFiles = catalog.map(({ id }) => `${id}.json`).sort()
  assert.deepEqual((await readdir(articles)).sort(), expectedFiles)
  const originalIds = catalog.filter(({ level }) => level !== '四级真题').map(({ id }) => id)
  assert.deepEqual(Object.keys(originalAnswers).sort(), originalIds.sort())

  for (const { id, title, topic, topicEn, description, dek, level, minutes } of catalog) {
    assert.match(id, /^[a-z]+(?:-[a-z]+)*$/)
    assert.ok(hasText(title) && hasText(dek) && hasText(topicEn), id)
    assert.ok(hasChinese(topic) && hasChinese(description), id)
    if (level === '四级真题') assert.equal(minutes, undefined, id)
    else assert.ok(Number.isInteger(minutes) && minutes > 0, id)
  }
})

for (const { id, title, level, minutes } of catalog) {
  if (level === '四级真题') {
    test(`${title} links to its paper and has five keyed, explained answers`, async () => {
      const { exam, questions } = JSON.parse(await readFile(new URL(id + '.json', articles), 'utf8'))
      assert.match(exam.pdf, /^https:\/\/www(?:-new)?\.gwng\.edu\.cn\/.+\.pdf$/)
      assert.match(exam.paper, /20\d{2} 年 12 月第 [123] 套/)
      assert.equal(exam.part, exam.first === 46 ? 'Passage One' : 'Passage Two')
      assert.ok([46, 51].includes(exam.first) && exam.page > 0)
      assert.ok(['terms', 'phrase', 'translation', 'grammar'].every(key => hasChinese(exam.notes[key])))
      assert.ok(hasText(exam.notes.example))
      const expected = {
        'exam-groundwater': 'BBADC', 'exam-machine-choices': 'DCBAC',
        'exam-home-cameras': 'ADCAB', 'exam-changing-tastes': 'CDACB',
        'exam-views-of-aging': 'BADCA',
      }
      assert.equal(questions.map(q => 'ABCD'[q.answer]).join(''), expected[id])
      questions.forEach(checkChoices)
      assert.ok(questions.every(q => hasChinese(q.explanation) && hasChinese(q.evidenceNote)))
    })
    continue
  }
  test(`${title} has aligned translations, glossary entries, keyed answers, and quiz evidence`, async () => {
    const { paragraphs, glossary, questions, phrases, headwords } = JSON.parse(
      await readFile(new URL(`${id}.json`, articles), 'utf8'),
    )

    assert.ok(paragraphs.length >= 4)
    assert.ok(paragraphs.every(paragraph => Array.isArray(paragraph) && paragraph.length > 0))
    const sentences = paragraphs.flat()
    const annotated = sentences.filter(sentence => Object.hasOwn(sentence, 'grammar'))
    assert.ok(annotated.length >= 2)
    assert.ok(annotated.every(({ grammar }) => hasChinese(grammar)))

    for (const { en, zh } of sentences) {
      assert.ok(hasText(en))
      assert.ok(hasChinese(zh), `Missing translation for "${en}"`)
    }

    if (level !== '基础') {
      assert.ok(phrases.length >= 2)
      for (const { en, zh } of phrases) {
        assert.ok(hasChinese(zh))
        assert.ok(sentences.some(s => s.en.toLowerCase().includes(en.toLowerCase())), en)
      }
    }
    const words = sentences.map(({ en }) => en).join(' ').toLowerCase().match(
      /\p{L}+(?:['’\-]\p{L}+)*/gu,
    )
    const minimumWords = level === '基础' ? 100 : 300
    assert.ok(words.length >= minimumWords, `Expected at least ${minimumWords} words`)
    assert.equal(minutes, Math.max(1, Math.round(words.length / 110)), 'Reading estimate uses 110 words per minute')
    const forms = new Set(words)
    const definitions = Object.entries(glossary)
    assert.ok(definitions.length >= 10)
    for (const [word, meaning] of definitions) {
      assert.ok(forms.has(word), `"${word}" does not occur in the passage`)
      assert.ok(hasChinese(meaning), `Missing meaning for "${word}"`)
    }

    assert.equal(Object.keys(headwords).length, 3)
    for (const [form, headword] of Object.entries(headwords)) {
      assert.ok(hasText(glossary[form]) && hasText(headword))
    }
    if (level !== '基础') assert.ok(words.length <= 350)
    assert.equal(questions.length, level === '基础' ? 4 : 5)
    const expectedAnswers = originalAnswers[id]
    assert.equal(expectedAnswers.length, questions.length, id)
    for (const [index, question] of questions.entries()) {
      const { prompt, options, answer, explanation, evidence } = question
      checkChoices(question)
      assert.equal(options[answer], expectedAnswers[index], prompt)
      assert.ok(hasChinese(explanation), prompt)
      assert.equal(evidence.length, 2, prompt)
      assert.ok(evidence.every(index => Number.isInteger(index) && index >= 0), prompt)
      const [paragraphIndex, sentenceIndex] = evidence
      assert.ok(hasText(paragraphs[paragraphIndex]?.[sentenceIndex]?.en), prompt)
    }
  })
}
