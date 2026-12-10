import type { Rule, Tree } from "./tree-types";
import { words } from "./locale";
import type { Text } from "./locale";

const rules = {
  interactive: { when: [["intent", "reader"]], yes: "@reader" },
  markdown: { when: [["intent", "reader-text"]], yes: "@reader-text" },
  exact: { when: [["format", "exact"]], yes: "@exact" },
  artifact: { when: [["format", "artifact"]], yes: "@artifact" },
  artifactManual: {
    when: [
      ["format", "artifact"],
      ["profile", "auto"],
    ],
    yes: "@artifact",
  },
  off: { when: [["profile", "off"]], yes: "@normal" },
  manual: { when: [["profile", "auto"]], yes: "audience", no: "@manual" },
  audience: { when: [["audience", "agent"]], yes: "ultracave", no: "unknown" },
  ultracave: {
    when: [
      ["evidence", true],
      ["lossless", true],
    ],
    yes: "@ultracave",
    no: "@handoff",
  },
  unknown: { when: [["audience", "unknown"]], yes: "@normal" },
  safety: { when: [["sensitive", true]], yes: "@normal" },
  uncertainty: { when: [["unclear", true]], yes: "@normal" },
  clarity: { when: [["unclearWithStyle", true]], yes: "@normal" },
  technical: { when: [["short", true]], yes: "@caveman" },
  detail: { when: [["detail", true]], yes: "@detail" },
} satisfies Record<string, Omit<Rule, "id" | "no"> & { no?: string }>;

type RuleId = keyof typeof rules;

const branches = ["manual", "audience", "ultracave"] as const;

interface Identity {
  id: string;
  revision: string;
  name: Text;
}

const tree = (identity: Identity, prefix: RuleId[], human: RuleId[]): Tree => {
  const [humanStart] = human;
  const [entry] = prefix;

  const linear = (ids: RuleId[], exit: string) =>
    ids.map((rule, index): Rule => ({
      ...rules[rule],
      id: rule,
      no: ids[index + 1] ?? exit,
    }));

  return {
    ...identity,
    start: entry,
    rules: [
      ...linear(prefix, "manual"),
      ...branches.map((id): Rule => ({
        id,
        ...rules[id],
        no: id === "audience" ? humanStart : rules[id].no,
      })),
      ...linear(human, "@standard"),
    ],
  };
};

const start: RuleId[] = ["interactive", "markdown", "exact"];

export const trees = [
  tree(
    {
      id: "skill",
      revision: "0cf5c89c1fd6ebcf76a32794c1e5071a89418925",
      name: words("Früherer Skill", "Previous skill"),
    },
    [...start, "artifact", "off"],
    ["unknown", "safety", "uncertainty", "technical", "detail"],
  ),
  tree(
    { id: "previous", revision: "1", name: words("Früherer Entwurf", "Earlier draft") },
    [...start, "artifactManual", "off"],
    ["unknown", "technical", "detail", "clarity"],
  ),
  tree(
    { id: "revised", revision: "1", name: words("Detailbedarf zuerst", "Detail first") },
    [...start, "artifactManual", "off"],
    ["unknown", "detail", "technical"],
  ),
  tree(
    { id: "combined", revision: "1", name: words("Kombinierter Entwurf", "Combined draft") },
    [...start, "artifactManual", "off"],
    ["unknown", "clarity", "detail", "technical"],
  ),
];

export const questions = new Map(
  Object.entries({
    interactive: words("Interaktive Leseansicht gewünscht?", "Interactive Reader requested?"),
    markdown: words("Hervorgehobenes Markdown gewünscht?", "Emphasized Markdown requested?"),
    exact: words("Ist die Ausgabe exakt vorgegeben?", "Is the output exact?"),
    artifact: words(
      "Verlangt der Auftrag ein eigenes Zielformat?",
      "Does the task specify an artifact format?",
    ),
    artifactManual: words(
      "Zielformat ohne ausdrücklich gewähltes Profil?",
      "Artifact format without an explicit profile?",
    ),
    off: words("Focus ausgeschaltet?", "Focus turned off?"),
    manual: words("Automatische Profilwahl?", "Automatic profile selection?"),
    audience: words(
      "Ist die Ausgabe für einen weiterverarbeitenden Agenten?",
      "Is the output for another agent?",
    ),
    ultracave: words(
      "Umfangreiche Belege verlustfrei verdichtbar?",
      "Can substantial evidence be compressed losslessly?",
    ),
    unknown: words("Empfänger unbekannt?", "Audience unknown?"),
    safety: words("Sicherheitskritische Anfrage?", "Safety-sensitive request?"),
    uncertainty: words("Anfrage oder Leser uneindeutig?", "Request or reader unclear?"),
    clarity: words(
      "Könnte das Profil eine wichtige Aussage verfälschen?",
      "Could a profile obscure a material point?",
    ),
    technical: words(
      "Kurze technische Auskunft ausreichend?",
      "Is a short technical answer enough?",
    ),
    detail: words(
      "Gründe, Voraussetzungen oder Alternativen nötig?",
      "Are reasons, prerequisites or alternatives needed?",
    ),
  }),
);
