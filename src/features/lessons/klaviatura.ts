import { cap, inOctave, isWhite, noteName, octave } from '../../core/music/notes';
import { Lesson } from './lesson';

const PLACE: Record<number, string> = {
  0: 'слева от двух чёрных', 2: 'между двумя чёрными', 4: 'справа от двух чёрных', 5: 'слева от трёх чёрных',
  7: 'между первой и второй из трёх чёрных', 9: 'между второй и третьей из трёх чёрных', 11: 'справа от трёх чёрных',
};

export class KeyboardLesson extends Lesson {
  id = 'klaviatura';
  tab = 'Найти клавишу';
  title = 'Чёрные клавиши подсказывают, где какая нота';
  about = 'Чёрные стоят группами: две, три, две, три. Нажми любую белую и посмотри, как она стоит в своей группе.';
  remember = 'От до до следующего до одна октава, потом рисунок повторяется. Внизу видна вся клавиатура: светлый кусок это то, что показано крупно.';
  trick = 'Ищи сначала группу чёрных, а уже потом белую клавишу. Так быстрее, чем считать от края.';
  private target = 0;

  private groups() {
    const s = this.stage;
    s.bricks = [
      { a: 48.5, b: 51.5, y: 8, color: 'steel', text: '2' },
      { a: 53.5, b: 58.5, y: 8, color: 'brass', text: '3' },
      { a: 60.5, b: 63.5, y: 8, color: 'steel', text: '2' },
      { a: 65.5, b: 67.5, y: 8, color: 'brass', text: '' },
      { a: 47.5, b: 59.4, y: 52, color: 'ivory', text: 'малая октава' },
      { a: 59.6, b: 67.5, y: 52, color: 'ivory', text: 'первая' },
    ];
  }
  protected look() {
    this.stage.lo = 48;
    this.lookKey(60);
  }
  protected lookKey(raw: number) {
    const s = this.stage;
    const n = s.fold(raw);
    this.groups();
    if (!isWhite(n)) {
      s.marks = { [n]: 'on' };
      s.actions = [];
      return s.say('Чёрная клавиша', 'Её имя зависит от соседа, это будет на ступени 2. Пока смотри на белые вокруг неё.');
    }
    const same = Array.from({ length: 20 }, (_, i) => s.lo + i).filter((k) => k % 12 === n % 12);
    s.marks = Object.fromEntries(same.map((k) => [k, k === n ? 'on' : 'lo']));
    const name = noteName(n);
    s.say(cap(name), `${cap(name)} всегда ${PLACE[n % 12]}. Эта клавиша: ${octave(n)}.`);
    s.actions = [{ label: `Послушать все ${name}`, run: () => s.play(same.map((k) => [k])) }];
  }
  protected ask() {
    const s = this.stage;
    s.lo = 48;
    s.names = 'none';
    let n = this.target;
    while (n === this.target || !isWhite(n)) n = 48 + Math.floor(Math.random() * 20);
    this.target = n;
    s.marks = {};
    this.groups();
    s.actions = [];
    s.say(`Найди ${noteName(n)} в ${inOctave(n)}`, 'Сначала найди группу чёрных, потом клавишу.');
  }
  protected answer(n: number) {
    const s = this.stage;
    if (n === this.target) {
      s.names = 'all';
      s.marks = { [n]: 'on' };
      return this.won('Да, она', `${cap(noteName(n))} ${PLACE[n % 12]}.`);
    }
    s.marks = { [s.fold(n)]: 'bad' };
    const same = (n - this.target) % 12 === 0;
    this.missed(same ? 'Нота та, октава другая' : 'Пока нет', same ? `Нужна ${octave(this.target)}.` : `${cap(noteName(this.target))} стоит ${PLACE[this.target % 12]}.`);
  }
}
