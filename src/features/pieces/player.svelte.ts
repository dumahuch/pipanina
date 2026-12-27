import * as sound from '../../core/io/sound';
import type { KeyEvent } from '../../core/io/keys';
import { cap, count, explainWrong, type Hand } from '../../core/music/notes';
import type { Finger, Stage } from '../../core/stage/stage.svelte';
import { HIGH, LOW } from '../../core/stage/geometry';
import { EVEN, evenness, NEARLY, reach, TempoRun, WaitRun } from './rules';
import { barAt, stepsOf, type HandChoice, type PieceNote, type Score } from './score';

export type Mode = 'wait' | 'tempo';
/** now ждёт нажатия, done сыграна, miss с ошибкой или пропущена */
export type Look = '' | 'now' | 'done' | 'miss';
export interface Slip {
  bad: number;
  slow: number;
}
export interface Choice {
  mode: Mode;
  hand: HandChoice;
  /** подсказка на клавишах сразу; иначе она приходит после ошибки или долгой заминки */
  cue: boolean;
  bpm: number;
}

const STUCK = 4000;
/** звук готовим заранее, чтобы он не зависел от задержек экрана */
const AHEAD = 300;
const OTHER = 0.3;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Игра одной пьесы: что ждём, что звучит, что получилось. Рисуют Sheet, Falls и Seat. */
export class Player {
  mode = $state<Mode>('wait');
  hand = $state<HandChoice>('both');
  cue = $state(true);
  bpm = $state(60);
  loop = $state.raw<[number, number] | null>(null);
  /** listen играет программа, play играет человек по счёту */
  running = $state<null | 'listen' | 'play'>(null);
  /** в «Ждать меня» уже взят хотя бы один шаг */
  begun = $state(false);
  done = $state(false);
  slips = $state.raw<Slip[]>([]);
  /** такт под рукой */
  bar = $state(0);
  looks = $state.raw<Look[]>([]);
  /** что делает правая кнопка у края клавиш */
  onward = $state.raw<{ label: string; run: () => void } | null>(null);

  /** рисовальщики положения: получают время в четвертях, true значит нужен ещё кадр */
  readonly views = new Set<(at: number, now: number) => boolean | void>();
  private wait = new WaitRun([]);
  private tempo: TempoRun | null = null;
  private at = 0;
  private aim = 0;
  private raf = 0;
  private before = 0;
  private since = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private stuck: ReturnType<typeof setTimeout> | undefined;
  private rounds = 0;
  private waiting = false;

  constructor(
    readonly score: Score,
    private readonly stage: Stage,
    choice: Choice,
  ) {
    Object.assign(this, choice);
    this.reset();
  }

  get range(): [number, number] {
    return this.loop ?? [0, this.score.bars.length - 1];
  }
  get from() {
    return this.score.bars[this.range[0]]!.at;
  }
  get to() {
    const b = this.score.bars[this.range[1]]!;
    return b.at + b.len;
  }
  mine = (x: PieceNote) => this.hand === 'both' || x.hand === this.hand;
  inside = (x: PieceNote) => x.bar >= this.range[0] && x.bar <= this.range[1];

  /** Любая перемена настроек начинает отрывок сначала. */
  set(change: Partial<Choice>) {
    Object.assign(this, change);
    this.reset();
  }
  /** Первое нажатие на такт повторяет его, второе на другой такт растягивает повтор, на тот же снимает. */
  pickBar(b: number) {
    const l = this.loop;
    if (!l) this.loop = [b, b];
    else if (l[0] === l[1] && l[0] === b) this.loop = null;
    else if (b < l[0]) this.loop = [b, l[1]];
    else if (b > l[1]) this.loop = [l[0], b];
    else this.loop = [b, b];
    this.reset();
  }
  whole = () => {
    this.loop = null;
    this.reset();
  };

  reset = () => {
    this.halt();
    this.done = false;
    this.rounds = 0;
    this.slips = this.score.bars.map(() => ({ bad: 0, slow: 0 }));
    this.pass();
    if (this.mode === 'tempo') {
      this.stage.say(this.loop ? this.loopText() : 'Играй по счёту', `Темп ${this.bpm}. Сначала один такт отсчёта.`);
      this.onward = { label: 'Начать', run: this.play };
    }
  };
  /** Снять всё, что звучит и ждёт своего времени. */
  private halt() {
    this.waiting = false;
    clearTimeout(this.stuck);
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.stage.stopAll();
    this.running = null;
    this.tempo = null;
    this.stage.free = true;
    this.stage.marks = {};
    this.stage.fingers = [];
  }
  private pass() {
    this.wait = new WaitRun(stepsOf(this.score.notes.filter((x) => this.mine(x) && this.inside(x))));
    this.looks = this.score.notes.map(() => '');
    this.begun = false;
    this.since = 0;
    this.onward = null;
    this.move(this.wait.step?.at ?? this.from);
    if (this.mode === 'wait') this.ask();
  }
  private paint(change: (looks: Look[]) => void) {
    const next = [...this.looks];
    change(next);
    this.looks = next;
  }
  private slip(bar: number, kind: keyof Slip) {
    this.slips = this.slips.map((s, i) => (i === bar ? { ...s, [kind]: s[kind] + 1 } : s));
  }
  private loopText = () => {
    const [a, b] = this.range;
    return a === b ? `Повтор такта ${a + 1}` : `Повтор тактов ${a + 1}–${b + 1}`;
  };

