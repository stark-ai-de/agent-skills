import * as fs from "node:fs/promises";

export const writeAssessorRunner = async ({ runner, inherited, checkpoint, starts }) => {
  await fs.writeFile(
    runner,
    `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args.includes("--help")) {
  console.log("--ignore-user-config --skip-git-repo-check");
} else if (args[0] === "mcp") {
  const unsafe = fs.existsSync(${JSON.stringify(inherited)}) || fs.existsSync(".codex");
  console.log(JSON.stringify(unsafe ? [{enabled: true}] : []));
} else {
  const old = JSON.parse(fs.readFileSync(${JSON.stringify(checkpoint)},"utf8"));
  fs.appendFileSync(${JSON.stringify(starts)}, JSON.stringify({args, cwd:process.cwd(), before:old["repo-one"]}) + "\\n");
  fs.writeFileSync(args[args.indexOf("--output-last-message")+1], JSON.stringify({
    candidates: [{file:"notes.md",symbol:"invalid",startLine:1,endLine:1}],
  }));
}
`,
    { mode: 0o700 },
  );
};
