import assert from "node:assert/strict";
import test from "node:test";
import { Predictor } from "../src/core/prediction/Predictor.ts";

test("persists learned words and bigrams as a stable versioned snapshot", () => {
  const predictor = new Predictor();
  predictor.learnSentence(["yo", "quiero", "agua"]);

  const snapshot = predictor.exportSnapshot();
  assert.equal(snapshot.version, 2);
  assert.deepEqual(snapshot.learnedWords, {
    yo: 2,
    quiero: 2,
    agua: 2,
  });
  assert.deepEqual(snapshot.bigrams, {
    yo: { quiero: 2 },
    quiero: { agua: 2 },
    yo_quiero: { agua: 3 },
  });

  assert.deepEqual(new Predictor(snapshot).exportSnapshot(), snapshot);
});

test("migrates legacy snapshots without duplicating seed bigrams", () => {
  const predictor = new Predictor({
    learnedWords: {},
    bigrams: { yo: { quiero: 27 } },
  });

  assert.deepEqual(predictor.exportSnapshot(), {
    version: 2,
    learnedWords: {},
    bigrams: { yo: { quiero: 2 } },
  });
  assert.equal(predictor.getSuggestions("", ["yo"])[0], "quiero");
});

test("learned words remain available to prefix predictions after restoration", () => {
  const predictor = new Predictor();
  predictor.learnSentence(["xilófono"]);

  const restored = new Predictor(predictor.exportSnapshot());
  assert.ok(restored.getSuggestions("xil", []).includes("xilófono"));
});
