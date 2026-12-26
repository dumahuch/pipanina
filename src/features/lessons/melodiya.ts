import { explainWrong, noteName, pick } from '../../core/music/notes';
import { makeTune, type ScoreStep } from '../../core/music/melody';
import { Lesson } from './lesson';

/** Чтение: строка ждёт верную клавишу, мелодия каждый раз новая. */
export class MelodyLesson extends Lesson {
  id = 'melodiya';
  tab = 'Мелодия по нотам';
  title = 'Мелодия это шаги и прыжки на стане';
  about = 'Играй ноты слева направо, строка подождёт. Каждая мелодия новая, поэтому выучить её наизусть не получится.';
  remember = 'Перед игрой посмотри глазами: где начало, где движение вверх, где вниз, где повтор и где прыжок через ноту.';
  trick = 'Прочитай новую мелодию глазами до того, как играть. Это совет Шумана.';
  private tune: ScoreStep[] = [];
  private pos = 0;
  private left = false;
  private meter: 3 | 4 = 4;

  protected look() {
    this.fresh();
    this.stage.names = 'all';
  }
  protected ask() {
    this.left = this.asked % 2 === 0;
    this.fresh();
    this.stage.names = 'none';
    this.stage.say(this.left ? 'Левая рука, без подписей' : 'Правая рука, без подписей', 'Сыграй мелодию до конца. Начало: до.');
  }
  private fresh() {
    const s = this.stage;
    s.stopAll();
    this.meter = pick([3, 4] as const);
    this.tune = makeTune(this.meter, this.left ? 48 : 60);
    this.pos = 0;
    s.lo = this.left ? 48 : 60;
    s.marks = {};
    this.draw();
    s.say(this.left ? 'Левая рука' : 'Правая рука', `Начни с до. Счёт на ${this.meter === 3 ? 'три' : 'четыре'}.`);
  }
  private draw() {
    const s = this.stage;
    s.hand = this.left ? 'l' : 'r';
    s.staff = { clef: this.left ? 'f' : 'g', meter: this.meter, steps: this.tune, pos: this.pos };
    const swap = (left: boolean) => () => ((this.left = left), this.fresh());
    if (this.mode === 'look')
      s.actions = [
        { label: 'Другая мелодия', primary: true, run: () => this.fresh() },
        { label: 'Послушать', edge: 'play', run: () => s.play(this.tune.map((x) => x.notes.map(([n]) => n)), 0.65) },
        { label: 'Правая рука', on: !this.left, run: swap(false) },
        { label: 'Левая рука', on: this.left, run: swap(true) },
      ];
    else s.actions = [];
  }
  private hit(n: number): 'bad' | 'ok' | 'end' {
    const s = this.stage;
    const need = this.tune[this.pos]!.notes[0]![0];
    if (n !== need) {
      s.marks = { [s.fold(n)]: 'bad' };
      this.missed('Не эта', this.mode === 'test' && (n - need) % 12 ? `Нужная нота ${need > n ? 'выше' : 'ниже'}. Посмотри, шаг это или прыжок.` : explainWrong(n, [need]));
      return 'bad';
    }
    s.marks = { [n]: this.left ? 'lo' : 'on' };
    this.pos++;
    this.draw();
    return this.pos === this.tune.length ? 'end' : 'ok';
  }
  protected lookKey(n: number) {
    if (this.pos >= this.tune.length) return;
    const r = this.hit(n);
    if (r === 'end') this.stage.say('Дошёл до конца', 'Возьми следующую: по нотам каждый раз лучше новую.');
    else if (r === 'ok') this.stage.say('Дальше', this.pos === 1 ? 'Не смотри на руки, смотри на следующую ноту.' : `Осталось ${this.tune.length - this.pos}.`);
  }
  protected answer(n: number) {
    const r = this.hit(n);
    if (r === 'end') this.won(this.clean ? 'Без ошибок' : 'Дошёл до конца', `Первая нота ${noteName(this.tune[0]!.notes[0]![0])}, последняя тоже.`);
    else if (r === 'ok') this.stage.say('Дальше', `Осталось ${this.tune.length - this.pos}.`);
  }
}
