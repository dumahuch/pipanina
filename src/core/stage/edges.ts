import { app } from '../app.svelte';
import type { KeyEvent } from '../io/keys';
import type { Action, Stage } from './stage.svelte';

/**
 * Крайние клавиши пианино вместо мышки: самая левая повторяет пример, самая правая ведёт дальше.
 * Работает, когда края известны из проверки пианино и человек не играет по счёту. true: нажатие уже разобрано.
 */
export function edgePress(e: KeyEvent, stage: Stage, play?: Action, next?: Action): boolean {
  const p = app.profile;
  if (e.type === 'pedal' || e.src !== 'midi' || !p || !stage.free) return false;
  const action = e.n === p.lo ? play : e.n === p.hi ? next : undefined;
  if (!action) return false;
  if (e.type === 'on') action.run();
  return true;
}
