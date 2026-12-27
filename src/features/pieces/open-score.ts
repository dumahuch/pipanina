import { ClefEnum, MXLHelper, OpenSheetMusicDisplay, type GraphicalMeasure, type Instrument, type Note } from 'opensheetmusicdisplay';
import { NAMES } from '../../core/music/notes';
import type { PieceNote, Score } from './score';

/** Нарисованная строка нот: где на ней какая нота и какое время. Числа в точках рисунка без масштаба. */
export interface Drawing {
  svg: SVGSVGElement;
  /** части рисунка каждой ноты по её id; у залигованной ноты их несколько */
  parts: SVGElement[][];
  /** время и место по горизонтали, по возрастанию */
  track: [at: number, x: number][];
  bars: { x: number; w: number; clefs: Clef[] }[];
  /** верхние линейки станов */
  staves: number[];
  box: { y: number; h: number; w: number };
}
export type Clef = { bass: boolean; line: number } | null;
export interface Opened {
  score: Score;
  drawing: Drawing;
}

const UNIT = 10;
const SIGN: Record<number, string> = { [-2]: '-дубль-бемоль', [-1]: '-бемоль', 0: '', 1: '-диез', 2: '-дубль-диез' };
const quarters = (f: { RealValue: number }) => Math.round(f.RealValue * 4 * 1e5) / 1e5;

/** Из сжатого .mxl достаёт текст нот; обычный MusicXML отдаёт как есть. Всё остальное это ошибка. */
export async function readScoreFile(file: File): Promise<string> {
  const text = await textOf(file);
  // OSMD принимает строку без разметки за адрес и пошёл бы за ней в сеть
  if (!/^\uFEFF?\s*</.test(text) || !text.includes('<score-partwise')) throw new Error('Это не MusicXML.');
  return text;
}
async function textOf(file: File): Promise<string> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  // PK: так начинается любой zip
  if (head[0] === 0x50 && head[1] === 0x4b) return MXLHelper.MXLtoXMLstring(file);
  // программы пишут MusicXML и в UTF-16
  const utf16 = (head[0] === 0xff && head[1] === 0xfe) || (head[0] === 0xfe && head[1] === 0xff);
  return new TextDecoder(utf16 ? (head[0] === 0xff ? 'utf-16le' : 'utf-16be') : 'utf-8').decode(await file.arrayBuffer());
}

/** Какие станы играем: пианино на двух станах, иначе две партии по одному, иначе первая. */
function pianoOf(all: Instrument[]): Instrument[] {
  const grand = all.find((i) => i.Staves.length >= 2);
  return grand ? [grand] : all.length === 2 ? all : all.slice(0, 1);
}

