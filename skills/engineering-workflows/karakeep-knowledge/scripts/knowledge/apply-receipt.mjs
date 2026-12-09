import path from "node:path";
import { now } from "./content-identity.mjs";
import { readJson, writeJson } from "./state.mjs";
import { requireThat } from "./knowledge-input.mjs";

export const loadReceipt = async function loadReceipt({
  receiptFile,
  expectPlan,
  data,
  grant,
  planFile,
}) {
  try {
    const receipt = await readJson(receiptFile);
    requireThat(
      receipt.planHash === expectPlan,
      "plan",
      "Operation identity already has another plan.",
    );

    return receipt;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }

    const receipt = {
      schemaVersion: 1,
      operation: data.operation,
      policyFile: grant.file,
      planFile: path.resolve(planFile),
      planHash: expectPlan,
      startedAt: now(),
      results: {},
      status: "pending",
    };

    await writeJson(receiptFile, receipt);

    return receipt;
  }
};
