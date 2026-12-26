import { cap, pick } from '../../core/music/notes';
import { judgeRhythm, parsePattern, type Judged, type Pattern, type Tap } from '../../core/music/rhythm';
import type { KeyEvent } from '../../core/io/keys';
import * as sound from '../../core/io/sound';
import { Lesson } from './lesson';

export interface RhythmText {
  id: string;
  tab: string;
  title: string;
  about: string;
  remember: string;
  trick: string;
  patterns: Pattern[];
}
const COUNT = ['раз', 'два', 'три', 'четыре'];
const TEMPO = [
  { label: 'Медленно', bpm: 60 },
  { label: 'Спокойно', bpm: 72 },
  { label: 'Быстрее', bpm: 88 },
];

/** Ритм: клавиша любая, важен момент. */
export class RhythmLesson extends Lesson {
  id: string;
  tab: string;
  title: string;
  about: string;
  remember: string;
  trick: string;
  private current: Pattern;
  private bpm = 60;
  private taps: Tap[] | null = null;
  private held = new Map<number, Tap>();
  private t0 = 0;

  constructor(private readonly t: RhythmText) {
    super();
    ({ id: this.id, tab: this.tab, title: this.title, about: this.about, remember: this.remember, trick: this.trick } = t);
    this.current = t.patterns[0]!;
  }
  private draw() {
    const s = this.stage;
    s.marks = {};
    s.playhead = null;
    s.free = true;
    s.hand = 'r';
    s.names = 'none';
    s.lane = { pattern: parsePattern(this.current) };
  }
  protected look() {
    const s = this.stage;
    this.taps = null;
    this.draw();
    s.say(this.current.title, this.current.say);
    const again = (f: () => void) => () => {
      s.stopAll();
      f();
      this.look();
    };
    s.actions = [
      { label: 'Послушать', edge: 'play', run: () => this.run(false) },
      { label: 'Сыграть самому', primary: true, run: () => this.run(true) },
      ...(this.t.patterns.length > 1 ? this.t.patterns.map((p) => ({ label: p.tab, on: p === this.current, run: again(() => (this.current = p)) })) : []),
      ...TEMPO.map((x) => ({ label: x.label, on: x.bpm === this.bpm, run: again(() => (this.bpm = x.bpm)) })),
    ];
  }
  protected ask() {
    this.taps = null;
    const others = this.t.patterns.filter((p) => p !== this.current);
    this.current = others.length ? pick(others) : this.current;
    this.again();
  }
  /** тот же ритм с начала */
  private again() {
    this.taps = null;
    this.draw();
    this.stage.say('Сыграй этот ритм', 'Посчитай глазами, потом нажми «Начать». Сначала прозвучит один такт счёта. Клавиша любая.');
    this.stage.actions = [{ label: 'Начать', primary: true, run: () => this.run(true) }];
  }
  halt() {
    this.stage.stopAll();
    if (this.mode === 'look') this.look();
    else if (!this.solved) this.again();
  }
  private run(record: boolean) {
    const s = this.stage;
    s.stopAll();
    this.draw();
    s.free = !record;
    s.actions = [{ label: 'Остановить', run: () => this.halt() }];
    s.whenReady(() => this.count(record));
  }
  private count(record: boolean) {
    const s = this.stage;
    const p = parsePattern(this.current);
    const beat = 60_000 / this.bpm;
    const t0 = (this.t0 = performance.now() + 200 + p.meter * beat);
    for (let b = -p.meter; b < p.beats; b++) sound.click(t0 + b * beat, ((b % p.meter) + p.meter) % p.meter === 0);
    if (!record) for (const n of p.notes) if (!n.rest) sound.note(64, t0 + n.at * beat, n.len * beat - 40);
    this.taps = record ? [] : null;
    this.held.clear();
    let shown = '';
    s.everyFrame((now) => {
      const at = (now - t0) / beat;
      const word = cap(COUNT[((Math.floor(Math.min(at, p.beats - 0.01)) % p.meter) + p.meter) % p.meter]!);
      const hint = at < 0 ? (record ? 'Это счёт. Потом начинаешь ты.' : 'Счёт перед началом.') : record ? 'Нажимай у светлой черты и держи, пока тянется струна.' : 'Каждый отрезок струны это один звук: где начался, там нажали.';
      if (word + hint !== shown) s.say(word, hint);
      shown = word + hint;
      if (at >= 0) s.playhead = Math.min(1, at / p.beats);
      if (at < p.beats + 0.4) return true;
      if (record) this.finish(judgeRhythm(p, this.taps ?? [], beat / 1000));
      else if (this.mode === 'look') this.look();
      return false;
    });
  }
  private finish(r: Judged) {
    const s = this.stage;
    this.taps = null;
    s.playhead = null;
    s.free = true;
    s.lane = { pattern: parsePattern(this.current), verdicts: r.verdicts };
    const bad = r.verdicts.filter((v) => v !== 'ok').length;
    const ok = !bad && !r.extra;
    const long = r.short ? ' Долгую ноту отпускаешь рано: держи её, пока тянется струна.' : '';
    if (ok && this.mode === 'test') return this.won('Ровно, всё на месте', long.trim());
    if (!ok) this.clean = false;
    s.say(
      ok ? 'Ровно, всё на месте' : bad ? `Мимо: ${bad} из ${r.verdicts.length}` : 'Есть лишние нажатия',
      ok
        ? `Начала звуков совпали со счётом.${long}`
        : `${bad ? 'Подписаны места, где ты поторопился, опоздал или пропустил. ' : ''}${r.extra ? `Лишних нажатий: ${r.extra}. ` : ''}Выдохни и попробуй медленнее.${long}`,
    );
    s.actions = [
      { label: 'Ещё раз', primary: true, run: () => this.run(true) },
      ...(ok || this.bpm <= 48 ? [] : [{ label: 'Медленнее', run: () => ((this.bpm = Math.max(48, this.bpm - 12)), this.run(true)) }]),
      this.mode === 'test' ? { label: 'Другой ритм', run: this.next } : { label: 'К уроку', run: () => this.look() },
    ];
  }
  override key(e: KeyEvent) {
    if (!this.taps || e.type === 'pedal') return;
    const at = (e.t - this.t0) / (60_000 / this.bpm);
    if (e.type === 'on') {
      if (at < -0.6) return;
      const tap: Tap = { on: at, off: null };
      this.taps.push(tap);
      this.held.set(e.n, tap);
    } else {
      const tap = this.held.get(e.n);
      if (tap) tap.off = at;
      this.held.delete(e.n);
    }
  }
  protected lookKey() {}
  protected answer() {}
}

