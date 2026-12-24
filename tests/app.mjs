// Прогон собранной страницы с имитацией пианино. Запуск: npm run build:page && npm run test:app
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const url = new URL('../dist-page/index.html', import.meta.url).href;
const shots = process.env.SHOTS ?? '/tmp/shots';
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
  args: ['--autoplay-policy=no-user-gesture-required'],
});

/** Поддельный инструмент: window.piano.on/off/pedal, sent хранит то, что послало приложение. */
const fakePiano = ({ deny, late }) => {
  const input = { name: 'Test Piano', state: 'connected', open: async () => {}, onmidimessage: null };
  const output = { name: 'Test Piano', state: 'connected', send: (d, t) => window.piano.sent.push([...d, t]) };
  const access = { inputs: new Map(late ? [] : [['i', input]]), outputs: new Map([['o', output]]), onstatechange: null };
  const send = (d) => input.onmidimessage?.({ data: new Uint8Array(d), timeStamp: performance.now() });
  window.piano = {
    sent: [],
    on: (n, v = 64) => send([0x90, n, v]),
    off: (n) => send([0x80, n, 0]),
    pedal: (v) => send([0xb0, 64, v]),
    plug: () => (access.inputs.set('i', input), access.onstatechange?.()),
    unplug: () => (access.inputs.delete('i'), access.onstatechange?.()),
  };
  navigator.requestMIDIAccess = async () => {
    if (deny) throw new DOMException('no', 'NotAllowedError');
    return access;
  };
};

let failed = 0;
const ok = (what, pass, extra = '') => {
  if (!pass) failed++;
  console.log(`${pass ? 'да ' : 'НЕТ'}  ${what}${pass ? '' : `  ${extra}`}`);
};

async function open(size, opts = {}, clock = false) {
  const ctx = await browser.newContext({ viewport: size, hasTouch: size.width < 500, isMobile: size.width < 500, acceptDownloads: true });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && page.errors.push(m.text()));
  if (clock) await page.clock.install({ time: new Date('2026-12-24T12:00:00') });
  if (!opts.noPiano) await page.addInitScript(fakePiano, opts);
  await page.goto(url);
  await page.waitForSelector('main');
  page.big = () => page.locator('.big').first().innerText();
  page.small = () => page.locator('.read p').first().innerText();
  page.tap = (name) => page.getByRole('button', { name, exact: true }).first().click();
  page.play = async (n, ms = 60, v = 64) => {
    await page.evaluate(([n, v]) => window.piano.on(n, v), [n, v]);
    clock ? await page.clock.runFor(ms) : await page.waitForTimeout(ms);
    await page.evaluate((n) => window.piano.off(n), n);
  };
  page.fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  return page;
}
const DESK = { width: 1366, height: 768 };
/** ноутбук 1366×768 с масштабом 125 %, за вычетом рамки окна и панели задач */
const LOW = { width: 1093, height: 534 };
const PHONE = { width: 390, height: 844 };
const NOTE = { до: 0, ре: 2, ми: 4, фа: 5, соль: 7, ля: 9, си: 11 };
const FROM = { малая: 48, малой: 48, первая: 60, первой: 60, вторая: 72 };

