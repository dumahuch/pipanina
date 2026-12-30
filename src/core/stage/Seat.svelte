<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Action, Stage } from './stage.svelte';
  import Board from './Board.svelte';
  import Overview from './Overview.svelte';

  /** Вид с места пианиста: клавиши внизу, одна фраза на лаке, по краям «Послушать» и «Дальше». */
  interface Props {
    stage: Stage;
    /** чем сейчас заняты: для чтения с экрана */
    label: string;
    left: Snippet;
    right?: Snippet;
    line?: Snippet;
    children: Snippet;
    play?: Action;
    next?: Action;
    paused?: boolean;
    /** что лежит на лаке позади слов: падающие струны */
    behind?: Snippet;
    /** особый вид экрана */
    kind?: string;
  }
  const { stage, label, left, right, line, children, play, next, paused = false, behind, kind }: Props = $props();

  function arrow(e: KeyboardEvent) {
    if (paused || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input,textarea,pre')) return;
    if (e.key === 'ArrowLeft') play?.run();
    if (e.key === 'ArrowRight') next?.run();
  }
</script>

{#snippet edge()}
  <svg class="edge" viewBox="0 0 34 30" aria-hidden="true"><path d="M1 1h9v28h-9z" fill="var(--white)" /><path d="M12.5 1h9v28h-9zM24 1h9v28h-9z" fill="var(--veil)" /></svg>
{/snippet}

<svelte:window onkeydown={arrow} />

<main class={['seat', kind, { dim: stage.dim }]} aria-label={label}>
  <div class="lacquer"></div>
  <!-- на паузе кнопки и клавиши не отвечают -->
  <div class="through" inert={paused}><Board {stage} /></div>
  {#if stage.dim}<div class="breath"></div>{/if}
  {@render behind?.()}
  {@render line?.()}
  <div class="top">
    <div class="words">{@render left()}</div>
    <Overview outside={stage.outside} shift={stage.shift} />
    <div class="now">{@render right?.()}</div>
  </div>
  <div class="say">{@render children()}</div>
  <div class="ends" inert={paused}>
    {#if play}<button onclick={play.run}>{@render edge()}<span>{play.label}</span></button>{:else}<span></span>{/if}
    {#if next}<button class="onward" onclick={(e) => e.detail < 2 && next.run()}><span>{next.label}</span>{@render edge()}</button>{/if}
  </div>
</main>
