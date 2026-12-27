<script lang="ts">
  import { app } from '../../core/app.svelte';
  import { removePiece, savePiece } from '../../core/io/store';
  import Royal from '../../core/stage/Royal.svelte';
  import { BUILT_IN, library, type Piece } from './library';
  import { openScore, readScoreFile } from './open-score';

  let list = $state.raw<Piece[]>(BUILT_IN);
  let note = $state('');
  let busy = $state(false);
  let sure = $state('');
  let table: HTMLElement;

  const load = () => library().then((l) => (list = l), () => (note = 'Не получилось прочитать твои ноты. Обнови страницу.'));
  void load();

  async function add(file: File): Promise<string> {
    const name = file.name.replace(/\.[^.]+$/, '');
    if (file.size > 10_000_000) return `${file.name}: файл слишком большой.`;
    let xml: string;
    let opened;
    try {
      xml = await readScoreFile(file);
      opened = await openScore(table, xml);
    } catch (e) {
      console.info('Ноты не открылись', e);
      return `${file.name}: не открылся. Нужен файл MusicXML: .musicxml, .xml или .mxl. PDF и MIDI не подойдут.`;
    } finally {
      table.replaceChildren();
    }
    if (list.some((p) => p.xml === xml)) return `«${opened.score.title || name}» здесь уже есть.`;
    try {
      await savePiece({ id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.round(Math.random() * 1e9)}`, title: opened.score.title || name, author: opened.score.author, xml, addedAt: Date.now() });
    } catch {
      return `${file.name}: не сохранился. Возможно, на диске кончилось место.`;
    }
    await load();
    return '';
  }
  async function choose(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    busy = true;
    note = '';
    const said = [];
    for (const f of input.files ?? []) said.push(await add(f));
    note = said.filter(Boolean).join(' ');
    busy = false;
    input.value = '';
  }
  async function remove(p: Piece) {
    if (sure !== p.id) return void (sure = p.id);
    sure = '';
    try {
      await removePiece(p.id);
      note = `«${p.title}» убрана.`;
    } catch {
      note = 'Не получилось убрать. Попробуй ещё раз.';
    }
    await load();
  }
</script>

<main class="above shelf">
  <Royal lit={[14, 27]} />
  <div class="top"><div class="words"><button onclick={() => app.go({ name: 'home' })}>Назад</button></div></div>
  <div class="side">
    <h1>Пьесы</h1>
    <ul>
      {#each list as p (p.id)}
        <li>
          <button class="piece" onclick={() => app.go({ name: 'piece', id: p.id })}><b>{p.title}</b> <span class="soft small">{p.author}</span></button>
          {#if p.own}<button class="soft small" aria-label="Убрать «{p.title}»" onclick={() => void remove(p)}>{sure === p.id ? 'Точно убрать?' : 'Убрать'}</button>{/if}
        </li>
      {/each}
    </ul>
    <label class="button word"><input type="file" multiple accept=".musicxml,.xml,.mxl" disabled={busy} onchange={(e) => void choose(e)} />{busy ? 'Открываю…' : 'Добавить свои ноты'}</label>
    <p class="soft small" role="status">{note || 'Файл MusicXML. Он останется только на этом компьютере.'}</p>
  </div>
  <div class="sheet-table" bind:this={table} aria-hidden="true"></div>
</main>