async function testCheck() {
  const p = await open(DESK);
  await p.tap('Подключить пианино');
  ok('просит кабель', (await p.big()).includes('USB'));
  await p.tap('Подключить');
  ok('узнаёт пианино', (await p.big()).includes('самую левую'), await p.big());
  await p.play(80);
  ok('правую клавишу за левую не берёт', (await p.small()).includes('правая половина'));
  await p.play(28, 60, 20);
  await p.play(103, 60, 110);
  await p.evaluate(() => window.piano.pedal(127));
  await p.screenshot({ path: `${shots}/check.png` });
  await p.tap('Да, из пианино');
  await p.tap('Сыграть');
  await p.waitForTimeout(1700);
  const sent = await p.evaluate(() => window.piano.sent);
  ok('пианино получает три ноты и три отпускания', sent.filter((d) => d[0] === 0x90).length === 3 && sent.filter((d) => d[0] === 0x80).length === 3, JSON.stringify(sent));
  await p.tap('Слышно из пианино');
  await p.waitForTimeout(2300);
  const report = await p.locator('pre').innerText();
  ok('отчёт: 76 клавиш, педаль, сила', /Клавиши: 76/.test(report) && /Педаль: есть/.test(report) && /от 20 до 110/.test(report), report);
  ok('отчёт: кадры посчитаны', /Кадров в секунду: \d+/.test(report), report);
  await p.screenshot({ path: `${shots}/report.png` });
  await p.tap('К занятиям');
  await p.evaluate(() => window.piano.unplug());
  ok('замечает, что пианино выключили', await p.getByRole('button', { name: 'Подключить пианино' }).isVisible());
  await p.evaluate(() => window.piano.plug());
  ok('и что включили снова', await p.getByRole('button', { name: 'Пианино подключено' }).isVisible());
  ok('без ошибок в консоли', !p.errors.length, p.errors.join('; '));

  const q = await open(DESK, { late: true });
  await q.tap('Подключить пианино');
  await q.tap('Подключить');
  ok('нет инструмента: подсказывает про кабель', (await q.small()).includes('Проверь кабель'));
  await q.evaluate(() => window.piano.plug());
  await q.waitForTimeout(50);
  ok('включили позже: продолжает сам', (await q.big()).includes('самую левую'));
  const d = await open(DESK, { deny: true });
  await d.tap('Подключить пианино');
  await d.tap('Подключить');
  ok('отказ в доступе объяснён', (await d.small()).includes('запрещён'), await d.small());
}

async function testLessons() {
  const p = await open(DESK);
  const from = async (tab) => {
    if (await p.getByRole('button', { name: /Назад/ }).count()) await p.getByRole('button', { name: /Назад/ }).click();
    await p.tap(tab);
  };
  await p.tap('Подключить пианино');
  await p.tap('Подключить');

  await from('Найти клавишу');
  await p.play(53);
  ok('клавиша: фа малой октавы', (await p.big()) === 'Фа' && (await p.small()).includes('малая октава'));
  await p.screenshot({ path: `${shots}/l-klaviatura.png` });
  await p.tap('Проверить себя');
  for (let i = 0; i < 6; i++) {
    const [, name, oct] = /Найди (\S+) в (\S+)/.exec(await p.big());
    if (i === 0) await p.play(FROM[oct] + NOTE[name] + 1);
    await p.play(FROM[oct] + NOTE[name]);
    if (i < 5) await p.tap('Следующий вопрос');
  }
  ok('клавиша: пять из шести с первого раза', (await p.small()).includes('Верно 5 из 6'), await p.small());

  await from('Буквы C D E');
  await p.tap('Проверить себя');
  const L = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  for (let i = 0; i < 5; i++) {
    await p.play(36 + L[await p.big()]);
    if (i < 4) await p.tap('Следующий вопрос');
  }
  ok('буквы: любая октава годится', (await p.small()).includes('Верно 5 из 5'), await p.small());

  for (const [tab, notes] of [['Скрипичный ключ', [60, 62, 64, 65, 67, 69, 71, 72]], ['Басовый ключ', [48, 50, 52, 53, 55, 57, 59, 60]]]) {
    await from(tab);
    await p.screenshot({ path: `${shots}/l-${tab === 'Басовый ключ' ? 'bas' : 'skr'}.png` });
    await p.tap('Проверить себя');
    // читаем ноту с самого рисунка: высота головки → ступень
    for (let i = 0; i < 5; i++) {
      const y = await p.evaluate(() => Number(/translate\([\d.]+ ([\d.-]+)\)/.exec([...document.querySelectorAll('.staff path')].filter((e) => e.getAttribute('fill')).at(-1).getAttribute('transform'))[1]));
      const d = 2 + (92 - y) / 6;
      await p.play(notes[tab === 'Басовый ключ' ? d + 7 : d]);
      if (i < 4) await p.tap('Следующий вопрос');
    }
    ok(`${tab}: рисунок совпадает с клавишей`, (await p.small()).includes('Верно 5 из 5'), await p.small());
  }

  await from('Мелодия по нотам');
  await p.screenshot({ path: `${shots}/l-melodiya.png` });
  await p.tap('Проверить себя');
  for (let k = 0; k < 2; k++) {
    const left = (await p.big()).startsWith('Левая');
    const ys = await p.evaluate(() => [...document.querySelectorAll('.staff path[transform]')].map((e) => /translate\(([\d.]+) ([\d.-]+)\)/.exec(e.getAttribute('transform'))).map((m) => [Number(m[1]), Number(m[2])]).filter(([x]) => x > 60));
    for (const [, y] of ys) await p.play((left ? 48 : 60) + [0, 2, 4, 5, 7][Math.round(2 + (92 - y) / 6) + (left ? 7 : 0)], 30);
    ok(`мелодия ${left ? 'левой' : 'правой'} по рисунку`, (await p.big()) === 'Без ошибок', `${await p.big()} ${await p.small()}`);
    if (!k) await p.tap('Следующий вопрос');
  }

  await from('Половинная и пауза');
  await p.tap('Сыграть самому');
  // четверть 60 в минуту: ждём первый удар по бегунку и играем q q h | h h
  await p.waitForSelector('.lane i');
  await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const t0 = performance.now();
    for (const [at, len] of [[0, 1], [1, 1], [2, 2], [4, 2], [6, 2]]) {
      await wait(Math.max(0, t0 + at * 1000 - performance.now()));
      window.piano.on(64);
      setTimeout(() => window.piano.off(64), len * 900);
    }
  });
  await p.waitForSelector('.lane .ok, .lane .no', { timeout: 6000 });
  ok('ритм сыгран ровно', (await p.big()).startsWith('Ровно'), `${await p.big()} ${await p.small()}`);
  await p.screenshot({ path: `${shots}/l-ritm.png` });
  ok('уроки без ошибок в консоли', !p.errors.length, p.errors.join('; '));
}

