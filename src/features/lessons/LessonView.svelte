<script lang="ts">
  import type { Stage } from '../../core/stage/stage.svelte';
  import StageView from '../../core/stage/StageView.svelte';
  import type { Lesson } from './lesson';

  /** Урок на лаке: разобраться, проверить себя, коротко запомнить. */
  const { lesson, stage }: { lesson: Lesson; stage: Stage } = $props();
  let mode = $state<'look' | 'test' | 'note'>('look');
  function pick(to: 'look' | 'test' | 'note') {
    lesson.setMode(to === 'test' ? 'test' : 'look');
    mode = to;
  }
</script>

{#snippet modes()}
  <button aria-pressed={mode === 'look'} onclick={() => pick('look')}>Разобраться</button>
  <button aria-pressed={mode === 'test'} onclick={() => pick('test')}>Проверить себя</button>
  <button aria-pressed={mode === 'note'} onclick={() => pick('note')}>Запомнить</button>
{/snippet}

{#if mode === 'note'}
  <div class="note"><p>{lesson.remember}</p><p class="soft">{lesson.trick}</p></div>
  <div class="words">{@render modes()}</div>
{:else}
  <StageView {stage} {modes} />
{/if}
