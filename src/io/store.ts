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
export interface Backup {
  app: 'pipanina';
  version: 1;
  savedAt: string;
  sessions: SessionRecord[];
  settings: Record<string, unknown>;
}

const memory = { sessions: new Map<string, SessionRecord>(), settings: new Map<string, unknown>() };
let db: IDBDatabase | null = null;

const wrap = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });

/** Возвращает false, если браузер не дал хранилище: тогда всё живёт до закрытия страницы. */
export async function openStore(): Promise<boolean> {
  try {
    const request = indexedDB.open('pipanina', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('sessions', { keyPath: 'id' });
      request.result.createObjectStore('settings');
    };
    db = await wrap(request);
    void navigator.storage?.persist?.().catch(() => {});
    return true;
  } catch {
    return false;
  }
}
const at = (name: 'sessions' | 'settings', mode: IDBTransactionMode) => db!.transaction(name, mode).objectStore(name);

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

export async function makeBackup(): Promise<Backup> {
  return { app: 'pipanina', version: 1, savedAt: new Date().toISOString(), sessions: await allSessions(), settings: await loadSettings() };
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
  const good = (s: SessionRecord) => typeof s?.id === 'string' && Number.isFinite(s.startedAt) && Array.isArray(s.parts);
  if (!Array.isArray(b.sessions) || !b.sessions.every(good)) throw new Error('Копия повреждена.');
  return { ...(b as Backup), settings: b.settings ?? {} };
}
/** Добавляет занятия из копии. Те, что уже есть, не удваиваются. Возвращает число новых. */
export async function restore(b: Backup): Promise<number> {
  const have = new Set((await allSessions()).map((s) => s.id));
  const fresh = b.sessions.filter((s) => !have.has(s.id));
  for (const s of fresh) await saveSession(s);
  for (const [k, v] of Object.entries(b.settings)) await saveSetting(k, v);
  return fresh.length;
}
