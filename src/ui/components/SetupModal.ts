import { InputConfig } from "../../core/models/InputConfig.ts";

export class SetupModal {
  private container: HTMLElement;
  private config: InputConfig;
  private onConfirm: (updatedConfig: InputConfig) => void;

  constructor(
    container: HTMLElement,
    initialConfig: InputConfig,
    onConfirm: (updatedConfig: InputConfig) => void,
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.onConfirm = onConfirm;
    this.render();
  }

  public show(currentConfig: InputConfig): void {
    this.config = { ...currentConfig };
    this.syncControls();
    this.container.classList.remove("hidden");
  }

  public hide(): void {
    this.container.classList.add("hidden");
  }

  private render(): void {
    const isOneSwitch = this.config.mode === "ONE_SWITCH_AUTO";

    this.container.innerHTML = `
      <div class="modal-card setup-card">
        <h2>Configuración de Acceso (TRRS Trinkey)</h2>
        <p class="subtitle">Selecciona el modo de uso según el número de botones conectados:</p>

        <div class="switch-mode-grid">
          <button type="button" class="mode-option ${!isOneSwitch ? "selected" : ""}" data-mode="TWO_SWITCH_STEP">
            <span class="mode-icon">🔘🔘</span>
            <strong>2 Switches (Manual)</strong>
            <small>Switch 1 (Espacio): Avanzar<br>Switch 2 (Enter): Seleccionar</small>
          </button>

          <button type="button" class="mode-option ${isOneSwitch ? "selected" : ""}" data-mode="ONE_SWITCH_AUTO">
            <span class="mode-icon">🔘⏱️</span>
            <strong>1 Switch (Automático)</strong>
            <small>Avanza solo por tiempo<br>Switch 1 (Espacio): Seleccionar</small>
          </button>
        </div>

        <div class="setup-controls">
          <label class="control-row ${!isOneSwitch ? "dimmed" : ""}">
            <span>Velocidad de barrido (1 switch): <strong id="speed-val">${(this.config.scanIntervalMs / 1000).toFixed(1)} s</strong></span>
            <input type="range" id="scan-speed" min="600" max="3500" step="100" value="${this.config.scanIntervalMs}" ${!isOneSwitch ? "disabled" : ""}>
          </label>

          <label class="checkbox-row">
            <input type="checkbox" id="auditory-cue" ${this.config.auditoryScanning ? "checked" : ""}>
            <span>Lectura auditiva al pasar por cada celda</span>
          </label>

          <div class="control-row">
            <label for="voice-select">Voz del sistema</label>
            <select id="voice-select" class="secondary-btn"></select>
          </div>

          <div class="control-row">
            <label for="voice-rate-range">
              Velocidad de voz: <strong id="voice-rate-value">1.0x</strong>
            </label>
            <input type="range" id="voice-rate-range" min="0.6" max="1.6" step="0.1" value="1.0" />
          </div>

          <div class="control-row">
            <button type="button" id="btn-test-voice" class="secondary-btn">Probar voz</button>
          </div>

        </div>

        <button type="button" id="confirm-setup-btn" class="primary-btn">
          Iniciar Tablero CAA
        </button>
      </div>
    `;

    this.container
      .querySelectorAll<HTMLButtonElement>(".mode-option")
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          const mode = btn.dataset.mode;
          if (mode !== "ONE_SWITCH_AUTO" && mode !== "TWO_SWITCH_STEP") return;
          this.config.mode = mode;
          this.syncControls();
        });
      });

    const speedInput =
      this.container.querySelector<HTMLInputElement>("#scan-speed");
    const speedVal = this.container.querySelector<HTMLElement>("#speed-val");
    speedInput?.addEventListener("input", () => {
      const ms = Number(speedInput.value);
      this.config.scanIntervalMs = ms;
      if (speedVal) speedVal.textContent = `${(ms / 1000).toFixed(1)} s`;
    });

    const auditoryInput =
      this.container.querySelector<HTMLInputElement>("#auditory-cue");
    auditoryInput?.addEventListener("change", () => {
      this.config.auditoryScanning = auditoryInput.checked;
    });

    this.container
      .querySelector("#confirm-setup-btn")
      ?.addEventListener("click", () => {
        this.hide();
        this.onConfirm(this.config);
      });

    this.syncControls();
  }

  private syncControls(): void {
    const isOneSwitch = this.config.mode === "ONE_SWITCH_AUTO";

    this.container
      .querySelectorAll<HTMLButtonElement>(".mode-option")
      .forEach((btn) => {
        btn.classList.toggle("selected", btn.dataset.mode === this.config.mode);
      });

    const speedInput =
      this.container.querySelector<HTMLInputElement>("#scan-speed");
    const speedVal = this.container.querySelector<HTMLElement>("#speed-val");
    if (speedInput) {
      speedInput.disabled = !isOneSwitch;
      speedInput.value = String(this.config.scanIntervalMs);
    }
    speedInput
      ?.closest(".control-row")
      ?.classList.toggle("dimmed", !isOneSwitch);
    if (speedVal) {
      speedVal.textContent = `${(this.config.scanIntervalMs / 1000).toFixed(1)} s`;
    }

    const auditoryInput =
      this.container.querySelector<HTMLInputElement>("#auditory-cue");
    if (auditoryInput) {
      auditoryInput.checked = this.config.auditoryScanning;
    }
  }
}
