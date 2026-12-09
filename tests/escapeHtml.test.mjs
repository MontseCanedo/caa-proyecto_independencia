import assert from "node:assert/strict";
import test from "node:test";
import { escapeHtml } from "../src/ui/escapeHtml.ts";

test("escapes HTML text and attribute delimiters", () => {
  assert.equal(
    escapeHtml(`<img src="x" onerror='alert(1)'>&`),
    "&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt;&amp;",
  );
});
