<script lang="ts">
  import { app } from '../../core/app.svelte';
  import { STRINGS } from '../../core/stage/geometry';
  import Royal from '../../core/stage/Royal.svelte';
  import { LESSONS, makeLesson } from '../lessons';
  import { STEPS } from '../session';
  import { PATH } from './stages';

  let at = $state(0);
  const stage = $derived(PATH[at]!);
  const lessons = LESSONS.map((id) => ({ id, tab: makeLesson(id).tab }));
  const height = ([a, b]: readonly [number, number]) => (STRINGS[a]![0]![1] + STRINGS[b - 1]![0]![1]) / 2;
  function pick(id: number) {
    app.set('step', id);
    app.set('variant', 0);
    app.go({ name: 'home' });
  }
</script>

<main class="above path">
  <Royal lit={stage.strings}>
    <div class="stages">
      {#each PATH as s, i (s.title)}<button aria-pressed={i === at} style:top="{height(s.strings) * 100}%" onclick={() => (at = i)}>{s.title}</button>{/each}
    </div>
  </Royal>
  <div class="top">
    <div class="words"><button onclick={() => app.go({ name: 'home' })}>Назад</button></div>
    <span class="soft">Ты на первой ступени, шаг {app.step} из {STEPS.length}</span>
  </div>
  <div class="about">
    <div class="pick words">{#each PATH as s, i (s.title)}<button aria-pressed={i === at} onclick={() => (at = i)}>{s.title}</button>{/each}</div>
    <h1 class="sr">Весь путь</h1>
    <p>{stage.about}</p>
    {#if at === 0}
      <div class="words steps"><span>Шаги для рук:</span>{#each STEPS as s (s.id)}<button aria-current={s.id === app.step ? 'step' : undefined} onclick={() => pick(s.id)}>{s.title}</button>{/each}</div>
      <div class="words lessons"><span>Уроки:</span>{#each lessons as l (l.id)}<button onclick={() => app.go({ name: 'lesson', id: l.id })}>{l.tab}</button>{/each}</div>
    {:else}
      <p class="soft small">Руки: {stage.hands}.</p>
      <p class="soft small">Теория: {stage.theory}.</p>
      <p class="soft small">Этой ступени в приложении пока нет.</p>
    {/if}
  </div>
</main>
