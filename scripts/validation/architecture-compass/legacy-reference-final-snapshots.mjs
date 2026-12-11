import path from "node:path";

import { toPosix } from "../lib/legacy-paths.mjs";
import { sealPayloadRecord, sealSemanticRecord } from "./legacy-reference-record-seal.mjs";
import { revalidatePayloadTraversalSnapshot } from "./legacy-reference-traversal-seal.mjs";

const sealRecord = function sealRecord({ kind, record }, { root, errors, payloadSnapshotBuffers }) {
  if (kind === "semantic") {
    sealSemanticRecord(root, record, errors);

    return;
  }

  const sealed = sealPayloadRecord(root, record, errors);
  const original = payloadSnapshotBuffers.get(record);

  if (sealed && original && !sealed.buffer.equals(original)) {
    const relativePath = toPosix(path.relative(root, record.file));

    errors.push(`${relativePath}: validated payload bytes changed after the original leak scan`);
  }
};

const sealRecords = function sealRecords(records, context, invokeHook) {
  for (const pass of ["forward", "reverse"]) {
    const ordered = pass === "forward" ? records : records.toReversed();

    for (const item of ordered) {
      if (invokeHook) {
        context.testOnlyReadPhaseHook?.({
          file: item.record.file,
          kind: item.kind,
          pass,
          phase: "before-final-record-seal",
          relativePath: toPosix(path.relative(context.root, item.record.file)),
        });
      }

      sealRecord(item, context);
    }
  }
};

export const verifyFinalSnapshots = function verifyFinalSnapshots(context) {
  const { root, skillDir, payloadTraversal, retainedRecords, errors } = context;

  const records = [
    ...payloadTraversal.records.map((record) => ({ kind: "payload", record })),
    ...retainedRecords.map((record) => ({ kind: "semantic", record })),
  ];

  sealRecords(records, context, true);

  if (payloadTraversal.witness) {
    revalidatePayloadTraversalSnapshot(root, skillDir, payloadTraversal.witness, { errors });
  }

  sealRecords(records, context, false);

  if (payloadTraversal.witness) {
    revalidatePayloadTraversalSnapshot(root, skillDir, payloadTraversal.witness, {
      errors,
      invokeHook: false,
    });
  }
};
