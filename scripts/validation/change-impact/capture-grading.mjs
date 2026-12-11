import Ajv2020 from "ajv/dist/2020.js";

const isString = new Ajv2020().compile({ type: "string" });

const isConfirmedFinding = function isConfirmedFinding(finding, source, expected) {
  return Boolean(
    expected &&
    isString(finding.quote) &&
    finding.quote.trim() &&
    source?.includes(finding.quote) &&
    finding.quote.includes(expected.quote) &&
    finding.rationale?.trim(),
  );
};

export const scoreFindings = function scoreFindings(capture, testCase, expected, packet) {
  const seen = new Set();
  const found = new Set();
  let falsePositives = 0;
  let duplicates = 0;

  for (const finding of capture.findings) {
    const key = `${finding.contractId}:${finding.path}`;

    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }

    seen.add(key);
    const source = testCase.afterFiles[finding.path];

    const match = expected.findings.find(
      (entry) => entry.contractId === finding.contractId && entry.path === finding.path,
    );

    if (isConfirmedFinding(finding, source, match)) {
      found.add(key);
    } else {
      falsePositives += 1;
    }
  }

  const collected = expected.findings.filter((finding) =>
    packet.candidates.some(
      (candidate) => candidate.path === finding.path && candidate.content.includes(finding.quote),
    ),
  ).length;

  return {
    truePositives: found.size,
    falsePositives,
    falseNegatives: expected.findings.length - found.size,
    duplicates,
    expected: expected.findings.length,
    collectedReferences: collected,
    collectionMisses: expected.findings.length - collected,
    confirmedKeys: [...found].toSorted(),
  };
};
