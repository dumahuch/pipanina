/** Единый поток нажатий: пианино, экранные клавиши, клавиатура компьютера. Время в мс по performance.now(). */
export type Source = 'midi' | 'touch' | 'mouse' | 'pc';
export type KeyEvent =
  | { type: 'on'; n: number; vel: number; t: number; src: Source }
  | { type: 'off'; n: number; t: number; src: Source }
  | { type: 'pedal'; down: boolean; value: number; t: number; src: Source };
/** Клавиша, которую показывает программа: это не нажатие человека. */
/** вместо номера клавиши: отпустить всё, что нажала программа */
export const ALL = -1;
export interface Ghost {
  n: number;
  ms: number;
}

type Listener<T> = (e: T) => void;
function channel<T>() {
  const all = new Set<Listener<T>>();
  return {
    on(f: Listener<T>) {
      all.add(f);
      return () => void all.delete(f);
    },
    emit(e: T) {
      for (const f of all) f(e);
    },
  };
}
export const keys = channel<KeyEvent>();
export const ghosts = channel<Ghost>();

/** Сырые байты MIDI → событие. Нажатие с силой 0 по стандарту означает отпускание. */
export function parseMidi(data: ArrayLike<number>, t: number): KeyEvent | null {
  const status = data[0]! & 0xf0;
  const a = data[1] ?? 0;
  const b = data[2] ?? 0;
  if (status === 0x90 && b > 0) return { type: 'on', n: a, vel: b, t, src: 'midi' };
  if (status === 0x80 || status === 0x90) return { type: 'off', n: a, t, src: 'midi' };
  if (status === 0xb0 && a === 64) return { type: 'pedal', down: b >= 64, value: b, t, src: 'midi' };
  return null;
}

/** Нижний ряд Z X C V B это левая рука, средний A S D F G и дальше это правая, чёрные стоят рядом выше. */
const PC: Record<string, number> = {
  KeyZ: 48, KeyX: 50, KeyC: 52, KeyV: 53, KeyB: 55, KeyN: 57, KeyM: 59,
  KeyA: 60, KeyW: 61, KeyS: 62, KeyE: 63, KeyD: 64, KeyF: 65, KeyT: 66, KeyG: 67,
  KeyY: 68, KeyH: 69, KeyU: 70, KeyJ: 71, KeyK: 72, KeyO: 73, KeyL: 74, KeyP: 75, Semicolon: 76,
};
const held = new Set<string>();
export function listenComputerKeys() {
  addEventListener('keydown', (e) => {
    const n = PC[e.code];
    if (n === undefined || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement).closest?.('input,textarea')) return;
    held.add(e.code);
    keys.emit({ type: 'on', n, vel: 0, t: performance.now(), src: 'pc' });
  });
  const release = (code: string) => {
    if (held.delete(code)) keys.emit({ type: 'off', n: PC[code]!, t: performance.now(), src: 'pc' });
  };
  addEventListener('keyup', (e) => release(e.code));
  addEventListener('blur', () => [...held].forEach(release));
}
