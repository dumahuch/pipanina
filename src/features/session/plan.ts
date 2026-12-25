import type { Hand } from '../../core/music/notes';
import { stepById, type LastPart } from './steps';

export type Group = 'hands-1' | 'theory' | 'hands-2' | 'rhythm' | 'last' | 'break';
export type Segment =
  | { kind: 'hand'; hand: Hand; group: Group; sec: number }
  | { kind: 'rest'; group: Group; sec: number; askFreedom: boolean }
  | { kind: 'lesson'; lesson: string; group: Group; sec: number }
  | { kind: 'last'; part: LastPart; group: Group; sec: number }
  | { kind: 'break'; group: Group; sec: number };

export type Minutes = 20 | 30;
export const GROUPS: { id: Group; title: string }[] = [
  { id: 'hands-1', title: 'Руки' },
  { id: 'theory', title: 'Теория' },
  { id: 'hands-2', title: 'Руки ещё раз' },
  { id: 'break', title: 'Перерыв' },
  { id: 'rhythm', title: 'Ритм и чтение' },
  { id: 'last', title: 'Слух или игра' },
];

/** Минуты взяты из плана обучения. done это сколько занятий на этом шаге уже было: по нему чередуются темы. */
export function buildSession(stepId: number, minutes: Minutes, done: number): Segment[] {
  const step = stepById(stepId);
  const turn = <T>(list: readonly T[]) => list[done % list.length]!;
  const long = minutes === 30;
  // порция не длиннее двух минут, после каждой отдых
  const hands = (group: Group): Segment[] =>
    (long ? (['r', 'l', 'r', 'l'] as const) : (['r', 'l'] as const)).flatMap((hand, i): Segment[] => [
      { kind: 'hand', hand, group, sec: long ? 85 : 120 },
      { kind: 'rest', group, sec: long ? 20 : 30, askFreedom: i === 0 },
    ]);
  const lesson = (id: string, group: Group, min: number): Segment => ({ kind: 'lesson', lesson: id, group, sec: min * 60 });
  return [
    ...hands('hands-1'),
    lesson(turn(step.theory), 'theory', long ? 5 : 3),
    ...hands('hands-2'),
    ...(long ? [{ kind: 'break', group: 'break', sec: 600 } as const] : []),
    lesson(turn(step.rhythm), 'rhythm', long ? 6 : 4),
    { kind: 'last', part: turn(step.last), group: 'last', sec: long ? 300 : 180 },
  ];
}

/** Перерыв в занятие не входит. */
export const playingSeconds = (list: readonly Segment[]) => list.reduce((s, x) => s + (x.kind === 'break' ? 0 : x.sec), 0);

export interface Progress {
  step: number;
  variant: number;
}
export const CLEAN_IN_ROW = 3;

/** Дальше только после трёх чистых подряд каждой рукой. Следующий шаг лишь предлагается, решает человек. */
export function advance(p: Progress, best: Record<Hand, number>): Progress & { ready: boolean } {
  const variants = stepById(p.step).variants;
  const ok = variants[p.variant]?.shared
    ? Math.max(best.r, best.l) >= CLEAN_IN_ROW
    : best.r >= CLEAN_IN_ROW && best.l >= CLEAN_IN_ROW;
  if (!ok) return { ...p, ready: false };
  if (p.variant < variants.length - 1) return { step: p.step, variant: p.variant + 1, ready: false };
  return { ...p, ready: true };
}
