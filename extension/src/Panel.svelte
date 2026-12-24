<script lang="ts">
  import { onMount } from 'svelte'
  import About from '../../src/components/About.svelte'
  import Checks from '../../src/components/Checks.svelte'
  import FrequentWords from '../../src/components/FrequentWords.svelte'
  import Highlight from '../../src/components/Highlight.svelte'
  import HighlightSets from '../../src/components/HighlightSets.svelte'
  import SignIn from '../../src/components/SignIn.svelte'
  import UncommonWords from '../../src/components/UncommonWords.svelte'
  import WordCount from '../../src/components/WordCount.svelte'
  import { Account } from '../../src/lib/account.svelte'
  import { analyze, EXAMPLE_TEXT, segments } from '../../src/lib/analysis'
  import { ApiError } from '../../src/lib/api'
  import { CheckSettings } from '../../src/lib/checks.svelte'
  import { Keywords } from '../../src/lib/keywords.svelte'
  import { pressable } from '../../src/lib/pressable'
  import HighlightedText from './HighlightedText.svelte'
  import { PageText, type Status } from './pageText.svelte'

  const keywords = new Keywords()
  const checks = new CheckSettings()
  const account = new Account()
  const page = new PageText()

  let wordLimit = $state(Math.max(0, parseInt(localStorage.getItem('wordTarget') ?? '', 10) || 0))
  // Text put here by hand: the example, or writing pasted into Highlight.
  let own = $state<string | null>(null)
  let canSignIn = $state(false)
  let showAbout = $state(false)
  let showSignIn = $state(false)

  const text = $derived(own ?? page.text)
  const analysis = $derived(analyze(text, { keywords: keywords.list, checks: checks.on, wordLimit }))
  const highlighted = $derived(segments(analysis.ranges))

  const HELP: Record<Status, string> = {
    connecting: '',
    'no access': "Click the Write Concise icon in Chrome's toolbar to check the page you're on. Chrome's own pages can't be checked.",
    'no field': "Click into the text box you're writing in.",
    unreadable: "Couldn't read this document. If its owner has turned off downloading, Write Concise can't check it.",
    reading: 'Start writing, and your text shows up here.',
  }

  $effect(() => {
    if (own === null) page.highlight(analysis.ranges)
  })

  onMount(async () => {
    void page.start()
    // The site's own sign-in counts here too.
    try {
      await account.load()
      startWithDefaults()
    } catch (error) {
      canSignIn = error instanceof ApiError && error.status === 401
    }
  })

  function setWordLimit(limit: number) {
    wordLimit = limit
    if (limit) localStorage.setItem('wordTarget', String(limit))
    else localStorage.removeItem('wordTarget')
  }

  function startWithDefaults() {
    if (!account.defaults || keywords.list.length) return
    keywords.replaceAll(account.defaults.words)
    checks.replaceAll(account.defaults.checks)
    setWordLimit(account.defaults.wordLimit ?? 0)
  }

  async function onsignedin() {
    await account.load()
    startWithDefaults()
    showSignIn = false
  }

  async function signOut() {
    try {
      await account.signOut()
      canSignIn = true
    } catch {
      account.message = "Couldn't sign you out, because the server can't be reached. Try again soon."
    }
  }

  function tryExample() {
    if (!text.trim()) own = EXAMPLE_TEXT
    keywords.addExamples()
  }
</script>

<div class="panel">
  <div class="pt-3 pb-3">
    <h3>Write Concise</h3>
    <h5 class="text-info d-flex flex-wrap column-gap-3 align-items-baseline">
      <span class="text-link" {...pressable(() => (showAbout = true))}>About</span>
      {#if account.user}
        <span class="text-secondary account-email">{account.user.email}</span>
        <span class="text-link" title="Signs you out of writeconcise.com too" {...pressable(signOut)}>Sign out</span>
      {:else if canSignIn}
        <span class="text-link" {...pressable(() => (showSignIn = true))}>Sign in</span>
      {/if}
    </h5>
    {#if account.message}<p class="text-danger mb-0 note" role="alert">{account.message}</p>{/if}
  </div>

  <div class="mb-4">
    {#if own !== null}
      <p class="note mb-2"><span class="text-info text-link" {...pressable(() => (own = null))}>Back to the page</span></p>
    {:else if page.status === 'reading' && page.source === 'doc'}
      <p class="note mb-2 text-secondary">
        From Google Docs, a few seconds behind. <span class="text-info text-link" {...pressable(() => page.refresh())}>Refresh</span>
      </p>
    {/if}
    {#if text.trim()}
      <HighlightedText {text} segments={highlighted} />
    {:else}
      <p class="text-secondary help" role="status">{HELP[page.status]}</p>
    {/if}
  </div>

  <div class="controls">
    <Highlight {keywords} editorEmpty onTryIt={tryExample} onMoveToEditor={writing => (own = writing)}>
      {#if account.user}
        <HighlightSets {account} {keywords} />
      {/if}
    </Highlight>
    <UncommonWords {text} {keywords} />
    {#if account.user}
      <FrequentWords {keywords} />
    {/if}
    <WordCount {text} highlighted={analysis.counts.keywords} limit={wordLimit} onlimit={setWordLimit} />
    <Checks settings={checks} counts={analysis.counts} />
  </div>
</div>

{#if showAbout}
  <About onclose={() => (showAbout = false)} />
{/if}

{#if showSignIn}
  <SignIn
    saves="gives you the highlight sets and defaults saved to your account. What you write is never sent"
    onclose={() => (showSignIn = false)}
    {onsignedin}
  />
{/if}

<style>
  .panel {
    padding: 0 20px 40px;
  }

  /* The shared sections use .row, which reaches 12px past its container. */
  .controls {
    padding: 0 12px;
  }

  .text-link:hover {
    cursor: pointer;
    text-decoration: underline;
  }

  .note,
  .account-email {
    font-size: 16px;
    overflow-wrap: anywhere;
  }

  .help {
    font-size: 18px;
  }
</style>
