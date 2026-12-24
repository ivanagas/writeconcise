<script lang="ts">
  import { countWords } from '../lib/analysis'
  import type { Suggestion } from '../lib/suggestions'

  interface Props {
    // Null once the last one has been dealt with.
    suggestion: Suggestion | null
    remaining: number
    // Words cut by the suggestions accepted so far.
    cut: number
    canUndo: boolean
    onaccept: () => void
    onreject: () => void
    onundo: () => void
    onclose: () => void
  }

  let { suggestion, remaining, cut, canUndo, onaccept, onreject, onundo, onclose }: Props = $props()

  let main = $state<HTMLButtonElement>()
  const saved = $derived(suggestion ? countWords(suggestion.original) - countWords(suggestion.replacement) : 0)
  const words = (count: number) => `${count} ${count === 1 ? 'word' : 'words'}`

  export function focus() {
    main?.focus()
  }

  // The usual shortcuts, for when the buttons have the focus and not the text.
  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') onclose()
    else if (canUndo && event.key.toLowerCase() === 'z' && (event.metaKey || event.ctrlKey) && !event.shiftKey) onundo()
    else return
    event.preventDefault()
  }
</script>

<!-- This shows people's writing, so PostHog must not see it. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="suggestion-card card shadow ph-no-capture" role="group" aria-label="Suggested cut" {onkeydown}>
  <div class="card-body p-3">
    <div aria-live="polite">
      {#if !suggestion}
        <p class="mb-2 finished">{cut ? `All done. You cut ${words(cut)}.` : 'All done. Nothing was changed.'}</p>
      {:else if suggestion.replacement}
        <p class="mb-2 replacement">{suggestion.replacement}</p>
      {:else}
        <p class="mb-2 fst-italic">Cut this sentence</p>
      {/if}
    </div>
    <div class="d-flex flex-wrap align-items-center gap-2">
      {#if suggestion}
        <button type="button" class="btn btn-info btn-sm" bind:this={main} onclick={onaccept}>Accept</button>
        <button type="button" class="btn btn-outline-secondary btn-sm" onclick={onreject}>Reject</button>
      {:else}
        <button type="button" class="btn btn-outline-secondary btn-sm" bind:this={main} onclick={onclose}>Close</button>
      {/if}
      {#if canUndo}
        <button type="button" class="btn btn-link btn-sm text-info px-1" onclick={onundo}>Undo last</button>
      {/if}
      {#if suggestion}
        <span class="text-secondary ms-auto details">{words(saved)} shorter · {remaining} left</span>
        <button type="button" class="btn-close" aria-label="Stop reviewing" onclick={onclose}></button>
      {/if}
    </div>
  </div>
</div>

<style>
  .suggestion-card {
    position: absolute;
    left: 15px;
    right: 15px;
    z-index: 10;
    /* Scrolling to the card leaves room for the sentence above it. */
    scroll-margin: 160px 0 20px;
  }

  .replacement {
    font-family: 'Helvetica', sans-serif;
    font-size: 18px;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .details {
    font-size: 14px;
  }

  .btn-close {
    font-size: 12px;
  }
</style>
