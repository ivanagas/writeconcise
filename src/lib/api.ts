// Calls to the server, and what it stores for someone who is signed in.
import type { CheckName, FrequentWord } from './analysis'

export interface User {
  id: string
  email: string
}

export interface ArticleSummary {
  id: string
  title: string
  revision: number
  updatedAt: string
}

export interface HighlightSet {
  id: string
  name: string
  words: string[]
}

export interface Defaults {
  words: string[]
  checks: CheckName[]
  wordLimit: number | null
}

// The longest text to send for AI suggestions, in characters. About 5,000 words.
export const MAX_AI_TEXT = 30_000

// A shorter version of the sentence at start. Empty to cut it altogether.
export interface TextSuggestion {
  start: number
  original: string
  replacement: string
}

export interface Library {
  user: User
  articles: ArticleSummary[]
  sets: HighlightSet[]
  defaults: Defaults | null
  suggestionsLeft: number
}

// status is 0 when the server couldn't be reached.
export class ApiError extends Error {
  constructor(readonly status: number, readonly code = '') {
    super(`Request failed (${status} ${code})`)
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/${path}`, {
      method,
      ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
  } catch {
    throw new ApiError(0)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(response.status, data?.code)
  return data
}

export const api = {
  sendCode: (email: string) => request('POST', 'auth/email-otp/send-verification-otp', { email, type: 'sign-in' }),
  signIn: (email: string, otp: string) => request('POST', 'auth/sign-in/email-otp', { email, otp }),
  signOut: () => request('POST', 'auth/sign-out', {}),
  deleteAccount: () => request('DELETE', 'account'),
  library: () => request<Library>('GET', 'library'),
  frequentWords: () => request<FrequentWord[]>('GET', 'words'),
  article: (id: string) => request<ArticleSummary & { body: string }>('GET', `articles/${id}`),
  saveArticle: (id: string, body: string, revision: number | null) =>
    request<ArticleSummary>('PUT', `articles/${id}`, { body, revision }),
  deleteArticle: (id: string) => request<{ body: string }>('DELETE', `articles/${id}`),
  saveSet: (name: string, words: string[]) => request<HighlightSet>('PUT', 'sets', { name, words }),
  deleteSet: (id: string) => request('DELETE', `sets/${id}`),
  saveDefaults: (defaults: Defaults) => request('PUT', 'defaults', defaults),
  suggestCuts: (text: string) => request<{ suggestions: TextSuggestion[]; left: number }>('POST', 'suggestions', { text }),
  deleteDefaults: () => request('DELETE', 'defaults'),
}
