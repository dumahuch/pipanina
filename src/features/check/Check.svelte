<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '../../core/app.svelte';
  import { count, noteName, octave } from '../../core/music/notes';
  import { ghosts, keys, type KeyEvent } from '../../core/io/keys';
  import { inProgram, midi } from '../../core/io/midi.svelte';
  import * as sound from '../../core/io/sound';
  import Seat from '../../core/stage/Seat.svelte';
  import { Stage } from '../../core/stage/stage.svelte';

  const stage = new Stage();

  type Step = 'connect' | 'low' | 'high' | 'pedal' | 'own' | 'plays' | 'done';
  let step = $state<Step>('connect');
  let lo = $state(21);
  let hi = $state(108);
  let pedal = $state(false);
  let own = $state(true);
  let plays = $state(false);
  let last = $state('');
  let note = $state('');
  let copied = $state('');
  let fps = $state(0);
  // копится всё время, пока открыт экран
  const seen = { on: 0, off: 0, min: 127, max: 0, pedal: new Set<number>(), extra: new Set<string>() };

  const inFrame = self !== top;
  const ORDER: Step[] = ['connect', 'low', 'high', 'pedal', 'own', 'plays'];

  function heard(e: KeyEvent) {
    if (e.src !== 'midi') return;
    if (e.type === 'pedal') {
      seen.pedal.add(e.value);
      last = `Педаль ${e.down ? 'нажата' : 'отпущена'}`;
      if (step === 'pedal' && e.down) {
        pedal = true;
        step = 'own';
      }
      return;
    }
    if (e.type === 'off') {
      seen.off++;
      return;
    }
    seen.on++;
    seen.min = Math.min(seen.min, e.vel);
    seen.max = Math.max(seen.max, e.vel);
    last = `${noteName(e.n)}, ${octave(e.n)}. Сила ${e.vel} из 127`;
    if (step === 'low') {
      if (e.n > 60) return void (note = 'Это правая половина. Нужна самая левая клавиша.');
      lo = e.n;
      step = 'high';
      note = '';
    } else if (step === 'high') {
      if (e.n < lo + 24) return void (note = 'Нужна самая правая клавиша.');
      hi = e.n;
      step = 'pedal';
      note = '';
    }
  }
  async function connect() {
    await midi.connect();
    if (midi.connected && step === 'connect') step = 'low';
  }
  // пианино могли включить уже после открытия экрана
  $effect(() => {
    if (midi.connected && step === 'connect') step = 'low';
    if (!midi.connected && step !== 'connect' && step !== 'done') step = 'connect';
  });
  function test() {
    const t = performance.now() + 150;
    [60, 64, 67].forEach((n, i) => midi.note(n, t + i * 450, 400, 0.55));
  }
  function finish(can: boolean) {
    plays = can;
    app.set('piano', { name: midi.inputs[0] ?? 'MIDI', lo, hi, pedal, ownSound: own, plays });
    step = 'done';
    measure();
  }
  /** Плавность: две секунды звенят струны, считаем кадры. */
  function measure() {
    const from = performance.now();
    let frames = 0;
    const ring = setInterval(() => app.route.name === 'check' && ghosts.emit({ n: 60 + (frames % 20), ms: 200 }), 120);
    const tick = (now: number) => {
      frames++;
      if (now - from < 2000) return void requestAnimationFrame(tick);
      clearInterval(ring);
      fps = Math.round((frames * 1000) / (now - from));
    };
    requestAnimationFrame(tick);
  }
  const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1]! : 0);
  const report = $derived(
    step !== 'done'
      ? ''
      : [
          `Проверка пианино, версия ${__APP_VERSION__}`,
          `Где: ${inProgram ? 'программа для Windows' : 'браузер'}, путь ${midi.path === 'native' ? 'прямой' : 'обычный'}`,
          `Инструмент: ${midi.inputs.join(', ') || 'нет'}`,
          `Клавиши: ${hi - lo + 1} (от ${lo} до ${hi})`,
          `Педаль: ${pedal ? `есть, значения ${[...seen.pedal].sort((a, b) => a - b).slice(0, 12).join(' ')}` : 'нет'}`,
          `Нажатий ${seen.on}, отпусканий ${seen.off}, сила от ${seen.min} до ${seen.max}`,
          `Свой звук: ${own ? 'да' : 'нет'}. Играет примеры: ${plays ? 'да' : 'нет'}. Эхо: ${midi.echo ? 'да' : 'нет'}`,
          `Задержка нажатия: обычно ${median(midi.lags).toFixed(1)} мс, худшая ${Math.max(0, ...midi.lags).toFixed(1)} мс`,
          `Задержка звука: ${Math.round(sound.latency())} мс. Кадров в секунду: ${fps || '…'}`,
          `Система: ${navigator.userAgent}`,
        ].join('\n'),
  );
  async function copy() {
    try {
      await navigator.clipboard.writeText(report);
      copied = 'Скопировано. Вставь этот текст в наш чат.';
    } catch {
      copied = 'Не вышло скопировать. Нажми на текст ниже и скопируй его сам.';
    }
  }
  onMount(() => keys.on(heard));
