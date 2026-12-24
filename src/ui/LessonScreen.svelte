<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '../app.svelte';
  import { Stage } from '../activity/stage.svelte';
  import { keys } from '../io/keys';
  import { LESSONS, makeLesson } from '../lessons';
  import LessonHead from './LessonHead.svelte';
  import StageView from './StageView.svelte';

  const { id }: { id: string } = $props();
  const stage = new Stage();
  stage.german = app.german;
  // svelte-ignore state_referenced_locally
  const lesson = makeLesson(id);
  let mode = $state<'look' | 'test'>('look');
  const setMode = (m: 'look' | 'test') => lesson.setMode((mode = m));
  const following = $derived(LESSONS[LESSONS.indexOf(id) + 1]);

  onMount(() => {
    lesson.start(stage);
    const off = keys.on((e) => lesson.key(e));
    return () => {
      off();
      lesson.stop();
    };
  });
</script>

<main class="work">
  <LessonHead {lesson} {mode} {setMode} />
  <StageView {stage} />
</main>
<section class="below">
  <div><h2>Запомнить</h2><p>{lesson.remember}</p></div>
  <div><h2>Приём</h2><p>{lesson.trick}</p></div>
  {#if following}<button onclick={() => app.go({ name: 'lesson', id: following })}>Следующий урок</button>{/if}
</section>
