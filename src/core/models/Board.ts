export type CellActionType =
  | "APPEND_TEXT"
  | "SPEAK_IMMEDIATE"
  | "NAVIGATE_BOARD"
  | "OPEN_KEYBOARD"
  | "SPEAK_SENTENCE"
  | "CLEAR_SENTENCE"
  | "BACKSPACE_WORD";

/** Clave de color inspirada en Fitzgerald para categorías gramaticales */
export type FitzgeraldCategory =
  | "pronoun"
  | "verb"
  | "noun"
  | "adjective"
  | "social"
  | "action"
  | "default";

export interface BoardCell {
  id: string;
  label: string;
  /** Texto que se agrega o pronuncia (si difiere del label) */
  spokenText?: string;
  /** Emoji, URL de pictograma (ej. ARASAAC) o DataURL de imagen local */
  imageUrl?: string;
  emoji?: string;
  actionType: CellActionType;
  /** ID del tablero destino cuando actionType === 'NAVIGATE_BOARD' */
  targetBoardId?: string;
  category: FitzgeraldCategory;
  hidden?: boolean;
}

export interface Board {
  id: string;
  title: string;
  columns: number;
  rows: number;
  cells: BoardCell[];
  parentBoardId?: string;
}
