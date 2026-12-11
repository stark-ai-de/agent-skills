import fs from "node:fs";
import path from "node:path";
import { runCliWhenInvoked } from "../lib/cli-entry.mjs";

const names = [
  "chatgpt-composer-icon.svg",
  "chatgpt-composer-icon-light.png",
  "chatgpt-composer-icon-dark.png",
];

const sync = () => {
  const root = path.resolve(import.meta.dirname, "../..");
  const check = process.argv.includes("--check");

  for (const name of names) {
    const owner = path.join(root, "plugin-sources/stark-ai-developer/assets", name);
    const bridge = path.join(root, "docs/listing/openai/assets", name);

    if (check) {
      if (!fs.readFileSync(owner).equals(fs.readFileSync(bridge))) {
        throw new Error(`Composer compatibility copy differs: ${name}`);
      }
    } else {
      fs.copyFileSync(owner, bridge);
    }
  }
};

await runCliWhenInvoked(import.meta.url, sync);
