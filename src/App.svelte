<script lang="ts">
  import About from './components/About.svelte'
  import Checks from './components/Checks.svelte'
  import Editor from './components/Editor.svelte'
  import Highlight from './components/Highlight.svelte'
  import UncommonWords from './components/UncommonWords.svelte'
  import WordCount from './components/WordCount.svelte'
  import { analyze, EXAMPLE_TEXT, segments } from './lib/analysis'
  import { CheckSettings } from './lib/checks.svelte'
  import { Keywords } from './lib/keywords.svelte'
  import { pressable } from './lib/pressable'

  const keywords = new Keywords()
  const checks = new CheckSettings()

  let editor: Editor
  let text = $state('')
  let wordLimit = $state(Math.max(0, parseInt(localStorage.getItem('wordTarget') ?? '', 10) || 0))
  let showAbout = $state(false)

  const empty = $derived(text.trim() === '')
  const analysis = $derived(analyze(text, { keywords: keywords.list, checks: checks.on, wordLimit }))
  const highlighted = $derived(segments(analysis.ranges))

  function tryExample() {
    if (empty) editor.setText(EXAMPLE_TEXT)
    keywords.addExamples()
  }

  // Highlight hands over text that was really someone's writing.
  function moveToEditor(writing: string, mode: 'replace' | 'append') {
    const current = text.trim()
    editor.setText(mode === 'append' && current ? `${current}\n\n${writing}` : writing)
  }

  function onbeforeunload(event: BeforeUnloadEvent) {
    if (!empty) event.preventDefault()
  }
</script>

<svelte:window {onbeforeunload} />

<div class="container">
  <div class="pt-4 pb-3 ps-4">
    <h3>Write Concise</h3>
    <h5 class="text-info"><span class="text-link" {...pressable(() => (showAbout = true))}>About</span></h5>
  </div>
  <div class="row justify-content-between">
    <div class="col-md-8 col-lg-7 mb-5">
      <div class="editor-actions pb-2 ps-4">
        {#if empty}
          <span class="text-info text-link try-example" {...pressable(tryExample)}>Try an example</span>
        {:else}
          <span class="text-info text-link clear-text" {...pressable(() => editor.setText(''))}>Clear text</span>
        {/if}
      </div>
      <Editor bind:this={editor} bind:text segments={highlighted} />
    </div>
    <div class="col-md-4 col-lg-3 ps-5 pt-4 pe-5 ps-md-0 pt-md-0">
      <Highlight {keywords} editorEmpty={empty} onTryIt={tryExample} onMoveToEditor={moveToEditor} />
      <UncommonWords {text} {keywords} />
      <WordCount {text} highlighted={analysis.counts.keywords} bind:limit={wordLimit} />
      <Checks settings={checks} counts={analysis.counts} />
    </div>
  </div>
  <div class="row"><br /><br /></div>
</div>

{#if showAbout}
  <About onclose={() => (showAbout = false)} />
{/if}

<style>
  .text-link:hover {
    cursor: pointer;
    text-decoration: underline;
  }

  .editor-actions {
    font-size: 16px;
    min-height: 24px;
  }
</style>
