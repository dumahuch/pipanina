<script lang="ts">
  import { onMount } from 'svelte';
  import glyphs from '../../core/assets/glyphs.json';
  import { placeAt, openScore, type Opened } from './open-score';
  import type { Player } from './player.svelte';

  /** Ноты одной строкой. Строка стоит, пока идёт игра, и перелистывается, когда место подходит к правому краю. */
  interface Props {
    xml: string;
    player: Player | null;
    hidden: boolean;
    onopen: (o: Opened) => void;
    onfail: () => void;
  }
  const { xml, player, hidden, onopen, onfail }: Props = $props();
  let host: HTMLElement;
  let strip: HTMLElement;
  let band = $state.raw<HTMLElement>();
  let width = $state(0);
  let height = $state(0);
  let opened = $state.raw<Opened | null>(null);
  const g = glyphs as Record<string, string>;

  const box = $derived(opened?.drawing.box ?? { y: 0, h: 100, w: 100 });
  const scale = $derived(Math.min(height / box.h || 1, 1.9));
  const drop = $derived((height - box.h * scale) / 2 - box.y * scale);
  let off = $state(0);

  onMount(() => {
    let gone = false;
    openScore(host, xml).then(
      (o) => {
        if (gone) return;
        opened = o;
        onopen(o);
      },
      (e) => {
        console.info('Ноты не открылись', e);
        if (!gone) onfail();
      },
    );
    return () => (gone = true);
  });

  // положение меняется каждый кадр, поэтому пишем его прямо в стиль
  $effect(() => {
    if (!player || !opened || !band) return;
    const { track, bars, box: b } = opened.drawing;
    const [s, w, line] = [scale, width, band];
    const max = Math.max(0, b.w * s - w);
    const see = (at: number) => {
      const x = placeAt(track, at) * s;
      line.style.transform = `translateX(${x}px)`;
      const bar = bars[player.bar]!;
      const right = (bar.x + bar.w) * s;
      if (x - off > w * 0.7 || x - off < w * 0.06 || (right - off > w && bar.w * s < w * 0.6)) {
        const next = Math.min(max, Math.max(0, bar.x * s - w * 0.09));
        if (Math.abs(next - off) > 1) off = next;
      }
    };
    player.views.add(see);
    player.wake();
    return () => void player.views.delete(see);
  });
  $effect(() => {
    if (!player || !opened) return;
    const { looks } = player;
    // эффект должен помнить и о смене руки или отрывка
    player.score.notes.forEach((x, i) => {
      const dim = !player.mine(x) || !player.inside(x);
      for (const el of opened!.drawing.parts[i]!) {
        const name = `${x.hand} ${looks[i] === 'now' ? 'due' : looks[i]}${dim ? ' dim' : ''}`;
        if (el.dataset.look !== name) {
          el.classList.remove('l', 'r', 'due', 'done', 'miss', 'dim');
          el.classList.add(...name.split(' ').filter(Boolean));
          el.dataset.look = name;
        }
      }
    });
  });
  function click(e: MouseEvent) {
    if (!opened || !player || player.running) return;
    const x = (e.clientX - strip.getBoundingClientRect().left) / scale;
    const b = opened.drawing.bars.findIndex((q) => x >= q.x && x < q.x + q.w);
    if (b >= 0) player.pickBar(b);
  }
  const clefs = $derived(opened && player ? opened.drawing.bars[player.bar]!.clefs : []);
  const chosen = $derived.by(() => {
    if (!opened || !player?.loop) return null;
    const { bars } = opened.drawing;
    const [a, b] = [bars[player.loop[0]]!, bars[player.loop[1]]!];
    return { x: a.x * scale, w: (b.x + b.w - a.x) * scale };
  });
</script>

<!-- такт выбирают и с клавиатуры: в полосе тактов над нотами -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class={['sheet', { hidden }]} bind:clientWidth={width} bind:clientHeight={height} onclick={click}>
  <div class="strip" bind:this={strip} style:transform="translateX({-off}px)">
    {#if chosen}<i class="chosen" style:left="{chosen.x}px" style:width="{chosen.w}px"></i>{/if}
    {#if player}<i class="band" bind:this={band} style:width="{26 * scale}px" style:margin-left="{-6 * scale}px"></i>{/if}
    <div class="ink" bind:this={host} style:transform="translateY({drop}px) scale({scale})"></div>
  </div>
  {#if off > 0 && opened}
    <svg class="clefs" width={62 * scale} {height} viewBox="0 {-drop / scale} 62 {height / scale}" aria-hidden="true">
      {#each clefs as c, i (i)}{#if c}<path transform="translate(8 {opened.drawing.staves[i]! + (5 - c.line) * 10}) scale(.04 -.04)" fill="var(--score-note)" d={g[c.bass ? 'fclef' : 'clef']} />{/if}{/each}
    </svg>
  {/if}
</div>
