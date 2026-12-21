<template>
    <div>
      <div class="row">
        <h4 role="button" :aria-expanded="open" @click="open = !open" class="highlight">
          Highlight
        </h4>
      </div>
      <div v-show="open" id="highlight">
        <div class="row">
          <h5 class="hightlight-btn">
            <span class="text-info" @click="exampleWords">Try It</span>&nbsp;
            <span class="text-info filler-preset" @click="addFillerWords">+ Filler words</span>&nbsp;
            <span 
              v-show="keywordList.length"
              class="text-danger" 
              @click="clear"
            >
              Clear
            </span>
            <span 
              v-show="undoList.length && !keywordList.length"
              class="text-info" 
              @click="undo"
            >
              Undo
            </span>
          </h5>
        </div>
        <div class='mb-3'>
          <div class="row">
            <input 
              type='text' 
              placeholder="Enter a word or phrase" 
              class='keyword-input__text p-2' 
              @keydown.enter='addKeyword' 
              @keydown="$event.key === ',' && addKeyword($event)"
              @blur='addKeyword'
              @paste='onPaste'
            />
          </div>
          <div v-if="moved" class="row mt-3">
            <div class="alert alert-info alert-dismissible w-100 mb-2 me-4 moved-notice" role="alert">
              Moved your text into the editor. Highlight is for words and phrases to find, like "very" or "I think".
              <button type="button" class="btn-close" aria-label="Close" @click="moved = false"></button>
            </div>
          </div>
          <div v-if="pendingText" class="row mt-3">
            <div class="alert alert-warning w-100 mb-2 me-4 writing-prompt" role="alert">
              That looks like your writing, not a word to highlight. Check it in the editor?
              <div class="mt-2">
                <button type="button" class="btn btn-sm btn-info me-2" @click="sendToEditor('replace')">Replace editor text</button>
                <button type="button" class="btn btn-sm btn-outline-secondary me-2" @click="sendToEditor('append')">Add to the end</button>
                <button type="button" class="btn btn-sm btn-link" @click="pendingText = ''">Cancel</button>
              </div>
            </div>
          </div>
          <div v-if="warning" class="row mt-3">
            <div class="alert alert-danger alert-dismissible w-100 mb-2 me-4" role="alert">
              {{ warning }}
              <button type="button" class="btn-close" aria-label="Close" @click="clearWarning"></button>
            </div>
          </div>
          <div class="row">
            <div 
              v-for='(inputKeyword, index) in keywordList' 
              :key='inputKeyword' 
              class='keyword-input__keyword float-start me-2 mb-1 rounded'
            >
              <span @click='removeKeyword(index)'>x</span>
              {{ inputKeyword }}
            </div>
          </div>
        </div>
      </div>
    </div>
</template>

<script>
import EventBus from './eventbus.js'
import { looksLikeWriting, keywordEventProperties, FILLER_WORDS } from './analysis.js'

