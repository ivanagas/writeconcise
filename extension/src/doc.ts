// Google Docs draws documents on a canvas, so there is no text in the page to
// read or highlight. This downloads the document as plain text, with the
// person's own access, the same way File > Download does.
import { cleanDocText } from './docText'
import type { Send, Watcher } from './messages'

// Docs saves shortly after the last key. The second look catches a slow save.
const AFTER_TYPING = [1500, 5000]
// For everything else: menus, suggestions, other people's edits.
const POLL = 15_000

export function watchDoc(send: Send): Watcher {
  const path = location.pathname.match(/^\/document\/(?:u\/\d+\/)?d\/[\w-]{20,}/)?.[0]
  let shown: string | null = null
  let version = 0
  let request = 0
  let timers: number[] = []

  async function read() {
    const current = ++request
    let text: string | null = null
    try {
      const response = path && await fetch(`${path}/export?format=txt`, { cache: 'no-store' })
      // Without access, Google answers with a sign-in or error page.
      if (response && response.ok && response.headers.get('content-type')?.startsWith('text/plain')) {
        text = cleanDocText(await response.text())
      }
    } catch {
      // Offline, or not allowed.
    }
    if (current !== request) return
    if (text === null) {
      // Keep what's there if it could be read a moment ago.
      if (shown === null) send({ type: 'unreadable' })
    } else if (text !== shown) {
      shown = text
      send({ type: 'text', source: 'doc', text, version: ++version })
    }
  }

  function onkeydown() {
    timers.forEach(clearTimeout)
    timers = AFTER_TYPING.map(delay => window.setTimeout(read, delay))
  }

  // Typing goes to a hidden frame. Only that a key was pressed matters here, not which.
  const targets = [document, document.querySelector<HTMLIFrameElement>('.docs-texteventtarget-iframe')?.contentDocument]
  for (const target of targets) target?.addEventListener('keydown', onkeydown, true)
  const poll = window.setInterval(() => !document.hidden && read(), POLL)
  void read()

  return {
    refresh() {
      shown = null
      void read()
    },
    stop() {
      request++
      timers.forEach(clearTimeout)
      clearInterval(poll)
      for (const target of targets) target?.removeEventListener('keydown', onkeydown, true)
    },
  }
}
