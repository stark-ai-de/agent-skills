import path from "node:path";

const validateIdentityAndConnection = function validateIdentityAndConnection(
  p,
  { object, requireThat, string },
) {
  requireThat(
    p.schemaVersion === 1 && ["project", "collection"].includes(p.scope),
    "policy",
    "Unsupported policy version or scope.",
  );

  for (const v of [p.id, p.revision, p.writerHost, p.approval, p.stateRoot]) {
    string(v);
  }

  requireThat(
    path.isAbsolute(p.stateRoot) && [true, false].includes(p.writeEnabled),
    "policy",
    "Invalid state root or write policy.",
  );
  object(
    p.connection,
    ["address", "accountId", "credentialFile", "credentialEnv", "apiProfile", "scopes"],
    ["address", "accountId", "apiProfile", "scopes"],
  );
  requireThat(p.connection.apiProfile === "karakeep-0.33", "policy", "Unsupported API profile.");
  string(p.connection.accountId);
  requireThat(
    Boolean(p.connection.credentialFile) !== Boolean(p.connection.credentialEnv),
    "policy",
    "Select one private credential reference.",
  );

  if (p.connection.credentialFile) {
    requireThat(
      path.isAbsolute(p.connection.credentialFile),
      "policy",
      "Credential path must be absolute.",
    );
  }

  if (p.connection.credentialEnv) {
    object(p.connection.credentialEnv, ["address", "key"]);

    for (const v of Object.values(p.connection.credentialEnv)) {
      requireThat(
        /^[A-Z][A-Z0-9_]*$/u.test(v),
        "policy",
        "Invalid credential environment reference.",
      );
    }
  }
};

const validateContentScope = function validateContentScope(p, { object, requireThat }) {
  for (const [values, allowed] of [
    [
      p.kinds,
      ["source", "document", "session", "finding", "overview", "dossier", "dataset", "code-record"],
    ],
    [p.operations, ["create", "update", "membership", "tag"]],
  ]) {
    requireThat(
      Array.isArray(values) && values.every((v) => allowed.includes(v)),
      "policy",
      "Invalid allowed operations or content kinds.",
    );
  }

  for (const values of [p.listIds, p.connection.scopes]) {
    requireThat(
      Array.isArray(values) && values.every((v) => typeof v === "string" && v.length),
      "policy",
      "Invalid policy identifiers.",
    );
  }

  object(p.tags, p.kinds, []);

  for (const values of Object.values(p.tags)) {
    requireThat(
      Array.isArray(values) &&
        values.every((v) => typeof v === "string" && /^[a-z0-9][a-z0-9-]*$/u.test(v)),
      "policy",
      "Use explicit normalized role tag names.",
    );
  }
};

const validateAggregateGrants = function validateAggregateGrants(
  p,
  { object, requireThat, string },
) {
  requireThat(Array.isArray(p.approvedAggregates), "policy", "Expected aggregate grants.");

  for (const a of p.approvedAggregates) {
    object(a, ["id", "purpose", "inputKeys", "approval"]);
    string(a.id);
    string(a.purpose);
    string(a.approval);
    requireThat(
      Array.isArray(a.inputKeys) && a.inputKeys.every((v) => /^[a-f0-9]{64}$/u.test(v)),
      "policy",
      "Invalid aggregate input scope.",
    );
  }

  p.maxContentBytes ??= 16 * 1024 * 1024;
  requireThat(
    Number.isSafeInteger(p.maxContentBytes) &&
      p.maxContentBytes > 0 &&
      p.maxContentBytes <= 64 * 1024 * 1024,
    "policy",
    "Invalid content limit.",
  );
};

const validateRepositoryScope = function validateRepositoryScope(
  p,
  { object, requireThat, string },
) {
  if (p.scope === "project") {
    object(
      p.repo,
      ["id", "remote", "remoteName", "branch", "include", "exclude", "workContext"],
      ["id", "remote", "branch", "include", "exclude"],
    );

    for (const v of [p.repo.id, p.repo.remote, p.repo.branch]) {
      string(v);
    }

    requireThat(
      !p.repo.remote.startsWith("-") && !p.repo.branch.startsWith("-"),
      "policy",
      "Invalid Git source.",
    );

    for (const globs of [p.repo.include, p.repo.exclude]) {
      requireThat(
        Array.isArray(globs) &&
          globs.every(
            (v) => typeof v === "string" && !path.isAbsolute(v) && !v.split("/").includes(".."),
          ),
        "policy",
        "Invalid relative knowledge paths.",
      );
    }

    p.repo.remoteName ??= "origin";
    requireThat(/^[a-zA-Z0-9_-]+$/u.test(p.repo.remoteName), "policy", "Invalid remote name.");
  } else {
    requireThat(!p.repo, "policy", "Collection policies cannot authorize Git documents.");
  }
};

export const POLICY_FIELDS = Object.freeze([
  "schemaVersion",
  "id",
  "revision",
  "scope",
  "repo",
  "connection",
  "stateRoot",
  "writerHost",
  "writeEnabled",
  "kinds",
  "operations",
  "listIds",
  "tags",
  "approvedAggregates",
  "codeRecords",
  "maxContentBytes",
  "approval",
]);

export const REQUIRED_POLICY_FIELDS = Object.freeze([
  "schemaVersion",
  "id",
  "revision",
  "scope",
  "connection",
  "stateRoot",
  "writerHost",
  "writeEnabled",
  "kinds",
  "operations",
  "listIds",
  "tags",
  "approvedAggregates",
  "approval",
]);

export const validatePolicyConstraints = function validatePolicyConstraints(p, checks) {
  validateIdentityAndConnection(p, checks);
  validateContentScope(p, checks);
  validateAggregateGrants(p, checks);
  validateRepositoryScope(p, checks);
};