async function testSession() {
  const p = await open(DESK, {}, true);
  const run = (ms) => p.clock.runFor(ms);
  await p.tap('Подключить пианино');
  await p.tap('Подключить');
  await p.play(21);
  await p.play(108);
  await p.tap('Педали нет');
  await p.tap('Да, из пианино');
  await p.tap('Не слышно');
  await p.tap('К занятиям');
  await p.tap('Начать занятие');
  await p.waitForSelector('.roll');
  await p.screenshot({ path: `${shots}/s-ruki.png` });
  ok('занятие начинается с правой руки', (await p.locator('h1').innerText()).startsWith('Правая рука'));
  await p.play(64, 200);
  ok('короткий звук замечен', (await p.big()) === 'Дай звуку прозвучать', await p.big());
  for (let i = 0; i < 3; i++) await p.play(64, 900);
  ok('три чистых подряд', (await p.small()).startsWith('3 раза подряд'), await p.small());
  await run(121_000);
  ok('через две минуты отдых', (await p.locator('h1').innerText()) === 'Руки вниз', await p.locator('h1').innerText());
  await run(31_000);
  ok('после отдыха вопрос о кисти', (await p.big()) === 'Кисть свободна?', await p.big());
  await p.screenshot({ path: `${shots}/s-otdyh.png` });
  await p.tap('Зажата');
  await p.tap('Продолжить');
  ok('левая рука, совет играть тише', (await p.locator('h1').innerText()).startsWith('Левая рука') && (await p.locator('.head p').innerText()).includes('тише'));
  for (let i = 0; i < 3; i++) await p.play(52, 900);
  await run(121_000);
  await run(31_000);
  ok('теория идёт третьей', (await p.locator('h1').innerText()).includes('Чёрные клавиши'), await p.locator('h1').innerText());
  await run(181_000);
  ok('урок не обрывается, только говорит о времени', (await p.locator('.bar output').innerText()) === 'Время вышло');
  await p.tap('Следующая часть ›');
  ok('второй подход берёт следующее упражнение', (await p.locator('h1').innerText()).includes('звуки одной силы'), await p.locator('h1').innerText());
  for (const v of [60, 100, 60, 100, 60]) await p.play(64, 900, v);
  ok('скачки силы замечены', (await p.big()) === 'Сила скачет', await p.big());
  await p.screenshot({ path: `${shots}/s-sila.png` });
  for (let i = 0; i < 8; i++) await p.play(64, 900, 62);
  ok('ровная сила принята', (await p.small()).includes('подряд'), await p.small());
  await run(121_000);
  await run(31_000);
  await p.tap('Качается');
  for (let i = 0; i < 8; i++) await p.play(52, 900, 62);
  await p.tap('Пауза');
  await run(300_000);
  ok('пауза останавливает время', (await p.locator('h1').innerText()).startsWith('Левая'));
  await p.tap('Дальше играть');
  await run(121_000);
  await run(31_000);
  ok('потом ритм', (await p.locator('h1').innerText()).includes('пульса'), await p.locator('h1').innerText());
  await p.tap('Следующая часть ›');
  ok('в конце импровизация', (await p.locator('h1').innerText()).startsWith('Игра'), await p.locator('h1').innerText());
  await p.screenshot({ path: `${shots}/s-igra.png` });
  await p.tap('Следующая часть ›');
  ok('итог предлагает шаг 2', await p.getByRole('button', { name: /Шаг 2/ }).isVisible());
  await p.tap('Свободные');
  await p.screenshot({ path: `${shots}/s-itog.png`, fullPage: true });
  await p.getByRole('button', { name: /Шаг 2/ }).click();
  await p.waitForSelector('.today');
  ok('открыт шаг 2', (await p.locator('h1').innerText()) === 'Перенос');
  await p.reload();
  await p.waitForSelector('.today');
  ok('после перезагрузки всё на месте', (await p.locator('h1').innerText()) === 'Перенос');
  await p.getByRole('button', { name: /История/ }).click();
  await p.waitForSelector('.history li');
  ok('занятие в истории', (await p.locator('.history li').innerText()).includes('Руки: свободные'), await p.locator('.history li').innerText());
  await p.screenshot({ path: `${shots}/istoriya.png` });
  const [file] = await Promise.all([p.waitForEvent('download'), p.tap('Сохранить копию')]);
  const path = `${shots}/kopiya.json`;
  await file.saveAs(path);
  await p.locator('input[type=file]').setInputFiles(path);
  await p.waitForFunction(() => document.querySelector('[role=status]').textContent.includes('уже есть'));
  ok('копия не удваивает занятия', (await p.locator('.history li').count()) === 1);
  const q = await open(DESK);
  await q.getByRole('button', { name: /История/ }).click();
  await q.locator('input[type=file]').setInputFiles(path);
  await q.waitForSelector('.history li');
  await q.getByRole('button', { name: /Назад/ }).click();
  ok('на чистом компьютере копия вернула занятие и шаг', (await q.locator('.today h1').innerText()) === 'Перенос');
  ok('занятие без ошибок в консоли', ![...p.errors, ...q.errors].length, [...p.errors, ...q.errors].join('; '));
}

