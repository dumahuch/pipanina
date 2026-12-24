<script lang="ts">
  import { app } from '../app.svelte';
  import { count } from '../core/notes';
  import { stepById } from '../core/steps';
  import { allSessions, makeBackup, parseBackup, restore, type SessionRecord } from '../io/store';

  let list = $state<SessionRecord[] | null>(null);
  let note = $state('');
  const load = async () => (list = await allSessions());
  void load();
  const day = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  async function download() {
    if (self !== top) return void (note = 'Внутри claude.ai файл сохранить нельзя. Копия работает в приложении на компьютере.');
    const b = await makeBackup();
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

<main class="home">
  <h1>История</h1>
  <p class="lead">Занятия хранятся только на этом компьютере. Браузер может их стереть, поэтому время от времени сохраняй копию.</p>
  <div class="actions">
    <button class="go" onclick={() => void download()}>Сохранить копию</button>
    <label class="button">Открыть копию<input type="file" accept=".json,application/json" onchange={open} /></label>
  </div>
  <p class="soft" role="status">{note}</p>
  {#if list && !list.length}<p>Здесь появится первое занятие.</p>{/if}
  <ul class="history">
    {#each list ?? [] as s (s.id)}
      <li>
        <b>{day.format(s.startedAt)}</b>
        <span>Шаг {s.step}, {stepById(s.step).title.toLowerCase()}. {count(Math.round(s.sec / 60), 'минута', 'минуты', 'минут')}{s.finished ? '' : ', не до конца'}.{s.feeling ? ` Руки: ${s.feeling.toLowerCase()}.` : ''}{s.tight ? ' Кисть была зажата.' : ''}</span>
      </li>
    {/each}
  </ul>
</main>
