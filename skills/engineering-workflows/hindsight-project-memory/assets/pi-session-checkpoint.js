import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const hook = fileURLToPath(new URL("../scripts/session_hook.py", import.meta.url));

export default function register(pi) {
  let completionStatus = "checkpoint";

  const checkpoint = (eventName, ctx) => {
    const policy = process.env.HINDSIGHT_PROJECT_MEMORY_WORKSPACE_POLICY;

    if (!policy || ctx.mode !== "tui" || process.env.HINDSIGHT_MEMORY_DISABLED === "1") {
      return;
    }

    const transcript = ctx.sessionManager.getSessionFile();
    const leafId = ctx.sessionManager.getLeafId();

    // An empty selected root must not fall back to another persisted branch.
    if (!transcript || !leafId) {
      return;
    }

    const event = {
      hook_event_name: eventName,
      source: "pi",
      session_id: ctx.sessionManager.getSessionId(),
      cwd: ctx.cwd,
      transcript_path: transcript,
      leaf_id: leafId,
      completion_status: completionStatus,
    };

    const python = process.env.HINDSIGHT_PROJECT_MEMORY_PYTHON || "python3";

    const result = spawnSync(python, [hook, "--workspace-policy", policy], {
      input: JSON.stringify(event),
      stdio: ["pipe", "ignore", "inherit"],
      timeout: 2000,
    });

    if (result.status !== 0) {
      process.stderr.write("Hindsight pi checkpoint could not run.\n");
    }
  };

  const resetCompletionStatus = () => {
    // A settled outcome applies only until the selected history changes.
    completionStatus = "checkpoint";
  };

  pi.on("session_start", resetCompletionStatus);
  pi.on("session_tree", resetCompletionStatus);

  pi.on("agent_settled", (event, ctx) => {
    completionStatus = event.aborted ? "aborted" : "complete";
    checkpoint("Stop", ctx);
  });
  pi.on("session_shutdown", (_event, ctx) => checkpoint("SessionEnd", ctx));
}
