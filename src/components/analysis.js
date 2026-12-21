// Pure text analysis for the editor. Every check returns character ranges
// ({ start, end, kind }) on the plain text, and render() turns the text plus
// all ranges into HTML once. Working on plain text means one check can never
// match inside the markup another check added.
import commonWords from './commonWords.js'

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

export function countWords(text) {
  return (text.match(/\S+/g) || []).length
}

// True when text pasted or typed into Highlight is really someone's writing
// rather than a word or phrase to look for.
export function looksLikeWriting(text) {
  const t = (text || '').trim()
  if (!t) return false
  return countWords(t) >= 8 || t.length > 60 || /[.!?]\s+\S/.test(t)
}

// Only short keywords are sent to analytics. People paste whole paragraphs
// (emails, essays, clinical notes) into Highlight by mistake, and that text
// must not end up in PostHog.
export const MAX_TRACKED_KEYWORD = 40

export function keywordEventProperties(keyword) {
  const value = (keyword || '').trim()
  return value.length <= MAX_TRACKED_KEYWORD
    ? { word: value.toLowerCase() }
    : { word_length: value.length }
}

function regexRanges(text, regex, kind, group) {
  const ranges = []
  for (const m of text.matchAll(regex)) {
    let start = m.index
    let value = m[0]
    if (group !== undefined && m[group] !== undefined) {
      start += m[0].indexOf(m[group])
      value = m[group]
    }
    if (value.length) ranges.push({ start, end: start + value.length, kind })
  }
  return ranges
}

export function keywordRegex(keywords) {
  // Keywords are raw user input, so escape regex metacharacters. Only add \b
  // where the keyword edge is a word character -- a boundary next to
  // punctuation can never match. Longest first so phrases win over words.
  const patterns = keywords
    .filter(k => k && k.trim().length)
    .sort((a, b) => b.length - a.length)
    .map(k => {
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const start = /^\w/.test(k) ? '\\b' : ''
      const end = /\w$/.test(k) ? '\\b' : ''
      return start + escaped + end
    })
  return patterns.length ? new RegExp(patterns.join('|'), 'gi') : null
}

export function findKeywords(text, keywords) {
  const regex = keywordRegex(keywords)
  return regex ? regexRanges(text, regex, 'keyword') : []
}

export function findContractions(text) {
  return regexRanges(text, /\b\w+['’]\w+\b/gi, 'contraction')
}

export function findLyWords(text) {
  return regexRanges(text, /\b\w+ly\b/gi, 'ly')
}

export function findLongSentences(text, limit = LONG_SENTENCE_WORDS) {
  const ranges = []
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

export function findPassive(text) {
  const ranges = []
  for (const m of text.matchAll(PASSIVE)) {
    if (NOT_PARTICIPLES.has(m[1].toLowerCase())) continue
    ranges.push({ start: m.index, end: m.index + m[0].length, kind: 'passive' })
  }
  return ranges
}

// The same uncommon word used again within REPEAT_WINDOW_WORDS words.
// Both uses are marked.
export function findRepeated(text, window = REPEAT_WINDOW_WORDS) {
  const tokens = [...text.matchAll(/[A-Za-z][A-Za-z'’-]*/g)].map((m, i) => ({
    word: m[0].toLowerCase().replace(/['’]s$/, ''),
    start: m.index,
    end: m.index + m[0].length,
    i
  }))
  const lastSeen = new Map()
  const marked = new Set()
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
export function findOverLimit(text, limit) {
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
  repeated: findRepeated
}

// Runs the enabled checks. Returns every range plus a count per check.
export function analyze(text, { keywords = [], checks = {}, wordLimit = 0 } = {}) {
  const counts = {}
  let ranges = findKeywords(text, keywords).concat(findOverLimit(text, wordLimit))
  counts.keywords = ranges.filter(r => r.kind === 'keyword').length
  for (const [name, find] of Object.entries(CHECKS)) {
    const found = find(text)
    counts[name] = found.length
    if (checks[name]) ranges = ranges.concat(found)
  }
  return { ranges, counts }
}

// Bootstrap classes are kept for keywords (red) and contractions/-ly (yellow)
// so the look doesn't change. A keyword's red beats a check's yellow.
const KIND_CLASSES = {
  keyword: 'text-danger border-bottom border-danger',
  contraction: 'text-warning border-bottom border-warning',
  ly: 'text-warning border-bottom border-warning',
  long: 'wc-long',
  passive: 'wc-passive',
  repeat: 'wc-repeat',
  over: 'wc-over'
}

function escapeHtml(text) {
  return text.replace(/[&"<>]/g, c => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c])
}

// Splits the text at every range boundary and wraps each piece in one span
// carrying the classes of all ranges that cover it.
export function render(text, ranges) {
  if (!ranges.length) return escapeHtml(text)
  const cuts = new Set([0, text.length])
  for (const r of ranges) {
    cuts.add(r.start)
    cuts.add(r.end)
  }
  const points = [...cuts].sort((a, b) => a - b)
  let html = ''
  for (let p = 0; p < points.length - 1; p++) {
    const from = points[p]
    const to = points[p + 1]
    const piece = escapeHtml(text.slice(from, to))
    const kinds = new Set(ranges.filter(r => r.start <= from && r.end >= to).map(r => r.kind))
    if (!kinds.size) {
      html += piece
      continue
    }
    if (kinds.has('keyword')) {
      kinds.delete('contraction')
      kinds.delete('ly')
    }
    if (kinds.has('contraction') && kinds.has('ly')) kinds.delete('ly')
    const classes = [...kinds].map(k => KIND_CLASSES[k]).join(' ')
    html += `<span class="${classes}">${piece}</span>`
  }
  return html
}
