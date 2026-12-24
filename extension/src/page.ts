// Runs in the page while the panel is open on it, and hands the panel the text.
import { watchDoc } from './doc'
import { watchFields } from './fields'
import type { ToPage } from './messages'

const scope = globalThis as { writeConcise?: boolean }

if (!scope.writeConcise) {
  scope.writeConcise = true
  chrome.runtime.onConnect.addListener(port => {
    const watch = location.host === 'docs.google.com' ? watchDoc : watchFields
    const watcher = watch(message => port.postMessage(message))
    port.onMessage.addListener((message: ToPage) => {
      if (message.type === 'refresh') watcher.refresh?.()
      else watcher.highlight?.(message.ranges, message.version)
    })
    port.onDisconnect.addListener(watcher.stop)
  })
}
