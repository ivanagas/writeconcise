<template>
  <div>
    <div class="pt-4 pb-3 ps-4">
      <h3>Write Concise</h3> 
      <h5 class="text-info"><span class="modal-btn" @click="showModal = true">About</span></h5>
    </div>
    <div class="row justify-content-between">
      <div class="col-md-8 col-lg-7 mb-5">
        <div class="editor-actions pb-2 ps-4">
          <span v-if="editorEmpty" class="text-info try-example" @click="tryExample">Try an example</span>
          <span v-else class="text-info clear-text" @click="clearText">Clear text</span>
        </div>
        <div class="hashtag-textarea">
          <div
            id="input-overlay"
            class="overlay"
            ></div>
          <div
            id="good-input"
            class="true-text"
            wrap="soft"
            contenteditable="true"
            spellcheck="false"
            placeholder="Paste or write your text here, then use Highlight to find words to cut."
            oninput="if(this.innerHTML.trim()==='<br>')this.innerHTML=''"
            autofocus="autofocus"
            ></div>
        </div>
      </div>
      <div class="col-md-4 col-lg-3 ps-5 pt-4 pe-5 ps-md-0 pt-md-0">
        <highlight
          ref="highlight"
          :editorEmpty="editorEmpty"
          @keywordChange="replaceContent"
          @tryIt="loadExample"
          @moveToEditor="moveToEditor"
        />
        <uncommon :wordArray="wordArray" />
        <word-count
          :text="editorText"
          :highlightedWordCount="highlightedWordCount"
          @targetChange="setWordLimit"
        />
        <checks ref="checks" :counts="checkCounts" @checkContent="replaceContent" />
      </div>
    </div>
    <div class="row"><br><br></div>
    <modal :show="showModal" @close="showModal = false" />
  </div>
</template>

<script>
import Uncommon from './Uncommon.vue';
import WordCount from './WordCount.vue';
import Highlight from './Highlight.vue';
import Modal from './Modal.vue';
import Checks from './Checks.vue';
import { analyze, render, EXAMPLE_TEXT } from './analysis.js';

export default {
  components: {
    Highlight,
    Uncommon,
    WordCount,
    Modal,
    Checks
  },
  data () {
    return {
      wordArray: [],
      editorText: '',
      editorEmpty: true,
      highlightedWordCount: 0,
      checkCounts: {},
      wordLimit: 0,
      showModal: false
    }
  },
  mounted() {
    const target = document.getElementById('good-input');
    const observer = new MutationObserver(this.onObserveElement);
    const config = { 
      childList: true, 
      characterData: true,
      characterDataOldValue: true,
      subtree: true
    };
    observer.observe(target, config);
    this.replaceContent()
    
    // Listen for pasted content
    const self = this;
    document.querySelector("div[contenteditable]").addEventListener("paste", function(e) {
      e.preventDefault();
      var text = e.clipboardData.getData("text/plain");
      // insertText, not insertHTML: pasted plain text that contains markup
      // must stay text, not become elements in the editor.
      document.execCommand("insertText", false, text);
      self.replaceContent()
    });
    
    window.onbeforeunload = function() {
      if (!self.editorEmpty) return "Leaving this page will reset it";
    };
  },
  methods: {
    onObserveElement(mutations) {
      mutations.forEach((mutation) => {
        const type = mutation.type
        switch(type) {
          // On change of any text input
          case 'characterData':
            this.replaceContent()
            break;
          
          // Line break is occured
          case 'childList':
            this.replaceContent()
            break;

          default:
            break;        
        }
      })
    },
    replaceContent() {
      const target = document.getElementById('good-input');

      // Trim doubled line breaks that contenteditable adds
      const text = target.innerText.replace(/^\n\n/gm, '\n')

      this.editorText = text
      this.editorEmpty = text.trim() === ''
      this.wordArray = text.split(' ')

      const checks = this.$refs.checks
      const { ranges, counts } = analyze(text, {
        keywords: this.$refs.highlight.keywordList,
        wordLimit: this.wordLimit,
        checks: {
          contractions: checks.highlightContractions,
          lyWords: checks.highlightLyWords,
          longSentences: checks.highlightLongSentences,
          passive: checks.highlightPassive,
          repeated: checks.highlightRepeated
        }
      })

      document.getElementById('input-overlay').innerHTML = render(text, ranges)
      this.highlightedWordCount = counts.keywords
      this.checkCounts = counts
    },
    setWordLimit(limit) {
      this.wordLimit = limit
      // Children are created before Base mounts; only redraw once it has.
      if (this.$refs.checks) this.replaceContent()
    },
    setEditorText(text) {
      const target = document.getElementById('good-input');
      target.innerText = text
      this.replaceContent()
    },
    tryExample() {
      this.$refs.highlight.exampleWords()
    },
    loadExample() {
      if (this.editorEmpty) this.setEditorText(EXAMPLE_TEXT)
    },
    // Highlight hands over text that was really someone's writing.
    // mode: 'replace' or 'append'.
    moveToEditor({ text, mode }) {
      const current = document.getElementById('good-input').innerText.trim()
      if (mode === 'append' && current) {
        this.setEditorText(current + '\n\n' + text)
      } else {
        this.setEditorText(text)
      }
    },
    clearText() {
      const target = document.getElementById('good-input');
      target.innerText = ''
      this.replaceContent()
    }
  }
}
</script>

<style scoped>
  .hashtag-textarea {
    position: relative;
    overflow: auto;
    background: white;
    min-height: 200px;
    height: 100%;
    width: 100%;
    font-family: "Helvetica", sans-serif;
    font-size: 20px;
    line-height: 1.3;
  }

  .true-text {
    border: 0;
    background: transparent;
    position: absolute;
    top: 0;
    color: transparent;
    caret-color: black;
    outline: none;
    padding: 0 23px;
    margin: 0px;
    height: 100%;
    width: 100%;
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }

  .overlay {
    -webkit-tap-highlight-color: transparent;
    padding: 0 23px;
    margin: 0px;
    height: 100%;
    width: 100%;
    white-space: pre-wrap;
    overflow-wrap: break-word; 
  }

  [contenteditable][placeholder]:empty:before {
    content: attr(placeholder);
    position: absolute; 
    color: gray;
    background-color: transparent;
  }

  .modal-btn:hover {
    cursor: pointer;
    text-decoration: underline;
  }

  .modal-btn:focus {
    outline: 0;
  }

  .clear-text:hover,
  .try-example:hover {
    cursor: pointer;
    text-decoration: underline;
  }

  .editor-actions {
    font-size: 16px;
    min-height: 24px;
  }
</style>

<style>
  /* Unscoped: these spans are injected into the overlay with innerHTML. */
  .wc-long {
    background-color: rgba(255, 193, 7, 0.18);
  }
  .wc-passive {
    color: #6f42c1;
    border-bottom: 2px dotted #6f42c1;
  }
  .wc-repeat {
    color: #fd7e14;
    border-bottom: 2px dashed #fd7e14;
  }
  /* After .wc-long so words over the limit stay red inside a long sentence. */
  .wc-over {
    background-color: rgba(220, 53, 69, 0.18);
  }
</style>
