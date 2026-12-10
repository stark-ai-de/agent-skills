export const timeline = () => ({
  tasks: [
    {
      id: "inspect",
      label: "Analyse",
      owner: "Beispielrolle A",
      start: "2026-01-05",
      end: "2026-01-07",
      progress: 100,
    },
    {
      id: "build",
      label: "Umsetzung",
      owner: "Beispielrolle B",
      start: "2026-01-08",
      end: "2026-01-13",
      progress: 50,
    },
    {
      id: "review",
      label: "Abnahme",
      owner: "Beispielrolle A",
      start: "2026-01-14",
      end: "2026-01-14",
      progress: 0,
    },
  ],
  dependencies: [
    { from: "inspect", to: "build" },
    { from: "build", to: "review" },
  ],
});

export const metrics = () => ({
  items: [
    {
      label: "Erfasste Datensätze",
      value: 12,
      unit: "von 15",
      context: "Fiktiver gemeinsamer Datenstand; 3 nicht geprüft",
      state: "fictional",
    },
    {
      label: "Offene Prüfungen",
      value: 3,
      unit: "Fälle",
      context: "Nicht automatisch als Fehler behandeln",
      state: "fictional",
    },
    {
      label: "Gemessener Zeitgewinn",
      value: null,
      unit: "min",
      context: "Keine Messung vorhanden",
      state: "unknown",
    },
  ],
});

export const files = () => ({
  entries: [
    { path: "example/source.json", status: "changed", role: "Maßgebliche Beispieldaten" },
    {
      path: "example/report.html",
      status: "added",
      role: "Generierter Output; nicht parallel pflegen",
    },
    {
      path: "example/archive.md",
      from: "example/notes.md",
      status: "moved",
      role: "Umbenannte Dokumentation",
    },
    { path: "example/old.html", status: "deleted", role: "Veralteter Beispieloutput" },
    {
      path: "example/.cache/",
      status: "context",
      role: "Lokaler ignorierter Zustand; nicht Bestandteil eines Exports",
    },
  ],
});

export const code = () => ({
  blocks: [
    {
      label: "Direkte Zuordnung",
      code: "const rows = input.map(toRow);",
      notes: ["Weniger Schritte; Annahme: bereits geprüfte Eingaben."],
    },
    {
      label: "Validierung vor Zuordnung",
      code: "validate(input);\nconst rows = input.map(toRow);",
      notes: ["Zusätzliche Vorbedingungsprüfung; Fehlermeldungen explizit behandeln."],
    },
  ],
});

export const diff = () => ({
  before: "return input.map(toRow);",
  after: "validate(input);\nreturn input.map(toRow);",
  notes: [
    "Beispieldiff, nicht aus einem realen Repository. Validierung allein beweist keine vollständige Sicherheit.",
  ],
});
