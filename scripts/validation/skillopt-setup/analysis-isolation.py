
import hashlib
import json
import os
import runpy
import subprocess
import sys
from pathlib import Path

evaluator_module = runpy.run_path(sys.argv[1])
reflector_module = runpy.run_path(sys.argv[2])
fake_codex = sys.argv[3]
out_dir = Path(sys.argv[4])
no_read_codex = sys.argv[5]
expectations_path = Path(sys.argv[6])
partial_echo_codex = sys.argv[7]
out_dir.mkdir(parents=True, exist_ok=True)
prompt_marker = "__QUALITY_PROMPTMARKER__"
failure_marker = "__QUALITY_FAILUREMARKER__"
unicode_suffix = "Gr\u00fc\u00dfe \U0001f44b"
large_prompt = prompt_marker + ":" + unicode_suffix + ":" + ("j" * (140 * 1024))

evaluator = evaluator_module["AgentSkillsEvaluator"]({
    "judge_backend": "codex_cli",
    "codex_exec_path": fake_codex,
    "codex_cli_judge_timeout": 10,
})
failure_case = {
    "id": "judge-echo-failure",
    "skill_name": "test",
    "prompt": failure_marker + ":" + unicode_suffix,
    "expected_behavior": ["semantic pass"],
}
failure_score = evaluator.score(
    failure_case,
    {"returncode": 0, "response": "candidate response", "artifacts": []},
)
assert failure_score["hard"] == 0, failure_score
assert failure_marker not in failure_score["judge_reason"], failure_score
assert "[redacted-prompt]" in failure_score["judge_reason"], failure_score
assert "child-stderr-prefix" in failure_score["judge_reason"], failure_score
assert "child-stderr-suffix" in failure_score["judge_reason"], failure_score

judge_case = {
    "id": "judge-isolation",
    "skill_name": "test",
    "prompt": large_prompt,
    "expected_behavior": ["semantic pass"],
}
judge_response = {"returncode": 0, "response": "candidate response", "artifacts": []}
expected_judge_prompt = evaluator._judge_prompt(
    judge_case,
    judge_response["response"],
    judge_case["expected_behavior"],
)
score = evaluator.score(judge_case, judge_response)
assert score["hard"] == 1, score

reflector = reflector_module["CodexCliReflector"]({
    "codex_exec_path": fake_codex,
    "codex_cli_reflection_timeout": 10,
    "edit_budget": 2,
})
reflection_results = [{"id": "failed", "hard": 0, "prediction": "old"}]
skill_content = "# Skill\n\n" + prompt_marker + ":" + unicode_suffix + "\nold\n"
expected_reflection_prompt = reflector._prompt(reflection_results, skill_content, {})

direct_prompt = "reflector-direct-marker:" + unicode_suffix
direct_output = out_dir / "direct.json"
completed = reflector_module["_run_isolated_codex"](
    [fake_codex, "exec", "--output-last-message", str(direct_output), "-"],
    direct_prompt,
    out_dir,
    os.environ.copy(),
    10,
)
assert direct_prompt not in completed.stdout, completed.stdout
assert direct_prompt not in completed.stderr, completed.stderr
assert "[redacted-prompt]" in completed.stdout, completed.stdout
assert "[redacted-prompt]" in completed.stderr, completed.stderr
assert "child-stdout-prefix" in completed.stdout and "child-stdout-suffix" in completed.stdout
assert "child-stderr-prefix" in completed.stderr and "child-stderr-suffix" in completed.stderr

patches = reflector.reflect(reflection_results, skill_content, out_dir)
assert len(patches) == 1, patches

def prompt_summary(value):
    encoded = value.encode("utf-8")
    return {"stdin_bytes": len(encoded), "stdin_sha256": hashlib.sha256(encoded).hexdigest()}

expectations_path.write_text(
    json.dumps({
        "judge": prompt_summary(expected_judge_prompt),
        "reflector": prompt_summary(expected_reflection_prompt),
    }),
    encoding="utf-8",
)

timeout_dir = out_dir / "timeout"
timeout_dir.mkdir()
try:
    evaluator_module["_run_isolated_codex"](
        [no_read_codex, "exec", "-"],
        "no-read:" + unicode_suffix + ":" + ("t" * (256 * 1024)),
        timeout_dir,
        os.environ.copy(),
        1,
    )
except subprocess.TimeoutExpired:
    pass
else:
    raise AssertionError("large no-read stdin child did not time out")

partial_prompt = "partial-timeout-prompt:" + unicode_suffix
for module in (evaluator_module, reflector_module):
    try:
        module["_run_isolated_codex"](
            [partial_echo_codex, "exec", "-"],
            partial_prompt,
            timeout_dir,
            os.environ.copy(),
            1,
        )
    except subprocess.TimeoutExpired as error:
        assert error.stdout == "[redacted-prompt]", error.stdout
        assert error.stderr == "[redacted-prompt]", error.stderr
    else:
        raise AssertionError("partial prompt echo child did not time out")
