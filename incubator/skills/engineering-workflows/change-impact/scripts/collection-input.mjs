import { execFileSync } from "node:child_process";
import { relative, requireValue, text } from "./input-contract.mjs";

export const collectionGit = (root, environment) => (args, encoding = "utf-8") =>
    execFileSync(
      "git",
      [
        "--no-lazy-fetch",
        "-c",
        "core.fsmonitor=false",
        "-c",
        "protocol.allow=never",
        "-C",
        root,
        ...args,
      ],
      {
        encoding,
        maxBuffer: 32 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 10_000,
        killSignal: "SIGKILL",
        env: environment(),
      },
    );

export const validateCollectedEvidence = (contracts, documents) => {
  for (const contract of contracts) {
    for (const evidence of contract.evidence) {
      relative(evidence.path);
      requireValue(["before", "after"].includes(evidence.side), "Invalid evidence side");
      text(evidence.quote, "evidence quote", 2000);
      requireValue(
        documents.get(evidence.path)?.[evidence.side]?.includes(evidence.quote),
        "Contract evidence is absent from the collected snapshot",
      );
    }
  }
};
