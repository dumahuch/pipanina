import { advise, DrillRun, LIMITS, spread, type DrillNote } from './drill-rules';
import { cap, explainWrong, isWhite, noteName, plural, type Hand } from '../../core/music/notes';
import { CLEAN_IN_ROW } from './plan';
import type { Variant } from './steps';
import type { KeyEvent } from '../../core/io/keys';
import type { Activity, Finger, Result, Stage } from '../../core/stage/stage.svelte';

const HANDS = { r: 'Правая рука', l: 'Левая рука' } as const;

/** Порция для рук. Ждёт верную клавишу, после каждого прохода говорит одну вещь. */
export class DrillActivity implements Activity {
  title: string;
  about: string;
  passes = 0;
  clean = 0;
  streak = 0;
  best = 0;
  private run: DrillRun;
  private stage!: Stage;
  private notes: DrillNote[];
  private force: number[] = [];
  private over = false;
  /** ошибся: до верной ноты на лаке стоит объяснение */
  private lost = false;
  private skipLift = new Set<number>();

  constructor(
    readonly variant: Variant,
    readonly hand: Hand,
    private readonly onEnd: () => void,
    calm = false,
  ) {
    this.notes = hand === 'r' ? variant.right : variant.left;
    this.title = variant.shared ? `Обе руки по очереди: ${variant.title.toLowerCase()}` : `${HANDS[hand]}: ${variant.title.toLowerCase()}`;
    this.about = variant.how + (calm ? ' Играй тише и медленнее: в прошлый раз кисть была зажата.' : '');
    this.run = new DrillRun(this.notes, variant.touch);
  }

  start(stage: Stage) {
    this.stage = stage;
    stage.clear();
    const lowest = Math.min(...this.notes.map((x) => x.n));
    stage.lo = lowest < 60 ? 48 : 60;
    stage.names = 'marked';
    stage.hand = this.variant.shared ? null : this.hand;
    stage.introduce(this.title, this.about);
    this.begin();
    stage.actions = [{ label: 'Послушать', edge: 'play', run: () => stage.play(this.notes.map((x) => [x.n]), this.variant.touch === 'single' ? 1.2 : 0.7) }];
  }
  private begin() {
    this.run = new DrillRun(this.notes, this.variant.touch);
    this.showNext();
  }
  private showNext() {
    const need = this.notes[this.run.pos];
    // подсказка уходит: сначала все пальцы, после первого чистого раза только следующий, после второго никаких
    const seen = new Map<number, Finger>();
    for (const x of [...this.notes.slice(this.run.pos), ...this.notes]) {
      const next = x === need;
      if (!seen.has(x.n)) seen.set(x.n, { n: x.n, hand: x.hand, finger: x.finger, next, gone: this.streak > 1 || (this.streak === 1 && !next) });
    }
    this.stage.fingers = [...seen.values()];
    this.stage.marks = {};
  }
  private nextName() {
    const need = this.notes[this.run.pos];
    return need ? cap(noteName(need.n)) : '';
  }
  private fingerHint() {
    const need = this.notes[this.run.pos];
    if (!need) return '';
    const who = this.variant.shared ? (need.hand === 'r' ? 'правая рука, ' : 'левая рука, ') : '';
    return cap(`${who}${need.finger}-й палец`) + (need.finger === 3 ? ', он средний.' : need.finger === 1 ? ', он большой.' : need.finger === 5 ? ', это мизинец.' : '.');
  }

  key(e: KeyEvent) {
    if (e.type === 'pedal' || this.over) return;
    if (e.type === 'off' && this.skipLift.delete(e.n)) return;
    const force = e.type === 'on' && e.src === 'midi' ? e.vel : null;
    const step = this.run.handle({ type: e.type, n: e.n, t: e.t, force, canOverlap: e.src !== 'mouse' });
    const s = this.stage;
    if (step.kind === 'wrong') {
      this.skipLift.add(e.n);
      const need = this.notes[this.run.pos]!;
      const n = s.fold(e.n);
      this.lost = true;
      this.streak = 0;
      this.showNext();
      s.marks = { [n]: 'bad' };
      s.say('Не эта', explainWrong(e.n, [need.n]) + (isWhite(e.n) ? '' : ' Белые клавиши стоят между чёрными.'));
      return;
    }
    if (step.kind === 'ok') {
      if (force !== null && this.variant.even) s.force = [...s.force, force / 127].slice(-10);
      this.showNext();
      if (this.lost && !this.run.finishedPressing) s.say(this.nextName(), this.fingerHint());
      this.lost = false;
      if (!this.run.finishedPressing) return;
      if (this.variant.touch === 'single') return s.say('Слушай', 'Держи, пока звук не начнёт таять. Потом отпусти.');
      // последнюю ноту держат слишком долго: напомнить, что её отпускают
      const run = this.run;
      s.later(1500, () => run === this.run && !this.over && s.say('Отпусти', 'Кисть мягко поднимается вместе с последней нотой.'));
      return;
    }
    if (step.kind !== 'pass') return;
    this.finishPass(step.pass);
  }

  private finishPass(pass: { clean: boolean; faults: Parameters<typeof advise>[0]['faults']; force: number[] }) {
    const s = this.stage;
    this.passes++;
    this.force.push(...pass.force);
    let [big, small] = advise(pass);
    let good = pass.clean;
    if (good && this.variant.even) {
      const sd = spread(this.force.slice(-5));
      if (sd !== null && sd > LIMITS.force) {
        good = false;
        [big, small] = ['Сила скачет', 'Опускай руку с одной и той же высоты, тогда звуки сравняются.'];
      }
    }
    if (good) {
      this.clean++;
      this.streak++;
      this.best = Math.max(this.best, this.streak);
      small =
        this.streak >= CLEAN_IN_ROW
          ? `${this.streak} ${plural(this.streak, 'раз', 'раза', 'раз')} подряд. Этого достаточно, дальше играй в удовольствие.`
          : `Подряд: ${this.streak} из ${CLEAN_IN_ROW}.`;
    } else this.streak = 0;
    this.begin();
    s.say(big, small);
    if (this.stopping) this.end();
  }

  private stopping = false;
  timeUp() {
    // не обрываем на середине прохода
    if (this.run.pos === 0) {
      this.end();
      return true;
    }
    this.stopping = true;
    return false;
  }
  private end() {
    if (this.over) return;
    this.over = true;
    this.onEnd();
  }
  stop() {
    this.over = true;
    this.stage?.stopAll();
  }
  result(): Result {
    const sd = spread(this.force);
    return {
      title: this.title,
      data: { hand: this.hand === 'r' ? 1 : 0, passes: this.passes, clean: this.clean, best: this.best, ...(sd === null ? {} : { spread: Math.round(sd) }) },
    };
  }
}
