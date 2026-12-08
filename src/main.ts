import "./ui/styles/main.css";
import { Board, BoardCell } from "./core/models/Board.ts";
import { InputConfig } from "./core/models/InputConfig.ts";
import { Predictor } from "./core/prediction/Predictor.ts";
import { ScannerEngine } from "./core/scanning/ScannerEngine.ts";
import { SpeechService } from "./core/speech/SpeechService.ts";
import { HidInputAdapter } from "./hardware/HidInputAdapter.ts";
import { StorageRepository } from "./infrastructure/StorageRepository.ts";
import { BoardEditor } from "./ui/components/BoardEditor.ts";
import { KeyboardView } from "./ui/components/KeyboardView.ts";
import { SetupModal } from "./ui/components/SetupModal.ts";
import { DEFAULT_THEME, ThemeId } from "./core/models/ThemeConfig.ts";
import { JsonPorter } from "./infrastructure/JsonPorter.ts";

class CaaApplication {
  private currentTheme: ThemeId = DEFAULT_THEME;
  private themeToggleEl = document.getElementById(
    "theme-toggle",
  ) as HTMLInputElement | null;
  private themeLabelEl = document.getElementById("theme-switch-label");

  private storage = new StorageRepository();
  private speech = new SpeechService("es-MX");
  private predictor!: Predictor;
  private scanner!: ScannerEngine;
  private hidAdapter!: HidInputAdapter;

  private config!: InputConfig;
  private boards = new Map<string, Board>();
  private currentBoardId = "home";
  private sentenceWords: string[] = [];
  private isKeyboardOpen = false;

  private gridEl = document.getElementById("board-grid")!;
  private sentenceEl = document.getElementById("sentence-bar")!;
  private keyboardEl = document.getElementById("keyboard-container")!;
  private setupModalEl = document.getElementById("setup-modal")!;
  private editorModalEl = document.getElementById("editor-modal")!;
  //private addBoardlEl = document.getElementById('add-modal')!;

  private setupModal!: SetupModal;
  private keyboardView!: KeyboardView;
  private boardEditor!: BoardEditor;

  public async init(): Promise<void> {
    this.currentTheme = await this.storage.getTheme();
    this.applyTheme(this.currentTheme);
    this.config = await this.storage.getInputConfig();
    const loadedBoards = await this.storage.getAllBoards();
    loadedBoards.forEach((b) => this.boards.set(b.id, b));

    const snapshot = await this.storage.getPredictionSnapshot();
    this.predictor = new Predictor(snapshot);

    this.scanner = new ScannerEngine(this.config);
    this.hidAdapter = new HidInputAdapter(this.scanner, this.config);

    this.setupScannerEvents();
    this.initComponents();
    this.bindToolbarButtons();
    this.renderCurrentBoard();
    this.registerServiceWorker();
  }

  private applyTheme(theme: ThemeId): void {
    this.currentTheme = theme;
    document.documentElement.setAttribute("data-theme", theme);

    if (this.themeToggleEl) {
      this.themeToggleEl.checked = theme === "night";
    }
    if (this.themeLabelEl) {
      this.themeLabelEl.textContent = theme === "night" ? "Night" : "Day";
    }
  }

