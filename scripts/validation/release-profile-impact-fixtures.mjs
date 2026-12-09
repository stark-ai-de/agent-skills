import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const descriptorFile = "plugins/stark-ai-developer.source.json";

const readDescriptor = (root) =>
  JSON.parse(fs.readFileSync(path.join(root, descriptorFile), "utf-8"));

const writeDescriptor = (root, value) =>
  fs.writeFileSync(path.join(root, descriptorFile), `${JSON.stringify(value, null, 2)}\n`);

const addUnselectedProfile = (root, plugin, git) => {
  plugin.openai.profiles["desktop-local"] = { version: "1.0.0", transport: "stdio" };
  writeDescriptor(root, plugin);
  git(root, ["add", descriptorFile]);
  git(root, ["commit", "--quiet", "-m", "Add an unselected profile"]);

  return git(root, ["rev-parse", "HEAD"]);
};

const checkSharedSkillChange = ({ createReleaseFixture, runImpact, git }) => {
  const { root } = createReleaseFixture();

  try {
    const plugin = readDescriptor(root);
    const base = addUnselectedProfile(root, plugin, git);
    const skillPath = path.join(root, "skills/test/demo/SKILL.md");
    fs.writeFileSync(
      skillPath,
      fs.readFileSync(skillPath, "utf-8").replace('version: "0.1.0"', 'version: "0.1.1"'),
    );
    plugin.version = "1.0.1";
    writeDescriptor(root, plugin);
    const staleProfile = runImpact(root, base);
    assert.notEqual(staleProfile.status, 0, "shared skills must bump every selected profile");
    assert.match(staleProfile.stderr, /OpenAI profile new-remote version must increase/u);

    plugin.openai.profiles["new-remote"].version = "1.0.1";
    plugin.outputs.openaiArchive = "dist/openai/stark-ai-developer-tools-1.0.1.zip";
    writeDescriptor(root, plugin);
    const result = runImpact(root, base);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(result.githubOutput.contract_kind, "feature");
    assert.equal(plugin.openai.profiles["desktop-local"].version, "1.0.0");
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, "package.json"))).version, "0.20.1");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};

const checkBundleMembershipChange = ({ createReleaseFixture, runImpact }) => {
  const { root, base } = createReleaseFixture();

  try {
    const plugin = readDescriptor(root);
    plugin.skills = [];
    plugin.version = "1.0.1";
    writeDescriptor(root, plugin);
    const staleProfile = runImpact(root, base);
    assert.notEqual(staleProfile.status, 0, "bundle membership changes affect selected profiles");
    assert.match(staleProfile.stderr, /OpenAI profile new-remote version must increase/u);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};

export const runSelectedProfileImpactChecks = (harness) => {
  checkSharedSkillChange(harness);
  checkBundleMembershipChange(harness);
};
