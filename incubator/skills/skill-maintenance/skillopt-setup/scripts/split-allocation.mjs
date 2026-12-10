import { isNoneAssertion as isNoneBullet } from "./eval-markdown.mjs";

import { groupItems } from "./split-group-membership.mjs";
import { heldoutFloorFor, targetSplitCounts } from "./split-allocation-targets.mjs";

const seededShuffle = function seededShuffle(items, seed) {
  let state = seed;

  const random = function random() {
    state = (1_664_525 * state + 1_013_904_223) % 0x1_00_00_00_00;

    return state / 0x1_00_00_00_00;
  };

  const copy = [...items];

  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  return copy;
};

export const hasVisualAssertions = function hasVisualAssertions(item) {
  return (item.visual_assertions || []).some((assertion) => !isNoneBullet(assertion));
};

const nextStates = function nextStates(states, group, itemCount) {
  const visual = group.some(hasVisualAssertions);
  const next = new Map();

  for (const [key, assignment] of states) {
    const [val, test, valVisual, testVisual] = key.split(",").map(Number);

    for (const [choice, nextVal, nextTest, nextValVisual, nextTestVisual] of [
      ["r", val, test, valVisual, testVisual],
      ["v", val + group.length, test, valVisual || Number(visual), testVisual],
      ["e", val, test + group.length, valVisual, testVisual || Number(visual)],
    ]) {
      if (nextVal + nextTest > itemCount - 1) {
        continue;
      }

      const nextKey = `${nextVal},${nextTest},${nextValVisual},${nextTestVisual}`;

      if (!next.has(nextKey)) {
        next.set(nextKey, assignment + choice);
      }
    }
  }

  return next;
};

const scoreCandidate = function scoreCandidate(key, assignment, { itemCount, targets, floor }) {
  const [val, test, valVisual, testVisual] = key.split(",").map(Number);
  const train = itemCount - val - test;

  return {
    assignment,
    deficit: Math.max(0, floor - val) + Math.max(0, floor - test),
    visual: valVisual + testVisual,
    distance:
      Math.abs(train - targets.train) + Math.abs(val - targets.val) + Math.abs(test - targets.test),
    imbalance: Math.abs(val - test),
  };
};

const compareCandidates = function compareCandidates(left, right) {
  return (
    left.deficit - right.deficit ||
    right.visual - left.visual ||
    left.distance - right.distance ||
    left.imbalance - right.imbalance ||
    left.assignment.localeCompare(right.assignment)
  );
};

const chooseAssignment = function chooseAssignment(groups, itemCount, ratios) {
  let states = new Map([["0,0,0,0", ""]]);

  for (const group of groups) {
    states = nextStates(states, group, itemCount);
  }

  const context = {
    itemCount,
    targets: targetSplitCounts(itemCount, ratios),
    floor: heldoutFloorFor(itemCount),
  };

  let best = null;

  for (const [key, assignment] of states) {
    const candidate = scoreCandidate(key, assignment, context);

    if (!best || compareCandidates(candidate, best) < 0) {
      best = candidate;
    }
  }

  return best?.assignment || "";
};

export const buildSplits = function buildSplits(items, args) {
  const groups = seededShuffle(groupItems(items), args.seed);
  const assignment = chooseAssignment(groups, items.length, args);
  const splitByChoice = { r: "train", v: "val", e: "test" };
  const splits = { train: [], val: [], test: [] };

  for (const [index, group] of groups.entries()) {
    splits[splitByChoice[assignment[index]] || "train"].push(...group);
  }

  return splits;
};
