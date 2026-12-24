<script lang="ts">
  import type { Snippet } from 'svelte'
  import { pressable } from '../lib/pressable'

  interface Props {
    id: string
    title: string
    open?: boolean
    children: Snippet
  }

  let { id, title, open = $bindable(false), children }: Props = $props()
</script>

<div class="row">
  <h4 {...pressable(() => (open = !open))} role="button" aria-expanded={open}>{title}</h4>
</div>
<div {id} hidden={!open}>
  {@render children()}
</div>

<style>
  h4:hover {
    text-decoration: underline;
  }
</style>
