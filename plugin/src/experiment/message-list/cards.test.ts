import assert from "node:assert/strict";
import { test } from "node:test";
import { initials, splitSender } from "./cards";

test("initials from display names and addresses", () => {
  assert.equal(initials("Anna Becker"), "AB");
  assert.equal(initials("Travel Team <service@travel.example.com>"), "TT");
  assert.equal(initials('"Mia Hoffmann"'), "MH");
  assert.equal(initials("lukas.wagner@example.net"), "LN");
  assert.equal(initials("Sophie"), "S");
  assert.equal(initials(""), "?");
});

test("sender split into name and address", () => {
  assert.deepEqual(splitSender("Amazon.de <shipment-tracking@amazon.de>"), { name: "Amazon.de", email: "shipment-tracking@amazon.de" });
  assert.deepEqual(splitSender('"Anna Becker" <anna@example.org>'), { name: "Anna Becker", email: "anna@example.org" });
  assert.deepEqual(splitSender("Anna Becker"), { name: "Anna Becker", email: "" });
  assert.deepEqual(splitSender("lukas@example.net"), { name: "lukas@example.net", email: "" });
  assert.deepEqual(splitSender("<only@example.net>"), { name: "<only@example.net>", email: "only@example.net" });
});
