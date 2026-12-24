// Unit tests for the pure text analysis. No browser needed.
import { test, expect } from '@playwright/test'
import {
  looksLikeWriting, keywordEventProperties, countWords, findLongSentences, findPassive,
  findRepeated, findKeywords, findOverLimit, analyze, segments, uncommonWords, frequentWords, FILLER_WORDS,
  wordsLost, compareSentences
} from '../src/lib/analysis'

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

test.describe('segments', () => {
  const pieces = (text, ranges) => segments(ranges).map(s => [text.slice(s.start, s.end), s.className])

  test('checks and keywords each mark their own words', () => {
    const text = 'Really, the class was fine.'
    const { ranges } = analyze(text, { keywords: ['class', 'span', 'text', 'border'], checks: { lyWords: true } })
    expect(pieces(text, ranges)).toEqual([
      ['Really', 'text-warning border-bottom border-warning'],
      ['class', 'text-danger border-bottom border-danger'],
    ])
  })

  test('overlapping checks share one piece of text', () => {
    const text = 'It was written badly.'
    const { ranges } = analyze(text, { keywords: ['written'], checks: { passive: true } })
    expect(pieces(text, ranges)).toEqual([
      ['was ', 'wc-passive'],
      ['written', 'text-danger border-bottom border-danger wc-passive'],
    ])
  })

  test("a keyword's red beats the yellow of -ly words", () => {
    const text = 'really nice'
    const { ranges } = analyze(text, { keywords: ['really'], checks: { lyWords: true } })
    expect(pieces(text, ranges)).toEqual([['really', 'text-danger border-bottom border-danger']])
  })

  test('no ranges, no pieces', () => expect(segments([])).toEqual([]))
})

test('uncommon words on separate lines are counted separately', () => {
  expect(uncommonWords('banana\nbanana\n\nbanana mango')).toEqual([['banana', 3]])
})

test.describe('analyze', () => {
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

test('frequentWords needs three uses in two articles, and puts the most widespread first', () => {
  const found = frequentWords([
    'Leverage synergy. Synergy, synergy, synergy! Paradigm.',
    'We leverage our synergy because paradigm.',
    "Leverage the thing that is very very very good. Solo solo solo.",
  ])
  expect(found).toEqual([
    { word: 'leverage', count: 3, articles: 3 },
    { word: 'synergy', count: 5, articles: 2 },
  ])
})

test('wordsLost counts words that are in none of the other texts', () => {
  expect(wordsLost('a b c', ['c b a'])).toBe(0)
  expect(wordsLost('a a b', ['a'])).toBe(2)
  expect(wordsLost('a b c', ['a', 'b'])).toBe(1)
})

test('compareSentences marks what is no longer there', () => {
  const earlier = 'Same. Cut this!\nSame again'
  const pieces = compareSentences(earlier, 'Same.\nSame again')
  expect(pieces).toEqual([
    { text: 'Same.', gone: false },
    { text: ' Cut this!', gone: true },
    { text: '\nSame again', gone: false },
  ])
  expect(pieces.map(({ text }) => text).join('')).toBe(earlier)
})
