import fs from "node:fs";
import path from "node:path";
import { loadPluginCatalog } from "../lib/plugin-catalog.mjs";
import {
  developerBundleCommand,
  developerLocalRoutes,
  installHosts,
} from "../lib/plugin-installation.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const check = process.argv.includes("--check");
const catalog = loadPluginCatalog(root);
const fence = (commands) => `\`\`\`bash\n${commands.join("\n")}\n\`\`\``;
const row = (cells) => `| ${cells.join(" | ")} |`;
const table = (header, rows) =>
  [row(header), row(header.map(() => "---")), ...rows.map(row)].join("\n");

const sync = (file, blocks) => {
  const absolute = path.join(root, file);
  const previous = fs.readFileSync(absolute, "utf8");
  let next = previous;

  for (const [name, value] of Object.entries(blocks)) {
    const start = `<!-- plugin-facts:${name} -->`;
    const end = `<!-- /plugin-facts:${name} -->`;
    const opening = next.indexOf(start);
    const closing = next.indexOf(end);

    if (opening < 0 || closing < opening || next.indexOf(start, opening + start.length) !== -1) {
      throw new Error(`Invalid generated block ${name} in ${file}`);
    }

    const normalizeTable = (text) =>
      text
        .split("\n")
        .map((line) =>
          line
            .split("|")
            .map((cell) => cell.trim().replace(/^-{3,}$/u, "---"))
            .join("|"),
        )
        .join("\n");
    const current = next.slice(opening + start.length, closing).trim();

    if (value.startsWith("|") && normalizeTable(current) === normalizeTable(value)) {
      continue;
    }

    next = `${next.slice(0, opening)}${start}\n\n${value}\n\n${next.slice(closing)}`;
  }

  if (next !== previous && check) {
    throw new Error(`${file} generated facts are stale. Run pnpm run sync:plugin-docs.`);
  }

  if (next !== previous) {
    fs.writeFileSync(absolute, next);
  }
};

sync("README.md", {
  products: table(
    ["Plugin", "Choose"],
    [
      ...catalog.map(({ family, identities }) => [
        `[${identities[0].displayName}](plugin-sources/${family}/README.md)`,
        identities
          .map(({ displayName, shortDescription }) => `${displayName} · ${shortDescription}`)
          .join("<br>"),
      ]),
      [
        "[Individual skills](skills/README.md)",
        "One workflow with explicit host and installation scope",
      ],
    ],
  ),
});

for (const { family, identities } of catalog) {
  sync(`plugin-sources/${family}/README.md`, {
    distributions: table(
      ["Distribution", "Host", "Installation"],
      identities.flatMap((identity) =>
        identity.routes.map(({ guide, host, installationKind }) => [
          identity.displayName,
          installHosts[host],
          `[${installationKind.replaceAll("-", " ")}](docs/guide.md#${guide.sectionId})`,
        ]),
      ),
    ),
  });
}

const developer = catalog[0].identities[0];
const skills = developer.skillRefs.map(({ name }) => name);
sync(catalog[0].guidePath, {
  "codex-marketplace": fence(developerLocalRoutes[0].commands),
  "claude-package": fence(developerLocalRoutes[1].commands),
  "codex-bundle": fence([developerBundleCommand("codex", skills)]),
  "cursor-bundle": fence([developerBundleCommand("cursor", skills)]),
  "claude-bundle": fence([developerBundleCommand("claude-code", skills)]),
});
