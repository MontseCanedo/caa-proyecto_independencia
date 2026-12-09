import {
  DEFAULT_SPEECH_CONFIG,
  SpeechConfig,
} from "../core/models/SpeechConfig.ts";

export class SpeechVoiceManager {
  private config: SpeechConfig = { ...DEFAULT_SPEECH_CONFIG };
  private voices: SpeechSynthesisVoice[] = [];
  private onVoicesChangedCallback?: (voices: SpeechSynthesisVoice[]) => void;

  constructor(
    initialConfig?: SpeechConfig,
    onVoicesChanged?: (voices: SpeechSynthesisVoice[]) => void,
  ) {
    if (initialConfig) {
      this.config = { ...DEFAULT_SPEECH_CONFIG, ...initialConfig };
    }
    this.onVoicesChangedCallback = onVoicesChanged;
    this.initVoiceListener();
  }

  public isSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  private initVoiceListener(): void {
    if (!this.isSupported()) return;

    this.loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", () => {
      this.loadVoices();
    });
  }

  private loadVoices(): void {
    if (!this.isSupported()) return;

    const rawVoices = window.speechSynthesis.getVoices();
    if (!rawVoices.length) return;

    // Prioriza español (es-MX, es-ES, es-*) y luego ordena alfabéticamente
    this.voices = [...rawVoices].sort((a, b) => {
      const aEs = a.lang.toLowerCase().startsWith("es") ? 0 : 1;
      const bEs = b.lang.toLowerCase().startsWith("es") ? 0 : 1;
      if (aEs !== bEs) return aEs - bEs;
      return a.name.localeCompare(b.name, "es");
    });

    if (!this.config.voiceUri) {
      const preferredSpanish =
        this.voices.find((v) => v.lang.toLowerCase() === "es-mx") ??
        this.voices.find((v) => v.lang.toLowerCase().startsWith("es")) ??
        this.voices[0];

      if (preferredSpanish) {
        this.config.voiceUri = preferredSpanish.voiceURI;
      }
    }

    this.onVoicesChangedCallback?.(this.voices);
  }

  public getVoices(): SpeechSynthesisVoice[] {
    if (!this.voices.length && this.isSupported()) {
      this.loadVoices();
    }
    return this.voices;
  }

  public getSelectedVoice(): SpeechSynthesisVoice | null {
    const list = this.getVoices();
    if (!list.length) return null;

    if (this.config.voiceUri) {
      const exact = list.find((v) => v.voiceURI === this.config.voiceUri);
      if (exact) return exact;
    }

    return list.find((v) => v.lang.toLowerCase().startsWith("es")) ?? list[0];
  }

  public getConfig(): SpeechConfig {
    return { ...this.config };
  }

  public updateConfig(partial: Partial<SpeechConfig>): SpeechConfig {
    this.config = {
      ...this.config,
      ...partial,
    };
    return this.getConfig();
  }

  public speak(text: string, interrupt = true): void {
    const cleanText = text.trim();
    if (!cleanText || !this.isSupported()) return;

    if (interrupt) {
      window.speechSynthesis.cancel();
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    const voice = this.getSelectedVoice();

    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = "es-MX";
    }

    utterance.rate = Math.min(2, Math.max(0.5, this.config.rate));
    utterance.pitch = Math.min(2, Math.max(0.5, this.config.pitch));

    window.speechSynthesis.speak(utterance);
  }

  public stop(): void {
    if (!this.isSupported()) return;
    window.speechSynthesis.cancel();
  }
}
