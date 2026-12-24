// Pure text analysis for the editor. Every check returns character ranges on
// the plain text, and segments() turns all of them into the pieces the editor
// highlights.
import commonWords from './commonWords.js'

export type Kind = 'keyword' | 'contraction' | 'ly' | 'long' | 'passive' | 'repeat' | 'over'

export interface Range {
  start: number
  end: number
  kind: Kind
}

export interface Segment {
  start: number
  end: number
  className: string
}

const commonSet = new Set(commonWords)

export const EXAMPLE_TEXT = 'It is a nice thing to write very concisely. ' +
  'A number of important people think concise writing is pretty great. ' +
  'I believe Write Concise will definitely improve your writing.'

// Words and phrases people most often add by hand (from usage data), plus
// standard filler. Used by the one-click "Filler words" preset.
export const FILLER_WORDS = [
  'very', 'just', 'that', 'really', 'actually', 'basically', 'quite',
  'pretty', 'definitely', 'certainly', 'simply', 'literally', 'totally',
  'i think', 'i believe', 'i feel', 'it seems', 'kind of', 'sort of',
  'in order to', 'a number of', 'a lot of', 'due to the fact that',
  'at this point in time', 'overall', 'also', 'much', 'thing', 'things'
]

export const LONG_SENTENCE_WORDS = 25
export const REPEAT_WINDOW_WORDS = 30

export function countWords(text: string) {
  return (text.match(/\S+/g) || []).length
}

// True when text pasted or typed into Highlight is really someone's writing
// rather than a word or phrase to look for.
export function looksLikeWriting(text: string) {
  const t = text.trim()
  if (!t) return false
  return countWords(t) >= 8 || t.length > 60 || /[.!?]\s+\S/.test(t)
}

// Only short keywords are sent to analytics. People paste whole paragraphs
// (emails, essays, clinical notes) into Highlight by mistake, and that text
// must not end up in PostHog.
export const MAX_TRACKED_KEYWORD = 40

export function keywordEventProperties(keyword: string) {
  const value = keyword.trim()
  return value.length <= MAX_TRACKED_KEYWORD
    ? { word: value.toLowerCase() }
    : { word_length: value.length }
}

function regexRanges(text: string, regex: RegExp, kind: Kind): Range[] {
  const ranges: Range[] = []
  for (const m of text.matchAll(regex)) {
    if (m[0].length) ranges.push({ start: m.index, end: m.index + m[0].length, kind })
  }
  return ranges
}

function keywordRegex(keywords: string[]): RegExp | null {
  // Keywords are raw user input, so escape regex metacharacters. Only add \b
  // where the keyword edge is a word character -- a boundary next to
  // punctuation can never match. Longest first so phrases win over words.
  const patterns = keywords
    .filter(k => k.trim().length)
    .sort((a, b) => b.length - a.length)
    .map(k => {
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const start = /^\w/.test(k) ? '\\b' : ''
      const end = /\w$/.test(k) ? '\\b' : ''
      return start + escaped + end
    })
  return patterns.length ? new RegExp(patterns.join('|'), 'gi') : null
}

export function findKeywords(text: string, keywords: string[]): Range[] {
  const regex = keywordRegex(keywords)
  return regex ? regexRanges(text, regex, 'keyword') : []
}

