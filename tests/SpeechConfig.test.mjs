import assert from "node:assert/strict";
import test from "node:test";
import { SpeechService } from "../src/core/speech/SpeechService.ts";
import { SpeechVoiceManager } from "../src/infrastructure/SpeechVoiceManager.ts";

function installSpeechEnvironment(t, voices) {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousUtterance = Object.getOwnPropertyDescriptor(
    globalThis,
    "SpeechSynthesisUtterance",
  );
  const timers = new Map();
  let nextTimerId = 0;

  const synthesis = {
    voices,
    speaking: false,
    pending: false,
    paused: false,
    cancelled: 0,
    spoken: [],
    getVoices() {
      return this.voices;
    },
    addEventListener() {},
    speak(utterance) {
      this.spoken.push(utterance);
      this.speaking = true;
    },
    cancel() {
      this.cancelled += 1;
      this.speaking = false;
      this.pending = false;
    },
    resume() {},
  };

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      speechSynthesis: synthesis,
      setTimeout(callback) {
        const id = ++nextTimerId;
        timers.set(id, callback);
        return id;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
    },
  });
  Object.defineProperty(globalThis, "SpeechSynthesisUtterance", {
    configurable: true,
    value: class {
      constructor(text) {
        this.text = text;
      }
    },
  });

  t.after(() => {
    if (previousWindow) {
      Object.defineProperty(globalThis, "window", previousWindow);
    } else {
      delete globalThis.window;
    }
    if (previousUtterance) {
      Object.defineProperty(
        globalThis,
        "SpeechSynthesisUtterance",
        previousUtterance,
      );
    } else {
      delete globalThis.SpeechSynthesisUtterance;
    }
  });

  return {
    synthesis,
    flushTimers() {
      for (const [id, callback] of timers) {
        timers.delete(id);
        callback();
      }
    },
  };
}

const spanishVoices = [
  { voiceURI: "es-es", name: "Español", lang: "es-ES", localService: true },
  { voiceURI: "es-mx", name: "Español México", lang: "es-MX", localService: true },
  { voiceURI: "en-us", name: "English", lang: "en-US", localService: true },
];

test("selects the preferred Spanish voice and applies voice rate and pitch", (t) => {
  installSpeechEnvironment(t, spanishVoices);
  const manager = new SpeechVoiceManager({
    voiceUri: null,
    rate: 1.4,
    pitch: 0.8,
  });

  assert.equal(manager.getSelectedVoice().voiceURI, "es-mx");
  assert.deepEqual(manager.getConfig(), {
    voiceUri: "es-mx",
    rate: 1.4,
    pitch: 0.8,
  });
});

test("SpeechService uses the selected voice and configured settings for normal speech", (t) => {
  const { synthesis } = installSpeechEnvironment(t, spanishVoices);
  const speech = new SpeechService();
  speech.updateConfig({ voiceUri: "es-es", rate: 1.3, pitch: 1.2 });

  speech.speak("  Hola  ");
  assert.equal(speech.isBusy(), true);
  assert.equal(synthesis.spoken.length, 1);

  const utterance = synthesis.spoken[0];
  assert.equal(utterance.text, "Hola");
  assert.equal(utterance.voice.voiceURI, "es-es");
  assert.equal(utterance.lang, "es-ES");
  assert.equal(utterance.rate, 1.3);
  assert.equal(utterance.pitch, 1.2);

  synthesis.speaking = false;
  utterance.onend();
  assert.equal(speech.isBusy(), false);
});

test("replaces an active utterance synchronously", (t) => {
  const { synthesis } = installSpeechEnvironment(t, spanishVoices);
  const speech = new SpeechService();

  speech.speak("Primera frase");
  speech.speak("Segunda frase");

  assert.equal(synthesis.spoken.length, 2);
  assert.equal(synthesis.spoken[1].text, "Segunda frase");
  assert.equal(synthesis.cancelled, 1);
});
