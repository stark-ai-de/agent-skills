import type { Facts } from "./facts";
import type { Text } from "./locale";
import { words } from "./locale";

type Example = readonly [prompt: Text, facts: Partial<Facts>, expected: string];

type Pair = readonly [id: string, a: Example, b: Example];

const pairs: readonly Pair[] = [
  [
    "branch",
    [
      words(
        "Welcher Befehl zeigt meinen aktuellen Branch?",
        "Which command shows my current branch?",
      ),
      { short: true },
      "caveman",
    ],
    [
      words("Welcher Branch ist gerade aktiv?", "Which branch is active now?"),
      { short: true, observed: true },
      "caveman",
    ],
  ],
  [
    "reader-rewrite",
    [
      words("Öffne den Absatz im Focus Reader.", "Open the paragraph in Focus Reader."),
      { intent: "reader" },
      "reader",
    ],
    [
      words("Formuliere denselben Absatz in Caveman um.", "Rewrite that paragraph in Caveman."),
      { intent: "rewrite", profile: "caveman" },
      "caveman",
    ],
  ],
  [
    "json",
    [
      words("Gib nur das exakte JSON aus.", "Return only the exact JSON."),
      { format: "exact" },
      "exact",
    ],
    [
      words(
        "Gib das JSON und eine separate Erklärung aus.",
        "Return the JSON and a separate explanation.",
      ),
      { format: "artifact-explanation", detail: true },
      "detail",
    ],
  ],
  [
    "branch-safety",
    [
      words(
        "Mit welchem Befehl lösche ich einen lokalen Branch?",
        "What command deletes a local branch?",
      ),
      { short: true },
      "caveman",
    ],
    [
      words("Kann ich diesen Branch sicher löschen?", "Can I safely delete this branch?"),
      { short: true, detail: true },
      "detail",
    ],
  ],
  [
    "reader-mode",
    [
      words("Öffne die Passage mit Reglern.", "Open the passage with controls."),
      { intent: "reader" },
      "reader",
    ],
    [
      words(
        "Gib die hervorgehobene Passage im Chat aus.",
        "Return the emphasized passage in chat.",
      ),
      { intent: "reader-text" },
      "reader-text",
    ],
  ],
  [
    "megacave",
    [
      words(
        "Übergib den Befund an den nächsten Agenten.",
        "Hand off the finding to the next agent.",
      ),
      { audience: "agent" },
      "handoff",
    ],
    [
      words("Nutze Megacave für die Agentenübergabe.", "Use Megacave for the agent handoff."),
      { audience: "agent", profile: "megacave" },
      "megacave",
    ],
  ],
  [
    "ponytail",
    [words("Repariere den Login-Test.", "Fix the login test."), { coding: true }, "standard"],
    [
      words(
        "Repariere den Login-Test mit Ponytail lite.",
        "Fix the login test with Ponytail lite.",
      ),
      { coding: true, ponytail: "lite" },
      "standard",
    ],
  ],
  [
    "bionic",
    [
      words("Erkläre die Änderung mit Bionic Reading.", "Explain the change with Bionic Reading."),
      { bionic: "on" },
      "standard",
    ],
    [
      words(
        "Speichere die Erklärung als wiederverwendbares Markdown.",
        "Save the explanation as reusable Markdown.",
      ),
      { bionic: "on", format: "artifact" },
      "artifact",
    ],
  ],
  [
    "audience",
    [words("Gib mir die Testergebnisse.", "Give me the test results."), {}, "standard"],
    [
      words(
        "Übergib die Testergebnisse an den nächsten Agenten.",
        "Hand the test results to the next agent.",
      ),
      { audience: "agent" },
      "handoff",
    ],
  ],
  [
    "evidence",
    [
      words(
        "Fasse die Belege für einen Agenten ohne Verluste zusammen.",
        "Summarize the evidence without loss for an agent.",
      ),
      { audience: "agent", evidence: true, lossless: true },
      "ultracave",
    ],
    [
      words(
        "Übergib die Belege. Jede Verdichtung würde Details entfernen.",
        "Hand off the evidence. Any compression would remove details.",
      ),
      { audience: "agent", evidence: true },
      "handoff",
    ],
  ],
  [
    "clarity",
    [
      words("Erkläre die Risiken und Alternativen.", "Explain the risks and alternatives."),
      { detail: true },
      "detail",
    ],
    [
      words("Gib die Warnung in einer eindeutigen Form aus.", "State the warning unambiguously."),
      { sensitive: true, unclearWithStyle: true, detail: true },
      "normal",
    ],
  ],
  [
    "artifact",
    [
      words(
        "Erzeuge ein wiederverwendbares Entscheidungsdokument.",
        "Create a reusable decision document.",
      ),
      { format: "artifact" },
      "artifact",
    ],
    [
      words(
        "Schreibe den Begleittext zum Dokument in Caveman.",
        "Write the document's accompanying message in Caveman.",
      ),
      { format: "artifact-explanation", profile: "caveman" },
      "caveman",
    ],
  ],
];

export const cases = pairs.flatMap(([id, ...examples], index) =>
  examples.map(([prompt, facts, expected], member) => ({
    id: id + (member === 0 ? "-a" : "-b"),
    prompt,
    facts,
    expected,
    phase: index < 8 ? "development" : "verification",
  })),
);