export function findContractions(text: string): Range[] {
  return regexRanges(text, /\b\w+['’]\w+\b/gi, 'contraction')
}

export function findLyWords(text: string): Range[] {
  return regexRanges(text, /\b\w+ly\b/gi, 'ly')
}

export function findLongSentences(text: string, limit = LONG_SENTENCE_WORDS): Range[] {
  const ranges: Range[] = []
  for (const m of text.matchAll(/[^.!?\n]+[.!?]*/g)) {
    const lead = m[0].length - m[0].trimStart().length
    const sentence = m[0].trim()
    if (countWords(sentence) > limit) {
      const start = m.index + lead
      ranges.push({ start, end: start + sentence.length, kind: 'long' })
    }
  }
  return ranges
}

// A heuristic, not a parser: a form of "to be", an optional -ly adverb, then
// a past participle (regular -ed/-en or a common irregular one).
const NOT_PARTICIPLES = new Set([
  'need', 'speed', 'seed', 'bed', 'red', 'shed', 'feed', 'indeed', 'breed', 'greed', 'proceed',
  'often', 'open', 'even', 'then', 'when', 'than', 'ten', 'men', 'women', 'children',
  'heaven', 'garden', 'kitchen', 'seven', 'eleven', 'listen', 'happen', 'citizen', 'oxygen'
])
const IRREGULAR = 'made|done|given|taken|seen|found|built|written|held|kept|told|sent|shown|' +
  'caught|bought|brought|thought|paid|led|put|set|cut|known|grown|drawn|chosen|spoken|' +
  'stolen|broken|forgotten|hidden|driven|eaten|fallen|beaten|bitten|worn|torn|sold|said|' +
  'heard|met|left|lost|felt|meant|understood|taught|won|hit|hurt|shut|spent|struck'
const PASSIVE = new RegExp(
  '\\b(?:am|is|are|was|were|be|been|being)\\s+(?:\\w+ly\\s+)?(\\w+ed|\\w+en|' + IRREGULAR + ')\\b',
  'gi'
)

export function findPassive(text: string): Range[] {
  const ranges: Range[] = []
  for (const m of text.matchAll(PASSIVE)) {
    if (NOT_PARTICIPLES.has(m[1]!.toLowerCase())) continue
    ranges.push({ start: m.index, end: m.index + m[0].length, kind: 'passive' })
  }
  return ranges
}

// The same uncommon word used again within REPEAT_WINDOW_WORDS words.
// Both uses are marked.
export function findRepeated(text: string, window = REPEAT_WINDOW_WORDS): Range[] {
  const tokens = [...text.matchAll(/[A-Za-z][A-Za-z'’-]*/g)].map((m, i) => ({
    word: m[0].toLowerCase().replace(/['’]s$/, ''),
    start: m.index,
    end: m.index + m[0].length,
    i
  }))
  type Token = (typeof tokens)[number]
  const lastSeen = new Map<string, Token>()
  const marked = new Set<Token>()
  for (const token of tokens) {
    if (token.word.length < 4 || commonSet.has(token.word)) continue
    const prev = lastSeen.get(token.word)
    if (prev && token.i - prev.i <= window) {
      marked.add(prev)
      marked.add(token)
    }
    lastSeen.set(token.word, token)
  }
  return [...marked]
    .sort((a, b) => a.start - b.start)
    .map(t => ({ start: t.start, end: t.end, kind: 'repeat' }))
}

// Everything after the first `limit` words, as one range. Words are counted
// the same way as countWords, so the highlight starts exactly where the
// count goes over.
export function findOverLimit(text: string, limit: number): Range[] {
  if (!(limit > 0)) return []
  let n = 0
  for (const m of text.matchAll(/\S+/g)) {
    n++
    if (n === limit + 1) return [{ start: m.index, end: text.trimEnd().length, kind: 'over' }]
  }
  return []
}

const CHECKS = {
  contractions: findContractions,
  lyWords: findLyWords,
  longSentences: findLongSentences,
  passive: findPassive,
  repeated: findRepeated,
}

export type CheckName = keyof typeof CHECKS
export type Counts = Record<CheckName | 'keywords', number>

interface Options {
  keywords?: string[]
  checks?: Partial<Record<CheckName, boolean>>
  wordLimit?: number
}

// Runs every check. Returns the ranges of the enabled ones plus a count for all.
export function analyze(text: string, { keywords = [], checks = {}, wordLimit = 0 }: Options = {}) {
  const found = findKeywords(text, keywords)
  const counts: Counts = {
    keywords: found.length, contractions: 0, lyWords: 0, longSentences: 0, passive: 0, repeated: 0,
  }
  let ranges = found.concat(findOverLimit(text, wordLimit))
  for (const name of Object.keys(CHECKS) as CheckName[]) {
    const matches = CHECKS[name](text)
    counts[name] = matches.length
    if (checks[name]) ranges = ranges.concat(matches)
  }
  return { ranges, counts }
}

function tally(text: string) {
  const counts = new Map<string, number>()
  for (const [word] of text.matchAll(/\S+/g)) counts.set(word, (counts.get(word) ?? 0) + 1)
  return counts
}

// How many of a text's words are in none of the other texts. Moving words
// around loses none of them.
export function wordsLost(text: string, others: string[]): number {
  const tallies = others.map(tally)
  let lost = 0
  for (const [word, count] of tally(text)) {
    lost += Math.max(0, count - Math.max(0, ...tallies.map(counts => counts.get(word) ?? 0)))
  }
  return lost
}

// Splits an earlier version into pieces, marking the sentences that aren't in
// the current text any more.
export function compareSentences(earlier: string, current: string): { text: string; gone: boolean }[] {
  const split = (text: string) => text.match(/[^.!?\n]+[.!?]*|[.!?\n]+/g) ?? []
  const kept = new Set(split(current).map(sentence => sentence.trim()))
  const pieces: { text: string; gone: boolean }[] = []
  for (const text of split(earlier)) {
    const gone = text.trim() !== '' && !kept.has(text.trim())
    const last = pieces.at(-1)
    if (last?.gone === gone) last.text += text
    else pieces.push({ text, gone })
  }
  return pieces
}

function countUncommon(text: string) {
  const counts = new Map<string, number>()
  for (const [raw] of text.matchAll(/\S+/g)) {
    const word = raw.replace(/[^\w'’-]/g, '').toLowerCase()
    if (word.length < 3 || commonSet.has(word)) continue
    counts.set(word, (counts.get(word) ?? 0) + 1)
  }
  return counts
}

// Words worth a look because they come up three or more times, most used first.
export function uncommonWords(text: string): [word: string, count: number][] {
  return [...countUncommon(text)].filter(([, n]) => n > 2).sort((a, b) => b[1] - a[1])
}

export interface FrequentWord {
  word: string
  count: number
  articles: number
}

const MAX_FREQUENT_WORDS = 30

// Uncommon words someone leans on across their writing: three or more uses, in
// at least two articles. The ones in the most articles come first, so a word
// that is just one article's subject doesn't win.
export function frequentWords(texts: string[]): FrequentWord[] {
  const totals = new Map<string, FrequentWord>()
  for (const text of texts) {
    for (const [word, count] of countUncommon(text)) {
      const total = totals.get(word) ?? { word, count: 0, articles: 0 }
      total.count += count
      total.articles++
      totals.set(word, total)
    }
  }
  return [...totals.values()]
    .filter(({ count, articles }) => count > 2 && articles > 1)
    .sort((a, b) => b.articles - a.articles || b.count - a.count)
    .slice(0, MAX_FREQUENT_WORDS)
}

const KIND_CLASSES: Record<Kind, string> = {
  keyword: 'text-danger border-bottom border-danger',
  contraction: 'text-warning border-bottom border-warning',
  ly: 'text-warning border-bottom border-warning',
  long: 'wc-long',
  passive: 'wc-passive',
  repeat: 'wc-repeat',
  over: 'wc-over',
}
const KINDS = Object.keys(KIND_CLASSES) as Kind[]

// Splits overlapping ranges into pieces that don't overlap, in text order, each
// with the classes of every range that covers it. A keyword's red beats the
// yellow of contractions and -ly words.
export function segments(ranges: Range[]): Segment[] {
  const edges = ranges
    .flatMap(({ start, end, kind }) => [{ at: start, kind, by: 1 }, { at: end, kind, by: -1 }])
    .sort((a, b) => a.at - b.at)
  const active: Record<Kind, number> = { keyword: 0, contraction: 0, ly: 0, long: 0, passive: 0, repeat: 0, over: 0 }
  const result: Segment[] = []
  let from = 0
  for (const { at, kind, by } of edges) {
    if (at > from) {
      const kinds = KINDS.filter(k => {
        if (!active[k]) return false
        if (k === 'contraction') return !active.keyword
        if (k === 'ly') return !active.keyword && !active.contraction
        return true
      })
      if (kinds.length) {
        result.push({ start: from, end: at, className: kinds.map(k => KIND_CLASSES[k]).join(' ') })
      }
    }
    from = at
    active[kind] += by
  }
  return result
}
