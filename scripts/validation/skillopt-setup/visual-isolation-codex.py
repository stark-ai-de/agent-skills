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
pathlib.Path(args[output_index + 1]).write_text("VISUAL_ISOLATION_READY\n", encoding="utf-8")
helper = subprocess.Popen(
    [sys.executable, "-c", "import signal,time; signal.signal(signal.SIGTERM, lambda *_: None); time.sleep(3600)"],
)
pathlib.Path("__PID__").write_text(str(helper.pid), encoding="utf-8")
pathlib.Path("__REPORT__").write_text(json.dumps({
    "args": args,
    "environment_keys": sorted(os.environ),
    "stdin_bytes": len(prompt_bytes),
    "stdin_sha256": hashlib.sha256(prompt_bytes).hexdigest(),
    "stdin_has_marker": "__PROMPT__" in prompt,
}), encoding="utf-8")
sys.stdout.buffer.write(b"child-stdout-prefix\n" + prompt_bytes + b"\nchild-stdout-suffix\n")
sys.stderr.buffer.write(b"child-stderr-prefix\n" + prompt_bytes + b"\nchild-stderr-suffix\n")
