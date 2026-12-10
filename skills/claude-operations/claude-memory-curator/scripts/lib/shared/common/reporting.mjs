export const printJson = function printJson(payload) {
  console.log(JSON.stringify(payload, null, 2));
};

const summarize = function summarize(findings) {
  const counts = {};

  for (const finding of findings) {
    for (const category of finding.categories) {
      counts[category] = (counts[category] ?? 0) + 1;
    }
  }

  return counts;
};

export const scanPayload = (files, { findings, filesScanned, truncated }, maxFindings) => ({
  files_considered: files.length,
  files_scanned: filesScanned,
  max_findings: maxFindings,
  truncated,
  findings_count: findings.length,
  summary_by_category: summarize(findings),
  findings,
});
