import fs from "node:fs";
import path from "node:path";
import { unzipSync } from "fflate";
import { sha256File } from "./release-subject-files.mjs";

const validatePluginIdentity = (archivePath, plugin) => {
  if (!plugin) {
    return [];
  }

  try {
    const files = unzipSync(fs.readFileSync(archivePath));
    const manifest = JSON.parse(Buffer.from(files[".codex-plugin/plugin.json"]));
    const entries = JSON.parse(Buffer.from(files[".mcp.json"]));
    const servers = Object.values(entries.mcpServers);

    if (
      manifest.name === plugin.pluginId &&
      manifest.version === plugin.version &&
      servers.length === 1 &&
      servers[0].url === plugin.endpoint
    ) {
      return [];
    }
  } catch {
    return [`${path.basename(archivePath)} has invalid OpenAI package metadata`];
  }

  return [`${path.basename(archivePath)} does not match the declared plugin identity`];
};

const checkArchive = (directory, key, { subject, plugin }, errors) => {
  const archivePath = path.join(directory, subject.name);

  if (!fs.existsSync(archivePath) || !fs.statSync(archivePath).isFile()) {
    errors.push(`subjects.${key}.name archive is missing: ${subject.name}`);

    return;
  }

  const stat = fs.statSync(archivePath);
  const digest = sha256File(archivePath);
  errors.push(...validatePluginIdentity(archivePath, plugin));

  if (stat.size !== subject.bytes) {
    errors.push(`subjects.${key}.bytes does not match ${subject.name}`);
  }

  if (digest !== subject.sha256) {
    errors.push(`subjects.${key}.sha256 does not match ${subject.name}`);
  }
};

export const checkFiles = (document, subjectDirectory, errors) => {
  const directory = path.resolve(subjectDirectory);

  for (const legacyName of ["SHA256SUMS", "IDENTITY"]) {
    if (fs.existsSync(path.join(directory, legacyName))) {
      errors.push(`${legacyName} is not part of the release subject contract`);
    }
  }

  for (const key of Object.keys(document.subjects)) {
    checkArchive(
      directory,
      key,
      { subject: document.subjects[key], plugin: document.optionalPlugins?.[key] },
      errors,
    );
  }
};
