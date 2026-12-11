import { fail } from "./export-errors.mjs";

export const usage = function usage() {
  return `Usage: node export-readme-logo-animation.mjs --root <repository> --recipe <relative.mjs> [options]

Export a static PNG and animated GIF from a trusted, repository-owned JavaScript recipe.
The recipe, canonical SVG, and output paths must remain inside the declared repository root.

Options:
  --root PATH       Existing repository root
  --recipe PATH     Root-relative .mjs recipe module
  --check           Validate the recipe and every frame without exporter-controlled writes
  --replace         Replace existing outputs only after both new artifacts validate
  --json            Emit one deterministic JSON object
  -h, --help        Show this help

The exporter runs rsvg-convert and ffmpeg but never installs them. Inspect the skill's
references/local-tooling.md and obtain approval before installing a missing command.

Exit codes: 0=checked/exported; 1=invalid recipe/export failure; 2=usage or I/O failure.`;
};

const requiredValue = function requiredValue(argv, index, option) {
  const value = argv[index];

  if (!value || value.startsWith("--")) {
    fail("MISSING_OPTION_VALUE", `${option} requires a value`, "usage");
  }

  return value;
};

const valueOptions = new Map([
  ["--root", "root"],
  ["--recipe", "recipe"],
]);

const flags = new Map([
  ["--check", "check"],
  ["--json", "json"],
  ["--replace", "replace"],
  ["--help", "help"],
  ["-h", "help"],
]);

export const parseArgs = function parseArgs(argv) {
  const args = { check: false, json: false, replace: false };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    const option = valueOptions.get(argument);
    const flag = flags.get(argument);

    if (option) {
      index += 1;
      args[option] = requiredValue(argv, index, argument);
    } else if (flag) {
      args[flag] = true;
    } else {
      fail("UNKNOWN_OPTION", "unknown option", "usage");
    }
  }

  return args;
};
