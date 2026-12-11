import { words } from "../locale";
import type { StepId } from "./steps";

const prose: StepId[] = ["start", "coding", "task", "audience", "clarity", "direct"];
const agent: StepId[] = ["start", "coding", "task", "audience", "compress"];
const reading: StepId[] = ["start", "coding", "task", "reading"];

const example = (id: StepId, de: string, en: string, route: StepId[]) => ({
  id,
  prompt: words(de, en),
  route: [...route, "verify", "done"] satisfies StepId[],
});

export const examples = [
  example(
    "standard",
    "Wie bereite ich ein kurzes Teammeeting vor?",
    "How do I prepare a short team meeting?",
    [...prose, "standard"],
  ),
  example(
    "caveman",
    "Welcher Git-Befehl zeigt den aktuellen Branch?",
    "Which Git command shows the current branch?",
    [...prose, "caveman"],
  ),
  example(
    "detail",
    "Vergleiche SQLite und PostgreSQL für unser Projekt. Begründe die Empfehlung.",
    "Compare SQLite and PostgreSQL for our project and justify the recommendation.",
    [...prose, "requirement", "detail"],
  ),
  example(
    "compact",
    "Fasse Fehler, Ursache und Fix in genau einer Zeile zusammen. Behalte den Fehlercode.",
    "Summarize the error, cause and fix in one line. Keep the error code.",
    [...prose, "requirement", "compact"],
  ),
  example(
    "normal",
    "Formuliere eine einfühlsame Kondolenznachricht.",
    "Write a compassionate condolence message.",
    ["start", "coding", "task", "audience", "clarity", "normal"],
  ),
  example(
    "handoff",
    "Übergib dem nächsten Agenten die Testergebnisse mit allen Belegen.",
    "Hand off the test results to the next agent with all evidence.",
    [...agent, "handoff"],
  ),
  example(
    "agentCompact",
    "Übergib dem nächsten Agenten den Befund in einem Satz. Behalte Pfad und Fehlercode exakt.",
    "Hand off the finding to the next agent in one sentence. Keep the path and error code exact.",
    [...agent, "classical", "agentCompact"],
  ),
  example(
    "mega",
    "Verdichte die Übergabe für einen Agenten, der klassisches Chinesisch versteht und akzeptiert.",
    "Compress the handoff for an agent that understands and accepts Classical Chinese.",
    [...agent, "classical", "mega"],
  ),
  example(
    "reader",
    "Zeig mir diesen Absatz im interaktiven Bionic Reader.",
    "Show this paragraph in the interactive Bionic Reader.",
    [...reading, "reader"],
  ),
  example(
    "markdown",
    "Gib mir diesen Absatz mit Bionic-Hervorhebung als Markdown.",
    "Give me this paragraph as Markdown with Bionic emphasis.",
    [...reading, "markdown"],
  ),
  example(
    "ponytailLite",
    "Setze die vorgegebene Funktion exakt als Schleife um. Gib nur den Code aus.",
    "Implement the specified function using a loop. Return only code.",
    ["start", "coding", "ponytail", "ponytailLite", "task", "exact"],
  ),
  example(
    "ponytailFull",
    "Implementiere einen CSV-Export. Wähle die einfachste vollständige Lösung. Gib nur den Code aus.",
    "Implement CSV export using the simplest complete approach. Return only code.",
    ["start", "coding", "ponytail", "ponytailFull", "task", "exact"],
  ),
  example(
    "ponytailUltra",
    "Setze die Korrektur um. Prüfe zuerst, ob der zusätzliche Cache dafür nötig ist. Gib nur den Code aus.",
    "Implement the fix. First check whether the extra cache is necessary. Return only code.",
    ["start", "coding", "ponytail", "ponytailUltra", "task", "exact"],
  ),
];

const strategies = new Set<StepId>(["ponytailLite", "ponytailFull", "ponytailUltra"]);

export const highlightedResults = (route: StepId[]) => {
  const end = route.at(-1);
  const review = route.indexOf("verify");
  const output = end === "done" ? route[review - 1] : end;

  return [...route.filter((id) => strategies.has(id)), output].filter((id) => id !== undefined);
};
