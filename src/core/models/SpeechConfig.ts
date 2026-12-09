export interface SpeechConfig {
  voiceUri: string | null;
  rate: number;
  pitch: number;
}

export const DEFAULT_SPEECH_CONFIG: SpeechConfig = {
  voiceUri: null,
  rate: 1,
  pitch: 1,
};
