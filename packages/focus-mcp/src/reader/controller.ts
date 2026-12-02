import type { ReaderInput, ReaderOptions, ReaderResult } from "../contracts.js";

type Caller = (
  args: { markdown: string; options: ReaderOptions },
  signal?: AbortSignal,
) => Promise<ReaderResult>;
export class ReaderController {
  private original?: string;
  private options: ReaderOptions = { enabled: true, prefixRatio: 0.5, minWordLength: 3 };
  private opening: ReaderOptions | undefined;
  private result: ReaderResult | undefined;
  private status = "Waiting for Reader data…";
  private revision = 0;
  private active = false;
  private pending = false;
  constructor(
    private readonly call?: Caller,
    private readonly timeoutMs = 10_000,
  ) {}
  receiveInput(input: ReaderInput) {
    this.original = input.markdown;
    this.options = { enabled: true, prefixRatio: 0.5, minWordLength: 3, ...input.options };
    this.opening ??= { ...this.options };
    this.status = this.result ? (this.result.changed ? "Formatted" : "Unchanged") : "Ready";
  }
  receiveResult(result: ReaderResult) {
    if (!result.ok) return;
    this.result = result;
    if (!this.original) this.options = { ...result.options };
    this.opening ??= { ...result.options };
    this.status = this.original
      ? result.changed
        ? "Formatted"
        : "Unchanged"
      : "Paste the original passage or reopen Reader to recompute.";
  }
  setEnabled(enabled: boolean) {
    this.options.enabled = enabled;
    this.revision++;
    if (!enabled) this.status = "Original";
  }
  setRatio(prefixRatio: number) {
    this.options.prefixRatio = prefixRatio;
    this.revision++;
    this.result = undefined;
  }
  setMinWordLength(minWordLength: number) {
    this.options.minWordLength = minWordLength;
    this.revision++;
    this.result = undefined;
  }
  applySource(markdown: string) {
    this.original = markdown;
    this.result = undefined;
    this.revision++;
    this.status = this.options.enabled ? "Refresh required" : "Original";
  }
  reportInvalidBridgeData() {
    this.status = "Invalid Reader data";
  }
  reset() {
    if (this.opening) this.options = { ...this.opening };
    this.result = undefined;
    this.revision++;
  }
  async refresh() {
    if (!this.call || this.original === undefined || !this.options.enabled) return;
    if (this.active) {
      this.pending = true;
      return;
    }
    this.active = true;
    const abort = new AbortController();
    const revision = this.revision;
    const source = this.original;
    const options = { ...this.options };
    this.status = "Loading…";
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        this.call({ markdown: source, options }, abort.signal),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            abort.abort();
            reject(new Error("timeout"));
          }, this.timeoutMs);
        }),
      ]);
      if (revision === this.revision && source === this.original && this.options.enabled)
        this.receiveResult(result);
    } catch {
      if (revision === this.revision) {
        this.result = undefined;
        this.status = "Formatting unavailable. Retry when ready.";
      }
    } finally {
      if (timer) clearTimeout(timer);
      this.active = false;
      if (this.pending) {
        this.pending = false;
        void this.refresh();
      }
    }
  }
  snapshot() {
    const hasSource = this.original !== undefined;
    return {
      original: this.original,
      options: { ...this.options },
      displayMarkdown: this.options.enabled
        ? (this.result?.markdown ?? this.original ?? "")
        : (this.original ?? this.result?.markdown ?? ""),
      status: this.status,
      canRecompute: hasSource,
      canCopyOriginal: hasSource,
      canCopyFormatted: Boolean(this.result && this.options.enabled),
      loading: this.active,
    };
  }
}
