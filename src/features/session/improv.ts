import { parsePattern } from '../../core/music/rhythm';
import { count, noteName } from '../../core/music/notes';
import type { KeyEvent } from '../../core/io/keys';
import * as sound from '../../core/io/sound';
import type { Activity, Result, Stage } from '../../core/stage/stage.svelte';

const BARS = 8;
const TWO_BARS = parsePattern({ meter: 4, score: 'q q q q | q q q q' });

/** Импровизация: программа держит до и соль, человек играет на одной или трёх нотах. Оценок нет. */
export class ImprovActivity implements Activity {
  title: string;
  about: string;
  private stage!: Stage;
  private left = false;
  private hits: number[] = [];
  private t0 = 0;
  private readonly beat = 60 / 72;
  private running = false;
  private rounds = 0;
  private notes = 0;
  private bestBars = 0;

  constructor(private readonly allowed: number[]) {
    const names = allowed.map(noteName).join(', ');
    this.title = allowed.length === 1 ? 'Игра: ритм на одной ноте' : 'Игра: три ноты';
    this.about =
      allowed.length === 1
        ? `Программа держит спокойный фон. Играй только ${names}, а меняй ритм: длинно, коротко, с паузами.`
        : `Программа держит спокойный фон. Играй ${names} в любом порядке. Старайся попадать на каждое «раз».`;
  }
  private get mine() {
    return this.allowed.map((n) => (this.left ? n - 12 : n));
  }
  start(stage: Stage) {
    this.stage = stage;
    stage.clear();
    this.idle();
    stage.introduce(this.title, `${this.about} Ошибок здесь нет.`);
  }
  private idle() {
    const s = this.stage;
    this.running = false;
    s.free = true;
    s.names = 'marked';
    s.hand = this.left ? 'l' : 'r';
    s.lo = this.left ? 48 : 60;
    s.lane = { pattern: TWO_BARS, trace: [] };
    s.playhead = null;
    s.marks = Object.fromEntries(this.mine.map((n) => [n, this.left ? 'hint-l' : 'hint']));
    s.actions = [
      { label: 'Начать', primary: true, run: () => this.go() },
      { label: 'Правая рука', on: !this.left, run: () => this.swap(false) },
      { label: 'Левая рука', on: this.left, run: () => this.swap(true) },
    ];
  }
  private swap(left: boolean) {
    this.left = left;
    this.idle();
  }
  private go() {
    const s = this.stage;
    s.stopAll();
    this.hits = [];
    s.free = false;
    s.actions = [{ label: 'Остановить', run: () => this.halt() }];
    s.whenReady(() => this.run());
  }
  halt() {
    this.stage.stopAll();
    this.idle();
    this.stage.say('Восемь тактов', 'Начни, когда будешь готов.');
  }
  private run() {
    const s = this.stage;
    this.running = true;
    this.rounds++;
    const ms = this.beat * 1000;
    this.t0 = performance.now() + 200 + 4 * ms;
    for (let b = -4; b < BARS * 4; b++) sound.click(this.t0 + b * ms, ((b % 4) + 4) % 4 === 0);
    const bass = this.left ? 36 : 48;
    // фон заводим по такту, чтобы «Остановить» обрывал его сразу
    for (let bar = 0; bar < BARS; bar++)
      s.later(200 + (4 + bar * 4) * ms - 120, () => [bass, bass + 7].forEach((n) => sound.note(n, this.t0 + bar * 4 * ms, 4 * ms - 60, 0.3, false)));
    let shown = -1;
    s.everyFrame((now) => {
      const at = (now - this.t0) / ms;
      if (at >= BARS * 4) return this.finish(), false;
      if (at < 0) {
        const k = Math.floor(at + 4) + 1;
        if (k !== shown && k > 0) s.say(`Счёт: ${(shown = k)}`, 'После «четыре» вступаешь ты.');
        return true;
      }
      const bar = Math.floor(at / 4);
      if (shown !== 100 + bar) {
        shown = 100 + bar;
        s.say(`Такт ${bar + 1} из ${BARS}`, bar >= BARS - 1 ? 'Последний такт: заверши фразу.' : 'Играй.');
        if (bar % 2 === 0) s.lane = { pattern: TWO_BARS, trace: [] };
      }
      s.playhead = (at % 8) / 8;
      return true;
    });
  }
  private finish() {
    const bars = new Set(this.hits.map((h) => Math.floor(h / 4))).size;
    this.bestBars = Math.max(this.bestBars, bars);
    this.idle();
    this.stage.say(bars === BARS ? 'Восемь тактов без остановки' : `Ты играл в ${count(bars, 'такте', 'тактах', 'тактах')} из ${BARS}`, bars ? `${count(this.hits.length, 'нота', 'ноты', 'нот')}. Попробуй ещё раз: повтори один рисунок дважды, а на третий раз измени.` : 'Я не услышал ни одной ноты. Попробуй ещё раз, хватит и одной на такт.');
    this.stage.actions[0]!.label = 'Ещё восемь тактов';
  }
  key(e: KeyEvent) {
    if (e.type !== 'on' || !this.running) return;
    const at = (e.t - this.t0) / (this.beat * 1000);
    if (at < -0.3 || at > BARS * 4) return;
    this.hits.push(Math.max(0, at));
    this.notes++;
    const page = Math.floor(Math.max(0, at) / 8);
    this.stage.lane = { pattern: TWO_BARS, trace: this.hits.filter((h) => Math.floor(h / 8) === page).map((h) => h % 8) };
  }
  stop() {
    this.running = false;
    this.stage?.stopAll();
  }
  result(): Result {
    return { title: this.title, data: { rounds: this.rounds, notes: this.notes, bars: this.bestBars } };
  }
}
