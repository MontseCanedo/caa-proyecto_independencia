export type SwitchMode = "ONE_SWITCH_AUTO" | "TWO_SWITCH_STEP";

export type ScanStrategyType = "LINEAR" | "ROW_COLUMN";

export interface SwitchKeyMapping {
  /** Tecla enviada por Switch 1 (en 1-switch: seleccionar; en 2-switches: avanzar) */
  primaryKey: string;
  /** Tecla enviada por Switch 2 (en 2-switches: seleccionar) */
  secondaryKey: string;
}

export interface InputConfig {
  mode: SwitchMode;
  strategy: ScanStrategyType;
  /** Intervalo en milisegundos para barrido automático (modo 1 switch) */
  scanIntervalMs: number;
  /** Pausa extra al iniciar un ciclo o cambiar de fila en ms */
  cycleDelayMs: number;
  /** Evita disparos accidentales por rebote mecánico en ms */
  debounceMs: number;
  /** Lectura auditiva de cada elemento al iluminarse */
  auditoryScanning: boolean;
  keyMapping: SwitchKeyMapping;
}

export const DEFAULT_INPUT_CONFIG: InputConfig = {
  mode: "TWO_SWITCH_STEP",
  strategy: "LINEAR",
  scanIntervalMs: 1300,
  cycleDelayMs: 400,
  debounceMs: 180,
  auditoryScanning: false,
  keyMapping: {
    primaryKey: "Space",
    secondaryKey: "Enter",
  },
};
