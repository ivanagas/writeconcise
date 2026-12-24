<script lang="ts">
  import { onMount } from 'svelte'
  import type { Segment } from '../lib/analysis'
  import { TextEditor } from '../lib/editor'

  interface Props {
    text: string
    segments: Segment[]
  }

  let { text = $bindable(), segments }: Props = $props()

  let element: HTMLElement
  let editor = $state.raw<TextEditor>()

  onMount(() => {
    editor = new TextEditor(element, {
      id: 'good-input',
      className: 'editor',
      placeholder: 'Paste or write your text here, then use Highlight to find words to cut.',
      onchange: value => (text = value),
    })
    editor.focus()
    return () => editor?.destroy()
  })

  $effect(() => editor?.highlight(segments))

  export function setText(value: string) {
    editor?.setText(value)
  }
</script>

<div class="frame">
  <div bind:this={element}></div>
</div>

<style>
  .frame {
    display: flex;
    min-height: 200px;
    height: 100%;
    background: white;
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
