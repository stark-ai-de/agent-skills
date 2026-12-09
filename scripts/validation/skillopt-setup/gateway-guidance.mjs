import fs from "node:fs";
import path from "node:path";

export const validateGatewayOwnershipGuidance = (root, skillRoot, assertFile, assertIncludes) => {
  const reference = path.join(skillRoot, "references/local-openai-gateway.md");
  const runbook = path.join(skillRoot, "references/runbook.md");

  const evalCase = path.join(
    root,
    "skill-evals/skillopt-setup/cases/local-gateway-ownership-and-extraction.md",
  );

  assertFile(reference);
  assertFile(runbook);
  assertFile(evalCase);

  const referenceText = fs.readFileSync(reference, "utf-8");
  const runbookText = fs.readFileSync(runbook, "utf-8");
  const evalText = fs.readFileSync(evalCase, "utf-8");

  for (const [name, text] of [
    ["local-openai-gateway reference", referenceText],
    ["runbook", runbookText],
    ["gateway ownership eval", evalText],
  ]) {
    assertIncludes(name, text, "skillopt-setup");
    assertIncludes(name, text, "second independent consumer");
    assertIncludes(name, text, "fail-closed");
    assertIncludes(name, text, "loopback-only");
    assertIncludes(name, text, "OS/container");
  }

  for (const [name, text] of [
    ["local-openai-gateway reference", referenceText],
    ["gateway ownership eval", evalText],
  ]) {
    assertIncludes(
      name,
      text,
      "filesystem, process, tool, network, and inherited-environment isolation",
    );
  }

  assertIncludes("local-openai-gateway reference", referenceText, "/v1/chat/completions");
  assertIncludes("local-openai-gateway reference", referenceText, "infrastructure source of truth");
};
