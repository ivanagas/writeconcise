<script lang="ts">
  import Modal from './Modal.svelte'

  interface Props {
    onclose: () => void
  }

  let { onclose }: Props = $props()

  const reading = [
    { title: 'Politics and the English Language by George Orwell', href: 'https://www.orwell.ru/library/essays/politics/english/e_polit/' },
    { title: 'The Day You Became A Better Writer by Scott Adams', href: 'https://dilbertblog.typepad.com/the_dilbert_blog/2007/06/the_day_you_bec.html' },
    { title: 'Writing, Briefly by Paul Graham', href: 'http://paulgraham.com/writing44.html' },
  ]
</script>

<Modal title="What is Write Concise?" {onclose}>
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
</Modal>
