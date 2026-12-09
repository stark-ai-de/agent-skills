import { section } from "./report-recipe-section.mjs";
import { comparison, grid, variants, graph } from "./report-recipe-comparison-data.mjs";
import { files, code, diff } from "./report-recipe-delivery-data.mjs";

export const analysisRecipes = [
  [
    "r01",
    () => [
      section(["compare", "comparison"], "Ansätze direkt vergleichen", comparison()),
      section(["code", "code"], "Code und Bedingungen", code()),
    ],
  ],
  [
    "r02",
    () => [
      section(["variants", "variants"], "Gleicher Inhalt, drei Richtungen", variants()),
      section(["compare", "comparison"], "Gemeinsame Kriterien statt Einzelgalerien", comparison()),
    ],
  ],
  [
    "r03",
    () => [
      section(["diff", "diff"], "Änderung und Befund", diff()),
      section(["findings", "table"], "Befunde, Schwere und Grenzen", grid()),
      section(["files", "fileTree"], "Betroffene Dateien", files()),
    ],
  ],
  [
    "r04",
    () => [
      section(["code", "code"], "Schrittweise Erklärung", code()),
      section(["flow", "graph"], "Eingabe und Ausgabe", graph()),
    ],
  ],
  [
    "r05",
    () => {
      const d = grid();
      d.rows = [
        {
          id: "space",
          cells: {
            name: "Abstand",
            value: "1.3rem",
            state: "Konfigurierbar, keine globale Nutzerpräferenz",
          },
        },
        {
          id: "type",
          cells: {
            name: "Schrift",
            value: "System Sans",
            state: "Fallback; keine Schriftdateien übertragen",
          },
        },
      ];

      return [
        section(["tokens", "table"], "Designparameter", d),
        section(["variants", "variants"], "Zurückhaltende Beispiele", variants()),
      ];
    },
  ],
  [
    "r06",
    () => [
      section(["variants", "variants"], "Varianten bei gleichem Fortschritt", variants()),
      section(["props", "table"], "Eigenschaften und Zustände", grid()),
    ],
  ],
];
