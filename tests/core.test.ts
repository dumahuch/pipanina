import { describe, expect, it } from 'vitest';
import { DrillRun, type KeyIn } from '../src/features/session/drill-rules';
import { makeTune } from '../src/core/music/melody';
import { degree, explainWrong, letter, natural, noteName, plural } from '../src/core/music/notes';
import { advance, buildSession, playingSeconds } from '../src/features/session/plan';
import { judgeRhythm, parsePattern } from '../src/core/music/rhythm';
import { STEPS } from '../src/features/session/steps';
import { parseMidi } from '../src/core/io/keys';
import { parseBackup } from '../src/core/io/store';
import { evenness, TempoRun, WaitRun } from '../src/features/pieces/rules';
import { barAt, easyTempo, shiftFor, stepsOf, type PieceNote, type Score } from '../src/features/pieces/score';
import { LENGTHS, METER, PULSE } from '../src/features/lessons/ritm';

describe('ноты', () => {
  it('клавиша и место на стане совпадают на всей клавиатуре', () => {
    for (let n = 21; n <= 108; n++) {
      const d = degree(n);
      expect(natural(d)).toBeLessThanOrEqual(n);
      expect(natural(d + 1)).toBeGreaterThan(n);
    }
    expect(degree(60)).toBe(0);
    expect(degree(48)).toBe(-7);
    expect([48, 52, 55, 59, 67].map(noteName)).toEqual(['до', 'ми', 'соль', 'си', 'соль']);
  });
  it('си по-немецки H', () => {
    expect(letter(71)).toBe('B');
    expect(letter(71, true)).toBe('H');
  });
  it('говорит, куда идти', () => {
    expect(explainWrong(62, [64])).toBe('Это ре, а ми правее.');
    expect(explainWrong(52, [64])).toContain('октава ниже');
  });
  it('склоняет', () => expect([1, 2, 5, 11, 21, 112].map((k) => plural(k, 'а', 'б', 'в'))).toEqual(['а', 'б', 'в', 'в', 'а', 'в']));
});

describe('MIDI', () => {
  it('сила 0 это отпускание, канал любой', () => {
    expect(parseMidi([0x93, 60, 0], 5)).toMatchObject({ type: 'off', n: 60 });
    expect(parseMidi([0x90, 60, 70], 5)).toMatchObject({ type: 'on', vel: 70 });
    expect(parseMidi([0xb0, 64, 30], 5)).toMatchObject({ type: 'pedal', down: false });
    expect(parseMidi([0xf8], 5)).toBeNull();
    expect(parseMidi([0xfe], 5)).toBeNull();
  });
});

/** [нота, нажата, отпущена] */
function play(notes: [number, number, number][], run: DrillRun, canOverlap = true) {
  const events = notes.flatMap(([n, on, off]): KeyIn[] => [
    { type: 'on', n, t: on, force: 60, canOverlap },
    { type: 'off', n, t: off, force: null, canOverlap },
  ]);
  events.sort((a, b) => a.t - b.t);
  const out = events.map((e) => run.handle(e));
  const last = out.at(-1)!;
  return last.kind === 'pass' ? last.pass : null;
}
const pair = STEPS[2]!.variants[0]!.right;
describe('упражнение для рук', () => {
  it('связно', () => {
    expect(play([[64, 0, 520], [65, 500, 1000]], new DrillRun(pair, 'legato'))).toMatchObject({ clean: true });
    expect(play([[64, 0, 400], [65, 500, 1000]], new DrillRun(pair, 'legato'))?.faults).toEqual(['gap']);
    expect(play([[64, 0, 950], [65, 500, 1000]], new DrillRun(pair, 'legato'))?.faults).toEqual(['overlap']);
  });
  it('порознь', () => {
    expect(play([[64, 0, 400], [65, 500, 1000]], new DrillRun(pair, 'detached'))?.clean).toBe(true);
    expect(play([[64, 0, 520], [65, 500, 1000]], new DrillRun(pair, 'detached'))?.faults).toEqual(['joined']);
  });
  it('мышь за связность не ругаем', () => expect(play([[64, 0, 300], [65, 500, 800]], new DrillRun(pair, 'legato'), false)?.clean).toBe(true));
  it('один звук надо подержать', () => {
    const one = STEPS[0]!.variants[0]!.right;
    expect(play([[64, 0, 200]], new DrillRun(one, 'single'))?.faults).toEqual(['short']);
    expect(play([[64, 0, 900]], new DrillRun(one, 'single'))?.clean).toBe(true);
  });
  it('повтор той же ноты и лишние клавиши', () => {
    const back = STEPS[1]!.variants[1]!.right;
    expect(play([[64, 0, 600], [76, 1000, 1700], [64, 2000, 2700]], new DrillRun(back, 'single'))?.clean).toBe(true);
    expect(play([[62, 0, 50], [64, 100, 620], [65, 600, 1000]], new DrillRun(pair, 'legato'))?.faults).toEqual(['wrong']);
  });
});

