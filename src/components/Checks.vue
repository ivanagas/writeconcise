<template>
  <div>
    <div class="row">
      <h4 role="button" :aria-expanded="open" @click="open = !open" class="checks">
        More Checks
      </h4>
    </div>
    <div v-show="open" id="checks">
      <div v-for="check in checkList" :key="check.key" class="row">
        <div class="form-check form-switch">
          <input
            type="checkbox"
            class="form-check-input"
            :id="check.id"
            v-model="$data[check.key]"
            @change="flip(check)"
          >
          <label class="form-check-label" :for="check.id" :title="check.hint">
            <h5>
              <span :class="check.swatch">{{ check.label }}</span>
              <span class="text-secondary check-count ms-1" :data-check="check.name">({{ counts[check.name] || 0 }})</span>
            </h5>
          </label>
        </div>
      </div>
      <div class="row">
        <p class="text-secondary checks-hint ps-0">
          Long sentences are over {{ longLimit }} words. Repeats are the same word used again within {{ repeatWindow }} words.
        </p>
      </div>
    </div>
  </div>
</template>

<script>
import { LONG_SENTENCE_WORDS, REPEAT_WINDOW_WORDS } from './analysis.js'

const CHECKS = [
  { key: 'highlightLongSentences', id: 'longSentencesSwitch', name: 'longSentences', label: 'Long sentences', swatch: 'wc-long', hint: 'Sentences over 25 words' },
  { key: 'highlightPassive', id: 'passiveSwitch', name: 'passive', label: 'Passive voice', swatch: 'wc-passive', hint: 'Likely passive constructions, like "was written"' },
  { key: 'highlightRepeated', id: 'repeatedSwitch', name: 'repeated', label: 'Repeated words', swatch: 'wc-repeat', hint: 'The same word used again nearby' },
  { key: 'highlightLyWords', id: 'lyWordsSwitch', name: 'lyWords', label: '"-ly" Words', swatch: '', hint: 'Adverbs ending in -ly' },
  { key: 'highlightContractions', id: 'contractionSwitch', name: 'contractions', label: 'Contractions', swatch: '', hint: "Words like can't and it's" }
]

export default {
  props: {
    counts: { type: Object, default: () => ({}) }
  },
  emits: ['checkContent'],
  data () {
    const data = { open: false, checkList: CHECKS, longLimit: LONG_SENTENCE_WORDS, repeatWindow: REPEAT_WINDOW_WORDS }
    for (const check of CHECKS) data[check.key] = false
    return data
  },
  created() {
    // Set settings based on local storage values (converted from strings)
    for (const check of CHECKS) {
      this[check.key] = window.localStorage.getItem(check.key) === 'true'
    }
  },
  methods: {
    flip(check) {
      this.$emit('checkContent');
      window.localStorage.setItem(check.key, this[check.key]);
      if (!window.location.href.includes('localhost:8080')) {
        this.$posthog.capture('check toggled', { check: check.name, on: this[check.key] })
      }
    }
  }
}
</script>

<style>
  .checks:hover {
    text-decoration: underline;
  }
  .form-check-input:checked {
    border-color: #ffc107 !important;
    background-color: #ffc107 !important;
  }
  .check-count {
    font-size: 16px;
  }
  .checks-hint {
    font-size: 14px;
    max-width: 300px;
  }
</style>
