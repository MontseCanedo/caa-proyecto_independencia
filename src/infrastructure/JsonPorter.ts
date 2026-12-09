import {
  Board,
  BoardCell,
  CellActionType,
  FitzgeraldCategory,
} from "../core/models/Board.ts";

const CELL_ACTION_TYPES: ReadonlySet<string> = new Set([
  "APPEND_TEXT",
  "SPEAK_IMMEDIATE",
  "NAVIGATE_BOARD",
  "OPEN_KEYBOARD",
  "SPEAK_SENTENCE",
  "CLEAR_SENTENCE",
  "BACKSPACE_WORD",
]);

const FITZGERALD_CATEGORIES: ReadonlySet<string> = new Set([
  "pronoun",
  "verb",
  "noun",
  "adjective",
  "social",
  "action",
  "default",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCellActionType(value: unknown): value is CellActionType {
  return typeof value === "string" && CELL_ACTION_TYPES.has(value);
}

function isFitzgeraldCategory(value: unknown): value is FitzgeraldCategory {
  return typeof value === "string" && FITZGERALD_CATEGORIES.has(value);
}

function requiredString(
  record: Record<string, unknown>,
  key: string,
  context: string,
): string {
  const value = record[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${context}: "${key}" debe ser un texto no vacío.`);
  }
  return value;
}

function optionalString(
  record: Record<string, unknown>,
  key: string,
  context: string,
): string | undefined {
  const value = record[key];
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw new Error(`${context}: "${key}" debe ser texto.`);
  }
  return value;
}

function parseCell(value: unknown, context: string): BoardCell {
  if (!isRecord(value)) {
    throw new Error(`${context}: la celda debe ser un objeto.`);
  }

  const id = requiredString(value, "id", context).trim();
  const label = requiredString(value, "label", context);
  const actionType = value.actionType;
  const category = value.category;

  if (!isCellActionType(actionType)) {
    throw new Error(`${context}: "actionType" no es una acción reconocida.`);
  }
  if (!isFitzgeraldCategory(category)) {
    throw new Error(`${context}: "category" no es una categoría reconocida.`);
  }

  const spokenText = optionalString(value, "spokenText", context);
  const imageUrl = optionalString(value, "imageUrl", context);
  const emoji = optionalString(value, "emoji", context);
  const rawTargetBoardId = optionalString(value, "targetBoardId", context);
  const targetBoardId = rawTargetBoardId?.trim();
  const hidden = value.hidden;

  if (targetBoardId !== undefined && !targetBoardId.trim()) {
    throw new Error(`${context}: "targetBoardId" no puede estar vacío.`);
  }
  if (actionType === "NAVIGATE_BOARD" && targetBoardId === undefined) {
    throw new Error(`${context}: la acción NAVIGATE_BOARD requiere "targetBoardId".`);
  }
  if (hidden !== undefined && typeof hidden !== "boolean") {
    throw new Error(`${context}: "hidden" debe ser booleano.`);
  }

  return {
    id,
    label,
    actionType,
    category,
    ...(spokenText !== undefined ? { spokenText } : {}),
    ...(imageUrl !== undefined ? { imageUrl } : {}),
    ...(emoji !== undefined ? { emoji } : {}),
    ...(targetBoardId !== undefined ? { targetBoardId } : {}),
    ...(hidden !== undefined ? { hidden } : {}),
  };
}

function parseBoard(value: unknown, index: number): Board {
  const context = `Tablero ${index + 1}`;
  if (!isRecord(value)) {
    throw new Error(`${context}: debe ser un objeto.`);
  }

  const id = requiredString(value, "id", context).trim();
  const title = requiredString(value, "title", context).trim();
  const columns = value.columns;
  const rows = value.rows;
  const rawCells = value.cells;
  const rawParentBoardId = optionalString(value, "parentBoardId", context);
  const parentBoardId = rawParentBoardId?.trim();

  if (typeof columns !== "number" || !Number.isSafeInteger(columns) || columns < 1) {
    throw new Error(`${context}: "columns" debe ser un entero positivo.`);
  }
  if (typeof rows !== "number" || !Number.isSafeInteger(rows) || rows < 1) {
    throw new Error(`${context}: "rows" debe ser un entero positivo.`);
  }
  if (!Array.isArray(rawCells)) {
    throw new Error(`${context}: "cells" debe ser una lista.`);
  }
  if (parentBoardId !== undefined && !parentBoardId.trim()) {
    throw new Error(`${context}: "parentBoardId" no puede estar vacío.`);
  }

  const cells = rawCells.map((cell, cellIndex) =>
    parseCell(cell, `${context}, celda ${cellIndex + 1}`),
  );
  const cellIds = new Set(cells.map((cell) => cell.id));
  if (cellIds.size !== cells.length) {
    throw new Error(`${context}: los identificadores de celda deben ser únicos.`);
  }

  return {
    id,
    title,
    columns,
    rows,
    cells,
    ...(parentBoardId !== undefined ? { parentBoardId } : {}),
  };
}

export interface BoardExportPayload {
  app: "caa-es-pwa";
  version: number;
  exportedAt: string;
  boards: Board[];
}

export class JsonPorter {
  public static exportBoardsToJson(
    boards: Board[],
    filenamePrefix = "tableros-caa",
  ): void {
    const payload: BoardExportPayload = {
      app: "caa-es-pwa",
      version: 1,
      exportedAt: new Date().toISOString(),
      boards,
    };

    const jsonString = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonString], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);

    const dateStamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${filenamePrefix}-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  public static async importBoardsFromFile(
    file: File,
    existingBoardIds: ReadonlySet<string> = new Set(),
  ): Promise<Board[]> {
    const text = await file.text();
    let parsed: unknown;

    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error("El archivo seleccionado no es un JSON válido.");
    }

    const rawBoards = Array.isArray(parsed)
      ? parsed
      : isRecord(parsed) && Array.isArray(parsed.boards)
        ? parsed.boards
        : null;

    if (!rawBoards) {
      throw new Error("El JSON no contiene una lista de tableros válida.");
    }

    const validBoards = rawBoards.map((board, index) =>
      parseBoard(board, index),
    );

    if (validBoards.length === 0) {
      throw new Error("El archivo JSON no contiene tableros para importar.");
    }

    const boardIds = new Set(validBoards.map((board) => board.id));
    if (boardIds.size !== validBoards.length) {
      throw new Error("Los identificadores de tablero deben ser únicos.");
    }

    const availableBoardIds = new Set([...existingBoardIds, ...boardIds]);
    for (const board of validBoards) {
      for (const cell of board.cells) {
        if (
          cell.actionType === "NAVIGATE_BOARD" &&
          (!cell.targetBoardId || !availableBoardIds.has(cell.targetBoardId))
        ) {
          throw new Error(
            `La celda "${cell.label}" apunta a un tablero que no existe.`,
          );
        }
      }
    }

    return validBoards;
  }
}
