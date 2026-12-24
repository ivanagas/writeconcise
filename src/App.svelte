<script lang="ts">
  import { onMount } from 'svelte'
  import About from './components/About.svelte'
  import AccountDialog from './components/AccountDialog.svelte'
  import ArticleList from './components/Articles.svelte'
  import Checks from './components/Checks.svelte'
  import DefaultSettings from './components/DefaultSettings.svelte'
  import Editor from './components/Editor.svelte'
  import FrequentWords from './components/FrequentWords.svelte'
  import Highlight from './components/Highlight.svelte'
  import HighlightSets from './components/HighlightSets.svelte'
  import History from './components/History.svelte'
  import SignIn from './components/SignIn.svelte'
  import UncommonWords from './components/UncommonWords.svelte'
  import WordCount from './components/WordCount.svelte'
  import { Account, accountsEnabled } from './lib/account.svelte'
  import { analyze, EXAMPLE_TEXT, segments } from './lib/analysis'
  import { track } from './lib/analytics'
  import type { Defaults } from './lib/api'
  import { Articles, type SaveStatus } from './lib/articles.svelte'
  import { CheckSettings } from './lib/checks.svelte'
  import { Keywords } from './lib/keywords.svelte'
  import { pressable } from './lib/pressable'

  const keywords = new Keywords()
  const checks = new CheckSettings()
  const account = new Account()
  const articles = new Articles(value => editor.load(value), () => account.expired())

  let editor: Editor
  let text = $state('')
  let wordLimit = $state(Math.max(0, parseInt(localStorage.getItem('wordTarget') ?? '', 10) || 0))
  let showAbout = $state(false)
  let showSignIn = $state(false)
  // The email address the account dialog is open for.
  let accountDialog = $state('')
  let showHistory = $state(false)
  let restoring = $state(accountsEnabled)

  const empty = $derived(text.trim() === '')
  const analysis = $derived(analyze(text, { keywords: keywords.list, checks: checks.on, wordLimit }))
  const highlighted = $derived(segments(analysis.ranges))

  const settings = $derived<Defaults>({ words: keywords.list, checks: checks.names, wordLimit: wordLimit || null })

  const STATUS: Record<SaveStatus, string> = {
    none: '',
    saving: 'Saving…',
    saved: 'Saved',
    retrying: 'Not saved. Trying again…',
    'too long': 'Too long to save',
  }

  onMount(async () => {
    const lastOpen = Articles.lastOpen
    const library = await account.restore()
    restoring = false
    if (!library) return
    articles.start(library.user.id, library.articles)
    // Whatever they typed while this loaded is a new article.
    if (!empty) return
    if (lastOpen) await articles.openArticle(lastOpen).catch(applyDefaults)
    else if (lastOpen === null) applyDefaults()
  })

  // Signing in keeps what's on the page, and saves it.
  async function onsignedin() {
    const library = await account.load()
    if (empty && !keywords.list.length) applyDefaults()
    articles.start(library.user.id, library.articles)
    showSignIn = false
    track('signed in')
  }

  async function signOut() {
    if (await articles.flush() || !articles.dirty) {
      try {
        await account.signOut()
        articles.stop()
        track('signed out')
        return
      } catch {
        // Said below.
      }
    }
    account.message = "Couldn't sign you out, because the server can't be reached. Try again soon."
  }

  async function deleteAccount() {
    await account.delete()
    articles.stop()
    track('account deleted')
  }

  function setWordLimit(limit: number) {
    wordLimit = limit
    if (limit) localStorage.setItem('wordTarget', String(limit))
    else localStorage.removeItem('wordTarget')
  }

  function applyDefaults() {
    if (!account.defaults) return
    keywords.replaceAll(account.defaults.words)
    checks.replaceAll(account.defaults.checks)
    setWordLimit(account.defaults.wordLimit ?? 0)
  }

  async function newArticle() {
    if (!(await articles.startNew())) return
    applyDefaults()
    track('article started')
  }

  function tryExample() {
    if (empty) editor.setText(EXAMPLE_TEXT)
    keywords.addExamples()
  }

  // Highlight hands over text that was really someone's writing.
  async function moveToEditor(writing: string, mode: 'replace' | 'append') {
    // Replacing leaves the saved article alone and starts another.
    if (mode === 'replace' && account.user && !(await articles.startNew())) return
    const current = text.trim()
    editor.setText(mode === 'append' && current ? `${current}\n\n${writing}` : writing)
  }

  function onchange(value: string) {
    text = value
    articles.edit(value)
  }

  function onbeforeunload(event: BeforeUnloadEvent) {
    if (account.user ? articles.dirty : !empty) event.preventDefault()
  }

  // On a phone, leaving the app is often the last chance to save.
  function onvisibilitychange() {
    if (document.hidden && account.user) void articles.flush()
  }
