import fs from "node:fs";
import path from "node:path";

const imageNames = {
  logo: "logo.png",
  composerIcon: "composer-icon.png",
  logoDark: "logo-dark.png",
  composerIconDark: "composer-icon-dark.png",
};

const requiredImages = new Set(["logo", "composerIcon"]);

export const openAiImageFiles = ({ plugin: { assets } }) =>
  Object.entries(imageNames)
    .filter(([field]) => requiredImages.has(field) || Object.hasOwn(assets, field))
    .map(([field, name]) => ({ field, name, source: assets[field] }));

export const stagedImageErrors = (assetsRoot, expectedAssets) => {
  const names = fs.readdirSync(assetsRoot);
  const errors = [];

  if (names.length !== expectedAssets.length) {
    errors.push("OpenAI adapter assets do not match the listing image fields");
  }

  for (const { name, source } of expectedAssets) {
    const actual = path.join(assetsRoot, name);
    const stat = fs.lstatSync(actual, { throwIfNoEntry: false });

    if (!stat?.isFile() || !fs.readFileSync(actual).equals(fs.readFileSync(source))) {
      errors.push(`OpenAI adapter image mismatch: assets/${name}`);
    }
  }

  return errors;
};

export const archivedImageErrors = (root, files, images) => {
  const errors = [];

  for (const { name, source } of images) {
    const archived = files[`assets/${name}`];

    if (archived && !fs.readFileSync(path.join(root, source)).equals(archived)) {
      errors.push(`OpenAI submission archive changed assets/${name}`);
    }
  }

  return errors;
};
