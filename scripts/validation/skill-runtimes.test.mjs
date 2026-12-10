import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { runtimeInventoryErrors } from "../lib/skill-runtime-inventory.mjs";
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

test("undeclared excluded skill scripts fail before any runtime copy changes", (context) => {
  for (const relative of [
    "generated/unowned.mjs",
    "_generated/unowned.ts",
    "build/unowned.js",
    ".cache/unowned.mjs",
    "generated/.unowned.mjs",
    ".hidden/build/unowned.mjs",
    "unowned.gen.mjs",
  ]) {
    const root = fixture(context);

    syncSkillRuntimes(root);

    const generated = path.join(root, codexRuntime, "example.mjs");
    const previous = fs.readFileSync(generated);
    const unowned = path.join(root, "skills/example/unregistered/scripts", relative);

    fs.mkdirSync(path.dirname(unowned), { recursive: true });
    fs.writeFileSync(unowned, "export const value = 'unowned';\n");
    fs.writeFileSync(path.join(root, memorySource, "example.mjs"), "export const value = 99;\n");

    for (const check of [true, false]) {
      assert.throws(
        () => syncSkillRuntimes(root, { check }),
        /excluded skill runtime has no unique canonical projection/u,
      );
      assert.deepEqual(fs.readFileSync(generated), previous);
      assert.equal(fs.readFileSync(unowned, "utf-8"), "export const value = 'unowned';\n");
    }
  }
});

test("canonical runtime modules cannot inherit artifact exclusions", (context) => {
  for (const relative of [
    "generated/owner.mjs",
    "build/owner.js",
    ".cache/owner.mjs",
    ".owner.mjs",
    "owner.gen.mjs",
  ]) {
    const root = fixture(context);
    const hiddenOwner = path.join(root, memorySource, relative);

    fs.mkdirSync(path.dirname(hiddenOwner), { recursive: true });
    fs.writeFileSync(hiddenOwner, "export const owner = 42;\n");

    assert.throws(
      () => syncSkillRuntimes(root),
      /canonical runtime is outside the maintained duplicate scan/u,
    );
    assert.equal(fs.existsSync(path.join(root, codexRuntime)), false);
  }
});

test("an invalid later source cannot leave earlier runtime copies partially updated", (context) => {
  const root = fixture(context);

  syncSkillRuntimes(root);

  const generated = path.join(root, codexRuntime, "example.mjs");
  const previous = fs.readFileSync(generated);

  fs.writeFileSync(path.join(root, memorySource, "example.mjs"), "export const value = 99;\n");
  fs.rmSync(path.join(root, pngSource), { recursive: true });

  assert.throws(() => syncSkillRuntimes(root), /Canonical runtime source is empty or missing/u);
  assert.deepEqual(fs.readFileSync(generated), previous);
});

test("a linked script outside declared projections is not silently omitted from inventory", (context) => {
  const root = fixture(context);
  const unowned = path.join(root, "skills/example/unregistered/scripts/generated");

  fs.mkdirSync(path.dirname(unowned), { recursive: true });
  fs.symlinkSync(path.join(root, memorySource), unowned, "dir");

  assert.throws(() => syncSkillRuntimes(root), /skill runtime inventory does not permit links/u);
  assert.equal(fs.existsSync(path.join(root, codexRuntime)), false);
});

test("projection ownership rejects overlapping outputs and owners outside selected roots", (context) => {
  const root = fixture(context);
  const expected = new Map([["example.mjs", Buffer.from("export const value = 42;\n")]]);

  const errors = runtimeInventoryErrors(root, [
    { source: memorySource, destinations: [codexRuntime], expected },
    { source: "unscanned/runtime", destinations: [`${codexRuntime}/nested`], expected },
  ]);

  assert.ok(errors.some((error) => error.includes("destinations overlap")));
  assert.ok(errors.some((error) => error.includes("outside the maintained duplicate scan")));
});

test("linked category and skill ancestors cannot hide unregistered runtime trees", (context) => {
  for (const relative of ["skills/linked-category", "skills/example/linked-skill"]) {
    const root = fixture(context);
    const linked = path.join(root, relative);

    fs.mkdirSync(path.dirname(linked), { recursive: true });
    fs.symlinkSync(path.join(root, "absent-directory"), linked, "dir");

    assert.throws(() => syncSkillRuntimes(root), /skill runtime inventory does not permit links/u);
    assert.equal(fs.existsSync(path.join(root, codexRuntime)), false);
  }
});

test("dependency links do not count as first-party generated runtime sources", (context) => {
  const root = fixture(context);
  const dependency = path.join(root, "skills/example/consumer/scripts/node_modules/.bin/tool");

  fs.mkdirSync(path.dirname(dependency), { recursive: true });
  fs.symlinkSync(path.join(root, "absent-tool"), dependency, "file");
  syncSkillRuntimes(root);
  assert.deepEqual(syncSkillRuntimes(root, { check: true }), []);
});
