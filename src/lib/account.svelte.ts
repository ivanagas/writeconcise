// Who is signed in, and the highlight sets and defaults saved to their account.
import { api, ApiError, type Defaults, type HighlightSet, type Library, type User } from './api'

// Set while signed in, so that other visitors never call the server.
const SIGNED_IN_KEY = 'signedIn'
const RETRY_DELAY = 10_000

// False until the deployment has a database and a way to send email: see vite.config.ts.
export const accountsEnabled = __ACCOUNTS__

// False until the deployment also has a key for the AI.
export const aiEnabled = __AI__

export class Account {
  user = $state.raw<User | null>(null)
  sets = $state.raw<HighlightSet[]>([])
  defaults = $state.raw<Defaults | null>(null)
  suggestionsLeft = $state(0)
  message = $state('')

  // Someone who signed in on an earlier visit. Null if they no longer are.
  async restore(): Promise<Library | null> {
    if (!accountsEnabled || !localStorage.getItem(SIGNED_IN_KEY)) return null
    for (;;) {
      try {
        const library = await this.load()
        this.message = ''
        return library
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          this.expired()
          return null
        }
        this.message = "Can't reach your account, so nothing is being saved. Trying again…"
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY))
      }
    }
  }

  async load(): Promise<Library> {
    const library = await api.library()
    localStorage.setItem(SIGNED_IN_KEY, 'true')
    this.message = ''
    this.sets = library.sets
    this.defaults = library.defaults
    this.suggestionsLeft = library.suggestionsLeft
    this.user = library.user
    return library
  }

  expired() {
    this.clear()
    this.message = 'You were signed out. Sign in again to keep saving.'
  }

  async signOut() {
    await api.signOut()
    this.clear()
  }

  async delete() {
    await api.deleteAccount()
    // The server has already forgotten this sign-in. This only removes its cookie.
    await api.signOut().catch(() => {})
    this.clear()
  }

  private clear() {
    localStorage.removeItem(SIGNED_IN_KEY)
    this.user = null
    this.sets = []
    this.defaults = null
    this.message = ''
  }

  async saveSet(name: string, words: string[]) {
    const saved = await api.saveSet(name, words)
    this.sets = [...this.sets.filter(({ id }) => id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name))
  }

  // Resolves to a function that brings the set back.
  async deleteSet(set: HighlightSet) {
    await api.deleteSet(set.id)
    this.sets = this.sets.filter(({ id }) => id !== set.id)
    return () => this.saveSet(set.name, set.words)
  }

  async saveDefaults(defaults: Defaults) {
    await api.saveDefaults(defaults)
    this.defaults = defaults
  }

  async deleteDefaults() {
    await api.deleteDefaults()
    this.defaults = null
  }
}
