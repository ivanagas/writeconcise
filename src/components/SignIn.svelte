<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { api, ApiError } from '../lib/api'
  import { pressable } from '../lib/pressable'
  import Modal from './Modal.svelte'

  interface Props {
    saves?: string
    onclose: () => void
    onsignedin: () => Promise<void>
  }

  let {
    saves = "saves your articles, highlight sets and defaults to your account, so they're here when you come back",
    onclose,
    onsignedin,
  }: Props = $props()

  let email = $state('')
  let code = $state('')
  let sent = $state(false)
  let busy = $state(false)
  let error = $state('')
  let input = $state<HTMLInputElement>()

  onMount(() => input?.focus())

  function explain(problem: unknown) {
    const { status, code } = problem instanceof ApiError ? problem : { status: 0, code: '' }
    if (status === 429) return 'Too many tries. Wait a minute, then try again.'
    if (code === 'EMAIL_NOT_SENT') return "We couldn't send the email. Try again in a few minutes."
    if (code === 'INVALID_OTP') return "That code isn't right. Check the email and try again."
    if (code === 'OTP_EXPIRED' || code === 'TOO_MANY_ATTEMPTS') return 'That code no longer works. Send a new one.'
    if (status === 400) return "That email address doesn't look right."
    return "That didn't work. Check your connection and try again."
  }

  async function run(action: () => Promise<unknown>) {
    if (busy) return
    busy = true
    error = ''
    try {
      await action()
    } catch (problem) {
      error = explain(problem)
    }
    busy = false
    await tick()
    input?.focus()
  }

  const sendCode = () => run(async () => {
    await api.sendCode(email.trim())
    sent = true
  })

  const signIn = () => run(async () => {
    await api.signIn(email.trim(), code.replace(/\s/g, ''))
    await onsignedin()
  })

  function startAgain() {
    sent = false
    code = ''
    error = ''
    void tick().then(() => input?.focus())
  }

  function onsubmit(event: SubmitEvent) {
    event.preventDefault()
    if (sent) void signIn()
    else void sendCode()
  }
</script>

<Modal title="Sign in" {onclose}>
  <form {onsubmit} class="ph-no-capture">
    {#if sent}
      <p>
        We sent a code to {email.trim()}.
        <span class="text-info" {...pressable(startAgain)}>Use a different email or get a new code</span>
      </p>
      <label class="form-label" for="signInCode">Code</label>
      <input
        id="signInCode"
        class="form-control mb-3"
        inputmode="numeric"
        autocomplete="one-time-code"
        required
        bind:this={input}
        bind:value={code}
      />
    {:else}
      <p>
        Signing in {saves}.
        No password: we email you a code. New here? This also creates your account.
      </p>
      <label class="form-label" for="signInEmail">Email</label>
      <input
        id="signInEmail"
        type="email"
        class="form-control mb-3"
        autocomplete="email"
        required
        bind:this={input}
        bind:value={email}
      />
    {/if}
    {#if error}
      <div class="alert alert-danger" role="alert">{error}</div>
    {/if}
    <button type="submit" class="btn btn-info" disabled={busy}>{sent ? 'Sign in' : 'Email me a code'}</button>
  </form>
</Modal>

<style>
  .text-info {
    cursor: pointer;
  }
  .text-info:hover {
    text-decoration: underline;
  }
</style>
