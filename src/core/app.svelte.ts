import { tick } from 'svelte';
import { keys } from './io/keys';
import { midi } from './io/midi.svelte';
import * as sound from './io/sound';
import { loadSettings, openStore, saveSession, saveSetting, type SessionRecord } from './io/store';

export interface PianoProfile {
  name: string;
  lo: number;
  hi: number;
  pedal: boolean;
  /** нажатые клавиши звучат в самом инструменте */
  ownSound: boolean;
  /** инструмент может играть примеры программы */
  plays: boolean;
}
/** Прерванное занятие. Что внутри, знает само занятие; здесь только то, что нужно для показа. */
export interface Unfinished {
  at: number;
  record: SessionRecord;
  state: unknown;
}
/** Как человек играет пьесы. */
export interface PlayChoice {
  view: 'notes' | 'falls';
  mode: 'wait' | 'tempo';
  hand: 'l' | 'r' | 'both';
  cue: boolean;
  /** свой темп для каждой пьесы */
  bpm: Record<string, number>;
}
export type Route = { name: 'home' } | { name: 'check' } | { name: 'session' } | { name: 'history' } | { name: 'path' } | { name: 'settings' } | { name: 'pieces' } | { name: 'showcase' } | { name: 'lesson' | 'piece'; id: string };

const SCREENS = { proverka: 'check', zanyatie: 'session', istoriya: 'history', put: 'path', nastroiki: 'settings', piesy: 'pieces', vitrina: 'showcase' } as const;
/** Адрес экрана: #proverka, #zanyatie, #istoriya, #put, #nastroiki, #piesy, #vitrina, #urok-puls, #piesa-oda. Незнакомый адрес ведёт на главную. */
export function parseHash(hash: string): Route {
  const h = hash.replace(/^#/, '');
  if (h.startsWith('urok-')) return { name: 'lesson', id: h.slice(5) };
  if (h.startsWith('piesa-')) return { name: 'piece', id: h.slice(6) };
  return h in SCREENS ? { name: SCREENS[h as keyof typeof SCREENS] } : { name: 'home' };
}
export function toHash(r: Route): string {
  if (r.name === 'lesson') return `#urok-${r.id}`;
  if (r.name === 'piece') return `#piesa-${r.id}`;
  return `#${Object.entries(SCREENS).find(([, name]) => name === r.name)?.[0] ?? ''}`;
}

const isPiano = (p: unknown): p is PianoProfile => {
  const x = p as PianoProfile | null;
  return !!x && typeof x.name === 'string' && Number.isInteger(x.lo) && Number.isInteger(x.hi) && x.lo >= 0 && x.hi <= 127 && x.hi - x.lo >= 24;
};
const isPlay = (p: unknown): p is PlayChoice => {
  const x = p as PlayChoice | null;
  return !!x && ['notes', 'falls'].includes(x.view) && ['wait', 'tempo'].includes(x.mode) && ['l', 'r', 'both'].includes(x.hand) && typeof x.cue === 'boolean' && !!x.bpm && typeof x.bpm === 'object' && Object.values(x.bpm).every((v) => v >= 20 && v <= 300);
};
const FRESH = 3 * 3600_000;

class App {
  route = $state<Route>(parseHash(location.hash));
  ready = $state(false);
  /** false: браузер не дал хранилище, история пропадёт при закрытии */
  keeps = $state(true);
  /** что случилось, словами для человека */
  trouble = $state('');
  german = $state(false);
  minutes = $state<20 | 30>(20);
  step = $state(1);
  variant = $state(0);
  tight = $state(false);
  piano = $state<PianoProfile | null>(null);
  play = $state.raw<PlayChoice>({ view: 'notes', mode: 'wait', hand: 'both', cue: true, bpm: {} });
  /** человек нажал «Начать занятие»; открытый заново адрес #zanyatie сам занятие не начинает */
  starting = false;
  unfinished = $state.raw<Unfinished | null>(null);

  /** Профиль подходит только тому инструменту, с которого снят. */
  get profile() {
    return this.piano && midi.inputs.includes(this.piano.name) ? this.piano : null;
  }
  get range(): [number, number] {
    return this.profile ? [this.profile.lo, this.profile.hi] : [21, 108];
  }

  /** Куда идём. Переход меняет экран не сразу, а адрес за это время мог смениться ещё раз. */
  private target: Route = this.route;
  /** Между роялем сверху и местом пианиста вид переходит, как движение камеры. */
  private show(route: Route) {
    const seat = (r: Route) => r.name === 'session' || r.name === 'lesson' || r.name === 'piece' || r.name === 'check';
    this.target = route;
    const put = () => {
      this.route = this.target;
      scrollTo(0, 0);
    };
    const calm = document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm || seat(route) === seat(this.route) || !document.startViewTransition) return put();
    const move = document.startViewTransition(async () => {
      put();
      await tick();
    });
    // новый переход обрывает прежний, это не ошибка
    move.ready.catch(() => {});
  }
  async start() {
    addEventListener('hashchange', () => this.show(parseHash(location.hash)));
    addEventListener('pagehide', () => sound.hush());
    this.keeps = await openStore();
    await this.reload();
    this.ready = true;
    keys.on((e) => {
      if (e.type === 'pedal') return;
      if (e.src === 'midi' && (this.profile?.ownSound ?? true)) return;
      if (e.type === 'on') sound.press(e.n, e.vel ? 0.15 + (e.vel / 127) * 0.75 : 0.6);
      else sound.lift(e.n);
    });
    await midi.resume();
  }
  async reload() {
    // настройки могли прийти из файла копии: каждую проверяем
    const s = await loadSettings().catch((): Record<string, unknown> => {
      this.trouble = 'Не получилось прочитать настройки. Обнови страницу.';
      return {};
    });
    const whole = (v: unknown, lo: number, hi: number) => (Number.isInteger(v) ? Math.min(hi, Math.max(lo, v as number)) : lo);
    this.german = s.german === true;
    this.minutes = s.minutes === 30 ? 30 : 20;
    this.step = whole(s.step, 1, 6);
    this.variant = whole(s.variant, 0, 9);
    this.tight = s.tight === true;
    this.piano = isPiano(s.piano) ? s.piano : null;
    if (isPlay(s.play)) this.play = s.play;
    const u = s.unfinished as Unfinished | null | undefined;
    this.unfinished = u?.record && Date.now() - u.at < FRESH ? u : null;
    sound.options.pianoPlays = this.piano?.plays ?? false;
  }
  set<K extends 'german' | 'minutes' | 'step' | 'variant' | 'tight' | 'piano' | 'play' | 'unfinished'>(key: K, value: App[K]) {
    (this as Pick<App, K>)[key] = value;
    if (key === 'piano') sound.options.pianoPlays = this.piano?.plays ?? false;
    void saveSetting(key, $state.snapshot(value)).catch(() => (this.trouble = 'Настройки не сохранились. Возможно, на диске кончилось место.'));
  }
  async keep(s: SessionRecord) {
    try {
      await saveSession(s);
    } catch {
      this.trouble = 'Занятие не сохранилось. Возможно, на диске кончилось место. Освободи его и не закрывай приложение: я попробую ещё раз при следующей части.';
    }
  }
  /** instead: заменить текущий адрес, чтобы «назад» не возвращало на него */
  go(route: Route, instead = false) {
    const hash = toHash(route);
    if (location.hash === hash || (hash === '#' && !location.hash)) this.route = this.target = route;
    else if (instead) location.replace(hash);
    else location.hash = hash;
  }
}
export const app = new App();
