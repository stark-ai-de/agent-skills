import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { syncSkillRuntimes } from "../lib/skill-runtime-projections.mjs";

const memorySource = "skills/claude-operations/claude-memory-curator/scripts/lib/shared/common";
const codexRuntime = "skills/codex-operations/codex-memory-curator/scripts/generated/shared/common";
const contextSource = "skills/claude-operations/claude-memory-curator/scripts/lib/shared/context";
const pngSource = "skills/engineering-workflows/drawio-diagrams/scripts/lib/shared";

const fixture = (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "skill-runtimes-"));

  context.after(() => fs.rmSync(root, { recursive: true, force: true }));

  for (const source of [memorySource, contextSource, pngSource]) {
    fs.mkdirSync(path.join(root, source), { recursive: true });
    fs.writeFileSync(path.join(root, source, "example.mjs"), "export const value = 42;\n");
  }

  return root;
};

test("runtime projections are deterministic and detect source, copy and provenance drift", (context) => {
  const root = fixture(context);

  assert.ok(syncSkillRuntimes(root, { check: true }).length > 0);
  syncSkillRuntimes(root);
  assert.deepEqual(syncSkillRuntimes(root, { check: true }), []);

  const generated = path.join(root, codexRuntime, "example.mjs");
  const original = fs.readFileSync(generated);

  syncSkillRuntimes(root);
  assert.deepEqual(fs.readFileSync(generated), original);
  fs.writeFileSync(generated, "changed\n");
  assert.ok(syncSkillRuntimes(root, { check: true }).some((error) => error.includes(codexRuntime)));
  assert.equal(fs.readFileSync(generated, "utf-8"), "changed\n");
});

test("source changes update every portable copy and discard obsolete generated files", (context) => {
  const root = fixture(context);

  syncSkillRuntimes(root);
  fs.writeFileSync(path.join(root, memorySource, "example.mjs"), "export const value = 43;\n");
  fs.writeFileSync(path.join(root, codexRuntime, "obsolete.mjs"), "obsolete\n");
  assert.ok(syncSkillRuntimes(root, { check: true }).length > 0);
  syncSkillRuntimes(root);
  assert.deepEqual(syncSkillRuntimes(root, { check: true }), []);
  assert.equal(fs.existsSync(path.join(root, codexRuntime, "obsolete.mjs")), false);

  const provenance = JSON.parse(
    fs.readFileSync(path.join(root, codexRuntime, "provenance.json"), "utf-8"),
  );

  assert.equal(provenance.source, memorySource);
  assert.match(provenance.files[0].sha256, /^[a-f\d]{64}$/u);
});

test("projection refuses linked output files without changing their targets", (context) => {
  const root = fixture(context);

  syncSkillRuntimes(root);

  const generated = path.join(root, codexRuntime, "example.mjs");
  const personal = path.join(root, "personal.mjs");

  fs.writeFileSync(personal, "personal content\n");
  fs.unlinkSync(generated);
  fs.symlinkSync(personal, generated, "file");
  assert.throws(() => syncSkillRuntimes(root), /does not permit links/u);
  assert.equal(fs.readFileSync(personal, "utf-8"), "personal content\n");
});

test("projection requires regular source and destination ancestors in both modes", (context) => {
  for (const relative of [path.dirname(memorySource), path.dirname(codexRuntime)]) {
    const root = fixture(context);
    const ancestor = path.join(root, relative);

    fs.rmSync(ancestor, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(ancestor), { recursive: true });
    fs.symlinkSync(path.join(root, "absent-directory"), ancestor, "dir");

    for (const check of [true, false]) {
      assert.throws(() => syncSkillRuntimes(root, { check }), /requires a regular directory/u);
    }
  }
});

test("runtime regeneration supports file and directory structure changes", (context) => {
  const root = fixture(context);

  for (const relative of ["helpers", "helpers/value.mjs", "helpers"]) {
    const sourceFile = path.join(root, memorySource, relative);

    fs.rmSync(path.join(root, memorySource, "helpers"), { recursive: true, force: true });
    fs.mkdirSync(path.dirname(sourceFile), { recursive: true });
    fs.writeFileSync(sourceFile, `${relative}\n`);
    syncSkillRuntimes(root);
    assert.deepEqual(syncSkillRuntimes(root, { check: true }), []);
    assert.equal(
      fs.readFileSync(path.join(root, codexRuntime, relative), "utf-8"),
      `${relative}\n`,
    );
    syncSkillRuntimes(root);
    assert.deepEqual(syncSkillRuntimes(root, { check: true }), []);
  }
});

test("an obsolete empty directory cannot block a generated file", (context) => {
  const root = fixture(context);
  const output = path.join(root, codexRuntime, "empty");

  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(root, memorySource, "empty"), "replacement\n");
  syncSkillRuntimes(root);
  assert.equal(fs.readFileSync(output, "utf-8"), "replacement\n");
  assert.deepEqual(syncSkillRuntimes(root, { check: true }), []);
});