  /* ---------- подсказки ---------- */
  private onScreen = (n: number) => n >= LOW + this.stage.shift && n <= HIGH + this.stage.shift;
  private point(list: readonly PieceNote[]) {
    const seen = list.filter((x) => this.onScreen(x.n));
    const fingers: Finger[] = seen.flatMap((x) => (x.finger ? [{ n: x.n, hand: x.hand, finger: x.finger, next: true, gone: false }] : []));
    this.stage.fingers = fingers;
    this.stage.marks = Object.fromEntries(seen.filter((x) => !x.finger).map((x) => [x.n, x.hand === 'l' ? 'hint-l' : 'hint']));
  }
  private title(list: readonly PieceNote[]) {
    const part = (h: Hand) => list.filter((x) => x.hand === h).map((x) => x.name).join(', ');
    const [l, r] = [part('l'), part('r')];
    return cap(l && r ? `${l} левой и ${r} правой` : l || r);
  }
  private ask(show = this.cue) {
    clearTimeout(this.stuck);
    const s = this.wait.step;
    if (!s) return;
    const left = this.wait.left;
    this.paint((k) => {
      for (const x of s.notes) k[x.id] = left.includes(x) ? 'now' : 'done';
    });
    if (show) this.point(left);
    else {
      this.stage.marks = {};
      this.stage.fingers = [];
      this.stuck = setTimeout(() => this.mode === 'wait' && !this.running && !this.done && this.ask(true), STUCK);
    }
    const off = left.find((x) => !this.onScreen(x.n));
    const where = this.loop ? this.loopText() : `Такт ${s.bar + 1}`;
    if (!show) this.stage.say(this.begun ? 'Дальше по нотам' : 'Играй по нотам', `${where}. Если застрянешь, клавиша подсветится.`);
    else {
      const f = left.flatMap((x) => (x.finger ? [x.finger] : []));
      const fingers = f.length === 1 ? `, палец ${f[0]}` : f.length > 1 ? `, пальцы ${f.join(' и ')}` : '';
      this.stage.say(this.title(left), off ? `${where}. Клавиша ${off.n < LOW + this.stage.shift ? 'левее' : 'правее'} тех, что на экране.` : `${where}${fingers}.`);
    }
  }

  /* ---------- «Ждать меня» ---------- */
  private waitKey(n: number) {
    const s = this.wait.step;
    if (!s || this.done) return;
    if (!s.notes.some((x) => x.n === n) && this.score.graces.some((g) => g.n === n && Math.abs(g.at - s.at) < 1)) return;
    const { kind, missed } = this.wait.hit(n);
    if (kind === 'bad') {
      this.slip(s.bar, 'bad');
      this.ask(true);
      const need = this.wait.left;
      const near = need.reduce((a, x) => (Math.abs(x.n - n) < Math.abs(a.n - n) ? x : a));
      this.stage.marks = { ...this.stage.marks, [n]: 'bad' };
      const same = need.some((x) => (x.n - n) % 12 === 0);
      this.stage.say('Не эта', same ? explainWrong(n, need.map((x) => x.n)) : `${cap(near.name)} ${near.n > n ? 'правее' : 'левее'}.`);
      return;
    }
    if (kind === 'part') return this.ask(this.cue || Object.keys(this.stage.marks).length + this.stage.fingers.length > 0);
    const now = performance.now();
    const pause = now - this.since;
    if (this.since && pause > 3000 && pause < 30_000) this.slip(s.bar, 'slow');
    this.since = now;
    this.begun = true;
    this.paint((k) => {
      for (const x of s.notes) k[x.id] = missed ? 'miss' : 'done';
    });
    this.accompany(s.at, this.wait.step?.at ?? this.to);
    if (this.wait.step) {
      this.move(this.wait.step.at);
      this.onward = { label: 'Сначала', run: this.reset };
      return this.ask();
    }
    this.stage.marks = {};
    this.stage.fingers = [];
    clearTimeout(this.stuck);
    if (this.loop) {
      const clean = this.wait.clean;
      this.rounds = clean ? this.rounds + 1 : 0;
      this.pass();
      this.onward = { label: 'Вся пьеса', run: this.whole };
      this.stage.small = clean ? `Чисто ${count(this.rounds, 'раз', 'раза', 'раз')} подряд. Ещё круг.` : 'Были ошибки. Ещё круг.';
      return;
    }
    this.finish(this.wait.clean ? 'Без единой ошибки' : `С первого раза ${this.wait.first} из ${this.wait.steps.length}`, '');
  }
  /** Руку, которой человек не играет, до следующего шага доигрывает программа. */
  private accompany(from: number, to: number) {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    if (this.hand === 'both') return;
    const q = 60_000 / this.bpm;
    for (const x of this.score.notes) {
      if (this.mine(x) || !this.inside(x) || x.at < from - 1e-4 || x.at >= to - 1e-4) continue;
      const id = setTimeout(() => {
        this.timers.delete(id);
        sound.note(x.n, performance.now(), x.len * q * 0.95, OTHER);
      }, (x.at - from) * q);
      this.timers.add(id);
    }
  }

