/** Что уроки показывают другим функциям приложения. */
export { default as LessonView } from './LessonView.svelte';
export { default as LessonScreen } from './LessonScreen.svelte';
export { Lesson } from './lesson';

import { LettersLesson } from './bukvy';
import { BASS, ClefLesson, TREBLE } from './klyuch';
import { KeyboardLesson } from './klaviatura';
import { Lesson } from './lesson';
import { MelodyLesson } from './melodiya';
import { LENGTHS, METER, PULSE, RhythmLesson } from './ritm';

/** Уроки ступени 1 по порядку. Новый урок: свой файл и строка здесь. */
const MAKE: Record<string, () => Lesson> = {
  klaviatura: () => new KeyboardLesson(),
  puls: () => new RhythmLesson(PULSE),
  bukvy: () => new LettersLesson(),
  dlitelnosti: () => new RhythmLesson(LENGTHS),
  skripichny: () => new ClefLesson(TREBLE),
  basovy: () => new ClefLesson(BASS),
  schet: () => new RhythmLesson(METER),
  melodiya: () => new MelodyLesson(),
};
export const LESSONS = Object.keys(MAKE);
export function makeLesson(id: string): Lesson {
  const make = MAKE[id];
  if (!make) throw new Error(`Нет урока ${id}`);
  return make();
}
