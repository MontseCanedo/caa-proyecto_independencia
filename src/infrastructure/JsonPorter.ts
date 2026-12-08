import { Board } from "../core/models/Board.ts";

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

  public static async importBoardsFromFile(file: File): Promise<Board[]> {
    const text = await file.text();
    let parsed: unknown;

    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error("El archivo seleccionado no es un JSON válido.");
    }

    const rawBoards = Array.isArray(parsed)
      ? parsed
      : typeof parsed === "object" &&
          parsed !== null &&
          Array.isArray((parsed as BoardExportPayload).boards)
        ? (parsed as BoardExportPayload).boards
        : null;

    if (!rawBoards) {
      throw new Error("El JSON no contiene una lista de tableros válida.");
    }

    const validBoards: Board[] = [];

    for (const item of rawBoards) {
      if (
        typeof item !== "object" ||
        item === null ||
        typeof (item as Board).id !== "string" ||
        !(item as Board).id.trim() ||
        typeof (item as Board).title !== "string" ||
        !Array.isArray((item as Board).cells)
      ) {
        throw new Error(
          "Uno o más tableros del archivo tienen una estructura incompleta.",
        );
      }

      const board = item as Board;
      validBoards.push({
        ...board,
        title: board.title.trim(),
        cells: structuredClone(board.cells),
      });
    }

    if (validBoards.length === 0) {
      throw new Error("El archivo JSON no contiene tableros para importar.");
    }

    return validBoards;
  }
}
