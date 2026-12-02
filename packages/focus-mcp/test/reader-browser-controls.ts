import { check, openReader, until } from "./reader-browser-host.ts";
import type { Reader } from "./reader-browser-host.ts";
import { options, result } from "./reader-browser-data.ts";

const source = "Applied $a + **b**$ and `<Label>` ![cover](/reader-image-sentinel)";
const disabled = { ...options, enabled: false };

const input = (control: HTMLInputElement, value: string, event: string) => {
  control.value = value;
  control.dispatchEvent(new Event(event));
};

const originalView = async (reader: Reader) => {
  await reader.host.sendToolInput({ arguments: { markdown: "Opening", options: disabled } });
  await reader.host.sendToolResult(result("Opening", "Opening", disabled));
  await until(() => !reader.copyOriginal.disabled, "Reader never received Original");
  check(
    reader.element<HTMLInputElement>('input[value="original"]').checked,
    "Disabled opening selected Formatted",
  );
  check(
    reader.ratio.labels?.length === 1 &&
      reader.preview.tabIndex === 0 &&
      reader.status.getAttribute("role") === "status",
    "Reader controls lost their accessible names or status",
  );
  reader.source.value = source;
  reader.apply.click();
  input(reader.minimum, "4", "change");
  reader.ratio.dispatchEvent(new PointerEvent("pointerdown"));
  input(reader.ratio, "0.6", "input");
  reader.ratio.dispatchEvent(new PointerEvent("pointerup"));
  await reader.setLocale("en");
  check(
    reader.requests.length === 0 && reader.preview.textContent.includes("Applied"),
    "Original edits must apply locally",
  );
  reader.element<HTMLInputElement>('input[value="formatted"]').click();
  await until(
    () => reader.requests.length === 1,
    "Formatted view did not request pending settings",
  );
  const pending = { enabled: true, prefixRatio: 0.6, minWordLength: 4 };
  check(
    JSON.stringify(reader.requests[0].options) === JSON.stringify(pending) &&
      reader.requests[0].source === source,
    "Formatted request used stale source/options",
  );
};

const queuedRefresh = async (reader: Reader) => {
  reader.ratio.dispatchEvent(new PointerEvent("pointerdown"));
  input(reader.ratio, "0.7", "input");
  reader.ratio.dispatchEvent(new PointerEvent("pointerup"));
  input(reader.ratio, "0.8", "input");
  input(reader.ratio, "0.9", "input");
  const elapsed = Promise.withResolvers<boolean>();
  setTimeout(() => elapsed.resolve(true), 350);
  await elapsed.promise;
  check(reader.requests.length === 1, "Multiple refreshes ran concurrently");
  reader.requests[0].reply(
    result("Older", source, { ...options, prefixRatio: 0.6, minWordLength: 4 }),
  );
  await until(() => reader.requests.length === 2, "Latest pending refresh missing");
  const latest = { enabled: true, prefixRatio: 0.9, minWordLength: 4 };
  check(
    JSON.stringify(reader.requests[1].options) === JSON.stringify(latest),
    "Keyboard edits did not coalesce to the latest settings",
  );
  check(
    reader.copyFormatted.disabled && !reader.preview.textContent.includes("Older"),
    "Superseded reply was displayed or copyable",
  );
  reader.requests[1].reply(
    result(
      "**App**lied $a + **b**$ and `<Label>` ![cover](/reader-image-sentinel)",
      source,
      latest,
    ),
  );
  await until(() => !reader.copyFormatted.disabled, "Latest refresh failed");
  check(
    reader.preview.querySelectorAll("strong").length === 1 &&
      reader.preview.textContent.includes("$a + **b**$"),
    "Math was interpreted as Markdown",
  );
};

const resetAfterCopy = async (reader: Reader) => {
  const write = Promise.withResolvers<boolean>();
  Object.defineProperty(reader.clipboard, "clipboard", {
    configurable: true,
    value: { writeText: () => write.promise },
  });
  reader.copyFormatted.click();
  reader.element("#reset").click();
  write.reject(new Error("Clipboard denied"));
  await reader.setLocale("de");
  check(
    reader.manual.hidden && reader.field.value === "",
    "A stale clipboard denial reopened an old manual copy",
  );
  check(
    reader.element<HTMLInputElement>('input[value="original"]').checked &&
      reader.minimum.value === "3" &&
      reader.ratio.value === "0.5",
    "Reset did not restore opening controls",
  );
  check(
    reader.source.value === source && reader.requests.length === 2,
    "Reset changed the applied source or made an Original request",
  );
};

export const exerciseControls = async () => {
  const reader = await openReader();

  try {
    await originalView(reader);
    await queuedRefresh(reader);
    await resetAfterCopy(reader);
  } finally {
    await reader.close();
  }
};
