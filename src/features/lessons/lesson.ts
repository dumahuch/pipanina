import type { KeyEvent } from '../../core/io/keys';
import { rightOf, type Action, type Activity, type Result, type Stage } from '../../core/stage/stage.svelte';

/** Урок теории: «Разобраться» и «Проверить себя». Каждый урок лежит в своём файле. */
export abstract class Lesson implements Activity {
  abstract readonly id: string;
  /** короткое имя для списка */
  abstract readonly tab: string;
  abstract readonly title: string;
  abstract readonly about: string;
  abstract readonly remember: string;
  abstract readonly trick: string;
  mode: 'look' | 'test' = 'look';
  asked = 0;
  right = 0;
  protected stage!: Stage;
  /** вопрос решён, ждём кнопку «Следующий» */
  protected solved = false;
  protected clean = true;

  protected abstract look(): void;
  protected abstract ask(): void;
  protected abstract lookKey(n: number, e: KeyEvent): void;
  protected abstract answer(n: number, e: KeyEvent): void;

  start(stage: Stage) {
    this.stage = stage;
    this.asked = 0;
    this.right = 0;
    this.mode = 'look';
    this.setMode('look');
  }
  setMode(mode: 'look' | 'test') {
    // вопрос, который бросили, в счёт не идёт
    if (this.mode === 'test' && !this.solved) this.asked--;
    this.mode = mode;
    this.stage.clear();
    this.solved = false;
    if (mode === 'look') {
      this.look();
      this.stage.introduce(this.title, this.about);
    } else this.next();
  }
  protected next = () => {
    this.stage.stopAll();
    this.solved = false;
    this.clean = true;
    this.asked++;
    this.ask();
  };
  protected won(big: string, small: string, extra: Action[] = []) {
    this.solved = true;
    if (this.clean) this.right++;
    this.stage.say(big, `${small} ${rightOf(this.right, this.asked)} с первого раза.`.trim());
    this.stage.actions = [{ label: 'Следующий вопрос', primary: true, edge: 'next', run: this.next }, ...extra];
  }
  protected missed(big: string, small: string) {
    this.clean = false;
    this.stage.say(big, small);
  }
  key(e: KeyEvent) {
    if (e.type !== 'on') return;
    if (this.mode === 'look') this.lookKey(e.n, e);
    else if (!this.solved) this.answer(e.n, e);
  }
  stop() {
    this.stage?.stopAll();
  }
  result(): Result {
    // вопрос, на который не ответили, в счёт не идёт
    const asked = this.mode === 'test' && !this.solved ? this.asked - 1 : this.asked;
    return { title: this.tab, data: { right: this.right, asked: Math.max(0, asked) } };
  }
}
