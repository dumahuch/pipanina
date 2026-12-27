<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { app, type PlayChoice } from '../../core/app.svelte';
  import { keys } from '../../core/io/keys';
  import { midi } from '../../core/io/midi.svelte';
  import { edgePress } from '../../core/stage/edges';
  import { HIGH, LOW } from '../../core/stage/geometry';
  import Seat from '../../core/stage/Seat.svelte';
  import { Stage } from '../../core/stage/stage.svelte';
  import Falls from './Falls.svelte';
  import { pieceById, type Piece } from './library';
  import type { Opened } from './open-score';
  import { Player } from './player.svelte';
  import { easyTempo, shiftFor } from './score';
  import Sheet from './Sheet.svelte';

  const { id }: { id: string } = $props();
  const stage = new Stage();
  stage.german = app.german;
  let piece = $state.raw<Piece | null>(null);
  let player = $state.raw<Player | null>(null);
  let lost = $state('');
  const view = $derived(app.play.view);

  function opened({ score }: Opened) {
    stage.shift = shiftFor(score.notes, LOW, HIGH);
    const p = new Player(score, stage, { mode: app.play.mode, hand: app.play.hand, cue: app.play.cue, bpm: app.play.bpm[id] ?? easyTempo(score.bpm) });
    // руки, которой в пьесе нет, не бывает и в выборе
    if (!score.notes.some(p.mine)) p.set({ hand: 'both' });
    stage.owner = p.owner;
    player = p;
  }
  const keep = (change: Partial<PlayChoice>) => app.set('play', { ...app.play, ...change });
  // темп меняет и человек, и сама игра после чистого прохода
  $effect(() => {
    const bpm = player?.bpm;
    if (bpm) untrack(() => app.play.bpm[id] !== bpm && keep({ bpm: { ...app.play.bpm, [id]: bpm } }));
  });
  /** Обычно хватает одного нажатия; если не вышло, причину объясняет экран проверки. */
  async function connect() {
    await midi.connect();
    if (!midi.connected) app.go({ name: 'check' });
  }
  function faster(by: number) {
    if (player) player.set({ bpm: Math.min(240, Math.max(20, player.bpm + by)) });
  }

  onMount(() => {
    pieceById(id).then(
      (p) => (p ? (piece = p) : (lost = 'Такой пьесы здесь нет.')),
      () => (lost = 'Не получилось прочитать ноты.'),
    );
    const off = keys.on((e) => {
      if (!player || edgePress(e, stage, example, player.onward ?? undefined)) return;
      player.key(e);
    });
    const hidden = () => document.hidden && player?.running && player.stop();
    document.addEventListener('visibilitychange', hidden);
    return () => {
      off();
      document.removeEventListener('visibilitychange', hidden);
      player?.leave();
      stage.clear();
    };
  });
  /** идёт игра в падающем виде: на лаке остаются только струны */
  const flow = $derived(!!player && view === 'falls' && (!!player.running || (player.mode === 'wait' && player.begun && !player.done)));
  const example = $derived(player ? (player.running ? { label: 'Остановить', run: player.stop } : { label: 'Послушать', run: player.listen }) : undefined);
  const twoHands = $derived(!!player && player.score.notes.some((x) => x.hand === 'l') && player.score.notes.some((x) => x.hand === 'r'));
  const HANDS = [['l', 'Левая'], ['both', 'Обе'], ['r', 'Правая']] as const;
  const MODES = [['wait', 'Ждать меня'], ['tempo', 'По счёту']] as const;
  const VIEWS = [['notes', 'Ноты'], ['falls', 'Падающие']] as const;
  /** номера тактов: на длинной пьесе не каждый */
  const every = $derived(!player ? 1 : player.score.bars.length <= 24 ? 1 : player.score.bars.length <= 60 ? 4 : 10);
</script>

{#if lost}
  <main class="page">
    <h1>{lost}</h1>
    <div class="actions"><button class="press" onclick={() => app.go({ name: 'pieces' })}>Все пьесы</button></div>
  </main>
{:else}
  <Seat {stage} label={piece?.title ?? 'Пьеса'} play={flow ? undefined : example} next={flow ? undefined : (player?.onward ?? undefined)} kind={flow ? 'play flow' : 'play'}>
    {#snippet behind()}{#if player && view === 'falls'}<Falls {player} shift={stage.shift} {flow} />{/if}{/snippet}
    {#snippet left()}
      <button onclick={() => app.go({ name: 'pieces' })}>Назад</button>
      {#if flow}<button onclick={player!.stop}>Остановить</button>
      {:else}{#each VIEWS as [v, label] (v)}<button aria-pressed={view === v} onclick={() => keep({ view: v })}>{label}</button>{/each}{/if}
    {/snippet}
    {#snippet right()}
      <span class="name">{piece?.title ?? ''}</span>
      {#if !midi.connected}<button class="soft" onclick={() => void connect()}>Подключить пианино</button>{/if}
    {/snippet}
    <div class="phrase long" aria-live="polite">
      <h1>{player ? stage.big : 'Открываю ноты…'}</h1>
      <p>{stage.small}</p>
    </div>
    {#if player}
      <div class="words controls" inert={!!player.running}>
        <div role="group" aria-label="Как играем">{#each MODES as [m, label] (m)}<button aria-pressed={player.mode === m} onclick={() => (player!.set({ mode: m }), keep({ mode: m }))}>{label}</button>{/each}</div>
        {#if twoHands}<div role="group" aria-label="Какой рукой">{#each HANDS as [h, label] (h)}<button aria-pressed={player.hand === h} onclick={() => (player!.set({ hand: h }), keep({ hand: h }))}>{label}</button>{/each}</div>{/if}
        <div role="group" aria-label="Темп"><button aria-label="Медленнее" onclick={() => faster(-5)}>−</button><output>Темп {player.bpm}</output><button aria-label="Быстрее" onclick={() => faster(5)}>+</button></div>
        <button aria-pressed={player.cue} onclick={() => (player!.set({ cue: !player!.cue }), keep({ cue: player!.cue }))}>Подсказка</button>
        {#if player.loop}<button onclick={player.whole}>Вся пьеса</button>{/if}
      </div>
      <div class="bars" role="group" aria-label="Такты: нажми, чтобы повторять" inert={!!player.running}>
        {#each player.slips as s, b (b)}
          <button aria-label="Такт {b + 1}" aria-pressed={!!player.loop && b >= player.loop[0] && b <= player.loop[1]} class={{ here: b === player.bar, bad: s.bad, slow: s.slow }} title={s.bad ? `Ошибок: ${s.bad}` : s.slow ? 'Долгая пауза' : undefined} onclick={() => player!.pickBar(b)}>{b % every === 0 ? b + 1 : ''}</button>
        {/each}
      </div>
    {/if}
    {#if piece}<Sheet xml={piece.xml} {player} hidden={view === 'falls'} onopen={opened} onfail={() => (lost = 'Эти ноты не открылись.')} />{/if}
  </Seat>
{/if}
