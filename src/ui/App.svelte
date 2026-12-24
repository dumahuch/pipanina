<script lang="ts">
  import { app } from '../app.svelte';
  import { midi } from '../io/midi.svelte';
  import Check from './Check.svelte';
  import History from './History.svelte';
  import Home from './Home.svelte';
  import LessonScreen from './LessonScreen.svelte';
  import Session from './Session.svelte';
</script>

{#if app.ready}
  <div class="hall">
    <header>
      {#if app.route.name === 'home'}
        <b class="brand">Пипанина</b>
      {:else}
        <button class="quiet" onclick={() => app.go({ name: 'home' })}>‹ <span>{app.route.name === 'session' ? 'Закончить' : 'Назад'}</span></button>
      {/if}
      <span class="push"></span>
      {#if app.route.name !== 'check'}
        <button class="piano" data-on={midi.connected} onclick={() => app.go({ name: 'check' })}>
          {midi.connected ? 'Пианино подключено' : 'Подключить пианино'}
        </button>
      {/if}
    </header>
    {#if app.route.name === 'home'}<Home />
    {:else if app.route.name === 'check'}<Check />
    {:else if app.route.name === 'session'}<Session />
    {:else if app.route.name === 'history'}<History />
    {:else}{#key app.route.id}<LessonScreen id={app.route.id} />{/key}{/if}
  </div>
{/if}