async function testSteps() {
  // каждый шаг: сыграть все упражнения обеими руками ровно так, как показано
  const p = await open(DESK, {}, true);
  await p.tap('Подключить пианино');
  await p.tap('Подключить');
  await p.getByRole('button', { name: /Назад/ }).click();
  for (const step of [2, 3, 4, 5, 6]) {
    await p.locator('.steps button').nth(step - 1).click();
    await p.tap('Начать занятие');
    await p.waitForSelector('.roll');
    let seen = [];
    for (let guard = 0; guard < 40; guard++) {
      if (!(await p.locator('.roll').count())) {
        if (await p.locator('.summary').count()) break;
        await p.tap('Следующая часть ›');
        continue;
      }
      const title = await p.locator('h1').innerText();
      const legato = !/порознь|ми повыше|обратно/.test(title) || /вверх и обратно/.test(title);
      for (let pass = 0; pass < 3; pass++) {
        let held = null;
        for (let i = 0; i < 40; i++) {
          const n = await p.evaluate(() => Number(document.querySelector('.keys .hint, .keys .hint-l')?.dataset.n ?? 0));
          if (!n) break;
          if (!legato && held) {
            await p.evaluate((n) => window.piano.off(n), held);
            await p.clock.runFor(100);
          }
          await p.evaluate((n) => window.piano.on(n), n);
          if (legato && held) {
            await p.clock.runFor(15);
            await p.evaluate((n) => window.piano.off(n), held);
          }
          await p.clock.runFor(600);
          held = n;
        }
        await p.evaluate((n) => window.piano.off(n), held);
        await p.clock.runFor(200);
      }
      const say = `${await p.big()} ${await p.small()}`;
      seen.push([title, /3 раза подряд/.test(say), say]);
      if (step === 5 && seen.length === 1) await p.screenshot({ path: `${shots}/s-pyat.png` });
      await p.tap('Следующая часть ›');
    }
    const bad = seen.filter((x) => !x[1]);
    ok(`шаг ${step}: ${seen.length} порций, все чисто`, seen.length === 4 && !bad.length, JSON.stringify(seen));
    await p.getByRole('button', { name: /^(Продолжить|Повторить) шаг/ }).click();
    await p.waitForSelector('.today');
  }
  ok('шаги без ошибок в консоли', !p.errors.length, p.errors.join('; '));
}

