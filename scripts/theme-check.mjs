// Цвета, размеры букв, отступы и скругления берутся только из src/core/styles/tokens.css.
// Запуск: node scripts/theme-check.mjs [папка]. Выход 1: что-то вписано мимо темы.
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

const root = process.argv[2] ?? 'src';
const THEME = 'tokens.css';
// Исключение: рисование струн, клавиш и света на них. Эти цвета и числа принадлежат картинке, а не оформлению.
// Отдельная строка рисунка в обычном файле помечается комментарием «рисунок».
const DRAWING = new Set(['Board.svelte', 'Falls.svelte', 'Royal.svelte', 'glow.ts']);
const MARK = '/* рисунок */';

const files = readdirSync(root, { recursive: true }).map((f) => join(root, f)).filter((f) => /\.(css|svelte|ts)$/.test(f));
const theme = readFileSync(files.find((f) => basename(f) === THEME), 'utf8');
const names = new Set([...theme.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

const length = /(?<![\w.-])(?!0(?:px|rem|em)\b)\d*\.?\d+(px|rem|em)\b/;
const rules = [
  [/^(padding|margin)(-\w+)*$|^(row-|column-)?gap$/, (v) => length.test(v), 'отступ числом'],
  [/^font-size$/, (v) => length.test(v), 'размер букв числом'],
  [/^font-weight$/, (v) => /^\s*(\d+|bold)/.test(v), 'толщина числом'],
  [/^border(-\w+)*-radius$/, (v) => length.test(v), 'скругление числом'],
  [/^(font|font-family)$/, (v) => !/var\(--(font|mono)\)|^\s*inherit/.test(v), 'шрифт не из темы'],
];
const color = /(?<!&|url\(|href=["'])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgba?|hsla?)\(/gi;

const found = [];
for (const file of files) {
  if (basename(file) === THEME || DRAWING.has(basename(file))) continue;
  const text = readFileSync(file, 'utf8')
    .split('\n')
    .map((l) => (l.includes(MARK) ? '' : l))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
  const at = (i, what, value) => found.push(`${relative('.', file)}:${text.slice(0, i).split('\n').length}  ${what}: ${value.trim()}`);
  // маска задаёт прозрачность, а не цвет
  const noMask = text.replace(/(?<![\w-])(-webkit-)?mask(-image)?\s*:[^;{}]+/g, (c) => c.replace(/[^\n]/g, ' '));
  for (const m of noMask.matchAll(color)) at(m.index, 'цвет числом', m[0]);
  // свойства CSS есть в .css, в <style> и в style="..."
  const css = file.endsWith('.css') ? [[0, text]] : [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>|\bstyle="([^"]*)"/g)].map((m) => [m.index, m[1] ?? m[2]]);
  for (const [from, part] of css)
    for (const m of part.matchAll(/(?<![\w-])(-{0,2}[a-z][\w-]*)\s*:\s*([^;{}]+)/g)) {
      const [, name, value] = m;
      if (name.startsWith('--')) {
        if (names.has(name) && !/^\s*var\(/.test(value)) at(from + m.index, `${name} переопределён не в теме`, value);
        continue;
      }
      const bad = rules.find(([prop, test]) => prop.test(name) && test(value));
      if (bad) at(from + m.index, bad[2], `${name}: ${value}`);
    }
}
if (found.length) {
  console.error(`Мимо темы (${THEME}):\n${found.join('\n')}`);
  process.exit(1);
}
console.log('Оформление берётся из темы.');
