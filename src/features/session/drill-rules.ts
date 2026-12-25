import type { Hand } from '../../core/music/notes';

/** single: звук прозвучал и отпущен; detached: каждая нота отдельно; legato: связно. */
export type Touch = 'single' | 'detached' | 'legato';
export interface DrillNote {
  n: number;
  finger: number;
  hand: Hand;
}

/** Пороги предварительные: выбраны до первых записей живой игры. Миллисекунды. */
export const LIMITS = {
  /** сколько минимум держать один звук */
  hold: 500,
  /** такая щель между связными нотами ещё не слышна как разрыв */
  gap: 40,
  /** дольше держать старую ноту поверх новой уже грязно */
  overlap: 300,
  /** разброс силы, при котором звуки кажутся одинаковыми (MIDI, 1..127) */
  force: 9,
} as const;

export type Fault = 'wrong' | 'short' | 'gap' | 'overlap' | 'joined';
export interface Pass {
  clean: boolean;
  faults: Fault[];
  /** сила нажатий; пусто, если источник её не сообщает */
  force: number[];
}
export interface KeyIn {
  type: 'on' | 'off';
  n: number;
  t: number;
  force: number | null;
  /** мышью нельзя держать две клавиши, поэтому связность по ней не судим */
  canOverlap: boolean;
}
export type Step = { kind: 'ignored' } | { kind: 'wrong'; n: number } | { kind: 'ok' } | { kind: 'pass'; pass: Pass };

/** Один проход упражнения. Ждёт верную клавишу, следит, как сняты и связаны ноты. */
export class DrillRun {
  pos = 0;
  private on: number[] = [];
  private off: (number | null)[] = [];
  private force: number[] = [];
  private wrong = false;
  private judgeTouch = true;

  constructor(
    readonly notes: readonly DrillNote[],
    readonly touch: Touch,
  ) {}

  get finishedPressing() {
    return this.pos >= this.notes.length;
  }

  handle(e: KeyIn): Step {
    if (e.type === 'on') {
      const need = this.notes[this.pos];
      if (!need) return { kind: 'ignored' };
      if (e.n !== need.n) {
        this.wrong = true;
        return { kind: 'wrong', n: e.n };
      }
      this.on.push(e.t);
      this.off.push(null);
      if (e.force !== null) this.force.push(e.force);
      if (!e.canOverlap) this.judgeTouch = false;
      this.pos++;
      return { kind: 'ok' };
    }
    const i = this.notes.findIndex((q, k) => q.n === e.n && k < this.pos && this.off[k] === null);
    if (i < 0) return { kind: 'ignored' };
    this.off[i] = e.t;
    if (this.finishedPressing && this.off.every((t) => t !== null)) return { kind: 'pass', pass: this.finish() };
    return { kind: 'ignored' };
  }

  private finish(): Pass {
    const faults = new Set<Fault>();
    if (this.wrong) faults.add('wrong');
    const last = this.notes.length - 1;
    this.notes.forEach((note, i) => {
      const held = this.off[i]! - this.on[i]!;
      if (this.touch === 'single' && held < LIMITS.hold) faults.add('short');
      if (i === last || !this.judgeTouch || this.touch === 'single') return;
      const gap = this.on[i + 1]! - this.off[i]!;
      // между руками и на той же клавише связность не требуем
      const sameHand = this.notes[i + 1]!.hand === note.hand && this.notes[i + 1]!.n !== note.n;
      if (this.touch === 'legato' && sameHand) {
        if (gap > LIMITS.gap) faults.add('gap');
        if (gap < -LIMITS.overlap) faults.add('overlap');
      }
      if (this.touch === 'detached' && gap < 0) faults.add('joined');
    });
    return { clean: faults.size === 0, faults: [...faults], force: this.force };
  }
}

export function spread(values: readonly number[]): number | null {
  if (values.length < 4) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
}

const ADVICE: Record<Fault, [string, string]> = {
  wrong: ['Была лишняя клавиша', 'Не торопись: сначала палец над клавишей, потом звук.'],
  short: ['Дай звуку прозвучать', 'Подержи клавишу, пока не услышишь, как звук тает, и только потом убирай руку.'],
  gap: ['Между нотами щель', 'Сначала нажми следующую, потом отпусти прежнюю.'],
  overlap: ['Ноты налезли друг на друга', 'Новая зазвучала, и прежний палец сразу отпускает.'],
  joined: ['Здесь ноты отдельно', 'Отпусти клавишу, дай кисти подняться, потом бери следующую.'],
};
export function advise(pass: Pass): [string, string] {
  return pass.faults[0] ? ADVICE[pass.faults[0]] : ['Чисто', ''];
}
