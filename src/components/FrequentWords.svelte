<script lang="ts">
  import type { FrequentWord } from '../lib/analysis'
  import { track } from '../lib/analytics'
  import { api } from '../lib/api'
  import type { Keywords } from '../lib/keywords.svelte'
  import { pressable } from '../lib/pressable'
  import Section from './Section.svelte'

  let { keywords }: { keywords: Keywords } = $props()

  let open = $state(false)
  let words = $state.raw<FrequentWord[] | null>(null)
  let failed = $state(false)

  // Counted afresh each time it's opened, to include the latest writing.
  $effect(() => {
    if (!open) return
    failed = false
    api.frequentWords().then(found => (words = found), () => (failed = true))
  })

  function highlight(word: string) {
    keywords.add(word)
    track('frequent word added')
  }
</script>

<Section id="frequent" title="Your Frequent Words" bind:open>
  <div class="row pb-3">
    {#if failed}
      <p class="text-danger hint ps-0" role="alert">Couldn't load your words. Close this and open it to try again.</p>
    {:else}
      {#each words ?? [] as { word, count, articles } (word)}
        <div
          class="frequent-word chip float-start me-2 mb-1 rounded ph-no-capture"
          title="{count} times in {articles} articles"
          {...pressable(() => highlight(word))}
        >
          + {word} ({count})
        </div>
      {/each}
      {#if words}
        <p class="text-secondary hint ps-0 mt-2">Uncommon words you've used three or more times, across at least two saved articles.</p>
      {/if}
    {/if}
  </div>
</Section>

<style>
  .frequent-word {
    cursor: pointer;
  }
  .frequent-word:hover {
    text-decoration: underline;
  }
  .hint {
    font-size: 14px;
    max-width: min(300px, 100%);
  }
</style>
