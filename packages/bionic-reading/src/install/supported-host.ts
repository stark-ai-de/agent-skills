import { readFileSync } from "node:fs";
import { release } from "node:os";
import { z } from "zod/v4";
import type { Target } from "./target-types.js";

const platformSchema = z.object({
  platform: z.string(),
  arch: z.string(),
  distribution: z.string(),
  wsl: z.boolean(),
});

export type HostPlatform = z.infer<typeof platformSchema>;

const hostVersion = z.object({ agent: z.string(), version: z.string() });

const manifest = z.object({
  schemaVersion: z.literal(1),
  capabilities: z.array(hostVersion.extend({ evidence: z.string() })),
  platforms: z.record(z.string(), platformSchema),
  nativeQualified: z.array(hostVersion.extend({ os: z.string() })),
});

const { capabilities, nativeQualified, platforms } = manifest.parse(
  JSON.parse(readFileSync(new URL("../../compatibility.json", import.meta.url), "utf-8")),
);

const distributionId = (): string => {
  try {
    const source = readFileSync("/etc/os-release", "utf-8");

    return /^ID=(?<quote>["']?)(?<id>[a-z0-9._-]+)\k<quote>$/mu.exec(source)?.groups?.id ?? "";
  } catch {
    return "";
  }
};

export const currentPlatform = (): HostPlatform => ({
  platform: process.platform,
  arch: process.arch,
  distribution: process.platform === "linux" ? distributionId() : "",
  wsl: process.platform === "linux" && /microsoft/iu.test(release()),
});

export const supportsHost = (target: Target, host = currentPlatform()): boolean => {
  const matchesVersion = (row: { agent: string; version: string }) =>
    row.agent === target.agent && row.version === target.version;

  return (
    capabilities.some((row) => matchesVersion(row) && row.evidence === "native-qualified") &&
    nativeQualified.some((row) => {
      const bound = platforms[row.os];

      return (
        matchesVersion(row) &&
        bound?.platform === host.platform &&
        bound.arch === host.arch &&
        bound.distribution === host.distribution &&
        bound.wsl === host.wsl
      );
    })
  );
};
