import { KnowledgeError, requireThat } from "./knowledge-input.mjs";
import { readBookmarkContent } from "./bookmark-reads.mjs";
import path from "node:path";

import { writeJson } from "./state.mjs";

const classifyCapture = (item, capture, file) => {
  if (!capture.available) {
    return { status: "missing", reason: "No readable source content.", file };
  }

  if (item.capture?.status === "verified" && item.capture.contentHash === capture.contentHash) {
    return { status: "verified", contentHash: capture.contentHash, version: capture.version, file };
  }

  if (item.capture?.status === "missing") {
    return { status: "missing", reason: item.capture.reason, file };
  }

  return {
    status: "needs_agent",
    reason: "Read the captured content and provide its assessed hash.",
    contentHash: capture.contentHash,
    file,
  };
};

export const sourceEvidence = async (api, item, current, runDir) => {
  if (item.kind !== "source") {
    return null;
  }

  let capture;

  try {
    capture = await readBookmarkContent(api, current.id);
  } catch (error) {
    if (["http_404", "http_400", "incomplete_content"].includes(error.code)) {
      return { status: "pending", reason: error.code };
    }

    throw error;
  }

  const file = path.join(runDir, "captures", `${current.id}.json`);

  await writeJson(file, capture);

  return classifyCapture(item, capture, file);
};

export const sourceUrl = function sourceUrl(value) {
  let u;

  try {
    u = new URL(value);
  } catch {
    throw new KnowledgeError("url", "Invalid source URL.");
  }

  requireThat(
    ["http:", "https:"].includes(u.protocol) && !u.username && !u.password,
    "url",
    "Use an HTTP(S) source without embedded credentials.",
  );

  return u.href;
};
