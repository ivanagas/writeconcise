<script lang="ts">
  import type { Account } from '../lib/account.svelte'
  import { track } from '../lib/analytics'
  import type { HighlightSet } from '../lib/api'
  import type { Keywords } from '../lib/keywords.svelte'
  import { pressable } from '../lib/pressable'
  import { Undoable } from '../lib/undoable.svelte'
  import UndoNote from './UndoNote.svelte'

  interface Props {
    account: Account
    keywords: Keywords
  }

  let { account, keywords }: Props = $props()

  const actions = new Undoable()
  let naming = $state(false)
  let name = $state('')
  let input = $state<HTMLInputElement>()

  const replaces = $derived(account.sets.some(set => set.name.toLowerCase() === name.trim().toLowerCase()))

  $effect(() => input?.focus())

  function add(set: HighlightSet) {
    keywords.addAll(set.words)
    track('highlight set added', { words: set.words.length })
  }

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault()
    if (!name.trim()) return
    const words = keywords.list
    await actions.run(() => account.saveSet(name.trim(), words))
    if (actions.failed) return
    track('highlight set saved', { words: words.length })
    naming = false
    name = ''
  }

  function remove(set: HighlightSet) {
    void actions.run(() => account.deleteSet(set))
  }
</script>

<div class="mb-3 highlight-sets ph-no-capture">
  <div class="row">
    {#each account.sets as set (set.id)}
      <div class="chip highlight-set float-start me-2 mb-1 rounded">
        <span class="action" {...pressable(() => remove(set))} aria-label="Delete the set {set.name}">x</span>
        <span class="action name" title={set.words.join(', ')} {...pressable(() => add(set))}>+ {set.name} ({set.words.length})</span>
      </div>
    {/each}
  </div>
  {#if naming && keywords.list.length}
    <form class="row mt-2" {onsubmit}>
      <input class="set-name p-1 me-2" placeholder="Name this set" aria-label="Set name" maxlength="60" bind:this={input} bind:value={name} />
      <button type="submit" class="btn btn-sm btn-info me-1">{replaces ? 'Replace' : 'Save'}</button>
      <button type="button" class="btn btn-sm btn-link" onclick={() => (naming = false)}>Cancel</button>
    </form>
  {:else if keywords.list.length}
    <div class="row mt-2">
      <span class="text-info action save-set ps-0" {...pressable(() => (naming = true))}>Save these words as a set</span>
    </div>
  {/if}
  <UndoNote {actions} />
</div>

<style>
  .action {
    cursor: pointer;
  }
  .name:hover,
  .save-set:hover {
    text-decoration: underline;
  }
  .save-set {
    font-size: 16px;
  }
  .set-name {
    width: 160px;
    border: 2px solid var(--bs-info);
    border-radius: 5px;
    outline: none;
    font-size: 16px;
  }
</style>
