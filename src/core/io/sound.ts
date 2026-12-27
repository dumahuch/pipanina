import { ALL, ghosts } from './keys';
import { midi } from './midi.svelte';

/**
 * Звук. Примеры играет само пианино, если умеет; иначе записи рояля Salamander (А. Холм, CC BY 3.0).
 * Все моменты заданы в мс по performance.now() и означают «когда должно быть слышно».
 */
const files = import.meta.glob('../assets/piano/*.mp3', { query: '?inline', import: 'default', eager: true }) as Record<string, string>;
const urls = new Map(Object.entries(files).map(([path, url]) => [Number(/(\d+)\.mp3$/.exec(path)![1]), url]));

let ctx: AudioContext | null = null;
let main: GainNode;
let group: GainNode;
const buffers = new Map<number, AudioBuffer>();
let loading: Promise<unknown> | null = null;

export const options = { pianoPlays: false };

export function wake(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    main = ctx.createGain();
    main.gain.value = 0.9;
    const limit = ctx.createDynamicsCompressor();
    main.connect(limit).connect(ctx.destination);
    group = ctx.createGain();
    group.connect(main);
    loading = Promise.all(
      [...urls].map(async ([n, url]) => {
        const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
        buffers.set(n, await ctx!.decodeAudioData(bytes.buffer));
      }),
    ).catch((e) => console.warn('Записи рояля не открылись', e));
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  return ctx;
}
/** Звук готов: записи открыты, браузер разрешил звук. Не ждём дольше полутора секунд. */
export async function ready() {
  const c = wake();
  await Promise.race([Promise.all([loading, c.resume().catch(() => {})]), new Promise((r) => setTimeout(r, 1500))]);
}
export const latency = () => (ctx ? (ctx.outputLatency || ctx.baseLatency || 0) * 1000 : 0);

const toContext = (c: AudioContext, at: number) => Math.max(c.currentTime, c.currentTime + (at - performance.now() - latency()) / 1000);

interface Voice {
  gain: GainNode;
  source: AudioScheduledSourceNode;
}
function voice(c: AudioContext, n: number, when: number, vel: number): Voice {
  const gain = c.createGain();
  gain.gain.setValueAtTime(vel, when);
  gain.connect(group);
  let near: number | null = null;
  for (const k of buffers.keys()) if (near === null || Math.abs(k - n) < Math.abs(near - n)) near = k;
  if (near === null) {
    const osc = c.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 440 * 2 ** ((n - 69) / 12);
    gain.gain.setValueAtTime(vel * 0.35, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 1.8);
    osc.connect(gain);
    osc.start(when);
    osc.stop(when + 1.9);
    return { gain, source: osc };
  }
  const source = c.createBufferSource();
  source.buffer = buffers.get(near)!;
  source.playbackRate.value = 2 ** ((n - near) / 12);
  source.connect(gain);
  source.start(when);
  return { gain, source };
}
function release(v: Voice, when: number) {
  v.gain.gain.setTargetAtTime(0, when, 0.09);
  v.source.stop(when + 0.7);
}

/* клавиши под пальцами: звучат, пока их держат */
const down = new Map<number, Voice>();
export function press(n: number, vel = 0.6) {
  const c = wake();
  lift(n);
  down.set(n, voice(c, n, c.currentTime, vel));
}
export function lift(n: number) {
  const v = down.get(n);
  if (!v || !ctx) return;
  down.delete(n);
  release(v, ctx.currentTime);
}

/** Нота примера: звук и подсветка клавиши. */
export function note(n: number, at: number, ms: number, vel = 0.55, show = true) {
  if (options.pianoPlays && midi.canPlay) midi.note(n, at, ms, vel);
  else {
    const c = wake();
    const when = toContext(c, at);
    release(voice(c, n, when, vel), when + ms / 1000);
  }
  if (show) later(at, () => ghosts.emit({ n, ms }));
}
/** Щелчок метронома: короткий деревянный звук, на ноту не похож. */
export function click(at: number, strong: boolean) {
  const c = wake();
  const when = toContext(c, at);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.frequency.setValueAtTime(strong ? 1900 : 1300, when);
  osc.frequency.exponentialRampToValueAtTime(strong ? 900 : 700, when + 0.03);
  g.gain.setValueAtTime(strong ? 0.4 : 0.22, when);
  g.gain.exponentialRampToValueAtTime(0.0008, when + 0.06);
  osc.connect(g).connect(group);
  osc.start(when);
  osc.stop(when + 0.08);
}

const timers = new Set<ReturnType<typeof setTimeout>>();
function later(at: number, f: () => void) {
  const id = setTimeout(() => (timers.delete(id), f()), Math.max(0, at - performance.now()));
  timers.add(id);
}
/** Прервать всё, что программа собиралась сыграть. Клавиши под пальцами не трогает. */
export function hush() {
  timers.forEach(clearTimeout);
  timers.clear();
  midi.hush();
  ghosts.emit({ n: ALL, ms: 0 });
  if (!ctx) return;
  const old = group;
  old.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
  setTimeout(() => old.disconnect(), 200);
  group = ctx.createGain();
  group.connect(main);
}
