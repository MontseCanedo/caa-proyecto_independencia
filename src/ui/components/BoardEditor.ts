import {
  Board,
  BoardCell,
  CellActionType,
  FitzgeraldCategory,
} from "../../core/models/Board.ts";
import { escapeHtml } from "../escapeHtml.ts";

export class BoardEditor {
  private container: HTMLElement;
  private onSaveBoard: (board: Board, isNew: boolean) => Promise<void>;
  private onClose: () => void;
  private board: Board | null = null;
  private allBoards: Board[] = [];
  private isNewBoard = false;

  constructor(
    container: HTMLElement,
    onSaveBoard: (board: Board, isNew: boolean) => Promise<void>,
    onClose: () => void,
  ) {
    this.container = container;
    this.onSaveBoard = onSaveBoard;
    this.onClose = onClose;
  }

  /** Abre el editor para modificar un tablero existente */
  public open(board: Board, allBoards: Board[]): void {
    this.isNewBoard = false;
    this.board = structuredClone(board);
    this.allBoards = allBoards;
    this.render();
    this.container.classList.remove("hidden");
  }

  /** Abre el editor para crear un subtablero nuevo */
  public openNewBoard(allBoards: Board[], parentBoardId = "home"): void {
    this.isNewBoard = true;
    const timestamp = Date.now();
    this.board = {
      id: `board-${timestamp}`,
      title: "Nuevo Tablero",
      parentBoardId,
      columns: 4,
      rows: 2,
      cells: [
        {
          id: `cell-back-${timestamp}`,
          label: "VOLVER",
          emoji: "⬅️",
          actionType: "NAVIGATE_BOARD",
          targetBoardId: parentBoardId,
          category: "action",
        },
      ],
    };
    this.allBoards = allBoards;
    this.render();
    this.container.classList.remove("hidden");
  }

  public close(): void {
    this.container.classList.add("hidden");
    this.onClose();
  }

  private render(): void {
    if (!this.board) return;

    const cellsListHtml = this.board.cells
      .map(
        (cell, idx) => `
        <div class="editor-cell-item" data-idx="${idx}">
          <div class="cell-preview cat-${escapeHtml(cell.category)}">
            <span>${escapeHtml(cell.emoji ?? "💬")}</span>
            <strong>${escapeHtml(cell.label)}</strong>
          </div>
          <div class="cell-fields">
            <input type="text" class="ed-label" value="${escapeHtml(cell.label)}" placeholder="Etiqueta visible">
            <input type="text" class="ed-spoken" value="${escapeHtml(cell.spokenText ?? "")}" placeholder="Texto hablado (opcional)">
            <input type="text" class="ed-emoji" value="${escapeHtml(cell.emoji ?? "")}" placeholder="Emoji">
            <select class="ed-category">
              <option value="pronoun" ${cell.category === "pronoun" ? "selected" : ""}>Pronombre (Amarillo)</option>
              <option value="verb" ${cell.category === "verb" ? "selected" : ""}>Verbo (Verde)</option>
              <option value="noun" ${cell.category === "noun" ? "selected" : ""}>Sustantivo (Naranja)</option>
              <option value="adjective" ${cell.category === "adjective" ? "selected" : ""}>Adjetivo (Azul)</option>
              <option value="social" ${cell.category === "social" ? "selected" : ""}>Social (Rosa)</option>
              <option value="action" ${cell.category === "action" ? "selected" : ""}>Acción / Sistema</option>
            </select>
            <select class="ed-action">
              <option value="APPEND_TEXT" ${cell.actionType === "APPEND_TEXT" ? "selected" : ""}>Agregar a frase</option>
              <option value="SPEAK_IMMEDIATE" ${cell.actionType === "SPEAK_IMMEDIATE" ? "selected" : ""}>Hablar inmediato</option>
              <option value="NAVIGATE_BOARD" ${cell.actionType === "NAVIGATE_BOARD" ? "selected" : ""}>Ir a subtablero</option>
              <option value="OPEN_KEYBOARD" ${cell.actionType === "OPEN_KEYBOARD" ? "selected" : ""}>Abrir teclado</option>
              <option value="SPEAK_SENTENCE" ${cell.actionType === "SPEAK_SENTENCE" ? "selected" : ""}>Hablar frase completa</option>
              <option value="CLEAR_SENTENCE" ${cell.actionType === "CLEAR_SENTENCE" ? "selected" : ""}>Borrar frase</option>
              <option value="BACKSPACE_WORD" ${cell.actionType === "BACKSPACE_WORD" ? "selected" : ""}>Borrar última palabra</option>
            </select>
            ${
              cell.actionType === "NAVIGATE_BOARD"
                ? `<select class="ed-target">
                    ${this.allBoards
                      .filter((b) => b.id !== this.board!.id)
                      .map(
                        (b) =>
                          `<option value="${escapeHtml(b.id)}" ${cell.targetBoardId === b.id ? "selected" : ""}>${escapeHtml(b.title)}</option>`,
                      )
                      .join("")}
                  </select>`
                : ""
            }
            <button type="button" class="danger-btn ed-delete">Eliminar</button>
          </div>
        </div>
      `,
      )
      .join("");

    this.container.innerHTML = `
      <div class="modal-card editor-card">
        <div class="editor-header">
          <div class="editor-title-group cell-fields">
            <h2>${this.isNewBoard ? "Crear Subtablero" : "Editar Tablero"}</h2>
            <input type="text" id="ed-board-title" class="ed-board-title-input" value="${escapeHtml(this.board.title)}" placeholder="Nombre del tablero">
          </div>
          <div class="editor-actions">
            <button type="button" id="ed-add-cell" class="secondary-btn">+ Nueva Celda</button>
            <button type="button" id="ed-save-btn" class="primary-btn">Guardar Cambios</button>
            <button type="button" id="ed-cancel-btn" class="secondary-btn">Cerrar</button>
          </div>
        </div>
        <div class="editor-cells-list">${cellsListHtml}</div>
      </div>
    `;

    this.bindEditorEvents();
  }

