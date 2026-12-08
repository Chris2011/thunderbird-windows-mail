import { test } from "node:test";
import assert from "node:assert/strict";
import { matches } from "./quick-search";

test("matches ignores case and accents", () => {
  assert.ok(matches("Jürgen Müller", "muller"));
  assert.ok(matches("anna.becker@example.org", " BECKER "));
  assert.ok(!matches("Anna Becker", "lukas"));
  assert.ok(!matches(null, "a"));
});
