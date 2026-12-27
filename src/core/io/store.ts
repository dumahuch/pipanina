/** История занятий и настройки на компьютере человека. Наружу ничего не отправляется. */
export interface PartResult {
  group: string;
  title: string;
  sec: number;
  /** числа для сводки, например { passes: 12, clean: 9 } */
  data: Record<string, number>;
}
export interface SessionRecord {
  id: string;
  startedAt: number;
  minutes: number;
  step: number;
  variant: number;
  sec: number;
  parts: PartResult[];
  tight: boolean;
  feeling: string | null;
  finished: boolean;
}
/** Ноты, которые человек добавил сам. Лежат только здесь, в приложение не входят. */
export interface StoredPiece {
  id: string;
  title: string;
  author: string;
  /** MusicXML */
  xml: string;
  addedAt: number;
}
export interface Backup {
  app: 'pipanina';
  version: 1;
  savedAt: string;
  sessions: SessionRecord[];
  settings: Record<string, unknown>;
  /** в копиях до версии 0.4 нот нет */
  pieces?: StoredPiece[];
}

const memory = { sessions: new Map<string, SessionRecord>(), settings: new Map<string, unknown>(), pieces: new Map<string, StoredPiece>() };
let db: IDBDatabase | null = null;

const wrap = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });

/** Возвращает false, если браузер не дал хранилище: тогда всё живёт до закрытия страницы. */
export async function openStore(): Promise<boolean> {
  try {
    const request = indexedDB.open('pipanina', 2);
    const slow = new Promise<never>((_, no) => setTimeout(() => no(new Error('Хранилище не отвечает')), 4000));
    request.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) {
        request.result.createObjectStore('sessions', { keyPath: 'id' });
        request.result.createObjectStore('settings');
      }
      if (e.oldVersion < 2) request.result.createObjectStore('pieces', { keyPath: 'id' });
    };
    db = await Promise.race([wrap(request), slow]);
    // другая вкладка с новой версией не должна ждать эту
    db.onversionchange = () => db?.close();
    void navigator.storage?.persist?.().catch(() => {});
    return true;
  } catch {
    return false;
  }
}
const at = (name: 'sessions' | 'settings' | 'pieces', mode: IDBTransactionMode) => db!.transaction(name, mode).objectStore(name);

export async function saveSession(s: SessionRecord) {
  const plain = structuredClone(s);
  if (db) await wrap(at('sessions', 'readwrite').put(plain));
  else memory.sessions.set(s.id, plain);
}
export async function allSessions(): Promise<SessionRecord[]> {
  const list = db ? ((await wrap(at('sessions', 'readonly').getAll())) as SessionRecord[]) : [...memory.sessions.values()];
  return list.sort((a, b) => b.startedAt - a.startedAt);
}
export async function saveSetting(key: string, value: unknown) {
  const plain = structuredClone(value);
  if (db) await wrap(at('settings', 'readwrite').put(plain, key));
  else memory.settings.set(key, plain);
}
export async function loadSettings(): Promise<Record<string, unknown>> {
  if (!db) return Object.fromEntries(memory.settings);
  const store = at('settings', 'readonly');
  const [names, values] = await Promise.all([wrap(store.getAllKeys()), wrap(store.getAll())]);
  return Object.fromEntries(names.map((k, i) => [String(k), values[i]]));
}

export async function allPieces(): Promise<StoredPiece[]> {
  const list = db ? ((await wrap(at('pieces', 'readonly').getAll())) as StoredPiece[]) : [...memory.pieces.values()];
  return list.sort((a, b) => a.addedAt - b.addedAt);
}
export async function savePiece(p: StoredPiece) {
  if (db) await wrap(at('pieces', 'readwrite').put(p));
  else memory.pieces.set(p.id, p);
}
export async function removePiece(id: string) {
  if (db) await wrap(at('pieces', 'readwrite').delete(id));
  else memory.pieces.delete(id);
}

export async function makeBackup(): Promise<Backup> {
  return { app: 'pipanina', version: 1, savedAt: new Date().toISOString(), sessions: await allSessions(), settings: await loadSettings(), pieces: await allPieces() };
}
export function parseBackup(text: string): Backup {
  let b: Partial<Backup>;
  try {
    b = JSON.parse(text) as Partial<Backup>;
  } catch {
    throw new Error('Файл не читается.');
  }
  if (b?.app !== 'pipanina') throw new Error('Это не копия занятий.');
  if (b.version !== 1) throw new Error('Копия сделана более новой версией приложения.');
  const good = (s: SessionRecord) =>
    typeof s?.id === 'string' && [s.startedAt, s.sec, s.step].every(Number.isFinite) && (s.feeling === null || typeof s.feeling === 'string') && Array.isArray(s.parts);
  if (!Array.isArray(b.sessions) || !b.sessions.every(good)) throw new Error('Копия повреждена.');
  const whole = (p: StoredPiece) => [p?.id, p?.title, p?.author, p?.xml].every((x) => typeof x === 'string') && Number.isFinite(p.addedAt);
  if (b.pieces !== undefined && !(Array.isArray(b.pieces) && b.pieces.every(whole))) throw new Error('Копия повреждена.');
  return { ...(b as Backup), settings: b.settings ?? {}, pieces: b.pieces ?? [] };
}
const PORTABLE = ['play', 'german', 'minutes', 'step', 'variant', 'tight', 'piano'];
/**
 * Добавляет занятия из копии. Те, что уже есть, не удваиваются. Настройки и шаг берутся,
 * только если копия свежее того, что здесь: старый файл не откатывает обучение назад.
 * Возвращает число новых занятий.
 */
export async function restore(b: Backup): Promise<number> {
  const own = await allSessions();
  const have = new Set(own.map((s) => s.id));
  const newest = Math.max(0, ...b.sessions.map((s) => s.startedAt));
  const fresh = b.sessions.filter((s) => !have.has(s.id));
  for (const s of fresh) await saveSession(s);
  const known = new Set((await allPieces()).map((p) => p.id));
  for (const p of b.pieces ?? []) if (!known.has(p.id)) await savePiece(p);
  if (newest > (own[0]?.startedAt ?? 0) || !own.length)
    for (const [k, v] of Object.entries(b.settings)) if (PORTABLE.includes(k)) await saveSetting(k, v);
  return fresh.length;
}
