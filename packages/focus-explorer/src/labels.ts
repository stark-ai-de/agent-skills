import type { Facts } from "./facts";
import type { Text } from "./locale";
import { words } from "./locale";

const profileLabels = {
  auto: words("Auto", "Auto"),
  off: words("Aus", "Off"),
  normal: words("Normale Prosa", "Plain prose"),
  standard: words("I Have ADHD · Standard", "I Have ADHD · standard"),
  detail: words("I Have ADHD · mit allen Details", "I Have ADHD · full detail"),
  caveman: words("Caveman", "Caveman"),
  ultracave: words("Ultracave", "Ultracave"),
  megacave: words("Megacave", "Megacave"),
  handoff: words("Strukturierte Übergabe", "Structured handoff"),
  reader: words("Focus Reader · interaktiv", "Focus Reader · interactive"),
  "reader-text": words("Focus Reader · formatiertes Markdown", "Focus Reader · formatted Markdown"),
  exact: words("Exakte Ausgabe", "Exact output"),
  artifact: words("Gefordertes Zielformat", "Requested artifact format"),
};

const outputLabels = {
  normal: words("Klare gewöhnliche Prosa.", "Use clear, ordinary prose."),
  standard: words(
    "Ergebnis zuerst, danach die nötigen Schritte.",
    "Lead with the result, then give the essential steps.",
  ),
  detail: words(
    "Gründe, Voraussetzungen, Risiken und Alternativen erhalten.",
    "Preserve reasons, prerequisites, risks and alternatives.",
  ),
  caveman: words(
    "Die technische Antwort kurz und vollständig geben.",
    "Give a short, complete technical answer.",
  ),
  ultracave: words(
    "Verdichten und alle Pflichtangaben und Belege erhalten.",
    "Compress while keeping all required facts and evidence.",
  ),
  megacave: words(
    "Freitext in klassischem Chinesisch. Nur ausdrücklich wählbar.",
    "Use classical Chinese for free text. Requires explicit selection.",
  ),
  handoff: words(
    "Ergebnis, Belege und offene Punkte strukturiert übergeben.",
    "Hand off the result, evidence and open questions in a structured form.",
  ),
  reader: words(
    "Wortlaut behalten. Hervorhebung in der Vorschau einstellen.",
    "Keep the wording and adjust emphasis in the preview.",
  ),
  "reader-text": words(
    "Wortlaut behalten. Die hervorgehobene Passage im Chat anzeigen.",
    "Keep the wording and return the emphasized passage in chat.",
  ),
  exact: words(
    "Nur die verlangte exakte Ausgabe liefern.",
    "Return only the exact requested output.",
  ),
  artifact: words(
    "Das angeforderte Dokument oder Schema unverändert einhalten.",
    "Follow the requested document or schema precisely.",
  ),
};

export const profiles = new Map(Object.entries(profileLabels));

export const explanations = new Map(Object.entries(outputLabels));

type Option = readonly [string, Text];

export const choices: readonly [keyof Facts, Text, readonly Option[]][] = [
  [
    "intent",
    words("Auftrag", "Request"),
    [
      ["answer", words("Antwort oder Bericht", "Answer or report")],
      ["rewrite", words("Passage umformulieren", "Rewrite a passage")],
      ["reader", profileLabels.reader],
      ["reader-text", profileLabels["reader-text"]],
    ],
  ],
  [
    "audience",
    words("Empfänger", "Audience"),
    [
      ["human", words("Mensch", "Human")],
      ["agent", words("Agent", "Agent")],
      ["unknown", words("Unklar", "Unknown")],
    ],
  ],
  [
    "format",
    words("Zielformat", "Output format"),
    [
      ["prose", words("Antworttext", "Prose")],
      ["exact", profileLabels.exact],
      ["artifact", profileLabels.artifact],
      [
        "artifact-explanation",
        words("Artefakt mit separater Erklärung", "Artifact with separate explanation"),
      ],
    ],
  ],
  [
    "profile",
    words("Profilwahl", "Profile selection"),
    ["auto", "off", "standard", "detail", "caveman", "ultracave", "megacave"].map((id) => [
      id,
      profiles.get(id) ?? words(id, id),
    ]),
  ],
  [
    "bionic",
    words("Bionic Reading", "Bionic Reading"),
    [
      ["off", profileLabels.off],
      ["on", words("An", "On")],
    ],
  ],
  [
    "ponytail",
    words("Ponytail", "Ponytail"),
    ["off", "lite", "full", "ultra"].map((id) => [id, profiles.get(id) ?? words(id, id)]),
  ],
];

export const flags: readonly [keyof Facts, Text][] = [
  ["coding", words("Programmieraufgabe", "Coding task")],
  [
    "short",
    words("Kurze technische Auskunft könnte genügen", "A short technical answer might suffice"),
  ],
  [
    "detail",
    words(
      "Gründe, Voraussetzungen oder Alternativen nötig",
      "Reasons, prerequisites or alternatives matter",
    ),
  ],
  ["observed", words("Tatsächlichen Zustand ermitteln", "Observe the actual state")],
  ["sensitive", words("Sicherheitskritisch", "Safety-sensitive")],
  ["unclear", words("Anfrage oder Leser uneindeutig", "Request or reader unclear")],
  [
    "unclearWithStyle",
    words("Stil könnte Aussage missverständlich machen", "Style could obscure meaning"),
  ],
  ["evidence", words("Umfangreiche Belege", "Substantial evidence")],
  ["lossless", words("Verlustfrei verdichtbar", "Can compress without losing evidence")],
];
