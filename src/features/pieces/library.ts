import { allPieces, type StoredPiece } from '../../core/io/store';
import oda from './scores/oda.musicxml?raw';

export interface Piece {
  id: string;
  title: string;
  author: string;
  xml: string;
  /** добавил сам человек, можно убрать */
  own: boolean;
}
/** Пьесы внутри приложения: только общественное достояние и свои переложения. */
export const BUILT_IN: Piece[] = [{ id: 'oda', title: 'Ода к радости', author: 'Бетховен, облегчённо', xml: oda, own: false }];

const own = (p: StoredPiece): Piece => ({ ...p, own: true });
export const library = async (): Promise<Piece[]> => [...BUILT_IN, ...(await allPieces()).map(own)];
export async function pieceById(id: string): Promise<Piece | undefined> {
  return BUILT_IN.find((p) => p.id === id) ?? (await library()).find((p) => p.id === id);
}
