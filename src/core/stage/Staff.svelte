<script lang="ts">
  import glyphs from '../assets/glyphs.json';
  import { degree } from '../music/notes';
  import type { StaffView } from './stage.svelte';

  const { view }: { view: StaffView } = $props();
  const Z = 0.048;
  const Y = (d: number) => 92 - (d - 2) * 6;
  const low = $derived(view.clef === 'g' ? 2 : -10);
  const top = $derived(view.clef === 'g' ? 18 : 98);
  const single = $derived(view.steps.length === 1);
  const gap = $derived(view.gap ?? 36);

  interface Head {
    x: number;
    y: number;
    d: number;
    glyph: string;
    stem: boolean;
    up: boolean;
    i: number;
  }
  const drawn = $derived.by(() => {
    const heads: Head[] = [];
    const bars: number[] = [];
    let x = single ? 104 : view.meter ? 86 : 60;
    view.steps.forEach((s, i) => {
      if (i && s.bar !== view.steps[i - 1]!.bar) {
        bars.push(x - 6);
        x += 10;
      }
      for (const [n, len] of s.notes) {
        const d = degree(n);
        heads.push({ x, y: Y(d), d, glyph: len === 4 ? 'w' : len === 2 ? 'h' : 'q', stem: len > 0 && len < 4, up: d < low + 4, i });
      }
      x += gap;
    });
    return { heads, bars, width: single ? 220 : x + 4 };
  });
  const color = (i: number) =>
    single ? (view.clef === 'g' ? 'var(--score-right)' : 'var(--score-left)') : view.pos === undefined || i > view.pos ? 'var(--score-note)' : i < view.pos ? 'var(--score-done)' : view.clef === 'g' ? 'var(--score-right)' : 'var(--score-left)';
</script>

{#snippet glyph(name: string, x: number, y: number, fill = 'var(--score-note)')}
  <path transform="translate({x} {y}) scale({Z} {-Z})" {fill} d={(glyphs as Record<string, string>)[name]} />
{/snippet}

<svg class={['staff', { single }]} viewBox="0 {top} {drawn.width} 96" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Нотный стан">
  {#if view.pos !== undefined && drawn.heads[view.pos]}
    <rect x={drawn.heads[view.pos]!.x - 7} y={top + 2} width="28" height="92" rx="4" fill="var(--score-now)" />
  {/if}
  {#each [0, 2, 4, 6, 8] as k (k)}
    <path d="M4 {Y(low + k)}H{drawn.width - 4}" stroke={view.anchor === low + k ? 'var(--light)' : 'var(--score-line)'} stroke-width={view.anchor === low + k ? 2.6 : 1.1} />
  {/each}
  {@render glyph(view.clef === 'g' ? 'clef' : 'fclef', 8, Y(low + (view.clef === 'g' ? 2 : 6)))}
  {#if view.meter}{@render glyph(`t${view.meter}`, 46, Y(low + 6))}{@render glyph('t4', 46, Y(low + 2))}{/if}
  {#each drawn.bars as x (x)}<path d="M{x} {Y(low + 8)}V{Y(low)}" stroke="var(--score-line)" />{/each}
  {#each drawn.heads as h (h.i)}
    {#if h.d === 0}<path d="M{h.x - 6} {h.y}H{h.x + 20}" stroke={color(h.i)} stroke-width="1.4" />{/if}
    {@render glyph(h.glyph, h.x, h.y, color(h.i))}
    {#if h.stem}<path d="M{h.up ? h.x + 13.5 : h.x + 0.7} {h.y}V{h.up ? h.y - 40 : h.y + 40}" stroke={color(h.i)} stroke-width="1.5" />{/if}
  {/each}
</svg>
