import { developerDescriptorPath } from "../lib/plugin-source-reader.mjs";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { validateAllBundles, validateBundleFile } from "../lib/bundle-contract.mjs";

const parseCommandTokens = function parseCommandTokens(command) {
  return command.trim() ? command.trim().split(/\s+/u) : [];
};

const extractCodexCommand = function extractCodexCommand(readme) {
  const summary = "<!-- plugin-facts:codex-bundle -->";
  const summaryIndex = readme.indexOf(summary);

  if (summaryIndex === -1) {
    return null;
  }

  const fenceStart = readme.indexOf("```", summaryIndex + summary.length);

  if (fenceStart === -1) {
    return null;
  }

  const commandStart = readme.indexOf("\n", fenceStart);

  if (commandStart === -1) {
    return null;
  }

  const fenceEnd = readme.indexOf("```", commandStart + 1);

  if (fenceEnd === -1) {
    return null;
  }

  return readme.slice(commandStart + 1, fenceEnd).trim();
};

const parseArgs = function parseArgs(argv) {
  const rootIndex = argv.indexOf("--root");

  if (rootIndex === -1) {
    return { root: process.cwd() };
  }

  const root = argv[rootIndex + 1];

  if (!root || root.startsWith("--")) {
    throw new Error("--root requires a directory");
  }

  return { root: path.resolve(root) };
};

const validateReadme = function validateReadme(root, bundle) {
  const readmePath = path.join(root, "README.md");

  if (!fs.existsSync(readmePath)) {
    return ["README.md is missing"];
  }

  const guideRelative = "plugin-sources/stark-ai-developer/docs/guide.md";
  const guidePath = path.join(root, guideRelative);

  if (!fs.readFileSync(readmePath, "utf-8").includes(guideRelative)) {
    return ["README.md must link the canonical Developer guide"];
  }

  const expectedTokens = [
    "npx",
    "skills@latest",
    "add",
    "stark-ai-de/agent-skills",
    "--skill",
    ...bundle.skills.map((entry) => entry.name),
    "-g",
    "-a",
    bundle.distributions.skillsCliAgent,
    "-y",
  ];

  const command = extractCodexCommand(fs.readFileSync(guidePath, "utf-8"));
  const actualTokens = command === null ? null : parseCommandTokens(command);

  if (!actualTokens) {
    return ["Developer guide: Codex bundle install command is missing"];
  }

  if (JSON.stringify(actualTokens) !== JSON.stringify(expectedTokens)) {
    return [
      `Developer guide: Codex bundle command tokens must be exactly ${JSON.stringify(expectedTokens)}; found ${JSON.stringify(actualTokens)}`,
    ];
  }

  return [];
};

try {
  const { root } = parseArgs(process.argv.slice(2));
  const result = validateAllBundles(root);
  const errors = [...result.errors];
  const codexResult = validateBundleFile(root, developerDescriptorPath(root));

  if (codexResult.bundle) {
    errors.push(...validateReadme(root, codexResult.bundle));
  }

  if (errors.length > 0) {
    console.error("Errors:");

    for (const error of new Set(errors)) {
      console.error(`- ${error}`);
    }

    process.exitCode = 1;
  } else {
    let membershipCount = 0;

    for (const bundleFile of result.bundleFiles) {
      const relative = path.relative(root, bundleFile).split(path.sep).join("/");
      membershipCount += validateBundleFile(root, relative).bundle?.skills.length ?? 0;
    }

    console.log(
      `Validated ${result.bundleFiles.length} bundle(s) and ${membershipCount} explicit skill entries.`,
    );
  }
} catch (error) {
  console.error("Errors:");
  console.error(`- ${error.message}`);
  process.exitCode = 1;
}
