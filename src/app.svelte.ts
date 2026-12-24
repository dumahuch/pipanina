import type { Minutes } from './core/plan';
import { keys } from './io/keys';
import { midi } from './io/midi.svelte';
import * as sound from './io/sound';
import { loadSettings, openStore, saveSetting } from './io/store';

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
export type Route = { name: 'home' } | { name: 'check' } | { name: 'session' } | { name: 'history' } | { name: 'lesson'; id: string };

class App {
  route = $state<Route>({ name: 'home' });
  ready = $state(false);
  /** false: браузер не дал хранилище, история пропадёт при закрытии */
  keeps = $state(true);
  german = $state(false);
  minutes = $state<Minutes>(20);
  step = $state(1);
  variant = $state(0);
  tight = $state(false);
  piano = $state<PianoProfile | null>(null);

  /** Профиль подходит только тому инструменту, с которого снят. */
  get profile() {
    return this.piano && midi.inputs.includes(this.piano.name) ? this.piano : null;
  }
  get range(): [number, number] {
    return this.profile ? [this.profile.lo, this.profile.hi] : [21, 108];
  }

  async start() {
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
    const s = await loadSettings();
    this.german = s.german === true;
    this.minutes = s.minutes === 30 ? 30 : 20;
    this.step = typeof s.step === 'number' ? Math.min(6, Math.max(1, s.step)) : 1;
    this.variant = typeof s.variant === 'number' ? s.variant : 0;
    this.tight = s.tight === true;
    this.piano = (s.piano as PianoProfile | undefined) ?? null;
    sound.options.pianoPlays = this.piano?.plays ?? false;
  }
  set<K extends 'german' | 'minutes' | 'step' | 'variant' | 'tight' | 'piano'>(key: K, value: App[K]) {
    (this as Pick<App, K>)[key] = value;
    if (key === 'piano') sound.options.pianoPlays = this.piano?.plays ?? false;
    void saveSetting(key, $state.snapshot(value));
  }
  go(route: Route) {
    this.route = route;
    scrollTo(0, 0);
  }
}
export const app = new App();
