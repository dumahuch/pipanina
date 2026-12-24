<script lang="ts">
  import glyphs from '../assets/glyphs.json';
  import type { LaneView } from '../activity/stage.svelte';

  const { view, playhead }: { view: LaneView; playhead: number | null } = $props();
  const p = $derived(view.pattern);
  const pc = (beats: number) => (beats / p.beats) * 100;
  const g = glyphs as Record<string, string>;
  let width = $state(0);
  // вердикты идут только по звучащим нотам
  const verdicts = $derived.by(() => {
    let k = 0;
    return p.notes.map((n) => (n.rest ? undefined : view.verdicts?.[k++]));
  });
</script>

<div class="lane" bind:clientWidth={width} aria-hidden="true">
  {#each Array.from({ length: p.beats }, (_, b) => b) as b (b)}
    <div class={p.bars.includes(b) || (view.trace && b === 4) ? 'bar' : 'line'} style:left="{pc(b)}%"></div>
    <em class={{ one: b % p.meter === 0 }} style:left="{pc(b)}%">{(b % p.meter) + 1}</em>
  {/each}
  {#if view.trace}
    {#each view.trace as t, i (i)}<s style:left="{pc(t)}%"></s>{/each}
  {:else}
    {#each p.notes as n, i (i)}
      <svg viewBox="0 6 34 52" style:left="calc({pc(n.at)}% + 2px)">
        {#if n.rest}
          <path transform="translate(8 30) scale(.04 -.04)" fill="var(--score-note)" d={g[`r${n.kind}`]} />
          {#if n.kind === 'h'}<path d="M2 30H26" stroke="var(--score-line)" />{/if}
        {:else}
          <path transform="translate(4 50) scale(.04 -.04)" fill="var(--score-note)" d={g[n.kind === 'e' ? 'q' : n.kind]} />
          {#if n.kind !== 'w'}<path d="M15.2 49V14" stroke="var(--score-note)" stroke-width="1.5" />{/if}
        {/if}
      </svg>
      <b class={{ rest: n.rest, ok: verdicts[i] === 'ok', no: !!verdicts[i] && verdicts[i] !== 'ok' }} style:left="{pc(n.at)}%" style:width="calc({pc(n.len)}% - 4px)">{verdicts[i] === 'ok' ? '' : (verdicts[i] ?? '')}</b>
    {/each}
  {/if}
  {#if playhead !== null}<i style:transform="translateX({playhead * width}px)"></i>{/if}
</div>
