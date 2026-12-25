<script lang="ts">
  import { app } from '../../core/app.svelte';
  import { STEPS, stepById } from '../session';
  import { count } from '../../core/music/notes';
  import { LESSONS, makeLesson } from '../lessons';
  import { allSessions, type SessionRecord } from '../../core/io/store';

  const step = $derived(stepById(app.step));
  let past = $state<SessionRecord[]>([]);
  allSessions().then(
    (list) => (past = list),
    () => (app.trouble = 'Не получилось прочитать историю. Обнови страницу.'),
  );
  const fresh = () => {
    app.set('unfinished', null);
    app.starting = true;
    app.go({ name: 'session' });
  };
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
      {#if app.unfinished}
        <button class="go big-go" onclick={() => app.go({ name: 'session' })}>Продолжить занятие</button>
        <button onclick={fresh}>Начать новое</button>
      {:else}
        <button class="go big-go" onclick={fresh}>Начать занятие</button>
      {/if}
      <div class="seg" role="group" aria-label="Сколько минут">
        {#each [20, 30] as const as m (m)}<button aria-pressed={app.minutes === m} onclick={() => app.set('minutes', m)}>{m} минут</button>{/each}
      </div>
    </div>
    {#if app.unfinished}<p class="soft">Занятие прервано на {Math.max(1, Math.round(app.unfinished.record.sec / 60))}-й минуте, продолжится с той же части.</p>
    {:else if app.variant > 0}<p class="soft">Продолжим с упражнения «{step.variants[app.variant]?.title}».</p>{/if}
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
  <details class="soft about">
    <summary>О приложении и благодарности</summary>
    <p>Код Пипанины открыт под лицензией MIT: <a href="https://github.com/dumahuch/pipanina" target="_blank" rel="noreferrer">github.com/dumahuch/pipanina</a>.</p>
    <p>Записи рояля: Salamander Grand Piano V3, Alexander Holm, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>. Укорочены, сведены в моно и сжаты.</p>
    <p>Нотные знаки Bravura (Steinberg), шрифты Old Standard TT и Golos Text: SIL OFL 1.1.</p>
    <p>Приложение собрано на Svelte и Tauri. Все авторы и тексты лицензий перечислены в файле THIRD-PARTY-NOTICES.txt: он лежит в репозитории и в папке программы.</p>
  </details>
</main>
