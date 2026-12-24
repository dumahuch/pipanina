<script lang="ts">
  import type { Lesson } from '../lessons/lesson';
  const { lesson, mode, setMode }: { lesson: Lesson; mode: 'look' | 'test'; setMode: (m: 'look' | 'test') => void } = $props();
</script>

<div class="head">
  <h1>{lesson.title}</h1>
  <div class="seg" role="group" aria-label="Как заниматься">
    <button aria-pressed={mode === 'look'} onclick={() => setMode('look')}>Разобраться</button>
    <button aria-pressed={mode === 'test'} onclick={() => setMode('test')}>Проверить себя</button>
  </div>
  {#if mode === 'look'}<p>{lesson.about}</p>{/if}
</div>
