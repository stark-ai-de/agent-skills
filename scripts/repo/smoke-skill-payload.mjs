import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { walkFiles } from "../lib/source-walk.mjs";

export const assertStandaloneSkill = function assertStandaloneSkill(projectRoot, installed, skill) {
  const manifests = walkFiles(projectRoot, (file) => path.basename(file) === "SKILL.md", {
    onSymlink(file) {
      throw new Error(`Standalone installation of ${skill} contains a symbolic link: ${file}`);
    },
  });

  const siblings = fs.readdirSync(path.dirname(installed));

  if (manifests.length !== 1 || siblings.length !== 1) {
    throw new Error(`Standalone installation of ${skill} included another skill.`);
  }
};

const skillPayloadManifest = function skillPayloadManifest(skillDir) {
  if (!fs.lstatSync(skillDir).isDirectory()) {
    throw new Error(`Skill payload must be a copied directory: ${skillDir}`);
  }

  return walkFiles(skillDir, () => true, {
    onSymlink(file) {
      throw new Error(`Copied skill payload contains a symbolic link: ${file}`);
    },
  })
    .map((file) => {
      const relativePath = path.relative(skillDir, file).split(path.sep).join("/");
      const digest = createHash("sha256").update(fs.readFileSync(file)).digest("hex");

      return `${relativePath}:${digest}`;
    })
    .toSorted()
    .join("\n");
};

export const assertInstalledSkillPayload = function assertInstalledSkillPayload(
  sourceDir,
  installedDir,
) {
  if (skillPayloadManifest(sourceDir) !== skillPayloadManifest(installedDir)) {
    throw new Error(
      `Installed ${path.basename(sourceDir)} payload differs from the clean-copy source payload.`,
    );
  }
};
