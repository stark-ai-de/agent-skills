const printClassification = function printClassification(item) {
  console.log(
    `- ${item.path}: ${item.exists ? item.classification : "absent"}`,
  );

  if (item.move_action) {
    console.log(`  action: ${item.move_action}`);
  }

  if (item.diff?.status) {
    console.log(`  installed diff: ${item.diff.status}`);
  }

  const drift =
    item.template_checks?.filter((check) => check.status !== "matched") || [];

  if (drift.length) {
    console.log(`  template drift: ${drift.length} file(s)`);
  }
};

const printClassifications = function printClassifications(classifications) {
  console.log("Classifications:");

  for (const item of classifications) {
    printClassification(item);
  }
};

const printWorkspace = function printWorkspace(workspace) {
  console.log(`- ${workspace.skill}: ${workspace.move_action}`);

  if (workspace.manifest) {
    console.log(`  manifest: ${workspace.manifest.status}`);
  }

  if (workspace.run_summaries.count) {
    console.log(
      `  summaries: ${workspace.run_summaries.count}, regressing test runs: ${workspace.run_summaries.regressing_runs}`,
    );
  }

  if (workspace.run_summaries.discovery.status !== "complete") {
    console.log(
      "  summary discovery: incomplete (bounded scan limit reached)",
    );
  }
};

const printWorkspaces = function printWorkspaces(report) {
  if (!report.workspaces.length) {
    return;
  }

  console.log("");
  console.log("Workspaces:");

  for (const workspace of report.workspaces) {
    printWorkspace(workspace);
  }
};

export const printHuman = function printHuman(report) {
  console.log("SkillOpt local artifact audit");
  console.log(
    `- Target skill: ${report.target_skill || "all discovered workspaces"}`,
  );
  console.log(`- .agents present: ${report.agents_present ? "yes" : "no"}`);
  console.log("");
  printClassifications(report.classifications);
  printWorkspaces(report);

  if (report.recommendations.length) {
    console.log("");
    console.log("Recommendations:");

    for (const recommendation of report.recommendations) {
      console.log(`- ${recommendation}`);
    }
  }
};
