<script lang="ts">
  import type { Segment } from '../../src/lib/analysis'

  interface Props {
    text: string
    segments: Segment[]
  }

  let { text, segments }: Props = $props()

  const pieces = $derived.by(() => {
    const result: { text: string; className?: string }[] = []
    let from = 0
    for (const { start, end, className } of segments) {
      if (start > from) result.push({ text: text.slice(from, start) })
      result.push({ text: text.slice(start, end), className })
      from = end
    }
    result.push({ text: text.slice(from) })
    return result
  })
</script>

<!-- Focusable, so the keyboard can scroll it. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="text" role="region" aria-label="Your text" tabindex="0">{#each pieces as { text, className }, index (index)}{#if className}<span class={className}>{text}</span>{:else}{text}{/if}{/each}</div>

<style>
  .text {
    max-height: 45vh;
    overflow-y: auto;
    font-family: 'Helvetica', sans-serif;
    font-size: 18px;
    line-height: 1.3;
    white-space: pre-wrap;
    overflow-wrap: break-word;
    font-variant-ligatures: none;
  }
</style>
