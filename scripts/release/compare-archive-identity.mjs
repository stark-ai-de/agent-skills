#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { archiveIdentityErrors } from "../lib/archive-identity.mjs";

const [directory, platformMode] = process.argv.slice(2);

if (platformMode && !["--include-macos", "--linux-windows"].includes(platformMode)) {
  throw new Error(`Unknown archive identity platform mode: ${platformMode}`);
}

const root = directory ? path.resolve(directory) : process.cwd();

const identities = fs
  .readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const file = path.join(root, entry.name, "archive-identity.json");

    if (!fs.existsSync(file)) {
      throw new Error(`missing archive-identity.json in ${entry.name}`);
    }

    return { os: entry.name, report: JSON.parse(fs.readFileSync(file, "utf-8")) };
  });

const errors = archiveIdentityErrors(identities, {
  includeMacos: platformMode !== "--linux-windows",
});

if (errors.length > 0) {
  console.error("Cross-platform zip-store-v1 identity failed:");

  for (const error of errors) {
    console.error(`- ${error}`);
  }

  process.exit(1);
}

console.log(
  `zip-store-v1 archives are byte-identical across ${identities.map((item) => item.os).join(", ")}.`,
);
