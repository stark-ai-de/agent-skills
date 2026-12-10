// Shared by the Focus skill generator and the Explorer.
const words = (de: string, en: string) => ({ de, en });

type StepKind = "question" | "step" | "terminal" | "note";

type Color = "neutral" | "focus" | "reader" | "adhd" | "cave" | "mega" | "prose" | "ponytail";

const step = (kind: StepKind, color: Color, [de, en]: [string, string], action = "") => ({
  kind,
  color,
  label: words(de, en),
  action,
});

export const steps = {
  start: step(
    "terminal",
    "focus",
    ["Focus · Auto", "Focus · Auto"],
    "Before choosing any output profile, decide the coding strategy once for the authorized task. Read its linked reference before producing code, including for code-only output. Then route each distinct output part on its own.",
  ),
  coding: step("question", "neutral", [
    "Ist Programmcode umzusetzen\noder zu ändern?",
    "Does the task require\nimplementing or changing code?",
  ]),
  ponytail: step("question", "ponytail", [
    "Wie viel Spielraum gibt es\nbei der Umsetzung?",
    "How much leeway is there\nin the implementation?",
  ]),
  ponytailLite: step(
    "step",
    "ponytail",
    ["Ponytail lite\nVorgabe umsetzen", "Ponytail lite\nFollow the specified approach"],
    "Read [Ponytail](references/profiles/ponytail.md). Follow the specified approach and keep the requested scope. Mention an alternative only if it helps the task and fits the requested output.",
  ),
  ponytailFull: step(
    "step",
    "ponytail",
    ["Ponytail full\nEinfachste vollständige Lösung", "Ponytail full\nSimplest complete solution"],
    "Read [Ponytail](references/profiles/ponytail.md). Choose the simplest complete implementation within the settled scope.",
  ),
  ponytailUltra: step(
    "step",
    "ponytail",
    ["Ponytail ultra\nStrittigen Umfang prüfen", "Ponytail ultra\nCheck disputed scope"],
    "Read [Ponytail](references/profiles/ponytail.md). Resolve the value of the disputed scope from available requirements or evidence before implementing it.",
  ),
  task: step(
    "question",
    "neutral",
    ["Was wird pro Ausgabeteil verlangt?", "What does this part\nof the request need?"],
    "Distinguish a word-preserving Bionic copy, prescribed wording or data, and freely writable text. Route mixed deliverables part by part.",
  ),
  reading: step("question", "neutral", ["Welche Leseform?", "Which reading format?"]),
  reader: step(
    "step",
    "reader",
    ["Focus Reader · interaktiv", "Focus Reader\nInteractive preview"],
    "Call `open_reader` once for the exact selected passage. Follow the Reader input and fallback rules above.",
  ),
  markdown: step(
    "step",
    "reader",
    ["Focus Reader · formatiertes Markdown", "Focus Reader\nFormatted Markdown"],
    "Call `format_text` for the exact selected passage. Return the formatted Markdown from `structuredContent`.",
  ),
  exact: step(
    "step",
    "neutral",
    ["Exakte Ausgabe", "Return the exact\nwording or data"],
    "Preserve the required payload and destination syntax. If asked to create code only, produce the code without a covering message.",
  ),
  audience: step("question", "neutral", ["Für wen ist dieser Text?", "Who will read\nthe prose?"]),
  clarity: step("question", "neutral", [
    "Würde selbst eine klar gegliederte Darstellung\neine wesentliche Aussage verfälschen?",
    "Would even a clearly structured presentation\ndistort a material point?",
  ]),
  normal: step(
    "step",
    "prose",
    ["Normale, klare Prosa", "Plain, clear prose"],
    "Use plain, clear prose with the necessary nuance.",
  ),
  direct: step("question", "neutral", [
    "Genügt eine direkte Antwort\nmit höchstens einer kurzen Begründung?",
    "Is a direct answer with\na brief reason enough?",
  ]),
  caveman: step(
    "step",
    "cave",
    ["Caveman", "Caveman"],
    "Apply [Caveman](references/profiles/caveman.md) to the direct technical answer. Preserve any required command or literal text.",
  ),
  standard: step(
    "step",
    "adhd",
    ["I Have ADHD · Standard", "I Have ADHD · Standard"],
    "Apply [I Have ADHD](references/profiles/i-have-adhd.md) in Standard form. Lead with the answer or action and add only the steps or brief reason needed.",
  ),
  requirement: step("question", "neutral", [
    "Welche zusätzliche Anforderung\nist entscheidend?",
    "What else does\nthe answer need?",
  ]),
  compact: step(
    "step",
    "cave",
    ["Ultracave", "Ultracave"],
    "Apply [Ultracave](references/profiles/ultracave.md) to meet the hard limit while retaining all required content.",
  ),
  detail: step(
    "step",
    "adhd",
    ["I Have ADHD · mit allen Details", "I Have ADHD\nFull detail"],
    "Apply [I Have ADHD](references/profiles/i-have-adhd.md) with full detail. Include material tradeoffs, evidence, uncertainty and prerequisites.",
  ),
  compress: step("question", "neutral", [
    "Bringt Verdichtung einen Vorteil\nund bleiben Pflichtfelder und Belege erhalten?",
    "Would compression help while preserving\nrequired fields and evidence?",
  ]),
  handoff: step(
    "step",
    "neutral",
    ["Strukturierte Übergabe", "Structured handoff"],
    "Use the structured handoff contract below. Keep fields and evidence clear.",
  ),
  classical: step("question", "neutral", [
    "Ist klassisches Chinesisch zulässig,\nzuverlässig verständlich und vorteilhaft?",
    "Is Classical Chinese allowed,\nreliably understood and beneficial?",
  ]),
  mega: step(
    "step",
    "mega",
    ["Übergabe · Megacave", "Handoff · Megacave"],
    "Use the structured handoff contract and [Megacave](references/profiles/megacave.md) for eligible prose. Leave identifiers, field names, exact values and evidence intact.",
  ),
  agentCompact: step(
    "step",
    "cave",
    ["Übergabe · Ultracave", "Handoff · Ultracave"],
    "Use the structured handoff contract and [Ultracave](references/profiles/ultracave.md) for compressible prose. Preserve required fields and evidence.",
  ),
  verify: step("question", "neutral", [
    "Auftrag erfüllt, Format korrekt\nund alles Wesentliche enthalten?",
    "Task fulfilled, format correct\nand essentials preserved?",
  ]),
  done: step(
    "terminal",
    "focus",
    [
      "Ausgeben\nFreien Text knapp halten\nBionic Reading optional für geeignete Lesefassungen",
      "Deliver\nKeep freely written text concise\nBionic Reading optional for eligible reading copies",
    ],
    "Remove redundancy from freely written text and deliver. Apply the separate Bionic preference at most once to eligible human prose. Preserve ordinary source Markdown for artifacts used by agents.",
  ),
  correct: step(
    "step",
    "neutral",
    ["Prüfen oder korrigieren", "Check or correct"],
    "Check or fix the specific gap and recheck. Reflect real limitations when a remaining gap cannot be resolved from available evidence.",
  ),
  clarify: step(
    "terminal",
    "neutral",
    ["Eine gezielte Rückfrage", "Ask a focused question"],
    "Ask one focused question for the information or decision that materially changes the result.",
  ),
};

export type StepId = keyof typeof steps;

export const isStepId = (id: string): id is StepId => Object.hasOwn(steps, id);
