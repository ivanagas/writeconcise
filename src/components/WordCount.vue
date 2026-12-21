<template>
  <div>
    <div class="row">
      <h4 role="button" :aria-expanded="open" @click="open = !open" class="word-count">Word Count</h4>
    </div>
      <div v-show="open" id="word-count">
        <div class="row">
          <h5>
            Total: <span class="text-info">{{wordCount}}</span>
          </h5>
        </div>
        <div class="row">
          <h5>
            Highlighted: <span class="text-info">{{highlightedWordCount}}</span>
          </h5>
        </div>
        <div class="row">
          <h5 class="d-flex align-items-center">
            <label for="wordTarget" class="target-label">Limit:</label>
            <input
              id="wordTarget"
              type="number"
              min="1"
              inputmode="numeric"
              placeholder="e.g. 500"
              class="target-input p-1 ms-2"
              :value="target || ''"
              @change="setTarget($event.target.value)"
            />
          </h5>
        </div>
        <div v-if="target" class="mb-3 target-status">
          <div class="progress mb-1" role="progressbar" :aria-valuenow="wordCount" aria-valuemin="0" :aria-valuemax="target">
            <div class="progress-bar" :class="overBy > 0 ? 'bg-danger' : 'bg-success'" :style="{ width: progress + '%' }"></div>
          </div>
          <h5 v-if="overBy > 0" class="text-danger target-message">{{ overBy }} over the limit</h5>
          <h5 v-else class="text-success target-message">{{ -overBy }} under the limit</h5>
        </div>
      </div>
  </div>
</template>

<script>
import { countWords } from './analysis.js'

export default {
  props: ['text', 'highlightedWordCount'],
  emits: ['targetChange'],
  data () {
    return {
      open: false,
      target: 0
    }
  },
  created() {
    const stored = parseInt(window.localStorage.getItem('wordTarget'), 10)
    if (stored > 0) {
      this.target = stored
      // Someone working to a limit wants to see it straight away.
      this.open = true
      this.$emit('targetChange', this.target)
    }
  },
  computed: {
    wordCount() {
      return countWords(this.text || '')
    },
    overBy() {
      return this.wordCount - this.target
    },
    progress() {
      return Math.min(100, Math.round((this.wordCount / this.target) * 100))
    }
  },
  methods: {
    setTarget(value) {
      const parsed = parseInt(value, 10)
      this.target = parsed > 0 ? parsed : 0
      this.$emit('targetChange', this.target)
      if (this.target) {
        window.localStorage.setItem('wordTarget', this.target)
      } else {
        window.localStorage.removeItem('wordTarget')
      }
      if (this.target && !window.location.href.includes('localhost:8080')) {
        this.$posthog.capture('word limit set', { limit: this.target })
      }
    }
  }
}
</script>

<style>
  .word-count:hover {
    text-decoration: underline;
  }
  .target-input {
    width: 110px;
    border: 2px solid #17a2b8;
    border-radius: 5px;
    outline: none;
    font-size: 18px;
  }
  .target-label {
    cursor: pointer;
  }
  /* Line up with the .row headings, which Bootstrap pulls left by half a gutter. */
  .target-status {
    margin-left: calc(-0.5 * var(--bs-gutter-x, 1.5rem));
  }
  .target-status .progress {
    height: 8px;
    max-width: 260px;
  }
</style>