describe('шаги', () => {
  it('ноты и пальцы как в плане', () => {
    const five = STEPS[4]!.variants[1]!;
    expect(five.right.map((x) => [x.n, x.finger])).toEqual([[60, 1], [62, 2], [64, 3], [65, 4], [67, 5]]);
    expect(five.left.map((x) => [x.n, x.finger])).toEqual([[48, 5], [50, 4], [52, 3], [53, 2], [55, 1]]);
    // в пяти нотах у каждой клавиши свой палец, у левой он зеркальный
    const finger: Record<number, number> = { 0: 1, 2: 2, 4: 3, 5: 4, 7: 5 };
    for (const v of STEPS.slice(3).flatMap((s) => s.variants))
      for (const x of [...v.right, ...v.left]) expect(x.finger).toBe(x.hand === 'r' ? finger[x.n % 12] : 6 - finger[x.n % 12]!);
  });
});

describe('занятие', () => {
  it('ровно 20 и 30 минут, порция не длиннее двух', () => {
    for (const s of STEPS)
      for (const done of [0, 1, 2, 5]) {
        expect(playingSeconds(buildSession(s.id, 20, done))).toBe(1200);
        const long = buildSession(s.id, 30, done);
        expect(playingSeconds(long)).toBe(1800);
        expect(long.some((x) => x.kind === 'break')).toBe(true);
        expect(long.every((x) => x.kind !== 'hand' || x.sec <= 120)).toBe(true);
      }
  });
  it('дальше только после трёх чистых каждой рукой', () => {
    expect(advance({ step: 4, variant: 0 }, { r: 3, l: 2 })).toMatchObject({ variant: 0, ready: false });
    expect(advance({ step: 4, variant: 0 }, { r: 3, l: 3 })).toMatchObject({ variant: 1, ready: false });
    expect(advance({ step: 4, variant: 2 }, { r: 3, l: 4 })).toMatchObject({ variant: 2, ready: true });
    expect(advance({ step: 6, variant: 0 }, { r: 3, l: 0 }).variant).toBe(1);
  });
});

describe('ритм', () => {
  const p = parsePattern({ meter: 4, score: 'q q h | h hr' });
  const at = [0, 1, 2, 4];
  const taps = (shift: number, off = 0.9) => at.map((t, i) => ({ on: t + shift, off: t + shift + (i > 1 ? 2 : 1) * off }));
  it('все рисунки уроков складываются в такты', () => {
    for (const t of [PULSE, LENGTHS, METER]) for (const x of t.patterns) expect(() => parsePattern(x)).not.toThrow();
    expect(() => parsePattern({ meter: 4, score: 'q q h q' })).toThrow();
  });
  it('постоянную задержку прощает, ошибку нет', () => {
    expect(judgeRhythm(p, taps(0.1), 1).verdicts).toEqual(['ok', 'ok', 'ok', 'ok']);
    const late = taps(0);
    late[1]!.on += 0.3;
    expect(judgeRhythm(p, late, 1).verdicts[1]).toBe('поздно');
    expect(judgeRhythm(p, taps(0).slice(0, 3), 1).verdicts[3]).toBe('нет');
    expect(judgeRhythm(p, [...taps(0), { on: 6.5, off: 6.6 }], 1).extra).toBe(1);
    expect(judgeRhythm(p, [], 1).verdicts).toEqual(['нет', 'нет', 'нет', 'нет']);
  });
  it('замечает рано отпущенные половинные', () => {
    expect(judgeRhythm(p, taps(0), 1).short).toBe(0);
    expect(judgeRhythm(p, taps(0, 0.4), 1).short).toBe(2);
  });
});

