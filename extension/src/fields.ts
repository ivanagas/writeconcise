// Text boxes on ordinary pages. In rich text boxes the highlights are drawn in
// place with the browser's own highlight feature, which leaves the page's
// content alone. Plain ones (textarea) can't be drawn on, so the panel shows them.
import type { Kind, Range as TextRange } from '../../src/lib/analysis'
import type { Send, Watcher } from './messages'

// Later ones win where they overlap. The colours match src/app.css and Bootstrap.
const STYLES: [Kind, string][] = [
  ['long', 'background-color: rgba(255, 193, 7, 0.18)'],
  ['over', 'background-color: rgba(220, 53, 69, 0.18)'],
  ['repeat', 'color: #fd7e14; text-decoration: underline 2px dashed #fd7e14'],
  ['passive', 'color: #6f42c1; text-decoration: underline 2px dotted #6f42c1'],
  ['ly', 'color: #ffc107; text-decoration: underline 1px solid #ffc107'],
  ['contraction', 'color: #ffc107; text-decoration: underline 1px solid #ffc107'],
  ['keyword', 'color: #dc3545; text-decoration: underline 1px solid #dc3545'],
]
const name = (kind: Kind) => `write-concise-${kind}`

const SETTLE = 200
const CHECK = 1000

interface Piece {
  node: Text
  start: number
}

// The text as it reads on the page, and where each piece of it is.
export function readRichText(root: HTMLElement) {
  const pieces: Piece[] = []
  let text = ''
  const endLine = () => {
    if (text && !text.endsWith('\n')) text += '\n'
  }

  function walk(element: Element) {
    const { display, visibility, whiteSpace } = getComputedStyle(element)
    if (display === 'none' || visibility === 'hidden') return
    const block = !display.startsWith('inline') && display !== 'contents'
    if (block) endLine()
    for (const child of element.childNodes) {
      if (child instanceof Text) {
        // Line breaks in the page's source are only spaces, unless it says otherwise.
        const data = whiteSpace.startsWith('pre') ? child.data : child.data.replace(/[\n\t]/g, ' ')
        if (!data) continue
        pieces.push({ node: child, start: text.length })
        text += data
      } else if (child instanceof HTMLBRElement) {
        text += '\n'
      } else if (child instanceof HTMLElement) {
        walk(child)
      }
    }
    if (block) endLine()
  }

  walk(root)
  return { text: text.trimEnd(), pieces }
}

export function toDomRange(pieces: Piece[], { start, end }: TextRange) {
  const first = pieces.findLast(piece => piece.start <= start)
  const last = pieces.findLast(piece => piece.start < end)
  if (!first || !last) return null
  const range = new Range()
  range.setStart(first.node, Math.min(start - first.start, first.node.length))
  range.setEnd(last.node, Math.min(end - last.start, last.node.length))
  return range
}

type Field = HTMLTextAreaElement | HTMLElement

// Never <input>: that's where passwords and card numbers go.
function fieldAt(target: EventTarget | null | undefined): Field | null {
  if (target instanceof HTMLTextAreaElement) return target
  if (!(target instanceof HTMLElement) || !target.isContentEditable) return null
  let root = target
  while (root.parentElement?.isContentEditable) root = root.parentElement
  return root
}

function focusedField() {
  let active = document.activeElement
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement
  return fieldAt(active)
}

export function watchFields(send: Send): Watcher {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(STYLES.map(([kind, style]) => `::highlight(${name(kind)}) { ${style} }`).join('\n'))

  let field: Field | null = null
  let root: Document | ShadowRoot | null = null
  let pieces: Piece[] = []
  let ranges: TextRange[] = []
  let shown: string | null = null
  let version = 0
  let settling = 0

  function clearHighlights() {
    for (const [kind] of STYLES) CSS.highlights.delete(name(kind))
  }

  function draw() {
    clearHighlights()
    STYLES.forEach(([kind], priority) => {
      const found = ranges.filter(range => range.kind === kind).map(range => toDomRange(pieces, range)).filter(range => range !== null)
      if (!found.length) return
      const highlight = new Highlight(...found)
      highlight.priority = priority
      CSS.highlights.set(name(kind), highlight)
    })
  }

  function read() {
    if (!field) return
    let text: string
    if (field instanceof HTMLTextAreaElement) text = field.value
    else ({ text, pieces } = readRichText(field))
    if (text === shown) {
      // Same words, but the page may have put them in new elements.
      draw()
      return
    }
    shown = text
    ranges = []
    send({ type: 'text', source: 'field', text, version: ++version })
  }

  function readSoon() {
    clearTimeout(settling)
    settling = window.setTimeout(read, SETTLE)
  }

  const changes = new MutationObserver(readSoon)

  function leave() {
    changes.disconnect()
    clearTimeout(settling)
    clearHighlights()
    if (root) root.adoptedStyleSheets = root.adoptedStyleSheets.filter(other => other !== sheet)
    field = root = shown = null
    pieces = []
    ranges = []
  }

  function enter(next: Field | null) {
    if (!next || next === field) return
    leave()
    field = next
    root = next.getRootNode() as Document | ShadowRoot
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
    if (!(next instanceof HTMLTextAreaElement)) changes.observe(next, { childList: true, characterData: true, subtree: true })
    read()
  }

  const onfocusin = (event: FocusEvent) => enter(fieldAt(event.composedPath()[0]))
  const oninput = () => field instanceof HTMLTextAreaElement && readSoon()

  // Pages close text boxes, and empty them after sending, without saying so.
  const check = window.setInterval(() => {
    if (!field) return
    if (!field.isConnected) {
      leave()
      send({ type: 'no field' })
    } else if (field instanceof HTMLTextAreaElement && field.value !== shown) {
      readSoon()
    }
  }, CHECK)

  document.addEventListener('focusin', onfocusin, true)
  document.addEventListener('input', oninput, true)
  enter(focusedField())
  if (!field) send({ type: 'no field' })

  return {
    highlight(found, forVersion) {
      if (forVersion !== version || field instanceof HTMLTextAreaElement) return
      ranges = found
      draw()
    },
    stop() {
      leave()
      clearInterval(check)
      document.removeEventListener('focusin', onfocusin, true)
      document.removeEventListener('input', oninput, true)
    },
  }
}
