import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";

const env = { ...process.env };

delete env.OPENAI_APPS_CHALLENGE;

delete env.FOCUS_OPENAI_APPS_CHALLENGE;

delete env.DEVELOPER_OPENAI_APPS_CHALLENGE;

for (const [name, command] of [
  ["@stark-ai-de/bionic-reading", "build"],
  ["@stark-ai/focus-mcp", "build"],
  ["@stark-ai/skill-metadata-mcp", "build:http"],
]) {
  execFileSync("pnpm", ["--filter", name, "run", command], { env, stdio: "inherit" });
}

const output = "dist/mcp-hosting";

// Every deployable file must come from this build's explicit public asset list.
rmSync(output, { recursive: true, force: true });

mkdirSync(`${output}/review/developer-tools/v1`, { recursive: true });

mkdirSync(`${output}/review/focus/0.1.5`, { recursive: true });

cpSync("packages/focus-explorer/dist", `${output}/explorer`, { recursive: true });

for (const name of [
  "walkthrough.mp4",
  "walkthrough-remotion.mp4",
  "captions.vtt",
  "transcript.txt",
]) {
  copyFileSync(
    `docs/listing/openai/review-video/site/${name}`,
    `${output}/review/developer-tools/v1/${name}`,
  );
}

for (const name of ["walkthrough.mp4", "captions-en.vtt", "transcript-en.txt"]) {
  copyFileSync(
    `docs/listing/openai/review-video/site/focus/0.1.5/${name}`,
    `${output}/review/focus/0.1.5/${name}`,
  );
}

writeFileSync(
  `${output}/index.html`,
  "<!doctype html><meta charset=utf-8><title>stark AI MCP</title><h1>stark AI MCP</h1>\n",
);
