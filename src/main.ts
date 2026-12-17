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
import {
  DEFAULT_SPEECH_CONFIG,
  SpeechConfig,
} from "./core/models/SpeechConfig.ts";
import { SpeechVoiceManager } from "./infrastructure/SpeechVoiceManager.ts";
import { escapeHtml } from "./ui/escapeHtml.ts";

const APP_RELOAD_PARAM = "__caa_app_reload";
const loadedUrl = new URL(window.location.href);
if (loadedUrl.searchParams.has(APP_RELOAD_PARAM)) {
  loadedUrl.searchParams.delete(APP_RELOAD_PARAM);
  window.history.replaceState(null, "", loadedUrl);
}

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

  private setupModal!: SetupModal;
  private keyboardView!: KeyboardView;
  private boardEditor!: BoardEditor;

  private speechConfig: SpeechConfig = { ...DEFAULT_SPEECH_CONFIG };
  private voiceManager!: SpeechVoiceManager;
  private appUpdateCheckInProgress = false;
  private pendingAppUpdate = false;
  private pendingUpdateTimer: number | null = null;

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

    this.speechConfig = await this.storage.getSpeechConfig();
    this.voiceManager = new SpeechVoiceManager(this.speechConfig, (voices) => {
      this.populateVoiceSelect(voices);
      if (this.voiceManager) {
        this.speechConfig = this.voiceManager.getConfig();
        this.speech.updateConfig(this.speechConfig);
      }
    });
    this.speechConfig = this.voiceManager.getConfig();
    this.speech.updateConfig(this.speechConfig);
    this.populateVoiceSelect();
    this.bindVoiceControls();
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

  private populateVoiceSelect(voicesList?: SpeechSynthesisVoice[]): void {
    const selectEl = document.getElementById(
      "voice-select",
    ) as HTMLSelectElement | null;
    if (!selectEl) return;

    const voices = voicesList ?? this.voiceManager?.getVoices() ?? [];
    selectEl.innerHTML = "";

    if (!voices.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "Voz por defecto del sistema";
      selectEl.appendChild(opt);
      return;
    }

    for (const voice of voices) {
      const opt = document.createElement("option");
      opt.value = voice.voiceURI;
      opt.textContent = `${voice.name} (${voice.lang})`;
      selectEl.appendChild(opt);
    }

    const active = this.voiceManager?.getSelectedVoice();
    if (active) {
      selectEl.value = active.voiceURI;
    }
  }

  private bindVoiceControls(): void {
    const selectEl = document.getElementById(
      "voice-select",
    ) as HTMLSelectElement | null;
    const rateInput = document.getElementById(
      "voice-rate-range",
    ) as HTMLInputElement | null;
    const rateLabel = document.getElementById("voice-rate-value");
    const testBtn = document.getElementById("btn-test-voice");

    if (rateInput) {
      rateInput.value = String(this.speechConfig.rate);
    }
    if (rateLabel) {
      rateLabel.textContent = `${this.speechConfig.rate.toFixed(1)}x`;
    }

    selectEl?.addEventListener("change", async () => {
      this.speechConfig = this.voiceManager.updateConfig({
        voiceUri: selectEl.value || null,
      });
      this.speech.updateConfig(this.speechConfig);
      await this.storage.saveSpeechConfig(this.speechConfig);
    });

    rateInput?.addEventListener("input", async () => {
      const nextRate = Number(rateInput.value);
      if (rateLabel) {
        rateLabel.textContent = `${nextRate.toFixed(1)}x`;
      }
      this.speechConfig = this.voiceManager.updateConfig({ rate: nextRate });
      this.speech.updateConfig(this.speechConfig);
      await this.storage.saveSpeechConfig(this.speechConfig);
    });

    testBtn?.addEventListener("click", () => {
      this.speech.speak("Hola, así suena la voz configurada.");
    });
  }

  private registerServiceWorker(): void {
    if (!("serviceWorker" in navigator)) return;

    const register = async (): Promise<void> => {
      try {
        const registration = await navigator.serviceWorker.register("./sw.js", {
          scope: "./",
        });
        console.log("Service Worker registrado:", registration.scope);

        const checkForUpdates = (): void => {
          if (!navigator.onLine) return;

          registration.update().catch((error: unknown) => {
            console.warn("No se pudo comprobar una actualización del worker:", error);
          });
          void this.checkForAppUpdate();
        };

        window.addEventListener("online", checkForUpdates);
        checkForUpdates();
      } catch (error) {
        console.warn("Error al registrar Service Worker:", error);
      }
    };

    if (document.readyState === "complete") {
      void register();
    } else {
      window.addEventListener("load", () => void register(), { once: true });
    }
  }

  private async checkForAppUpdate(): Promise<void> {
    if (!navigator.onLine || this.appUpdateCheckInProgress) return;

    this.appUpdateCheckInProgress = true;
    try {
      const updateUrl = new URL("./index.html", document.baseURI);
      updateUrl.searchParams.set("__caa_update_check", String(Date.now()));
      const response = await fetch(updateUrl, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`El servidor respondió ${response.status}.`);
      }

      const latestAssets = this.getBuildAssetReferences(
        await response.text(),
        updateUrl.href,
      );
      const currentAssets = this.getBuildAssetReferences(
        document.documentElement.outerHTML,
        document.baseURI,
      );

      if (
        latestAssets.length > 0 &&
        currentAssets.length > 0 &&
        latestAssets.join("\n") !== currentAssets.join("\n")
      ) {
        this.pendingAppUpdate = true;
      }
    } catch (error) {
      console.warn("No se pudo comprobar si hay una versión nueva:", error);
    } finally {
      this.appUpdateCheckInProgress = false;
      this.schedulePendingUpdateReload();
    }
  }

  private getBuildAssetReferences(html: string, baseUrl: string): string[] {
    const parsedHtml = new DOMParser().parseFromString(html, "text/html");
    const assets: string[] = [];

    parsedHtml
      .querySelectorAll('script[type="module"][src], link[rel="stylesheet"][href]')
      .forEach((element) => {
        const reference =
          element.getAttribute("src") ?? element.getAttribute("href");
        if (!reference) return;

        const url = new URL(reference, baseUrl);
        if (
          url.origin === window.location.origin &&
          /-[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(url.pathname)
        ) {
          assets.push(url.pathname);
        }
      });

    return assets.sort();
  }

  private schedulePendingUpdateReload(): void {
    if (!this.pendingAppUpdate || this.pendingUpdateTimer !== null) return;

    this.pendingUpdateTimer = window.setTimeout(() => {
      this.pendingUpdateTimer = null;
      if (!this.pendingAppUpdate || !navigator.onLine) return;

      const canReload =
        this.sentenceWords.length === 0 &&
        !this.isKeyboardOpen &&
        this.setupModalEl.classList.contains("hidden") &&
        this.editorModalEl.classList.contains("hidden") &&
        !this.speech.isBusy();

      if (canReload) {
        const reloadUrl = new URL(window.location.href);
        reloadUrl.searchParams.set(APP_RELOAD_PARAM, String(Date.now()));
        window.location.replace(reloadUrl);
        return;
      }

      this.schedulePendingUpdateReload();
    }, 750);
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
        this.schedulePendingUpdateReload();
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
      onStateChanged: (focusIndex) => {
        if (this.isKeyboardOpen) {
          this.scanner.setItems(
            this.keyboardView.getScannableItems(),
            focusIndex === undefined,
            focusIndex,
          );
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
        this.schedulePendingUpdateReload();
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
    const toolbarMenu = document.getElementById(
      "toolbar-menu",
    ) as HTMLDetailsElement | null;
    toolbarMenu?.querySelector(".toolbar-menu-panel")?.addEventListener(
      "click",
      (event) => {
        if ((event.target as HTMLElement).closest("button")) {
          toolbarMenu.open = false;
        }
      },
    );
    document.addEventListener("click", (event) => {
      if (toolbarMenu?.open && !toolbarMenu.contains(event.target as Node)) {
        toolbarMenu.open = false;
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && toolbarMenu?.open) {
        toolbarMenu.open = false;
        toolbarMenu.querySelector("summary")?.focus();
      }
    });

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
        const importedBoards = await JsonPorter.importBoardsFromFile(
          file,
          new Set(this.boards.keys()),
        );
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

    this.gridEl.style.gridTemplateColumns =
      `repeat(${board.columns}, minmax(0, 1fr))`;
    this.gridEl.innerHTML = visibleCells
      .map(
        (cell, idx) => `
        <button type="button" class="board-cell cat-${escapeHtml(cell.category)}" data-cell-idx="${idx}" data-cell-id="${escapeHtml(cell.id)}">
          ${cell.imageUrl ? `<img src="${escapeHtml(cell.imageUrl)}" alt="${escapeHtml(cell.label)}" />` : `<span class="cell-emoji">${escapeHtml(cell.emoji ?? "💬")}</span>`}
          <span class="cell-label">${escapeHtml(cell.label)}</span>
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
        this.schedulePendingUpdateReload();
        break;
      }
      case "BACKSPACE_WORD": {
        this.sentenceWords.pop();
        this.updateSentenceBar();
        this.speech.speak("Palabra borrada", true);
        this.schedulePendingUpdateReload();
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
    this.schedulePendingUpdateReload();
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

new CaaApplication().init().catch((error: unknown) => {
  console.error("No se pudo iniciar CAA Español.", error);

  const errorOverlay = document.getElementById("startup-error");
  const errorMessage = document.getElementById("startup-error-message");
  const reloadButton = document.getElementById("btn-reload-app");

  if (errorMessage) {
    const detail = error instanceof Error ? error.message : String(error);
    errorMessage.textContent = `Detalle: ${detail}`;
  }
  errorOverlay?.classList.remove("hidden");
  reloadButton?.addEventListener("click", () => window.location.reload());
});
