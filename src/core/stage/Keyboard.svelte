<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '../app.svelte';
  import { isWhite, letter, noteName } from '../music/notes';
  import { ghosts, keys as input, type Source } from '../io/keys';
  import type { Brick, Mark, RollNote } from './stage.svelte';

  interface Props {
    lo?: number;
    marks?: Record<number, Mark>;
    bricks?: Brick[];
    dots?: { n: number; text: string }[];
    roll?: RollNote[] | null;
    rollPos?: number;
    names?: 'all' | 'syllables' | 'none';
  }
  const { lo = 60, marks = {}, bricks = [], dots = [], roll = null, rollPos = 0, names = 'all' }: Props = $props();

  // 12 белых клавиш, 20 полутонов. Струна каждой клавиши стоит точно над ней.
  const WHITE = 100 / 12;
  const COL = (WHITE * 7) / 12;
  const range = $derived(Array.from({ length: 20 }, (_, i) => lo + i));
  const whitesBefore = (from: number, n: number) => {
    let k = 0;
    for (let i = from; i < n; i++) if (isWhite(i)) k++;
    return k;
  };
  const x = (n: number) => (n - lo + 0.5) * COL;
  /** середина самой клавиши: туда спускаются полосы */
  const middle = (n: number) => (isWhite(n) ? (whitesBefore(lo, n) + 0.5) * WHITE : x(n));

  let board: HTMLElement;
  const key = (n: number) => board?.querySelector<HTMLElement>(`[data-n="${n}"]`);
  const ring = (n: number) => {
    const s = board?.querySelector<HTMLElement>(`[data-s="${n}"]`);
    if (!s) return;
    s.classList.remove('ring');
    void s.offsetWidth;
    s.classList.add('ring');
  };
  let outside = $state<number | null>(null);

  // Нажатие показываем сразу, мимо обновления остального экрана.
  onMount(() => {
    const lit = new Map<number, ReturnType<typeof setTimeout>>();
    const stop = [
      input.on((e) => {
        if (e.type === 'pedal') return;
        key(e.n)?.classList.toggle('down', e.type === 'on');
        if (e.type === 'on') {
          ring(e.n);
          outside = e.n < lo || e.n > lo + 19 ? e.n : null;
        }
      }),
      ghosts.on(({ n, ms }) => {
        const k = key(n);
        ring(n);
        if (!k) return;
        clearTimeout(lit.get(n));
        k.classList.add('ghost');
        lit.set(n, setTimeout(() => k.classList.remove('ghost'), Math.max(120, ms * 0.85)));
      }),
    ];
    return () => stop.forEach((f) => f());
  });

  const fingers = new Map<number, number>();
  function down(e: PointerEvent) {
    const n = Number((e.target as HTMLElement).closest<HTMLElement>('[data-n]')?.dataset.n);
    if (!n || e.button !== 0) return;
    e.preventDefault();
    fingers.set(e.pointerId, n);
    const src: Source = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    input.emit({ type: 'on', n, vel: 0, t: performance.now(), src });
  }
  function up(e: PointerEvent) {
    const n = fingers.get(e.pointerId);
    if (n === undefined) return;
    fingers.delete(e.pointerId);
    input.emit({ type: 'off', n, t: performance.now(), src: e.pointerType === 'mouse' ? 'mouse' : 'touch' });
  }
  /** Enter или пробел на выбранной клавише */
  function click(e: MouseEvent) {
    const n = Number((e.target as HTMLElement).closest<HTMLElement>('[data-n]')?.dataset.n);
    if (!n || e.detail !== 0) return;
    input.emit({ type: 'on', n, vel: 0, t: performance.now(), src: 'mouse' });
    setTimeout(() => input.emit({ type: 'off', n, t: performance.now(), src: 'mouse' }), 550);
  }

  // карта всей клавиатуры
  const OCTAVES = [[24, 'контроктава'], [36, 'большая'], [48, 'малая'], [60, 'первая'], [72, 'вторая'], [84, 'третья'], [96, 'четвёртая']] as const;
  const first = $derived(isWhite(app.range[0]) ? app.range[0] : app.range[0] - 1);
  const last = $derived(app.range[1]);
  const wide = $derived(whitesBefore(first, last + 1) * 20);
  const at = (n: number) => whitesBefore(first, n) * 20;
  const MAP = { on: 'var(--brass)', lo: 'var(--steel)', hint: 'var(--brass-light)', 'hint-l': 'var(--steel)', bad: 'var(--miss)' };
  const fill = (n: number, base: string) => (n === outside ? 'var(--brass)' : marks[n] ? MAP[marks[n]] : base);
  const ROW = 34;
</script>

<svelte:window onpointerup={up} onpointercancel={up} />

<div class="board" bind:this={board}>
  <div class={['air', { tall: !!roll, bare: !roll && !bricks.length && !dots.length }]} aria-hidden="true">
    {#each range as n (n)}<u data-s={n} style:left="{x(n)}%"></u>{/each}
    {#if roll}
      <div class="roll" style:transform="translateY({rollPos * ROW}px)">
        {#each roll as r, i (i)}
          <b class={[r.hand, { gone: i < rollPos }]} style:left="{middle(r.n) - WHITE * 0.42}%" style:width="{WHITE * 0.84}%" style:bottom="{i * ROW + 4}px" style:height="{ROW - 5}px">{r.finger}</b>
        {/each}
      </div>
    {/if}
    {#each bricks as b, i (i)}
      <b class={b.color} style:left="{x(b.a)}%" style:width="{(b.b - b.a) * COL}%" style:bottom="{b.y}%">{b.text}</b>
    {/each}
    {#each dots as d (d.n)}<i style:left="{middle(d.n)}%">{d.text}</i>{/each}
  </div>
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="keys names-{names}" role="group" aria-label="Клавиши" onpointerdown={down} onclick={click} oncontextmenu={(e) => e.preventDefault()}>
    {#each range as n (n)}
      {#if isWhite(n)}
        <button class="w {marks[n] ?? ''}" data-n={n} style:left="{whitesBefore(lo, n) * WHITE}%" style:width="{WHITE}%" aria-label={names === 'none' ? 'белая клавиша' : noteName(n)}>
          <span>{noteName(n)}</span><small>{letter(n, app.german)}</small>
        </button>
      {:else}
        <button class="k {marks[n] ?? ''}" data-n={n} style:left="{(n - lo) * COL}%" style:width="{COL}%" aria-label="чёрная клавиша"></button>
      {/if}
    {/each}
  </div>
  <div class="mini" role="img" aria-label="Вся клавиатура: светлым показан крупный кусок">
    <svg viewBox="0 0 {wide} 60" preserveAspectRatio="none">
      {#each Array.from({ length: last - first + 1 }, (_, i) => first + i) as n (n)}
        {#if isWhite(n)}<rect x={at(n) + 0.8} width="18.4" height="60" fill={fill(n, 'var(--ivory)')} opacity={(n >= lo && n <= lo + 19) || n === outside ? 1 : 0.34} />{/if}
      {/each}
      {#each Array.from({ length: last - first + 1 }, (_, i) => first + i) as n (n)}
        {#if !isWhite(n)}<rect x={at(n) - 6} width="12" height="36" fill={fill(n, 'var(--lacquer-0)')} />{/if}
      {/each}
    </svg>
    <p>
      {#each OCTAVES as [n, name] (n)}
        {#if n >= first && n + 6 <= last}<span class={{ in: n >= lo && n < lo + 19 }} style:left="{(at(n) / wide) * 100}%" style:width="{(140 / wide) * 100}%">{name}</span>{/if}
      {/each}
    </p>
  </div>
</div>
