#!/usr/bin/env python3
import pathlib
import signal
import subprocess
import sys
import time

signal.signal(signal.SIGTERM, lambda *_: None)
helper = subprocess.Popen(
    [sys.executable, "-c", "import signal,time; signal.signal(signal.SIGTERM, lambda *_: None); time.sleep(3600)"],
)
pathlib.Path("__QUALITY_NOREADCHILDPIDFILE__").write_text(str(helper.pid), encoding="utf-8")
while True:
    time.sleep(3600)
