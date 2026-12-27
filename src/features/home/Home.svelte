<script lang="ts">
  import { app } from '../../core/app.svelte';
  import { midi } from '../../core/io/midi.svelte';
  import Royal from '../../core/stage/Royal.svelte';
  import { stepById } from '../session';
  import { PATH } from './stages';

  const step = $derived(stepById(app.step));
  const fresh = () => {
    app.set('unfinished', null);
    app.starting = true;
    app.go({ name: 'session' });
  };
</script>

<main class="above home">
  <Royal lit={PATH[0]!.strings} />
  <div class="top">
    <b>Пипанина</b>
    <button class="soft" onclick={() => app.go({ name: 'check' })}>{midi.connected ? 'Пианино подключено' : 'Подключить пианино'}</button>
  </div>
  <div class="side">
    <h1>{step.title}</h1>
    <p class="soft">{step.about}</p>
    {#if app.unfinished}
      <button class="press" onclick={() => app.go({ name: 'session' })}>Продолжить</button>
      <div class="words"><button onclick={fresh}>Начать новое занятие</button></div>
      <p class="soft small">Занятие прервано на {Math.max(1, Math.round(app.unfinished.record.sec / 60))}-й минуте, продолжится с той же части.</p>
    {:else}
      <button class="press" onclick={fresh}>Начать</button>
      <div class="words" role="group" aria-label="Сколько минут">
        {#each [20, 30] as const as m (m)}<button aria-pressed={app.minutes === m} onclick={() => app.set('minutes', m)}>{m} минут</button>{/each}
      </div>
      {#if app.variant > 0}<p class="soft small">Продолжим с упражнения «{step.variants[app.variant]?.title}».</p>{/if}
    {/if}
    {#if !app.keeps}<p class="warn">Браузер не разрешил хранить историю. После закрытия страницы она пропадёт.</p>{/if}
  </div>
  <nav class="foot words">
    <button onclick={() => app.go({ name: 'pieces' })}>Пьесы</button>
    <button onclick={() => app.go({ name: 'path' })}>Весь путь</button>
    <button onclick={() => app.go({ name: 'history' })}>Прошлые занятия</button>
    <button onclick={() => app.go({ name: 'settings' })}>Настройки</button>
  </nav>
</main>
