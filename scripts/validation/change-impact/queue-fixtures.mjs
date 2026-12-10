import assert from "node:assert/strict";
import path from "node:path";
import { queue, report } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/review.mjs";
import { createFixture } from "./evaluate.mjs";
import { loadCases } from "./evaluation-datasets.mjs";

const checkPreference = (check, { packet, ranking }) =>
  check(
    "mandatory source precedes provider preference and pending coverage stays explicit",
    () => {
      const first = queue({ packet, ranking, limit: 1 });
      assert.equal(first.items[0].candidate.path, "src/projects.mjs");
      assert.equal(first.items[0].mandatory, true);
      assert.equal(first.coverage.pendingPairs, packet.candidates.length);
      assert.equal(first.coverage.remainingAfterBatch, packet.candidates.length - 1);
      assert.ok(!JSON.stringify(first).includes(packet.options.root));

      const selected = queue({
        packet,
        ranking,
        requiredPaths: ["docs/onboarding.de.md"],
        limit: 2,
      });

      assert.ok(selected.items.some((item) => item.candidate.path === "docs/onboarding.de.md"));
      assert.throws(() => queue({ packet, ranking, requiredPaths: ["outside.txt"] }));
    },
  );

const checkConfirmation = (check, { packet, ranking }) =>
  check(
    "accumulated confirmations allow continued batches without forgetting unresolved pairs",
    () => {
      const confirmations = [];
      let result;

      while ((result = queue({ packet, ranking, confirmations, limit: 3 })).items.length) {
        for (const item of result.items) {
          confirmations.push({
            candidateId: item.candidate.id,
            contractId: item.contractId,
            status: "dismissed",
            quote: item.candidate.content,
            reason: "Synthetic test witness: all collected artifacts were inspected.",
          });
        }
      }

      assert.ok(confirmations.length > 10);
      assert.equal(report({ packet, ranking, confirmations }).status, "reviewed");
      confirmations[0].status = "unresolved";
      assert.equal(
        queue({ packet, ranking, confirmations, limit: 1 }).items[0].candidate.id,
        confirmations[0].candidateId,
      );
      assert.equal(report({ packet, ranking, confirmations }).status, "incomplete");
    },
  );

const checkProvenance = (check, { packet, ranking }) =>
  check("queue and reporting refuse fabricated ranking provenance", () => {
    const invalid = { ...ranking, records: [], errors: [{ reason: "request-budget" }] };
    assert.throws(() => queue({ packet, ranking: invalid }));
    assert.throws(() => report({ packet, ranking: invalid }));
    assert.throws(() => queue({ packet, preferredCandidateIds: ["unknown"] }));
  });

const checkAnchors = (check, { temporary }) =>
  check(
    "large evidence files prioritize exact anchors with conservative ambiguous fallback",
    () => {
      for (const kind of ["exact", "cross-chunk", "repeated"]) {
        const testCase = structuredClone(loadCases().cases[0]);
        const evidence = testCase.contracts[0].evidence.find((entry) => entry.side === "after");
        const source = testCase.afterFiles[evidence.path];
        testCase.afterFiles[evidence.path] =
          `${Array.from({ length: 81 }, (_, i) => `// context ${i}`).join("\n")}\n${source}`;

        if (kind === "cross-chunk") {
          evidence.quote = "// context 79\n// context 80";
        }

        if (kind === "repeated") {
          evidence.quote = "// shared context";
          testCase.afterFiles[evidence.path] = testCase.afterFiles[evidence.path]
            .replace("// context 0\n", "// shared context\n")
            .replace("// context 40\n", "// shared context\n");
        }

        const fixture = createFixture(testCase, path.join(temporary, `anchors-${kind}`));
        const batch = queue({ packet: fixture.packet, limit: 50 });
        const mandatory = batch.items.filter((item) => item.mandatory);
        const sourceItems = batch.items.filter((item) => item.candidate.path === evidence.path);
        assert.ok(sourceItems.length > 1);

        if (kind === "exact") {
          assert.equal(mandatory.length, 1);
          assert.ok(mandatory[0].candidate.content.includes(evidence.quote));
          assert.equal(
            queue({
              packet: fixture.packet,
              requiredPaths: [evidence.path],
              limit: 50,
            }).items.filter((item) => item.mandatory).length,
            sourceItems.length,
          );
        } else {
          assert.equal(mandatory.length, sourceItems.length);
        }
      }
    },
  );

const checkOverrides = (check, { temporary }) =>
  check("overriding repository instructions remain mandatory before preferred candidates", () => {
    const [testCase] = loadCases().cases;
    const instruction = { "nested/AGENTS.override.md": "Inspect the local consumer contract.\n" };

    const fixture = createFixture(
      {
        ...testCase,
        beforeFiles: { ...testCase.beforeFiles, ...instruction },
        afterFiles: { ...testCase.afterFiles, ...instruction },
      },
      path.join(temporary, "override-instructions"),
    );

    const preferredCandidate = fixture.packet.candidates.find(
      (candidate) => candidate.path === "tools/import.mjs",
    );

    const batch = queue({
      packet: fixture.packet,
      preferredCandidateIds: [preferredCandidate.id],
      limit: 2,
    });

    assert.ok(batch.items.every((item) => item.mandatory));
    assert.ok(batch.items.some((item) => item.candidate.path === "nested/AGENTS.override.md"));
  });

export const checkQueueOperations = (check, context) => {
  checkPreference(check, context);
  checkConfirmation(check, context);
  checkProvenance(check, context);
  checkAnchors(check, context);
  checkOverrides(check, context);
};
