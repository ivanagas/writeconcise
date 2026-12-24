<script lang="ts">
  import { LONG_SENTENCE_WORDS, REPEAT_WINDOW_WORDS, type CheckName, type Counts } from '../lib/analysis'
  import { track } from '../lib/analytics'
  import { CHECKS, type CheckSettings } from '../lib/checks.svelte'
  import Section from './Section.svelte'

  interface Props {
    settings: CheckSettings
    counts: Counts
  }

  let { settings, counts }: Props = $props()

  function onchange(name: CheckName) {
    settings.save()
    track('check toggled', { check: name, on: settings.on[name] })
  }
</script>

<Section id="checks" title="More Checks">
  {#each CHECKS as { name, id, label, swatch, hint } (name)}
    <div class="row">
      <div class="form-check form-switch">
        <input type="checkbox" class="form-check-input" {id} bind:checked={settings.on[name]} onchange={() => onchange(name)} />
        <label class="form-check-label" for={id} title={hint}>
          <h5>
            <span class={swatch}>{label}</span><span class="text-secondary check-count ms-1" data-check={name}>({counts[name]})</span>
          </h5>
        </label>
      </div>
    </div>
  {/each}
  <div class="row">
    <p class="text-secondary checks-hint ps-0">
      Long sentences are over {LONG_SENTENCE_WORDS} words. Repeats are the same word used again within {REPEAT_WINDOW_WORDS} words.
    </p>
  </div>
</Section>

<style>
  .form-check-input:checked {
    border-color: #ffc107;
    background-color: #ffc107;
  }

  .check-count {
    font-size: 16px;
  }

  .checks-hint {
    font-size: 14px;
    max-width: min(300px, 100%);
  }
</style>
