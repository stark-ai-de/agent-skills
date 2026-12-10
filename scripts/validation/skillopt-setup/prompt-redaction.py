import runpy, sys
templates = (
    (sys.argv[1], "redact_prompt", "redact_timeout_stream"),
    (sys.argv[2], "_redact_prompt", "_redact_timeout_stream"),
    (sys.argv[3], "_redact_prompt", "_redact_timeout_stream"),
)
prompt = (
    "System header\n"
    "Task prompt:\nTASK-CONTENT-71f0e9\n"
    "Skill body:\nSKILL-BODY-CONTENT-32ac47\n"
    "Resource snapshot:\nRESOURCE-CONTENT-885bd1\n"
)
harmless = "child diagnostic: renderer unavailable"
for path, redact_name, timeout_name in templates:
    module = runpy.run_path(path)
    redact = module[redact_name]
    redact_timeout = module[timeout_name]
    prefix = prompt[:19]
    chunk = prompt[prompt.index("SKILL-BODY"):prompt.index("SKILL-BODY") + 19]
    mixed = f"safe-prefix:{prefix}:safe-middle:{chunk}:safe-suffix"
    result = redact(mixed, prompt)
    assert prefix not in result and chunk not in result, (path, result)
    assert "safe-prefix:" in result and ":safe-middle:" in result and ":safe-suffix" in result, (path, result)
    assert result.count("[redacted-prompt]") == 2, (path, result)
    assert redact(harmless, prompt) == harmless, (path, redact(harmless, prompt))
    assert redact_timeout("x") == "[redacted-prompt]", path
    assert redact_timeout(b"y") == "[redacted-prompt]", path
    assert redact_timeout("") == "", path
