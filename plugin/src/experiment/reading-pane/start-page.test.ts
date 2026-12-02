import assert from "node:assert/strict";
import { test } from "node:test";
import { isWebUrl, siteLabel } from "./start-page";

test("site labels from URLs", () => {
  assert.equal(siteLabel("https://www.heise.de/"), "heise.de");
  assert.equal(siteLabel("https://www.heise.de/developer/"), "Developer");
  assert.equal(siteLabel("https://example.org/news/tech-news.html"), "Tech news");
  assert.equal(siteLabel("https://golem.de"), "golem.de");
});

test("only web URLs are accepted", () => {
  assert.ok(isWebUrl("https://www.heise.de/"));
  assert.ok(isWebUrl("http://example.org"));
  assert.ok(!isWebUrl("javascript:alert(1)"));
  assert.ok(!isWebUrl("file:///C:/x"));
  assert.ok(!isWebUrl("heise.de"));
  assert.ok(!isWebUrl(42));
});
