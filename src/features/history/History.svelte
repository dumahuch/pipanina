<script lang="ts">
  import { app } from '../../core/app.svelte';
  import { count } from '../../core/music/notes';
  import { stepById } from '../session';
  import { allSessions, makeBackup, parseBackup, restore, type SessionRecord } from '../../core/io/store';

  let list = $state<SessionRecord[] | null>(null);
  let note = $state('');
  let broken = $state(false);
  let shown = $state(30);
  async function load() {
    broken = false;
    try {
      list = await allSessions();
    } catch {
      broken = true;
    }
  }
  void load();
  const day = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  async function download() {
    if (self !== top) return void (note = 'Внутри claude.ai файл сохранить нельзя. Копия работает в приложении на компьютере.');
    let b;
    try {
      b = await makeBackup();
    } catch {
      return void (note = 'Не получилось прочитать историю. Попробуй ещё раз.');
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `pipanina-${b.savedAt.slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    note = 'Файл отправлен в папку загрузок.';
  }
  async function open(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 20_000_000) throw new Error('Файл слишком большой, это не копия занятий.');
      const added = await restore(parseBackup(await file.text()));
      await app.reload();
      await load();
      note = added ? `Добавлено: ${count(added, 'занятие', 'занятия', 'занятий')}.` : 'Все занятия из этого файла здесь уже есть.';
    } catch (err) {
      note = (err as Error).message;
    }
    input.value = '';
  }
</script>

<main class="page">
  <div class="top"><div class="words"><button onclick={() => app.go({ name: 'home' })}>Назад</button></div></div>
  <h1>Прошлые занятия</h1>
  <p class="soft">Занятия хранятся только на этом компьютере. Браузер может их стереть, поэтому время от времени сохраняй копию.</p>
  <div class="actions">
    <button class="press" onclick={() => void download()}>Сохранить копию</button>
    <label class="button word">Открыть копию<input type="file" accept=".json,application/json" onchange={open} /></label>
  </div>
  <p class="soft" role="status">{note}</p>
  {#if broken}<p>История не открылась.</p><div class="actions"><button class="word" onclick={() => void load()}>Повторить</button></div>
  {:else if !list}<p class="soft">Открываю…</p>
  {:else if !list.length}<p>Здесь появится первое занятие.</p>{/if}
  <ul class="history">
    {#each (list ?? []).slice(0, shown) as s (s.id)}
      <li>
        <b>{day.format(s.startedAt)}</b>
        <span>Шаг {s.step}, {stepById(s.step).title.toLowerCase()}. {count(Math.round(s.sec / 60), 'минута', 'минуты', 'минут')}{s.finished ? '' : ', не до конца'}.{s.feeling ? ` Руки: ${s.feeling.toLowerCase()}.` : ''}{s.tight ? ' Кисть была зажата.' : ''}</span>
      </li>
    {/each}
  </ul>
  {#if list && list.length > shown}<div class="actions"><button class="word" onclick={() => (shown += 30)}>Показать ещё</button></div>{/if}
</main>