async function testSturdy() {
  // адреса, «назад», перезагрузка посреди занятия, отказ хранилища
  const p = await open(DESK, {}, true);
  const h1 = () => p.locator('h1').first().innerText();
  await p.goto(`${url}#istoriya`);
  await p.getByText('Здесь появится первое занятие').waitFor();
  ok('история открывается по адресу', true);
  await p.goto(`${url}#net-takogo`);
  ok('незнакомый адрес ведёт на главную', await p.locator('.today').isVisible());
  await p.goto(`${url}#zanyatie`);
  await p.waitForSelector('.today');
  ok('адрес занятия сам занятие не начинает', !p.url().includes('zanyatie'));
  await p.tap('Начать занятие');
  await p.waitForSelector('.roll');
  const first = await h1();
  const second = await (async () => {
    await p.getByRole('button', { name: 'Следующая часть ›' }).dblclick();
    return h1();
  })();
  await p.clock.runFor(70_000);
  await p.reload();
  await p.waitForSelector('.work');
  ok('двойное нажатие переключает одну часть, перезагрузка её не теряет', second !== first && (await h1()) === second, `${first} / ${second} / ${await h1()}`);
  await p.goBack();
  await p.waitForSelector('.today');
  ok('«назад» ведёт на главную, там «Продолжить занятие»', await p.getByRole('button', { name: 'Продолжить занятие' }).isVisible());
  await p.screenshot({ path: `${shots}/prodolzhit.png` });
  await p.tap('Продолжить занятие');
  await p.waitForSelector('.work');
  ok('продолжает с той же части', (await h1()) === second, await h1());
  for (let i = 0; i < 20 && !(await p.locator('.summary').count()); i++) await p.tap('Следующая часть ›');
  await p.reload();
  await p.waitForSelector('.today');
  ok('после итога новое занятие само не начинается', await p.getByRole('button', { name: 'Начать занятие' }).isVisible());
  await p.getByRole('button', { name: /История/ }).click();
  await p.waitForSelector('.history li');
  ok('прерванное занятие в истории одно', (await p.locator('.history li').count()) === 1);

  // чужая копия: мусор в настройках не должен ничего сломать
  const bad = (body) => ({ name: 'k.json', mimeType: 'application/json', buffer: Buffer.from(body) });
  await p.locator('input[type=file]').setInputFiles(bad('не json'));
  await p.waitForFunction(() => document.querySelector('[role=status]').textContent.length > 5);
  ok('испорченная копия объяснена', !/SyntaxError|JSON/.test(await p.locator('[role=status]').innerText()), await p.locator('[role=status]').innerText());
  ok('без ошибок в консоли (устойчивость)', !p.errors.length, p.errors.join('; '));

  const q = await open(DESK, {}, false);
  await q.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('нет', 'SecurityError');
    };
  });
  await q.reload();
  await q.waitForSelector('.today');
  await q.tap('Начать занятие');
  await q.waitForSelector('.roll');
  ok('без хранилища занятие всё равно идёт', true);

  // «Остановить», пока звук ещё загружается
  await q.goto(`${url}#urok-puls`);
  await q.waitForSelector('.lane');
  await q.tap('Послушать');
  await q.tap('Остановить');
  await q.waitForTimeout(1200);
  ok('«Остановить» действует и до начала звука', await q.getByRole('button', { name: 'Послушать' }).isVisible() && !(await q.locator('.lane i').count()));

  // кнопки урока не должны уходить под клавиатуру ни при какой обычной высоте окна
  for (const height of [534, 600, 659, 661, 700, 768, 860]) {
    await q.setViewportSize({ width: 1366, height });
    for (const id of ['puls', 'skripichny', 'melodiya', 'klaviatura', 'bukvy']) {
      await q.goto(`${url}#urok-${id}`);
      await q.waitForTimeout(60);
      const hidden = await q.evaluate(() =>
        [...document.querySelectorAll('.work .actions button')].filter((b) => {
          const r = b.getBoundingClientRect();
          return !b.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 3));
        }).length,
      );
      if (hidden) ok(`урок ${id}, высота ${height}: кнопки видны`, false, `закрыто ${hidden}`);
    }
  }

  const s = await open(LOW, {}, true);
  await s.screenshot({ path: `${shots}/w-glavnaya.png` });
  await s.tap('Начать занятие');
  await s.waitForSelector('.roll');
  for (let i = 0; i < 20 && !(await s.locator('.summary').count()); i++) {
    const over = await s.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    ok(`невысокое окно: «${await s.locator('h1').first().innerText()}» без прокрутки`, over <= 0, `лишних ${over}`);
    await s.screenshot({ path: `${shots}/w-${i}.png` });
    await s.tap('Следующая часть ›');
  }
}

