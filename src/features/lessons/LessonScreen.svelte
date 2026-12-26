<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '../../core/app.svelte';
  import { edgePress } from '../../core/stage/edges';
  import { Stage } from '../../core/stage/stage.svelte';
  import { keys } from '../../core/io/keys';
  import Seat from '../../core/stage/Seat.svelte';
  import { LESSONS, makeLesson } from './index';
  import LessonView from './LessonView.svelte';

  const { id }: { id: string } = $props();
  const stage = new Stage();
  stage.german = app.german;
  // svelte-ignore state_referenced_locally
  const lesson = makeLesson(id);
  const following = $derived(LESSONS[LESSONS.indexOf(id) + 1]);
  const next = $derived(
    stage.next ?? (following ? { label: 'Следующий урок', run: () => app.go({ name: 'lesson', id: following }) } : { label: 'Все уроки', run: () => app.go({ name: 'path' }) }),
  );

  onMount(() => {
    lesson.start(stage);
    const off = keys.on((e) => edgePress(e, stage, stage.example, next) || lesson.key(e));
    return () => {
      off();
      lesson.stop();
    };
  });
</script>

<Seat {stage} label={lesson.title} play={stage.example} {next}>
  {#snippet left()}<button onclick={() => app.go({ name: 'path' })}>Назад</button>{/snippet}
  {#snippet right()}{lesson.tab}{/snippet}
  <LessonView {lesson} {stage} />
</Seat>
