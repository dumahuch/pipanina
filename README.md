# Пипанина

Приложение для занятий на пианино с нуля. Работает с любым MIDI-инструментом, без инструмента играть можно по экранным клавишам. Одно и то же приложение открывается в браузере и как программа для Windows.

## Запуск

```
npm install
npm run dev          # разработка, http://localhost:5173
npm run build:page   # всё приложение одним файлом: dist-page/index.html
npm run check        # типы
npm test             # правила: ноты, ритм, упражнения, занятие
npm run test:app     # вся страница с имитацией пианино, после build:page; путь к Chrome в CHROME
npm run tauri build  # программа для Windows; из Linux: -- --target x86_64-pc-windows-gnu
```

## Как устроено

- `src/core` правила без экрана: проверка упражнений и ритма, шаги для рук, состав занятия. Меняются отдельно от вида, на них тесты.
- `src/io` связь с внешним миром: `keys` общий поток нажатий, `midi` инструмент, `sound` звук, `store` история в IndexedDB.
- `src/lessons` уроки теории, каждый в своём файле. Новый урок: файл и строка в `index.ts`.
- `src/activity` дела занятия: порция для рук, отдых, слух, импровизация. Все пишут в `Stage`, рисует один `StageView`.
- `src/ui` экраны и инструмент.
- `src-tauri` оболочка для Windows: окно, разрешение на MIDI и запасной путь к инструменту через midir, если Web MIDI внутри окна не сработал.

Время нажатия берётся из самого MIDI-сообщения. Все моменты заданы в миллисекундах `performance.now()`.

Пороги в `src/core/drill.ts` (`LIMITS`) и допуск ритма в `src/core/rhythm.ts` предварительные: на записях живой игры их ещё не подбирали.

## Вид

Цвета и размеры лежат в `design-tokens.json` и `src/tokens.css`. Латунь это правая рука, сталь левая, кнопки в эти цвета не красим. Анимируются только `transform` и `opacity`, живого размытия нет.

## Чужие материалы

- Записи рояля: Salamander Grand Piano V3, Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Укорочены, сведены в моно и сжаты.
- Нотные знаки: шрифт Bravura, Steinberg, SIL OFL 1.1.
- Шрифты Old Standard TT и Golos Text, SIL OFL 1.1, тексты лицензий в `src/assets/fonts`.
