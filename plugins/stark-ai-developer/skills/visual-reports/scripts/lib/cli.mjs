// SPDX-License-Identifier: Apache-2.0
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseMarkdown } from "./markdown-input.mjs";
import { starter, templates, profiles } from "./templates.mjs";
import { currentRevision, publishRevision, history } from "./report-store.mjs";
import { serveReport } from "./preview.mjs";

const readInput = async function readInput(filename, validateReport) {
  const input = await readFile(path.resolve(filename), "utf-8");

  if (/\.md$/iu.test(filename)) {
    return parseMarkdown(input, validateReport);
  }

  if (!/\.json$/iu.test(filename)) {
    throw new TypeError("Input extension must be .json or .md");
  }

  return validateReport(JSON.parse(input));
};

const usage = `Visual Reports
  --templates
  --starter TYPE --profile PROFILE --id ID [--output NEW_FILE.json]
  --input MODEL.json|MODEL.md --output NEW_DIRECTORY
  --create STORE --input MODEL.json|MODEL.md
  --update STORE --input MODEL.json|MODEL.md --base REVISION
  --current STORE | --history STORE
  --preview STORE [--port NUMBER]
  --gallery NEW_DIRECTORY | --extract REPORT.html [--section ID]
All writes are explicit. Preview binds loopback and stops with Ctrl-C.`;

const parseFlags = (args) => {
  const flags = {};

  for (let index = 0; index < args.length; index += 2) {
    const name = args[index];
    const value = args[index + 1];

    if (
      !name.startsWith("--") ||
      value === undefined ||
      value.startsWith("--") ||
      Object.hasOwn(flags, name)
    ) {
      throw new Error(usage);
    }

    flags[name] = value;
  }

  return flags;
};

const requireFlags = (flags, allowed, required = []) => {
  if (
    Object.keys(flags).some((name) => !allowed.includes(name)) ||
    required.some((name) => !flags[name])
  ) {
    throw new Error(usage);
  }
};

const runStarter = async (flags, validateReport) => {
  requireFlags(flags, ["--starter", "--profile", "--id", "--output"]);

  const report = validateReport(
    starter({ type: flags["--starter"], profile: flags["--profile"], id: flags["--id"] }),
  );

  const data = `${JSON.stringify(report, null, 2)}\n`;

  if (flags["--output"]) {
    await writeFile(path.resolve(flags["--output"]), data, { flag: "wx" });
  } else {
    process.stdout.write(data);
  }
};

const runPreview = async (flags) => {
  requireFlags(flags, ["--preview", "--port"]);

  const preview = await serveReport(path.resolve(flags["--preview"]), {
    port: flags["--port"] === undefined ? 0 : Number(flags["--port"]),
  });

  console.log(preview.url);

  const closePreview = async () => {
    try {
      await preview.close();
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  };

  process.once("SIGINT", closePreview);
  process.once("SIGTERM", closePreview);
};

const runPublication = async (flags, { renderReport, validateReport }) => {
  if (flags["--create"]) {
    requireFlags(flags, ["--create", "--input"], ["--input"]);
  } else {
    requireFlags(flags, ["--update", "--input", "--base"], ["--input", "--base"]);
  }

  const result = await publishRevision(
    await readInput(flags["--input"], validateReport),
    path.resolve(flags["--create"] ?? flags["--update"]),
    { expected: flags["--base"] ?? null, renderReport, validateReport },
  );

  console.log(JSON.stringify(result, null, 2));
};

const runFlagCommand = async (flags, { renderReport, validateReport, writeReport }) => {
  if (flags["--starter"]) {
    return runStarter(flags, validateReport);
  }

  if (flags["--preview"]) {
    return runPreview(flags);
  }

  if (flags["--create"] || flags["--update"]) {
    return runPublication(flags, { renderReport, validateReport });
  }

  requireFlags(flags, ["--input", "--output"], ["--input", "--output"]);
  await writeReport(
    await readInput(flags["--input"], validateReport),
    path.resolve(flags["--output"]),
  );
  console.log(`Report written: ${flags["--output"]}`);
};

export const runCli = async function runCli(args, services) {
  if (args.length === 1 && args[0] === "--help") {
    console.log(usage);

    return;
  }

  if (args.length === 1 && args[0] === "--templates") {
    console.log(JSON.stringify({ templates, profiles }, null, 2));

    return;
  }

  if (args.length === 2 && ["--current", "--history"].includes(args[0])) {
    const readStore = args[0] === "--current" ? currentRevision : history;

    console.log(JSON.stringify(await readStore(path.resolve(args[1])), null, 2));

    return;
  }

  await runFlagCommand(parseFlags(args), services);
};
