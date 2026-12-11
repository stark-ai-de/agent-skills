import { commandSafetyFindings } from "./command-safety.mjs";
import { fencedBlocks } from "./markdown-fences.mjs";

const requiredFindings = [
  "pipe-to-shell",
  "pipe-to-powershell",
  "download-to-powershell-expression",
  "download-to-shell-execution",
  "unpinned-ast-grep-mcp-git-source",
];

export const runtimeCommandErrors = (blocks) =>
  blocks.flatMap((block, index) => {
    const suffix = block.language ? ` (${block.language})` : "";
    const label = `runtime code block ${index + 1}${suffix}`;
    const errors = block.unclosed ? [`${label}: unclosed Markdown fence`] : [];
    const findings = commandSafetyFindings(block.body, block.language);

    return [...errors, ...findings.map((finding) => `${label}: unsafe command pattern ${finding}`)];
  });

const inspectFixture = (fixture) => {
  const blocks = fencedBlocks(String(fixture.snippet ?? ""));
  const findings = blocks.flatMap((block) => commandSafetyFindings(block.body, block.language));

  return { name: fixture.name, blocks, findings };
};

const duplicateNameErrors = (name, names) => {
  const duplicate = names.has(name);
  names.add(name);

  return duplicate ? [`duplicate fixture name ${name}`] : [];
};

const unsafeErrors = (fixture, names) => {
  const { name, findings } = inspectFixture(fixture);
  const errors = [];

  if (!name || !fixture.finding || !findings.includes(fixture.finding)) {
    errors.push(
      `unsafe fixture ${name || "<unnamed>"} did not produce ${fixture.finding || "a named finding"}`,
    );
  }

  return [...errors, ...duplicateNameErrors(name, names)];
};

const safeErrors = (fixture, names) => {
  const { name, blocks, findings } = inspectFixture(fixture);
  const errors = [];

  if (!name || blocks.length === 0 || findings.length > 0) {
    errors.push(
      `safe fixture ${name || "<unnamed>"} produced ${findings.join(", ") || "no fenced block"}`,
    );
  }

  return [...errors, ...duplicateNameErrors(name, names)];
};

export const commandFixtureErrors = (path, fixtures) => {
  if (!fixtures) {
    return [];
  }

  const { unsafe, safe } = fixtures;

  if (!Array.isArray(unsafe) || !Array.isArray(safe)) {
    return [`${path}: expected unsafe and safe arrays`];
  }

  if (unsafe.length === 0 || safe.length === 0) {
    return [`${path}: unsafe and safe fixture arrays must both be non-empty`];
  }

  const names = new Set();
  const covered = new Set(unsafe.map((fixture) => fixture.finding));

  const failures = [
    ...unsafe.flatMap((fixture) => unsafeErrors(fixture, names)),
    ...safe.flatMap((fixture) => safeErrors(fixture, names)),
    ...requiredFindings
      .values()
      .filter((finding) => !covered.has(finding))
      .map((finding) => `missing unsafe fixture coverage for ${finding}`),
  ];

  return failures.map((failure) => `${path}: ${failure}`);
};
