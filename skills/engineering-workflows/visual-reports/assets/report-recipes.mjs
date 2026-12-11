// Original compositions, not copied upstream templates. SPDX-License-Identifier: Apache-2.0
// Upstream numbers are a coverage index, not a runtime dependency or code provenance claim.
import { analysisRecipes } from "./report-recipes-analysis.mjs";
import { explanationRecipes } from "./report-recipes-explanation.mjs";
import { deliveryRecipes } from "./report-recipes-delivery.mjs";
import { editorsRecipes } from "./report-recipes-editors.mjs";

export const recipes = Object.freeze(
  [
    ["r01", "Codeansätze vergleichen", ["comparison", "code"]],
    ["r02", "Visuelle Designrichtungen", ["variants", "comparison"]],
    ["r03", "Pull-Request-Code-Review", ["diff", "table", "fileTree"]],
    ["r04", "Code und Datenfluss verstehen", ["code", "graph"]],
    ["r05", "Designsystem dokumentieren", ["table", "variants"]],
    ["r06", "Komponentenvarianten", ["variants", "table"]],
    ["r07", "Motion-Prototyp", ["motion", "text"]],
    ["r08", "Interaktionsprototyp", ["prototype"]],
    ["r09", "Präsentation", ["slides"]],
    ["r10", "Beschriftete SVG-Illustration", ["graph", "text"]],
    ["r11", "Statusbericht", ["metrics", "steps"]],
    ["r12", "Incident-Bericht", ["timeline", "text", "steps"]],
    ["r13", "Ablaufdiagramm", ["graph"]],
    ["r14", "Funktion erklären", ["graph", "text"]],
    ["r15", "Konzept erklären und behalten", ["graph", "text", "steps"]],
    ["r16", "Implementierungsplan", ["timeline", "steps"]],
    ["r17", "Pull-Request-Beschreibung", ["diff", "fileTree", "steps"]],
    ["r18", "Lokales Triage-Board", ["board"]],
    ["r19", "Lokaler Feature-Flag-Editor", ["flags"]],
    ["r20", "Lokaler Prompt-Tuner", ["prompt"]],
    ["r21", "Dashboard", ["metrics", "comparison", "table"]],
    ["r22", "Interaktive Tabelle", ["table"]],
    ["r23", "Systemarchitektur", ["graph", "table"]],
    ["r24", "Zeitplan und Gantt", ["timeline", "table"]],
  ].map(([id, title, kinds]) =>
    Object.freeze({ id, upstreamNumber: id.slice(1), title, kinds: Object.freeze(kinds) }),
  ),
);

const recipeSections = new Map([
  ...analysisRecipes,
  ...explanationRecipes,
  ...deliveryRecipes,
  ...editorsRecipes,
]);

const recipeGoal = (id) => {
  if (["r01", "r02", "r21"].includes(id)) {
    return "decide";
  }

  return ["r16", "r17", "r18"].includes(id) ? "execute" : "understand";
};

/** Recipes only compose blocks; they never own a second HTML/CSS implementation. */
export const exampleReport = function exampleReport(id) {
  const recipe = recipes.find((entry) => entry.id === id);

  if (!recipe) {
    throw new TypeError(`Unknown recipe ${id}`);
  }

  const metadata = {
    schemaVersion: 1,
    id,
    title: recipe.title,
    goal: recipeGoal(id),
    style: "current",
  };

  if (id === "r09") {
    metadata.presentation = "slides";
  }

  return {
    ...metadata,
    takeaway:
      "Fiktives Funktionsbeispiel: Inhalte, Bedingungen und Quellen bleiben in allen Ausgabeformaten erhalten.",
    criticalCaveats: [
      "Alle Werte, Rollen, Zeitangaben und Fälle sind fiktive Demonstrationen. Keine Produktdaten, Messnachweise oder Leistungsversprechen.",
    ],
    sources: [
      {
        id: "demo",
        label: "Originales fiktives Demonstrationsmodell im Visual-Reports-Skill",
        state: "fictional",
        asOf: "2026-10-20",
      },
    ],
    sections: recipeSections.get(id)(),
  };
};
