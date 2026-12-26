import type { KeyEvent } from '../../core/io/keys';
import { cap, isWhite, noteName, pick } from '../../core/music/notes';
import { rightOf, type Activity, type Result, type Stage } from '../../core/stage/stage.svelte';

/** Слух: второй звук выше или ниже первого. Расстояние уменьшается, когда получается. */
export class DirectionActivity implements Activity {
  title = 'Слух: выше или ниже';
  about = 'Прозвучат два звука. Куда ушёл второй: вверх или вниз? Клавиши не подсказывают, слушай.';
  private stage!: Stage;
  private pair: [number, number] = [60, 72];
  private asked = 0;
  private right = 0;
  private wide = 12;

  start(stage: Stage) {
    this.stage = stage;
    stage.clear();
    stage.lo = 60;
    stage.names = 'marked';
    stage.introduce(this.title, this.about);
    stage.actions = [{ label: 'Начать', primary: true, run: () => this.ask() }];
  }
  private ask() {
    const s = this.stage;
    s.marks = {};
    const from = pick([62, 64, 65, 67, 69, 71, 72]);
    const options = Array.from({ length: 20 }, (_, i) => 60 + i).filter((n) => isWhite(n) && n !== from && Math.abs(n - from) <= this.wide && Math.abs(n - from) >= Math.min(this.wide - 4, 5));
    this.pair = [from, pick(options)];
    this.asked++;
    this.hear();
    s.say('Куда ушёл звук?', this.asked > 1 ? rightOf(this.right, this.asked - 1) + '.' : '');
    s.actions = [
      { label: 'Выше', primary: true, run: () => this.answer(true) },
      { label: 'Ниже', primary: true, run: () => this.answer(false) },
      { label: 'Ещё раз', edge: 'play', run: () => this.hear() },
    ];
  }
  /** Клавиши на экране не подсвечиваем: иначе ответ видно глазами. */
  private hear() {
    this.stage.play(this.pair.map((n) => [n]), 0.8, undefined, false);
  }
  private answer(up: boolean) {
    const s = this.stage;
    const [a, b] = this.pair;
    const ok = up === b > a;
    if (ok) {
      this.right++;
      this.wide = Math.max(4, this.wide - 2);
    } else this.wide = Math.min(12, this.wide + 4);
    s.marks = { [a]: 'ref', [b]: 'on' };
    s.say(ok ? 'Верно' : 'Наоборот', `Сначала ${noteName(a)}, потом ${noteName(b)}: звук ушёл ${b > a ? 'вверх, на клавиатуре вправо' : 'вниз, на клавиатуре влево'}.`);
    s.actions = [
      { label: 'Следующий', primary: true, edge: 'next', run: () => this.ask() },
      { label: 'Послушать с клавишами', edge: 'play', run: () => s.play([[a], [b]], 0.8) },
    ];
  }
  key() {}
  stop() {
    this.stage?.stopAll();
  }
  result(): Result {
    const answered = this.stage?.big === 'Куда ушёл звук?' ? this.asked - 1 : this.asked;
    return { title: this.title, data: { right: this.right, asked: answered } };
  }
}

/** Слух: повторить две-три ноты на клавишах. */
export class RepeatActivity implements Activity {
  title = 'Слух: повтори';
  about = 'Прозвучат две или три ноты из пяти: до ре ми фа соль. Первая всегда до. Сыграй то же самое.';
  private stage!: Stage;
  private tune: number[] = [];
  private pos = 0;
  private miss = false;
  private asked = 0;
  private right = 0;
  private solved = true;

  start(stage: Stage) {
    this.stage = stage;
    stage.clear();
    stage.lo = 60;
    stage.hand = 'r';
    stage.introduce(this.title, this.about);
    stage.actions = [{ label: 'Начать', primary: true, run: () => this.ask() }];
  }
  private ask() {
    const five = [60, 62, 64, 65, 67];
    const len = this.right >= 3 ? 3 : 2;
    let i = 0;
    this.tune = [60];
    while (this.tune.length < len) {
      i = pick([i - 2, i - 1, i + 1, i + 2].filter((x) => x >= 0 && x < 5));
      this.tune.push(five[i]!);
    }
    this.pos = 0;
    this.miss = false;
    this.solved = false;
    this.asked++;
    this.stage.marks = { 60: 'hint' };
    this.stage.say('Повтори', `Первая нота до, она отмечена. Всего ${len === 2 ? 'две ноты' : 'три ноты'}.`);
    this.hear();
    this.stage.actions = [{ label: 'Ещё раз послушать', edge: 'play', run: () => this.hear() }];
  }
  private hear() {
    this.stage.play(this.tune.map((n) => [n]), 0.75, undefined, false);
  }
  key(e: KeyEvent) {
    if (e.type !== 'on' || this.solved) return;
    const s = this.stage;
    const n = s.near(e.n);
    const need = this.tune[this.pos]!;
    if (n !== need) {
      this.miss = true;
      s.marks = { [n]: 'bad' };
      s.say(need > n ? 'Нужно выше' : 'Нужно ниже', 'Вспомни, куда пошёл звук, или послушай ещё раз.');
      return;
    }
    s.marks = { [n]: 'on' };
    this.pos++;
    if (this.pos < this.tune.length) return s.say('Да', `Дальше ${this.pos + 1}-я нота.`);
    this.solved = true;
    if (!this.miss) this.right++;
    s.say(this.miss ? 'Дошёл' : 'С первого раза', cap(this.tune.map(noteName).join(', ')) + `. С первого раза: ${this.right} из ${this.asked}.`);
    s.actions = [{ label: 'Следующая', primary: true, edge: 'next', run: () => this.ask() }];
  }
  stop() {
    this.stage?.stopAll();
  }
  result(): Result {
    return { title: this.title, data: { right: this.right, asked: this.solved ? this.asked : this.asked - 1 } };
  }
}
