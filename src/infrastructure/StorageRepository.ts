import { Board } from "../core/models/Board.ts";
import {
  DEFAULT_INPUT_CONFIG,
  InputConfig,
} from "../core/models/InputConfig.ts";
import { PredictionSnapshot } from "../core/prediction/Predictor.ts";
import { DEFAULT_THEME, ThemeId } from "../core/models/ThemeConfig.ts";
import {
  DEFAULT_SPEECH_CONFIG,
  SpeechConfig,
} from "../core/models/SpeechConfig.ts";

const DB_NAME = "caa_es_db";
const DB_VERSION = 1;

const STORE_CONFIG = "config";
const STORE_BOARDS = "boards";
const STORE_PREDICTION = "prediction";

export function createDefaultBoards(): Board[] {
  return [
    {
      id: "home",
      title: "Inicio",
      columns: 4,
      rows: 3,
      cells: [
        {
          id: "c-speak",
          label: "HABLAR FRASE",
          emoji: "🗣️",
          actionType: "SPEAK_SENTENCE",
          category: "action",
        },
        {
          id: "c-clear",
          label: "BORRAR FRASE",
          emoji: "🗑️",
          actionType: "CLEAR_SENTENCE",
          category: "action",
        },
        {
          id: "c-backspace",
          label: "BORRAR PALABRA",
          emoji: "⌫",
          actionType: "BACKSPACE_WORD",
          category: "action",
        },
        {
          id: "c-keyboard",
          label: "TECLADO",
          emoji: "⌨️",
          actionType: "OPEN_KEYBOARD",
          category: "action",
        },
        {
          id: "c-yo",
          label: "YO",
          spokenText: "yo",
          emoji: "🙋",
          actionType: "APPEND_TEXT",
          category: "pronoun",
        },
        {
          id: "c-quiero",
          label: "QUIERO",
          spokenText: "quiero",
          emoji: "✨",
          actionType: "APPEND_TEXT",
          category: "verb",
        },
        {
          id: "c-necesito",
          label: "NECESITO",
          spokenText: "necesito",
          emoji: "❗",
          actionType: "APPEND_TEXT",
          category: "verb",
        },
        {
          id: "c-estoy",
          label: "ESTOY",
          spokenText: "estoy",
          emoji: "👤",
          actionType: "APPEND_TEXT",
          category: "verb",
        },
        {
          id: "c-si",
          label: "SÍ",
          spokenText: "sí",
          emoji: "✅",
          actionType: "SPEAK_IMMEDIATE",
          category: "social",
        },
        {
          id: "c-no",
          label: "NO",
          spokenText: "no",
          emoji: "❌",
          actionType: "SPEAK_IMMEDIATE",
          category: "social",
        },
        {
          id: "c-comida",
          label: "COMIDA Y BEBIDA",
          emoji: "🍽️",
          actionType: "NAVIGATE_BOARD",
          targetBoardId: "food_drink",
          category: "noun",
        },
        {
          id: "c-ayuda",
          label: "AYUDA",
          spokenText: "Necesito ayuda por favor",
          emoji: "🆘",
          actionType: "SPEAK_IMMEDIATE",
          category: "social",
        },
      ],
    },
    {
      id: "food_drink",
      title: "Comida y Bebida",
      parentBoardId: "home",
      columns: 4,
      rows: 2,
      cells: [
        {
          id: "fd-back",
          label: "VOLVER",
          emoji: "⬅️",
          actionType: "NAVIGATE_BOARD",
          targetBoardId: "home",
          category: "action",
        },
        {
          id: "fd-agua",
          label: "AGUA",
          spokenText: "agua",
          emoji: "💧",
          actionType: "APPEND_TEXT",
          category: "noun",
        },
        {
          id: "fd-comer",
          label: "COMER",
          spokenText: "comer",
          emoji: "🥄",
          actionType: "APPEND_TEXT",
          category: "verb",
        },
        {
          id: "fd-fruta",
          label: "FRUTA",
          spokenText: "fruta",
          emoji: "🍎",
          actionType: "APPEND_TEXT",
          category: "noun",
        },
        {
          id: "fd-sopa",
          label: "SOPA",
          spokenText: "sopa",
          emoji: "🥣",
          actionType: "APPEND_TEXT",
          category: "noun",
        },
        {
          id: "fd-pan",
          label: "PAN",
          spokenText: "pan",
          emoji: "🍞",
          actionType: "APPEND_TEXT",
          category: "noun",
        },
        {
          id: "fd-cafe",
          label: "CAFÉ",
          spokenText: "café",
          emoji: "☕",
          actionType: "APPEND_TEXT",
          category: "noun",
        },
        {
          id: "fd-speak",
          label: "HABLAR FRASE",
          emoji: "🗣️",
          actionType: "SPEAK_SENTENCE",
          category: "action",
        },
      ],
    },
  ];
}

