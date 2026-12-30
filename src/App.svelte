<script lang="ts">
  import { app } from './core/app.svelte';
  import Check from './features/check/Check.svelte';
  import History from './features/history/History.svelte';
  import Home from './features/home/Home.svelte';
  import Path from './features/home/Path.svelte';
  import Settings from './features/home/Settings.svelte';
  import { LESSONS, LessonScreen } from './features/lessons';
  import { Pieces, PieceScreen } from './features/pieces';
  import { Session } from './features/session';
  import Showcase from './features/showcase/Showcase.svelte';
</script>

{#if app.trouble}
  <div class="trouble" role="alert"><p>{app.trouble}</p><button onclick={() => (app.trouble = '')}>Понятно</button></div>
{/if}
{#if !app.ready}
  <main class="page"><p class="soft">Открываю занятия…</p></main>
{:else}
  <svelte:boundary onerror={(e) => console.error(e)}>
    {#if app.route.name === 'check'}<Check />
    {:else if app.route.name === 'session'}<Session />
    {:else if app.route.name === 'history'}<History />
    {:else if app.route.name === 'path'}<Path />
    {:else if app.route.name === 'settings'}<Settings />
    {:else if app.route.name === 'lesson' && LESSONS.includes(app.route.id)}{#key app.route.id}<LessonScreen id={app.route.id} />{/key}
    {:else if app.route.name === 'pieces'}<Pieces />
    {:else if app.route.name === 'showcase'}<Showcase />
    {:else if app.route.name === 'piece'}{#key app.route.id}<PieceScreen id={app.route.id} />{/key}
    {:else}<Home />{/if}
    {#snippet failed(_error, reset)}
      <main class="page">
        <h1>Этот экран сломался</h1>
        <p class="soft">Прошлые занятия на месте. Попробуй открыть его ещё раз.</p>
        <div class="actions">
          <button class="press" onclick={reset}>Попробовать ещё раз</button>
          <button class="word" onclick={() => (app.go({ name: 'home' }), reset())}>На главную</button>
        </div>
      </main>
    {/snippet}
  </svelte:boundary>
{/if}
