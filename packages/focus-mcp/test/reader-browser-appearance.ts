import { check, until } from "./reader-browser-host.ts";
import type { Reader } from "./reader-browser-host.ts";

const checkTheme = async (reader: Reader, theme: "light" | "dark") => {
  const root = reader.doc.documentElement;
  check(root.dataset.theme === theme, `Missing ${theme} SDK theme`);
  check(root.style.colorScheme === theme, `Missing ${theme} native theme`);
  const expected = theme === "dark" ? "rgb(13, 13, 13)" : "rgb(255, 255, 255)";
  await until(
    () => getComputedStyle(reader.copyFormatted).color === expected,
    `Solid button ignores the ${theme} SDK text token`,
  );
  const text = getComputedStyle(reader.copyFormatted).color;
  const background = getComputedStyle(reader.copyFormatted, "::before").backgroundColor;
  check(text !== background, `Solid button label has no contrast in ${theme}`);
};

export const checkReaderAppearance = async (
  reader: Reader,
  theme: "light" | "dark",
): Promise<void> => {
  await checkTheme(reader, theme);
  const thumb = reader.element('[role="slider"]');
  await until(
    () => thumb.getClientRects().length > 0 && thumb.getAttribute("aria-valuenow") === "50",
    "SDK slider thumb is hidden or has no current value",
  );
  thumb.focus();
  check(reader.doc.activeElement === thumb, "SDK slider thumb cannot receive keyboard focus");
  check(thumb.getAttribute("aria-label") === "Präfix-Anteil", "Slider has no German name");
  check(reader.ratio.readOnly, "Slider value allows delayed freeform text edits");
  const segmentLabel = reader.element('[role="radio"] > span');
  check(getComputedStyle(segmentLabel).position === "relative", "SDK utility CSS missing");

  await reader.setLocale("en");
  check(thumb.getAttribute("aria-label") === "Prefix ratio", "Slider name did not localize");
  const label = reader.element('#copy-formatted [data-i18n="copyFormatted"]');
  check(label.textContent === "Copy formatted Markdown", "Button label did not localize");
  check(
    label.parentElement !== reader.copyFormatted &&
      label.parentElement !== null &&
      getComputedStyle(label.parentElement).position === "relative",
    "Localization destroyed the SDK button label layer",
  );

  const other = theme === "dark" ? "light" : "dark";
  reader.host.setHostContext({ theme: other });
  await until(() => reader.doc.documentElement.dataset.theme === other, "Theme change missing");
  await checkTheme(reader, other);
  await reader.setLocale("de");
};
