<script lang="ts">
  import { uncommonWords } from '../lib/analysis'
  import { track } from '../lib/analytics'
  import type { Keywords } from '../lib/keywords.svelte'
  import { pressable } from '../lib/pressable'
  import Section from './Section.svelte'

  interface Props {
    text: string
    keywords: Keywords
  }

  let { text, keywords }: Props = $props()

  const words = $derived(uncommonWords(text))

  function highlight(word: string) {
    keywords.add(word)
    track('uncommon word added', { word })
  }
</script>

<Section id="uncommon" title="Uncommon Words" open>
  <div class="row pb-3">
    {#each words as [word, count] (word)}
      <div class="uncommon-word chip float-start me-2 mb-1 rounded ph-no-capture" {...pressable(() => highlight(word))}>
        + {word} ({count})
      </div>
    {/each}
  </div>
</Section>

<style>
  .uncommon-word {
    cursor: pointer;
  }

  .uncommon-word:hover {
    text-decoration: underline;
  }
</style>