/** Разбирает MusicXML и рисует его одной строкой внутри host. */
export async function openScore(host: HTMLElement, xml: string): Promise<Opened> {
  const osmd = new OpenSheetMusicDisplay(host, {
    backend: 'svg',
    autoResize: false,
    drawTitle: false,
    drawSubtitle: false,
    drawComposer: false,
    drawLyricist: false,
    drawCredits: false,
    drawPartNames: false,
    drawPartAbbreviations: false,
    drawMetronomeMarks: false,
    drawLyrics: false,
    drawMeasureNumbers: false,
    disableCursor: true,
    renderSingleHorizontalStaffline: true,
    autoBeam: true,
    defaultFontFamily: 'Commissioner',
  });
  await osmd.load(xml);
  const sheet = osmd.Sheet;
  const chosen = pianoOf(sheet.Instruments);
  for (const i of sheet.Instruments) i.Visible = chosen.includes(i);
  osmd.zoom = 1;
  osmd.render();
  const svg = host.querySelector('svg');
  if (!svg) throw new Error('Ноты не нарисовались.');

  const staves = chosen.flatMap((i) => i.Staves);
  const bars = sheet.SourceMeasures.map((m) => ({ at: quarters(m.AbsoluteTimestamp), len: quarters(m.Duration) }));
  const found: { note: Note; at: number; bar: number; hand: 'r' | 'l' }[] = [];
  const graces: Score['graces'] = [];
  sheet.SourceMeasures.forEach((m, bar) => {
    for (const c of m.VerticalSourceStaffEntryContainers)
      for (const e of c.StaffEntries) {
        const staff = e ? staves.indexOf(e.ParentStaff) : -1;
        if (staff < 0) continue;
        for (const v of e.VoiceEntries)
          for (const note of v.Notes) {
            if (note.isRest() || note.IsCueNote || !note.Pitch) continue;
            const at = quarters(note.getAbsoluteTimestamp());
            if (note.IsGraceNote) graces.push({ n: note.halfTone + 12, at });
            else found.push({ note, at, bar, hand: staff === 0 ? 'r' : 'l' });
          }
      }
  });

  const notes: PieceNote[] = [];
  const parts: SVGElement[][] = [];
  const byNote = new Map<Note, number>();
  const bySound = new Map<string, number>();
  const picture = (note: Note) => {
    const g = osmd.EngravingRules.GNote(note) as unknown as { getSVGGElement?: () => SVGElement | null; getNoteheadSVGs?: () => SVGElement[] } | undefined;
    // у аккорда общий рисунок на все ноты, поэтому красим головку, а целиком только одиночную ноту
    const single = note.ParentVoiceEntry.Notes.length === 1;
    const own = single ? [] : (g?.getNoteheadSVGs?.() ?? []);
    const all = g?.getSVGGElement?.();
    return own.length ? own : all ? [all] : [];
  };
  for (const { note, at, bar, hand } of found) {
    const start = note.NoteTie?.StartNote;
    const from = start && start !== note ? byNote.get(start) : undefined;
    if (from !== undefined) {
      const x = notes[from]!;
      x.len = Math.max(x.len, at + quarters(note.Length) - x.at);
      parts[from]!.push(...picture(note));
      byNote.set(note, from);
      continue;
    }
    const n = note.halfTone + 12;
    // одну клавишу два голоса или две руки берут одним нажатием
    const twin = bySound.get(`${n}@${at}`);
    if (twin !== undefined) {
      notes[twin]!.len = Math.max(notes[twin]!.len, quarters(note.Length));
      parts[twin]!.push(...picture(note));
      byNote.set(note, twin);
      continue;
    }
    const id = notes.length;
    const finger = Number.parseInt(note.Fingering?.value ?? '', 10);
    notes.push({
      id,
      n,
      name: NAMES[[0, 2, 4, 5, 7, 9, 11].indexOf(note.Pitch.FundamentalNote)] + (SIGN[Math.round(note.Pitch.AccidentalHalfTones)] ?? ''),
      at,
      len: quarters(note.Length),
      hand,
      bar,
      ...(finger >= 1 && finger <= 5 ? { finger } : {}),
    });
    parts.push(picture(note));
    byNote.set(note, id);
    bySound.set(`${n}@${at}`, id);
  }
  if (!notes.length) throw new Error('В этом файле нет нот для пианино.');

  const time = sheet.SourceMeasures[0]!.ActiveTimeSignature;
  const lower = time?.Denominator || 4;
  const upper = time?.Numerator || 4;
  const score: Score = {
    title: sheet.TitleString?.trim() ?? '',
    author: sheet.ComposerString?.trim() ?? '',
    bpm: Math.round(Math.min(300, Math.max(20, sheet.HasBPMInfo ? sheet.DefaultStartTempoInBpm : 80))),
    beat: lower === 8 && upper % 3 === 0 && upper > 3 ? 1.5 : 4 / lower,
    meter: (4 * upper) / lower,
    bars,
    notes,
    graces,
  };
  return { score, drawing: measure(svg, osmd.GraphicSheet.MeasureList, staves.map((s) => s.idInMusicSheet), score, parts) };
}

function measure(svg: SVGSVGElement, list: GraphicalMeasure[][], staffIds: number[], score: Score, parts: SVGElement[][]): Drawing {
  const spots = new Map<number, number>();
  const bars: Drawing['bars'] = [];
  const staves: number[] = [];
  list.forEach((row, i) => {
    const mine = staffIds.map((id) => row[id]).filter((m) => !!m);
    const first = mine[0];
    if (!first) return void bars.push({ ...(bars.at(-1) ?? { x: 0, w: 0, clefs: [] }) });
    const x = first.PositionAndShape.AbsolutePosition.x * UNIT;
    const clefs = mine.map((m): Clef => {
      const c = m.InitiallyActiveClef;
      return c && (c.ClefType === ClefEnum.G || c.ClefType === ClefEnum.F) ? { bass: c.ClefType === ClefEnum.F, line: c.Line } : null;
    });
    bars.push({ x, w: first.PositionAndShape.Size.width * UNIT, clefs });
    if (!i) for (const m of mine) staves.push(m.ParentStaffLine.PositionAndShape.AbsolutePosition.y * UNIT);
    for (const m of mine)
      for (const e of m.staffEntries) {
        const at = quarters(e.getAbsoluteTimestamp());
        const at0 = e.PositionAndShape.AbsolutePosition.x * UNIT;
        spots.set(at, Math.min(spots.get(at) ?? Infinity, at0));
      }
  });
  const last = bars.at(-1)!;
  const lastBar = score.bars.at(-1)!;
  spots.set(lastBar.at + lastBar.len, last.x + last.w);
  let x = -1;
  const track = [...spots].sort((a, b) => a[0] - b[0]).filter(([, at]) => at > x && ((x = at), true));
  const b = svg.getBBox();
  return { svg, parts, track, bars, staves, box: { y: b.y, h: b.height, w: last.x + last.w + UNIT } };
}

/** Место на строке для любого времени: между нотами по прямой. */
export function placeAt(track: Drawing['track'], at: number): number {
  let i = 0;
  let j = track.length - 1;
  if (at <= track[0]![0]) return track[0]![1];
  while (j - i > 1) {
    const m = (i + j) >> 1;
    if (track[m]![0] <= at) i = m;
    else j = m;
  }
  const [a, x] = track[i]!;
  const [b, y] = track[j]!;
  return x + (y - x) * Math.min(1, (at - a) / (b - a || 1));
}
