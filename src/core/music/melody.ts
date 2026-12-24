import { pick } from './notes';

export interface ScoreStep {
  /** [клавиша, длина в четвертях]; длина 0 это одна головка без штиля */
  notes: [number, number][];
  bar: number;
  hidden?: boolean;
}

const FIVE = [0, 2, 4, 5, 7];
/** Мелодия из пяти нот: в основном шаги, изредка скачок, начало и конец на до. */
export function makeTune(meter: 3 | 4, base: number): ScoreStep[] {
  const lengths = [1, 1, 1, 1, 1, 1, 2];
  const bars = meter === 4 ? lengths : [1, 1, 1, 1, 2];
  let i = 0;
  let at = 0;
  return bars.map((len, k) => {
    const left = bars.length - 1 - k;
    if (!left) i = 0;
    else if (k) i = pick([-2, -1, -1, 1, 1, 2].map((d) => i + d).filter((x) => x >= 0 && x <= 4 && x <= left * 2));
    const step = { notes: [[base + FIVE[i]!, len]] as [number, number][], bar: Math.floor(at / meter) };
    at += len;
    return step;
  });
}
