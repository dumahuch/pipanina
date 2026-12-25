import type { DrillNote, Touch } from './drill-rules';
import type { Hand } from '../../core/music/notes';

/** Шаги 1-6 для рук: ступень 1 плана обучения. */
export interface Variant {
  title: string;
  how: string;
  touch: Touch;
  /** следить за одинаковой силой */
  even?: boolean;
  right: DrillNote[];
  left: DrillNote[];
  /** обе партии вместе: упражнение само переходит из руки в руку */
  shared?: boolean;
}
export type LastPart = 'ear-direction' | 'ear-repeat' | 'improv-one' | 'improv-three';
export interface HandStep {
  id: number;
  title: string;
  about: string;
  variants: Variant[];
  theory: string[];
  rhythm: string[];
  last: LastPart[];
}

/** «ми3 фа4» → ноты и пальцы. Правая от до первой октавы, левая октавой ниже. */
const KEYS: Record<string, number> = { до: 0, ре: 2, ми: 4, фа: 5, соль: 7 };
function line(text: string, hand: Hand): DrillNote[] {
  return text.split(' ').map((token) => {
    const m = /^([а-я]+)(\d)(\^?)$/.exec(token);
    if (!m || KEYS[m[1]!] === undefined) throw new Error(`Не понимаю ноту ${token}`);
    return { n: (hand === 'r' ? 60 : 48) + KEYS[m[1]!]! + (m[3] ? 12 : 0), finger: Number(m[2]), hand };
  });
}
/** Пальцы левой на тех же нотах: 1↔5, 2↔4. */
const both = (right: string) => ({
  right: line(right, 'r'),
  left: line(right.replace(/\d/g, (f) => String(6 - Number(f))), 'l'),
});
const shared = (...parts: [Hand, string][]) => {
  const all = parts.flatMap(([hand, text]) => line(text, hand));
  return { right: all, left: all, shared: true };
};

export const STEPS: HandStep[] = [
  {
    id: 1,
    title: 'Один звук',
    about: 'Рука мягко опускается с колена на ми, звучит и возвращается обратно.',
    variants: [
      { title: 'Один свободный звук', how: 'Подними руку с колена и мягко опусти на ми. Послушай звук и верни руку обратно.', touch: 'single', ...both('ми3') },
      { title: 'Звуки одной силы', how: 'То же ми, но теперь каждый звук такой же, как предыдущий: не громче и не тише.', touch: 'single', even: true, ...both('ми3') },
    ],
    theory: ['klaviatura'],
    rhythm: ['puls'],
    last: ['improv-one'],
  },
  {
    id: 2,
    title: 'Перенос',
    about: 'То же ми, потом ми октавой выше. Рука летит по дуге, без спешки.',
    variants: [
      { title: 'Ми и ми повыше', how: 'Сыграй ми, перелети по дуге на ми октавой выше. Сначала рука прилетает, потом нажимает.', touch: 'single', ...both('ми3 ми3^') },
      { title: 'Туда и обратно', how: 'Вверх и снова вниз. За время перелёта кисть успевает стать мягкой.', touch: 'single', ...both('ми3 ми3^ ми3') },
    ],
    theory: ['bukvy', 'klaviatura'],
    rhythm: ['dlitelnosti', 'puls'],
    last: ['ear-direction', 'improv-one'],
  },
  {
    id: 3,
    title: 'Два соседа',
    about: 'Ми и фа связно, после второй ноты кисть отпускает.',
    variants: [
      { title: 'Ми и фа связно', how: 'Второй палец нажал, и только тогда первый отпустил. После фа кисть поднимается.', touch: 'legato', ...both('ми3 фа4') },
      { title: 'Фа и ми связно', how: 'Та же пара в обратную сторону.', touch: 'legato', ...both('фа4 ми3') },
    ],
    theory: ['skripichny', 'bukvy'],
    rhythm: ['dlitelnosti'],
    last: ['ear-direction', 'improv-one'],
  },
  {
    id: 4,
    title: 'Три ноты',
    about: 'Ре, ми, фа средними пальцами: сначала порознь, потом связно.',
    variants: [
      { title: 'Порознь', how: 'Каждая нота отдельно: взял, отпустил, взял следующую.', touch: 'detached', ...both('ре2 ми3 фа4') },
      { title: 'Связно', how: 'Те же три ноты, теперь одна переливается в другую.', touch: 'legato', ...both('ре2 ми3 фа4') },
      { title: 'Связно вниз', how: 'От фа вниз к ре, так же связно.', touch: 'legato', ...both('фа4 ми3 ре2') },
    ],
    theory: ['basovy', 'skripichny'],
    rhythm: ['schet', 'dlitelnosti'],
    last: ['improv-three', 'ear-direction'],
  },
  {
    id: 5,
    title: 'Пять нот',
    about: 'Добавляются большой палец и мизинец: до ре ми фа соль и обратно.',
    variants: [
      { title: 'Порознь', how: 'Пять нот отдельно. Большой палец и мизинец не давят сильнее остальных.', touch: 'detached', ...both('до1 ре2 ми3 фа4 соль5') },
      { title: 'Связно вверх', how: 'Пять нот связно, рука стоит на месте.', touch: 'legato', ...both('до1 ре2 ми3 фа4 соль5') },
      { title: 'Вверх и обратно', how: 'Дошёл до соль и вернулся к до одним движением.', touch: 'legato', ...both('до1 ре2 ми3 фа4 соль5 фа4 ми3 ре2 до1') },
    ],
    theory: ['basovy', 'skripichny', 'bukvy'],
    rhythm: ['melodiya', 'schet'],
    last: ['improv-three', 'ear-repeat'],
  },
  {
    id: 6,
    title: 'Из руки в руку',
    about: 'Мелодию начинает правая, продолжает левая, без паузы между ними.',
    variants: [
      { title: 'Вопрос и ответ', how: 'Правая поднимается, левая спускается. Левая готова заранее и вступает сразу.', touch: 'legato', ...shared(['r', 'до1 ре2 ми3'], ['l', 'ми3 ре4 до5']) },
      { title: 'Подлиннее', how: 'По четыре ноты на руку, передача без паузы.', touch: 'legato', ...shared(['r', 'ми3 фа4 соль5 ми3'], ['l', 'фа2 ми3 ре4 до5']) },
      {
        title: 'Первая пьеса',
        how: 'Маленькая мелодия, которая дважды переходит из руки в руку.',
        touch: 'legato',
        ...shared(['r', 'до1 ми3 соль5 ми3'], ['l', 'фа2 ми3 ре4 соль1'], ['r', 'соль5 фа4 ми3 ре2'], ['l', 'ми3 фа2 ре4 до5']),
      },
    ],
    theory: ['melodiya', 'basovy'],
    rhythm: ['melodiya', 'schet'],
    last: ['ear-repeat', 'improv-three'],
  },
];
export const stepById = (id: number) => STEPS[Math.min(STEPS.length, Math.max(1, id)) - 1]!;
