import { section } from "./report-recipe-section.mjs";
import { comparison, grid, graph } from "./report-recipe-comparison-data.mjs";
import { timeline, metrics } from "./report-recipe-delivery-data.mjs";

export const editorsRecipes = [
  [
    "r19",
    () => [
      section(["flags", "flags"], "Flags als lokalen Entwurf prüfen", {
        flags: [
          {
            id: "preview",
            label: "Vorschau",
            scope: "Lokales Beispielszenario",
            enabled: true,
            rollout: 25,
          },
          {
            id: "new-flow",
            label: "Neuer Ablauf",
            scope: "Lokales Beispielszenario",
            enabled: false,
            rollout: 0,
          },
        ],
      }),
    ],
  ],
  [
    "r20",
    () => [
      section(
        ["prompt", "prompt"],
        "Prompt und Parameter lokal bearbeiten",
        {
          system: "Fasse die bereitgestellten Quellen zusammen. Markiere fehlende Belege.",
          user: "Vergleiche die Optionen anhand derselben Kriterien.",
          temperature: 0.2,
          maxTokens: 1200,
        },
        ["Keine Modell-API angeschlossen. Die Vorschau zeigt nur den lokalen Request-Entwurf."],
      ),
    ],
  ],
  [
    "r21",
    () => [
      section(["metrics", "metrics"], "Kennzahlen mit Bezugsrahmen", metrics()),
      section(["compare", "comparison"], "Optionen und Kennzahlen gleichzeitig", comparison()),
      section(["records", "table"], "Datensätze nachschlagen", grid()),
    ],
  ],
  [
    "r22",
    () => [
      section(["table", "table"], "Suchen und numerisch sortieren", grid(), [
        "Null bleibt unbekannt. Sortierung und Filter verändern den Export nicht.",
      ]),
    ],
  ],
  [
    "r23",
    () => [
      section(["architecture", "graph"], "Quelle, Adapter und gemeinsamer Renderer", graph()),
      section(["inventory", "table"], "Komponenten und Verantwortlichkeiten", grid()),
    ],
  ],
  [
    "r24",
    () => [
      section(["timeline", "timeline"], "Phasen, Abhängigkeiten und Meilenstein", timeline()),
      section(["inventory", "table"], "Ergänzende Nachschlageansicht", grid()),
    ],
  ],
];
