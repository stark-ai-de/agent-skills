import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  assertInstalledSkillPayload,
  assertStandaloneSkill,
} from "../repo/smoke-skill-payload.mjs";
import { tmpRoot, writeFixtureFile } from "./smoke-install-fixture-cases.mjs";

const sourceDir = path.join(tmpRoot, "payload-source");
const installedDir = path.join(tmpRoot, "payload-installed");
const helperPath = path.join(installedDir, "scripts", "helper.py");

writeFixtureFile(sourceDir, "SKILL.md", "name: payload-skill\n");

writeFixtureFile(sourceDir, "scripts/helper.py", "print('synthetic helper')\n");

writeFixtureFile(sourceDir, "assets/policy.json", '{"enabled":false}\n');

fs.cpSync(sourceDir, installedDir, { recursive: true });

assert.doesNotThrow(() => assertInstalledSkillPayload(sourceDir, installedDir));

for (const change of [
  () => fs.rmSync(helperPath),
  () => fs.writeFileSync(helperPath, "print('modified helper')\n"),
  () => writeFixtureFile(installedDir, "references/unexpected.md", "unexpected payload\n"),
]) {
  change();
  assert.throws(
    () => assertInstalledSkillPayload(sourceDir, installedDir),
    /payload differs from the clean-copy source/u,
  );
  fs.rmSync(installedDir, { recursive: true });
  fs.cpSync(sourceDir, installedDir, { recursive: true });
}

fs.rmSync(helperPath);

fs.symlinkSync(path.join(sourceDir, "scripts", "helper.py"), helperPath);

assert.throws(
  () => assertInstalledSkillPayload(sourceDir, installedDir),
  /payload contains a symbolic link/u,
);

console.log("Installed skill payload rejects missing, changed, unexpected and linked files.");

const projectRoot = path.join(tmpRoot, "standalone-project");
const installedSkill = path.join(projectRoot, ".agents", "skills", "selected");
const unexpectedSkill = path.join(projectRoot, ".cursor", "skills", "unexpected");
const assertStandalone = () => assertStandaloneSkill(projectRoot, installedSkill, "selected");

writeFixtureFile(installedSkill, "SKILL.md", "name: selected\n");

assert.doesNotThrow(assertStandalone);

writeFixtureFile(unexpectedSkill, "SKILL.md", "name: unexpected\n");

assert.throws(assertStandalone, /included another skill/u);

fs.rmSync(unexpectedSkill, { recursive: true });

fs.symlinkSync(sourceDir, unexpectedSkill, "dir");

assert.throws(assertStandalone, /symbolic link/u);

console.log("Standalone installation rejects additional copied or linked skills in other hosts.");
