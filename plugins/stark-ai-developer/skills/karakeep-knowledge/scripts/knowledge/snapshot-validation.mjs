import { inOrder } from "./in-order.mjs";
import { eligible, git, localFingerprints, repository } from "./git.mjs";
import { hash } from "./content-identity.mjs";
import { requireThat } from "./knowledge-input.mjs";

const validateCanonicalDocument = async (document, s, p) => {
  requireThat(
    s.verified && document.revision === s.canonical && eligible(p, document.path),
    "canonical",
    "Invalid canonical source evidence.",
  );

  requireThat(
    hash(await git(s.root, ["show", `${document.revision}:${document.path}`], { bytes: true })) ===
      document.contentHash,
    "needs_replan",
    "Canonical source bytes changed.",
  );
};

export const validateSnapshot = async function validateSnapshot(s, p) {
  if (p.scope === "collection") {
    return;
  }

  await repository(s.root, p);

  if (s.verified) {
    const remote = await git(s.root, ["ls-remote", "--symref", p.repo.remoteName, "HEAD"]);

    requireThat(
      remote.includes(`ref: refs/heads/${p.repo.branch}\tHEAD`) &&
        remote.includes(`${s.canonical}\tHEAD`),
      "needs_replan",
      "Remote canonical state changed after inspection.",
    );
  }

  requireThat(
    hash(await localFingerprints(s.root, p)) === hash(s.local),
    "needs_replan",
    "Local inputs changed after inspection.",
  );

  const canonicalDocuments = s.documents.filter((entry) => entry.channel === "canonical");

  await inOrder(canonicalDocuments, (document) => validateCanonicalDocument(document, s, p));
};
