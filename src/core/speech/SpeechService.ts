import { DEFAULT_SPEECH_CONFIG, SpeechConfig } from "../models/SpeechConfig.ts";

export class SpeechService {
  private preferredVoice: SpeechSynthesisVoice | null = null;
  private config: SpeechConfig = { ...DEFAULT_SPEECH_CONFIG };
  private lang = "es-MX";
  private unlocked = false;
  private isSpeakingSentence = false;
  private speakTimerId: number | null = null;

  constructor(lang = "es-MX") {
    this.lang = lang;
    if ("speechSynthesis" in window) {
      this.loadVoices();
      window.speechSynthesis.onvoiceschanged = () => this.loadVoices();
    }
  }

  private loadVoices(): void {
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;

    this.preferredVoice =
      voices.find((v) => v.voiceURI === this.config.voiceUri) ??
      voices.find((v) => v.lang === this.lang && v.localService) ??
      voices.find((v) => v.lang.startsWith("es") && v.localService) ??
      voices.find((v) => v.lang.startsWith("es")) ??
      null;
  }

  public updateConfig(config: SpeechConfig): void {
    this.config = { ...config };
    if ("speechSynthesis" in window) {
      this.loadVoices();
    }
  }

  public isBusy(): boolean {
    if (this.speakTimerId !== null) return true;
    if (!("speechSynthesis" in window)) return false;

    const synthesis = window.speechSynthesis;
    return synthesis.speaking || synthesis.pending || synthesis.paused;
  }

  public unlock(): void {
    if (this.unlocked || !("speechSynthesis" in window)) return;
    const silent = new SpeechSynthesisUtterance(" ");
    silent.volume = 0;
    window.speechSynthesis.speak(silent);
    this.unlocked = true;
  }

  public speak(text: string, isAuditoryCue = false): void {
    const clean = text.trim();
    if (!clean || !("speechSynthesis" in window)) return;

    // Si está hablando una frase completa, no la cortes por un aviso auditivo de barrido
    if (
      isAuditoryCue &&
      this.isSpeakingSentence &&
      window.speechSynthesis.speaking
    ) {
      return;
    }

    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    if (this.speakTimerId !== null) {
      window.clearTimeout(this.speakTimerId);
      this.speakTimerId = null;
    }

    const shouldCancel =
      window.speechSynthesis.speaking || window.speechSynthesis.pending;
    if (shouldCancel) {
      window.speechSynthesis.cancel();
    }

    const utterance = new SpeechSynthesisUtterance(clean);

    if (!this.preferredVoice) {
      this.loadVoices();
    }
    if (this.preferredVoice) {
      utterance.voice = this.preferredVoice;
    }
    utterance.lang = this.preferredVoice?.lang ?? this.lang;

    utterance.rate = isAuditoryCue
      ? 1.25
      : Math.min(2, Math.max(0.5, this.config.rate));
    utterance.pitch = Math.min(2, Math.max(0.5, this.config.pitch));
    utterance.volume = isAuditoryCue ? 0.65 : 1.0;

    if (!isAuditoryCue) {
      this.isSpeakingSentence = true;
    }

    utterance.onend = () => {
      if (!isAuditoryCue) {
        this.isSpeakingSentence = false;
      }
    };

    utterance.onerror = (event) => {
      if (!isAuditoryCue) {
        this.isSpeakingSentence = false;
      }
      // 'canceled' e 'interrupted' ocurren al cortar una locución previa; no son fallos críticos
      if (event.error !== "canceled" && event.error !== "interrupted") {
        console.warn("Error en SpeechSynthesis:", event.error);
      }
    };

    const delay = shouldCancel ? 40 : 0;
    this.speakTimerId = window.setTimeout(() => {
      this.speakTimerId = null;
      window.speechSynthesis.speak(utterance);
    }, delay);
  }
}
