import type { StepId } from "./auto-steps.ts";

export const revision = 1;

const link = (from: StepId, to: StepId, [de, en]: [string, string] = ["", ""], condition = "") => ({
  from,
  to,
  label: { de, en },
  condition,
});

// Connection order sets the Explorer navigation default, independent of routing conditions.
export const connections = [
  link("start", "coding"),
  link(
    "coding",
    "task",
    ["Nein", "No"],
    "The task requires no code implementation or change. Answering a technical question or explaining code alone qualifies.",
  ),
  link(
    "coding",
    "ponytail",
    ["Ja", "Yes"],
    "The authorized task calls for implementing or changing code.",
  ),
  link(
    "ponytail",
    "ponytailFull",
    ["Umfang klar, Lösungsweg offen", "Scope clear, approach open"],
    "The scope needs no evaluation of whether a proposed part is justified, and the user leaves the implementation approach open.",
  ),
  link(
    "ponytail",
    "ponytailLite",
    ["Umfang und Lösungsweg vorgegeben", "Scope and approach specified"],
    "The scope needs no evaluation of whether a proposed part is justified, and the user specifies the implementation approach.",
  ),
  link(
    "ponytail",
    "ponytailUltra",
    ["Nutzen eines Teils des Umfangs unklar", "Value of part of the scope unclear"],
    "The value of a proposed part of the scope is uncertain or the user asks you to assess whether that part is justified. Choose this before evaluating the evidence, even when the evidence can settle the question immediately.",
  ),
  link("ponytailLite", "task"),
  link("ponytailFull", "task"),
  link(
    "ponytailUltra",
    "task",
    ["Umfang geklärt", "Scope resolved"],
    "Resolve the scope from the requirements or available evidence and complete the authorized implementation.",
  ),
  link(
    "ponytailUltra",
    "clarify",
    [
      "Entscheidung über den Umfang\nnur durch den Nutzer möglich",
      "Only the user can decide\nthe remaining scope",
    ],
    "Available evidence leaves a material scope choice that only the user can make.",
  ),
  link(
    "task",
    "audience",
    [
      "Text ist frei formulierbar,\nggf. innerhalb eines Schemas",
      "Text can be freely written,\npossibly within a schema",
    ],
    "This part contains freely writable prose, including prose fields within a required schema or a separate covering message.",
  ),
  link(
    "task",
    "reading",
    [
      "Lesefassung mit Bionic Reading\nbei gleichem Wortlaut",
      "Bionic Reading copy\nwith identical wording",
    ],
    "The user wants a word-preserving Bionic Reading copy of a selected passage.",
  ),
  link(
    "task",
    "exact",
    ["Wortlaut oder Daten exakt ausgeben", "Exact wording or data required"],
    "This part requires prescribed wording, data, or code-only output and has no freely writable prose.",
  ),
  link(
    "reading",
    "reader",
    ["Selbst einstellen", "Adjust in preview"],
    "The user asks to adjust the reading view interactively.",
  ),
  link(
    "reading",
    "markdown",
    ["Direkt im Chat", "Directly in chat"],
    "The user asks for formatted Markdown or a direct chat version.",
  ),
  link(
    "audience",
    "clarity",
    ["Mensch · Standard im direkten Chat", "Human · chat default"],
    "A human is the recipient, including direct chat unless the request establishes another recipient.",
  ),
  link(
    "audience",
    "compress",
    ["Weiterverarbeitender Agent", "Agent processing the output"],
    "The recipient is a downstream agent.",
  ),
  link(
    "audience",
    "clarify",
    [
      "Empfänger unklar und die Wahl\nändert das Ergebnis wesentlich",
      "Recipient unclear and the choice\nmaterially changes the outcome",
    ],
    "The intended recipient cannot be inferred and the choice would materially change the output.",
  ),
  link(
    "clarity",
    "direct",
    ["Nein", "No"],
    "Clear structure can preserve all material meaning, nuance and warnings. Use full sentences wherever needed.",
  ),
  link(
    "clarity",
    "normal",
    ["Ja · Ausnahme", "Yes · exception"],
    "Even clearly structured presentation would distort a material point. This is an exception.",
  ),
  link(
    "direct",
    "standard",
    ["Ja · sonst", "Yes · otherwise"],
    "A direct answer with at most one brief reason satisfies all requirements, and this is not a technical information request.",
  ),
  link(
    "direct",
    "caveman",
    ["Ja · technische Auskunft", "Yes · technical information"],
    "A direct answer in ordinary technical phrasing with at most one brief reason satisfies all requirements, including any hard limit, and the request asks for technical information.",
  ),
  link(
    "direct",
    "requirement",
    ["Nein", "No"],
    "A direct answer and one brief reason are insufficient, including when a binding length limit forces additional compression.",
  ),
  link(
    "requirement",
    "standard",
    [
      "Wenige Schritte reichen\nund die Längenvorgabe passt",
      "A few steps suffice\nand fit the length limit",
    ],
    "A few short steps suffice within the allowed length, with no material tradeoff, evidence or prerequisite left unexplained.",
  ),
  link(
    "requirement",
    "compact",
    [
      "Harte Längengrenze nur durch\nverlustfreie Verdichtung erfüllbar",
      "Strict length limit only achievable\nwith lossless compression",
    ],
    "The hard length limit requires compressed phrasing to retain every required fact. Choose Ultracave before assessing how much explanation would otherwise be needed.",
  ),
  link(
    "requirement",
    "detail",
    [
      "Abwägung, Belege oder mehrere\nVoraussetzungen nötig",
      "Tradeoffs, evidence or several\nprerequisites matter",
    ],
    "Tradeoffs, evidence, or several prerequisites need explanation, and the length limit allows the explanation. If requirements conflict but the user gave a clear priority, follow it and assess the remaining requirements.",
  ),
  link(
    "requirement",
    "clarify",
    [
      "Längenvorgabe und Pflichtinhalt\nunvereinbar · Priorität offen",
      "Length and required content\nconflict · priority unclear",
    ],
    "The length limit and required content cannot both be preserved, and only the user can decide which has priority.",
  ),
  link(
    "compress",
    "handoff",
    ["Nein oder ungewiss", "No or uncertain"],
    "Compression offers no clear benefit, would lose required fields or evidence, or is uncertain.",
  ),
  link(
    "compress",
    "classical",
    ["Ja", "Yes"],
    "Compression offers a concrete benefit, such as meeting an explicit tight length limit, and preserves required fields and evidence.",
  ),
  link(
    "classical",
    "agentCompact",
    ["Sonst", "Otherwise"],
    "Any condition for Megacave is unmet or uncertain.",
  ),
  link(
    "classical",
    "mega",
    ["Ja", "Yes"],
    "The recipient is known to reliably understand and explicitly accept Classical Chinese, the language is allowed by the destination, and using it adds a concrete benefit.",
  ),
  ...(
    [
      "reader",
      "markdown",
      "exact",
      "normal",
      "standard",
      "detail",
      "compact",
      "caveman",
      "handoff",
      "agentCompact",
      "mega",
    ] as const
  ).map((outcome) => link(outcome, "verify")),
  link(
    "verify",
    "done",
    ["Ja", "Yes"],
    "The proposed output meets the task and format and preserves all material information.",
  ),
  link(
    "verify",
    "correct",
    ["Selbst prüfbar oder korrigierbar", "Can verify or correct"],
    "A check or correction is possible with available information or tools.",
  ),
  link(
    "verify",
    "clarify",
    [
      "Entscheidende Angabe kann\nnur der Nutzer liefern",
      "Only the user can supply\nthe decisive information",
    ],
    "Only the user can provide the decisive missing information.",
  ),
  link("correct", "verify"),
];
