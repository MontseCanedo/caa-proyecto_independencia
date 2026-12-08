import { InputConfig } from "../core/models/InputConfig.ts";
import { ScannerEngine } from "../core/scanning/ScannerEngine.ts";

export class HidInputAdapter {
  private engine: ScannerEngine;
  private config: InputConfig;
  private lastTriggerTime = new Map<string, number>();
  private enabled = true;

  constructor(engine: ScannerEngine, config: InputConfig) {
    this.engine = engine;
    this.config = config;
    this.bindEvents();
  }

  public updateConfig(config: InputConfig): void {
    this.config = config;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  private bindEvents(): void {
    window.addEventListener("keydown", this.handleKeyDown, { passive: false });
  }

  public destroy(): void {
    window.removeEventListener("keydown", this.handleKeyDown);
  }

  private isTypingInFormField(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName.toLowerCase();
    return tag === "input" || tag === "textarea" || target.isContentEditable;
  }

  private canTrigger(code: string): boolean {
    const now = performance.now();
    const last = this.lastTriggerTime.get(code) ?? 0;
    if (now - last < this.config.debounceMs) {
      return false;
    }
    this.lastTriggerTime.set(code, now);
    return true;
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.enabled || this.isTypingInFormField(event.target)) {
      return;
    }

    // Evita repetir eventos si el switch queda presionado
    if (event.repeat) {
      event.preventDefault();
      return;
    }

    // Dentro de handleKeyDown en src/hardware/HidInputAdapter.ts:
    const { primaryKey, secondaryKey } = this.config.keyMapping;

    if (event.code === primaryKey) {
      if (!this.canTrigger("PRIMARY")) return;
      event.preventDefault();
      this.engine.handlePrimarySwitch();
    } else if (event.code === secondaryKey) {
      if (!this.canTrigger("SECONDARY")) return;
      event.preventDefault();
      this.engine.handleSecondarySwitch();
    } else if (event.code === "Tab") {
      if (!this.canTrigger("TAB_ROW")) return;
      event.preventDefault();
      window.dispatchEvent(new CustomEvent("caa:skip-to-next-row"));
    }
  };
}