  private bindEditorEvents(): void {
    if (!this.board) return;

    this.container
      .querySelector<HTMLInputElement>("#ed-board-title")
      ?.addEventListener("input", (e) => {
        if (this.board) {
          this.board.title =
            (e.target as HTMLInputElement).value.trim() || "Tablero sin nombre";
        }
      });

    this.container
      .querySelectorAll<HTMLElement>(".editor-cell-item")
      .forEach((row) => {
        const idx = Number(row.dataset.idx);
        const cell = this.board!.cells[idx];

        row
          .querySelector<HTMLInputElement>(".ed-label")
          ?.addEventListener("input", (e) => {
            cell.label = (e.target as HTMLInputElement).value;
          });
        row
          .querySelector<HTMLInputElement>(".ed-spoken")
          ?.addEventListener("input", (e) => {
            cell.spokenText = (e.target as HTMLInputElement).value || undefined;
          });
        row
          .querySelector<HTMLInputElement>(".ed-emoji")
          ?.addEventListener("input", (e) => {
            cell.emoji = (e.target as HTMLInputElement).value || undefined;
          });
        row
          .querySelector<HTMLSelectElement>(".ed-category")
          ?.addEventListener("change", (e) => {
            cell.category = (e.target as HTMLSelectElement)
              .value as FitzgeraldCategory;
            this.render();
          });
        row
          .querySelector<HTMLSelectElement>(".ed-action")
          ?.addEventListener("change", (e) => {
            cell.actionType = (e.target as HTMLSelectElement)
              .value as CellActionType;
            if (cell.actionType === "NAVIGATE_BOARD" && !cell.targetBoardId) {
              const fallbackTarget =
                this.allBoards.find((b) => b.id !== this.board!.id) ??
                this.allBoards[0];
              cell.targetBoardId = fallbackTarget?.id;
            }
            this.render();
          });
        row
          .querySelector<HTMLSelectElement>(".ed-target")
          ?.addEventListener("change", (e) => {
            cell.targetBoardId = (e.target as HTMLSelectElement).value;
          });
        row
          .querySelector<HTMLButtonElement>(".ed-delete")
          ?.addEventListener("click", () => {
            this.board!.cells.splice(idx, 1);
            this.render();
          });
      });

    this.container
      .querySelector("#ed-add-cell")
      ?.addEventListener("click", () => {
        const newCell: BoardCell = {
          id: `cell-${Date.now()}`,
          label: "NUEVO",
          spokenText: "nuevo",
          emoji: "⭐",
          actionType: "APPEND_TEXT",
          category: "noun",
        };
        this.board!.cells.push(newCell);
        this.render();
      });

    this.container
      .querySelector("#ed-save-btn")
      ?.addEventListener("click", async () => {
        if (this.board) {
          await this.onSaveBoard(this.board, this.isNewBoard);
        }
        this.close();
      });

    this.container
      .querySelector("#ed-cancel-btn")
      ?.addEventListener("click", () => {
        this.close();
      });
  }
}
