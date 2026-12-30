<script lang="ts">
  import { app } from '../app.svelte';
  import { isWhite } from '../music/notes';
  import { HIGH, LOW } from './geometry';

  /** Вся клавиатура: светлым показан кусок, который виден крупно. outside: нажата клавиша за его пределами. */
  const { outside, shift = 0 }: { outside: number | null; shift?: number } = $props();
  const first = $derived(isWhite(app.range[0]) ? app.range[0] : app.range[0] - 1);
  const keys = $derived.by(() => {
    let w = 0;
    return Array.from({ length: app.range[1] - first + 1 }, (_, i) => first + i).map((n) => ({ n, white: isWhite(n), x: isWhite(n) ? w++ * 6 : w * 6 - 2.5 }));
  });
  const width = $derived(keys.filter((k) => k.white).length * 6 - 1);
  const fill = (n: number, white: boolean) => (n === outside ? 'var(--light)' : white ? (n >= LOW + shift && n <= HIGH + shift ? 'var(--light)' : 'var(--veil)') : 'var(--lacquer)');
</script>

<svg class="map" viewBox="0 0 {width} 18" role="img" aria-label="Три октавы на экране, где они на полной клавиатуре">
  {#each [true, false] as white (white)}
    {#each keys.filter((k) => k.white === white) as k (k.n)}<rect x={k.x} width={white ? 5 : 4} height={white ? 18 : 11} fill={fill(k.n, white)} />{/each}
  {/each}
  {#if outside !== null && !isWhite(outside)}{const k = $derived(keys.find((x) => x.n === outside))}{#if k}<rect x={k.x} width="4" height="11" fill="var(--white)" stroke="var(--lacquer)" />{/if}{/if}
</svg>
