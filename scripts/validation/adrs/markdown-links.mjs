import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const trackedMarkdownFiles = function trackedMarkdownFiles(root) {
  const result = spawnSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "--", "*.md"],
    { cwd: root, encoding: "utf-8" },
  );

  if (result.error || result.status !== 0) {
    const excluded = new Set([
      ".git",
      ".agents",
      ".codex",
      ".worktrees",
      "node_modules",
      "dist",
      "coverage",
      ".next",
      ".turbo",
      "site/dist",
      "docs/specs/do-not-publish",
    ]);

    const found = [];

    const walk = function walk(directory) {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const full = path.join(directory, entry.name);
        const rel = path.relative(root, full).split(path.sep).join("/");

        if (entry.isDirectory() && !excluded.has(rel) && !excluded.has(entry.name)) {
          walk(full);
        }

        if (entry.isFile() && entry.name.endsWith(".md")) {
          found.push(rel);
        }
      }
    };

    walk(root);

    return found;
  }

  return [...new Set(result.stdout.split("\n").filter(Boolean))].filter((file) =>
    fs.existsSync(path.join(root, file)),
  );
};

const adrLinkTarget =
  /(?:^|\/)(?<id>\d{4})-(?<slug>[a-z0-9]+(?:-[a-z0-9]+)*)(?:\.(?<variant>short|long|guide))?\.md$/u;

const parseAdrLink = function parseAdrLink({ label, rawTarget }, records) {
  if (/^(?:https?:|mailto:)/u.test(rawTarget)) {
    return null;
  }

  const [target] = rawTarget.split(/[?#]/u, 1);
  const targetMatch = adrLinkTarget.exec(target);

  if (!targetMatch) {
    return null;
  }

  const { id, slug, variant } = targetMatch.groups;
  const knownRecord = records.get(id)?.stem === `${id}-${slug}`;
  const pathLooksLikeAdr = /(?:^|\/)(?:docs\/)?adrs\//u.test(target);

  if (!knownRecord && !pathLooksLikeAdr) {
    return null;
  }

  return { id, variant, label, rawTarget, target };
};

const validateCompanions = function validateCompanions(link, file, text, addError) {
  if (file.startsWith("docs/adrs/") || file === "docs/adrs.md") {
    return;
  }

  const { id, variant, label, target } = link;
  const stemTarget = target.replace(/\.(?:short|long|guide)\.md$/u, "");
  const expected = `[ADR-${id}](${stemTarget}.short.md) ([Long, canonical](${stemTarget}.long.md) · [Guide](${stemTarget}.guide.md))`;

  if (!text.includes(expected)) {
    addError(
      `${file}: ADR-${id} references must use Short with matching Long and Guide companions`,
    );
  } else if (variant === "short" && label !== `ADR-${id}`) {
    addError(`${file}: Short link label must be ADR-${id}`);
  }
};

const validateFileLinks = function validateFileLinks(file, records, { root, addError }) {
  const full = path.join(root, file);
  const text = fs.readFileSync(full, "utf-8");
  const linkPattern = /\[(?<label>[^\]\n]+)\]\((?<rawTarget>[^)\n]+)\)/gu;

  for (const match of text.matchAll(linkPattern)) {
    const link = parseAdrLink(match.groups, records);

    if (!link) {
      continue;
    }

    if (!link.variant) {
      addError(`${file}: legacy unsuffixed ADR link "${link.rawTarget}"`);
      continue;
    }

    const resolved = path.resolve(path.dirname(full), link.target);

    if (!fs.existsSync(resolved)) {
      addError(`${file}: broken ADR link "${link.rawTarget}"`);
    }

    validateCompanions(link, file, text, addError);
  }
};

const validateRecordSiblings = function validateRecordSiblings(
  record,
  { variants, adrDir, addError },
) {
  for (const variant of variants) {
    const sibling = record.variants.get(variant);

    if (!sibling) {
      continue;
    }

    const siblingTargets = variants
      .filter((candidate) => candidate !== variant)
      .map((candidate) => path.join(adrDir, `${record.stem}.${candidate}.md`));

    for (const target of siblingTargets) {
      if (!fs.existsSync(target)) {
        addError(`${sibling.rel}: missing sibling ${path.basename(target)}`);
      }
    }
  }
};

export const validateMarkdownLinks = function validateMarkdownLinks(records, context) {
  const { root } = context;

  for (const file of trackedMarkdownFiles(root)) {
    if (!/^docs\/adrs\/TEMPLATE\.(?:short|long|guide)\.md$/u.test(file)) {
      validateFileLinks(file, records, context);
    }
  }

  for (const record of records.values()) {
    validateRecordSiblings(record, context);
  }
};
