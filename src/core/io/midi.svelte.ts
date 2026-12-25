import { keys, parseMidi } from './keys';

/**
 * Связь с любым MIDI-пианино. Обычный путь это Web MIDI (Chrome, Edge, окно программы).
 * Внутри программы для Windows есть запасной путь: ноты прямо от системы.
 */
export type MidiState = 'off' | 'asking' | 'none' | 'on' | 'denied' | 'busy' | 'unsupported';

interface TauriBridge {
  invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  listen<T>(event: string, f: (e: { payload: T }) => void): Promise<() => void>;
}
export const inProgram = '__TAURI_INTERNALS__' in globalThis;
let bridge: TauriBridge | null = null;
async function tauri(): Promise<TauriBridge> {
  if (!bridge) {
    const [core, event] = await Promise.all([import('@tauri-apps/api/core'), import('@tauri-apps/api/event')]);
    bridge = { invoke: core.invoke, listen: event.listen };
  }
  return bridge;
}

const PLAY = [0x90, 0x80];

class Midi {
  state = $state<MidiState>('off');
  path = $state<'web' | 'native' | null>(null);
  inputs = $state<string[]>([]);
  outputs = $state<string[]>([]);
  error = $state('');
  /** инструмент возвращает обратно то, что ему послали: такие ноты не считаем нажатиями */
  echo = $state(false);
  /** задержка от нажатия до страницы, последние значения */
  lags: number[] = [];

  private access: MIDIAccess | null = null;
  private out: MIDIOutput | null = null;
  private listening = false;
  private clock: number | null = null;
  private sent = new Map<number, number>();
  private timers = new Set<ReturnType<typeof setTimeout>>();

  get connected() {
    return this.state === 'on';
  }
  get canPlay() {
    return this.connected && this.outputs.length > 0;
  }

  /** Тихо подключиться, если доступ уже давали раньше. */
  async resume() {
    if (inProgram) return this.connect();
    try {
      const status = await navigator.permissions.query({ name: 'midi' as PermissionName });
      if (status.state === 'granted') await this.connect();
    } catch {
      /* браузер не знает такого разрешения: ждём кнопку */
    }
  }

  async connect() {
    if (this.state === 'asking') return;
    this.error = '';
    if (!navigator.requestMIDIAccess) {
      this.state = 'unsupported';
      if (inProgram) await this.connectNative();
      return;
    }
    this.state = 'asking';
    try {
      this.access ??= await navigator.requestMIDIAccess();
      this.access.onstatechange = () => this.refresh();
      await this.refresh();
    } catch (e) {
      const err = e as DOMException;
      this.error = `${err.name}: ${err.message}`;
      this.state = err.name === 'InvalidStateError' || err.name === 'AbortError' ? 'busy' : 'denied';
    }
    if (inProgram && !this.connected) await this.connectNative();
  }

  private async refresh() {
    if (!this.access || this.path === 'native') return;
    const live = [...this.access.inputs.values()].filter((p) => p.state === 'connected');
    const names: string[] = [];
    let fault = '';
    for (const port of live) {
      try {
        await port.open();
        port.onmidimessage = (m) => m.data && this.receive(m.data, m.timeStamp);
        names.push(port.name ?? 'MIDI');
      } catch (e) {
        fault = `${port.name}: ${(e as Error).message}`;
      }
    }
    const outs = [...this.access.outputs.values()].filter((p) => p.state === 'connected');
    // выход того же инструмента, что и вход; встроенный синтезатор Windows пианино не считаем
    this.out = outs.find((o) => names.includes(o.name ?? '')) ?? outs.find((o) => !/synth|wavetable/i.test(o.name ?? '')) ?? null;
    this.inputs = names;
    this.outputs = this.out ? [this.out.name ?? 'MIDI'] : [];
    if (fault) this.error = fault;
    this.path = names.length ? 'web' : null;
    this.state = names.length ? 'on' : fault ? 'busy' : 'none';
  }

  /** Ноты прямо от Windows, мимо браузерного движка. */
  async connectNative() {
    try {
      const { invoke, listen } = await tauri();
      const ports = await invoke<{ inputs: string[]; outputs: string[] }>('native_ports');
      if (!ports.inputs.length) return;
      const output = ports.outputs.find((o) => ports.inputs.includes(o)) ?? ports.outputs.find((o) => !/synth|wavetable/i.test(o)) ?? null;
      if (!this.listening)
        await listen<{ stamp: number; data: number[] }>('midi', ({ payload }) => {
        // часы драйвера идут от своей точки: привязываем по самому быстрому сообщению
        const shift = performance.now() - payload.stamp / 1000;
        this.clock = this.clock === null ? shift : Math.min(this.clock, shift);
        this.receive(payload.data, payload.stamp / 1000 + this.clock);
      });
      this.listening = true;
      this.clock = null;
      const opened = await invoke<string[]>('native_open', { output });
      this.inputs = opened;
      this.outputs = output ? [output] : [];
      this.path = 'native';
      this.state = opened.length ? 'on' : 'none';
    } catch (e) {
      this.error = [this.error, `Windows: ${String(e)}`].filter(Boolean).join('; ');
    }
  }

  receive(data: ArrayLike<number>, stamp: number) {
    const now = performance.now();
    const t = stamp > 0 && stamp <= now + 5 ? stamp : now;
    const e = parseMidi(data, t);
    if (!e) return;
    if (e.type === 'on') {
      const at = this.sent.get(e.n);
      if (at !== undefined && Math.abs(t - at) < 80) {
        this.echo = true;
        return;
      }
      this.lags.push(now - t);
      if (this.lags.length > 200) this.lags.shift();
    }
    keys.emit(e);
  }

  private send(data: number[], at: number) {
    // инструмент могли отключить посреди ноты: молча пропускаем, состояние обновит onstatechange
    if (this.path === 'web' && this.out) {
      try {
        this.out.send(data, at);
      } catch {
        this.out = null;
      }
    } else if (this.path === 'native')
      void tauri()
        .then((b) => b.invoke('native_send', { data }))
        .catch(() => (this.outputs = []));
  }
  /** Попросить инструмент сыграть ноту. */
  note(n: number, at: number, ms: number, vel: number) {
    const [on, off] = PLAY as [number, number];
    const later = (when: number, f: () => void) => {
      const id = setTimeout(() => (this.timers.delete(id), f()), Math.max(0, when - performance.now()));
      this.timers.add(id);
    };
    later(at - 15, () => {
      this.sent.set(n, at);
      this.send([on, n, Math.round(vel * 127)], at);
      later(at + ms, () => this.send([off, n, 0], performance.now()));
    });
  }
  hush() {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    if (!this.canPlay) return;
    for (const n of this.sent.keys()) this.send([PLAY[1]!, n, 0], performance.now());
    this.sent.clear();
  }
}
export const midi = new Midi();
