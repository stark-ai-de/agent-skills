import { check, openReader, until } from "./reader-browser-host.ts";
import type { Reader } from "./reader-browser-host.ts";
import { options, result, unavailable } from "./reader-browser-data.ts";
import { exerciseControls } from "./reader-browser-controls.ts";
import { checkReaderAppearance } from "./reader-browser-appearance.ts";

const original = "Opening passage\r\n\r\n`<Label>`\r\n";
const corrected = "Corrected passage\n\n`<Label>`  \n";
const formatted = "**Corr**ected passage\n\n`<Label>`  \n";
const openingResult = "**Open**ing passage\r\n\r\n`<Label>`\r\n";

const sendInput = (reader: Reader) =>
  reader.host.sendToolInput({ arguments: { markdown: original, options } });

const sendResult = (reader: Reader) => reader.host.sendToolResult(result(openingResult, original));

const copySelection = (reader: Reader) => {
  check(!reader.manual.hidden && reader.field.readOnly, "Manual copy field unavailable");
  check(reader.doc.activeElement === reader.field, "Manual copy field did not receive focus");
  check(
    reader.field.selectionStart === 0 && reader.field.selectionEnd === reader.field.value.length,
    "Manual copy did not select the whole passage",
  );
  const clipboardData = new DataTransfer();
  reader.field.dispatchEvent(
    new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData }),
  );

  return clipboardData.getData("text/plain");
};

const hydrate = async (reader: Reader, resultFirst: boolean) => {
  Object.defineProperty(reader.clipboard, "clipboard", { configurable: true, value: undefined });

  if (resultFirst) {
    await sendResult(reader);
    await until(
      () => reader.preview.querySelector("strong")?.textContent === "Open",
      "Restored result missing",
    );
    check(
      reader.copyOriginal.disabled && reader.ratio.disabled,
      "Restored Reader enabled source actions",
    );
    check(
      reader.status.textContent.includes("Originaltext"),
      "Restored Reader omitted paste instructions",
    );
    reader.copyFormatted.click();
    check(
      copySelection(reader) === openingResult,
      "Manual copy changed restored Markdown or its line endings",
    );
  } else {
    await reader.host.sendToolInputPartial({ arguments: { markdown: "Draft" } });
    await reader.setLocale("en");
    check(
      reader.copyOriginal.disabled && reader.ratio.disabled && reader.source.value === "",
      "Partial input enabled Reader controls",
    );
    await reader.setLocale("de");
    await sendInput(reader);
    await until(() => !reader.copyOriginal.disabled, "Opening source missing");
    reader.copyOriginal.click();
    check(copySelection(reader) === original, "Manual copy changed original line endings");
  }
};

const failRefreshAndReplay = async (reader: Reader, resultFirst: boolean) => {
  reader.source.value = corrected;
  reader.apply.click();
  await until(() => reader.requests.length === 1, "Apply did not request formatting");
  check(reader.requests[0].source === corrected, "Apply sent a different source");
  check(
    reader.manual.hidden && reader.field.value === "",
    "Old manual copy remained available after Apply",
  );
  reader.requests[0].reply(unavailable);
  await until(() => !reader.retry.hidden, "Failed refresh omitted Retry");

  if (resultFirst) {
    await sendInput(reader);
    await sendResult(reader);
  } else {
    await sendResult(reader);
    await sendInput(reader);
  }

  await reader.host.sendToolResult(unavailable);
  // SDK notifications arrive in order; the locale change fences the replay.
  await reader.setLocale("en");
  check(
    reader.source.value === corrected && reader.preview.textContent.includes("Corrected passage"),
    "Opening replay replaced the applied source",
  );
  check(
    !reader.retry.hidden && reader.copyFormatted.disabled,
    "Opening replay made failed formatting current",
  );
};

const retryAndCopy = async (reader: Reader) => {
  reader.retry.click();
  await until(() => reader.requests.length === 2, "Retry did not call the formatter");
  check(reader.requests[1].source === corrected, "Retry did not use the applied correction");
  reader.requests[1].reply(result(formatted, corrected));
  await until(() => !reader.copyFormatted.disabled, "Retry did not restore formatted copy");
  check(
    reader.preview.querySelector("code")?.textContent === "<Label>",
    "Inline code displayed HTML entities",
  );
  const writes: string[] = [];
  Object.defineProperty(reader.clipboard, "clipboard", {
    value: {
      writeText: (value: string) => {
        writes.push(value);

        return Promise.resolve();
      },
    },
  });
  reader.copyOriginal.click();
  reader.copyFormatted.click();
  check(
    writes.length === 2 && writes[0] === corrected && writes[1] === formatted,
    "Clipboard changed source or formatted Markdown",
  );
  reader.element<HTMLButtonElement>('[role="radio"]:nth-of-type(1)').click();
  reader.element<HTMLButtonElement>('[role="radio"]:nth-of-type(2)').click();
  check(
    !reader.copyFormatted.disabled &&
      reader.preview.querySelector("strong")?.textContent === "Corr",
    "Returning to Formatted discarded an available result",
  );
  await reader.setLocale("de");
  check(
    reader.requests.length === 2,
    "View switch needlessly requested the current formatting again",
  );
};

const lateOpening = async (resultFirst: boolean) => {
  const reader = await openReader();

  try {
    await hydrate(reader, resultFirst);
    await failRefreshAndReplay(reader, resultFirst);
    await retryAndCopy(reader);
  } finally {
    await reader.close();
  }
};

const checkHostLayouts = async () => {
  const source = "Grüße aus Köln – Äpfel & Öl.";
  const formattedGerman = "**Grü**ße **au**s **Kö**ln – **Äpf**el & Öl.";

  const checkLayout = async (width: number, theme: "light" | "dark") => {
    const reader = await openReader(width, theme);

    try {
      await reader.host.sendToolInput({ arguments: { markdown: source, options } });
      await reader.host.sendToolResult(result(formattedGerman, source, options));
      await until(() => !reader.copyFormatted.disabled, "Reader did not hydrate");
      const root = reader.doc.documentElement;
      check(root.style.colorScheme === theme, `Missing ${theme} host theme`);
      await checkReaderAppearance(reader, theme);
      check(
        reader.frame.clientWidth === width && root.scrollWidth <= root.clientWidth,
        `Overflow at ${width}px (${theme}): ${root.scrollWidth}`,
      );
      check(reader.preview.textContent.trim() === source, "Reader changed the visible German text");
      const copied: string[] = [];
      Object.defineProperty(reader.clipboard, "clipboard", {
        configurable: true,
        value: {
          writeText: (value: string) => {
            copied.push(value);

            return Promise.resolve();
          },
        },
      });
      reader.copyOriginal.click();
      reader.copyFormatted.click();
      check(
        copied[0] === source && copied[1] === formattedGerman,
        "German clipboard bytes changed",
      );
    } finally {
      await reader.close();
    }
  };

  await checkLayout(390, "light");
  await checkLayout(390, "dark");
  await checkLayout(706, "light");
  await checkLayout(706, "dark");
};

try {
  await lateOpening(false);
  await lateOpening(true);
  await exerciseControls();
  await checkHostLayouts();
  await fetch("/result", { method: "POST", body: "ok" });
} catch (error) {
  await fetch("/result", { method: "POST", body: String(error) });
}
