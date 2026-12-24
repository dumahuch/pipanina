<script lang="ts">
  import { app } from '../app.svelte';
  import { STEPS, stepById } from '../core/steps';
  import { count } from '../core/notes';
  import { LESSONS, makeLesson } from '../lessons';
  import { allSessions, type SessionRecord } from '../io/store';

  const step = $derived(stepById(app.step));
  let past = $state<SessionRecord[]>([]);
  void allSessions().then((list) => (past = list));
  const lessons = LESSONS.map((id) => ({ id, tab: makeLesson(id).tab }));
  const pick = (id: number) => {
    app.set('step', id);
    app.set('variant', 0);
  };
</script>

<main class="home">
  <section class="today">
    <p class="over">Ступень 1, шаг {step.id} из {STEPS.length}</p>
    <h1>{step.title}</h1>
    <p class="lead">{step.about}</p>
    <div class="row">
      <button class="go big-go" onclick={() => app.go({ name: 'session' })}>Начать занятие</button>
      <div class="seg" role="group" aria-label="Сколько минут">
        {#each [20, 30] as const as m (m)}<button aria-pressed={app.minutes === m} onclick={() => app.set('minutes', m)}>{m} минут</button>{/each}
      </div>
    </div>
    {#if app.variant > 0}<p class="soft">Продолжим с упражнения «{step.variants[app.variant]?.title}».</p>{/if}
  </section>

  <section>
    <h2>Шаги для рук</h2>
    <ol class="steps">
      {#each STEPS as s (s.id)}
        <li><button aria-current={s.id === app.step ? 'step' : undefined} onclick={() => pick(s.id)}><b>{s.id}</b><span>{s.title}</span></button></li>
      {/each}
    </ol>
  </section>
  <section>
    <h2>Уроки теории</h2>
    <ul class="lessons">
      {#each lessons as l (l.id)}<li><button onclick={() => app.go({ name: 'lesson', id: l.id })}>{l.tab}</button></li>{/each}
    </ul>
  </section>
  <section class="foot">
    <button onclick={() => app.go({ name: 'history' })}>{past.length ? `История: ${count(past.length, 'занятие', 'занятия', 'занятий')}` : 'История и копия'}</button>
    <button aria-pressed={app.german} onclick={() => app.set('german', !app.german)}>Нота си: {app.german ? 'H, как в Германии' : 'B, международная'}</button>
    {#if !app.keeps}<p class="warn">Браузер не разрешил хранить историю. После закрытия страницы она пропадёт.</p>{/if}
  </section>
</main>
