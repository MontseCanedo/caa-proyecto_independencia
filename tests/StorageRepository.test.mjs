import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import { DEFAULT_INPUT_CONFIG } from "../src/core/models/InputConfig.ts";
import { StorageRepository } from "../src/infrastructure/StorageRepository.ts";

test("fills missing switch keys from defaults when restoring partial settings", async () => {
  const storage = new StorageRepository();
  await storage.saveInputConfig({
    ...DEFAULT_INPUT_CONFIG,
    keyMapping: { primaryKey: "Space" },
  });

  const restored = await storage.getInputConfig();
  assert.deepEqual(restored.keyMapping, {
    primaryKey: "Space",
    secondaryKey: DEFAULT_INPUT_CONFIG.keyMapping.secondaryKey,
  });
});

test("persists speech preferences in IndexedDB", async () => {
  const storage = new StorageRepository();
  const config = { voiceUri: "es-mx", rate: 1.2, pitch: 0.9 };

  await storage.saveSpeechConfig(config);

  assert.deepEqual(await storage.getSpeechConfig(), config);
});
