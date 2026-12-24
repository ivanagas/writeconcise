<script lang="ts">
  import type { Account } from '../lib/account.svelte'
  import { track } from '../lib/analytics'
  import type { Defaults } from '../lib/api'
  import { CHECKS } from '../lib/checks.svelte'
  import { pressable } from '../lib/pressable'
  import Section from './Section.svelte'

  interface Props {
    account: Account
    current: Defaults
  }

  let { account, current }: Props = $props()

  let failed = $state(false)

  const same = $derived(JSON.stringify(account.defaults) === JSON.stringify(current))

  function describe({ words, checks, wordLimit }: Defaults) {
    return [
      words.length === 1 ? '1 highlighted word' : `${words.length || 'No'} highlighted words`,
      CHECKS.filter(({ name }) => checks.includes(name)).map(({ label }) => label).join(', ') || 'No extra checks',
      wordLimit ? `${wordLimit} word limit` : 'No word limit',
    ]
  }

  async function run(action: () => Promise<void>) {
    failed = false
    try {
      await action()
    } catch {
      failed = true
    }
  }

  function save() {
    void run(() => account.saveDefaults(current))
    track('defaults saved', { words: current.words.length, checks: current.checks, limit: current.wordLimit })
  }
</script>

<Section id="defaults" title="New Article Defaults">
  <div class="row defaults">
    {#if account.defaults}
      <p class="ps-0 mb-1">New articles start with:</p>
      <ul>
        {#each describe(account.defaults) as line (line)}<li>{line}</li>{/each}
      </ul>
    {:else}
      <p class="text-secondary ps-0">Choose what new articles start with. Until you do, they keep whatever you used last.</p>
    {/if}
    <p class="ps-0 d-flex flex-wrap column-gap-3">
      {#if same}
        <span class="text-secondary">These are the settings you're using now.</span>
      {:else}
        <span class="text-info action" {...pressable(save)}>Use my current settings</span>
      {/if}
      {#if account.defaults}
        <span class="text-danger action" {...pressable(() => run(() => account.deleteDefaults()))}>Remove</span>
      {/if}
    </p>
    {#if failed}<p class="text-danger ps-0" role="alert">That didn't work. Try again.</p>{/if}
  </div>
</Section>

<style>
  .defaults {
    max-width: 320px;
    font-size: 16px;
  }
  .action {
    cursor: pointer;
  }
  .action:hover {
    text-decoration: underline;
  }
</style>
