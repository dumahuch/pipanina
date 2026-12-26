import { cap, count, degree, isWhite, natural, noteName, octave } from '../../core/music/notes';
import { Lesson } from './lesson';

export interface ClefText {
  id: string;
  tab: string;
  title: string;
  about: string;
  remember: string;
  trick: string;
  clef: 'g' | 'f';
  lo: number;
  home: number;
  homeText: string;
  /** какие места на стане спрашиваем */
  places: number[];
}

/** Нота на стане для любого ключа: всё считается от опорной ноты. */
export class ClefLesson extends Lesson {
  id: string;
  tab: string;
  title: string;
  about: string;
  remember: string;
  trick: string;
  private target = 99;
  constructor(private readonly t: ClefText) {
    super();
    ({ id: this.id, tab: this.tab, title: this.title, about: this.about, remember: this.remember, trick: this.trick } = t);
  }
  private get anchor() {
    return degree(this.t.home);
  }
  /** скрипичный читает правая рука, басовый левая */
  private get mine() {
    return this.t.clef === 'g' ? ('on' as const) : ('lo' as const);
  }
  private staff(n: number) {
    this.stage.hand = this.t.clef === 'g' ? 'r' : 'l';
    this.stage.staff = { clef: this.t.clef, anchor: this.anchor, steps: [{ notes: [[n, 0]], bar: 0 }] };
  }
  protected look() {
    this.stage.lo = this.t.lo;
    this.lookKey(this.t.home);
  }
  protected lookKey(raw: number) {
    const s = this.stage;
    const { home } = this.t;
    let n = s.near(raw);
    if (!isWhite(n)) n--;
    const d = degree(n);
    const k = d - this.anchor;
    s.marks = { [home]: 'ref', [n]: this.mine };
    this.staff(n);
    s.say(
      cap(noteName(n)),
      n === home
        ? this.t.homeText
        : d === 0
          ? 'До первой октавы. Его пишут на своей маленькой линейке.'
          : `От ${noteName(home)} ${k > 0 ? 'вверх' : 'вниз'}: ${count(Math.abs(k), 'шаг', 'шага', 'шагов')}. Она ${d % 2 ? 'в промежутке' : 'на линейке'}.`,
    );
    s.actions = [{ label: 'Послушать', edge: 'play', run: () => s.play([[n]]) }];
  }
  protected ask() {
    const s = this.stage;
    s.lo = this.t.lo;
    s.names = 'none';
    let d = this.target;
    while (d === this.target) d = this.t.places[Math.floor(Math.random() * this.t.places.length)]!;
    this.target = d;
    s.marks = { [this.t.home]: 'ref' };
    this.staff(natural(d));
    s.actions = [];
    s.say('Какая это нота?', `Нажми её клавишу. Светлой точкой отмечена ${noteName(this.t.home)}, считай от неё.`);
  }
  protected answer(n: number) {
    const s = this.stage;
    const t = natural(this.target);
    if (n === t) {
      s.names = 'all';
      s.marks = { [n]: this.mine };
      return this.won(`Да, ${noteName(t)}`, `${cap(octave(t))}.`);
    }
    s.marks = { [this.t.home]: 'ref', [s.fold(n)]: 'bad' };
    if ((n - t) % 12 === 0) return this.missed('Нота та, октава другая', `Нужна ${octave(t)}.`);
    const k = this.target - this.anchor;
    this.missed('Пока нет', `Сосчитай от ${noteName(this.t.home)}: ${count(Math.abs(k), 'шаг', 'шага', 'шагов')} ${k > 0 ? 'вверх, вправо' : 'вниз, влево'} по белым.`);
  }
}
export const TREBLE: ClefText = {
  id: 'skripichny',
  tab: 'Скрипичный ключ',
  clef: 'g',
  lo: 60,
  home: 67,
  places: [0, 1, 2, 3, 4, 5, 6, 7],
  title: 'Скрипичный ключ показывает, где соль',
  about: 'Завиток ключа обнимает вторую линейку снизу, там живёт соль первой октавы. От неё считаются остальные. Обычно по этому ключу играет правая рука.',
  homeText: 'На второй линейке снизу, вокруг неё закручен ключ.',
  remember: 'Соседняя белая клавиша это соседнее место на стане: с линейки в промежуток, из промежутка на линейку. Выше на стане значит правее на клавиатуре.',
  trick: 'Не учи все ноты сразу. Хватит двух опор, до и соль, остальные в двух-трёх шагах от них.',
};
export const BASS: ClefText = {
  id: 'basovy',
  tab: 'Басовый ключ',
  clef: 'f',
  lo: 48,
  home: 53,
  places: [-7, -6, -5, -4, -3, -2, -1, 0],
  title: 'Басовый ключ показывает, где фа',
  about: 'Две точки ключа стоят по сторонам четвёртой линейки снизу, там фа малой октавы. Обычно по этому ключу играет левая рука.',
  homeText: 'На четвёртой линейке снизу, между двумя точками ключа.',
  remember: 'Правило то же: соседняя клавиша это соседнее место. Меняется только опора: в скрипичном ключе соль, в басовом фа.',
  trick: 'До первой октавы стоит на одной и той же клавише в обоих ключах: в скрипичном под станом, в басовом над станом.',
};
