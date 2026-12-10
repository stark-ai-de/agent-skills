export const printContextRisks = function printContextRisks(
  label,
  { findings, truncated },
  maxFindings,
) {
  if (findings.length === 0) {
    console.log(`No ${label} context risks found.`);

    return;
  }

  console.log(`${label} context risks found: ${findings.length}`);

  for (const finding of findings) {
    console.log(
      `${finding.id} ${finding.relative_path}:${finding.line} ${finding.categories.join(",")} ${finding.redacted_line}`,
    );
  }

  if (truncated) {
    console.log(`Findings truncated at ${maxFindings}.`);
  }
};
