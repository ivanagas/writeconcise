<script lang="ts">
  import { pressable } from '../lib/pressable'
  import type { Undoable } from '../lib/undoable.svelte'

  let { actions }: { actions: Undoable } = $props()
</script>

{#if actions.failed}
  <p class="row text-danger note" role="alert">That didn't work. Try again.</p>
{:else if actions.undo}
  <p class="row text-secondary note" role="status">
    <span>Deleted. <span class="text-info undo" {...pressable(() => actions.run(actions.undo!))}>Undo</span></span>
  </p>
{/if}

<style>
  .note {
    font-size: 16px;
  }
  .note > span {
    padding-left: 0;
  }
  .undo {
    cursor: pointer;
  }
  .undo:hover {
    text-decoration: underline;
  }
</style>
