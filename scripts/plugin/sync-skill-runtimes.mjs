import { syncSkillRuntimes } from "../lib/skill-runtime-projections.mjs";

const args = process.argv.slice(2);

if (args.some((argument) => argument !== "--check")) {
  throw new Error("Usage: sync-skill-runtimes.mjs [--check]");
}

const errors = syncSkillRuntimes(process.cwd(), { check: args.includes("--check") });

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("Shared skill runtime projections match their canonical sources.");
}
