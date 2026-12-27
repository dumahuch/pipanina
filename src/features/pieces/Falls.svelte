<script lang="ts">
  import { across, HIGH, LOW } from '../../core/stage/geometry';
  import { isWhite } from '../../core/music/notes';
  import type { Player } from './player.svelte';

  /** Падающие ноты это отрезки струн: правая рука три тонкие стальные, левая одна толстая в медной навивке. */
  const { player, shift, flow }: { player: Player; shift: number; flow: boolean } = $props();
  const fade = $derived(flow ? [0.12, 0.34] : [0.38, 0.62]) as [number, number];
  let canvas: HTMLCanvasElement;
  let width = $state(0);
  let height = $state(0);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /** Концы струн видны от верха экрана до войлока; короткие ноты не должны слипаться. */
  const speed = (h: number) => {
    const least = player.score.notes.reduce((a, x) => (x.len > 0 ? Math.min(a, x.len) : a), 4);
    return Math.min(h / 1.6, Math.max(h / 4.2, 26 / least));
  };
  function place(n: number) {
    let k = n - shift;
    while (k < LOW) k += 12;
    while (k > HIGH) k -= 12;
    return { x: across(k), w: isWhite(k) ? 0.024 : 0.015, away: Math.sign(n - shift - k) };
  }

  $effect(() => {
    const c = canvas.getContext('2d')!;
    const d = Math.min(2, devicePixelRatio);
    const [w, h] = [width, height];
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    if (!w || !h) return;
    const px = speed(h);
    const spots = player.score.notes.map((x) => ({ ...place(x.n), note: x }));
    const { bars } = player.score;

    /** Кусок медной струны с навивкой рисуется один раз, дальше только переносится. */
    const copper = (r: number, on: boolean) => {
      const tile = document.createElement('canvas');
      tile.width = Math.ceil(r * d);
      tile.height = Math.ceil((h + 20) * d);
      const t = tile.getContext('2d')!;
      t.scale(d, d);
      const q = t.createLinearGradient(0, 0, r, 0);
      q.addColorStop(0, '#6b3217');
      q.addColorStop(0.35, on ? '#ffdcc2' : '#f0a878');
      q.addColorStop(0.6, '#c9703c');
      q.addColorStop(1, '#5a2810');
      t.fillStyle = q;
      t.fillRect(0, 0, r, h + 20);
      t.strokeStyle = '#2a0f0466';
      t.beginPath();
      for (let y = h + 18; y > 0; y -= 4) {
        t.moveTo(0, y);
        t.lineTo(r, y - 2);
      }
      t.stroke();
      return tile;
    };
    const tiles = new Map<string, HTMLCanvasElement>();
    const wound = (r: number, on: boolean) => {
      const key = `${r}${on}`;
      let tile = tiles.get(key);
      if (!tile) tiles.set(key, (tile = copper(r, on)));
      return tile;
    };
    /** Вверху струны уходят в темноту; пока на лаке слова, темнота ниже. */
    const [dark, light] = fade;
    const shade = c.createLinearGradient(0, h * dark, 0, h * light);
    shade.addColorStop(0, '#000');
    shade.addColorStop(1, '#0000');
    function strand(x: number, y0: number, y1: number, size: number, left: boolean, on: boolean, miss: boolean, now: number) {
      const top = Math.max(-10, y0);
      if (y1 <= top) return;
      const wide = size * 0.92;
      c.fillStyle = miss ? '#e79aa62e' : left ? '#f2935c17' : '#cde5f717';
      c.fillRect(x - wide / 2, top, wide, y1 - top);
      const shake = on && !calm.matches ? Math.sin(now / 9) * 1.3 : 0;
      if (left) {
        const r = Math.max(9, size * 0.4);
        const long = y1 - top;
        const tile = wound(r, on);
        // навивка отсчитывается от начала ноты и едет вместе с ней
        if (miss) {
          c.fillStyle = '#a86a72';
          c.fillRect(x - r / 2, top, r, long);
        } else c.drawImage(tile, 0, tile.height - long * d, tile.width, long * d, x - r / 2 + shake, top, r, long);
      } else {
        const t = Math.max(2, size * 0.09);
        for (const k of [-1, 0, 1]) {
          c.fillStyle = miss ? '#e79aa6' : on ? '#f4fbff' : k ? '#a9cde6' : '#d3e9f8';
          c.fillRect(x + k * size * 0.3 - t / 2 + (k ? shake * k : -shake), top, t, y1 - top);
        }
      }
      // светлая поперечина это начало звука: дошла до войлока, пора нажимать
      if (on) return;
      c.fillStyle = miss ? '#e79aa6' : left ? '#ffd9bf' : '#fff';
      c.beginPath();
      c.roundRect(x - wide / 2, y1 - 4, wide, 4, 2);
      c.fill();
    }

    const draw = (at: number, now: number) => {
      c.setTransform(d, 0, 0, d, 0, 0);
      c.clearRect(0, 0, w, h);
      const y = (t: number) => h - (t - at) * px;
      c.fillStyle = '#ffffff14';
      for (const b of bars) {
        const line = y(b.at);
        if (line > 0 && line < h) c.fillRect(0, Math.round(line), w, 1);
      }
      let ringing = false;
      // сначала медь, потом сталь: тонкие струны не должны прятаться за толстой
      for (const left of [true, false])
        for (const s of spots) {
          const { note } = s;
          if ((note.hand === 'l') !== left) continue;
          const [y0, y1] = [y(note.at + note.len) + 6, Math.min(h, y(note.at))];
          if (y1 < 0 || y0 > h) continue;
          const look = player.looks[note.id];
          const mine = player.mine(note);
          const reached = note.at <= at + 0.01;
          const on = reached && (player.running === 'listen' || !mine ? !!player.running : look === 'done');
          ringing ||= on;
          c.globalAlpha = !player.inside(note) ? 0.12 : mine || player.running === 'listen' ? 1 : 0.38;
          strand(s.x * w, y0, y1, s.w * w, left, on, look === 'miss', now);
          if (s.away) {
            // клавиши этой ноты на экране нет: стрелка показывает, в какой стороне она на пианино
            c.fillStyle = '#fff';
            c.beginPath();
            const [a, b] = [s.x * w + s.away * s.w * w * 0.8, y1 - 12];
            c.moveTo(a, b - 6);
            c.lineTo(a + s.away * 10, b);
            c.lineTo(a, b + 6);
            c.fill();
          }
        }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = shade;
      c.fillRect(0, 0, w, h * light);
      c.globalCompositeOperation = 'source-over';
      return ringing && !!player.running && !calm.matches;
    };
    player.views.add(draw);
    player.wake();
    return () => void player.views.delete(draw);
  });
  // сменилась рука, отрывок или отметка: перерисовать на месте
  $effect(() => {
    void [player.looks, player.hand, player.loop, player.running];
    player.wake();
  });
</script>

<div class="strings" bind:clientWidth={width} bind:clientHeight={height} aria-hidden="true"><canvas bind:this={canvas}></canvas></div>
