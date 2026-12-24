// The signed-in person's articles, and saving the open one as they write.
import { EXAMPLE_TEXT } from './analysis'
import { api, ApiError, type ArticleSummary } from './api'
import type { Draft } from './export'

const SAVE_DELAY = 800
const MAX_RETRY_DELAY = 30_000
const LOADED_AT_ONCE = 5

// The article open in this tab, so a reload comes back to it. Set but empty
// means a session that has started without an article yet.
const SESSION_KEY = 'openArticle'

export type SaveStatus = 'none' | 'saving' | 'saved' | 'retrying' | 'too long'

export class Articles {
  list = $state.raw<ArticleSummary[]>([])
  status = $state<SaveStatus>('none')
  notice = $state('')
  // The saved article in the editor; null for one that isn't saved yet.
  open = $state.raw<{ id: string; revision: number } | null>(null)

  private userId: string | null = null
  private text = ''
  private savedText = ''
  // A save whose answer never came. It may have worked, so it goes again as it
  // was before anything newer.
  private unanswered: { id: string; body: string; revision: number | null } | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private failures = 0
  private running: Promise<boolean> | null = null

  // show puts text in the editor. onexpired is called when the sign-in has run out.
  constructor(private show: (text: string) => void, private onexpired: () => void) {}

  // Emptying the editor doesn't empty the saved article: deleting is explicit.
  get dirty() {
    if (!this.text.trim() || this.text === this.savedText) return false
    return this.open !== null || this.text !== EXAMPLE_TEXT
  }

  static get lastOpen() {
    return sessionStorage.getItem(SESSION_KEY)
  }

  start(userId: string, list: ArticleSummary[]) {
    // Signing back in as the same person carries on with the same article.
    if (this.userId !== userId) this.setOpen(null)
    this.userId = userId
    this.list = list
    if (this.dirty) void this.flush()
  }

  stop() {
    this.userId = null
    this.list = []
    this.setOpen(null)
    this.status = 'none'
    this.notice = ''
    this.load('')
  }

  // Called with the editor's text on every change.
  edit(text: string) {
    if (text === this.text) return
    this.text = text
    if (!this.userId || !this.dirty) return
    clearTimeout(this.timer)
    if (this.status !== 'retrying') this.status = 'saving'
    this.timer = setTimeout(() => void this.flush(), SAVE_DELAY)
  }

  // Saves until nothing is left to save. False if that didn't work.
  async flush(): Promise<boolean> {
    clearTimeout(this.timer)
    while (this.userId && (this.dirty || this.running)) {
      this.running ??= this.save().finally(() => (this.running = null))
      if (!(await this.running)) return false
    }
    return !this.dirty
  }

  private async save(): Promise<boolean> {
    const attempt = this.unanswered ?? {
      id: this.open?.id ?? crypto.randomUUID(),
      body: this.text,
      revision: this.open?.revision ?? null,
    }
    this.unanswered = attempt
    if (this.status !== 'retrying') this.status = 'saving'
    try {
      const saved = await api.saveArticle(attempt.id, attempt.body, attempt.revision)
      this.unanswered = null
      this.failures = 0
      this.savedText = attempt.body
      this.setOpen(saved)
      this.list = [saved, ...this.list.filter(({ id }) => id !== saved.id)]
      this.status = 'saved'
      return true
    } catch (error) {
      return this.saveFailed(error instanceof ApiError ? error.status : 0)
    }
  }

  private saveFailed(status: number) {
    if (status === 409) {
      // Changed or deleted in another tab. Keep both: this text becomes a new article.
      this.unanswered = null
      this.setOpen(null)
      this.notice = 'This article was changed or deleted somewhere else, so your version was saved as a new article.'
      return true
    }
    if (status === 400) {
      this.unanswered = null
      this.status = 'too long'
      return false
    }
    if (status === 401) {
      this.unanswered = null
      this.status = 'none'
      this.onexpired()
      return false
    }
    this.status = 'retrying'
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush(), Math.min(MAX_RETRY_DELAY, 2000 * 2 ** this.failures++))
    return false
  }

  private setOpen(article: { id: string; revision: number } | null) {
    this.open = article && { id: article.id, revision: article.revision }
    sessionStorage.setItem(SESSION_KEY, article?.id ?? '')
  }

  private load(text: string) {
    this.text = this.savedText = text
    this.show(text)
  }

  // Leaves the open article for an empty one. False if it couldn't be saved first.
  async startNew(): Promise<boolean> {
    if (!(await this.flush())) return false
    this.setOpen(null)
    this.status = 'none'
    this.notice = ''
    this.load('')
    return true
  }

  async openArticle(id: string) {
    if (id === this.open?.id) return
    if (!(await this.flush())) return
    const article = await api.article(id)
    // They may have kept writing while it loaded.
    if (!(await this.flush())) return
    this.setOpen(article)
    this.status = 'saved'
    this.notice = ''
    this.load(article.body)
  }

  // Every article in full, including any saved in another tab.
  async everything(): Promise<Draft[]> {
    await this.flush()
    // Text that can't be saved, such as when it's too long, still belongs here.
    const drafts: Draft[] = this.dirty ? [{ body: this.text, updatedAt: Date.now() }] : []
    const { articles } = await api.library()
    for (let i = 0; i < articles.length; i += LOADED_AT_ONCE) {
      const loaded = await Promise.all(articles.slice(i, i + LOADED_AT_ONCE).map(({ id }) =>
        api.article(id).catch(error => {
          // Deleted in another tab since the list was loaded.
          if (error instanceof ApiError && error.status === 404) return null
          throw error
        })))
      drafts.push(...loaded.filter(article => article !== null))
    }
    return drafts
  }

  // Resolves to a function that brings the article back.
  async delete(id: string) {
    const isOpen = id === this.open?.id
    if (isOpen && !(await this.flush())) return
    const { body } = await api.deleteArticle(id)
    this.list = this.list.filter(article => article.id !== id)
    if (isOpen) {
      this.setOpen(null)
      this.status = 'none'
      this.load('')
    }
    return async () => {
      const article = await api.saveArticle(id, body, null)
      this.list = [article, ...this.list]
    }
  }
}
