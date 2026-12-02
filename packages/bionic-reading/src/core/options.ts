export interface BionicOptions {
  enabled: boolean;
  prefixRatio: number;
  minWordLength: number;
}

export interface RenderContext {
  isStreaming: boolean;
}

export interface TransformResult {
  markdown: string;
  changed: boolean;
  skippedReason?: "disabled" | "streaming" | "invalid-options" | "unsafe-markdown" | "size-limit";
}

export const DEFAULT_BIONIC_OPTIONS: Readonly<BionicOptions> = Object.freeze({
  enabled: true,
  prefixRatio: 0.5,
  minWordLength: 3,
});

export const MAX_MARKDOWN_BYTES = 256 * 1024;