</script>

<svelte:window {onbeforeunload} ononline={() => account.user && articles.flush()} />
<svelte:document {onvisibilitychange} />

<div class="container">
  <div class="pt-4 pb-3 ps-4">
    <h3>Write Concise</h3>
    <h5 class="text-info d-flex flex-wrap column-gap-3 align-items-baseline"><span class="text-link" {...pressable(() => (showAbout = true))}>About</span>
      {#if account.user}
        <span class="text-secondary text-link account-email ph-no-capture" title="Your account" {...pressable(() => (accountDialog = account.user!.email))}>{account.user.email}</span>
        <span class="text-link" {...pressable(signOut)}>Sign out</span>
      {:else if accountsEnabled && !restoring}
        <span class="text-link" {...pressable(() => (showSignIn = true))}>Sign in</span>
      {/if}
    </h5>
    {#if account.message}<p class="text-danger mb-0 account-message" role="alert">{account.message}</p>{/if}
  </div>
  <div class="row justify-content-between">
    <div class="col-md-8 col-lg-7 mb-5">
      <div class="editor-actions pb-2 ps-4">
        {#if account.user && (articles.open || !empty)}
          <span class="text-info text-link new-article" {...pressable(newArticle)}>New article</span>
        {:else if empty}
          <span class="text-info text-link try-example" {...pressable(tryExample)}>Try an example</span>
        {:else}
          <span class="text-info text-link clear-text" {...pressable(() => editor.setText(''))}>Clear text</span>
        {/if}
        {#if account.user}
          {#if articles.open}
            <span class="ms-3 text-info text-link history" {...pressable(() => (showHistory = true))}>History</span>
          {/if}
          <span class="ms-3 save-status {articles.status === 'saved' || articles.status === 'saving' ? 'text-secondary' : 'text-danger'}" role="status">{STATUS[articles.status]}</span>
        {/if}
        {#if articles.notice}
          <div class="alert alert-warning alert-dismissible mt-2 mb-0" role="alert">
            {articles.notice}
            <button type="button" class="btn-close" aria-label="Close" onclick={() => (articles.notice = '')}></button>
          </div>
        {/if}
      </div>
      <Editor bind:this={editor} segments={highlighted} {onchange} />
    </div>
    <div class="col-md-4 col-lg-3 ps-5 pt-4 pe-5 ps-md-0 pt-md-0">
      {#if account.user}
        <ArticleList {articles} />
      {/if}
      <Highlight {keywords} editorEmpty={empty} onTryIt={tryExample} onMoveToEditor={moveToEditor}>
        {#if account.user}
          <HighlightSets {account} {keywords} />
        {/if}
      </Highlight>
      <UncommonWords {text} {keywords} />
      {#if account.user}
        <FrequentWords {keywords} />
      {/if}
      <WordCount {text} highlighted={analysis.counts.keywords} limit={wordLimit} longest={articles.openSummary?.longestWords ?? 0} onlimit={setWordLimit} />
      <Checks settings={checks} counts={analysis.counts} />
      {#if account.user}
        <DefaultSettings {account} current={settings} />
      {/if}
    </div>
  </div>
  <div class="row"><br /><br /></div>
</div>

{#if showAbout}
  <About onclose={() => (showAbout = false)} />
{/if}

{#if accountDialog}
  <AccountDialog email={accountDialog} onclose={() => (accountDialog = '')} ondelete={deleteAccount} />
{/if}

{#if showHistory && articles.open}
  <History {articles} {text} onrestore={value => editor.setText(value)} onclose={() => (showHistory = false)} />
{/if}

{#if showSignIn}
  <SignIn onclose={() => (showSignIn = false)} {onsignedin} />
{/if}

<style>
  .text-link:hover {
    cursor: pointer;
    text-decoration: underline;
  }

  .editor-actions {
    font-size: 16px;
    min-height: 24px;
  }

  .account-email,
  .account-message {
    font-size: 16px;
    overflow-wrap: anywhere;
  }
</style>
