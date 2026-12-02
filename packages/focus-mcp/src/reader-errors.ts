import type { ReaderResult } from "./reader-options.js";

export type ReaderErrorCode =
  | "invalid-input"
  | "invalid-options"
  | "input-too-large"
  | "output-too-large"
  | "busy"
  | "timeout"
  | "unavailable";

export interface ReaderErrorResult {
  schemaVersion: 1;
  ok: false;
  error: { code: ReaderErrorCode; message: string; retryAfterMs?: number };
}

export type ReaderToolOutput = ReaderResult | ReaderErrorResult;

export class ReaderContractError extends Error {
  readonly code: ReaderErrorCode;
  readonly retryAfterMs: number | undefined;
  constructor(code: ReaderErrorCode, message: string, retryAfterMs?: number) {
    super(message.slice(0, 256));
    this.name = "ReaderContractError";
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}
