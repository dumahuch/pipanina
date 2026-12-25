<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '../../core/app.svelte';
  import { DirectionActivity, RepeatActivity } from './ear';
  import { DrillActivity } from './drill';
  import { ImprovActivity } from './improv';
  import { BreakActivity, RestActivity } from './rest';
  import { Stage, type Activity } from '../../core/stage/stage.svelte';
  import { advance, buildSession, GROUPS, type Group, type Segment } from './plan';
  import { stepById } from './steps';
  import { count, type Hand } from '../../core/music/notes';
  import { keys } from '../../core/io/keys';
  import { allSessions, type SessionRecord } from '../../core/io/store';
  import { Lesson, LessonHead, makeLesson } from '../lessons';
  import StageView from '../../core/stage/StageView.svelte';

  const stage = new Stage();
  stage.german = app.german;
  /** то, что нужно, чтобы продолжить прерванное занятие с той же части */
  interface Saved {
    plan: Segment[];
    index: number;
    variant: number;
    best: Record<Hand, number>;
    ready: boolean;
    tight: boolean;
  }
  const old = app.unfinished;
  const saved = old?.state as Saved | undefined;
  const stepId = old?.record.step ?? app.step;
  const step = stepById(stepId);

  let plan = $state.raw<Segment[]>([]);
  let index = $state(-1);
  let left = $state(0);
  let paused = $state(false);
  let over = $state(false);
  let pain = $state(false);
  let ready = $state(saved?.ready ?? false);
  let activity = $state.raw<Activity | null>(null);
  let mode = $state<'look' | 'test'>('look');
  let expired = $state(false);
  let spent = 0;
  let best: Record<Hand, number> = saved?.best ?? { r: 0, l: 0 };
  let variant = $state(saved?.variant ?? app.variant);
  let tight = saved?.tight ?? false;
  let closed = false;
  let writing: Promise<unknown> = Promise.resolve();

  const record: SessionRecord = $state(old?.record ?? {
    id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    startedAt: Date.now(),
    minutes: app.minutes,
    step: stepId,
    variant: app.variant,
    sec: 0,
    parts: [],
    tight: false,
    feeling: null,
    finished: false,
  });
  const save = () => {
    const copy = $state.snapshot(record);
    writing = writing.then(() => app.keep(copy));
  };
  /** Запомнить место. partial: страница уходит с экрана, идущая часть ещё не записана. */
  function bookmark(partial = false) {
    if (over || index < 0) return;
    const copy = $state.snapshot(record);
    if (partial && !closed) copy.sec += Math.round(spent);
    app.set('unfinished', { at: Date.now(), record: copy, state: { plan, index, variant, best, ready, tight } satisfies Saved });
  }

  const segment = $derived(plan[index]);
  const groups = $derived(GROUPS.filter((g) => plan.some((s) => s.group === g.id)));
  const groupSec = (id: Group) => plan.filter((s) => s.group === id).reduce((a, s) => a + s.sec, 0);
  const groupAt = $derived(groups.findIndex((g) => g.id === segment?.group));

  function make(s: Segment): Activity {
    switch (s.kind) {
      case 'hand':
        return new DrillActivity(step.variants[Math.min(variant, step.variants.length - 1)]!, s.hand, next, tight || app.tight);
      case 'rest':
        return new RestActivity(s.askFreedom, next, stopForPain);
      case 'break':
        return new BreakActivity(next);
      case 'lesson':
        return makeLesson(s.lesson);
      case 'last':
        return s.part === 'ear-direction' ? new DirectionActivity() : s.part === 'ear-repeat' ? new RepeatActivity() : new ImprovActivity(s.part === 'improv-one' ? [64] : [62, 64, 65]);
    }
  }
  function close() {
    if (!activity || closed) return;
    closed = true;
    const a = activity;
    const s = plan[index]!;
    a.stop();
    if (a instanceof RestActivity) tight ||= a.tight;
    if (s.kind !== 'rest' && s.kind !== 'break') {
      const r = a.result();
      record.parts.push({ group: s.group, title: r.title, sec: Math.round(spent), data: r.data });
      record.sec += Math.round(spent);
    }
    if (a instanceof DrillActivity) {
      best = { ...best, [a.hand]: Math.max(best[a.hand], a.best) };
      const to = advance({ step: stepId, variant }, best);
      if (to.ready) ready = true;
      if (to.variant !== variant) {
        variant = to.variant;
        best = { r: 0, l: 0 };
        app.set('variant', variant);
      }
    }
    record.tight = tight;
    save();
  }
  function next() {
    close();
    if (index + 1 >= plan.length) return finish();
    index++;
    closed = false;
    spent = 0;
    left = plan[index]!.sec;
    expired = false;
    paused = false;
    mode = 'look';
    activity = make(plan[index]!);
    activity.start(stage);
    bookmark();
  }
  function pause() {
    paused = !paused;
    if (!paused) return;
    stage.stopAll();
    activity?.halt?.();
  }
  function finish() {
    over = true;
    activity = null;
    record.finished = !pain;
    app.set('tight', tight);
    app.set('unfinished', null);
    save();
  }
  function stopForPain() {
    pain = true;
    close();
    finish();
  }
  const setMode = (m: 'look' | 'test') => {
    mode = m;
    if (activity instanceof Lesson) activity.setMode(m);
  };
  function feel(text: string) {
    record.feeling = text;
    save();
  }
  function choose(id: number) {
    app.set('step', id);
    app.set('variant', id === stepId ? variant : 0);
    void writing.then(() => app.go({ name: 'home' }));
  }

  onMount(() => {
    if (!saved && !app.starting) return void app.go({ name: 'home' }, true);
    app.starting = false;
    const begin = (done: number) => {
      plan = buildSession(stepId, app.minutes, done);
      next();
    };
    if (saved) {
      plan = saved.plan;
      index = saved.index - 1;
      next();
    } else
      // без истории занятие всё равно идёт, просто темы начнутся с первой
      allSessions().then(
        (list) => begin(list.filter((s) => s.step === stepId && s.finished).length),
        () => begin(0),
      );
    const hidden = () => document.hidden && bookmark(true);
    document.addEventListener('visibilitychange', hidden);
    const off = keys.on((e) => {
      if (!paused && !over) activity?.key(e);
    });
    let before = performance.now();
    const clock = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(1, (now - before) / 1000);
      before = now;
      if (paused || over || !activity || document.hidden) return;
      spent += dt;
      left = Math.max(0, left - dt);
      if (left === 0 && !expired) {
        expired = true;
        activity.timeUp?.();
      }
    }, 250);
    return () => {
      off();
      clearInterval(clock);
      document.removeEventListener('visibilitychange', hidden);
      if (!over) {
        close();
        bookmark();
      }
      stage.stopAll();
    };
  });
  const clockText = $derived(`${Math.floor(Math.ceil(left) / 60)}:${String(Math.ceil(left) % 60).padStart(2, '0')}`);
  const handSum = $derived.by(() => {
    const p = record.parts.filter((x) => x.data.passes !== undefined);
    return { passes: p.reduce((a, x) => a + x.data.passes!, 0), clean: p.reduce((a, x) => a + (x.data.clean ?? 0), 0) };
  });
