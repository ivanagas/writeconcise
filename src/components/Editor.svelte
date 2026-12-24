<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { countWords, type Segment } from '../lib/analysis'
  import { track } from '../lib/analytics'
  import type { TextSuggestion } from '../lib/api'
  import { TextEditor } from '../lib/editor'
  import { current, type Review } from '../lib/suggestions'
  import SuggestionCard from './SuggestionCard.svelte'

  interface Props {
    segments: Segment[]
    onchange: (text: string) => void
  }

  let { segments, onchange }: Props = $props()

  let element: HTMLElement
  let frame: HTMLElement
  let editor = $state.raw<TextEditor>()
  let card = $state<SuggestionCard>()

  let review = $state.raw<Review>({ list: [], current: 0 })
  // True after the last suggestion, while the card says so.
  let finished = $state(false)
  let wordsCut = $state(0)
  // The words the last accepted suggestion cut, while it can still be undone.
  let lastCut = $state(0)
  let cardTop = $state(0)
  const suggestion = $derived(current(review) ?? null)

  onMount(() => {
    editor = new TextEditor(element, {
      id: 'good-input',
      className: 'editor',
      placeholder: 'Paste or write your text here, then use Highlight to find words to cut.',
      onchange: value => {
        finished = false
        lastCut = 0
        onchange(value)
      },
      onreview: value => {
        review = value
        placeCard()
      },
    })
    editor.focus()
    // Wrapping changes with the width, and moves the sentence.
    const resizes = new ResizeObserver(placeCard)
    resizes.observe(frame)
    return () => {
      resizes.disconnect()
      editor?.destroy()
    }
  })

  $effect(() => editor?.highlight(segments))

  function placeCard() {
    const bottom = editor?.suggestionBottom
    if (bottom != null) cardTop = bottom - frame.getBoundingClientRect().top + 6
  }

  async function showCard() {
    await tick()
    card?.focus()
    frame.querySelector('.suggestion-card')?.scrollIntoView({ block: 'nearest' })
  }

  // Shows suggested cuts to accept or reject. Returns how many still fit the text.
  export function suggest(found: TextSuggestion[]) {
    finished = false
    wordsCut = lastCut = 0
    // Someone who is still writing keeps the cursor.
    const writing = element.contains(document.activeElement)
    const shown = editor?.suggest(found) ?? 0
    if (shown && !writing) void showCard()
    return shown
  }

  function accept() {
    if (!editor || !suggestion) return
    const cut = countWords(suggestion.original) - countWords(suggestion.replacement)
    const properties = { words_cut: cut, whole_sentence: !suggestion.replacement }
    editor.acceptSuggestion()
    wordsCut += cut
    lastCut = cut
    finished = !review.list.length
    track('ai suggestion accepted', properties)
    void showCard()
  }

  function reject() {
    if (!editor || !suggestion) return
    const properties = {
      words_cut: countWords(suggestion.original) - countWords(suggestion.replacement),
      whole_sentence: !suggestion.replacement,
    }
    editor.rejectSuggestion()
    finished = !review.list.length
    track('ai suggestion rejected', properties)
    void showCard()
  }

  function undoLast() {
    const cut = lastCut
    if (!editor?.undoSuggestion()) return
    wordsCut -= cut
    track('ai suggestion undone')
    void showCard()
  }

  function close() {
    if (review.list.length) track('ai suggestions closed', { remaining: review.list.length })
    editor?.clearSuggestions()
    finished = false
    // On a phone this would bring up the keyboard.
    if (matchMedia('(pointer: fine)').matches) editor?.focus()
  }

  export function setText(value: string) {
    editor?.setText(value)
  }

  // Opens another article: unlike setText, undo doesn't go back past it.
  export function load(value: string) {
    editor?.load(value)
  }
</script>

<div class="frame" bind:this={frame}>
  <div bind:this={element}></div>
  {#if suggestion || finished}
    <div class="card-place" style:top="{cardTop}px">
      <SuggestionCard
        bind:this={card}
        {suggestion}
        remaining={review.list.length}
        cut={wordsCut}
        canUndo={lastCut > 0}
        onaccept={accept}
        onreject={reject}
        onundo={undoLast}
        onclose={close}
      />
    </div>
  {/if}
</div>

<style>
  .frame {
    position: relative;
    display: flex;
    min-height: 200px;
    height: 100%;
    background: white;
  }

  .card-place {
    position: absolute;
    left: 0;
    right: 0;
  }

  .frame > :global(.editor) {
    position: relative;
    flex: 1;
    min-width: 0;
    padding: 0 23px;
    outline: none;
    font-family: 'Helvetica', sans-serif;
    font-size: 20px;
    line-height: 1.3;
    white-space: pre-wrap;
    overflow-wrap: break-word;
    font-variant-ligatures: none;
  }

  .frame > :global(.editor[data-empty]::before) {
    content: attr(placeholder);
    position: absolute;
    inset: 0 0 auto 23px;
    color: gray;
    pointer-events: none;
  }
</style>
