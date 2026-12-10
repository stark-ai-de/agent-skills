import {
  evidenceRunCoversRelease,
  POST_RELEASE_EVIDENCE_WORKFLOW,
  selectPostReleaseEvidenceRun,
} from "../lib/post-release-evidence.mjs";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { isMultiProfileReleaseTag } from "../lib/release-assets.mjs";

const archiveDigest = (asset, repository, root) => {
  let digest = /^sha256:(?<digest>[a-f0-9]{64})$/u.exec(asset.digest ?? "")?.[1];

  if (!digest) {
    const downloaded = spawnSync(
      "gh",
      [
        "api",
        "-H",
        "Accept: application/octet-stream",
        `repos/${repository}/releases/assets/${asset.id}`,
      ],
      { cwd: root, encoding: null, maxBuffer: 128 * 1024 * 1024 },
    );

    if (downloaded.error || downloaded.status !== 0) {
      throw new Error("Could not verify the OpenAI release archive bytes");
    }

    digest = crypto.createHash("sha256").update(downloaded.stdout).digest("hex");
  }

  return digest;
};

const findArchiveAsset = (releaseAssets, archive) => {
  const matches = releaseAssets.filter((asset) => asset.name === archive?.name);
  const asset = matches.length === 1 ? matches[0] : null;

  if (!asset || !/^[a-f0-9]{64}$/u.test(archive?.sha256 ?? "") || asset.size !== archive.bytes) {
    throw new Error("OpenAI handoff archive is missing or has the wrong size");
  }

  return asset;
};

const checkProfile = (profile) => {
  if (!profile?.listingUrl || !profile?.pluginId || !profile?.version) {
    throw new Error("OpenAI handoff profile identity or portal target is missing");
  }
};

const formatArchiveLines = (profile, archive, { multiProfile, subject, tag, repository }) => {
  if (multiProfile) {
    checkProfile(profile);
  }

  const { pluginId, version, listingUrl } = profile ?? {};

  return [
    `- ${pluginId ?? "OpenAI plugin"} ${version ?? subject.pluginVersion}: ${archive.name} · SHA-256 ${archive.sha256}${listingUrl ? ` · ${listingUrl}` : ""}`,
    `  Download: gh release download ${tag} --repo ${repository} --pattern ${archive.name}`,
  ];
};

export const handoffArchiveLines = ({ repository, tag, subject, releaseAssets, root }) => {
  const multiProfile = isMultiProfileReleaseTag(tag);

  const handoffs = multiProfile
    ? [
        [subject.openaiSkillsOnlyProfile, subject.subjects?.openaiSkillsOnly],
        [subject.openaiProfile, subject.subjects?.openai],
      ]
    : [[subject.openaiProfile, subject.subjects?.openai]];

  const handoffLines = [];

  for (const [profile, archive] of handoffs) {
    const asset = findArchiveAsset(releaseAssets, archive);

    const digest = archiveDigest(asset, repository, root);

    if (digest !== archive.sha256) {
      throw new Error(`OpenAI handoff digest mismatch for ${archive.name}`);
    }

    handoffLines.push(
      ...formatArchiveLines(profile, archive, { multiProfile, subject, tag, repository }),
    );
  }

  return handoffLines;
};

const matchesReleaseSubject = (subject, tagIdentity, tag) => {
  const { sourceRevision, releaseVersion, status } = subject ?? {};
  const { commit, state } = sourceRevision ?? {};

  return (
    tagIdentity.annotated === true &&
    commit === tagIdentity.commit &&
    state === "clean" &&
    releaseVersion === tag.slice(1) &&
    status === "pass"
  );
};

export const verifyHandoffRelease = ({
  release,
  tag,
  stateChangedAt,
  assetNames,
  required,
  tagIdentity,
  subject,
}) => {
  if (
    release.tag_name !== tag ||
    release.draft !== false ||
    release.prerelease !== false ||
    !stateChangedAt ||
    JSON.stringify(assetNames) !== JSON.stringify(required) ||
    !matchesReleaseSubject(subject, tagIdentity, tag)
  ) {
    throw new Error(
      `${tag} is not an annotated, revision-bound latest release with its exact direct assets`,
    );
  }
};

export const readHandoffEvidence = (repository, tag, stateChangedAt, ghJson) => {
  const evidenceRuns = ghJson([
    "run",
    "list",
    "--repo",
    repository,
    "--workflow",
    POST_RELEASE_EVIDENCE_WORKFLOW,
    "--event",
    "workflow_dispatch",
    "--limit",
    "100",
    "--json",
    "displayTitle,status,conclusion,headBranch,event,createdAt,url",
  ]);

  const evidence = selectPostReleaseEvidenceRun(evidenceRuns, tag, { requireSuccess: true });

  if (!evidenceRunCoversRelease(evidence, stateChangedAt, { requireSuccess: true })) {
    throw new Error(
      `${tag} requires a successful exact-tag Post-release Evidence run after the latest release update`,
    );
  }

  return evidence;
};
