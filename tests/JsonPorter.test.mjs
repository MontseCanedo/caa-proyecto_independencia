import assert from "node:assert/strict";
import test from "node:test";
import { JsonPorter } from "../src/infrastructure/JsonPorter.ts";

function jsonFile(value) {
  return { text: async () => JSON.stringify(value) };
}

const board = (id, cells = []) => ({
  id,
  title: id,
  columns: 2,
  rows: 1,
  cells,
});

const navigationCell = (targetBoardId) => ({
  id: "navigation",
  label: "Ir",
  actionType: "NAVIGATE_BOARD",
  targetBoardId,
  category: "action",
});

test("imports an envelope and validates navigation across imported boards", async () => {
  const boards = [board("home", [navigationCell("food")]), board("food")];
  const imported = await JsonPorter.importBoardsFromFile(
    jsonFile({ app: "caa-es-pwa", boards }),
  );

  assert.deepEqual(imported, boards);
});

test("accepts navigation to an existing board", async () => {
  const imported = await JsonPorter.importBoardsFromFile(
    jsonFile([board("custom", [navigationCell("existing")])]),
    new Set(["existing"]),
  );

  assert.equal(imported[0].cells[0].targetBoardId, "existing");
});

test("rejects unresolved navigation, unknown actions, and duplicate identifiers", async (t) => {
  await t.test("unresolved destination", async () => {
    await assert.rejects(
      JsonPorter.importBoardsFromFile(
        jsonFile([board("home", [navigationCell("missing")])]),
      ),
      /tablero que no existe/,
    );
  });

  await t.test("unknown action", async () => {
    await assert.rejects(
      JsonPorter.importBoardsFromFile(
        jsonFile([
          board("home", [
            { id: "bad", label: "Inválida", actionType: "UNKNOWN", category: "action" },
          ]),
        ]),
      ),
      /actionType/,
    );
  });

  await t.test("duplicate board ID", async () => {
    await assert.rejects(
      JsonPorter.importBoardsFromFile(jsonFile([board("same"), board("same")])),
      /identificadores de tablero deben ser únicos/,
    );
  });
});
