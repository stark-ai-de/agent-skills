import { isMainModule } from "../../lib/cli-entry.mjs";
import { checkRankingEvidence } from "./ranking-evidence-fixtures.mjs";
import { checkWorktreeBoundaries } from "./worktree-boundary-fixtures.mjs";
import { checkProviderBoundaries } from "./provider-boundary-fixtures.mjs";
import { MODEL } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/request-body.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createFixture } from "./evaluate.mjs";

const providerResponse = function providerResponse(body) {
  return {
    model: MODEL,
    usage: { input_tokens: 100, output_tokens: 0 },
    answers: Object.fromEntries(
      Object.keys(body.questions).map((key) => [
        key,
        {
          type: "choice",
          choice: "unrelated",
          confidence: 0.96,
          probabilities: {
            old_assumption: 0.01,
            compatible: 0.01,
            unrelated: 0.97,
            uncertain: 0.01,
          },
        },
      ]),
    ),
  };
};

const successfulTransport = async (_url, { body }) =>
  Response.json(providerResponse(JSON.parse(body)));

const createHardeningFixture = (temporary) => {
  const beforeFiles = {
    ".env": "placeholder only\n",
    "build/output.txt": "build artifact\n",
    "node_modules/example/index.js": "dependency artifact\n",
    "src/flag.mjs": "export const enabled = false;\n",
    "z-consumer.md": "The flag is disabled.\n",
  };

  const testCase = {
    id: "hardening",
    task: "Enable the flag.",
    scope: ["."],
    beforeFiles,
    afterFiles: { ...beforeFiles, "src/flag.mjs": "export const enabled = true;\n" },
    contracts: [
      {
        id: "flag",
        before: "The flag is disabled.",
        after: "The flag is enabled.",
        evidence: [
          { path: "src/flag.mjs", side: "before", quote: "enabled = false" },
          { path: "src/flag.mjs", side: "after", quote: "enabled = true" },
        ],
      },
    ],
  };

  const fixture = createFixture(testCase, path.join(temporary, "main"));

  return {
    fixture,
    testCase,
    packet: fixture.packet,
    options: { ...fixture.packet.options, head: "WORKTREE" },
  };
};

export const runHardeningChecks = async function runHardeningChecks(log = console.log) {
  const check = async function check(name, fn) {
    await fn();
    checks += 1;
    log(`ok hardening ${checks} - ${name}`);
  };

  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "change-impact-hardening-"));
  let checks = 0;

  try {
    const { fixture, testCase, packet, options } = createHardeningFixture(temporary);

    await checkWorktreeBoundaries(check, { fixture, packet, options, testCase, temporary });

    await checkProviderBoundaries(check, packet, successfulTransport);

    await checkRankingEvidence(check, fixture, successfulTransport);

    return checks;
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
};

if (isMainModule(import.meta.url)) {
  await runHardeningChecks();
}