export class StorageRepository {
  private dbPromise: Promise<IDBDatabase> | null = null;

  public async getTheme(): Promise<ThemeId> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONFIG, "readonly");
      const req = tx.objectStore(STORE_CONFIG).get("active_theme");
      req.onsuccess = () => {
        const value = req.result?.value as ThemeId | undefined;
        resolve(value === "night" || value === "day" ? value : DEFAULT_THEME);
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async saveTheme(theme: ThemeId): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONFIG, "readwrite");
      tx.objectStore(STORE_CONFIG).put({ id: "active_theme", value: theme });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getSpeechConfig(): Promise<SpeechConfig> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONFIG, "readonly");
      const req = tx.objectStore(STORE_CONFIG).get("speech_config");
      req.onsuccess = () => {
        const saved = req.result?.value as Partial<SpeechConfig> | undefined;
        resolve({
          voiceUri:
            typeof saved?.voiceUri === "string"
              ? saved.voiceUri
              : DEFAULT_SPEECH_CONFIG.voiceUri,
          rate:
            typeof saved?.rate === "number" && saved.rate > 0
              ? saved.rate
              : DEFAULT_SPEECH_CONFIG.rate,
          pitch:
            typeof saved?.pitch === "number" && saved.pitch > 0
              ? saved.pitch
              : DEFAULT_SPEECH_CONFIG.pitch,
        });
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async saveSpeechConfig(config: SpeechConfig): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONFIG, "readwrite");
      tx.objectStore(STORE_CONFIG).put({ id: "speech_config", value: config });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_CONFIG)) {
          db.createObjectStore(STORE_CONFIG, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_BOARDS)) {
          db.createObjectStore(STORE_BOARDS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_PREDICTION)) {
          db.createObjectStore(STORE_PREDICTION, { keyPath: "id" });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    return this.dbPromise;
  }

  public async getInputConfig(): Promise<InputConfig> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONFIG, "readonly");
      const req = tx.objectStore(STORE_CONFIG).get("input_config");
      req.onsuccess = () => {
        const saved = req.result?.value as Partial<InputConfig> | undefined;
        const savedKeyMapping = saved?.keyMapping;
        resolve(
          {
            ...DEFAULT_INPUT_CONFIG,
            ...saved,
            keyMapping: {
              primaryKey:
                typeof savedKeyMapping?.primaryKey === "string" &&
                savedKeyMapping.primaryKey.trim()
                  ? savedKeyMapping.primaryKey
                  : DEFAULT_INPUT_CONFIG.keyMapping.primaryKey,
              secondaryKey:
                typeof savedKeyMapping?.secondaryKey === "string" &&
                savedKeyMapping.secondaryKey.trim()
                  ? savedKeyMapping.secondaryKey
                  : DEFAULT_INPUT_CONFIG.keyMapping.secondaryKey,
            },
          },
        );
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async saveInputConfig(config: InputConfig): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONFIG, "readwrite");
      tx.objectStore(STORE_CONFIG).put({ id: "input_config", value: config });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getAllBoards(): Promise<Board[]> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BOARDS, "readwrite");
      const store = tx.objectStore(STORE_BOARDS);
      const req = store.getAll();

      req.onsuccess = () => {
        const boards = req.result as Board[];
        if (!boards || boards.length === 0) {
          const defaults = createDefaultBoards();
          defaults.forEach((b) => store.put(b));
          resolve(defaults);
        } else {
          resolve(boards);
        }
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async saveBoard(board: Board): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BOARDS, "readwrite");
      tx.objectStore(STORE_BOARDS).put(board);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async deleteBoard(boardId: string): Promise<void> {
    if (boardId === "home") return; // Protege el tablero principal
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BOARDS, "readwrite");
      tx.objectStore(STORE_BOARDS).delete(boardId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getPredictionSnapshot(): Promise<
    PredictionSnapshot | undefined
  > {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PREDICTION, "readonly");
      const req = tx.objectStore(STORE_PREDICTION).get("snapshot");
      req.onsuccess = () => resolve(req.result?.value);
      req.onerror = () => reject(req.error);
    });
  }

  public async savePredictionSnapshot(
    snapshot: PredictionSnapshot,
  ): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PREDICTION, "readwrite");
      tx.objectStore(STORE_PREDICTION).put({ id: "snapshot", value: snapshot });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
