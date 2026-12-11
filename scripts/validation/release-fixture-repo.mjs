import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const releaseImpactScript = path.resolve(
  import.meta.dirname,
  "../release/check-release-intent.mjs",
);

export const writeJson = (root, relative, value) => {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(path.join(root, relative), `${JSON.stringify(value, null, 2)}\n`);
};

export const git = (root, args) =>
  execFileSync("git", args, {
    cwd: root,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trimEnd();

const writeInitialFixture = (root, { skillVersion, skillInternal }) => {
  fs.mkdirSync(path.join(root, "skills/test/demo/references"), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(root, "skills/test/demo/SKILL.md"),
    [
      "---",
      "name: demo",
      "description: Test fixture",
      "metadata:",
      ...(skillVersion === null ? [] : [`  version: "${skillVersion}"`]),
      ...(skillInternal ? ["  internal: true"] : []),
      "---",
      "",
      "# Demo",
      "",
    ].join("\n"),
  );
  fs.writeFileSync(path.join(root, "skills/test/demo/references/note.md"), "baseline\n");
  fs.writeFileSync(path.join(root, "README.md"), "fixture\n");
  fs.writeFileSync(
    path.join(root, "CHANGELOG.md"),
    [
      "# Changelog",
      "",
      "## Unreleased",
      "",
      "### Added",
      "",
      "## v0.20.1 - 2026-08-25",
      "",
      "### Fixed",
      "",
      "- Baseline.",
      "",
    ].join("\n"),
  );
};

const writeValidationStub = (root) => {
  // The fixture isolates release validation; full repository skill-catalog validation is out of scope here.
  fs.writeFileSync(
    path.join(root, "validate-skills-fixture.mjs"),
    [
      "import fs from 'node:fs';",
      "if (!fs.existsSync('skills/test/demo/SKILL.md')) process.exit(1);",
      "console.log('Fixture skill-validator boundary passed.');",
      "",
    ].join("\n"),
  );
  // The release validator resolves its impact child from cwd; forward to the maintained validator.
  const fixtureImpactScript = path.join(root, "scripts/release/check-release-intent.mjs");
  fs.mkdirSync(path.dirname(fixtureImpactScript), { recursive: true });
  fs.writeFileSync(
    fixtureImpactScript,
    `import ${JSON.stringify(pathToFileURL(releaseImpactScript).href)};\n`,
  );
};

const writePluginSource = (root) => {
  writeJson(root, "plugins/stark-ai-developer.source.json", {
    pluginId: "stark-ai-developer",
    version: "1.0.0",
    skills: [{ name: "demo", source: "skills/test/demo" }],
    outputs: { openaiArchive: "dist/openai/stark-ai-developer-tools-1.0.0.zip" },
    openai: {
      activeProfile: "new-remote",
      profiles: {
        "existing-skills-only": { transport: "none", listingUrl: "https://example.invalid/skills" },
        "new-remote": {
          pluginId: "stark-ai-developer-tools",
          pluginId: "stark-ai-developer",
          version: "1.0.0",
          transport: "http",
          url: "https://example.invalid/mcp",
          listingUrl: "https://example.invalid/tools",
        },
      },
      releaseProfiles: ["existing-skills-only", "new-remote"],
    },
  });
};

export const createReleaseFixture = ({
  manifest = true,
  skillVersion = "0.1.0",
  skillInternal = false,
  validateSkillsStub = false,
} = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-skills-release-management-"));
  writeInitialFixture(root, { skillVersion, skillInternal });

  const packageJson = { name: "fixture", version: "0.20.1" };

  if (validateSkillsStub) {
    packageJson.scripts = { "validate:skills": "node validate-skills-fixture.mjs" };
    writeValidationStub(root);
  }

  writeJson(root, "package.json", packageJson);

  if (manifest) {
    writeJson(root, ".release-please-manifest.json", { ".": "0.20.1" });
  }

  writePluginSource(root);
  git(root, ["init", "--quiet"]);
  git(root, ["config", "user.name", "Release Test"]);
  git(root, ["config", "user.email", "release-test@example.invalid"]);
  git(root, ["add", "."]);
  git(root, ["commit", "--quiet", "-m", "fixture baseline"]);

  return { root, base: git(root, ["rev-parse", "HEAD"]) };
};
