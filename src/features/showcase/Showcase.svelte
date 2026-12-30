<script lang="ts">
  import { app } from '../../core/app.svelte';
  import { parsePattern } from '../../core/music/rhythm';
  import Lane from '../../core/stage/Lane.svelte';
  import Overview from '../../core/stage/Overview.svelte';
  import Seat from '../../core/stage/Seat.svelte';
  import Staff from '../../core/stage/Staff.svelte';
  import { Stage } from '../../core/stage/stage.svelte';

  /** Витрина: все элементы и их состояния на одном экране. Открывается только по адресу #vitrina. */
  const COLORS = ['lacquer', 'lacquer-mid', 'lacquer-lit', 'light', 'light-soft', 'white', 'veil-faint', 'sheen', 'veil', 'veil-strong', 'ivory-top', 'ivory', 'ivory-lip', 'ivory-base', 'ink', 'ink-soft', 'copper', 'copper-key', 'steel', 'steel-key', 'miss', 'miss-key', 'miss-bg'];
  const SIZES = [['xl', 'Фраза'], ['l', 'Длинная фраза'], ['h', 'Подзаголовок'], ['m', 'Обычный текст'], ['s', 'Подпись'], ['xs', 'Мелкая метка']] as const;
  const SPACES = ['hair', 'tight', 's', 'm', 'l', 'xl', 'xxl'];

  const demo = new Stage();
  demo.introduce('Одна фраза', 'И одно пояснение под ней.');
  demo.fingers = [
    { n: 64, finger: 3, hand: 'r', next: true, gone: false },
    { n: 52, finger: 2, hand: 'l', next: false, gone: false },
  ];
  demo.marks = { 67: 'bad', 60: 'on' };
  const staff = { clef: 'g' as const, steps: [60, 62, 64, 65].map((n) => ({ notes: [[n, 1] as [number, number]], bar: 0 })), meter: 4, pos: 1 };
  const lane = { pattern: parsePattern({ meter: 4, score: 'q q h | q q q q' }), verdicts: ['ok' as const, 'рано' as const] };

  let seat = $state(false);
  let pick = $state('one');
  const nothing = () => {};
</script>

{#if seat}
  <Seat stage={demo} label="Витрина: место пианиста" play={{ label: 'Послушать', run: nothing }} next={{ label: 'Дальше', run: nothing }}>
    {#snippet left()}<button onclick={() => (seat = false)}>Назад</button><button aria-pressed="true">Выбрано</button>{/snippet}
    {#snippet right()}<output>Руки 2:00</output>{/snippet}
    <div class="phrase long"><h1>{demo.big}</h1><p>{demo.small}</p></div>
  </Seat>
{:else}
  <main class="page showcase">
    <div class="words"><button onclick={() => app.go({ name: 'home' })}>Назад</button></div>
    <h1>Витрина</h1>

    <section>
      <h2>Кнопки</h2>
      <div class="actions">
        <button class="press">Главная</button>
        <button class="press" disabled>Недоступна</button>
        <button class="word">Кнопка-слово</button>
        <button class="soft">Тихая</button>
        <button class="word" onclick={() => (seat = true)}>Место пианиста</button>
      </div>
      <div class="words">
        {#each [['one', 'Выбрано'], ['two', 'Другое'], ['three', 'Третье']] as const as [id, label] (id)}<button aria-pressed={pick === id} onclick={() => (pick = id)}>{label}</button>{/each}
      </div>
      <p class="soft small">Строка нот и падающие струны живут внутри пьесы.</p>
      <button class="word" onclick={() => app.go({ name: 'piece', id: 'oda' })}>Открыть «Оду к радости»</button>
    </section>

    <section>
      <h2>Текст</h2>
      {#each SIZES as [size, label] (size)}<p style="font-size: var(--{size})">{label}</p>{/each}
      <p class="soft">Второй план: пояснение.</p>
      <p class="warn">Предупреждение: что случилось и что делать.</p>
      <div class="trouble still" role="alert"><p>Что-то не получилось. Попробуй ещё раз.</p><button>Понятно</button></div>
    </section>

    <section class="shelf">
      <h2>Списки</h2>
      <ul>
        <li><button class="piece"><b>Строка списка</b> <span class="soft small">автор</span></button><button class="soft small">Убрать</button></li>
      </ul>
      <ul class="facts"><li>Факт<span>значение</span></li></ul>
      <ul class="history"><li><b>30 декабря, 16:00</b><span>20 минут, шаг 1</span></li></ul>
    </section>

    <section class="wide">
      <h2>На лаке</h2>
      <Overview outside={null} />
      <Staff view={staff} />
      <Lane view={lane} playhead={0.3} />
      <div class="force" role="img" aria-label="Сила звуков">{#each [0.3, 0.6, 1, 0.8] as f, i (i)}<i style:transform="scaleY({f})"></i>{/each}</div>
      <div class="bars play">
        <button class="here">1</button><button aria-pressed="true">2</button><button class="slow">3</button><button class="bad">4</button><button>5</button>
      </div>
    </section>

    <section>
      <h2>Цвета и отступы</h2>
      <ul class="swatches">{#each COLORS as c (c)}<li><i style="background: var(--{c})"></i>{c}</li>{/each}</ul>
      <ul class="spaces">{#each SPACES as s (s)}<li><i style="width: var(--sp-{s})"></i>{s}</li>{/each}</ul>
    </section>
  </main>
{/if}
