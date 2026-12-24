<script lang="ts">
  import { onMount } from 'svelte'
  import { compareSentences } from '../lib/analysis'
  import { track } from '../lib/analytics'
  import { api, type VersionSummary } from '../lib/api'
  import type { Articles } from '../lib/articles.svelte'
  import Modal from './Modal.svelte'

  interface Props {
    articles: Articles
    // What's in the editor.
    text: string
    onrestore: (text: string) => void
    onclose: () => void
  }

  let { articles, text, onrestore, onclose }: Props = $props()

  let versions = $state.raw<VersionSummary[] | null>(null)
  let selected = $state.raw<VersionSummary | null>(null)
  let body = $state.raw<string | null>(null)
  let failed = $state(false)
  let restoring = $state(false)

  const summary = $derived(articles.openSummary)
  const longest = $derived(
    summary && summary.words < summary.longestWords
      ? versions?.find(({ words }) => words === summary.longestWords)
      : undefined,
  )
  const pieces = $derived(body === null ? [] : compareSentences(body, text))
  const changed = $derived(pieces.some(({ gone }) => gone))

  const time = (date: string) =>
    new Date(date).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

  onMount(async () => {
    try {
      // Saving first, so the list includes anything the latest change removed.
      await articles.flush()
      if (!articles.open) return
      versions = await api.versions(articles.open.id)
      track('history opened', { versions: versions.length })
      if (versions[0]) await select(versions[0])
    } catch {
      failed = true
    }
  })

  async function select(version: VersionSummary) {
    failed = false
    selected = version
    body = null
    try {
      const loaded = await api.version(version.id)
      // They may have picked another one while this loaded.
      if (selected === version) body = loaded.body
    } catch {
      if (selected === version) failed = true
    }
  }

  async function restore() {
    if (body === null) return
    failed = false
    restoring = true
    try {
      if (!(await articles.keepVersion())) throw new Error('Not saved')
      onrestore(body)
      track('version restored')
      onclose()
    } catch {
      failed = true
    } finally {
      restoring = false
    }
  }
</script>

<Modal title="History" {onclose} wide>
  <!-- Old versions are people's writing, so PostHog must not see them. -->
  <div class="history-content ph-no-capture">
    {#if versions?.length}
      <div class="row">
        <div class="col-md-4 mb-3">
          <div class="versions">
            {#each versions as version (version.id)}
              <button
                type="button"
                class={['version', version === selected && 'selected']}
                aria-pressed={version === selected}
                onclick={() => select(version)}
              >
                {time(version.writtenAt)}
                <span class="d-block text-secondary details">
                  {version.words.toLocaleString()} {version.words === 1 ? 'word' : 'words'}{#if version === longest}<span class="text-success">, longest draft</span>{/if}
                </span>
              </button>
            {/each}
          </div>
        </div>
        <div class="col-md-8">
          <!-- Focusable so the keyboard can scroll it. -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div class="version-text" tabindex="0" role="region" aria-label="Text of this version">{#each pieces as { text, gone }, index (index)}{#if gone}<mark>{text}</mark>{:else}{text}{/if}{/each}</div>
          {#if changed}
            <p class="text-secondary details mt-2 mb-0"><mark>Marked</mark> sentences aren't in your article now. You can copy just the parts you want.</p>
          {/if}
          <div class="mt-3 d-flex flex-wrap align-items-center gap-2">
            <button type="button" class="btn btn-info" disabled={body === null || restoring} onclick={restore}>Restore this version</button>
            <span class="text-secondary details">What you have now is kept in History.</span>
          </div>
        </div>
      </div>
    {:else if versions}
      <p class="mb-0">No earlier versions yet. One is kept every ten minutes while you write, and before you cut a passage, so you can always get it back.</p>
    {:else if !failed}
      <p class="text-secondary mb-0">Loading…</p>
    {/if}
    {#if failed}<p class="text-danger mt-2 mb-0" role="alert">That didn't work. Try again.</p>{/if}
  </div>
</Modal>

<style>
  .versions,
  .version-text {
    max-height: 50vh;
    overflow-y: auto;
  }
  @media (max-width: 767px) {
    .versions {
      max-height: 25vh;
    }
  }
  .version {
    display: block;
    width: 100%;
    padding: 6px 10px;
    border: 0;
    border-left: 3px solid transparent;
    background: none;
    text-align: left;
  }
  .version:hover {
    background-color: #f5f5f5;
  }
  .version.selected {
    border-left-color: var(--bs-info);
    background-color: #eee;
  }
  .details {
    font-size: 14px;
  }
  .version-text {
    min-height: 120px;
    font-family: 'Helvetica', sans-serif;
    font-size: 18px;
    line-height: 1.3;
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }
  mark {
    padding: 0;
    background-color: rgba(var(--bs-info-rgb), 0.18);
  }
</style>
