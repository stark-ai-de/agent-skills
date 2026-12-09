import fs from "node:fs";
import path from "node:path";

const expectedNavigation = function expectedNavigation(stem, variant) {
  if (variant === "short") {
    return `Variants: **Short** · [Long, canonical](${stem}.long.md) · [Guide](${stem}.guide.md)`;
  }

  if (variant === "long") {
    return `Variants: [Short](${stem}.short.md) · **Long, canonical** · [Guide](${stem}.guide.md)`;
  }

  return `Variants: [Short](${stem}.short.md) · [Long, canonical](${stem}.long.md) · **Guide**`;
};

const validateLinkTarget = function validateLinkTarget(link, { directory, rel, fail }) {
  const resolved = path.resolve(directory, link);
  const relativeTarget = path.relative(directory, resolved);

  const escapesDirectory =
    path.isAbsolute(link) ||
    relativeTarget === ".." ||
    relativeTarget.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativeTarget);

  if (escapesDirectory) {
    fail(`${rel}: variant navigation target must remain within its reference namespace: ${link}`);

    return;
  }

  if (!fs.existsSync(resolved)) {
    fail(`${rel}: variant navigation target is missing: ${link}`);

    return;
  }

  const stat = fs.lstatSync(resolved);

  if (!stat.isFile() || stat.isSymbolicLink()) {
    fail(`${rel}: variant navigation target must be a regular, non-symlink file: ${link}`);
  }
};

export const validateVariantNavigation = function validateVariantNavigation(input, context) {
  const { lines, rel, stem, variant, directory, navigationIndex } = input;
  const { variants, fail } = context;
  const expectedNav = expectedNavigation(stem, variant);
  const navigationLines = lines.filter((line) => line.startsWith("Variants: "));
  const navigation = lines[navigationIndex] ?? "";

  if (navigation !== expectedNav) {
    fail(`${rel}: variant navigation must be exactly "${expectedNav}"`);
  }

  if (navigationLines.length !== 1) {
    fail(`${rel}: expected exactly one Variants navigation line`);
  }

  const links = [...navigation.matchAll(/\]\((?<link>[^)\s]+)\)/gu)].map((match) => match[1]);

  const expectedLinks = variants.flatMap((candidate) =>
    candidate === variant ? [] : [`${stem}.${candidate}.md`],
  );

  if (links.length !== expectedLinks.length) {
    fail(`${rel}: variant navigation must contain exactly two sibling links`);
  } else if (links.some((link, index) => link !== expectedLinks[index])) {
    fail(`${rel}: variant navigation sibling links must match the approved triplet variants`);
  }

  for (const link of links) {
    validateLinkTarget(link, { directory, rel, fail });
  }
};
