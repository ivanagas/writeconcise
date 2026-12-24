<script lang="ts">
  import Modal from './Modal.svelte'

  interface Props {
    email: string
    onclose: () => void
    ondelete: () => Promise<void>
  }

  let { email, onclose, ondelete }: Props = $props()

  let step = $state<'start' | 'confirm' | 'deleting' | 'done'>('start')
  let failed = $state(false)

  async function remove() {
    step = 'deleting'
    failed = false
    try {
      await ondelete()
      step = 'done'
    } catch {
      failed = true
      step = 'confirm'
    }
  }
</script>

<Modal title="Your account" {onclose}>
  {#if step === 'done'}
    <p class="mb-0" role="status">Your account and everything saved in it have been deleted.</p>
  {:else}
    <p>Signed in as <span class="ph-no-capture">{email}</span>.</p>
    {#if step === 'start'}
      <button type="button" class="btn btn-outline-danger" onclick={() => (step = 'confirm')}>Delete account</button>
    {:else}
      <p>This deletes your account, articles, highlight sets and defaults. You can't undo it. Download anything you want to keep first.</p>
      {#if failed}
        <div class="alert alert-danger" role="alert">That didn't work, and nothing was deleted. Try again.</div>
      {/if}
      <button type="button" class="btn btn-danger me-2" disabled={step === 'deleting'} onclick={remove}>Delete everything</button>
      <button type="button" class="btn btn-link" disabled={step === 'deleting'} onclick={() => (step = 'start')}>Cancel</button>
    {/if}
  {/if}
</Modal>
