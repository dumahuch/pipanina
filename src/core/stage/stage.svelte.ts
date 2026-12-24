import { count, type Hand } from '../music/notes';
import type { Parsed, Verdict } from '../music/rhythm';
import type { ScoreStep } from '../music/melody';
import { ghosts, type KeyEvent } from '../io/keys';
import * as sound from '../io/sound';

/** Всё, что занятие показывает на экране. Занятия пишут сюда, компонент Stage.svelte рисует. */
/** on и lo красят клавишу целиком, hint и hint-l ставят на неё точку цвета правой или левой руки */
export type Mark = 'on' | 'lo' | 'hint' | 'hint-l' | 'bad';
export interface Action {
  label: string;
  primary?: boolean;
  on?: boolean;
  run: () => void;
}
export interface Brick {
  /** границы в полутонах, половинки это края клавиш */
  a: number;
  b: number;
  y: number;
  color: 'brass' | 'steel' | 'ivory';
  text: string;
}
export interface RollNote {
  n: number;
  hand: Hand;
  finger: number;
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
  dots = $state<{ n: number; text: string }[]>([]);
  roll = $state.raw<RollNote[] | null>(null);
  rollPos = $state(0);
  staff = $state.raw<StaffView | null>(null);
  lane = $state.raw<LaneView | null>(null);
  /** место в ритме, 0..1; null пока бегунка нет */
  playhead = $state<number | null>(null);
  actions = $state<Action[]>([]);
  lo = $state(60);
  names = $state<'all' | 'syllables' | 'none'>('all');
  /** след силы последних звуков, 0..1 */
  force = $state<number[]>([]);
  german = false;

  private timers = new Set<ReturnType<typeof setTimeout>>();
  private raf = 0;
  private epoch = 0;

  say(big: string, small = '') {
    this.big = big;
    this.small = small;
  }
  clear() {
    this.stopAll();
    this.marks = {};
    this.bricks = [];
    this.dots = [];
    this.roll = null;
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
  /** Нажатая клавиша вне показанного куска переносится на ту же ноту внутри него. */
  fold(n: number): number {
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
