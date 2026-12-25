<script lang="ts">
  import { app } from './core/app.svelte';
  import { midi } from './core/io/midi.svelte';
  import Check from './features/check/Check.svelte';
  import History from './features/history/History.svelte';
  import Home from './features/home/Home.svelte';
  import { LESSONS, LessonScreen } from './features/lessons';
  import { Session } from './features/session';
</script>

<div class="hall">
  <header>
    {#if app.route.name === 'home'}
      <b class="brand">Пипанина</b>
    {:else}
      <button class="quiet" onclick={() => app.go({ name: 'home' })}>‹ {app.route.name === 'session' ? 'На главную' : 'Назад'}</button>
    {/if}
    <span class="push"></span>
    {#if app.route.name !== 'check'}
      <button class="piano" data-on={midi.connected} onclick={() => app.go({ name: 'check' })}>
        {midi.connected ? 'Пианино подключено' : 'Подключить пианино'}
      </button>
    {/if}
  </header>
  {#if app.trouble}
    <div class="trouble" role="alert"><p>{app.trouble}</p><button onclick={() => (app.trouble = '')}>Понятно</button></div>
  {/if}
  {#if !app.ready}
    <main class="home"><p class="soft">Открываю занятия…</p></main>
  {:else}
    <svelte:boundary onerror={(e) => console.error(e)}>
      {#if app.route.name === 'check'}<Check />
      {:else if app.route.name === 'session'}<Session />
      {:else if app.route.name === 'history'}<History />
      {:else if app.route.name === 'lesson' && LESSONS.includes(app.route.id)}{#key app.route.id}<LessonScreen id={app.route.id} />{/key}
      {:else}<Home />{/if}
      {#snippet failed(_error, reset)}
        <main class="home">
          <h1>Этот экран сломался</h1>
          <p class="lead">Прошлые занятия на месте. Попробуй открыть его ещё раз.</p>
          <div class="actions">
            <button class="go" onclick={reset}>Попробовать ещё раз</button>
            <button onclick={() => (app.go({ name: 'home' }), reset())}>На главную</button>
          </div>
        </main>
      {/snippet}
    </svelte:boundary>
  {/if}
</div>
