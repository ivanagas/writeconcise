<template>
  <div>
    <div class="row">
      <h4 role="button" :aria-expanded="open" @click="open = !open" class="underline">
        Uncommon Words
      </h4>
    </div>
    <div v-show="open" id="uncommon">
      <div class="row pb-3">
        <div 
          v-for="word in mostUncommon" 
          :key="word[0]"
          @click="addHighlight(word[0])" 
          class='uncommon-word underline float-start me-2 mb-1 rounded'
        >
          + {{ word[0] }} ({{word[1]}})
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import EventBus from './eventbus.js'
import commonWords from './commonWords.js'


export default {
  props: ['wordArray'],
  data () {
    return {
      open: true,
      uncommonWords: {},
      mostUncommon: []
    }
  },
  methods: {
    uncommonCount () {
      this.uncommonWords = {};
      this.wordArray.forEach(word => {
        const cleanedWord = this.cleanWord(word);

        if (cleanedWord.length < 3) {
          return;
        }

        if (!commonWords.includes(cleanedWord)) {
          if (cleanedWord in this.uncommonWords) {
            this.uncommonWords[cleanedWord] += 1;
            return;
          }
          this.uncommonWords[cleanedWord] = 1;
        }
      })
      this.sortMostUncommon();
    },
    cleanWord(string) {
      return string
        .replaceAll("&amp;", "")
        .replaceAll("&lt;", "")
        .replaceAll("&gt;", "")
        .replaceAll("&quot;", "")
        .replace(/[^\w'’-]/g, "")
        .toLowerCase()
    },
    sortMostUncommon () {
      this.mostUncommon = [];
      const sortable = [];
      for (const word in this.uncommonWords) {
        if (this.uncommonWords[word] > 2) {
          sortable.push([word, this.uncommonWords[word]]);
        }
      }
      sortable.sort(function(a, b) {
          return b[1] - a[1];
      });
      this.mostUncommon = sortable;
    },
    addHighlight (word) {
      EventBus.$emit('highlight', word);
      this.$posthog.capture('uncommon word added', { word: word })
    }
  },
  watch: {
    wordArray: function () {    
      this.uncommonCount()
    }
  }
}
</script>

<style scoped>
  .uncommon-word {
    height: 100%;
    background-color: #eee;
    margin-top: 10px;
    font-family: "Helvetica", sans-serif;
    font-size: 20px;
    line-height: 1.3;
    padding: 0 5px;
    cursor: pointer;
  }

  .underline:hover {
    text-decoration: underline;
  }
</style>
