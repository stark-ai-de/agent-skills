const sourceDetails = (source) => {
  const sourceNotice =
    {
      commit: `Commit: ${source.revision}`,
      "local-draft": "Lokaler Entwurf: kein Commit-Link für diese Inhalte.",
    }[source.sourceMode] ?? "Quellenstatus: nicht verfügbar.";

  return [
    `Repository: ${source.repository} (${source.repoId})`,
    `Remote: ${source.remote ?? "nicht verfügbar"}`,
    `Branch: ${source.branch ?? "nicht verfügbar / detached HEAD"}`,
    `Datei: ${source.file}`,
    `Symbol/Komponente: ${source.symbol}`,
    sourceNotice,
    `Zeilen: ${source.startLine ?? "—"}–${source.endLine ?? "—"}`,
    `Datei-Fingerprint: ${source.fileHash ?? "—"}`,
    `Ausschnitt-Fingerprint: ${source.excerptHash ?? "—"}`,
  ];
};

export const renderCodeRecordNote = ({ title, r, source, reviewState }) => {
  const status = {
    candidate: "Kandidat",
    "source-checked": "quellengeprüft",
    "practically-validated": "praktisch validiert",
  }[r.status];

  const lifecycleNotice =
    {
      retired: "QUELLE ENTFERNT: Dieser Record ist nicht mehr als aktuell qualifiziert.",
      stale: "ZEILENBEZUG UNGEKLÄRT: Vor Wiederverwendung Symbol und Fundstelle neu prüfen.",
    }[source.lifecycle] ?? "";

  return [
    `# ${title}`,
    `Technische Prüfung: ${status}. Bewertung durch Agent; hierdurch keine menschliche Freigabe.`,
    `Review-Konvention: ${reviewState}. Menschliche Entscheidungen gehören in den manuell gepflegten Bereich.`,
    lifecycleNotice,
    `Problem: ${r.problem}`,
    `Einsatzzweck: ${r.useCase}`,
    ...sourceDetails(source),
    `Abhängigkeiten: ${r.dependencies.join(", ") || "nicht ermittelt"}`,
    `Lizenzbewertung des Agents: ${r.license}`,
    source.licenseEvidence.length
      ? `Lizenzbeleg: ${source.licenseEvidence.map((entry) => `${entry.file} (SHA-256 ${entry.sha256})`).join(", ")}. Vor Übernahme Inhalt und Geltungsbereich prüfen.`
      : "Lizenzbeleg: unknown — keine konventionelle Lizenzdatei innerhalb des Repositorys gefunden.",
    "Tests und tatsächliche Ergebnisse:",
    ...(r.tests.length
      ? r.tests.map((t) => `- ${t.command}: ${t.outcome}`)
      : ["- Nicht ausgeführt; keine Laufzeitvalidierung."]),
    `Anpassungshinweise: ${r.adaptation}`,
    `Prüfdatum: ${r.reviewedAt}`,
  ]
    .filter(Boolean)
    .join("\n\n");
};

export const codeRecordReviewState = (source, status, assessmentChanged) => {
  if (source.lifecycle === "retired") {
    return "retired";
  }

  if (source.lifecycle === "stale" || assessmentChanged) {
    return "stale";
  }

  return source.sourceMode === "local-draft" || status === "candidate" ? "draft" : "needs-review";
};
