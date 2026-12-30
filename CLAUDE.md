# Пипанина

## Проект
Приложение для занятий на пианино с нуля. Работает с любым MIDI-пианино, открывается в браузере и как программа для Windows.

## Стек
- TypeScript (строгий режим), Svelte 5, Vite
- Данные в IndexedDB на устройстве, сервера и сети нет
- Web MIDI, Web Audio, записи рояля внутри приложения; ноты пьес рисует OpenSheetMusicDisplay
- Программа для Windows: Tauri 2 (Rust), запасной путь к пианино через midir
- Проверки: Vitest, Playwright с имитацией пианино, oxlint, svelte-check

## Особые правила проекта
- Репозиторий открытый: никаких личных данных в коде, тестах и документах.
- Модель пианино нигде не зашита, свойства инструмента узнаёт экран проверки.
- Медь только левая рука, сталь только правая. Кнопки в эти цвета не красим.
- Анимируются только `transform` и `opacity`, живого размытия (`backdrop-filter`) нет.
- Время нажатия берётся из MIDI-сообщения, всё в миллисекундах `performance.now()`.
- На экране русский текст, на «ты», без очков и наград.
- Боль в руке всегда останавливает занятие.
- Чужие материалы только с лицензией, список в `README.md`. Ноты под авторским правом человек добавляет сам, в код их не класть.

## Инструменты проекта
- Playwright (`npm run test:app`) для главных сценариев; других дополнений нет.

## Запуск, сборка, публикация
- `npm install`, затем `npm run dev` (http://localhost:5173)
- `npm run lint && npm run check && npm test`
- `npm run build:page && npm run test:app` (одна страница `dist-page/index.html`; путь к Chrome в `CHROME`)
- `npm run tauri build`, из Linux `npx tauri build --target x86_64-pc-windows-gnu` (нужны mingw-w64 и nsis)
- Номер версии в `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`

## Карта документов
- `docs/PROJECT.md` что строим, экраны, объём
- `docs/ARCHITECTURE.md` части и путь данных
- `docs/DECISIONS.md` решения и причины
- `docs/PLAN.md` цель, шаги и «готово, когда»
- `docs/DESIGN.md` дизайн-код: роли, элементы, «не предлагать»
- `docs/PROGRESS.md` состояние работы
- `docs/modules/core.md` нажатия, звук, хранение, общая сцена
- `docs/modules/session.md` занятие и упражнения для рук
- `docs/modules/lessons.md` уроки теории
- `docs/modules/pieces.md` игра пьес: ноты, падающие струны, свои файлы
- `docs/modules/check.md` проверка пианино и связь с ним
- `docs/modules/windows.md` оболочка для Windows
