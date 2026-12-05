export function bindQuiz(section, data) {
  const letters = ['A', 'B', 'C', 'D']
  const node = (tag, className, text) => {
    const element = document.createElement(tag)
    if (className) element.className = className
    if (text) element.textContent = text
    return element
  }

  const first = data.exam?.first ?? 1
  const form = section.querySelector('form')
  const result = section.querySelector('.quiz-summary')
  const submit = form.querySelector('[type="submit"]')
  const retry = form.querySelector('[type="reset"]')
  const status = form.querySelector('.quiz-status')
  const questions = [...form.querySelectorAll('fieldset')].map(field => ({
    field, options: field.querySelectorAll('.quiz-option'), feedback: field.querySelector('.quiz-result'),
  }))
  submit.disabled = false

  form.addEventListener('submit', event => {
    event.preventDefault()
    if (submit.hidden) return
    const formData = new FormData(form)
    const answers = questions.map((_, index) => formData.get('question-' + index))
    const unanswered = answers.findIndex(answer => answer === null)
    if (unanswered !== -1) {
      status.textContent = `请选择第 ${unanswered + first} 题的答案。`
      questions[unanswered].field.querySelector('input').focus()
      return
    }

    status.textContent = ''
    let correct = 0
    questions.forEach(({ field, options, feedback }, index) => {
      const question = data.questions[index]
      const answer = Number(answers[index])
      const isCorrect = question.answer === answer
      if (isCorrect) correct++
      options[question.answer].classList.add('is-correct')
      if (!isCorrect) options[answer].classList.add('is-incorrect')
      const quote = node('blockquote')
      if (data.exam) {
        quote.textContent = question.evidenceNote
      } else {
        const [p, s] = question.evidence
        quote.textContent = data.paragraphs[p][s].en
        quote.lang = 'en'
      }
      feedback.append(
        node('strong', '', isCorrect ? '回答正确' : `正确答案 ${letters[question.answer]}`),
        node('p', '', question.explanation),
        node('span', 'evidence-label', data.exam ? '原卷定位' : '原文依据'),
        quote,
      )
      feedback.hidden = false
      field.disabled = true
    })
    result.textContent = `答对 ${correct} / ${questions.length} 题`
    result.hidden = false
    submit.hidden = true
    retry.hidden = false
    result.focus()
  })

  form.addEventListener('reset', () => {
    result.hidden = true
    status.textContent = ''
    submit.hidden = false
    retry.hidden = true
    questions.forEach(({ field, options, feedback }) => {
      field.disabled = false
      feedback.hidden = true
      feedback.replaceChildren()
      for (const label of options) label.classList.remove('is-correct', 'is-incorrect')
    })
    questions[0].field.querySelector('input').focus()
  })
}
