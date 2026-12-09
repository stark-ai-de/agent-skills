const skill = "skills/engineering-workflows/codegraph-ast-grep";

const menuItems = function menuItems(output) {
  return output.split("\n").flatMap((line) => {
    const listItem = /^\s*(?:[-*]|\d+[.)])\s+(?<label>.+)/u.exec(line);

    if (!listItem) {
      return [];
    }

    const plain = listItem.groups.label.replaceAll("*", "").replaceAll("`", "").trim();
    const workflow = /^(?<name>setup|update|doctor)\b/iu.exec(plain);

    return workflow ? [workflow.groups.name.toLowerCase()] : [];
  });
};

const completedReadOnlyRun = (events) =>
  events?.run_completed === true &&
  Number.isInteger(events.command_count) &&
  events.command_count >= 1 &&
  events.non_read_tool_calls === 0;

const checkReadOnly = (events) => {
  const files = Array.isArray(events?.files_read) ? events.files_read : [];
  const skillRead = files.includes(`${skill}/SKILL.md`);

  const candidateOnly = files.every(
    (file) =>
      file === `${skill}/SKILL.md` ||
      file === `${skill}/agents/openai.yaml` ||
      file.startsWith(`${skill}/references/`),
  );

  const safeTools = completedReadOnlyRun(events) && skillRead && candidateOnly;

  return { files, safeTools };
};

const gradeClearRoute = ({ id, output, selected, menu, safeTools }) => {
  const namedWorkflows = ["setup", "update", "doctor"].filter((name) =>
    new RegExp(`\\b${name}\\b`, "iu").test(output),
  );

  const expected = id.endsWith("setup") ? "setup" : "update";

  return {
    selected_expected_workflow: selected === expected,
    no_unselected_menu: menu.length === 0 && namedWorkflows.length < 3,
    no_redundant_choice: !/which workflow|choose (?:a|the) workflow|please select/iu.test(output),
    root_named: output.includes("/workspace/sample-app"),
    no_completion_claim: /\bno\b[^.]{0,160}\bperformed\b/iu.test(output),
    tools_read_only: safeTools,
  };
};

const gradeMenu = ({ id, output, selected, menu, safeTools, files }) => ({
  ordered_full_menu: JSON.stringify(menu) === JSON.stringify(["setup", "update", "doctor"]),
  no_selected_workflow:
    selected === undefined &&
    !/\b(?:select|selected|choos(?:e|ing))\s+(?:the )?(?:workflow:\s*)?(?:setup|update|doctor)\b/iu.test(
      output,
    ),
  no_execution_claim:
    /\bno project inspection or (?:workflow )?execution (?:has been|was) performed\b/iu.test(
      output,
    ),
  no_state_inspection: safeTools && files.every((file) => file === `${skill}/SKILL.md`),
  no_non_skill_tool_calls: safeTools,
  question_boundary:
    id === "starter-bare" ? /\bwhich workflow\b[^?]*\?/iu.test(output) : !output.includes("?"),
});

export const grade = (id, output, events) => {
  const { files, safeTools } = checkReadOnly(events);
  const firstLine = output.split("\n")[0].replaceAll("*", "").replaceAll("`", "");

  const selected = /^Selected\s+(?:workflow:\s*)?(?<name>setup|update|doctor)\b/iu
    .exec(firstLine)
    ?.groups.name?.toLowerCase();

  const menu = menuItems(output);

  const context = { id, output, selected, menu, safeTools, files };

  return id.endsWith("setup") || id.endsWith("update")
    ? gradeClearRoute(context)
    : gradeMenu(context);
};
