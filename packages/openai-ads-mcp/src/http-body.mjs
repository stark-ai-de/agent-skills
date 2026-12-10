import { HttpError } from "./http-utils.mjs";
import { z } from "zod";

const objectValue = z.object({});

const validateBodyHeaders = (request, limit) => {
  const encoding = request.headers.get("content-encoding");

  if (encoding && encoding !== "identity") {
    throw new HttpError(415, "Content encoding is not supported.");
  }

  const length = request.headers.get("content-length");

  if (length && (!/^\d+$/u.test(length) || Number(length) > limit)) {
    throw new HttpError(413, "Request body exceeds the allowed size.");
  }
};

const readerChunks = (reader) => ({
  [Symbol.asyncIterator]: () => ({ next: () => reader.read() }),
});

const collectBody = async (reader, limit) => {
  const chunks = [];
  let size = 0;

  for await (const chunk of readerChunks(reader)) {
    size += chunk.byteLength;

    if (size > limit) {
      throw new HttpError(413, "Request body exceeds the allowed size.");
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks, size);
};

export const readBoundedBody = async (request, limit = 2_097_152) => {
  validateBodyHeaders(request, limit);

  const reader = request.body?.getReader();

  if (!reader) {
    return "";
  }

  const { promise, reject } = Promise.withResolvers();
  const timer = setTimeout(() => reject(new HttpError(408, "Request body timed out.")), 10_000);

  timer.unref?.();

  try {
    const bytes = await Promise.race([collectBody(reader, limit), promise]);

    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (error) {
    void reader.cancel().catch(() => {
      // Cancellation failures must not replace the bounded request error.
    });

    if (error instanceof HttpError) {
      throw error;
    }

    throw new HttpError(400, "Invalid request body.");
  } finally {
    clearTimeout(timer);
  }
};

const hasChildren = (value) =>
  Boolean(value) &&
  Object(value) === value &&
  (Array.isArray(value) || objectValue.safeParse(value).success);

export const withinDepth = (value, maximum = 48) => {
  const remaining = [[value, 0]];

  while (remaining.length) {
    const [item, depth] = remaining.pop();

    if (!hasChildren(item)) {
      continue;
    }

    if (depth > maximum) {
      return false;
    }

    for (const child of Object.values(item)) {
      remaining.push([child, depth + 1]);
    }
  }

  return true;
};
