// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

test("bundled parser, layout and icon bytes retain pinned integrity and notices", async () => {
  const vendor = new URL("../assets/vendor/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", vendor), "utf-8"));

  await Promise.all(
    Object.entries(manifest.files).map(async ([file, sha]) => {
      assert.equal(
        createHash("sha256")
          .update(await readFile(new URL(file, vendor)))
          .digest("hex"),
        sha,
      );
    }),
  );

  assert.ok(manifest.dependencies.every((d) => d.name && d.version && d.integrity && d.license));
  const notices = await readFile(new URL("NOTICE.txt", vendor), "utf-8");

  for (const name of ["beautiful-mermaid", "elkjs", "@lucide/icons", "remark-directive"]) {
    assert.ok(notices.includes(name));
  }
});
