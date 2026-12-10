import { entryAt, privateFile, trustedDirectory } from "./private-storage.js";
import path from "node:path";
import { z } from "zod/v4";
import { selectedPiSource } from "../hosts/pi-packages.js";
import { digest, readOptional } from "./edits.js";
import { insideProfile } from "./file-operations.js";
import type { Conflict } from "./plan-types.js";
import { journalPath, recoveryPath, lockPath } from "./state-paths.js";
import { legacyLockPath, legacyRecoveryPath } from "./runtime-paths.js";
import type { Target } from "./target-types.js";

const hash = z
  .string()
  .regex(/^[a-f0-9]{64}$/u)
  .nullable();

const file = z.object({
  kind: z.literal("write-file"),
  path: z.string(),
  beforeDigest: hash,
  afterDigest: hash,
});

const pin = z.string().regex(/^npm:@stark-ai(?:-de)?\/bionic-reading@\d+\.\d+\.\d+(?:-[\w.-]+)?$/u);
const command = z.tuple([z.enum(["install", "remove"]), pin]);

const native = z.object({
  kind: z.literal("process"),
  executable: z.literal("pi"),
  args: command,
  compensateArgs: command,
});

const journal = z.object({
  schemaVersion: z.literal(1),
  planId: z.uuid(),
  recovery: z.string(),
  operations: z.array(z.discriminatedUnion("kind", [file, native])).min(1),
});

const fileStatus = async (target: Target, operation: z.infer<typeof file>) => {
  if (
    !path.isAbsolute(operation.path) ||
    !(await insideProfile(operation.path, target.configRoot))
  ) {
    throw new Error("Unverified recovery path.");
  }

  const actual = digest(await readOptional(operation.path));

  if (actual === operation.beforeDigest) {
    return `${operation.path} matches its pre-operation state.`;
  }

  if (actual === operation.afterDigest) {
    return `${operation.path} matches the planned change. Compare its recovery copy before restoring or keeping the change.`;
  }

  return `${operation.path} differs from both recorded states. Preserve the current file and reconcile the edits manually.`;
};

const nativeStatus = async (target: Target, operation: z.infer<typeof native>) => {
  if (target.agent !== "pi") {
    throw new Error("Unexpected native operation.");
  }

  const current = await selectedPiSource(target.configRoot);
  const [action, source] = operation.args;

  return `Planned Pi operation: ${action} ${source}. Currently selected: ${current ?? "no Bionic package"}. Reconcile with the Pi package manager in this personal profile.`;
};

const lockReview = async (lock: string, legacy = false) => {
  if ((await trustedDirectory(path.dirname(lock), legacy)) && (await entryAt(lock))) {
    return [
      `A profile lock exists at ${lock}. Check for an active installer before any manual recovery; retire a stale lock only after confirming its owner has stopped.`,
    ];
  }

  return [];
};

const manualReview = async (target: Target, recovery: string, legacy: boolean) => {
  const directory = path.dirname(recovery);

  const trusted =
    (!legacy || (await trustedDirectory(path.dirname(directory), true))) &&
    (await trustedDirectory(directory, legacy));

  const backup = trusted && (await privateFile(recovery));

  const review =
    backup === true
      ? `Compare the recorded before-images at ${recovery}.`
      : `No regular private recovery copy is available at ${recovery}. Use your own trusted backup before restoring files.`;

  return [
    review,
    ...(await lockReview(lockPath(target))),
    ...(await lockReview(legacyLockPath(target), true)),
    `After reconciling all effects, retire the pending journal at ${journalPath(target)} and run doctor again.`,
  ];
};

export const pendingRecovery = async (target: Target): Promise<Conflict | undefined> => {
  const location = journalPath(target);
  const entry = await entryAt(location);

  if (!entry) {
    return undefined;
  }

  return {
    code: "recovery-required",
    target: location,
    message:
      "A pending operation was recorded. Let any active installer finish, then run doctor on this profile to inspect the remaining effects.",
  };
};

export const recoveryActions = async (target: Target): Promise<string[]> => {
  const location = journalPath(target);

  try {
    if (!(await insideProfile(location, target.configRoot))) {
      throw new Error("Unverified journal path.");
    }

    const bytes = await readOptional(location);

    if (!bytes) {
      return [];
    }

    const pending = journal.parse(JSON.parse(bytes.toString("utf-8")));
    const recovery = recoveryPath(target, pending.planId);

    const legacy = pending.recovery === legacyRecoveryPath(target, pending.planId);

    if (!legacy && pending.recovery !== recovery) {
      throw new Error("Unexpected recovery location.");
    }

    const observations = await Promise.all(
      pending.operations.map(async (operation) =>
        operation.kind === "write-file"
          ? await fileStatus(target, operation)
          : await nativeStatus(target, operation),
      ),
    );

    return [...observations, ...(await manualReview(target, pending.recovery, legacy))];
  } catch {
    return [
      `The pending journal at ${location} could not be verified. Preserve the current files and inspect the journal and personal profile manually before retrying.`,
    ];
  }
};