  /* ---------- по счёту ---------- */
  listen = () => this.start('listen');
  play = () => this.start('play');
  stop = () => this.reset();
  private start(kind: 'listen' | 'play') {
    this.halt();
    this.done = false;
    this.stage.free = false;
    this.running = kind;
    this.onward = null;
    this.slips = this.score.bars.map(() => ({ bad: 0, slow: 0 }));
    this.looks = this.score.notes.map(() => '');
    this.stage.say(kind === 'listen' ? 'Слушай' : 'Приготовься', this.loop ? this.loopText() : `Темп ${this.bpm}`);
    this.move(this.from, true);
    this.waiting = true;
    // stopAll внутри halt отменит запуск, если человек успел передумать
    this.stage.whenReady(() => this.waiting && this.run(kind));
  }
  private run(kind: 'listen' | 'play') {
    this.waiting = false;
    const q = 60_000 / this.bpm;
    const { from, to } = this;
    const beat = this.score.beat;
    const lead = kind === 'play' ? this.score.meter : 0;
    const zero = performance.now() + 350 + lead * q;
    const when = (at: number) => zero + (at - from) * q;
    const inside = this.score.notes.filter(this.inside).sort((a, b) => a.at - b.at);
    const need = kind === 'play' ? inside.filter(this.mine) : [];
    const others = kind === 'play' ? inside.filter((x) => !this.mine(x)) : inside;
    const run = (this.tempo = kind === 'play' ? new TempoRun(need, when, reach(beat * q)) : null);
    const steps = stepsOf(need);
    let sent = 0;
    let click = -lead;
    let step = 0;
    let shown = 0;
    let counted = 0;
    this.stage.everyFrame((now) => {
      for (let x = others[sent]; x && when(x.at) < now + AHEAD; x = others[++sent]) sound.note(x.n, when(x.at), x.len * q * 0.95, kind === 'listen' ? (x.hand === 'l' ? 0.42 : 0.6) : OTHER);
      for (; kind === 'play' && click < to - from - 1e-6 && zero + click * q < now + AHEAD; click += beat) sound.click(zero + click * q, this.strong(from + click));
      const at = from + (now - zero) / q;
      if (kind === 'play') {
        if (at < from) {
          const k = Math.floor((at - from + lead) / beat) + 1;
          if (k > 0 && k !== counted) this.stage.big = String((counted = k));
        } else if (counted >= 0) {
          counted = -1;
          this.stage.say('Играй', this.loop ? this.loopText() : `Темп ${this.bpm}`);
        }
        const late = run!.late(now);
        if (late.length) {
          this.paint((k) => {
            for (const x of late) k[x.id] = 'miss';
          });
          for (const b of new Set(late.map((x) => x.bar))) this.slip(b, 'bad');
        }
        while (steps[step] && now > when(steps[step]!.at) + q * 0.15) step++;
        if (this.cue && steps[step] && shown !== step + 1) {
          shown = step + 1;
          this.point(steps[step]!.notes);
        }
      } else if (inside[shown] && when(inside[shown]!.at) <= now) {
        this.paint((k) => {
          for (; inside[shown] && when(inside[shown]!.at) <= now; shown++) k[inside[shown]!.id] = 'done';
        });
      }
      // после отсчёта из-за такта ноты подъезжают заранее
      this.show(Math.min(at, to), now);
      if (now < when(to) + (run?.slack ?? 0)) return true;
      if (run) this.judge(run);
      else this.reset();
      return false;
    });
  }
  /** Сильная доля: начало такта, где бы он ни начинался. */
  private strong(at: number) {
    if (at < this.from - 1e-6) return Math.abs(at - this.from + this.score.meter) < 1e-6;
    return Math.abs(this.score.bars[barAt(this.score, at)]!.at - at) < 1e-6;
  }
  private tempoKey(n: number, t: number) {
    const run = this.tempo;
    // до конца отсчёта можно пробовать клавиши
    if (!run || t < run.when(this.from) - run.slack) return;
    const x = run.hit(n, t);
    if (x) return this.paint((k) => (k[x.id] = 'done'));
    const at = this.at;
    if (this.score.graces.some((g) => g.n === n && Math.abs(g.at - at) < 1)) return void run.extra--;
    this.slip(barAt(this.score, at), 'bad');
    this.stage.marks = { ...this.stage.marks, [n]: 'bad' };
    const id = setTimeout(() => {
      this.timers.delete(id);
      const { [n]: gone, ...rest } = this.stage.marks;
      if (gone === 'bad') this.stage.marks = rest;
    }, 450);
    this.timers.add(id);
  }
  private judge(run: TempoRun) {
    this.halt();
    const hit = run.hits.size;
    const all = run.notes.length;
    if (!hit && !run.extra) {
      this.reset();
      return this.stage.say('Ничего не слышно', 'Подключи пианино или играй по клавишам на экране.');
    }
    const e = evenness(run.notes.filter((x) => run.hits.has(x.id)).map((x) => [x.at, run.hits.get(x.id)!]));
    const even = !!e && e.ms < NEARLY;
    const said = [];
    if (run.extra) said.push(`Лишних нажатий: ${run.extra}.`);
    if (e) said.push(`${e.ms < EVEN ? 'Ровно' : even ? 'Почти ровно' : 'Неровно'}.`, Math.abs(e.bpm - this.bpm) > this.bpm * 0.04 ? `Твой темп ${e.bpm} вместо ${this.bpm}.` : '');
    if (hit === all && !run.extra && even && this.bpm < this.score.bpm) {
      this.bpm = Math.min(this.score.bpm, this.bpm + 5);
      said.push(`Дальше чуть быстрее: ${this.bpm}.`);
    }
    this.finish(hit === all ? 'Все ноты верные' : `Верно ${hit} из ${all}`, said.filter(Boolean).join(' '));
  }
  private finish(big: string, small: string) {
    this.done = true;
    let hard = -1;
    let most = 0;
    this.slips.forEach((s, i) => {
      const v = s.bad * 2 + s.slow;
      if (v > most) [hard, most] = [i, v];
    });
    const again = this.mode === 'tempo' ? this.play : this.reset;
    this.onward = { label: 'Ещё раз', run: again };
    if (hard >= 0 && !this.loop) {
      small += ` Труднее всего такт ${hard + 1}.`;
      this.onward = {
        label: `Повторить такт ${hard + 1}`,
        run: () => {
          this.loop = [hard, hard];
          this.reset();
        },
      };
    }
    this.stage.say(big, small.trim() || 'Можно ещё раз или взять другую руку.');
  }