async function testPhone() {
  const p = await open(PHONE, { noPiano: true });
  ok('телефон: главная помещается', await p.fits());
  await p.screenshot({ path: `${shots}/m-glavnaya.png`, fullPage: true });
  await p.tap('Начать занятие');
  await p.waitForSelector('.roll');
  ok('телефон: занятие помещается', await p.fits());
  const board = await p.locator('.board').boundingBox();
  ok('телефон: клавиши видны без прокрутки', board.y + board.height <= 845, JSON.stringify(board));
  await p.screenshot({ path: `${shots}/m-ruki.png` });
  await p.locator('[data-n="64"]').tap();
  ok('телефон: касание играет', (await p.big()) === 'Дай звуку прозвучать', await p.big());
  for (let i = 0; i < 2; i++) await p.tap('Следующая часть ›');
  await p.screenshot({ path: `${shots}/m-levaya.png` });
  for (let i = 0; i < 2; i++) await p.tap('Следующая часть ›');
  await p.screenshot({ path: `${shots}/m-teoriya.png` });
  ok('телефон: урок помещается', await p.fits());
  ok('телефон: без ошибок', !p.errors.length, p.errors.join('; '));
  const d = await open(DESK, { noPiano: true });
  await d.screenshot({ path: `${shots}/glavnaya.png`, fullPage: true });
}

const only = process.argv[2];
const all = { check: testCheck, lessons: testLessons, session: testSession, steps: testSteps, sturdy: testSturdy, phone: testPhone };
await Promise.all(Object.entries(all).filter(([k]) => !only || only.split(',').includes(k)).map(([k, f]) => f().catch((e) => ok(`${k}: прогон дошёл до конца`, false, e.message.slice(0, 600)))));
await browser.close();
console.log(failed ? `Не прошло: ${failed}` : 'Всё прошло');
process.exit(failed ? 1 : 0);
