import type { Hand } from '../music/notes';

/** Свет в лаке: над звучащей клавишей светлеет полированная доска и гаснет вместе со звуком. */
const COLOR = { l: [242, 147, 92], r: [185, 217, 240] } as const;
interface Spot {
  n: number;
  x: number;
  hand: Hand;
  force: number;
  from: number;
  to: number;
}

function paint([r, g, b]: readonly [number, number, number]) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const x = c.getContext('2d')!;
  const im = x.createImageData(128, 256);
  for (let y = 0; y < 256; y++)
    for (let i = 0; i < 128; i++) {
      const u = (i - 63.5) / 64;
      const v = 1 - y / 255;
      const a = Math.exp(-3.2 * (u / (0.46 + 0.5 * v)) ** 2) * (1 - v) ** 1.7 * Math.min(1, (1 - Math.abs(u)) * 4);
      im.data.set([r, g, b, a * 255], (y * 128 + i) * 4);
    }
  x.putImageData(im, 0, 0);
  return c;
}
const ready: Partial<Record<Hand, HTMLCanvasElement>> = {};

export function startGlow(canvas: HTMLCanvasElement) {
  const x = canvas.getContext('2d')!;
  let spots: Spot[] = [];
  let raf = 0;
  const fit = new ResizeObserver(() => {
    const d = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(canvas.clientWidth * d);
    canvas.height = Math.round(canvas.clientHeight * d);
  });
  fit.observe(canvas);
  const draw = () => {
    const now = performance.now();
    const { width: w, height: h } = canvas;
    x.clearRect(0, 0, w, h);
    x.globalCompositeOperation = 'lighter';
    spots = spots.filter((s) => !s.to || now - s.to < 700);
    for (const s of spots) {
      const age = (now - s.from) / 1000;
      x.globalAlpha = Math.min(1, Math.min(1, age / 0.05) * (0.24 + 0.42 * Math.exp(-age / 1.6)) * s.force * (s.to ? Math.exp((s.to - now) / 160) : 1));
      x.drawImage((ready[s.hand] ??= paint(COLOR[s.hand])), s.x * w - w * 0.075, 0, w * 0.15, h);
    }
    raf = spots.length ? requestAnimationFrame(draw) : 0;
  };
  return {
    on(n: number, at: number, hand: Hand, force: number) {
      spots.push({ n, x: at, hand, force, from: performance.now(), to: 0 });
      raf ||= requestAnimationFrame(draw);
    },
    off(n: number) {
      for (const s of spots) if (s.n === n && !s.to) s.to = performance.now();
    },
    stop() {
      cancelAnimationFrame(raf);
      fit.disconnect();
    },
  };
}
