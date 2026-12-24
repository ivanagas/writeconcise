<script lang="ts">
  import { tick } from 'svelte'
  import { aiEnabled, type Account } from '../lib/account.svelte'
  import { countWords } from '../lib/analysis'
  import { track } from '../lib/analytics'
  import { api, ApiError, MAX_AI_TEXT, type TextSuggestion } from '../lib/api'
  import Section from './Section.svelte'

  interface Props {
    account: Account
    text: string
    // Puts the suggestions in the editor, and returns how many still fit the text.
    onsuggestions: (found: TextSuggestion[]) => number
    onsignin: () => void
  }

  let { account, text, onsuggestions, onsignin }: Props = $props()

  let busy = $state(false)
  let message = $state('')
  let asked = $state(false)
  const left = $derived(account.suggestionsLeft)

  const PROBLEMS: Record<string, string> = {
    BUSY: 'Lots of people are trying this today. Try again tomorrow.',
    AI_FAILED: "No suggestions came back. That didn't use up a try.",
  }

  async function suggest() {
    if (busy) return
    if (!text.trim()) {
      message = 'Write or paste something first.'
      return
    }
    if (text.length > MAX_AI_TEXT) {
      message = 'This is too long to send. It works on up to about 5,000 words.'
      return
    }
    busy = true
    message = ''
    const userId = account.user?.id
    track('ai suggestions requested', { words: countWords(text) })
    try {
      const { suggestions, left } = await api.suggestCuts(text)
      // They may have signed out while waiting.
      if (account.user?.id !== userId) return
      account.suggestionsLeft = left
      await tick()
      const shown = onsuggestions(suggestions)
      track('ai suggestions received', { suggestions: suggestions.length, shown, left })
      if (!left) track('ai limit reached')
      if (!suggestions.length) message = "Nothing obvious to cut. This didn't use up a try."
      else if (!shown) message = 'Your text changed too much while you waited, so the suggestions no longer fit.'
    } catch (error) {
      const { status, code } = error instanceof ApiError ? error : { status: 0, code: '' }
      track('ai suggestions failed', { status, code })
      if (status === 401) account.expired()
      else if (code === 'LIMIT_REACHED') account.suggestionsLeft = 0
      else message = PROBLEMS[code] ?? "That didn't work. Check your connection and try again."
    } finally {
      busy = false
    }
  }

  function signIn() {
    track('ai sign in clicked')
    onsignin()
  }

  function askForMore() {
    asked = true
    track('ai more wanted')
  }
</script>

{#if aiEnabled}
  <Section id="shorten" title="Shorten with AI" open>
    <div class="mb-3 shorten">
      {#if account.user && !left}
        <p class="mb-2">You've used your free tries.</p>
        {#if asked}
          <p class="mb-0" role="status">Thanks, that helps us decide.</p>
        {:else}
          <button type="button" class="btn btn-outline-info btn-sm" onclick={askForMore}>I'd pay for more</button>
        {/if}
      {:else}
        <p class="mb-2">Get suggested cuts, one sentence at a time, to accept or reject.</p>
        {#if account.user}
          <button type="button" class="btn btn-info btn-sm" disabled={busy} onclick={suggest}>
            {busy ? 'Reading your text…' : 'Suggest cuts'}
          </button>
          <span class="text-secondary ms-2 tries">{left} free {left === 1 ? 'try' : 'tries'} left</span>
        {:else}
          <button type="button" class="btn btn-info btn-sm" onclick={signIn}>Sign in for free tries</button>
        {/if}
        <p class="text-secondary hint mt-2 mb-0">
          This sends the text in the editor to Anthropic, the company behind Claude, only when you ask. They don't train
          on it and normally delete it within 30 days. AI makes mistakes, so check each cut.
        </p>
      {/if}
      {#if message}<p class="mt-2 mb-0 message" role="status">{message}</p>{/if}
    </div>
  </Section>
{/if}

<style>
  .shorten {
    margin-left: -12px;
    font-size: 16px;
  }
  .tries,
  .hint {
    font-size: 14px;
  }
</style>
