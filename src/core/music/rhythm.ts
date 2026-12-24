/** Ритм: запись рисунка, проверка начала и длины звуков. Время в долях. */
const LENGTH: Record<string, number> = { w: 4, h: 2, q: 1, e: 0.5 };

export interface Pattern {
  title: string;
  tab: string;
  meter: number;
  /** w целая, h половинная, q четверть, e восьмая; r на конце это пауза; | граница такта */
  score: string;
  say: string;
}
export interface RhythmNote {
  kind: string;
  at: number;
  len: number;
  rest: boolean;
}
export interface Parsed {
  notes: RhythmNote[];
  bars: number[];
  beats: number;
  meter: number;
}
export interface Tap {
  on: number;
  off: number | null;
}
export type Verdict = 'ok' | 'рано' | 'поздно' | 'нет';

export function parsePattern(p: Pick<Pattern, 'score' | 'meter'>): Parsed {
  let at = 0;
  const notes: RhythmNote[] = [];
  const bars: number[] = [];
  p.score.split('|').forEach((bar, i) => {
    if (i) bars.push(at);
    const from = at;
    for (const token of bar.trim().split(/\s+/)) {
      const len = LENGTH[token[0]!];
      if (!len) throw new Error(`Неизвестная длительность: ${token}`);
      notes.push({ kind: token[0]!, at, len, rest: token.endsWith('r') });
      at += len;
    }
    if (at - from !== p.meter) throw new Error(`Такт ${i + 1}: ${at - from} долей вместо ${p.meter}`);
  });
  return { notes, bars, beats: at, meter: p.meter };
}

export interface Judged {
  verdicts: Verdict[];
  extra: number;
  /** сколько долгих нот отпущено заметно раньше срока */
  short: number;
  /** средний сдвиг в долях, который вычли как задержку звука */
  offset: number;
}

/**
 * Сверяет нажатия с рисунком. Постоянный сдвиг до 120 мс вычитается: это задержка звука, а не ошибка игрока.
 * beat это длина доли в секундах. Допуск 0,16 с предварительный, на живых записях ещё не подбирали.
 */
export function judgeRhythm(p: Parsed, taps: readonly Tap[], beat: number): Judged {
  const expected = p.notes.filter((n) => !n.rest);
  const shifts = expected
    .map((e) => taps.reduce((a, t) => (Math.abs(t.on - e.at) < Math.abs(a) ? t.on - e.at : a), 99))
    .filter((d) => Math.abs(d) < 0.5)
    .sort((a, b) => a - b);
  const limit = 0.12 / beat;
  const offset = Math.max(-limit, Math.min(limit, shifts[shifts.length >> 1] ?? 0));
  const left = [...taps];
  let short = 0;
  const verdicts = expected.map((e, i): Verdict => {
    const before = i ? e.at - expected[i - 1]!.at : 1;
    const after = i < expected.length - 1 ? expected[i + 1]!.at - e.at : 1;
    const window = Math.min(before, after, 1) / 2;
    let best = -1;
    let dist = 9;
    left.forEach((t, k) => {
      const d = Math.abs(t.on - offset - e.at);
      if (d < dist) {
        dist = d;
        best = k;
      }
    });
    if (best < 0 || dist > window) return 'нет';
    const tap = left.splice(best, 1)[0]!;
    if (e.len >= 2 && tap.off !== null && tap.off - tap.on < e.len * 0.6) short++;
    const d = tap.on - offset - e.at;
    if (Math.abs(d) <= Math.min(0.16 / beat, window * 0.75)) return 'ok';
    return d < 0 ? 'рано' : 'поздно';
  });
  return { verdicts, extra: left.length, short, offset };
}
