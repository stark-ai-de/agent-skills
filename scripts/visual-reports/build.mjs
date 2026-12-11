// SPDX-License-Identifier: Apache-2.0
// Maintenance-only builder. pnpm owns dependency resolution; Bun bundles for Node.
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { collectNotices } from "./build-notices.mjs";
import { loadIcons, selected } from "./build-icons.mjs";
import { load } from "js-yaml";

const root = process.cwd();
const skill = path.join(root, "skills/engineering-workflows/visual-reports");

const output = path.join(skill, "assets/vendor");

await fs.mkdir(output, { recursive: true });

const result = await Bun.build({
  entrypoints: [path.join(skill, "scripts/lib/generator-entry.mjs")],
  target: "node",
  format: "esm",
  minify: true,
  sourcemap: "none",
  naming: "generator.mjs",
  outdir: output,
});

if (!result.success) {
  throw new Error(result.logs.join("\n"));
}

const icons = await loadIcons();

await fs.writeFile(
  path.join(output, "icons.mjs"),
  `// Generated Lucide subset; see NOTICE.txt.\nexport const icons = Object.freeze(${JSON.stringify(icons, null, 2)});\n`,
);

const roots = [
  "beautiful-mermaid",
  "unified",
  "remark-parse",
  "remark-gfm",
  "remark-directive",
  "@lucide/icons",
];

const lock = load(await fs.readFile(path.join(root, "pnpm-lock.yaml"), "utf-8"));

const { dependencies, notices } = await collectNotices(roots, root, lock);

await fs.writeFile(
  path.join(output, "NOTICE.txt"),
  `Bundled dependencies retain their original licenses. Original report code is Apache-2.0.\n\n${notices.toSorted().join("\n\n")}`,
);

const digests = await Promise.all(
  ["generator.mjs", "icons.mjs", "NOTICE.txt"].map(async (name) => {
    const bytes = await fs.readFile(path.join(output, name));

    return [name, createHash("sha256").update(bytes).digest("hex")];
  }),
);

const files = Object.fromEntries(digests);

await fs.writeFile(
  path.join(output, "manifest.json"),
  `${JSON.stringify(
    {
      schemaVersion: 1,
      builder: `Bun ${Bun.version}`,
      dependencies: [...dependencies.values()].toSorted((a, b) => a.name.localeCompare(b.name)),
      icons: selected,
      files,
    },
    null,
    2,
  )}\n`,
);

console.log(
  `Bundled generator, ${selected.length} icons and ${dependencies.size} dependency notices.`,
);
