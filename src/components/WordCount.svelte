<script lang="ts">
  import { untrack } from 'svelte'
  import { countWords } from '../lib/analysis'
  import { track } from '../lib/analytics'
  import Section from './Section.svelte'

  interface Props {
    text: string
    highlighted: number
    limit: number
  }

  let { text, highlighted, limit = $bindable() }: Props = $props()

  // Someone working to a limit wants to see it straight away.
  let open = $state(untrack(() => limit > 0))

  const total = $derived(countWords(text))
  const overBy = $derived(total - limit)
  const progress = $derived(Math.min(100, Math.round((total / limit) * 100)))

  function setLimit(event: Event & { currentTarget: HTMLInputElement }) {
    const parsed = parseInt(event.currentTarget.value, 10)
    limit = parsed > 0 ? parsed : 0
    if (limit) {
      localStorage.setItem('wordTarget', String(limit))
      track('word limit set', { limit })
    } else {
      localStorage.removeItem('wordTarget')
    }
  }
</script>

<Section id="word-count" title="Word Count" bind:open>
  <div class="row">
    <h5>Total: <span class="text-info">{total}</span></h5>
  </div>
  <div class="row">
    <h5>Highlighted: <span class="text-info">{highlighted}</span></h5>
  </div>
  <div class="row">
    <h5 class="d-flex align-items-center">
      <label for="wordTarget" class="target-label">Limit:</label>
      <input
        id="wordTarget"
        type="number"
        min="1"
        inputmode="numeric"
        placeholder="e.g. 500"
        class="target-input p-1 ms-2"
        value={limit || ''}
        onchange={setLimit}
      />
    </h5>
  </div>
  {#if limit}
    <div class="mb-3 target-status">
      <div class="progress mb-1" role="progressbar" aria-label="Words used" aria-valuenow={total} aria-valuemin="0" aria-valuemax={limit}>
        <div class="progress-bar {overBy > 0 ? 'bg-danger' : 'bg-success'}" style:width="{progress}%"></div>
      </div>
      {#if overBy > 0}
        <h5 class="text-danger target-message">{overBy} over the limit</h5>
      {:else}
        <h5 class="text-success target-message">{-overBy} under the limit</h5>
      {/if}
    </div>
  {/if}
</Section>

<style>
  .target-input {
    width: 110px;
    border: 2px solid var(--bs-info);
    border-radius: 5px;
    outline: none;
    font-size: 18px;
  }

  .target-label {
    cursor: pointer;
  }

  /* Line up with the .row headings, which Bootstrap pulls left by half a gutter. */
  .target-status {
    margin-left: calc(-0.5 * var(--bs-gutter-x, 1.5rem));
  }

  .target-status .progress {
    height: 8px;
    max-width: 260px;
  }
</style>
