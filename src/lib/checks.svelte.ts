import type { CheckName } from './analysis'

export const CHECKS: { name: CheckName; storageKey: string; id: string; label: string; swatch: string; hint: string }[] = [
  { name: 'longSentences', storageKey: 'highlightLongSentences', id: 'longSentencesSwitch', label: 'Long sentences', swatch: 'wc-long', hint: 'Sentences over 25 words' },
  { name: 'passive', storageKey: 'highlightPassive', id: 'passiveSwitch', label: 'Passive voice', swatch: 'wc-passive', hint: 'Likely passive constructions, like "was written"' },
  { name: 'repeated', storageKey: 'highlightRepeated', id: 'repeatedSwitch', label: 'Repeated words', swatch: 'wc-repeat', hint: 'The same word used again nearby' },
  { name: 'lyWords', storageKey: 'highlightLyWords', id: 'lyWordsSwitch', label: '"-ly" Words', swatch: '', hint: 'Adverbs ending in -ly' },
  { name: 'contractions', storageKey: 'highlightContractions', id: 'contractionSwitch', label: 'Contractions', swatch: '', hint: "Words like can't and it's" },
]

// Which checks are on, remembered across visits.
export class CheckSettings {
  on = $state({} as Record<CheckName, boolean>)

  constructor() {
    for (const { name, storageKey } of CHECKS) this.on[name] = localStorage.getItem(storageKey) === 'true'
  }

  get names() {
    return CHECKS.map(({ name }) => name).filter(name => this.on[name])
  }

  replaceAll(names: CheckName[]) {
    for (const { name } of CHECKS) this.on[name] = names.includes(name)
    this.save()
  }

  save() {
    for (const { name, storageKey } of CHECKS) localStorage.setItem(storageKey, String(this.on[name]))
  }
}