  /* ---------- нажатия и движение ---------- */
  key = (e: KeyEvent) => {
    if (e.type !== 'on') return;
    if (this.running === 'play') this.tempoKey(e.n, e.t);
    else if (!this.running && this.mode === 'wait') this.waitKey(e.n);
  };
  /** Чья рука берёт эту клавишу сейчас: ближайшая по времени нота с той же высотой. */
  owner = (n: number): Hand => {
    let hand: Hand = this.hand === 'both' ? (n < 60 ? 'l' : 'r') : this.hand;
    let dist = 4;
    for (const x of this.score.notes) {
      const d = Math.abs(x.at - this.at);
      if (x.n === n && d < dist) [hand, dist] = [x.hand, d];
    }
    return hand;
  };
  private show(at: number, now: number): boolean {
    this.at = this.aim = at;
    const b = barAt(this.score, at);
    if (b !== this.bar) this.bar = b;
    let more = false;
    for (const f of this.views) more = !!f(at, now) || more;
    return more;
  }
  /** Подвинуть ноты к новому месту плавно. */
  private move(at: number, jump = calm()) {
    this.aim = at;
    if (jump) this.at = at;
    this.wake();
  }
  /** Перерисовать положение: после смены размера, вида или настроек. */
  wake = () => {
    if (this.raf || (this.running && !this.waiting)) return;
    this.before = performance.now();
    const step = (now: number) => {
      this.raf = 0;
      if (this.running && !this.waiting) return;
      const aim = this.aim;
      const k = 1 - Math.exp(-(now - this.before) / 65);
      this.before = now;
      const at = Math.abs(aim - this.at) < 0.004 ? aim : this.at + (aim - this.at) * k;
      const more = this.show(at, now);
      this.aim = aim;
      if (more || at !== aim) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  };
  leave() {
    this.halt();
    cancelAnimationFrame(this.raf);
    this.views.clear();
  }
}
