#!/usr/bin/env python3
import sys
import time

prompt = sys.stdin.read()
sys.stdout.write("stdout-diagnostic:" + prompt[:1] + ":stdout-tail")
sys.stdout.flush()
middle = max(0, len(prompt) // 2)
sys.stderr.write("stderr-diagnostic:" + prompt[middle:middle + 7] + ":stderr-tail")
sys.stderr.flush()
time.sleep(3600)