  private registerServiceWorker(): void {
    if (!("serviceWorker" in navigator)) return;

    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("./sw.js", { scope: "./" })
        .then((registration) => {
          console.log("Service Worker registrado:", registration.scope);
        })
        .catch((error) => {
          console.warn("Error al registrar Service Worker:", error);
        });
    });
  }

  private initComponents(): void {
    this.setupModal = new SetupModal(
      this.setupModalEl,
      this.config,
      async (newConfig) => {
        this.speech.unlock();
        this.config = newConfig;
        await this.storage.saveInputConfig(newConfig);
        this.scanner.updateConfig(newConfig);
        this.hidAdapter.updateConfig(newConfig);
        this.hidAdapter.setEnabled(true);
        this.scanner.start();
      },
    );

    this.keyboardView = new KeyboardView(this.keyboardEl, this.predictor, {
      onCommitWord: (word) => {
        this.sentenceWords.push(word);
        this.updateSentenceBar();
        this.speech.speak(word, false);
        this.predictor.learnSentence(this.sentenceWords);
        this.storage.savePredictionSnapshot(this.predictor.exportSnapshot());
      },
      onSpeakSentence: () => this.speakFullSentence(),
      onCloseKeyboard: () => this.closeKeyboard(),
      onStateChanged: () => {
        if (this.isKeyboardOpen) {
          this.scanner.setItems(this.keyboardView.getScannableItems(), true);
        }
      },
    });

    window.addEventListener("caa:skip-to-next-row", () => {
      if (this.isKeyboardOpen) {
        this.keyboardView.skipToNextRow();
      }
    });

    // Dentro de initComponents():
    this.boardEditor = new BoardEditor(
      this.editorModalEl,
      async (updatedBoard, isNew) => {
        this.boards.set(updatedBoard.id, updatedBoard);
        await this.storage.saveBoard(updatedBoard);
        if (!isNew && updatedBoard.id === this.currentBoardId) {
          this.renderCurrentBoard();
        }
      },
      () => {
        this.hidAdapter.setEnabled(true);
        this.scanner.start();
      },
    );

    // Bloquea el hardware mientras el modal inicial está abierto
    this.hidAdapter.setEnabled(false);
  }

  private setupScannerEvents(): void {
    this.scanner.on("FOCUS_CHANGED", (index, item) => {
      if (this.isKeyboardOpen) {
        this.keyboardView.highlightIndex(index);
      } else {
        this.highlightBoardCell(index);
      }

      if (item && this.config.auditoryScanning) {
        this.speech.speak(item.label, true);
      }
    });

    this.scanner.on("ITEM_SELECTED", (_index, item) => {
      if (this.isKeyboardOpen) {
        this.keyboardView.handleSelect(item.id);
      } else {
        this.executeBoardCell(item.id);
      }
    });
  }

  private bindToolbarButtons(): void {
    this.themeToggleEl?.addEventListener("change", async () => {
      const nextTheme: ThemeId = this.themeToggleEl?.checked ? "night" : "day";
      this.applyTheme(nextTheme);
      await this.storage.saveTheme(nextTheme);
    });

    document
      .getElementById("btn-mode-settings")
      ?.addEventListener("click", () => {
        this.scanner.stop();
        this.hidAdapter.setEnabled(false);
        this.setupModal.show(this.config);
      });

    document.getElementById("btn-edit-board")?.addEventListener("click", () => {
      const board = this.boards.get(this.currentBoardId);
      if (!board) return;
      this.scanner.stop();
      this.hidAdapter.setEnabled(false);
      this.boardEditor.open(board, Array.from(this.boards.values()));
    });

    document.getElementById("btn-add-board")?.addEventListener("click", () => {
      this.scanner.stop();
      this.hidAdapter.setEnabled(false);
      this.boardEditor.openNewBoard(
        Array.from(this.boards.values()),
        this.currentBoardId,
      );
    });

    document
      .getElementById("btn-export-boards")
      ?.addEventListener("click", () => {
        const boardsList = Array.from(this.boards.values());
        JsonPorter.exportBoardsToJson(boardsList);
      });

    const fileInput = document.getElementById(
      "input-import-json",
    ) as HTMLInputElement | null;
    document
      .getElementById("btn-import-boards")
      ?.addEventListener("click", () => {
        fileInput?.click();
      });

    fileInput?.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) return;

      try {
        const importedBoards = await JsonPorter.importBoardsFromFile(file);
        for (const board of importedBoards) {
          this.boards.set(board.id, board);
          await this.storage.saveBoard(board);
        }

        if (!this.boards.has(this.currentBoardId)) {
          this.currentBoardId = this.boards.has("home")
            ? "home"
            : importedBoards[0].id;
        }

        this.renderCurrentBoard();
        alert(
          `Se importaron ${importedBoards.length} tablero(s) correctamente.`,
        );
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "No se pudo importar el archivo JSON.";
        alert(message);
      } finally {
        fileInput.value = "";
      }
    });
  }

  private renderCurrentBoard(): void {
    const board =
      this.boards.get(this.currentBoardId) ?? this.boards.get("home")!;
    const visibleCells = board.cells.filter((c) => !c.hidden);

    this.gridEl.style.gridTemplateColumns = `repeat(${board.columns}, 1fr)`;
    this.gridEl.innerHTML = visibleCells
      .map(
        (cell, idx) => `
        <button type="button" class="board-cell cat-${cell.category}" data-cell-idx="${idx}" data-cell-id="${cell.id}">
          ${cell.imageUrl ? `<img src="${cell.imageUrl}" alt="${cell.label}" />` : `<span class="cell-emoji">${cell.emoji ?? "💬"}</span>`}
          <span class="cell-label">${cell.label}</span>
        </button>
      `,
      )
      .join("");

    this.gridEl.querySelectorAll<HTMLElement>(".board-cell").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.speech.unlock();
        const id = btn.dataset.cellId;
        if (id) this.executeBoardCell(id);
      });
    });

    this.scanner.setItems(
      visibleCells.map((c) => ({ id: c.id, label: c.label })),
      true,
    );
  }

  private highlightBoardCell(activeIndex: number): void {
    this.gridEl.querySelectorAll<HTMLElement>(".board-cell").forEach((el) => {
      el.classList.toggle("active", Number(el.dataset.cellIdx) === activeIndex);
    });
  }

  private executeBoardCell(cellId: string): void {
    const board = this.boards.get(this.currentBoardId);
    const cell: BoardCell | undefined = board?.cells.find(
      (c) => c.id === cellId,
    );
    if (!cell) return;

    switch (cell.actionType) {
      case "APPEND_TEXT": {
        const word = cell.spokenText ?? cell.label.toLowerCase();
        this.sentenceWords.push(word);
        this.updateSentenceBar();
        this.speech.speak(word, false);
        break;
      }
      case "SPEAK_IMMEDIATE": {
        this.speech.speak(cell.spokenText ?? cell.label, false);
        break;
      }
      case "SPEAK_SENTENCE": {
        this.speakFullSentence();
        break;
      }
      case "CLEAR_SENTENCE": {
        this.sentenceWords = [];
        this.updateSentenceBar();
        this.speech.speak("Frase borrada", true);
        break;
      }
      case "BACKSPACE_WORD": {
        this.sentenceWords.pop();
        this.updateSentenceBar();
        this.speech.speak("Palabra borrada", true);
        break;
      }
      case "NAVIGATE_BOARD": {
        if (cell.targetBoardId && this.boards.has(cell.targetBoardId)) {
          this.currentBoardId = cell.targetBoardId;
          this.renderCurrentBoard();
        }
        break;
      }
      case "OPEN_KEYBOARD": {
        this.openKeyboard();
        break;
      }
    }
  }

  private openKeyboard(): void {
    this.isKeyboardOpen = true;
    this.gridEl.classList.add("hidden");
    this.keyboardView.open(this.sentenceWords);
    this.scanner.setItems(this.keyboardView.getScannableItems(), true);
  }

  private closeKeyboard(): void {
    this.isKeyboardOpen = false;
    this.keyboardView.close();
    this.gridEl.classList.remove("hidden");
    this.renderCurrentBoard();
  }

  private speakFullSentence(): void {
    const full = this.sentenceWords.join(" ");
    if (!full) return;
    this.speech.speak(full, false);
    this.predictor.learnSentence(this.sentenceWords);
    this.storage.savePredictionSnapshot(this.predictor.exportSnapshot());
  }

  private updateSentenceBar(): void {
    this.sentenceEl.textContent = this.sentenceWords.join(" ");
  }
}

new CaaApplication().init();
