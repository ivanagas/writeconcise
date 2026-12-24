// The editor: plain text on ProseMirror. The document is a list of lines, so
// "line 1\nline 2" is two line nodes, and highlights are decorations drawn on
// the text itself.
import { baseKeymap, splitBlock } from 'prosemirror-commands'
import { closeHistory, history, redo, undo } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import { Fragment, Schema, Slice, type Node } from 'prosemirror-model'
import { EditorState, Plugin, PluginKey, Selection, type Transaction } from 'prosemirror-state'
import { Decoration, DecorationSet, EditorView } from 'prosemirror-view'
import type { Segment } from './analysis'
import type { TextSuggestion } from './api'
import { accept, current, place, reject, suggestions, type Review } from './suggestions'

const schema = new Schema({
  nodes: {
    doc: { content: 'line+' },
    line: {
      content: 'text*',
      parseDOM: ['p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map(tag => ({ tag })),
      toDOM: () => ['div', 0],
    },
    text: {},
  },
})

function toLines(text: string) {
  return text
    .split(/\r\n?|\n/)
    .map(line => schema.node('line', null, line ? schema.text(line) : undefined))
}

function toText(node: Node | Fragment) {
  const lines: string[] = []
  node.forEach(line => lines.push(line.textContent))
  return lines.join('\n')
}

// Open at both ends, so pasted text joins the line it lands in.
const toSlice = (text: string) => new Slice(Fragment.from(toLines(text)), 1, 1)

const highlightKey = new PluginKey<DecorationSet>('highlights')

// Segments arrive in text order. Each earlier line adds one character to the
// text (its line break) but two positions to the document (its end and the next
// one's start), so a position is the text offset + line index + 1.
function toDecorations(doc: Node, segments: Segment[]) {
  const decorations: Decoration[] = []
  let s = 0
  let lineStart = 0
  doc.forEach((line, _, index) => {
    const lineEnd = lineStart + line.content.size
    while (s < segments.length) {
      const { start, end, className } = segments[s]!
      const from = Math.max(start, lineStart)
      const to = Math.min(end, lineEnd)
      if (from < to) decorations.push(Decoration.inline(from + index + 1, to + index + 1, { class: className }))
      if (end > lineEnd) break
      s++
    }
    lineStart = lineEnd + 1
  })
  return DecorationSet.create(doc, decorations)
}

const highlights = new Plugin<DecorationSet>({
  key: highlightKey,
  state: {
    init: () => DecorationSet.empty,
    apply: (tr, current) => tr.getMeta(highlightKey) ?? current.map(tr.mapping, tr.doc),
  },
  props: {
    decorations: state => highlightKey.getState(state),
  },
})

const isEmpty = (doc: Node) => doc.childCount === 1 && doc.firstChild!.content.size === 0

interface Options {
  id: string
  className: string
  placeholder: string
  onchange: (text: string) => void
  // Called when the suggestions change or move.
  onreview: (review: Review) => void
}

export class TextEditor {
  private view: EditorView
  private onchange: (text: string) => void
  private onreview: (review: Review) => void
  private undoable: { doc: Node; review: Review } | null = null

  constructor(parent: HTMLElement, { id, className, placeholder, onchange, onreview }: Options) {
    this.onchange = onchange
    this.onreview = onreview
    this.view = new EditorView({ mount: parent }, {
      state: EditorState.create({
        doc: schema.node('doc', null, toLines('')),
        plugins: [
          history(),
          keymap({ 'Mod-z': undo, 'Mod-Shift-z': redo, 'Mod-y': redo, 'Shift-Enter': splitBlock }),
          keymap(baseKeymap),
          highlights,
          suggestions,
        ],
      }),
      attributes: state => ({
        id,
        class: className,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': 'Your text',
        spellcheck: 'false',
        placeholder,
        ...(isEmpty(state.doc) && { 'data-empty': '' }),
      }),
      dispatchTransaction: tr => {
        const before = suggestions.getState(this.view.state)
        this.view.updateState(this.view.state.apply(tr))
        const review = suggestions.getState(this.view.state)!
        if (review !== before) onreview(review)
        if (tr.docChanged) onchange(toText(tr.doc))
      },
      clipboardTextSerializer: slice => toText(slice.content),
      handlePaste: (view, event) => {
        // Always the plain text, never the formatting it came with.
        this.insert(view.state.tr, event.clipboardData?.getData('text/plain'))
        return true
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false
        const target = view.posAtCoords({ left: event.clientX, top: event.clientY })
        const text = event.dataTransfer?.getData('text/plain')
        if (!target || !text) return false
        const tr = view.state.tr
        this.insert(tr.setSelection(Selection.near(tr.doc.resolve(target.pos))), text)
        view.focus()
        return true
      },
      handleDOMEvents: {
        // Bold, italic and so on, from shortcuts or the mobile text menu.
        beforeinput: (_, event) => {
          if (!event.inputType.startsWith('format')) return false
          event.preventDefault()
          return true
        },
      },
    })
  }

  // closeHistory makes the change its own undo step, apart from any typing.
  private insert(tr: Transaction, text: string | undefined) {
    if (text) this.view.dispatch(closeHistory(tr.replaceSelection(toSlice(text)).scrollIntoView()))
  }

  // Replaces everything. Like any other edit, it can be undone.
  setText(text: string) {
    const { tr } = this.view.state
    tr.replaceWith(0, tr.doc.content.size, toLines(text))
    this.view.dispatch(closeHistory(tr.setSelection(Selection.atEnd(tr.doc))))
  }

  // Starts over with other text and an empty undo history.
  load(text: string) {
    const { plugins } = this.view.state
    const doc = schema.node('doc', null, toLines(text))
    this.view.updateState(EditorState.create({ doc, plugins, selection: Selection.atEnd(doc) }))
    this.onreview(suggestions.getState(this.view.state)!)
    this.onchange(toText(doc))
  }

  // Shows suggestions for a text that may have changed since. Returns how many still fit.
  suggest(found: TextSuggestion[]) {
    const { state } = this.view
    const review = place(toText(state.doc), found)
    this.view.dispatch(state.tr.setMeta(suggestions, review))
    return review.list.length
  }

  acceptSuggestion() {
    const { state } = this.view
    this.view.dispatch(closeHistory(accept(state)))
    this.undoable = { doc: this.view.state.doc, review: suggestions.getState(state)! }
  }

  rejectSuggestion() {
    this.view.dispatch(reject(this.view.state))
  }

  // Takes back the last accepted suggestion and offers it again. False if the
  // text has changed since.
  undoSuggestion() {
    const last = this.undoable
    if (last?.doc !== this.view.state.doc) return false
    undo(this.view.state, this.view.dispatch)
    this.undoable = null
    // The ones rejected since then come back too.
    this.view.dispatch(this.view.state.tr.setMeta(suggestions, last.review))
    return true
  }

  clearSuggestions() {
    this.view.dispatch(this.view.state.tr.setMeta(suggestions, { list: [], current: 0 }))
  }

  // Where the current suggestion's sentence ends on the screen.
  get suggestionBottom() {
    const suggestion = current(suggestions.getState(this.view.state)!)
    return suggestion ? this.view.coordsAtPos(suggestion.to, -1).bottom : null
  }

  highlight(segments: Segment[]) {
    const { tr, doc } = this.view.state
    this.view.dispatch(tr.setMeta(highlightKey, toDecorations(doc, segments)))
  }

  focus() {
    this.view.focus()
  }

  destroy() {
    this.view.destroy()
  }
}
