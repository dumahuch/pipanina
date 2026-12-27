/** Ноты. n это номер клавиши MIDI (60 = до первой октавы), d это место на стане (0 = до первой октавы). */
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
export const NAMES = ['до', 'ре', 'ми', 'фа', 'соль', 'ля', 'си'];
const LETTERS = 'CDEFGAB';

export type Hand = 'r' | 'l';

const mod7 = (d: number) => ((d % 7) + 7) % 7;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;

export const isWhite = (n: number) => NATURAL.includes(n % 12);
export const natural = (d: number) => 60 + 12 * Math.floor(d / 7) + NATURAL[mod7(d)]!;

/** Место на стане; для чёрной клавиши берётся белая слева. */
export function degree(n: number): number {
  let d = Math.floor((n - 60) / 12) * 7;
  while (natural(d + 1) <= n) d++;
  return d;
}

export const noteName = (n: number) => NAMES[mod7(degree(n))]! + (isWhite(n) ? '' : '-диез');

/** Буква. В немецких нотах си это H. */
export function letter(n: number, german = false): string {
  const l = LETTERS[mod7(degree(n))]!;
  if (german) return isWhite(n) ? (l === 'B' ? 'H' : l) : `${l}is`;
  return isWhite(n) ? l : `${l}♯`;
}

const OCTAVES = ['субконтроктава', 'контроктава', 'большая октава', 'малая октава', 'первая октава', 'вторая октава', 'третья октава', 'четвёртая октава', 'пятая октава'];
const OCTAVES_IN = ['субконтроктаве', 'контроктаве', 'большой октаве', 'малой октаве', 'первой октаве', 'второй октаве', 'третьей октаве', 'четвёртой октаве', 'пятой октаве'];
const octaveIndex = (n: number) => Math.min(8, Math.max(0, Math.floor(n / 12) - 1));
export const octave = (n: number) => OCTAVES[octaveIndex(n)]!;
export const inOctave = (n: number) => OCTAVES_IN[octaveIndex(n)]!;

export function plural(k: number, one: string, few: string, many: string): string {
  const d = k % 10;
  const h = k % 100;
  if (d === 1 && h !== 11) return one;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
}
export const count = (k: number, one: string, few: string, many: string) => `${k} ${plural(k, one, few, many)}`;

/** Что не так с нажатой клавишей. */
export function explainWrong(played: number, need: readonly number[]): string {
  const same = need.find((x) => (x - played) % 12 === 0);
  if (same !== undefined) return `Нота та, но октава ${played < same ? 'ниже' : 'выше'}, чем надо.`;
  const near = need.reduce((a, x) => (Math.abs(x - played) < Math.abs(a - played) ? x : a));
  return `Это ${isWhite(played) ? noteName(played) : 'чёрная клавиша'}, а ${noteName(near)} ${near > played ? 'правее' : 'левее'}.`;
}
