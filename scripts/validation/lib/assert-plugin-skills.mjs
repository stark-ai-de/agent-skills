import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { unzipSync } from "fflate";
import { walkFiles } from "../../lib/source-walk.mjs";

// Walk the public sources independently of the packagers' file selection.
export const assertPluginSkills = (bytes, sources) => {
  const files = unzipSync(bytes);
  const expected = new Map();

  for (const source of sources) {
    const directory = path.resolve(import.meta.dirname, "../../..", source);

    for (const file of walkFiles(directory, undefined, {
      onSymlink: (link) => assert.fail(link),
    })) {
      const relative = path.relative(directory, file).split(path.sep).join("/");

      expected.set(`skills/${path.basename(source)}/${relative}`, file);
    }
  }

  const actual = Object.keys(files).filter((name) => name.startsWith("skills/"));

  assert.deepEqual(actual.toSorted(), [...expected.keys()].toSorted());

  for (const [name, file] of expected) {
    assert.deepEqual(Buffer.from(files[name]), readFileSync(file), name);
  }
};
