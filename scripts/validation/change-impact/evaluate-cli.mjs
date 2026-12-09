import fs from "node:fs";
import path from "node:path";
import { requireValue } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/input-contract.mjs";
import { credential } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/credentials.mjs";
import { rank } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/rank.mjs";

export const parseFlags = function parseFlags(rest) {
  const flags = {};

  for (let index = 0; index < rest.length; index += 1) {
    requireValue(rest[index].startsWith("--"), "Invalid option");
    const key = rest[index].slice(2);
    requireValue(!Object.hasOwn(flags, key), "Duplicate option");

    if (key === "live") {
      flags[key] = true;
    } else {
      index += 1;
      const value = rest[index];
      requireValue(value !== undefined && !value.startsWith("-"), `Option --${key} needs a value`);
      flags[key] = value;
    }
  }

  return flags;
};

const prepare = function prepare(flags, context) {
  requireValue(flags.output && flags.case, "prepare needs --case and --output");
  requireValue(flags.suite === undefined || flags.suite === "operational", "Unknown fixture suite");

  const testCase = (
    flags.suite === "operational" ? context.loadOperationalCases() : context.loadCases()
  ).cases.find((entry) => entry.id === flags.case);

  requireValue(testCase, "Unknown case");

  const { packet } = context.createFixture(testCase, path.resolve(flags.output));

  return {
    caseId: testCase.id,
    snapshotDigest: packet.snapshot.digest,
    candidates: packet.candidates.length,
  };
};

const rankLive = async function rankLive(flags) {
  requireValue(
    flags.live && flags.input && flags.output && !fs.existsSync(flags.output),
    "rank requires --live, --input and a new --output file",
  );

  const auth = credential();

  const result = await rank(JSON.parse(fs.readFileSync(flags.input, "utf-8")), {
    apiKey: auth.key ?? "",
    maxRequests: Number(flags["max-requests"] ?? 16),
  });

  fs.writeFileSync(flags.output, `${JSON.stringify(result, null, 2)}\n`, {
    flag: "wx",
    mode: 0o600,
  });

  if (result.status !== "ranked") {
    process.exitCode = 2;
  }

  return result;
};

const compare = function compare(flags, context) {
  requireValue(flags.runs, "compare needs --runs");

  const captures = fs
    .readdirSync(flags.runs)
    .filter((file) => file.endsWith(".capture.json"))
    .toSorted()
    .map((file) => JSON.parse(fs.readFileSync(path.join(flags.runs, file), "utf-8")));

  requireValue(captures.length > 0, "No capture files found");

  const ledgerPath = path.join(flags.runs, "provider-ledger.json");

  const ledger = fs.existsSync(ledgerPath)
    ? JSON.parse(fs.readFileSync(ledgerPath, "utf-8"))
    : undefined;

  return context.compareCaptures(captures, context.loadCases(), context.loadExpected(), ledger);
};

export const runCommand = function runCommand(command, flags, context) {
  if (command === "prepare") {
    return prepare(flags, context);
  }

  if (command === "rank") {
    return rankLive(flags);
  }

  if (command === "compare") {
    return compare(flags, context);
  }

  throw new Error("Unknown command");
};