</script>

{#if over}
  <main class="home done">
    {#if pain}
      <h1>На сегодня хватит</h1>
      <p class="lead">Боль означает стоп. Дай рукам отдохнуть, а в следующий раз играй тише и короче. Если рука немеет, отекает, слабеет или боль не проходит, нужен врач.</p>
    {:else}
      <h1>Занятие закончено</h1>
      <p class="lead">За инструментом: {count(Math.max(1, Math.round(record.sec / 60)), 'минута', 'минуты', 'минут')}.</p>
    {/if}
    <ul class="summary">
      {#if handSum.passes}<li><b>Руки</b><span>{count(handSum.passes, 'повтор', 'повтора', 'повторов')}, чисто {handSum.clean}</span></li>{/if}
      {#each record.parts.filter((x) => x.data.passes === undefined) as p, i (i)}
        <li>
          <b>{p.title}</b>
          <span>{p.data.asked ? `верно ${p.data.right} из ${p.data.asked}` : p.data.notes ? count(p.data.notes, 'нота', 'ноты', 'нот') : 'без проверки'}</span>
        </li>
      {/each}
    </ul>
    {#if !pain}
      <h2>Как руки?</h2>
      <div class="actions">
        {#each ['Свободные', 'Немного устали', 'Тяжело'] as f (f)}<button aria-pressed={record.feeling === f} onclick={() => feel(f)}>{f}</button>{/each}
      </div>
      <h2>В следующий раз</h2>
      <div class="actions">
        {#if ready && stepId < 6}
          <button class="go" onclick={() => choose(stepId + 1)}>Шаг {stepId + 1}: {stepById(stepId + 1).title.toLowerCase()}</button>
          <button onclick={() => choose(stepId)}>Повторить шаг {stepId}</button>
        {:else}
          <button class="go" onclick={() => choose(stepId)}>Продолжить шаг {stepId}</button>
        {/if}
      </div>
      <p class="soft">{ready ? (stepId < 6 ? 'Все упражнения шага вышли чисто три раза подряд. Если рукам удобно, можно дальше.' : 'Первая ступень для рук пройдена. Руки вместе будут на ступени 2.') : 'Один шаг может занять одно занятие или неделю, это нормально.'}</p>
    {:else}
      <div class="actions"><button class="go" onclick={() => choose(stepId)}>На главную</button></div>
    {/if}
  </main>
{:else if segment && activity}
  <nav class="line" aria-label="Ход занятия">
    {#each groups as g, i (g.id)}
      <span class={{ past: i < groupAt, now: i === groupAt }} style:flex-grow={Math.max(2.4, groupSec(g.id) / 60)}>{g.title}</span>
    {/each}
  </nav>
  <main class="work">
    <div class="bar">
      <output class={{ late: expired }}>{expired ? 'Время вышло' : clockText}</output>
      <button class="quiet" aria-pressed={paused} onclick={pause}>{paused ? 'Дальше играть' : 'Пауза'}</button>
      <button class={['quiet', { go: expired }]} onclick={(e) => e.detail < 2 && next()}>Следующая часть ›</button>
    </div>
    <!-- на паузе кнопки и клавиши не отвечают -->
    <div class="through" inert={paused}>
    {#if activity instanceof Lesson}<LessonHead lesson={activity} {mode} {setMode} />
    {:else}<div class="head"><h1>{activity.title}</h1><p>{activity.about}</p></div>{/if}
    <StageView {stage} />
    </div>
  </main>
{/if}
