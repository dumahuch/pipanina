import type { Hand } from '../../core/music/notes';

/** Пьеса без рисунка: что и когда звучит. Время в четвертях от начала. */
export interface PieceNote {
  id: number;
  /** клавиша MIDI */
  n: number;
  /** как нота названа в нотах: си-бемоль, а не ля-диез */
  name: string;
  at: number;
  len: number;
  hand: Hand;
  bar: number;
  finger?: number;
}
export interface Bar {
  at: number;
  len: number;
}
export interface Score {
  title: string;
  author: string;
  /** четвертей в минуту, как указано в нотах */
  bpm: number;
  /** через сколько четвертей щёлкает метроном */
  beat: number;
  /** четвертей в полном такте в начале пьесы: столько длится отсчёт */
  meter: number;
  bars: Bar[];
  notes: PieceNote[];
  /** украшения: сыграть можно, требовать не будем */
  graces: { n: number; at: number }[];
}
export type HandChoice = Hand | 'both';
/** Ноты, которые начинаются вместе. */
export interface Step {
  at: number;
  bar: number;
  notes: PieceNote[];
}

export const endOf = (s: Score) => {
  const last = s.bars.at(-1)!;
  return last.at + last.len;
};
export function barAt(s: Score, at: number): number {
  let i = s.bars.length - 1;
  while (i > 0 && s.bars[i]!.at > at + 1e-6) i--;
  return i;
}
export function stepsOf(notes: readonly PieceNote[]): Step[] {
  const steps: Step[] = [];
  for (const x of [...notes].sort((a, b) => a.at - b.at || a.n - b.n)) {
    const last = steps.at(-1);
    if (last && Math.abs(last.at - x.at) < 1e-4) last.notes.push(x);
    else steps.push({ at: x.at, bar: x.bar, notes: [x] });
  }
  return steps;
}
/** На сколько октав сдвинуть три октавы экрана, чтобы на них легло больше нот. Ответ в полутонах. */
export function shiftFor(notes: readonly PieceNote[], low: number, high: number): number {
  let best = 0;
  let most = -1;
  for (const shift of [0, -12, 12, -24, 24]) {
    const fit = notes.filter((x) => x.n >= low + shift && x.n <= high + shift).length;
    if (fit > most) [best, most] = [shift, fit];
  }
  return best;
}
/** С какого темпа начинать разучивать: шесть десятых от указанного, но не медленнее сорока. */
export const easyTempo = (bpm: number) => Math.min(bpm, Math.max(40, Math.round((bpm * 0.6) / 5) * 5));
