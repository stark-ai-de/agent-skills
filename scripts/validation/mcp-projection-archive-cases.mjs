import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { unzipSync } from "fflate";
import { createDirectoryArchive } from "../lib/projection-archives.mjs";
import { enumerateTree } from "../lib/projection-tree.mjs";
import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";
import { validateClaudeArchive, withClaudeStage } from "../lib/claude-projection.mjs";

const zipModes = function zipModes(bytes) {
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06_05_4b_50);
  const count = bytes.readUInt16LE(end + 10);
  let offset = bytes.readUInt32LE(end + 16);
  const modes = new Map();

  for (let index = 0; index < count; index += 1) {
    assert.equal(bytes.readUInt32LE(offset), 0x02_01_4b_50);
    const length = bytes.readUInt16LE(offset + 28);
    const name = bytes.subarray(offset + 46, offset + 46 + length).toString();
    modes.set(name, bytes.readUInt16LE(offset + 40) % 512);
    offset += 46 + length + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
  }

  return modes;
};

const checkArchiveMutations = (root, archive, originalZip, modes) => {
  const files = unzipSync(originalZip);

  const entries = Object.entries(files).map(([name, data]) => ({
    path: name,
    data,
    mode: modes.get(name),
  }));

  for (const mutated of [
    entries.filter((entry) => entry.path !== "LICENSE"),
    [...entries, { path: "extra.txt", data: Buffer.from("extra"), mode: 0o644 }],
    entries.map((entry) =>
      entry.path === "LICENSE" ? { ...entry, data: Buffer.from("tampered") } : entry,
    ),
    entries.map((entry) => ({ ...entry, mode: 0o644 })),
  ]) {
    fs.writeFileSync(archive, encodeZipStoreV1(mutated));
    assert.ok(
      validateClaudeArchive({ root, archive }).errors.length,
      "archive changes must fail offline validation",
    );
  }

  fs.writeFileSync(archive, originalZip);
  assert.deepEqual(validateClaudeArchive({ root, archive }).errors, []);
};

export const checkClaudeArchive = (root, temporary) => {
  const archive = path.join(temporary, "claude.zip");
  withClaudeStage(root, ({ stage }) => {
    createDirectoryArchive({ sourceRoot: stage, output: archive });
    const originalZip = fs.readFileSync(archive);
    const modes = zipModes(originalZip);

    const executables = [
      "probe-drawio-toolset.mjs",
      "render-drawio.mjs",
      "search-shapes.mjs",
      "validate_drawio.py",
    ].map((name) => `skills/drawio-diagrams/scripts/${name}`);

    for (const executable of executables) {
      assert.equal(modes.get(executable), 0o755, executable);
    }

    for (const [name, mode] of modes) {
      assert.equal(mode, executables.includes(name) ? 0o755 : 0o644, name);
    }

    for (const file of enumerateTree(stage)) {
      fs.chmodSync(file.absolute, 0o644);
    }

    createDirectoryArchive({ sourceRoot: stage, output: archive });
    assert.deepEqual(
      fs.readFileSync(archive),
      originalZip,
      "filesystem mode loss must not change ZIP identity",
    );
    // Also lose modes on canonical files; Git remains the authority at stage time.

    for (const name of executables) {
      fs.chmodSync(
        path.join(
          root,
          name.replace("skills/drawio-diagrams/", "skills/engineering-workflows/drawio-diagrams/"),
        ),
        0o644,
      );
    }

    withClaudeStage(root, ({ stage: fresh }) => {
      createDirectoryArchive({ sourceRoot: fresh, output: archive });
      assert.deepEqual(fs.readFileSync(archive), originalZip);
    });
    checkArchiveMutations(root, archive, originalZip, modes);
  });
};
