<script lang="ts">
  interface Props {
    onclose: () => void
  }

  let { onclose }: Props = $props()

  const reading = [
    { title: 'Politics and the English Language by George Orwell', href: 'https://www.orwell.ru/library/essays/politics/english/e_polit/' },
    { title: 'The Day You Became A Better Writer by Scott Adams', href: 'https://dilbertblog.typepad.com/the_dilbert_blog/2007/06/the_day_you_bec.html' },
    { title: 'Writing, Briefly by Paul Graham', href: 'http://paulgraham.com/writing44.html' },
  ]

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
  <div class="modal-dialog" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <h5 id="modal-1-title" class="modal-title">What is Write Concise?</h5>
        <button type="button" class="btn-close" aria-label="Close" onclick={onclose}></button>
      </div>
      <div class="modal-body">
        <p>Write Concise is a tool to help you write better by writing less based on my editing workflow.</p>
        <p>Wondering why and how to write concisely? Read these:</p>
        <ul>
          {#each reading as { title, href } (href)}
            <li><a {href} class="text-info" target="_blank" rel="noopener">{title}</a></li>
          {/each}
        </ul>
        <p>
          Write Concise is made by <a href="https://ianvanagas.com/" target="_blank" rel="noopener" class="text-info">Ian Vanagas</a>
        </p>
        <p>
          Any feedback or issues? <a href="mailto:ianvanagas@gmail.com" class="text-info" target="_blank" rel="noopener">Send me an email.</a>
        </p>
      </div>
    </div>
  </div>
</div>
<div class="modal-backdrop show"></div>