it('мелодия начинается и кончается на до и заполняет такты', () => {
  for (let k = 0; k < 300; k++)
    for (const meter of [3, 4] as const) {
      const t = makeTune(meter, 48);
      expect([t[0]!.notes[0]![0], t.at(-1)!.notes[0]![0]]).toEqual([48, 48]);
      expect(t.reduce((s, x) => s + x.notes[0]![1], 0) % meter).toBe(0);
      t.slice(1).forEach((x, i) => expect(Math.abs(x.notes[0]![0] - t[i]!.notes[0]![0])).toBeLessThanOrEqual(4));
    }
});

it('чужой файл не принимается за копию', () => {
  expect(() => parseBackup('привет')).toThrow('не читается');
  expect(() => parseBackup('{}')).toThrow('не копия');
  expect(() => parseBackup('{"app":"pipanina","version":1,"sessions":[{}]}')).toThrow('повреждена');
  expect(parseBackup('{"app":"pipanina","version":1,"sessions":[]}').settings).toEqual({});
});

describe('пьесы', () => {
  const note = (id: number, n: number, at: number, len = 1): PieceNote => ({ id, n, name: '', at, len, hand: n < 60 ? 'l' : 'r', bar: Math.floor(at / 4) });
  const line = [note(0, 64, 0), note(1, 48, 0, 4), note(2, 64, 1), note(3, 65, 2)];
  it('ноты вместе это один шаг', () => expect(stepsOf(line).map((s) => s.notes.map((x) => x.n))).toEqual([[48, 64], [64], [65]]));
  it('ждёт все ноты шага, порядок любой, ошибку помнит', () => {
    const w = new WaitRun(stepsOf(line));
    expect(w.hit(64)).toEqual({ kind: 'part', missed: false });
    expect(w.hit(64).kind).toBe('part');
    expect(w.hit(50).kind).toBe('bad');
    expect(w.hit(48)).toEqual({ kind: 'done', missed: true });
    expect(w.hit(64)).toEqual({ kind: 'done', missed: false });
    expect(w.hit(65).kind).toBe('done');
    expect([w.first, w.clean, w.step]).toEqual([2, false, undefined]);
  });
  it('по счёту: повтор той же клавиши достаётся ближайшей ноте', () => {
    const t = new TempoRun(line, (at) => at * 1000, 350);
    expect(t.hit(64, 940)?.id).toBe(2);
    expect(t.hit(64, 100)?.id).toBe(0);
    expect(t.hit(65, 1500)).toBeNull();
    expect(t.extra).toBe(1);
    expect(t.late(400).map((x) => x.id)).toEqual([1]);
    expect(t.late(2300)).toEqual([]);
    expect(t.late(2400).map((x) => x.id)).toEqual([3]);
  });
  it('постоянное опоздание не портит ровность, неровность видна', () => {
    expect(evenness([0, 1, 2, 3, 4].map((x) => [x, x * 600 + 90]))).toEqual({ ms: 0, bpm: 100 });
    expect(evenness([0, 1, 2, 3].map((x) => [x, x * 600 + (x % 2 ? 120 : 0)]))!.ms).toBeGreaterThan(45);
    expect(evenness([[0, 0]])).toBeNull();
  });
  it('низкая пьеса сдвигает экран на октаву, обычная нет', () => {
    expect(shiftFor(line, 48, 83)).toBe(0);
    expect(shiftFor([note(0, 36, 0), note(1, 60, 0)], 48, 83)).toBe(-12);
  });
  it('такт по времени, в том числе с затактом', () => {
    const s = { bars: [{ at: 0, len: 3 }, { at: 3, len: 4 }, { at: 7, len: 4 }] } as Score;
    expect([0, 2.9, 3, 6.99, 7, 50].map((t) => barAt(s, t))).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it('разучивать начинаем медленнее', () => expect([126, 100, 60, 35].map(easyTempo)).toEqual([75, 60, 40, 35]));
});
