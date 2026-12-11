import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "./forward-release-case-runner.mjs";

test("workflow isolates bootstrap and leaves normal preparation available", () => {
  const workflow = fs.readFileSync(
    new URL("../../.github/workflows/release-please.yml", import.meta.url),
    "utf-8",
  );

  assert.ok(workflow.includes('manifest_version}" = "0.25.2"'));
  assert.ok(workflow.includes("googleapis/release-please-action@v5"));
  assert.ok(workflow.indexOf("--preflight") < workflow.indexOf("id: app-token"));
  assert.ok(workflow.indexOf("--ignore-scripts") < workflow.indexOf("id: app-token"));
  const installationCheck = workflow.indexOf("test-forward-release-install.mjs");
  assert.notEqual(installationCheck, -1);
  assert.ok(installationCheck < workflow.indexOf("id: app-token"));
  assert.ok(workflow.indexOf("--plan") > workflow.indexOf("id: app-token"));

  const previewStart = workflow.indexOf("- name: 🔎 Preview forward release without writes");
  const previewEnd = workflow.indexOf("- name: 📝 Create forward release PR");
  const preview = workflow.slice(previewStart, previewEnd);

  assert.match(preview, /GH_TOKEN: \$\{\{ steps\.app-token\.outputs\.token \}\}/u);
  assert.match(preview, /bun --bun scripts\/release\/prepare-forward-release\.mjs --plan/u);
  assert.ok(!workflow.includes("environment: release"));
  assert.ok(workflow.includes(`client-id: \${{ vars.RELEASE_PLEASE_APP_CLIENT_ID }}`));
});

test("temporary dependency installation retains the supply-chain policy", () => {
  const policyText = fs.readFileSync(
    new URL("../../pnpm-workspace.yaml", import.meta.url),
    "utf-8",
  );

  const workflow = fs.readFileSync(
    new URL("../../.github/workflows/release-please.yml", import.meta.url),
    "utf-8",
  );

  for (const policy of [
    "strictDepBuilds: true",
    "blockExoticSubdeps: true",
    "minimumReleaseAge: 1440",
    "minimumReleaseAgeStrict: true",
    "trustPolicy: no-downgrade",
  ]) {
    assert.ok(policyText.includes(policy));
  }

  assert.ok(policyText.includes('"scripts/release/forward-release-tool"'));
  assert.ok(
    !fs.existsSync(new URL("../release/forward-release-tool/pnpm-lock.yaml", import.meta.url)),
  );
  assert.ok(
    !fs.existsSync(new URL("../release/forward-release-tool/pnpm-workspace.yaml", import.meta.url)),
  );
  assert.ok(workflow.includes("cp package.json pnpm-workspace.yaml pnpm-lock.yaml"));
  assert.ok(workflow.includes("--filter agent-skills-forward-release-tool install --prod"));
  assert.ok(workflow.includes("--frozen-lockfile"));
  assert.ok(!workflow.includes("--no-frozen-lockfile"));
});

test("contract workflow triggers on configuration and every staged workspace input", () => {
  const workflow = fs.readFileSync(
    new URL("../../.github/workflows/forward-release-contract.yml", import.meta.url),
    "utf-8",
  );

  for (const event of ["pull_request", "push"]) {
    const section = workflow.split(`  ${event}:`)[1]?.split("\n\n")[0].split("\n  push:")[0];
    assert.ok(section, `${event} trigger is present`);

    for (const input of [
      "release-please-config.json",
      "package.json",
      "site/package.json",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      ".bun-version",
      "scripts/release/forward-release-tool/**",
    ]) {
      assert.ok(
        section.split("\n").some((line) => line.trim() === `- ${input}`),
        `${event}: ${input}`,
      );
    }
  }
});
