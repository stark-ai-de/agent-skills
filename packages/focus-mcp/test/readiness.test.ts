import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

test("readiness rejects corrupt provenance instead of reporting an incomplete healthy build", () => {
  const http = new URL("../dist/http.js", import.meta.url);
  const provenance = new URL("../dist/provenance.json", import.meta.url);

  const program = `import assert from "node:assert/strict";
    import fs from "node:fs/promises";
    import { syncBuiltinESMExports } from "node:module";
    const readFile = fs.readFile;
    const valid = await readFile(new URL(${JSON.stringify(provenance.href)}), "utf-8");
    let payload = valid;
    fs.readFile = async (url, ...args) => String(url).endsWith("/provenance.json")
      ? payload : await readFile(url, ...args);
    syncBuiltinESMExports();
    const { readiness } = await import(${JSON.stringify(http.href)});
    for (const invalid of ["{", "null", "{}", '{"ui":{"uri":42}}']) {
      payload = invalid;
      await assert.rejects(readiness());
    }
    payload = valid;
    assert.equal((await readiness()).ready, true);
    process.exit(0);`;

  assert.equal(
    execFileSync(process.execPath, ["--input-type=module", "--eval", program], {
      encoding: "utf-8",
      timeout: 10_000,
    }),
    "",
  );
});
