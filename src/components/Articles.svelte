<script lang="ts">
  import { track } from '../lib/analytics'
  import type { Articles } from '../lib/articles.svelte'
  import { pressable } from '../lib/pressable'
  import { Undoable } from '../lib/undoable.svelte'
  import Section from './Section.svelte'
  import UndoNote from './UndoNote.svelte'

  const SHOWN = 5
  // Fewer than this is fixing typos, not cutting.
  const MIN_CUT = 10

  let { articles }: { articles: Articles } = $props()

  const actions = new Undoable()
  let showAll = $state(false)
  const shown = $derived(showAll ? articles.list : articles.list.slice(0, SHOWN))

  const day = (date: string) => new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

  function open(id: string) {
    void actions.run(() => articles.openArticle(id))
    track('article opened')
  }

  function remove(id: string) {
    void actions.run(() => articles.delete(id))
    track('article deleted')
  }
</script>

<Section id="articles" title="Articles" open>
  <div class="mb-3">
    {#each shown as { id, title, updatedAt, words, longestWords } (id)}
      <!-- Titles are people's writing, so PostHog must not see them. -->
      <div class={['row flex-nowrap article ph-no-capture', id === articles.open?.id && 'fw-bold']}>
        <span class="remove" {...pressable(() => remove(id))} aria-label="Delete {title}">x</span>
        <span class="title" {title} {...pressable(() => open(id))} aria-current={id === articles.open?.id}>{title}</span>
        <span class="text-secondary date">{day(updatedAt)}</span>
      </div>
      {#if longestWords - words >= MIN_CUT}
        <div class="row"><span class="text-success words-cut">{longestWords.toLocaleString()} down to {words.toLocaleString()} words</span></div>
      {/if}
    {:else}
      <div class="row"><p class="text-secondary hint ps-0">What you write is saved here.</p></div>
    {/each}
    {#if articles.list.length > SHOWN}
      <div class="row">
        <span class="text-info toggle ps-0" {...pressable(() => (showAll = !showAll))}>
          {showAll ? 'Show fewer' : `Show all ${articles.list.length}`}
        </span>
      </div>
    {/if}
    <UndoNote {actions} />
  </div>
</Section>

<style>
  .article {
    font-size: 18px;
    line-height: 1.6;
  }
  .article > span {
    padding: 0 8px 0 0;
  }
  .remove,
  .title,
  .toggle {
    cursor: pointer;
  }
  .title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .title:hover,
  .toggle:hover {
    text-decoration: underline;
  }
  .article > .date {
    padding: 0;
    font-size: 14px;
    font-weight: normal;
    line-height: 2;
    white-space: nowrap;
  }
  .row > .words-cut {
    padding: 0 0 4px 17px;
    font-size: 14px;
    line-height: 1.2;
  }
  .hint,
  .toggle {
    font-size: 16px;
  }
</style>
