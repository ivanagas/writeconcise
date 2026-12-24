// Suggested cuts in the editor: each one is tied to its sentence and moves with
// it as the text around it changes. Editing the sentence itself drops its
// suggestion, so accepting can only ever replace the words it was made for.
import { Plugin, type EditorState, type Transaction } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import type { TextSuggestion } from './api'

export interface Suggestion {
  id: number
  from: number
  to: number
  original: string
  // Empty to cut the sentence altogether.
  replacement: string
}

// current is the id of the suggestion being looked at.
export interface Review {
  list: Suggestion[]
  current: number
}

export const current = ({ list, current }: Review) => list.find(({ id }) => id === current)

// Keeps the ones that pass, and moves on to the next one if the current one doesn't.
function keep(review: Review, passes: (suggestion: Suggestion) => boolean): Review {
  const list = review.list.filter(passes)
  const next = list.find(({ id }) => id >= review.current) ?? list[0]
  return { list, current: next?.id ?? 0 }
}

export const suggestions = new Plugin<Review>({
  state: {
    init: () => ({ list: [], current: 0 }),
    apply(tr, review) {
      const changed: Review = tr.getMeta(suggestions) ?? review
      if (!tr.docChanged || !changed.list.length) return changed
      const list = changed.list.map(suggestion => ({
        ...suggestion,
        from: tr.mapping.map(suggestion.from, 1),
        to: tr.mapping.map(suggestion.to, -1),
      }))
      return keep({ ...changed, list }, ({ from, to, original }) => from < to && tr.doc.textBetween(from, to, '\n') === original)
    },
  },
  props: {
    decorations(state) {
      const { list, current } = this.getState(state)!
      return DecorationSet.create(state.doc, list.map(({ id, from, to }) =>
        Decoration.inline(from, to, { class: id === current ? 'wc-cut wc-cut-current' : 'wc-cut' })))
    },
    handleClick(view, position) {
      const review = this.getState(view.state)!
      const clicked = review.list.find(({ from, to }) => from <= position && position <= to)
      if (clicked) view.dispatch(view.state.tr.setMeta(suggestions, { ...review, current: clicked.id }))
      return false
    },
  },
})

const isWord = (character = '') => /[\p{L}\p{N}]/u.test(character)

// Finds each suggestion's sentence in the text. If the text has changed since it
// was sent, a sentence counts only where there is exactly one like it.
export function place(text: string, found: TextSuggestion[]): Review {
  const list: Suggestion[] = []
  for (const { start, original, replacement } of found) {
    const at = text.startsWith(original, start) ? start : text.indexOf(original)
    if (at < 0 || (at !== start && text.includes(original, at + 1))) continue
    // Not the end of a longer word: "No." is in "Casino."
    if (isWord(text[at - 1]) && isWord(original[0])) continue
    // Each line break is one character of text but two positions: see editor.ts.
    const from = at + text.slice(0, at).split('\n').length
    list.push({ id: 0, from, to: from + original.length, original, replacement })
  }
  list.sort((a, b) => a.from - b.from).forEach((suggestion, index) => (suggestion.id = index + 1))
  return { list, current: list.length ? 1 : 0 }
}

export function accept(state: EditorState): Transaction {
  const { from, to, replacement } = current(suggestions.getState(state)!)!
  if (replacement) return state.tr.replaceWith(from, to, state.schema.text(replacement))
  // Without the sentence, its space goes too, or its whole line if it was alone there.
  const $from = state.doc.resolve(from)
  const line = $from.parent.textContent
  const before = line.slice(0, $from.parentOffset)
  const after = line.slice($from.parentOffset + to - from)
  if (!before.trim() && !after.trim() && state.doc.childCount > 1) return state.tr.delete($from.before(), $from.after())
  const spaceAfter = after.length - after.trimStart().length
  const spaceBefore = after.trim() ? 0 : before.length - before.trimEnd().length
  return state.tr.delete(from - spaceBefore, to + spaceAfter)
}

export function reject(state: EditorState): Transaction {
  const review = suggestions.getState(state)!
  return state.tr.setMeta(suggestions, keep(review, ({ id }) => id !== review.current))
}