</script>

<Seat {stage} label={step === 'done' ? 'Пианино готово' : 'Подключаем пианино'}>
  {#snippet left()}<button onclick={() => app.go({ name: 'home' })}>На главную</button>{/snippet}
  {#snippet right()}{step === 'done' ? 'Пианино готово' : `Шаг ${ORDER.indexOf(step) + 1} из ${ORDER.length}`}{/snippet}
  <div class="phrase long" aria-live="polite">
    {#if step === 'connect'}
      <h1>Соедини кабелем USB и включи</h1>
      <p>
        {#if midi.state === 'asking'}Браузер спросит разрешение на MIDI вверху окна. Нажми «Разрешить».
        {:else if midi.state === 'none'}Пианино пока не видно. Проверь кабель: некоторые умеют только заряжать. Включи инструмент, я замечу его сам. Если не помогло, поищи на сайте производителя драйвер USB для своей модели.
        {:else if midi.state === 'busy'}Система не отдаёт пианино. Закрой другие музыкальные программы и попробуй снова.
        {:else if midi.state === 'denied'}{inFrame ? 'Внутри claude.ai страница не может подключиться к пианино. Открой приложение файлом на компьютере.' : 'Доступ к MIDI запрещён. Нажми на значок слева от адреса страницы, разреши MIDI и попробуй снова.'}
        {:else if midi.state === 'unsupported'}Этот браузер не умеет слушать пианино. На компьютере открой приложение в Chrome или Edge. На телефоне можно играть по экранным клавишам.
        {:else}Потом нажми кнопку.{/if}
      </p>
    {:else if step === 'low'}<h1>Нажми самую левую клавишу</h1><p>{note || 'Так приложение узнает, сколько у тебя клавиш.'}</p>
    {:else if step === 'high'}<h1>Теперь самую правую</h1><p>{note}</p>
    {:else if step === 'pedal'}<h1>Нажми правую педаль</h1><p>Если педали нет, просто пропусти.</p>
    {:else if step === 'own'}<h1>Поиграй: тихо, громко, несколько клавиш</h1><p>Звук идёт из самого пианино или наушников, включённых в него?</p>
    {:else if step === 'plays'}<h1>Теперь пусть сыграет само</h1><p>Нажми «Сыграть». Должны прозвучать до, ми, соль из пианино.</p>
    {:else}<h1>{midi.inputs[0]}</h1><p>{count(hi - lo + 1, 'клавиша', 'клавиши', 'клавиш')}, {pedal ? 'педаль есть' : 'без педали'}. Примеры {plays ? 'играет само пианино' : 'звучат из компьютера'}.</p>{/if}
  </div>

  <div class="actions">
    {#if step === 'connect'}<button class="press" disabled={midi.state === 'asking'} onclick={() => void connect()}>{midi.state === 'off' ? 'Подключить' : 'Попробовать снова'}</button>
    {:else if step === 'low' || step === 'high'}<button class="word" onclick={() => ((lo = 21), (hi = 108), (step = 'pedal'))}>Пропустить</button>
    {:else if step === 'pedal'}<button class="word" onclick={() => (step = 'own')}>Педали нет</button>
    {:else if step === 'own'}
      <button class="press" onclick={() => ((own = true), (step = 'plays'))}>Да, из пианино</button>
      <button class="word" onclick={() => ((own = false), finish(false))}>Нет, тишина</button>
    {:else if step === 'plays'}
      {#if midi.canPlay}
        <button class="press" onclick={test}>Сыграть</button>
        <button class="word" onclick={() => finish(true)}>Слышно из пианино</button>
        <button class="word" onclick={() => finish(false)}>Не слышно</button>
      {:else}<button class="press" onclick={() => finish(false)}>Этот инструмент так не умеет, дальше</button>{/if}
    {:else}
      <button class="press" onclick={() => app.go({ name: 'home' })}>К занятиям</button>
      <button class="word" onclick={() => void copy()}>Скопировать отчёт</button>
      <button class="word" onclick={() => (step = 'low')}>Проверить заново</button>
    {/if}
  </div>
  {#if copied}<p class="soft" role="status">{copied}</p>{/if}
  {#if step === 'done'}<pre class="report">{report}</pre>{/if}
  <p class="soft small last">{last}{midi.error ? ` Ответ системы: ${midi.error}` : ''}</p>
</Seat>
