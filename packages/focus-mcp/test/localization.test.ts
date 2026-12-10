import assert from "node:assert/strict";
import test from "node:test";
import { localized } from "../src/reader/localization.ts";

test("localization returns only owned labels for runtime dataset keys", () => {
  assert.equal(localized("copyFormatted"), "Copy formatted Markdown");

  for (const key of [undefined, "", "unknown", "constructor", "toString", "__proto__"]) {
    assert.equal(localized(key), "Invalid Reader data");
  }
});
