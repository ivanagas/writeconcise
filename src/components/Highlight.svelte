<script lang="ts">
  import type { Snippet } from 'svelte'
  import { keywordEventProperties, looksLikeWriting } from '../lib/analysis'
  import { track } from '../lib/analytics'
  import type { Keywords } from '../lib/keywords.svelte'
  import { pressable } from '../lib/pressable'
  import Section from './Section.svelte'

  interface Props {
    keywords: Keywords
    editorEmpty: boolean
    onTryIt: () => void
    onMoveToEditor: (text: string, mode: 'replace' | 'append') => void
    children?: Snippet
  }

  let { keywords, editorEmpty, onTryIt, onMoveToEditor, children }: Props = $props()

  let value = $state('')
  let warning = $state('')
  let pendingText = $state('')
  let moved = $state(false)

  function submit() {
    const entry = value.trim()
    if (!entry) return
    value = ''
    if (looksLikeWriting(entry)) {
      handleWriting(entry)
      return
    }
    if (entry.length > 20 && !entry.includes(', ') && !keywords.has(entry.toLowerCase())) {
      warning = "That's a long keyword to highlight. Did you mean to add it to the editor?"
    }
    keywords.add(entry)
    track('keyword added', keywordEventProperties(entry))
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ',') return
    event.preventDefault()
    submit()
  }

  function onpaste(event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text/plain') ?? ''
    if (!looksLikeWriting(text)) return
    event.preventDefault()
    handleWriting(text.trim())
  }

  // Text that was really someone's writing: put it straight into an empty
  // editor, otherwise ask before touching what's there.
  function handleWriting(text: string) {
    warning = ''
    if (editorEmpty) {
      onMoveToEditor(text, 'replace')
      moved = true
      track('text moved to editor', { mode: 'auto', length: text.length })
    } else {
      pendingText = text
      moved = false
    }
  }

  function sendToEditor(mode: 'replace' | 'append') {
    onMoveToEditor(pendingText, mode)
    track('text moved to editor', { mode, length: pendingText.length })
    pendingText = ''
  }

  function addFillerWords() {
    keywords.addFiller()
    track('filler words added')
  }
</script>

<Section id="highlight" title="Highlight" open>
  <div class="row">
    <h5 class="hightlight-btn">
      <span class="text-info" {...pressable(onTryIt)}>Try It</span>&nbsp;
      <span class="text-info filler-preset" {...pressable(addFillerWords)}>+ Filler words</span>&nbsp;
      {#if keywords.list.length}
        <span class="text-danger" {...pressable(() => keywords.clear())}>Clear</span>
      {:else if keywords.canUndo}
        <span class="text-info" {...pressable(() => keywords.undoClear())}>Undo</span>
      {/if}
    </h5>
  </div>
  <div class="mb-3">
    <div class="row">
      <input
        type="text"
        placeholder="Enter a word or phrase"
        class="keyword-input__text p-2"
        bind:value
        {onkeydown}
        {onpaste}
        onblur={submit}
      />
    </div>
    {#if moved}
      <div class="row mt-3">
        <div class="alert alert-info alert-dismissible w-100 mb-2 me-4 moved-notice" role="alert">
          Moved your text into the editor. Highlight is for words and phrases to find, like "very" or "I think".
          <button type="button" class="btn-close" aria-label="Close" onclick={() => (moved = false)}></button>
        </div>
      </div>
    {/if}
    {#if pendingText}
      <div class="row mt-3">
        <div class="alert alert-warning w-100 mb-2 me-4 writing-prompt" role="alert">
          That looks like your writing, not a word to highlight. Check it in the editor?
          <div class="mt-2">
            <button type="button" class="btn btn-sm btn-info me-2" onclick={() => sendToEditor('replace')}>Replace editor text</button><button type="button" class="btn btn-sm btn-outline-secondary me-2" onclick={() => sendToEditor('append')}>Add to the end</button><button type="button" class="btn btn-sm btn-link" onclick={() => (pendingText = '')}>Cancel</button>
          </div>
        </div>
      </div>
    {/if}
    {#if warning}
      <div class="row mt-3">
        <div class="alert alert-danger alert-dismissible w-100 mb-2 me-4" role="alert">
          {warning}
          <button type="button" class="btn-close" aria-label="Close" onclick={() => (warning = '')}></button>
        </div>
      </div>
    {/if}
    <div class="row">
      <!-- Keyed by index: "good, good" can add the same keyword twice. -->
      {#each keywords.list as keyword, index (index)}
        <div class="keyword-input__keyword chip float-start me-2 mb-1 rounded ph-no-capture">
          <span {...pressable(() => keywords.remove(index))} aria-label="Remove {keyword}">x</span>
          {keyword}
        </div>
      {/each}
    </div>
  </div>
  {@render children?.()}
</Section>

<style>
  .keyword-input__keyword > span {
    cursor: pointer;
  }

  .keyword-input__text {
    border: 2px solid var(--bs-info);
    border-radius: 5px;
    outline: none;
    font-family: 'Helvetica', sans-serif;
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
