import { cap, isWhite, letter, natural, noteName } from '../../core/music/notes';
import { Lesson } from './lesson';

export class LettersLesson extends Lesson {
  id = 'bukvy';
  tab = 'Буквы C D E';
  title = 'До ре ми и C D E это одни и те же ноты';
  about = 'Буквами подписывают аккорды в песенниках. Нажимай клавиши и читай оба имени.';
  remember = 'До C, ре D, ми E, фа F, соль G, ля A, си B. В немецких нотах си пишут H. Алфавит начинается с ля, а не с до.';
  trick = 'Запомни три буквы: C это до, F это фа, G это соль. Остальные стоят рядом по алфавиту.';
  private target = -1;

  private dots() {
    const s = this.stage;
    s.dots = Array.from({ length: 20 }, (_, i) => s.lo + i).filter(isWhite).map((n) => ({ n, text: letter(n, s.german) }));
  }
  protected look() {
    this.stage.lo = 60;
    this.stage.names = 'syllables';
    this.lookKey(60);
  }
  protected lookKey(raw: number) {
    const s = this.stage;
    let n = s.fold(raw);
    if (!isWhite(n)) n--;
    this.dots();
    s.marks = { [n]: 'on' };
    s.say(`${cap(noteName(n))}, ${letter(n, s.german)}`, n % 12 === 9 ? 'Отсюда начинается алфавит: дальше вправо идут следующие буквы.' : 'Та же клавиша, два имени.');
    s.actions = [{ label: 'Показать порядок букв', run: () => s.play([69, 71, 72, 74, 76, 77, 79].map((k) => [k]), 0.6) }];
  }
  protected ask() {
    const s = this.stage;
    s.names = 'syllables';
    let d = this.target;
    while (d === this.target) d = Math.floor(Math.random() * 7);
    this.target = d;
    s.marks = {};
    s.dots = [];
    s.actions = [];
    s.say(letter(natural(d), s.german), 'Нажми эту ноту, октава любая.');
  }
  protected answer(n: number) {
    const s = this.stage;
    const t = natural(this.target);
    if (n % 12 === t % 12) {
      s.marks = { [s.fold(n)]: 'on' };
      return this.won(`Да, ${noteName(t)}`, `${letter(t, s.german)} это ${noteName(t)}.`);
    }
    s.marks = { [s.fold(n)]: 'bad' };
    this.missed(letter(t, s.german), isWhite(n) ? `Это ${noteName(n)}, буква ${letter(n, s.german)}. Попробуй ещё.` : 'Буквы без знаков стоят только на белых клавишах.');
  }
}
