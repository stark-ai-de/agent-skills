import { asString } from "./openai-directory-skill-records.mjs";

const readResponseBytes = async function readResponseBytes(response, label, requirement) {
  const contentType = asString(response.headers?.get?.("content-type")) ?? "";
  const body = Buffer.from(await response.arrayBuffer());

  if (!response.ok) {
    throw new Error(`[${requirement}] ${label} returned HTTP ${response.status}`);
  }

  return { body, contentType };
};

export const fetchJsonDocument = async function fetchJsonDocument(
  url,
  { fetchImpl, timeoutMs, requirement, label, userAgent },
) {
  const response = await fetchImpl(url, {
    method: "GET",
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Accept: "application/json",
      "User-Agent": userAgent,
    },
  });

  const { body, contentType } = await readResponseBytes(response, label, requirement);

  try {
    return JSON.parse(body.toString("utf-8"));
  } catch (error) {
    throw new Error(
      `[${requirement}] ${label} is not JSON (content-type ${JSON.stringify(contentType)}): ${error.message}`,
      { cause: error },
    );
  }
};
