import { isMainModule } from "../../lib/cli-entry.mjs";
import { checkQueueOperations } from "./queue-fixtures.mjs";
import { checkOperationalCli } from "./operational-cli-fixtures.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkCredentialFiles } from "./credential-fixtures.mjs";
import { digest } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/collect.mjs";
import { MODEL } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/request-body.mjs";
import { createFixture } from "./evaluate.mjs";
import { loadCases } from "./evaluation-datasets.mjs";

const cli = fileURLToPath(
  new URL(
    "../../../incubator/skills/engineering-workflows/change-impact/scripts/change-impact.mjs",
    import.meta.url,
  ),
);

const evalCli = fileURLToPath(new URL("evaluate.mjs", import.meta.url));

const operationFixture = (temporary) => {
  const { packet } = createFixture(loadCases().cases[0], path.join(temporary, "repo-fixture"));

  const records = packet.candidates.map((candidate) => ({
    candidateId: candidate.id,
    contractId: packet.contracts[0].id,
    relation: "unrelated",
    probabilities: { old_assumption: 0, compatible: 0, unrelated: 1, uncertain: 0 },
    confidence: 1,
    priority: 0,
  }));

  const preferred = records.find(
    (row) => packet.candidates.find((c) => c.id === row.candidateId).path === "tools/import.mjs",
  );

  Object.assign(preferred, {
    relation: "old_assumption",
    probabilities: { old_assumption: 1, compatible: 0, unrelated: 0, uncertain: 0 },
    priority: 1,
  });

  const ranking = {
    schemaVersion: 1,
    packetDigest: digest(packet),
    snapshotDigest: packet.snapshot.digest,
    model: MODEL,
    status: "ranked",
    records,
    errors: [],
    coverage: { plannedPairs: records.length, evaluatedPairs: records.length, pendingPairs: 0 },
    usage: {
      attempts: 1,
      inputTokens: 100,
      outputTokens: 30,
      estimatedCostUsd: (100 * 0.042) / 1_000_000,
      costComplete: true,
      elapsedMs: 1,
    },
  };

  return { packet, ranking };
};

const runCli = (args, input) =>
  spawnSync(process.execPath, [cli, ...args], { input, encoding: "utf-8", stdio: "pipe" });

const checkRankingCli = (check, packet, ranking) => {
  check("CLI errors are actionable, redact raw input and enforce live opt-in", () => {
    const rankResult = runCli(["rank"], JSON.stringify(packet));

    assert.equal(rankResult.status, 2);
    assert.equal(JSON.parse(rankResult.stderr).error.code, "live-opt-in-required");

    const collectResult = runCli(["collect"], "DO_NOT_ECHO_PRIVATE_INPUT");

    assert.equal(collectResult.status, 2);
    assert.ok(!collectResult.stderr.includes("DO_NOT_ECHO_PRIVATE_INPUT"));

    const first = JSON.parse(
      execFileSync(process.execPath, [cli, "queue"], {
        input: JSON.stringify({ packet, ranking, limit: 2 }),
        encoding: "utf-8",
      }),
    );

    assert.equal(first.items.length, 2);
  });
  check("review CLI classifies ranking failures and unrelated input distinctly", () => {
    const invalidRanking = structuredClone(ranking);
    invalidRanking.records[0].relation = "compatible";

    for (const operation of ["queue", "report"]) {
      const result = runCli([operation], JSON.stringify({ packet, ranking: invalidRanking }));

      assert.equal(result.status, 2);
      assert.equal(JSON.parse(result.stderr).error.code, "invalid-ranking");
    }

    const invalidInput = spawnSync(process.execPath, [cli, "report"], {
      input: JSON.stringify({
        packet,
        confirmations: [{ candidateId: "unknown", contractId: packet.contracts[0].id }],
      }),
      encoding: "utf-8",
      stdio: "pipe",
    });

    assert.equal(invalidInput.status, 2);
    assert.equal(JSON.parse(invalidInput.stderr).error.code, "invalid-input-or-repository");

    const invalidOption = spawnSync(process.execPath, [cli, "queue", "--unknown"], {
      encoding: "utf-8",
      stdio: "pipe",
    });

    assert.equal(invalidOption.status, 2);
    assert.equal(JSON.parse(invalidOption.stderr).error.code, "invalid-option");
  });
};

export const runOperationsChecks = async function runOperationsChecks() {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "change-impact-operations-"));
  let count = 0;

  const check = (name, fn) => {
    fn();
    count += 1;
    console.log(`ok operations ${count} - ${name}`);
  };

  try {
    const { packet, ranking } = operationFixture(temporary);

    checkQueueOperations(check, { packet, ranking, temporary });

    const keyPath = checkCredentialFiles(check, temporary, cli);

    checkRankingCli(check, packet, ranking);

    checkOperationalCli(check, { temporary, packet, cli, evalCli, keyPath });

    return count;
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
};

if (isMainModule(import.meta.url)) {
  const count = await runOperationsChecks();
  console.log(`Passed ${count} operational checks.`);
}
