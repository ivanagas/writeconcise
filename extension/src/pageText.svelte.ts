import type { Range } from '../../src/lib/analysis'
import type { FromPage, ToPage } from './messages'

export type Status = 'connecting' | 'no access' | 'no field' | 'unreadable' | 'reading'

// The text of the page in front, kept up to date as the person writes and moves
// between tabs.
export class PageText {
  status = $state<Status>('connecting')
  source = $state<'doc' | 'field'>('field')
  text = $state('')
  private version = $state(0)
  private port: chrome.runtime.Port | null = null
  private tabId: number | undefined
  private attempt = 0

  async start() {
    const { id: windowId } = await chrome.windows.getCurrent()
    chrome.tabs.onActivated.addListener(active => {
      if (active.windowId === windowId) void this.connect()
    })
    chrome.tabs.onUpdated.addListener((tabId, { status }) => {
      if (tabId === this.tabId && status === 'complete') void this.connect()
    })
    chrome.runtime.onMessage.addListener(message => {
      if (message.clicked === windowId) void this.connect()
    })
    await this.connect()
  }

  private async connect() {
    const attempt = ++this.attempt
    this.port?.disconnect()
    this.port = null
    this.status = 'connecting'
    this.text = ''
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (attempt !== this.attempt) return
    this.tabId = tab?.id
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab!.id! }, files: ['page.js'] })
    } catch {
      // Chrome only allows this on Google Docs, or after a click on the icon.
      if (attempt === this.attempt) this.status = 'no access'
      return
    }
    if (attempt !== this.attempt) return
    const port = chrome.tabs.connect(tab!.id!)
    this.port = port
    port.onMessage.addListener((message: FromPage) => {
      if (port === this.port) this.receive(message)
    })
    port.onDisconnect.addListener(() => {
      if (port !== this.port) return
      this.port = null
      this.status = 'connecting'
      this.text = ''
    })
  }

  private receive(message: FromPage) {
    if (message.type === 'text') {
      this.status = 'reading'
      this.source = message.source
      this.version = message.version
      this.text = message.text
    } else {
      this.status = message.type
      this.text = ''
    }
  }

  private post(message: ToPage) {
    this.port?.postMessage(message)
  }

  highlight(ranges: Range[]) {
    if (this.status === 'reading' && this.source === 'field') this.post({ type: 'highlight', ranges, version: this.version })
  }

  refresh() {
    this.post({ type: 'refresh' })
  }
}
