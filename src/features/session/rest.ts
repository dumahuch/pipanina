import type { Activity, Result, Stage } from '../../core/stage/stage.svelte';

/** Отдых между порциями и проверка, не зажата ли рука. Этого программа сама не видит, поэтому спрашивает. */
export class RestActivity implements Activity {
  title = 'Руки вниз';
  about = 'Опусти руки вдоль тела и сделай три спокойных вдоха. Дальше начнётся само.';
  tight = false;
  private stage!: Stage;
  private asking = false;

  constructor(
    private readonly askFreedom: boolean,
    private readonly onEnd: () => void,
    private readonly onPain: () => void,
  ) {
    if (askFreedom) this.about = 'Опусти руки и сделай три спокойных вдоха. Потом проверим, свободна ли кисть.';
  }
  start(stage: Stage) {
    this.stage = stage;
    stage.clear();
    stage.dim = true;
    stage.introduce(this.title, this.about);
    stage.actions = [{ label: 'Рука болит', run: this.onPain }];
  }
  timeUp() {
    if (this.asking) return false;
    if (!this.askFreedom) {
      this.onEnd();
      return true;
    }
    this.asking = true;
    // клавиши нужны: пробу делают на ноте
    this.stage.dim = false;
    this.stage.say('Кисть свободна?', 'Возьми любую ноту, держи её и слегка покачай кистью вверх и вниз.');
    this.stage.actions = [
      { label: 'Качается', primary: true, run: this.onEnd },
      { label: 'Зажата', run: () => this.isTight() },
      { label: 'Рука болит', run: this.onPain },
    ];
    return false;
  }
  private isTight() {
    this.tight = true;
    this.stage.say('Играй тише и медленнее', 'Ещё раз опусти руку, потряси кистью. Клавише хватает веса руки, давить не нужно.');
    this.stage.actions = [{ label: 'Продолжить', primary: true, run: this.onEnd }];
  }
  key() {}
  stop() {}
  result(): Result {
    return { title: this.title, data: { tight: this.tight ? 1 : 0 } };
  }
}

export class BreakActivity implements Activity {
  title = 'Перерыв десять минут';
  about = 'В занятие он не входит. Встань, пройдись, руки пусть отдохнут.';
  constructor(private readonly onEnd: () => void) {}
  start(stage: Stage) {
    stage.clear();
    stage.dim = true;
    stage.introduce(this.title, this.about);
    stage.actions = [{ label: 'Продолжить занятие', primary: true, run: this.onEnd }];
  }
  key() {}
  stop() {}
  timeUp() {
    return false;
  }
  result(): Result {
    return { title: this.title, data: {} };
  }
}
