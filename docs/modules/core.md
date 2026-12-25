# core

Общее для всех экранов: нажатия, звук, хранение, правила музыки, сцена, вид.

## Файлы
- `app.svelte.ts` адреса экранов, настройки, прерванное занятие, сообщение о беде (`trouble`)
- `io/keys.ts` общий поток нажатий `keys` и показ чужой игры `ghosts`, разбор MIDI, компьютерная клавиатура
- `io/sound.ts` рояль, метроном, расписание звуков
- `io/store.ts` IndexedDB, копия в файл
- `music/` ноты и названия, разбор и оценка ритма, сочинение мелодий
- `stage/` `Stage` (состояние) и рисующие части: `StageView`, `Keyboard`, `Staff`, `Lane`
- `styles/tokens.css` цвета и размеры (числа из `design-tokens.json`), `styles/app.css` вид экранов

## Публичные функции
- `app.go(route)`, `app.set(ключ, значение)`, `app.keep(занятие)`
- `keys.on(f)` возвращает отписку
- `sound.ready()`, `note(n, когда, сколько)`, `click`, `press`, `lift`, `hush`
- `stage.say`, `play`, `later`, `everyFrame`, `whenReady`, `stopAll`, `clear`
- `Activity`: `start`, `key`, `stop`, `result`, по желанию `halt` (пауза) и `timeUp`

## Модель данных
- `SessionRecord`: занятие и его части с числами для сводки
- Настройки: `german`, `minutes`, `step`, `variant`, `tight`, `piano`, `unfinished`

## Подводные камни
- После `sound.ready()` запускать только через `stage.whenReady`: иначе «Остановить» не отменит ещё не начавшийся звук.
- Настройки могли прийти из чужого файла, `app.reload` проверяет каждую. Новую настройку добавлять в `reload` и в `PORTABLE` в `store.ts`.
- Новая версия базы: поднять номер в `indexedDB.open` и перенести старые данные в `onupgradeneeded`.
- Без хранилища (`keeps = false`) данные живут в памяти, главная об этом предупреждает.
- Невысокое окно (до 660 точек) имеет свой набор размеров в `app.css`. После правок вида смотреть и его, и телефон.
