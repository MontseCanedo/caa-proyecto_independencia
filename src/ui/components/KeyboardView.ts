import { Predictor } from "../../core/prediction/Predictor.ts";
import { ScannableItem } from "../../core/scanning/ScannerEngine.ts";
import { escapeHtml } from "../escapeHtml.ts";

export interface KeyboardCallbacks {
  onCommitWord: (word: string) => void;
  onSpeakSentence: () => void;
  onCloseKeyboard: () => void;
  onStateChanged: (focusIndex?: number) => void;
}

interface KeyboardKeyItem {
  id: string;
  display: string;
  spoken: string;
  className?: string;
}

interface KeyboardRowGroup {
  id: string;
  spokenName: string;
  keys: KeyboardKeyItem[];
}

const LETTER_ROWS: Array<{ spokenName: string; keys: string[] }> = [
  {
    spokenName: "Fila Q a P",
    keys: ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  },
  {
    spokenName: "Fila A a Ñ",
    keys: ["A", "S", "D", "F", "G", "H", "J", "K", "L", "Ñ"],
  },
  {
    spokenName: "Fila Z a Espacio",
    keys: ["Z", "X", "C", "V", "B", "N", "M", "⌫", "ESPACIO"],
  },
];

export class KeyboardView {
  private container: HTMLElement;
  private predictor: Predictor;
  private callbacks: KeyboardCallbacks;

  private currentBuffer = "";
  private previousWords: string[] = [];
  private suggestions: string[] = [];

  private rows: KeyboardRowGroup[] = [];
  private scanPhase: "ROW" | "COL" = "ROW";
  private activeRowIndex = 0;
  private activeColIndex = 0;
  private colLoopCount = 0;

  constructor(
    container: HTMLElement,
    predictor: Predictor,
    callbacks: KeyboardCallbacks,
  ) {
    this.container = container;
    this.predictor = predictor;
    this.callbacks = callbacks;
  }

  public open(previousWords: string[]): void {
    this.previousWords = [...previousWords];
    this.currentBuffer = "";
    this.scanPhase = "ROW";
    this.activeRowIndex = 0;
    this.activeColIndex = 0;
    this.refreshSuggestions();
    this.container.classList.remove("hidden");
  }

  public close(): void {
    this.container.classList.add("hidden");
  }

  /** Devuelve los ítems actuales que debe escanear el ScannerEngine (filas o teclas de la fila) */
  public getScannableItems(): ScannableItem[] {
    if (this.scanPhase === "ROW") {
      return this.rows.map((row) => ({
        id: row.id,
        label: row.spokenName,
      }));
    }

    const currentRow = this.rows[this.activeRowIndex];
    if (!currentRow) return [];

    return currentRow.keys.map((k) => ({
      id: k.id,
      label: k.spoken,
    }));
  }

  public highlightIndex(activeIndex: number): void {
    if (this.scanPhase === "ROW") {
      this.activeRowIndex = activeIndex;
      this.activeColIndex = 0;
    } else {
      // Si dio más de 2 vueltas completas en la misma fila sin elegir, regresa a selección de filas
      if (activeIndex === 0 && this.activeColIndex > 0) {
        this.colLoopCount++;
        if (this.colLoopCount >= 2) {
          this.returnToRowPhase();
          return;
        }
      }
      this.activeColIndex = activeIndex;
    }

    this.applyHighlightStyles();
  }

  private applyHighlightStyles(): void {
    const rowElements =
      this.container.querySelectorAll<HTMLElement>("[data-row-idx]");
    rowElements.forEach((rowEl) => {
      const rIdx = Number(rowEl.dataset.rowIdx);
      const isRowActive =
        this.scanPhase === "ROW" && rIdx === this.activeRowIndex;
      rowEl.classList.toggle("row-active", isRowActive);

      const keyElements = rowEl.querySelectorAll<HTMLElement>("[data-col-idx]");
      keyElements.forEach((keyEl) => {
        const cIdx = Number(keyEl.dataset.colIdx);
        const isKeyActive =
          this.scanPhase === "COL" &&
          rIdx === this.activeRowIndex &&
          cIdx === this.activeColIndex;
        keyEl.classList.toggle("active", isKeyActive);
      });
    });
  }

  /** Salta directamente a la siguiente fila en modo barrido de filas */
  public skipToNextRow(): void {
    if (this.container.classList.contains("hidden")) return;
    this.activeRowIndex = (this.activeRowIndex + 1) % this.rows.length;
    this.activeColIndex = 0;
    this.colLoopCount = 0;
    this.scanPhase = "ROW";
    this.render();
    this.callbacks.onStateChanged(this.activeRowIndex);
  }

