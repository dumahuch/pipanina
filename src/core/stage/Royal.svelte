<script lang="ts">
  import type { Snippet } from 'svelte';
  import { grandUrl, STRINGS } from './geometry';

  /** Вид сверху в открытый рояль. lit: какие струны горят. */
  const { lit, children }: { lit: readonly [number, number]; children?: Snippet } = $props();
</script>

<div class="pic" style:background-image="url({grandUrl})">
  <svg viewBox="0 0 2400 1350" preserveAspectRatio="none" aria-hidden="true">
    {#each STRINGS.slice(...lit) as [a, b], i (i)}
      {const d = $derived(`M${a![0] * 2400} ${a![1] * 1350}L${b![0] * 2400} ${b![1] * 1350}`)}
      <path {d} stroke="#fff3df" stroke-width="13" opacity=".16" /><path {d} stroke="#fffaf0" stroke-width="3.4" />
    {/each}
  </svg>
  {@render children?.()}
</div>
