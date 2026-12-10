/**
 * @param {string} label - Feature label.
 * @param {string} value - Display text.
 */
const feature = (label, value, status = "supported") => ({ label, value, status });

/** @type {Record<string, ReturnType<typeof feature>[]>} */
export const productFeatures = {
  jev_session: [
    feature("Skill recommendations", "Chooses from your available skills"),
    feature("MCP tool recommendations", "Available in general mode"),
    feature("16k task characters to Jev", "Sends up to 16,000 task characters"),
    feature("HTTPS connection reuse", "Keeps the connection open in Session"),
    feature("Search index reuse", "Keeps catalog search ready in Session"),
  ],
  hussi_original: [
    feature("Skill recommendations", "Available in Claude and Codex variants"),
    feature("MCP tool recommendations", "Available in the Codex variant"),
    feature("16k task characters to Jev", "Only up to 600 task characters", "unsupported"),
    feature("HTTPS connection reuse", "Fresh connection in the tested chooser", "unsupported"),
    feature("Search index reuse", "Reuses its local skill index"),
  ],
  native: [
    feature("Skill recommendations", "Depends on the host", "neutral"),
    feature("MCP tool recommendations", "Depends on the host", "neutral"),
    feature("16k task characters to Jev", "No Jev request", "neutral"),
    feature("HTTPS connection reuse", "Depends on the host", "neutral"),
    feature("Search index reuse", "Depends on the host", "neutral"),
  ],
};

export const definitions = [
  {
    id: "jev_session",
    arm: "jev_next_skill",
    label: "Jev Session",
    sourcePath: "skills/skill-maintenance/jev-capability-advisor/SKILL.md",
    description: "Our advisor · one next-skill choice.",
    info: "Compact next-skill request; reuses HTTPS and a search index in a retained process. Each request validates the current catalog and checks the answer. This study used no saved decisions. General mode also supports MCP tools; only next-skill selection is timed here.",
  },
  {
    id: "hussi_original",
    arm: "hussi_original",
    label: "Published Hussi9 chooser",
    description: "Published chooser · original acceptance gate.",
    info: "Published Jev chooser with fresh HTTPS, a 600-character task allowance and its original 0.8 confidence gate. The complete router also supports MCP tools and saved decisions; its hooks and fallback are outside this timing.",
  },
  {
    id: "hussi_control",
    arm: "hussi_session_control",
    label: "Hussi9 + our HTTPS",
    experimental: true,
  },
  {
    id: "native",
    arm: "native",
    label: "Native",
    description: "Native model selector · identical next-skill inputs.",
    info: "GPT-6 Luna, reasoning medium, receives the same frozen task, candidate cards and one-choice rules. Measures preparation plus the model turn in a separate run. Process startup, skill loading and task execution are excluded. Native stays the reference.",
  },
];
