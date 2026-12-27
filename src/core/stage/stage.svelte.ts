import { count, type Hand } from '../music/notes';
import type { Parsed, Verdict } from '../music/rhythm';
import type { ScoreStep } from '../music/melody';
import { ghosts, type KeyEvent } from '../io/keys';
import { HIGH, LOW } from './geometry';
import * as sound from '../io/sound';

/** Всё, что занятие показывает на экране. Занятия пишут сюда, Seat, Board и StageView рисуют. */
/** on и lo красят клавишу в цвет правой и левой руки, hint и hint-l ставят точку этого цвета, ref это светлая точка опоры */
export type Mark = 'on' | 'lo' | 'hint' | 'hint-l' | 'ref' | 'bad';
export interface Action {
  label: string;
  primary?: boolean;
  on?: boolean;
  /** место у края клавиш: слева повторить пример, справа идти дальше */
  edge?: 'play' | 'next';
  run: () => void;
}
export interface Brick {
  /** границы в полутонах, половинки это края клавиш */
  a: number;
  b: number;
  /** второй ряд, выше первого */
  high?: boolean;
  text: string;
}
/** Номер пальца на клавише. */
export interface Finger {
  n: number;
  hand: Hand;
  finger: number;
  next: boolean;
  gone: boolean;
}
export interface StaffView {
  clef: 'g' | 'f';
  steps: ScoreStep[];
  meter?: number;
  pos?: number;
  /** подсвеченная линейка: опора ключа */
  anchor?: number;
  gap?: number;
}
export interface LaneView {
  pattern: Parsed;
  verdicts?: Verdict[];
  /** след игры вместо готового рисунка */
  trace?: number[];
}
export interface Result {
  title: string;
  data: Record<string, number>;
}

export class Stage {
  big = $state('');
  small = $state('');
  marks = $state<Record<number, Mark>>({});
  bricks = $state<Brick[]>([]);
  fingers = $state.raw<Finger[]>([]);
  /** чья рука играет; null: до первой октавы левая, от неё правая */
  hand = $state<Hand | null>(null);
  /** на сколько полутонов сдвинуты три октавы экрана: пьеса может лежать ниже или выше */
  shift = $state(0);
  /** чья рука берёт клавишу, если это решает не место, а пьеса */
  owner: ((n: number) => Hand) | null = null;
  /** свет погашен: отдых */
  dim = $state(false);
  /** крайние клавиши пианино сейчас работают как кнопки */
  free = $state(true);
  /** нажата клавиша, которой нет на экране */
  outside = $state<number | null>(null);
  staff = $state.raw<StaffView | null>(null);
  lane = $state.raw<LaneView | null>(null);
  /** место в ритме, 0..1; null пока бегунка нет */
  playhead = $state<number | null>(null);
  actions = $state<Action[]>([]);
  /** начало рабочего куска в 20 клавиш: по нему считается near, на телефоне виден он */
  lo = $state(60);
  /** marked: подписаны только отмеченные клавиши */
  names = $state<'all' | 'marked' | 'syllables' | 'none'>('all');
  /** след силы последних звуков, 0..1 */
  force = $state<number[]>([]);
  german = false;

  private intro: [string, string] = ['', ''];
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private raf = 0;
  private epoch = 0;

  say(big: string, small = '') {
    this.big = big;
    this.small = small;
  }
  /** С чего начинается дело: название и как играть. */
  introduce(big: string, small: string) {
    this.intro = [big, small];
    this.say(big, small);
  }
  /** Вернуть начальную фразу. */
  again() {
    this.say(...this.intro);
  }
  get example() {
    return this.actions.find((a) => a.edge === 'play');
  }
  get next() {
    return this.actions.find((a) => a.edge === 'next');
  }
  clear() {
    this.stopAll();
    this.marks = {};
    this.bricks = [];
    this.fingers = [];
    this.hand = null;
    this.shift = 0;
    this.owner = null;
    this.dim = false;
    this.free = true;
    this.outside = null;
    this.staff = null;
    this.lane = null;
    this.playhead = null;
    this.actions = [];
    this.force = [];
    this.names = 'all';
  }
  stopAll() {
    this.epoch++;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    cancelAnimationFrame(this.raf);
    sound.hush();
  }
  later(ms: number, f: () => void) {
    const id = setTimeout(() => (this.timers.delete(id), f()), ms);
    this.timers.add(id);
  }
  everyFrame(f: (now: number) => boolean) {
    cancelAnimationFrame(this.raf);
    const tick = () => {
      if (f(performance.now())) this.raf = requestAnimationFrame(tick);
    };
    tick();
  }
  /** Дождаться звука. Если за это время всё остановили, f не вызывается. */
  whenReady(f: () => void) {
    const epoch = this.epoch;
    void sound.ready().then(() => epoch === this.epoch && f());
  }
  /** Сыграть пример: шаги по порядку, в шаге могут быть ноты вместе. */
  play(steps: number[][], gap = 0.6, after?: () => void, show = true) {
    this.stopAll();
    this.whenReady(() => {
      const t = performance.now() + 60;
      steps.forEach((s, i) => s.forEach((n) => sound.note(n, t + i * gap * 1000, gap * 900, 0.55, show)));
      if (after) this.later(60 + steps.length * gap * 1000, after);
    });
  }
  /** Нажатая клавиша вне экрана переносится на ту же ноту на экране. */
  fold(n: number): number {
    while (n < LOW) n += 12;
    while (n > HIGH) n -= 12;
    return n;
  }
  /** То же для рабочего куска. */
  near(n: number): number {
    while (n < this.lo) n += 12;
    while (n > this.lo + 19) n -= 12;
    return n;
  }
  ghost(n: number, ms: number) {
    ghosts.emit({ n, ms });
  }
}

/** Одно дело на экране: порция для рук, урок, слух. */
export interface Activity {
  title: string;
  about: string;
  start(stage: Stage): void;
  key(e: KeyEvent): void;
  stop(): void;
  /** Пауза: прервать то, что идёт по счёту, и вернуться к началу. */
  halt?(): void;
  /** Время вышло. true означает: переходить можно прямо сейчас. */
  timeUp?(): boolean;
  result(): Result;
}
export const rightOf = (right: number, asked: number) => `Верно ${right} из ${count(asked, 'вопроса', 'вопросов', 'вопросов')}`;
