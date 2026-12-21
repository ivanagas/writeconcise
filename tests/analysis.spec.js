// Unit tests for the pure text analysis. No browser needed.
const { test, expect } = require('@playwright/test')
const {
  looksLikeWriting, keywordEventProperties, countWords, findLongSentences, findPassive,
  findRepeated, findKeywords, findOverLimit, analyze, render, FILLER_WORDS
} = require('../src/components/analysis.js')

const texts = (text, ranges) => ranges.map(r => text.slice(r.start, r.end))

test.describe('looksLikeWriting', () => {
  for (const word of ['very', 'I think', 'a number of', 'due to the fact that', 'this is a really long keyword phrase']) {
    test(`"${word}" is a keyword`, () => expect(looksLikeWriting(word)).toBe(false))
  }
  for (const text of [
    'Hi Sam, David is not feeling well so we are keeping him home today.',
    'It was late. We left.',
    'the impact of academic pressure and the pursuit of excellence on mental health',
  ]) {
    test(`"${text.slice(0, 30)}…" is writing`, () => expect(looksLikeWriting(text)).toBe(true))
  }
})

test.describe('keywordEventProperties', () => {
  test('short keywords are tracked as the word', () => {
    expect(keywordEventProperties('  Very ')).toEqual({ word: 'very' })
  })
  test('long text is tracked only as a length', () => {
    const note = 'Called daughter to confirm the patient history before discharge on Monday.'
    expect(keywordEventProperties(note)).toEqual({ word_length: note.length })
    expect(JSON.stringify(keywordEventProperties(note))).not.toContain('daughter')
  })
})

test('countWords handles empty text, spaces and line breaks', () => {
  expect(countWords('')).toBe(0)
  expect(countWords('   ')).toBe(0)
  expect(countWords('one  two\nthree\n\nfour')).toBe(4)
})

test('long sentences are those over 25 words', () => {
  const long = Array.from({ length: 26 }, (_, i) => `w${i}`).join(' ') + '.'
  const short = Array.from({ length: 25 }, (_, i) => `s${i}`).join(' ') + '.'
  const text = `${short} ${long} Short one.`
  expect(texts(text, findLongSentences(text))).toEqual([long])
})

test.describe('passive voice', () => {
  const cases = {
    'The essay was written by Sam.': ['was written'],
    'Mistakes were made.': ['were made'],
    'The ball is quickly kicked.': ['is quickly kicked'],
    'The results have been analysed.': ['been analysed'],
    'The door is open and we need it.': [],
    'She is often late.': [],
    'They were in the garden.': [],
    'Sam wrote the essay.': [],
  }
  for (const [text, expected] of Object.entries(cases)) {
    test(text, () => expect(texts(text, findPassive(text))).toEqual(expected))
  }
})

test.describe('repeated words', () => {
  test('marks both uses of an uncommon word close together', () => {
    const text = 'The population grew. Population growth matters.'
    expect(texts(text, findRepeated(text))).toEqual(['population', 'Population'])
  })
  test('ignores common words and short words', () => {
    const text = 'The cat and the dog and the cow went home and came back home.'
    expect(findRepeated(text)).toEqual([])
  })
  test('ignores repeats far apart', () => {
    const filler = Array.from({ length: 35 }, () => 'and').join(' ')
    const text = `banana ${filler} banana`
    expect(findRepeated(text)).toEqual([])
  })
})

test('the filler preset catches the words people add by hand', () => {
  for (const word of ['very', 'just', 'that', 'really', 'i think', 'i believe', 'overall', 'also', 'much']) {
    expect(FILLER_WORDS).toContain(word)
  }
})

test.describe('render', () => {
  test('escapes HTML in the text', () => {
    expect(render('<b>&"', [])).toBe('&lt;b&gt;&amp;&quot;')
  })

  test('keywords never match the markup other checks add', () => {
    // Old renderer bug: highlighting "class" or "span" matched inside the
    // <span class="..."> tags inserted for -ly words.
    const text = 'Really, the class was fine.'
    const { ranges } = analyze(text, { keywords: ['class', 'span', 'text', 'border'], checks: { lyWords: true } })
    const html = render(text, ranges)
    const div = html.replace(/<span class="([^"]*)">/g, '[$1|').replace(/<\/span>/g, ']')
    expect(div).toBe('[text-warning border-bottom border-warning|Really], the [text-danger border-bottom border-danger|class] was fine.')
  })

  test('overlapping checks share one span per piece of text', () => {
    const text = 'It was written badly.'
    const { ranges } = analyze(text, { keywords: ['written'], checks: { passive: true } })
    expect(render(text, ranges)).toBe(
      'It <span class="wc-passive">was </span><span class="text-danger border-bottom border-danger wc-passive">written</span> badly.'
    )
  })

  test('counts every check even when it is off', () => {
    const text = "It can't be helped, it was decided quickly."
    const { ranges, counts } = analyze(text, { keywords: [], checks: {} })
    expect(ranges).toEqual([])
    expect(counts).toMatchObject({ contractions: 1, lyWords: 1, passive: 2 })
  })

  test('keyword phrases win over the words inside them', () => {
    const text = 'I think I think.'
    expect(texts(text, findKeywords(text, ['i', 'i think']))).toEqual(['I think', 'I think'])
  })
})

test.describe('words over the limit', () => {
  test('covers everything after the limit, from the next word', () => {
    const text = 'one two  three\nfour five.  '
    expect(texts(text, findOverLimit(text, 3))).toEqual(['four five.'])
  })
  test('nothing when under, at, or without a limit', () => {
    expect(findOverLimit('one two three', 3)).toEqual([])
    expect(findOverLimit('one two three', 10)).toEqual([])
    expect(findOverLimit('one two three', 0)).toEqual([])
  })
  test('does not count towards highlighted keywords', () => {
    const { counts } = analyze('very good very bad', { keywords: ['very'], wordLimit: 1 })
    expect(counts.keywords).toBe(2)
  })
})
