/** Где на картинках рояля стоят клавиши и струны. Числа посчитаны из той же модели, что и картинки. */
import data from '../assets/royal/geometry.json';
import keysUrl from '../assets/royal/keys.webp';
import grandUrl from '../assets/royal/grand.webp';

export interface KeyPlace {
  /** контур клавиши в покое и нажатой, в точках картинки 2400×1250 */
  poly: string;
  down: string;
  /** подпись и палец: доли ширины и высоты */
  lx: number;
  ly: number;
  fy: number;
  /** середина клавиши у войлока */
  fx: number;
  /** где лежит картинка нажатой клавиши: слева, сверху, ширина */
  c: number[];
}
/** На картинке три октавы: от до малой до си второй. */
export const LOW = 48;
export const HIGH = 83;
export const KEYS = data.keys as unknown as Record<number, KeyPlace>;
export const FELT = data.felt;
export const STRINGS = data.strings as [number, number][][];
export const onBoard = (n: number) => n >= LOW && n <= HIGH;
export { grandUrl, keysUrl };

const files = import.meta.glob<string>('../assets/royal/p*.webp', { eager: true, query: '?url', import: 'default' });
export const PRESSED: Record<number, string> = Object.fromEntries(Object.entries(files).map(([path, url]) => [Number(/p(\d+)\.webp/.exec(path)![1]), url]));

/** Середина клавиши у войлока; дробное n попадает между соседними клавишами. */
export function across(n: number): number {
  const a = Math.min(HIGH - 1, Math.max(LOW, Math.floor(n)));
  const from = KEYS[a]!.fx;
  return from + (KEYS[a + 1]!.fx - from) * (n - a);
}

let ready: Promise<unknown> | undefined;
/** Картинки грузим заранее: вид не должен появляться по частям. */
export function loadPictures() {
  return (ready ??= Promise.all(
    [grandUrl, keysUrl, ...Object.values(PRESSED)].map((src) => {
      const i = new Image();
      i.src = src;
      return i.decode().catch(() => {});
    }),
  ));
}
