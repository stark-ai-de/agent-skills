import { parseFlags, runCommand } from "./evaluate-cli.mjs";
import { captureBudget } from "./capture-budget.mjs";
import { summarizeCaptures } from "./capture-summary.mjs";
import { scoreFindings } from "./capture-grading.mjs";
import { validateCapture } from "./capture-validation.mjs";
import { createSyntheticCommit, fixtureGit } from "./fixture-git.mjs";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  collect,
  digest,
} from "../../../incubator/skills/engineering-workflows/change-impact/scripts/collect.mjs";
import {
  relative,
  requireValue,
} from "../../../incubator/skills/engineering-workflows/change-impact/scripts/input-contract.mjs";

const evidenceRoot = path.resolve(import.meta.dirname, "../../../skill-evals/change-impact");

export const loadCases = () =>
  JSON.parse(fs.readFileSync(path.join(evidenceRoot, "cases.json"), "utf-8"));

export const loadOperationalCases = () =>
  JSON.parse(fs.readFileSync(path.join(evidenceRoot, "operational-cases.json"), "utf-8"));

export const loadOperationalExpected = () =>
  JSON.parse(fs.readFileSync(path.join(evidenceRoot, "operational-expected.json"), "utf-8"));

export const loadExpected = () =>
  JSON.parse(fs.readFileSync(path.join(evidenceRoot, "expected.json"), "utf-8"));

export const createFixture = function createFixture(testCase, output) {
  requireValue(!fs.existsSync(output), "Refusing to overwrite an existing evaluation directory");
  fs.mkdirSync(output, { recursive: true, mode: 0o700 });
  const root = path.join(output, "repo");
  fs.mkdirSync(root);

  const git = fixtureGit(root);

  git(["init", "--quiet"]);

  const base = createSyntheticCommit(git, testCase.beforeFiles);
  const head = createSyntheticCommit(git, testCase.afterFiles, base);
  git(["update-ref", "refs/heads/fixture", head]);
  git(["symbolic-ref", "HEAD", "refs/heads/fixture"]);

  for (const [file, content] of Object.entries(testCase.afterFiles)) {
    const full = path.join(root, relative(file));
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }

  const packet = collect({
    root,
    base,
    head,
    scope: testCase.scope,
    contracts: testCase.contracts,
  });

  fs.writeFileSync(path.join(output, "packet.json"), `${JSON.stringify(packet, null, 2)}\n`);
  fs.writeFileSync(
    path.join(output, "task.json"),
    `${JSON.stringify(
      {
        schemaVersion: 1,
        caseId: testCase.id,
        task: testCase.task,
        base,
        head,
        snapshotDigest: packet.snapshot.digest,
        caseDigest: digest(testCase),
        maxConfirmations: 10,
      },
      null,
      2,
    )}\n`,
  );

  return { root, base, head, packet };
};

export const gradeCapture = function gradeCapture(capture, testCase, expected, packet) {
  validateCapture(capture, testCase, packet);

  return {
    caseId: testCase.id,
    split: testCase.split,
    arm: capture.arm,
    ...scoreFindings(capture, testCase, expected, packet),
    reviewedCandidates: capture.reviewedCandidates,
    metrics: capture.metrics,
    provenance: capture.provenance,
    ranking: capture.ranking,
    snapshotDigest: capture.snapshotDigest,
    caseDigest: capture.caseDigest,
    semanticGrading:
      "Path and exact-quote matching is mechanical; independent rationale review is required for advancement.",
  };
};

export const compareCaptures = function compareCaptures(captures, cases, expected, ledger) {
  const requestBudget = captureBudget(captures, ledger);

  const rows = [];
  const seen = new Set();
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "change-impact-compare-"));

  try {
    for (const testCase of cases.cases) {
      const relevant = captures.filter((c) => c.caseId === testCase.id);

      if (!relevant.length) {
        continue;
      }

      const { packet } = createFixture(testCase, path.join(temporary, testCase.id));

      for (const capture of relevant) {
        const identity = `${capture.caseId}:${capture.arm}`;
        requireValue(!seen.has(identity), "Duplicate capture for one case and arm");
        seen.add(identity);
        rows.push(
          gradeCapture(
            capture,
            testCase,
            expected.cases.find((e) => e.id === testCase.id),
            packet,
          ),
        );
      }
    }

    requireValue(rows.length === captures.length, "Unknown case in captures");

    const summaries = ["pilot", "holdout"].map((split) =>
      summarizeCaptures(split, { cases, rows, requestBudget }),
    );

    return {
      schemaVersion: 1,
      requestBudget,
      fixtureDigest: digest(cases),
      expectedDigest: digest(expected),
      rows,
      summaries,
      limitation:
        "Small synthetic pilot. Mechanical matching alone does not establish valid reasoning, host parity or general reliability.",
    };
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
};

export const main = async function main(args = process.argv.slice(2)) {
  if (args[0] === "--") {
    args.shift();
  }

  const [command, ...rest] = args;

  if (!command || command === "--help") {
    console.log(
      "eval:change-impact prepare --case ID --output NEW_DIRECTORY [--suite operational]\neval:change-impact rank --input PACKET --output NEW_FILE --live [--max-requests N]\neval:change-impact compare --runs DIRECTORY\nprepare writes only a new disposable fixture with Git objects, no staging. rank sends authorized excerpts to TypeSafe. compare reads capture files and emits JSON.",
    );

    return;
  }

  const flags = parseFlags(rest);

  const result = await runCommand(command, flags, {
    compareCaptures,
    createFixture,
    loadCases,
    loadExpected,
    loadOperationalCases,
  });

  console.log(JSON.stringify(result, null, 2));
};

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  try {
    await main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
