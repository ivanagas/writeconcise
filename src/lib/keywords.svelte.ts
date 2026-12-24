import { FILLER_WORDS } from './analysis'

const STORAGE_KEY = 'keywordList'

const EXAMPLE_WORDS = [
  'just', 'that', 'already', 'actual', 'think', 'pretty', 'really', 'great', 'got', 'around',
  'very', 'thing', 'much', 'fortunate', 'nice', 'will', 'being', 'has', 'been', 'own', 'more',
  'have', 'a little', 'in order', 'a number of', 'who are', 'who is', 'definitely', 'important',
  'able', 'look to', 'in the future', 'would', 'could', 'without any', 'i believe', 'it seems',
]

// The words and phrases to highlight, remembered across visits.
export class Keywords {
  list = $state.raw<string[]>([])
  private cleared = $state.raw<string[]>([])

  constructor() {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) this.list = stored.split(',')
  }

  get canUndo() {
    return this.cleared.length > 0 && this.list.length === 0
  }

  private save(list: string[]) {
    this.list = list
    localStorage.setItem(STORAGE_KEY, list.join(','))
  }

  // Adds to the front. "a, b" adds each one.
  add(entry: string) {
    if (entry.includes(', ')) {
      this.save([...entry.split(', '), ...this.list])
      return
    }
    const word = entry.toLowerCase()
    this.save(this.list.includes(word) ? this.list : [word, ...this.list])
  }

  has(word: string) {
    return this.list.includes(word)
  }

  remove(index: number) {
    this.save(this.list.filter((_, i) => i !== index))
  }

  addAll(words: string[]) {
    this.save([...this.list, ...words.filter(word => !this.has(word))])
  }

  replaceAll(words: string[]) {
    this.save(words)
  }

  addFiller() {
    this.addAll(FILLER_WORDS)
  }

  addExamples() {
    this.addAll(EXAMPLE_WORDS)
  }

  clear() {
    this.cleared = this.list
    this.save([])
  }

  undoClear() {
    this.save(this.cleared)
    this.cleared = []
  }
}
