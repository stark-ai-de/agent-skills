const labels = {
  en: {
    title: "Focus Reader",
    retry: "Retry formatting",
    unsafe: "Original shown because the Markdown cannot be formatted safely.",
    view: "View",
    original: "Original",
    formatted: "Formatted",
    ratio: "Prefix ratio",
    minimum: "Minimum word length",
    reset: "Reset",
    edit: "Edit source",
    source: "Original Markdown",
    apply: "Apply source",
    copyOriginal: "Copy original",
    copyFormatted: "Copy formatted Markdown",
    manual: "Select and copy manually",
    controls: "Reader controls",
    preview: "Reader preview",
    waiting: "Waiting for Reader data…",
    ready: "Ready",
    formattedStatus: "Formatted",
    unchanged: "Unchanged",
    originalStatus: "Original",
    loading: "Loading…",
    refresh: "Refresh required",
    unavailable: "Formatting unavailable. Retry when ready.",
    missingSource: "Paste the original passage or reopen Reader to recompute.",
    invalidData: "Invalid Reader data",
  },
  de: {
    title: "Fokus-Lesemodus",
    retry: "Formatierung erneut versuchen",
    unsafe: "Der Markdown-Text lässt sich nicht sicher formatieren. Das Original wird angezeigt.",
    view: "Ansicht",
    original: "Original",
    formatted: "Formatiert",
    ratio: "Präfix-Anteil",
    minimum: "Minimale Wortlänge",
    reset: "Zurücksetzen",
    edit: "Quelle bearbeiten",
    source: "Original-Markdown",
    apply: "Quelle anwenden",
    copyOriginal: "Original kopieren",
    copyFormatted: "Formatiertes Markdown kopieren",
    manual: "Manuell markieren und kopieren",
    controls: "Lesemodus-Steuerung",
    preview: "Lesemodus-Vorschau",
    waiting: "Warte auf Lesemodus-Daten…",
    ready: "Bereit",
    formattedStatus: "Formatiert",
    unchanged: "Unverändert",
    originalStatus: "Original",
    loading: "Wird geladen…",
    refresh: "Aktualisierung erforderlich",
    unavailable: "Formatierung nicht verfügbar. Erneut versuchen.",
    missingSource: "Originaltext einfügen oder den Lesemodus erneut öffnen.",
    invalidData: "Ungültige Lesemodus-Daten",
  },
};

let language: "de" | "en" = "en";

export const readerLanguage = (): "de" | "en" => language;

export const localized = (key: string | undefined): string => {
  if (!key || !(key in labels.en)) {
    return labels[language].invalidData;
  }

  // SAFETY: The own-key check above proves this runtime dataset value is a label key.
  const known = key as keyof typeof labels.en;

  return labels[language][known];
};

export const setLanguage = (locale: string): void => {
  language = locale.toLowerCase().startsWith("de") ? "de" : "en";
  document.documentElement.lang = language;

  for (const node of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
    node.textContent = localized(node.dataset.i18n);
  }

  for (const node of document.querySelectorAll<HTMLElement>("[data-i18n-aria]")) {
    node.setAttribute("aria-label", localized(node.dataset.i18nAria));
  }
};
