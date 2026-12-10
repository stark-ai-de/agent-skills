import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const firstPartyRoots = [
  ".github",
  "docs/listing/openai/review-video",
  "scripts",
  "packages",
  "site",
  "skills",
  "incubator",
  "skill-evals",
];

export const runFixture = (sources) => {
  const directory = mkdtempSync(path.join(tmpdir(), "agent-skills-quality-"));

  try {
    for (const root of firstPartyRoots) {
      mkdirSync(path.join(directory, root), { recursive: true });
    }

    for (const [name, source] of Object.entries(sources)) {
      mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
      writeFileSync(path.join(directory, name), source);
    }

    for (const name of ["oxlint", "oxfmt"]) {
      const target = new URL(`../../${name}.config.mjs`, import.meta.url).href;
      writeFileSync(
        path.join(directory, `${name}.config.mjs`),
        `import config from ${JSON.stringify(target)};\n\nexport default { ...config };\n`,
      );
    }

    const report = new URL("report.mjs", import.meta.url).href;

    return spawnSync(
      "node",
      [
        "--input-type=module",
        "--eval",
        `import { collectFindings } from ${JSON.stringify(report)}; console.log(JSON.stringify(collectFindings()));`,
      ],
      {
        cwd: directory,
        encoding: "utf-8",
        timeout: 30_000,
        maxBuffer: 4 * 1024 * 1024,
      },
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};
