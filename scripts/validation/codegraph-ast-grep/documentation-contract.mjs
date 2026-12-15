import { referencePatterns } from "./documentation-reference-patterns.mjs";

const patterns = [
  [
    "requirePattern",
    "skill",
    /complete finite workflow inventory, in plain, benefit-first language/iu,
    "direct workflow disclosure must be plain and benefit-first",
  ],
  [
    "requirePattern",
    "skill",
    /setup[\s\S]*semantic (?:code )?intelligence/iu,
    "setup disclosure must state the semantic-analysis benefit",
  ],
  [
    "requirePattern",
    "skill",
    /setup[\s\S]*(?:structural (?:code )?search|structural syntax|ast-grep)/iu,
    "setup disclosure must state the structural-search benefit",
  ],
  [
    "requirePattern",
    "skill",
    /update[\s\S]*current stable versions/iu,
    "update disclosure must state the stable-version target",
  ],
  [
    "requirePattern",
    "skill",
    /update[\s\S]*(?:without changing how it was installed|preserv(?:e|es)[\s\S]*(?:install|provenance)|installer provenance)/iu,
    "update disclosure must preserve installation provenance",
  ],
  [
    "requirePattern",
    "skill",
    /update[\s\S]*(?:migrat|reconnect|verify[\s\S]*work)/iu,
    "update disclosure must state migrations, reconnection, or readiness verification",
  ],
  [
    "requirePattern",
    "skill",
    /There is no `auto` workflow/iu,
    "the finite workflow contract must not introduce a recursive auto mode",
  ],
  [
    "requirePattern",
    "skill",
    /bare invocation or ambiguous intent.*showing all three workflows and asking/isu,
    "bare or ambiguous invocation must expose workflows and ask",
  ],
  [
    "requirePattern",
    "skill",
    /clear direct intent.*selected workflow, rationale.*then proceed/isu,
    "clear direct intent must announce the selected workflow and proceed",
  ],
  [
    "requirePattern",
    "skill",
    /Agent-initiated activation may select and announce only `doctor`/iu,
    "agent-initiated activation must be limited to doctor",
  ],
  [
    "requirePattern",
    "skill",
    /explicit update request authorizes ordinary in-root update and required migration work/iu,
    "update intent must cover ordinary in-root updates and migrations",
  ],
  [
    "requirePattern",
    "skill",
    /default-on (?:state|telemetry).*not (?:affirmative )?consent/isu,
    "CodeGraph default-on telemetry must not count as consent",
  ],
  [
    "requirePattern",
    "skill",
    /runtime-native LSP/iu,
    "native LSP fallback must remain in the core workflow",
  ],
  [
    "requirePattern",
    "skill",
    /routine semantic exploration, structural search, impact analysis, rule authoring, and reviewed rewrites are internal coding behaviors/isu,
    "analysis and rewrite activities must be internal coding behaviors",
  ],
  [
    "requirePattern",
    "skill",
    /use CodeGraph for semantic symbols, callers, call paths, and impact; use ast-grep CLI for structural syntax evidence; reconcile both before broad edits/iu,
    "setup must persist concise target-repository guidance",
  ],
  [
    "requirePattern",
    "skill",
    /doctor[\s\S]*Do not install, update, reconnect by writing config, initialize\/rebuild\/sync, repair, or rewrite source/iu,
    "doctor must diagnose without repair",
  ],
  [
    "requirePattern",
    "skill",
    /experimental ast-grep MCP server.*excluded from normal setup/iu,
    "normal setup must exclude experimental ast-grep MCP",
  ],
  ["requirePattern", "skill", /No runtime scripts/iu, "installed skill must remain content-only"],
  [
    "requirePattern",
    "setup",
    /set -euo pipefail[\s\S]*mktemp -d[\s\S]*sha256sum -c -[\s\S]*tar -tzf/u,
    "standalone checksum example must fail closed in a temporary directory",
  ],
  [
    "requirePattern",
    "setup",
    /pi mcp add --local codegraph --env CODEGRAPH_TELEMETRY=0[^\n]*\n\s*--env "CODEGRAPH_DIR=\$\{codegraph_dir:\?[^}]+\}"[^\n]*\n\s*-- "\$codegraph_bin" serve --mcp --path "\$project_root"/u,
    "bind Pi to the approved CodeGraph binary, root, state directory and telemetry setting",
  ],
  [
    "requirePattern",
    "setup",
    /Team-pinned[\s\S]*node_modules\/\.bin\/codegraph[\s\S]*codegraph\.cmd/isu,
    "Team-pinned CodeGraph setup must use exact POSIX and Windows project-local shims",
  ],
  [
    "requirePattern",
    "setup",
    /node_modules\/\.bin\/ast-grep[\s\S]*ast-grep\.cmd/isu,
    "project-local ast-grep verification must use exact POSIX and Windows shims",
  ],
  [
    "forbidPattern",
    "setupCommands",
    /\b(?:npm|pnpm)\s+exec\b[^\n]*\bast-grep\b/iu,
    "project-local ast-grep verification must not fall through a package runner",
  ],
  [
    "requirePattern",
    "setup",
    /CODEGRAPH_DIR[\s\S]*\.codegraph-win[\s\S]*\.codegraph-wsl[\s\S]*git check-ignore/isu,
    "effective CodeGraph state-directory selection and ignore checks must stay connected",
  ],
  [
    "requirePattern",
    "setup",
    /Invalid CODEGRAPH_DIR[\s\S]{0,120}(?:\bfalse\b|\bexit 1\b)/u,
    "invalid CODEGRAPH_DIR values must fail closed",
  ],
  ["projectLocalExampleErrors", "setup"],
  [
    "forbidPattern",
    "setupCommands",
    /node_modules[\\/]\.bin[\\/]codegraph(?:\.cmd)?["']?\s+(?:init|status)\b/iu,
    "project-local init/status examples must use the validated shim binding",
  ],
  [
    "requirePattern",
    "update",
    /at most once per core tool in the update workflow/iu,
    "stable lookup must be bounded to once per core tool in update",
  ],
  [
    "requirePattern",
    "update",
    /Component.*Installed.*Stable target\/source.*Exact action.*Scope and expected mutation.*Rollback/isu,
    "checkpoint must expose versions, source, command, scope, mutation, and rollback",
  ],
  [
    "requirePattern",
    "update",
    /every selected core-tool update is itemized/iu,
    "the update execution manifest must itemize each selected core tool",
  ],
  [
    "requirePattern",
    "update",
    /declining or excluding one item does not block diagnosis/iu,
    "excluding an update item must preserve degraded operation",
  ],
  [
    "requirePattern",
    "update",
    /includes configuration\/index\/schema migration and client reconnect/iu,
    "update must include required migrations and client reconnect",
  ],
  [
    "requirePattern",
    "update",
    /execution receipt/iu,
    "update must record migrations in an execution receipt",
  ],
  [
    "requirePattern",
    "update",
    /DO_NOT_TRACK.*CODEGRAPH_NO_UPDATE_CHECK/isu,
    "offline/update-check opt-outs must be explicit",
  ],
  [
    "requirePattern",
    "update",
    /CODEGRAPH_TELEMETRY=0[\s\S]*CODEGRAPH_NO_INSTALL_REFRESH=1[\s\S]*CODEGRAPH_NO_PROMPT_HOOK=1/u,
    "binary-only CodeGraph upgrade must suppress default telemetry, config refresh, and prompt hooks",
  ],
  [
    "requirePattern",
    "update",
    /Native Windows equivalent[\s\S]*\$env:CODEGRAPH_TELEMETRY = "0"[\s\S]*upgrade --check[\s\S]*\$LASTEXITCODE -ne 0/u,
    "native Windows stable checks must suppress telemetry and propagate command failure",
  ],
  [
    "requirePattern",
    "update",
    /\$previousTelemetry[\s\S]*try \{[\s\S]*finally \{[\s\S]*SetEnvironmentVariable\("CODEGRAPH_TELEMETRY", \$previousTelemetry, "Process"\)/u,
    "native Windows examples must restore the prior process telemetry state",
  ],
  [
    "requirePattern",
    "update",
    /\$previousRefresh[\s\S]*\$previousPromptHook[\s\S]*finally \{[\s\S]*SetEnvironmentVariable\("CODEGRAPH_NO_INSTALL_REFRESH", \$previousRefresh, "Process"\)[\s\S]*SetEnvironmentVariable\("CODEGRAPH_NO_PROMPT_HOOK", \$previousPromptHook, "Process"\)/u,
    "native Windows upgrades must restore prior refresh and prompt-hook state",
  ],
  [
    "requirePattern",
    "update",
    /Team-pinned project dependency[\s\S]*npm install --save-dev --save-exact @colbymchenry\/codegraph@<version>[\s\S]*pnpm add --save-dev --save-exact @colbymchenry\/codegraph@<version>[\s\S]*Never substitute a global command/iu,
    "CodeGraph npm-family updates must preserve approved Team-pinned project scope",
  ],
  [
    "requirePattern",
    "updateCode",
    /CODEGRAPH_TELEMETRY=0\s+codegraph upgrade --check/u,
    "CodeGraph stable check must not flush default-on telemetry",
  ],
  [
    "requirePattern",
    "update",
    /Do not run `codegraph status` as binary-only verification/iu,
    "binary-only verification must not open or migrate graph state",
  ],
  [
    "forbidPattern",
    "updateCommands",
    /\bcodegraph status\b/u,
    "binary-update command blocks must not open graph state",
  ],
  [
    "forbidPattern",
    "updateCommands",
    /update all/iu,
    "do not document blanket update-all behavior",
  ],
  ...referencePatterns,
];

export const checkDocumentation = (documents, checks) => {
  for (const [check, key, ...args] of patterns) {
    const [file, text] = documents[key];

    checks[check](file, text, ...args);
  }
};
