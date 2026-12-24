<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    title: string
    onclose: () => void
    wide?: boolean
    children: Snippet
  }

  let { title, onclose, wide = false, children }: Props = $props()

  $effect(() => {
    document.body.classList.add('modal-open')
    return () => document.body.classList.remove('modal-open')
  })

  function onclick(event: MouseEvent) {
    if (event.target === event.currentTarget) onclose()
  }
</script>

<svelte:window onkeydown={event => event.key === 'Escape' && onclose()} />

<!-- Escape does the same for the keyboard. -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div class="modal d-block" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="modal-1-title" {onclick}>
  <div class={['modal-dialog', wide && 'modal-lg']} role="document">
    <div class="modal-content">
      <div class="modal-header">
        <h5 id="modal-1-title" class="modal-title">{title}</h5>
        <button type="button" class="btn-close" aria-label="Close" onclick={onclose}></button>
      </div>
      <div class="modal-body">
        {@render children()}
      </div>
    </div>
  </div>
</div>
<div class="modal-backdrop show"></div>