export default {
  props: ['editorEmpty'],
  emits: ['keywordChange', 'tryIt', 'moveToEditor'],
  data () {
    return {
      open: true,
      keywordList: [],
      warning: '',
      undoList: [],
      pendingText: '',
      moved: false
    }
  },
  created() {
    const storedKeywords = window.localStorage.getItem('keywordList');
    if (storedKeywords) {
      this.keywordList = storedKeywords.split(',');
    }
  },
  mounted() {
    EventBus.$on('highlight', this.addCleanKeyword);
  },
  beforeUnmount() {
    EventBus.$off('highlight', this.addCleanKeyword);
  },
  methods: {
    addKeyword (event) {
      event.preventDefault();
      const val = event.target.value.trim();
      if (looksLikeWriting(val)) {
        event.target.value = '';
        this.handleWriting(val);
        return;
      }
      if (val.length > 0) {
        if (val.includes(", ")) {
          const cleanVals = val.split(', ');
          this.keywordList = cleanVals.concat(this.keywordList)
        } else {
          if (!this.keywordList.includes(val.toLowerCase())) {
            this.keywordList.unshift(val.toLowerCase());
            if (val.length > 20) {
              this.warning = "That's a long keyword to highlight. Did you mean to add it to the editor?"
            }
          }
        }
        event.target.value = '';
        this.$emit('keywordChange');
        window.localStorage.setItem('keywordList', this.keywordList);
        this.track('keyword added', keywordEventProperties(val))
      }
    },
    addCleanKeyword(word) {
      if (!this.keywordList.includes(word)) {
        this.keywordList.unshift(word);
        this.$emit('keywordChange');
        window.localStorage.setItem('keywordList', this.keywordList);
      }
    },
    removeKeyword(index) {
      this.keywordList.splice(index, 1);
      this.$emit('keywordChange');
      window.localStorage.setItem('keywordList', this.keywordList);
    },
    clear() {
      this.undoList = this.keywordList;
      this.keywordList = [];
      this.$emit('keywordChange');
      window.localStorage.setItem('keywordList', this.keywordList);
    },
    track(event, properties) {
      if (!window.location.href.includes('localhost:8080')) {
        this.$posthog.capture(event, properties)
      }
    },
    onPaste(event) {
      const text = event.clipboardData.getData('text/plain');
      if (looksLikeWriting(text)) {
        event.preventDefault();
        this.handleWriting(text.trim());
      }
    },
    // Text that was really someone's writing: put it straight into an empty
    // editor, otherwise ask before touching what's there.
    handleWriting(text) {
      this.warning = '';
      if (this.editorEmpty) {
        this.$emit('moveToEditor', { text, mode: 'replace' });
        this.moved = true;
        this.track('text moved to editor', { mode: 'auto', length: text.length });
      } else {
        this.pendingText = text;
        this.moved = false;
      }
    },
    sendToEditor(mode) {
      this.$emit('moveToEditor', { text: this.pendingText, mode });
      this.track('text moved to editor', { mode, length: this.pendingText.length });
      this.pendingText = '';
    },
    addFillerWords() {
      this.addWords(FILLER_WORDS);
      this.track('filler words added', {});
    },
    addWords(words) {
      const toAdd = words.filter(word => !this.keywordList.includes(word));
      this.keywordList = this.keywordList.concat(toAdd);
      this.$emit('keywordChange');
      window.localStorage.setItem('keywordList', this.keywordList);
    },
    exampleWords() {
      this.$emit('tryIt');
      const exWords = ["just", "that", "already", "actual", "think", "pretty", "really", "great", "got", "around", "very", "thing", "much", "fortunate", "nice", "will", "being", "has", "been", "own", "more", "have", "a little", "in order", "a number of", "who are", "who is", "definitely", "important", "able", "look to", "in the future", "would", "could", "without any", "i believe", "it seems"];
      this.addWords(exWords);
    },
    clearWarning() {
      this.warning = ''
    },
    undo() {
      this.keywordList = this.undoList;
      this.undoList = [];
      this.$emit('keywordChange');
      window.localStorage.setItem('keywordList', this.keywordList);
    }
  }
}
</script>

<style scoped>
  .highlight:hover {
    text-decoration: underline;
  }

  .keyword-input__keyword {
    height: 100%;
    background-color: #eee;
    margin-top: 10px;
    font-family: "Helvetica", sans-serif;
    font-size: 20px;
    line-height: 1.3;
    padding: 0 5px;
  }
  .keyword-input__keyword > span {
    cursor: pointer;
  }
  .keyword-input__text {
    border: 2px solid #17a2b8;
    border-radius: 5px;
    outline: none;
    font-family: "Helvetica", sans-serif;
    font-size: 20px;
    line-height: 1.3;
    background: none;
  }

  .hightlight-btn {
    cursor: pointer;
  }
  .hightlight-btn > span:hover {
    text-decoration: underline;
  }
</style>
