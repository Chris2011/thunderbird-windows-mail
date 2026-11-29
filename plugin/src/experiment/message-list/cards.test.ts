import assert from "node:assert/strict";
import { test } from "node:test";
import { initials } from "./cards";

test("initials from display names and addresses", () => {
  assert.equal(initials("Anna Becker"), "AB");
  assert.equal(initials("Travel Team <service@travel.example.com>"), "TT");
  assert.equal(initials('"Mia Hoffmann"'), "MH");
  assert.equal(initials("lukas.wagner@example.net"), "LN");
  assert.equal(initials("Sophie"), "S");
  assert.equal(initials(""), "?");
});
