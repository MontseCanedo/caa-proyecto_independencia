import { InputConfig } from "../models/InputConfig.ts";

export interface ScannableItem {
  id: string;
  label: string;
  disabled?: boolean;
}

export type ScannerEventType =
  | "FOCUS_CHANGED"
  | "ITEM_SELECTED"
  | "STATE_CHANGED";

export interface ScannerEvents {
  FOCUS_CHANGED: (index: number, item: ScannableItem | null) => void;
  ITEM_SELECTED: (index: number, item: ScannableItem) => void;
  STATE_CHANGED: (isRunning: boolean) => void;
}

export class ScannerEngine {
  private config: InputConfig;
  private items: ScannableItem[] = [];
  private currentIndex = 0;
  private timerId: number | null = null;
  private isRunning = false;
  private listeners: { [K in ScannerEventType]: Set<ScannerEvents[K]> } = {
    FOCUS_CHANGED: new Set(),
    ITEM_SELECTED: new Set(),
    STATE_CHANGED: new Set(),
  };

  constructor(config: InputConfig) {
    this.config = config;
  }

  public on<K extends ScannerEventType>(
    event: K,
    callback: ScannerEvents[K],
  ): () => void {
    this.listeners[event].add(callback);
    return () => this.listeners[event].delete(callback);
  }

  private emit<K extends ScannerEventType>(
    event: K,
    ...args: Parameters<ScannerEvents[K]>
  ): void {
    this.listeners[event].forEach((cb) => {
      (cb as (...a: unknown[]) => void)(...args);
    });
  }

  public updateConfig(newConfig: InputConfig): void {
    const wasRunning = this.isRunning;
    this.stop();
    this.config = newConfig;
    if (wasRunning) {
      this.start();
    }
  }

  public setItems(
    items: ScannableItem[],
    resetIndex = true,
    focusIndex?: number,
  ): void {
    this.items = items.filter((item) => !item.disabled);
    if (focusIndex !== undefined && this.items.length > 0) {
      this.currentIndex =
        ((focusIndex % this.items.length) + this.items.length) %
        this.items.length;
    } else if (resetIndex || this.currentIndex >= this.items.length) {
      this.currentIndex = 0;
    }
    this.emitFocus();
    if (this.config.mode === "ONE_SWITCH_AUTO" && this.isRunning) {
      this.restartAutoTimer();
    }
  }

  public start(): void {
    if (this.items.length === 0) return;
    this.isRunning = true;
    this.emit("STATE_CHANGED", true);
    this.emitFocus();

    if (this.config.mode === "ONE_SWITCH_AUTO") {
      this.restartAutoTimer();
    }
  }

  public stop(): void {
    this.clearTimer();
    if (this.isRunning) {
      this.isRunning = false;
      this.emit("STATE_CHANGED", false);
    }
  }

  public getCurrentIndex(): number {
    return this.currentIndex;
  }

  public setFocusIndex(index: number): void {
    if (this.items.length === 0) return;
    this.currentIndex =
      ((index % this.items.length) + this.items.length) % this.items.length;
    this.emitFocus();
  }

  /** Avanza un paso (usado por Switch 1 en modo 2 switches o por el timer en modo 1 switch) */
  public stepNext(): void {
    if (this.items.length === 0) return;
    if (!this.isRunning) {
      this.start();
      return;
    }
    this.currentIndex = (this.currentIndex + 1) % this.items.length;
    this.emitFocus();
  }

  /** Selecciona el elemento enfocado actualmente */
  public selectCurrent(): void {
    if (this.items.length === 0) return;
    const item = this.items[this.currentIndex];
    if (!item) return;

    this.emit("ITEM_SELECTED", this.currentIndex, item);

    // En modo 1 switch, reiniciamos el ciclo tras una selección
    if (this.config.mode === "ONE_SWITCH_AUTO" && this.isRunning) {
      this.restartAutoTimer();
    }
  }

  /** Entrada unificada para Switch 1 según el modo activo */
  public handlePrimarySwitch(): void {
    if (!this.isRunning) {
      this.start();
      return;
    }

    if (this.config.mode === "ONE_SWITCH_AUTO") {
      this.selectCurrent();
    } else {
      this.stepNext();
    }
  }

  /** Entrada para Switch 2 (en modo 2 switches selecciona; en 1 switch también puede seleccionar) */
  public handleSecondarySwitch(): void {
    if (!this.isRunning) {
      this.start();
      return;
    }
    this.selectCurrent();
  }

  private restartAutoTimer(): void {
    this.clearTimer();
    if (
      this.config.mode !== "ONE_SWITCH_AUTO" ||
      !this.isRunning ||
      this.items.length === 0
    ) {
      return;
    }

    this.timerId = window.setInterval(() => {
      this.stepNext();
    }, this.config.scanIntervalMs);
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private emitFocus(): void {
    const item = this.items[this.currentIndex] ?? null;
    this.emit("FOCUS_CHANGED", this.currentIndex, item);
  }
}
