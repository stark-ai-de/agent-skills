import { resolveOptions } from "../reader-options.js";
import type { ReaderInput, ReaderOptions, ReaderResult } from "../reader-options.js";

import type * as Contract from "./controller-contract.js";

export const invalidReaderRequest = Symbol("invalid Reader request");

const sameOptions = (left: ReaderOptions, right: ReaderOptions) =>
  left.enabled === right.enabled &&
  left.prefixRatio === right.prefixRatio &&
  left.minWordLength === right.minWordLength;

export class ReaderController {
  private readonly call: Contract.Caller | undefined;
  private readonly timeoutMs: number;
  private original?: string;
  private options: ReaderOptions = { enabled: true, prefixRatio: 0.5, minWordLength: 3 };
  private opening: ReaderOptions | undefined;
  private result: ReaderResult | undefined;
  private status = "Waiting for Reader data…";
  private revision = 0;
  private active = false;
  private pending = false;
  constructor(call?: Contract.Caller, timeoutMs = 10_000) {
    this.call = call;
    this.timeoutMs = timeoutMs;
  }
  receive(action: Contract.ReaderNotification): void {
    if (action.kind === "input") {
      this.receiveInput(action.input);
    } else if (action.kind === "result") {
      this.receiveResult(action.result);
    } else if (this.revision === 0 && !this.result) {
      this.fail(action.kind === "invalid");
    }
  }

  edit(action: Contract.ReaderEdit): void {
    switch (action.kind) {
      case "enabled": {
        this.setEnabled(action.enabled);

        return;
      }

      case "ratio": {
        this.setRatio(action.prefixRatio);

        return;
      }

      case "minimum": {
        this.setMinWordLength(action.minWordLength);

        return;
      }

      case "source": {
        this.applySource(action.markdown);

        return;
      }

      default: {
        this.reset();
      }
    }
  }

  private receiveInput(input: ReaderInput): void {
    const options = resolveOptions(input.options);
    this.opening ??= { ...options };

    if (this.original !== undefined) {
      return;
    }

    this.original = input.markdown;

    if (this.revision === 0) {
      this.options = options;
      this.finishOpeningInput();
    }
  }

  private finishOpeningInput() {
    if (this.result && !this.matchesResult()) {
      this.fail(true);
    } else if (!this.canRetry() && this.status !== "Invalid Reader data") {
      this.status = this.result ? this.resultStatus() : "Ready";
    }
  }
  private receiveResult(result: ReaderResult): void {
    // Opening notifications have no refresh revision. Late defaults still belong to Reset.
    this.opening ??= { ...result.options };

    if (this.revision !== 0 || this.result) {
      return;
    }

    if (this.original === undefined) {
      this.options = { ...result.options };
    } else if (!sameOptions(result.options, this.options)) {
      this.fail(true);

      return;
    }

    this.result = result;
    this.status =
      this.original === undefined
        ? "Paste the original passage or reopen Reader to recompute."
        : this.resultStatus();
  }
  private setEnabled(enabled: boolean): void {
    this.options.enabled = enabled;
    this.revision += 1;

    if (!enabled) {
      this.status = "Original";
    }
  }
  private setRatio(prefixRatio: number): void {
    if (this.options.prefixRatio !== prefixRatio) {
      this.options.prefixRatio = prefixRatio;
      this.revision += 1;
    }
  }
  private setMinWordLength(minWordLength: number): void {
    if (this.options.minWordLength !== minWordLength) {
      this.options.minWordLength = minWordLength;
      this.revision += 1;
    }
  }
  private applySource(markdown: string): void {
    this.original = markdown;
    this.result = undefined;
    this.revision += 1;
    this.status = this.options.enabled ? "Refresh required" : "Original";
  }
  private reset(): void {
    if (this.opening) {
      this.options = { ...this.opening };
    }

    this.revision += 1;
  }
  async refresh(): Promise<void> {
    const context = this.refreshContext();

    if (!context) {
      return;
    }

    if (this.active) {
      this.pending = true;

      return;
    }

    const { call, source } = context;
    const { abort, revision, options } = this.beginRefresh();
    const { timer, promise } = this.timeout(abort);

    try {
      const result = await Promise.race([
        call({ markdown: source, options }, abort.signal),
        promise,
      ]);

      this.acceptCurrent(result, revision, source);
    } catch (error) {
      this.reportCurrentFailure(revision, error === invalidReaderRequest);
    } finally {
      clearTimeout(timer);

      this.active = false;

      if (this.pending) {
        this.pending = false;
        await this.refresh();
      }
    }
  }
  snapshot(): Contract.ReaderSnapshot {
    const hasSource = this.original !== undefined;

    return {
      original: this.original,
      options: { ...this.options },
      displayMarkdown: this.displayMarkdown(),
      status: this.status,
      canRecompute: hasSource,
      canRetry: hasSource && this.options.enabled && this.canRetry(),
      canCopyOriginal: hasSource,
      canCopyFormatted: this.options.enabled && this.matchesResult(),
      loading: this.active,
    };
  }

  private matchesResult() {
    return this.result !== undefined && sameOptions(this.result.options, this.options);
  }

  private resultStatus() {
    if (!this.options.enabled) {
      return "Original";
    }

    if (this.result?.skippedReason === "unsafe-markdown") {
      return "Original shown because the Markdown cannot be formatted safely.";
    }

    return this.result?.changed ? "Formatted" : "Unchanged";
  }

  private displayMarkdown() {
    if (
      this.result &&
      (this.original === undefined || (this.options.enabled && this.matchesResult()))
    ) {
      return this.result.markdown;
    }

    return this.original ?? "";
  }

  private refreshContext(): { call: Contract.Caller; source: string } | undefined {
    if (this.original === undefined) {
      return;
    }

    if (!this.options.enabled || this.matchesResult()) {
      this.status = this.resultStatus();

      return;
    }

    if (!this.call) {
      return;
    }

    return { call: this.call, source: this.original };
  }

  private timeout(abort: AbortController) {
    const deferred = Promise.withResolvers<never>();

    const timer = setTimeout(() => {
      abort.abort();
      deferred.reject(new Error("timeout"));
    }, this.timeoutMs);

    return { timer, promise: deferred.promise };
  }

  private beginRefresh() {
    this.active = true;
    this.revision += 1;
    this.status = "Loading…";

    return {
      abort: new AbortController(),
      revision: this.revision,
      options: { ...this.options },
    };
  }

  private acceptCurrent(result: ReaderResult, revision: number, source: string) {
    if (revision !== this.revision || source !== this.original || !this.options.enabled) {
      return;
    }

    if (!sameOptions(result.options, this.options)) {
      this.fail(true);

      return;
    }

    this.result = result;
    this.status = this.resultStatus();
  }

  private canRetry() {
    return this.status === "Formatting unavailable. Retry when ready.";
  }

  private fail(invalid: boolean) {
    this.result = undefined;
    this.status = invalid ? "Invalid Reader data" : "Formatting unavailable. Retry when ready.";
  }

  private reportCurrentFailure(revision: number, invalid: boolean) {
    if (revision === this.revision) {
      this.fail(invalid);
    }
  }
}
