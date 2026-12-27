import type { PieceNote, Step } from './score';

/** Правила игры по нотам без экрана и звука. */

/** «Ждать меня»: стоит на шаге, пока не нажаты все его ноты. Порядок внутри шага любой. */
export class WaitRun {
  pos = 0;
  /** сколько шагов взято без ошибки */
  first = 0;
  private got = new Set<number>();
  private dirty = false;
  constructor(readonly steps: readonly Step[]) {}
  get step(): Step | undefined {
    return this.steps[this.pos];
  }
  get left(): PieceNote[] {
    return this.step?.notes.filter((x) => !this.got.has(x.n)) ?? [];
  }
  get clean() {
    return this.first === this.steps.length;
  }
  /** done: шаг взят целиком; missed говорит, была ли в нём ошибка */
  hit(n: number): { kind: 'bad' | 'part' | 'done'; missed: boolean } {
    const s = this.step;
    if (!s || !s.notes.some((x) => x.n === n)) {
      this.dirty = true;
      return { kind: 'bad', missed: true };
    }
    this.got.add(n);
    if (this.left.length) return { kind: 'part', missed: this.dirty };
    const missed = this.dirty;
    if (!missed) this.first++;
    this.pos++;
    this.got.clear();
    this.dirty = false;
    return { kind: 'done', missed };
  }
}

/** Насколько рано или поздно нажатие ещё относится к ноте: полдоли, но не больше 350 мс. */
export const reach = (beatMs: number) => Math.min(beatMs / 2, 350);

/** «В темпе»: каждой ноте ищется ближайшее нажатие той же клавиши. */
export class TempoRun {
  extra = 0;
  readonly hits = new Map<number, number>();
  private open: PieceNote[];
  /** when переводит четверти в мс по performance.now() */
  constructor(
    readonly notes: readonly PieceNote[],
    readonly when: (at: number) => number,
    readonly slack: number,
  ) {
    this.open = [...notes].sort((a, b) => a.at - b.at);
  }
  hit(n: number, t: number): PieceNote | null {
    let best = -1;
    let dist = this.slack;
    for (let i = 0; i < this.open.length; i++) {
      const x = this.open[i]!;
      if (this.when(x.at) > t + this.slack) break;
      const d = Math.abs(this.when(x.at) - t);
      if (x.n === n && d <= dist) [best, dist] = [i, d];
    }
    if (best < 0) {
      this.extra++;
      return null;
    }
    const x = this.open.splice(best, 1)[0]!;
    this.hits.set(x.id, t);
    return x;
  }
  /** Ноты, время которых прошло без нажатия. */
  late(t: number): PieceNote[] {
    let k = 0;
    while (k < this.open.length && this.when(this.open[k]!.at) + this.slack < t) k++;
    return this.open.splice(0, k);
  }
}

export interface Evenness {
  /** разброс нажатий вокруг собственного темпа игрока, мс */
  ms: number;
  bpm: number;
}
/** Ровность: через нажатия проводится прямая. Её наклон это темп игрока, отклонения от неё это неровность. */
export function evenness(pairs: readonly (readonly [at: number, t: number])[]): Evenness | null {
  const n = pairs.length;
  if (n < 4) return null;
  const mx = pairs.reduce((s, p) => s + p[0], 0) / n;
  const my = pairs.reduce((s, p) => s + p[1], 0) / n;
  let a = 0;
  let b = 0;
  for (const [x, y] of pairs) {
    a += (x - mx) * (y - my);
    b += (x - mx) ** 2;
  }
  if (!b || a <= 0) return null;
  const k = a / b;
  const sd = Math.sqrt(pairs.reduce((s, [x, y]) => s + (y - my - k * (x - mx)) ** 2, 0) / n);
  return { ms: Math.round(sd), bpm: Math.round(60_000 / k) };
}
/** Пороги предварительные, на живой игре не подбирали. */
export const EVEN = 45;
export const NEARLY = 90;
