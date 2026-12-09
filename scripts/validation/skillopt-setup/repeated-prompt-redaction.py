import runpy, sys
templates = (
    (
        sys.argv[1],
        "redact_prompt",
        "prompt_echo_spans",
        "PROMPT_ECHO_MAX_UNIQUE_SEEDS",
        "PROMPT_ECHO_MAX_SPANS",
    ),
    (
        sys.argv[2],
        "_redact_prompt",
        "_prompt_echo_spans",
        "_PROMPT_ECHO_MAX_UNIQUE_SEEDS",
        "_PROMPT_ECHO_MAX_SPANS",
    ),
    (
        sys.argv[3],
        "_redact_prompt",
        "_prompt_echo_spans",
        "_PROMPT_ECHO_MAX_UNIQUE_SEEDS",
        "_PROMPT_ECHO_MAX_SPANS",
    ),
)
seed = "REPEAT-SEED-1234"
assert len(seed) == 16, seed
expected = "stderr prefix: [redacted-prompt] failed"
for path, redact_name, spans_name, seed_budget_name, span_budget_name in templates:
    module = runpy.run_path(path)
    redact = module[redact_name]
    spans = module[spans_name]
    function_globals = spans.__globals__
    for occurrence_count in (9, 65):
        prompt = "".join(
            f"{seed}DECOY-{index:03d}\n"
            for index in range(occurrence_count - 1)
        ) + f"{seed}TOPSECRET"
        echo = f"stderr prefix: {seed}TOPSECRET failed"
        for captured in (echo, echo.encode("utf-8")):
            result = redact(captured, prompt)
            assert result == expected, (path, occurrence_count, type(captured), result)
            assert seed not in result, (path, occurrence_count, type(captured), result)
            assert "TOPSECRET" not in result, (path, occurrence_count, type(captured), result)

    repetitive_prompt = "A" * (64 * 1024)
    prefix = "stderr prefix: "
    suffix = " failed"
    repeated_4k = "A" * (4 * 1024)
    repetitive_echo = prefix + repeated_4k + suffix
    assert spans(repetitive_echo, repetitive_prompt) == [
        (len(prefix), len(prefix) + len(repeated_4k))
    ], path
    assert redact(repetitive_echo, repetitive_prompt) == expected, path

    repeated_4m = ("A" * (4 * 1024 * 1024)) + "TOPSECRET"
    repetitive_echo = prefix + repeated_4m + suffix
    assert spans(repetitive_echo, repeated_4m) == [
        (len(prefix), len(prefix) + len(repeated_4m))
    ], path
    result = redact(repetitive_echo, repeated_4m)
    assert result == expected, (path, len(result), result[:80])
    assert "TOPSECRET" not in result, path

    fragment = "ABCDEFGHIJKLMNOPQR"
    sparse_prompt = fragment[:16] + "\n" + fragment[2:]
    sparse_prefix = "left:"
    sparse_value = sparse_prefix + fragment + ":right"
    assert spans(sparse_value, sparse_prompt) == [
        (len(sparse_prefix), len(sparse_prefix) + len(fragment))
    ], path
    assert redact(sparse_value, sparse_prompt) == "left:[redacted-prompt]:right", path

    first = "FIRST-PROMPT-SPAN-ALPHA"
    second = "SECOND-PROMPT-SPAN-BETA"
    disjoint_prompt = first + "\n" + second
    disjoint_value = "left:" + first + ":safe-gap:" + second + ":right"
    assert redact(disjoint_value, disjoint_prompt) == (
        "left:[redacted-prompt]:safe-gap:[redacted-prompt]:right"
    ), path

    rolling = "ROLLING-PROMPT-SPAN-123"
    short_line = "tiny"
    mixed_prompt = rolling + "\n" + short_line
    mixed_value = "prefix:" + rolling + ":suffix\nsafe\n  " + short_line + "  "
    mixed_spans = spans(mixed_value, mixed_prompt)
    assert len(mixed_spans) == 2 and mixed_spans[0][0] > mixed_spans[1][0], (
        path,
        mixed_spans,
    )
    assert redact(mixed_value, mixed_prompt) == (
        "prefix:[redacted-prompt]:suffix\nsafe\n  [redacted-prompt]  "
    ), path

    original_seed_budget = function_globals[seed_budget_name]
    function_globals[seed_budget_name] = 2
    try:
        assert redact(
            "harmless-output-1234",
            "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
        ) == "[redacted-prompt]", path
    finally:
        function_globals[seed_budget_name] = original_seed_budget

    original_span_budget = function_globals[span_budget_name]
    function_globals[span_budget_name] = 1
    try:
        assert redact(disjoint_value, disjoint_prompt) == "[redacted-prompt]", path
    finally:
        function_globals[span_budget_name] = original_span_budget