export const PULSE: RhythmText = {
  id: 'puls',
  tab: 'Ровный пульс',
  title: 'Четверть это один удар пульса',
  about: 'Струна показывает время слева направо. Цифры под ней это счёт, сильный удар ярче остальных.',
  patterns: [{ title: 'Четверти', tab: 'Четверти', meter: 4, score: 'q q q q | q q q q', say: 'Одна нота на каждый счёт. Чёрная головка с палочкой это четверть.' }],
  remember: 'Пульс не ускоряется и не замедляется, как шаги при спокойной ходьбе. Четверть длится один шаг.',
  trick: 'Считай вслух: раз, два, три, четыре. Голос держит пульс ровнее, чем счёт про себя.',
};
export const LENGTHS: RhythmText = {
  id: 'dlitelnosti',
  tab: 'Половинная и пауза',
  title: 'Длина струны это длина звука',
  about: 'Половинная звучит два счёта, четверть один. Пауза это голая тонкая струна: счёт идёт, а звука нет.',
  patterns: [
    { title: 'Половинные и четверти', tab: 'Без пауз', meter: 4, score: 'q q h | h h', say: 'Пустая головка с палочкой это половинная, она держится два счёта.' },
    { title: 'Наоборот', tab: 'Наоборот', meter: 4, score: 'h q q | q q h', say: 'Те же ноты, другой порядок.' },
    { title: 'С паузами', tab: 'С паузами', meter: 4, score: 'q qr q qr | h hr', say: 'В паузе рука отпускает клавишу и отдыхает, но счёт продолжается.' },
  ],
  remember: 'Половинная равна двум четвертям. У каждой длительности есть своя пауза такой же длины.',
  trick: 'Пауза это время, чтобы рука расслабилась. Если за паузу кисть не успела стать мягкой, темп слишком быстрый.',
};
export const METER: RhythmText = {
  id: 'schet',
  tab: 'Счёт на 4, 3 и 2',
  title: 'Такт это счёт от одной сильной доли до другой',
  about: 'Черта отделяет такты. На каждое «раз» приходится сильный удар, по нему и слышно, на сколько считают.',
  patterns: [
    { title: 'На четыре', tab: 'На 4', meter: 4, score: 'q q q q | w', say: 'Размер 4/4. Целая нота без палочки держится все четыре счёта.' },
    { title: 'На три', tab: 'На 3', meter: 3, score: 'q q q | h q | q q q', say: 'Размер 3/4, так считают вальс.' },
    { title: 'На два', tab: 'На 2', meter: 2, score: 'q q | h | q q | h', say: 'Размер 2/4, так считают марш и польку.' },
  ],
  remember: 'Верхняя цифра размера говорит, сколько счётов в такте, нижняя 4 означает, что считаем четвертями.',
  trick: 'Хлопни только на «раз», остальное проговори. Когда выходит, переходи к клавишам.',
};
