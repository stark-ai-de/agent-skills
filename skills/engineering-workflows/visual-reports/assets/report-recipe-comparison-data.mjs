import { cell } from "./report-recipe-section.mjs";

export const comparison = () => ({
  options: [
    { id: "a", label: "Variante A", note: "Einfacher Ausgangspunkt" },
    { id: "b", label: "Variante B", note: "Zusätzliche Prüfung" },
    { id: "c", label: "Variante C", note: "Noch nicht gemessen" },
  ],
  criteria: [
    {
      id: "latency",
      label: "Laufzeit",
      unit: "ms",
      context: "Fiktiver gleicher Einzelauftrag; keine Produktmessung",
      direction: "lower",
      values: { a: cell(30), b: cell(45), c: cell(null, "Fehlende Messung ist nicht 0 ms") },
    },
    {
      id: "coverage",
      label: "Dokumentierte Fälle",
      unit: "/ 10",
      context: "Fiktiver gemeinsamer Nenner; kein Qualitätsscore",
      direction: "higher",
      values: {
        a: cell(6),
        b: cell(8),
        c: cell(4, "Nicht mit ausgelieferten Funktionen gleichsetzen"),
      },
    },
    {
      id: "state",
      label: "Freigabestatus",
      unit: "",
      context: "Status, keine numerische Rangfolge",
      direction: "none",
      values: {
        a: cell("Prüfung offen"),
        b: cell("Prüfung offen"),
        c: {
          value: "Geplant",
          state: "planned",
          note: "Noch nicht verfügbar",
          sourceIds: ["demo"],
        },
      },
    },
  ],
});

export const grid = () => ({
  columns: [
    { id: "name", label: "Eintrag" },
    { id: "value", label: "Wert" },
    { id: "state", label: "Status / Bedingung" },
  ],
  rows: [
    { id: "a", cells: { name: "Alpha", value: 2, state: "fictional: Beispiel" } },
    { id: "b", cells: { name: "Beta", value: 10, state: "planned: nicht verfügbar" } },
    {
      id: "c",
      cells: { name: "Gamma", value: null, state: "unknown: nicht als fehlend bewerten" },
    },
  ],
});

export const variants = () => ({
  items: [
    {
      label: "Neutral",
      text: "Gleicher Inhalt, ruhige matte Darstellung.",
      tone: "neutral",
      status: "In Prüfung",
      progress: 72,
    },
    {
      label: "Mint",
      text: "Gleicher Inhalt, ruhige matte Darstellung.",
      tone: "mint",
      status: "In Prüfung",
      progress: 72,
    },
    {
      label: "Gold",
      text: "Gleicher Inhalt, ruhige matte Darstellung.",
      tone: "gold",
      status: "In Prüfung",
      progress: 72,
    },
  ],
});

export const graph = () => ({
  nodes: [
    { id: "source", label: "Quelle", x: 20, y: 20 },
    { id: "model", label: "Reportmodell", x: 260, y: 140 },
    { id: "html", label: "HTML", x: 20, y: 280 },
    { id: "md", label: "Markdown", x: 260, y: 280 },
    { id: "json", label: "JSON", x: 500, y: 280 },
  ],
  edges: [
    { from: "source", to: "model", label: "zuordnen" },
    { from: "model", to: "html", label: "darstellen" },
    { from: "model", to: "md", label: "lesen" },
    { from: "model", to: "json", label: "auswerten" },
  ],
});

export const steps = () => ({
  items: [
    {
      label: "Quellen prüfen",
      action: "Datenstand und fehlende Belege erfassen.",
      success:
        "Jede entscheidende Aussage hat einen nachvollziehbaren Beleg oder eine sichtbare Lücke.",
      recovery: "Unbekannt markieren; keine Werte ergänzen oder Quellen erfinden.",
    },
    {
      label: "Ergebnis prüfen",
      action: "Vergleich und vollständige Exporte anhand derselben Daten öffnen.",
      success: "Werte, Einheiten und Einschränkungen stimmen überein.",
      recovery: "Zuordnung korrigieren und alle Formate erneut erzeugen.",
    },
  ],
});
