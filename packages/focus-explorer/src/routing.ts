import type { Facts } from "./facts";
import type { Tree } from "./tree-types";

const outcomes = [
  "reader",
  "reader-text",
  "exact",
  "artifact",
  "manual",
  "normal",
  "standard",
  "detail",
  "caveman",
  "handoff",
  "ultracave",
] as const;

type Outcome = (typeof outcomes)[number];

interface Step {
  id: string;
  matched: boolean;
  target: string;
}

const outcomeFor = (id: string) => outcomes.find((outcome) => id === `@${outcome}`);

export const validateTree = (tree: Tree) => {
  const rules = new Map(tree.rules.map((rule) => [rule.id, rule]));
  const active = new Set<string>();
  const visited = new Set<string>();

  if (rules.size !== tree.rules.length || tree.rules.some(({ id }) => id.startsWith("@"))) {
    throw new Error("Invalid or duplicate rule ID");
  }

  const visit = (id: string) => {
    if (outcomeFor(id) || visited.has(id)) {
      return;
    }

    if (active.has(id)) {
      throw new Error(`Cycle: ${id}`);
    }

    const rule = rules.get(id);

    if (!rule) {
      throw new Error(`Unknown target: ${id}`);
    }

    active.add(id);
    visit(rule.yes);
    visit(rule.no);
    active.delete(id);
    visited.add(id);
  };

  visit(tree.start);

  if (visited.size !== rules.size) {
    throw new Error("Unreachable rule");
  }
};

const trace = (tree: Tree, facts: Facts) => {
  const rules = new Map(tree.rules.map((rule) => [rule.id, rule]));
  const steps: Step[] = [];
  let id = tree.start;

  while (!id.startsWith("@")) {
    const rule = rules.get(id);

    if (!rule || steps.length >= rules.size) {
      throw new Error(`Invalid path: ${id}`);
    }

    const matched = rule.when.every(([fact, value]) => facts[fact] === value);
    const target = matched ? rule.yes : rule.no;

    steps.push({ id, matched, target });
    id = target;
  }

  const outcome = outcomeFor(id);

  if (!outcome) {
    throw new Error(`Unknown outcome: ${id}`);
  }

  return { outcome, steps };
};

const presentation = (outcome: Outcome, facts: Facts) => {
  const reader = outcome === "reader" || outcome === "reader-text";

  const prose =
    facts.audience === "human" && ["prose", "artifact-explanation"].includes(facts.format);

  return {
    bionic: reader || (prose && facts.bionic === "on"),
    ponytail: facts.coding && !reader ? facts.ponytail : "off",
  };
};

export const evaluate = (tree: Tree, facts: Facts) => {
  const result = trace(tree, facts);

  return {
    ...result,
    profile: result.outcome === "manual" ? facts.profile : result.outcome,
    ...presentation(result.outcome, facts),
  };
};

export const firstDifference = (
  reference: ReturnType<typeof evaluate>,
  candidate: ReturnType<typeof evaluate>,
) => {
  const index = reference.steps.findIndex((step, i) => {
    const other = candidate.steps[i];

    return step.id !== other?.id || step.matched !== other.matched || step.target !== other.target;
  });

  if (index !== -1) {
    return index;
  }

  return reference.steps.length === candidate.steps.length ? undefined : reference.steps.length;
};
