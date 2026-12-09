import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_INPUT_CONFIG } from "../src/core/models/InputConfig.ts";
import { ScannerEngine } from "../src/core/scanning/ScannerEngine.ts";

test("sets the requested focus after filtering disabled items", () => {
  const scanner = new ScannerEngine(DEFAULT_INPUT_CONFIG);
  const focused = [];
  scanner.on("FOCUS_CHANGED", (index, item) => focused.push({ index, item }));

  scanner.setItems(
    [
      { id: "first", label: "Primero" },
      { id: "disabled", label: "Oculto", disabled: true },
      { id: "last", label: "Último" },
    ],
    true,
    1,
  );

  assert.equal(scanner.getCurrentIndex(), 1);
  assert.deepEqual(focused.at(-1), {
    index: 1,
    item: { id: "last", label: "Último" },
  });
});

test("normalizes focus indexes outside the current item range", () => {
  const scanner = new ScannerEngine(DEFAULT_INPUT_CONFIG);
  scanner.setItems(
    [
      { id: "first", label: "Primero" },
      { id: "last", label: "Último" },
    ],
    true,
    -1,
  );

  assert.equal(scanner.getCurrentIndex(), 1);
});
