<script lang="ts">
  import { app } from '../../core/app.svelte';
  import { midi } from '../../core/io/midi.svelte';
</script>

<main class="page">
  <div class="top"><div class="words"><button onclick={() => app.go({ name: 'home' })}>Назад</button></div></div>
  <h1>Настройки</h1>
  <section>
    <h2>Пианино</h2>
    <p class="soft">{midi.connected ? `Подключено: ${midi.inputs[0]}.` : 'Сейчас не подключено. Можно играть по клавишам на экране.'}</p>
    <button class="word" onclick={() => app.go({ name: 'check' })}>{midi.connected ? 'Проверить ещё раз' : 'Подключить пианино'}</button>
  </section>
  <section>
    <h2>Как писать ноту си</h2>
    <div class="words">
      <button aria-pressed={!app.german} onclick={() => app.set('german', false)}>B, международная</button>
      <button aria-pressed={app.german} onclick={() => app.set('german', true)}>H, как в Германии</button>
    </div>
  </section>
  <section class="soft small">
    <h2>О приложении</h2>
    <p>Версия {__APP_VERSION__}. Код открыт под лицензией MIT: <a href="https://github.com/dumahuch/pipanina" target="_blank" rel="noreferrer">github.com/dumahuch/pipanina</a>.</p>
    <p>Записи рояля: Salamander Grand Piano V3, Alexander Holm, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>. Укорочены, сведены в моно и сжаты.</p>
    <p>Нотные знаки Bravura (Steinberg), шрифт Commissioner: SIL OFL 1.1.</p>
    <p>Ноты пьес рисует OpenSheetMusicDisplay (BSD-3-Clause). Приложение собрано на Svelte и Tauri. Все авторы и тексты лицензий перечислены в файле THIRD-PARTY-NOTICES.txt: он лежит в репозитории и в папке программы.</p>
  </section>
</main>
