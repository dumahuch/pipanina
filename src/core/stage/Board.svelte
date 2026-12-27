<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '../app.svelte';
  import { isWhite, letter, noteName, type Hand } from '../music/notes';
  import { ALL as EVERY, ghosts, keys as input, type Source } from '../io/keys';
  import { across, FELT, HIGH, KEYS, keysUrl, LOW, onBoard, PRESSED } from './geometry';
  import { startGlow } from './glow';
  import type { Stage } from './stage.svelte';

  const { stage }: { stage: Stage } = $props();

  // картинка знает три октавы 48..83; какие это клавиши на самом деле, говорит stage.shift
  const real = (k: number) => k + stage.shift;
  const seen = (n: number) => onBoard(n - stage.shift);
  const ALL = Array.from({ length: HIGH - LOW + 1 }, (_, i) => LOW + i);
  // чёрные рисуются поверх белых
  const ORDER = [...ALL.filter(isWhite), ...ALL.filter((n) => !isWhite(n))];
  const hand = (n: number): Hand => stage.hand ?? stage.owner?.(n) ?? (n < 60 ? 'l' : 'r');
  const tint = (n: number) => {
    const m = stage.marks[n];
    return m === 'bad' ? 'bad' : m === 'on' ? 'r' : m === 'lo' ? 'l' : hand(n);
  };
  const paint = (k: number) => `url(#${isWhite(k) ? 'k' : 'kb'}-${tint(real(k))})`;
  const labelled = (n: number) => isWhite(n) && (stage.names !== 'marked' || !!stage.marks[n] || stage.fingers.some((f) => f.n === n));
  const DOTS = { hint: 'r', 'hint-l': 'l', ref: 'ref', bad: 'bad' } as const;
  const dots = $derived(ALL.flatMap((k) => {
    const n = real(k);
    const m = stage.marks[n];
    return m && m in DOTS ? [{ n: k, kind: DOTS[m as keyof typeof DOTS] }] : [];
  }));
  /** на узком экране видна часть клавиш вокруг рабочей руки */
  const center = $derived((KEYS[stage.lo]!.lx + KEYS[stage.lo + 19]!.lx) / 2);

  let board: HTMLElement;
  let canvas: HTMLCanvasElement;

  // Нажатие показываем сразу, мимо обновления остального экрана.
  onMount(() => {
    const glow = startGlow(canvas);
    const lit = new Map<number, ReturnType<typeof setTimeout>>();
    const show = (n: number, on: boolean, vel = 0) => {
      if (!seen(n)) return;
      const k = n - stage.shift;
      if (on) board.querySelectorAll(`[data-k="${k}"] polygon`).forEach((el) => el.setAttribute('fill', paint(k)));
      for (const el of board.querySelectorAll(`[data-p="${k}"],[data-k="${k}"]`)) el.classList.toggle('down', on);
      if (on) glow.on(n, KEYS[k]!.fx, hand(n), vel ? 0.6 + (vel / 127) * 0.7 : 1);
      else glow.off(n);
    };
    const stop = [
      input.on((e) => {
        if (e.type === 'pedal') return;
        clearTimeout(lit.get(e.n));
        lit.delete(e.n);
        show(e.n, e.type === 'on', e.type === 'on' ? e.vel : 0);
        if (e.type === 'on') stage.outside = seen(e.n) ? null : e.n;
      }),
      ghosts.on(({ n, ms }) => {
        if (n === EVERY) {
          for (const [k, id] of lit) {
            clearTimeout(id);
            show(k, false);
          }
          return lit.clear();
        }
        clearTimeout(lit.get(n));
        show(n, false);
        show(n, true);
        lit.set(n, setTimeout(() => (lit.delete(n), show(n, false)), Math.max(120, ms * 0.9)));
      }),
    ];
    return () => {
      stop.forEach((f) => f());
      lit.forEach(clearTimeout);
      glow.stop();
    };
  });

  const fingers = new Map<number, number>();
  const keyOf = (e: Event) => Number((e.target as Element).closest<SVGElement>('[data-n]')?.dataset.n);
  function down(e: PointerEvent) {
    const n = keyOf(e);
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
  function press(e: KeyboardEvent) {
    const n = keyOf(e);
    if (!n || e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    input.emit({ type: 'on', n, vel: 0, t: performance.now(), src: 'mouse' });
    setTimeout(() => input.emit({ type: 'off', n, t: performance.now(), src: 'mouse' }), 550);
  }
  const pc = (x: number) => `${x * 100}%`;
</script>

<svelte:window onpointerup={up} onpointercancel={up} />

<div class="board" bind:this={board} style:background-image="url({keysUrl})" style:--c={center}>
  {#each ALL as n (n)}
    <img data-p={n} src={PRESSED[n]} alt="" style:left={pc(KEYS[n]!.c[0]!)} style:top={pc(KEYS[n]!.c[1]!)} style:width={pc(KEYS[n]!.c[2]!)} />
  {/each}
  <canvas bind:this={canvas} style:bottom={pc(1 - FELT)}></canvas>
  <!-- цвет ложится на картинку умножением у белых и осветлением у чёрных; смешивается весь рисунок целиком, иначе Firefox красит сплошь -->
  {#each [true, false] as white (white)}
    <svg class={['tint', { white }]} viewBox="0 0 2400 1250" aria-hidden="true">
      <defs>
        {#each [['l', '#ee8f52', '#f3c9ad'], ['r', '#7fb6df', '#cfe2ef'], ['bad', '#d9788a', '#f0c3cb']] as const as [id, deep, pale] (id)}
          {#if white}
            <linearGradient id="k-{id}" gradientUnits="userSpaceOnUse" x1="0" y1="655" x2="0" y2="1148">
              <stop offset=".045" stop-color="#fff" /><stop offset=".046" stop-color={deep} /><stop offset="1" stop-color={pale} />
            </linearGradient>
          {:else}
            <linearGradient id="kb-{id}" gradientUnits="userSpaceOnUse" x1="0" y1="655" x2="0" y2="980">
              <stop offset=".068" stop-color="#000" /><stop offset=".069" stop-color={deep} /><stop offset="1" stop-color={deep} stop-opacity=".25" />
            </linearGradient>
          {/if}
        {/each}
      </defs>
      {#each ALL.filter((x) => isWhite(x) === white) as n (n)}
        {const fill = $derived(paint(n))}
        <g data-k={n} class={stage.marks[real(n)]}><polygon class="rest" points={KEYS[n]!.poly} {fill} /><polygon class="deep" points={KEYS[n]!.down} {fill} /></g>
      {/each}
    </svg>
  {/each}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <svg class="keys" viewBox="0 0 2400 1250" role="group" aria-label="Клавиши" onpointerdown={down} onkeydown={press} oncontextmenu={(e) => e.preventDefault()}>
    {#each ORDER as n (n)}
      <polygon class="hit" data-n={real(n)} points={KEYS[n]!.poly} role="button" tabindex="0" aria-label={!isWhite(n) ? 'чёрная клавиша' : stage.names === 'none' ? 'белая клавиша' : noteName(n)} />
    {/each}
  </svg>
  {#if stage.names !== 'none'}
    {#each ALL.filter((k) => labelled(real(k))) as n (n)}
      <div class="lab" style:left={pc(KEYS[n]!.lx)} style:top={pc(KEYS[n]!.ly)}>{noteName(n)}{#if stage.names !== 'syllables'}<small>{letter(n, app.german)}</small>{/if}</div>
    {/each}
  {/if}
  {#each dots as d (d.n)}<div class="fing dot {d.kind}" style:left={pc(KEYS[d.n]!.lx)} style:top={pc(KEYS[d.n]!.fy)}>{d.kind === 'bad' ? '×' : ''}</div>{/each}
  {#each stage.fingers.filter((f) => seen(f.n)) as f (f.n)}
    {const at = $derived(KEYS[f.n - stage.shift]!)}
    <div class={['fing', f.hand, { next: f.next, gone: f.gone }]} data-n={f.n} data-finger={f.n} style:left={pc(at.lx)} style:top={pc(at.fy)}>{f.finger}</div>
  {/each}
  {#each stage.bricks as b, i (i)}
    <div class={['group', { high: b.high }]} style:left={pc(across(b.a))} style:width={pc(across(b.b) - across(b.a))} style:bottom={pc(1 - FELT)}>{b.text}</div>
  {/each}
</div>
