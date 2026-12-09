export const releaseSha = "a".repeat(40);
const openAiSha = "b".repeat(64);
const portableSha = "c".repeat(64);
const marker = "<!-- openai-plugin-release:stark-ai-developer@1.7.1 -->";
export const tag = "v0.25.2";
const evidenceTitle = `Post-release Evidence · ${tag}`;

export const expected = {
  repository: "example/example",
  tag,
  releaseSha,
  releasePullRequest: "120",
  handoff: {
    status: "noop",
    reason: "plugin_version_unchanged",
    pluginVersionChanged: false,
    issueUrl: null,
    issueState: null,
    marker,
  },
};

const releaseAssets = function releaseAssets() {
  return [
    {
      id: 1,
      name: "openai.zip",
      size: 10,
      digest: `sha256:${openAiSha}`,
      created_at: "2026-09-28T00:00:20Z",
      updated_at: "2026-09-28T00:00:20Z",
    },
    {
      id: 2,
      name: "portable.zip",
      size: 20,
      digest: `sha256:${portableSha}`,
      created_at: "2026-09-28T00:00:21Z",
      updated_at: "2026-09-28T00:00:21Z",
    },
    {
      id: 3,
      name: "release-subject.json",
      size: 300,
      created_at: "2026-09-28T00:00:22Z",
      updated_at: "2026-09-28T00:00:22Z",
    },
  ];
};

const subject = function subject() {
  return {
    status: "pass",
    sourceRevision: { commit: releaseSha, state: "clean" },
    releaseVersion: tag.slice(1),
    pluginVersion: "1.7.1",
    subjects: {
      openai: { name: "openai.zip", sha256: openAiSha, bytes: 10 },
      portable: { name: "portable.zip", sha256: portableSha, bytes: 20 },
    },
  };
};

export const evidence = function evidence(
  status = "completed",
  conclusion = "success",
  createdAt = "2026-09-28T00:01:00Z",
) {
  return {
    id: 44,
    display_title: evidenceTitle,
    event: "workflow_dispatch",
    head_branch: "main",
    status,
    conclusion,
    created_at: createdAt,
    html_url: "https://github.com/example/example/actions/runs/44",
  };
};

export const observation = function observation() {
  return {
    release: {
      id: 25,
      tag_name: tag,
      draft: false,
      prerelease: false,
      html_url: `https://github.com/example/example/releases/tag/${tag}`,
      created_at: "2026-09-28T00:00:00Z",
      published_at: "2026-09-28T00:00:10Z",
      updated_at: "2026-09-28T00:00:22Z",
      assets: releaseAssets(),
    },
    subject: subject(),
    tag: { annotated: true, commit: releaseSha },
    evidenceRuns: [evidence()],
    pullRequest: {
      html_url: "https://github.com/example/example/pull/120",
      labels: [{ name: "autorelease: tagged" }],
    },
    issues: [],
  };
};
