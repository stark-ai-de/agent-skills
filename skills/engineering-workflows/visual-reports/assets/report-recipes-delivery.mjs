import { section } from "./report-recipe-section.mjs";
import { graph, steps } from "./report-recipe-comparison-data.mjs";
import { timeline, files, diff } from "./report-recipe-delivery-data.mjs";

export const deliveryRecipes = [
  [
    "r13",
    () => {
      const d = {
        nodes: [
          { id: "input", label: "Eingabe", x: 220, y: 10 },
          { id: "check", label: "Vollständig?", x: 220, y: 110 },
          { id: "accept", label: "Übernehmen", x: 20, y: 250 },
          { id: "review", label: "Manuell prüfen", x: 440, y: 250 },
        ],
        edges: [
          { from: "input", to: "check", label: "prüfen" },
          { from: "check", to: "accept", label: "ja" },
          { from: "check", to: "review", label: "nein / unbekannt" },
        ],
      };

      return [section(["flow", "graph"], "Entscheidung mit Fehlerpfad", d)];
    },
  ],
  [
    "r14",
    () => [
      section(["feature", "graph"], "Wie der vollständige Export funktioniert", graph()),
      section(["limits", "text"], "Funktion und Grenze", {
        paragraphs: [
          "Browserfilter ändern nur die Darstellung. HTML, JSON und Markdown exportieren den vollständigen Arbeitsstand; das Original bleibt separat erhalten.",
          "Bearbeitete HTML-, Markdown- und JSON-Exporte enthalten denselben vollständigen Arbeitsstand und kennzeichnen Nutzerfelder; das ursprüngliche JSON bleibt getrennt. Keine Quelldatei wird automatisch geändert.",
        ],
      }),
    ],
  ],
  [
    "r15",
    () => [
      section(["concept", "graph"], "Eine maßgebliche Quelle verstehen", graph()),
      section(["recall", "text"], "Optionaler Denkanstoß", {
        paragraphs: [
          "Warum führen drei separat gepflegte Exporte zu Widersprüchen? Weil spätere Änderungen nur in einem Format ankommen können. Ein gemeinsames Modell vermeidet diese zusätzliche Pflege.",
          "Die Grafik und Frage sind Erklärhilfen, kein Nachweis eines Lern- oder Erinnerungseffekts.",
        ],
      }),
      section(["example", "steps"], "An einem Beispiel anwenden", steps()),
    ],
  ],
  [
    "r16",
    () => [
      section(["plan", "timeline"], "Phasen und Abhängigkeiten", timeline()),
      section(["acceptance", "steps"], "Prüfbare Meilensteine", steps()),
    ],
  ],
  [
    "r17",
    () => [
      section(["change", "diff"], "Was und warum", diff()),
      section(["files", "fileTree"], "Dateiübergabe mit Rollen", files()),
      section(["tests", "steps"], "Tests und Reviewer-Hinweise", steps()),
    ],
  ],
  [
    "r18",
    () => [
      section(
        ["board", "board"],
        "Aufgaben lokal sortieren",
        {
          columns: ["Backlog", "In Prüfung", "Erledigt"],
          cards: [
            {
              id: "task-a",
              label: "Quellen zuordnen",
              column: "Backlog",
              priority: "Hoch",
              description: "Belege und sichtbare Lücken ergänzen.",
            },
            {
              id: "task-b",
              label: "Exporte prüfen",
              column: "In Prüfung",
              priority: "Normal",
              description: "Gleiche Informationen in drei Formaten nachweisen.",
            },
          ],
        },
        [
          "Drag-and-drop oder tastaturbedienbare Auswahl; kein Team-Sync und keine Serverpersistenz.",
        ],
      ),
    ],
  ],
];