  public handleSelect(itemId: string): void {
    // Fase 1: El usuario seleccionó una fila -> entramos a escanear sus teclas
    if (this.scanPhase === "ROW") {
      const rowIdx = this.rows.findIndex((r) => r.id === itemId);
      if (rowIdx !== -1) {
        this.activeRowIndex = rowIdx;
        this.activeColIndex = 0;
        this.colLoopCount = 0;
        this.scanPhase = "COL";
        this.applyHighlightStyles();
        this.callbacks.onStateChanged();
      }
      return;
    }

    // Fase 2: El usuario seleccionó una tecla dentro de la fila
    if (itemId === "kb-exit-row") {
      this.returnToRowPhase();
      return;
    }

    if (itemId === "kb-back-board") {
      if (this.currentBuffer.trim()) {
        this.commitCurrentBuffer();
      }
      this.callbacks.onCloseKeyboard();
      return;
    }

    if (itemId === "kb-speak") {
      if (this.currentBuffer.trim()) {
        this.commitCurrentBuffer();
      }
      this.callbacks.onSpeakSentence();
      this.returnToRowPhase();
      return;
    }

    if (itemId.startsWith("kb-sug-")) {
      const idx = Number(itemId.replace("kb-sug-", ""));
      const chosen = this.suggestions[idx];
      if (chosen) {
        this.currentBuffer = "";
        this.previousWords.push(chosen);
        this.callbacks.onCommitWord(chosen);
        this.resetToRowsAndRefresh();
      }
      return;
    }

    if (itemId.startsWith("kb-key-")) {
      const key = itemId.replace("kb-key-", "");
      if (key === "⌫") {
        this.currentBuffer = this.currentBuffer.slice(0, -1);
      } else if (key === "ESPACIO") {
        this.commitCurrentBuffer();
      } else {
        this.currentBuffer += key.toLowerCase();
      }
      this.resetToRowsAndRefresh();
    }
  }

  private returnToRowPhase(): void {
    this.scanPhase = "ROW";
    this.activeColIndex = 0;
    this.colLoopCount = 0;
    this.applyHighlightStyles();
    this.callbacks.onStateChanged(this.activeRowIndex);
  }

  private resetToRowsAndRefresh(): void {
    this.scanPhase = "ROW";
    this.activeRowIndex = 0;
    this.activeColIndex = 0;
    this.colLoopCount = 0;
    this.refreshSuggestions();
    this.callbacks.onStateChanged();
  }

  private refreshSuggestions(): void {
    this.suggestions = this.predictor.getSuggestions(
      this.currentBuffer,
      this.previousWords,
      5,
    );
    this.buildRows();
    this.render();
  }

  private buildRows(): void {
    const topActionsRow: KeyboardRowGroup = {
      id: "row-actions",
      spokenName: "Acciones: Volver o Hablar",
      keys: [
        {
          id: "kb-back-board",
          display: "⬅️ TABLERO",
          spoken: "Volver al tablero",
          className: "action-back",
        },
        {
          id: "kb-speak",
          display: "🗣️ HABLAR",
          spoken: "Hablar frase",
          className: "action-speak",
        },
      ],
    };

    const suggestionsRow: KeyboardRowGroup = {
      id: "row-suggestions",
      spokenName: this.suggestions.length
        ? `Sugerencias: ${this.suggestions[0]}`
        : "Sugerencias",
      keys: [
        ...this.suggestions.map((word, idx) => ({
          id: `kb-sug-${idx}`,
          display: word,
          spoken: word,
          className: "kb-sug-btn",
        })),
        {
          id: "kb-exit-row",
          display: "↩ FILAS",
          spoken: "Salir de fila",
          className: "kb-exit-btn",
        },
      ],
    };

    const letterGroups: KeyboardRowGroup[] = LETTER_ROWS.map((row, rIdx) => ({
      id: `row-letters-${rIdx}`,
      spokenName: row.spokenName,
      keys: [
        ...row.keys.map((key) => ({
          id: `kb-key-${key}`,
          display: key,
          spoken:
            key === "⌫"
              ? "Borrar letra"
              : key === "ESPACIO"
                ? "Completar palabra"
                : key.toLowerCase(),
          className: key === "ESPACIO" ? "kb-key wide" : "kb-key",
        })),
        {
          id: "kb-exit-row",
          display: "↩ FILAS",
          spoken: "Salir de fila",
          className: "kb-exit-btn",
        },
      ],
    }));

    this.rows = [topActionsRow, suggestionsRow, ...letterGroups];
  }

  private commitCurrentBuffer(): void {
    const word = this.currentBuffer.trim();
    if (!word) return;
    this.currentBuffer = "";
    this.previousWords.push(word);
    this.callbacks.onCommitWord(word);
  }

  private render(): void {
    const bufferHeaderHtml = `
      <div class="kb-buffer-banner">
        <span class="kb-phase-badge">${this.scanPhase === "ROW" ? "1. Elige fila" : "2. Elige tecla"}</span>
        <div class="kb-buffer-box">${this.currentBuffer ? escapeHtml(this.currentBuffer) : '<span class="placeholder">Escribiendo...</span>'}</div>
      </div>
    `;

    const rowsHtml = this.rows
      .map(
        (row, rIdx) => `
        <div class="kb-scan-row ${this.scanPhase === "ROW" && rIdx === this.activeRowIndex ? "row-active" : ""}" data-row-idx="${rIdx}">
          ${row.keys
            .map(
              (k, cIdx) => `
              <button
                type="button"
                class="kb-btn ${k.className ?? ""} ${this.scanPhase === "COL" && rIdx === this.activeRowIndex && cIdx === this.activeColIndex ? "active" : ""}"
                data-col-idx="${cIdx}"
                data-id="${escapeHtml(k.id)}"
              >${escapeHtml(k.display)}</button>
            `,
            )
            .join("")}
        </div>
      `,
      )
      .join("");

    this.container.innerHTML = `
      <div class="keyboard-wrapper">
        ${bufferHeaderHtml}
        <div class="kb-grid">${rowsHtml}</div>
      </div>
    `;

    this.container.querySelectorAll<HTMLElement>("[data-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        if (id) {
          this.scanPhase = "COL";
          this.handleSelect(id);
        }
      });
    });
  }
}
