import { resolveOptions } from "../contracts.js";
import type { ReaderInput, ReaderOptions, ReaderResult } from "../contracts.js";

type Caller = (
  args: { markdown: string; options: ReaderOptions },
  signal?: AbortSignal,
) => Promise<ReaderResult>;

export const invalidReaderRequest = Symbol("invalid Reader request");

export class ReaderController {
  private readonly call: Caller | undefined;
  private readonly timeoutMs: number;
  private original?: string;
  private options: ReaderOptions = { enabled: true, prefixRatio: 0.5, minWordLength: 3 };
  private opening: ReaderOptions | undefined;
  private result: ReaderResult | undefined;
  private status = "Waiting for Reader data…";
  private revision = 0;
  private active = false;
  private pending = false;
  constructor(call?: Caller, timeoutMs = 10_000) {
    this.call = call;
    this.timeoutMs = timeoutMs;
  }
  receiveInput(input: ReaderInput) {
    this.original = input.markdown;
    this.options = resolveOptions(input.options);
    this.opening ??= { ...this.options };

    if (!this.canRetry() && this.status !== "Invalid Reader data") {
      this.status = this.result ? this.resultStatus() : "Ready";
    }
  }
  receiveResult(result: ReaderResult) {
    if (!result.ok) {
      return;
    }

    this.result = result;

    if (this.original === undefined) {
      this.options = { ...result.options };
    }

    this.opening ??= { ...result.options };
    this.status =
      this.original === undefined
        ? "Paste the original passage or reopen Reader to recompute."
        : this.resultStatus();
  }
  setEnabled(enabled: boolean) {
    this.options.enabled = enabled;
    this.revision += 1;

    if (!enabled) {
      this.status = "Original";
    }
  }
  setRatio(prefixRatio: number) {
    this.options.prefixRatio = prefixRatio;
    this.revision += 1;
    this.result = undefined;
  }
  setMinWordLength(minWordLength: number) {
    this.options.minWordLength = minWordLength;
    this.revision += 1;
    this.result = undefined;
  }
  applySource(markdown: string) {
    this.original = markdown;
    this.result = undefined;
    this.revision += 1;
    this.status = this.options.enabled ? "Refresh required" : "Original";
  }
  reportUnavailable() {
    this.result = undefined;
    this.status = "Formatting unavailable. Retry when ready.";
  }
  reportInvalidBridgeData() {
    this.result = undefined;
    this.status = "Invalid Reader data";
  }
  reset() {
    if (this.opening) {
      this.options = { ...this.opening };
    }

    this.result = undefined;
    this.revision += 1;
  }
  async refresh() {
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
  snapshot() {
    const hasSource = this.original !== undefined;

    return {
      original: this.original,
      options: { ...this.options },
      displayMarkdown: this.displayMarkdown(),
      status: this.status,
      canRecompute: hasSource,
      canRetry: hasSource && this.options.enabled && this.canRetry(),
      canCopyOriginal: hasSource,
      canCopyFormatted: Boolean(this.result?.options.enabled && this.options.enabled),
      loading: this.active,
    };
  }

  private resultStatus() {
    if (this.result?.skippedReason === "unsafe-markdown") {
      return "Original shown because the Markdown cannot be formatted safely.";
    }

    return this.result?.changed ? "Formatted" : "Unchanged";
  }

  private displayMarkdown() {
    if (this.options.enabled) {
      return this.result?.markdown ?? this.original ?? "";
    }

    return this.original ?? this.result?.markdown ?? "";
  }

  private refreshContext(): { call: Caller; source: string } | undefined {
    if (!this.call || this.original === undefined || !this.options.enabled) {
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
    this.status = "Loading…";

    return {
      abort: new AbortController(),
      revision: this.revision,
      options: { ...this.options },
    };
  }

  private acceptCurrent(result: ReaderResult, revision: number, source: string) {
    if (revision === this.revision && source === this.original && this.options.enabled) {
      this.receiveResult(result);
    }
  }

  private canRetry() {
    return this.status === "Formatting unavailable. Retry when ready.";
  }

  private reportCurrentFailure(revision: number, invalid: boolean) {
    if (revision === this.revision) {
      if (invalid) {
        this.reportInvalidBridgeData();
      } else {
        this.reportUnavailable();
      }
    }
  }
}
