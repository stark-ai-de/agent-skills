#!/usr/bin/env python3
import hashlib
import json
import os
import pathlib
import subprocess
import sys

args = sys.argv[1:]
prompt_bytes = sys.stdin.buffer.read()
prompt = prompt_bytes.decode("utf-8", errors="strict")
output_index = args.index("--output-last-message")
output = pathlib.Path(args[output_index + 1])
kind = "judge" if output.name == "judge.json" else ("reflector" if output.name == "patch.json" else "direct")
helper = subprocess.Popen(
    [sys.executable, "-c", "import signal,time; signal.signal(signal.SIGTERM, lambda *_: None); time.sleep(3600)"],
)
pathlib.Path("__QUALITY_REPORTDIR__", kind + ".json").write_text(
    json.dumps({
        "args": args,
        "environment_keys": sorted(os.environ),
        "child_pid": helper.pid,
        "stdin_bytes": len(prompt_bytes),
        "stdin_sha256": hashlib.sha256(prompt_bytes).hexdigest(),
        "stdin_has_marker": "__QUALITY_PROMPTMARKER__" in prompt,
    }),
    encoding="utf-8",
)
sys.stdout.buffer.write(b"child-stdout-prefix\n" + prompt_bytes + b"\nchild-stdout-suffix\n")
sys.stderr.buffer.write(b"child-stderr-prefix\n" + prompt_bytes + b"\nchild-stderr-suffix\n")
if "__QUALITY_FAILUREMARKER__" in prompt:
    raise SystemExit(9)
payload = (
    {"passed": True, "score": 1.0, "reason": "semantic pass", "assertions": []}
    if kind == "judge"
    else {"raw_patches": [{"source_type": "failure", "patch": {"reasoning": "bounded fix", "edits": [{"op": "replace", "target": "old", "content": "new"}]}}]}
)
output.write_text(json.dumps(payload), encoding="utf-8")
