import { walkFiles } from "../lib/source-walk.mjs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();

function check(command, args) {
  execFileSync(command, args, { cwd: root, stdio: "inherit" });
}

const nodeScripts = [
  ...walkFiles(path.join(root, "scripts"), (file) => file.endsWith(".mjs")),
  ...walkFiles(path.join(root, "skills"), (file) => file.endsWith(".mjs")),
  ...walkFiles(path.join(root, "incubator"), (file) => file.endsWith(".mjs")),
]
  .map((file) => path.relative(root, file))
  .sort();
const shellScripts = [
  ...walkFiles(path.join(root, "skills"), (file) => file.endsWith(".sh")),
  ...walkFiles(path.join(root, "incubator"), (file) => file.endsWith(".sh")),
]
  .map((file) => path.relative(root, file))
  .sort();

for (const script of nodeScripts) check("node", ["--check", script]);
for (const script of shellScripts) check("bash", ["-n", script]);
check(process.execPath, ["scripts/validation/smoke-install-contract.test.mjs"]);

console.log(
  `Validated syntax for ${nodeScripts.length} JavaScript script(s) and ${shellScripts.length} shell script(s).`,
);
