import { performance } from "node:perf_hooks";
import { spawnSync } from "node:child_process";
import { DEFAULT_BIONIC_OPTIONS, transformMarkdown } from "../dist/index.js";

const sizesKiB = [0.25, 0.5, 1, 2, 5, 10];
const proseUnit = "Reading helps us focus while thoughtful people calmly review helpful prose. ";
const mixedUnit = [
  "## Reading focus",
  "Helpful prose keeps attention while `inlineCode` remains unchanged.",
  "- Review https://example.com/path and `/usr/local/bin` safely.",
  "- Calm readers inspect **existing emphasis** without rewriting it.",
  "",
].join("\n");

function fixture(unit, kib) {
  const target = Math.floor(kib * 1024);
  let value = unit.repeat(Math.ceil(target / Buffer.byteLength(unit, "utf8")));
  while (Buffer.byteLength(value, "utf8") > target) value = value.slice(0, -1);
  return value;
}

function summary(samples) {
  const ordered = [...samples].sort((a, b) => a - b);
  return {
    medianMs: Number(ordered[Math.floor(ordered.length / 2)].toFixed(3)),
    p95Ms: Number(ordered[Math.ceil(ordered.length * 0.95) - 1].toFixed(3)),
  };
}

function timed(markdown, context) {
  const start = performance.now();
  const result = transformMarkdown(markdown, DEFAULT_BIONIC_OPTIONS, context);
  return { elapsed: performance.now() - start, result };
}

if (process.argv[2] === "--cold") {
  const kind = process.argv[3];
  const kib = Number(process.argv[4]);
  const unit = kind === "prose" ? proseUnit : mixedUnit;
  process.stdout.write(String(timed(fixture(unit, kib), { isStreaming: false }).elapsed));
  process.exit(0);
}

const results = [];
for (const [kind, unit] of [
  ["prose", proseUnit],
  ["mixed-markdown", mixedUnit],
]) {
  for (const kib of sizesKiB) {
    const markdown = fixture(unit, kib);
    const cold = [];
    for (let index = 0; index < 10; index += 1) {
      const child = spawnSync(
        process.execPath,
        [new URL(import.meta.url).pathname, "--cold", kind, String(kib)],
        {
          encoding: "utf8",
        },
      );
      if (child.status !== 0) throw new Error(child.stderr || "cold benchmark child failed");
      cold.push(Number(child.stdout));
    }
    const warm = [];
    const redraw = [];
    const streaming = [];
    for (let index = 0; index < 30; index += 1)
      warm.push(timed(markdown, { isStreaming: false }).elapsed);
    // Pi invokes the same synchronous callback again for terminal redraws and width changes.
    for (let index = 0; index < 30; index += 1)
      redraw.push(timed(markdown, { isStreaming: false }).elapsed);
    for (let index = 0; index < 100; index += 1) {
      const sample = timed(markdown, { isStreaming: true });
      if (sample.result.markdown !== markdown || sample.result.changed)
        throw new Error("streaming mutated input");
      streaming.push(sample.elapsed);
    }
    results.push({
      kind,
      requestedKiB: kib,
      bytes: Buffer.byteLength(markdown, "utf8"),
      cold: summary(cold),
      warm: summary(warm),
      repeatedRedraw: summary(redraw),
      streaming: summary(streaming),
    });
  }
}

console.log(
  JSON.stringify(
    {
      runtime: {
        node: process.version,
        icu: process.versions.icu,
        platform: `${process.platform}-${process.arch}`,
      },
      iterations: { coldProcesses: 10, warm: 30, repeatedRedraw: 30, streaming: 100 },
      results,
    },
    null,
    2,
  ),
);
