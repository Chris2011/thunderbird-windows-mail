import { test } from "node:test";
import assert from "node:assert/strict";
import { hintFor, hintForKey, statusKey } from "./hints";

const templates = [
  { key: "imapServerAlert", text: "%S" },
  { key: "imapNetTimeoutError", text: "Connection to server %S timed out." },
  { key: "pop3PasswordFailed", text: "Sending of password for user %1$S did not succeed." },
];

test("hintFor recognises Thunderbird's messages by their template", () => {
  assert.equal(hintFor("Connection to server imap.example.org timed out.", templates), "fetchHintNetwork");
  assert.equal(hintFor("Sending of password for user max did not succeed.", templates), "fetchHintPassword");
  assert.equal(hintFor("Connection to server imap.example.org timed outX", templates), undefined);
});

test("every known status leads to a fix", () => {
  for (const status of [0x804b001e, 0x804b000d, 0x804b000e, 0x804b0014, 0x804b0047]) assert.ok(hintForKey(statusKey(status)!));
  assert.equal(statusKey(0x80004005), undefined);
});
