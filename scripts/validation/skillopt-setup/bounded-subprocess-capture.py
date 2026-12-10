import os, runpy, signal, subprocess, sys, tempfile, threading, time
templates = (
    (
        sys.argv[1],
        "BoundedByteCapture",
        "BoundedProcessIO",
        "render_captured_stream",
        "reap_process_group",
        "start_bounded_process_io",
        "BoundedCaptureError",
        "process_group_alive",
        "PROMPT_ECHO_MAX_SPANS",
    ),
    (
        sys.argv[2],
        "_BoundedByteCapture",
        "_BoundedProcessIO",
        "_render_captured_stream",
        "_reap_process_group",
        "_start_bounded_process_io",
        "_BoundedCaptureError",
        "_process_group_alive",
        "_PROMPT_ECHO_MAX_SPANS",
    ),
    (
        sys.argv[3],
        "_BoundedByteCapture",
        "_BoundedProcessIO",
        "_render_captured_stream",
        "_reap_process_group",
        "_start_bounded_process_io",
        "_BoundedCaptureError",
        "_process_group_alive",
        "_PROMPT_ECHO_MAX_SPANS",
    ),
)
child_code = """
import sys
prompt = sys.stdin.buffer.read()
sys.stdout.buffer.write(b"X" * 4096 + b"\\nstdout-tail:" + prompt)
sys.stderr.buffer.write(b"Y" * 4096 + b"\\nstderr-tail:" + prompt)
raise SystemExit(7)
"""
prompt = "capture-secret-0123456789ABCDEF:Gr\u00fc\u00dfe"
for (
    path,
    capture_name,
    process_io_name,
    render_name,
    reap_name,
    starter_name,
    capture_error_name,
    group_alive_name,
    span_budget_name,
) in templates:
    module = runpy.run_path(path)
    capture_type = module[capture_name]
    process_io_type = module[process_io_name]
    render = module[render_name]
    starter = module[starter_name]
    capture_error_type = module[capture_error_name]
    group_alive = module[group_alive_name]
    isolated_runner = module.get("_run_isolated_codex")
    assert issubclass(capture_error_type, OSError), path

    capture = capture_type(8)
    capture.append(b"prefix")
    capture.append(b"-suffix")
    retained, truncated = capture.snapshot()
    assert retained == b"x-suffix" and truncated and capture.total_bytes == 13, (
        path,
        retained,
        truncated,
        capture.total_bytes,
    )

    split_utf8 = capture_type(2)
    split_utf8.append("\u20ac".encode("utf-8"))
    rendered_split = render(split_utf8, "unrelated prompt")
    assert rendered_split.startswith("[output truncated; retained tail]\n"), (
        path,
        rendered_split,
    )
    assert "\ufffd" in rendered_split, (path, rendered_split)

    boundary_prompt = "system-prefix:TOPSECRET-1234567890"
    boundary_suffix = ":child-failed-with-safe-diagnostic"
    boundary_limit = len((boundary_prompt[-8:] + boundary_suffix).encode("utf-8"))
    boundary_capture = capture_type(boundary_limit)
    boundary_capture.append((boundary_prompt + boundary_suffix).encode("utf-8"))
    boundary_bytes, boundary_truncated = boundary_capture.snapshot()
    assert len(boundary_bytes) == boundary_limit and boundary_truncated, (
        path,
        len(boundary_bytes),
        boundary_limit,
    )
    rendered_boundary = render(boundary_capture, boundary_prompt)
    assert rendered_boundary == (
        "[output truncated; retained tail]\n"
        "[redacted-prompt]"
        + boundary_suffix
    ), (path, rendered_boundary)
    assert boundary_prompt[-8:] not in rendered_boundary, (path, rendered_boundary)

    partial_prompt = "ABCDEFGHIJKLMNOPQRST"
    partial_suffix = ":child-failed"
    partial_limit = len((partial_prompt[-8:] + partial_suffix).encode("utf-8"))
    partial_capture = capture_type(partial_limit)
    partial_capture.append(
        ("safe-output-prefix:" + partial_prompt + partial_suffix).encode("utf-8")
    )
    rendered_partial = render(partial_capture, partial_prompt)
    assert rendered_partial == (
        "[output truncated; retained tail]\n"
        "[redacted-prompt]"
        + partial_suffix
    ), (path, rendered_partial)
    assert partial_prompt[-8:] not in rendered_partial, (path, rendered_partial)

    safe_tail = b"safe-diagnostic-tail"
    harmless_capture = capture_type(len(safe_tail))
    harmless_capture.append(b"discarded-prefix:" + safe_tail)
    assert render(harmless_capture, boundary_prompt) == (
        "[output truncated; retained tail]\n" + safe_tail.decode("utf-8")
    ), path

    unicode_prompt = "long-system-prefix-1234567890\U0001f680ABCDEFGHIJKLMNO"
    unicode_suffix = ":safe-unicode-tail"
    unicode_retained = (
        "\U0001f680".encode("utf-8")[1:]
        + b"ABCDEFGHIJKLMNO"
        + unicode_suffix.encode("utf-8")
    )
    unicode_capture = capture_type(len(unicode_retained))
    unicode_capture.append((unicode_prompt + unicode_suffix).encode("utf-8"))
    retained_unicode, unicode_truncated = unicode_capture.snapshot()
    assert retained_unicode == unicode_retained and unicode_truncated, (
        path,
        retained_unicode,
    )
    rendered_unicode = render(unicode_capture, unicode_prompt)
    assert rendered_unicode == (
        "[output truncated; retained tail]\n"
        "[redacted-prompt]"
        + unicode_suffix
    ), (path, rendered_unicode)
    assert "\ufffd" not in rendered_unicode, (path, rendered_unicode)

    second_prompt = "SECOND-PROMPT-SPAN-BETA"
    budget_prompt = boundary_prompt + "\n" + second_prompt
    budget_suffix = ":safe-gap:" + second_prompt + ":safe-end"
    budget_limit = len((boundary_prompt[-8:] + budget_suffix).encode("utf-8"))
    budget_capture = capture_type(budget_limit)
    budget_capture.append((boundary_prompt + budget_suffix).encode("utf-8"))
    render_globals = render.__globals__
    original_span_budget = render_globals[span_budget_name]
    render_globals[span_budget_name] = 1
    try:
        assert render(budget_capture, budget_prompt) == (
            "[output truncated; retained tail]\n[redacted-prompt]"
        ), path
    finally:
        render_globals[span_budget_name] = original_span_budget

    process = subprocess.Popen(
        [sys.executable, "-c", child_code],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        start_new_session=True,
    )
    process_io = process_io_type(
        process,
        prompt,
        stdout_limit=96,
        stderr_limit=80,
    )
    process_io.start()
    process.wait(timeout=5)
    module[reap_name](process, grace_seconds=0)
    process_io.finish()
    assert process.returncode == 7, (path, process.returncode)

    stdout_bytes, stdout_truncated = process_io.stdout.snapshot()
    stderr_bytes, stderr_truncated = process_io.stderr.snapshot()
    assert len(stdout_bytes) == 96 and stdout_truncated, (path, len(stdout_bytes))
    assert len(stderr_bytes) == 80 and stderr_truncated, (path, len(stderr_bytes))
    assert process_io.stdout.total_bytes > len(stdout_bytes), path
    assert process_io.stderr.total_bytes > len(stderr_bytes), path

    stdout = render(process_io.stdout, prompt)
    stderr = render(process_io.stderr, prompt)
    for stream, safe_tail in (
        (stdout, "stdout-tail:"),
        (stderr, "stderr-tail:"),
    ):
        assert prompt not in stream, (path, stream)
        assert safe_tail in stream, (path, stream)
        assert stream.count("[output truncated; retained tail]") == 1, (path, stream)
        assert stream.count("[redacted-prompt]") == 1, (path, stream)

    startup_child_code = """
import pathlib
import signal
import sys
import time
signal.signal(signal.SIGTERM, lambda *_: None)
pathlib.Path(sys.argv[1]).write_text("ready", encoding="utf-8")
while True:
    time.sleep(3600)
"""
    for failure_index in range(3):
        with tempfile.TemporaryDirectory() as temp_dir:
            ready_file = os.path.join(temp_dir, "ready")
            startup_process = subprocess.Popen(
                [sys.executable, "-c", startup_child_code, ready_file],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                start_new_session=True,
            )
            deadline = time.monotonic() + 5
            while not os.path.exists(ready_file) and time.monotonic() < deadline:
                time.sleep(0.01)
            assert os.path.exists(ready_file), (path, failure_index)
            real_thread_start = threading.Thread.start
            start_calls = {"count": 0}

            def injected_start(thread):
                current = start_calls["count"]
                start_calls["count"] += 1
                if current == failure_index:
                    raise RuntimeError("injected startup failure with private detail")
                return real_thread_start(thread)

            threading.Thread.start = injected_start
            startup_error = ""
            try:
                try:
                    starter(startup_process, "startup-secret-must-not-leak")
                except capture_error_type as error:
                    startup_error = str(error)
                else:
                    raise AssertionError((path, failure_index, "startup unexpectedly succeeded"))
            finally:
                threading.Thread.start = real_thread_start
            assert startup_process.poll() is not None, (path, failure_index)
            assert "RuntimeError" in startup_error, (path, failure_index, startup_error)
            assert "private detail" not in startup_error, (path, failure_index, startup_error)
            assert "startup-secret" not in startup_error, (path, failure_index, startup_error)
            assert all(
                stream.closed
                for stream in (
                    startup_process.stdin,
                    startup_process.stdout,
                    startup_process.stderr,
                )
            ), (path, failure_index)
            deadline = time.monotonic() + 5
            while group_alive(startup_process.pid) and time.monotonic() < deadline:
                time.sleep(0.01)
            assert not group_alive(startup_process.pid), (path, failure_index)
            assert not any(
                thread.name.startswith("skillopt-") and thread.is_alive()
                for thread in threading.enumerate()
            ), (path, failure_index)

    with tempfile.TemporaryDirectory() as temp_dir:
        ready_file = os.path.join(temp_dir, "post-launch-ready")
        post_launch_process = subprocess.Popen(
            [sys.executable, "-c", startup_child_code, ready_file],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            start_new_session=True,
        )
        deadline = time.monotonic() + 5
        while not os.path.exists(ready_file) and time.monotonic() < deadline:
            time.sleep(0.01)
        assert os.path.exists(ready_file), path
        real_thread_start = threading.Thread.start
        post_launch_raised = {"value": False}

        def start_then_raise(thread):
            real_thread_start(thread)
            if not post_launch_raised["value"]:
                post_launch_raised["value"] = True
                raise RuntimeError("post-launch failure with private detail")

        threading.Thread.start = start_then_raise
        post_launch_error = ""
        try:
            try:
                starter(post_launch_process, "post-launch-secret")
            except capture_error_type as error:
                post_launch_error = str(error)
            else:
                raise AssertionError((path, "post-launch startup unexpectedly succeeded"))
        finally:
            threading.Thread.start = real_thread_start
        assert post_launch_process.poll() is not None, path
        assert "RuntimeError" in post_launch_error, (path, post_launch_error)
        assert "private detail" not in post_launch_error, (path, post_launch_error)
        assert "post-launch-secret" not in post_launch_error, path
        assert all(
            stream.closed
            for stream in (
                post_launch_process.stdin,
                post_launch_process.stdout,
                post_launch_process.stderr,
            )
        ), path
        assert not group_alive(post_launch_process.pid), path
        assert not any(
            thread.name.startswith("skillopt-") and thread.is_alive()
            for thread in threading.enumerate()
        ), path

    with tempfile.TemporaryDirectory() as temp_dir:
        ready_file = os.path.join(temp_dir, "constructor-ready")
        constructor_process = subprocess.Popen(
            [sys.executable, "-c", startup_child_code, ready_file],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            start_new_session=True,
        )
        deadline = time.monotonic() + 5
        while not os.path.exists(ready_file) and time.monotonic() < deadline:
            time.sleep(0.01)
        assert os.path.exists(ready_file), path

        class FailingPrompt:
            def __str__(self):
                raise RuntimeError("constructor failure with private detail")

        try:
            starter(constructor_process, FailingPrompt())
        except capture_error_type as error:
            constructor_error = str(error)
        else:
            raise AssertionError((path, "constructor unexpectedly succeeded"))
        assert constructor_process.poll() is not None, path
        assert "RuntimeError" in constructor_error, (path, constructor_error)
        assert "private detail" not in constructor_error, (path, constructor_error)
        assert all(
            stream.closed
            for stream in (
                constructor_process.stdin,
                constructor_process.stdout,
                constructor_process.stderr,
            )
        ), path
        assert not group_alive(constructor_process.pid), path

    escaped_child_code = """
import pathlib
import signal
import subprocess
import sys
import time
signal.signal(signal.SIGTERM, lambda *_: None)
descendant = subprocess.Popen(
    [
        sys.executable,
        "-c",
        "import signal,time; signal.signal(signal.SIGTERM, lambda *_: None); time.sleep(3600)",
    ],
    start_new_session=True,
)
pathlib.Path(sys.argv[1]).write_text(str(descendant.pid), encoding="utf-8")
while True:
    time.sleep(3600)
"""
    with tempfile.TemporaryDirectory() as temp_dir:
        descendant_file = os.path.join(temp_dir, "descendant.pid")
        escaped_process = subprocess.Popen(
            [sys.executable, "-c", escaped_child_code, descendant_file],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            start_new_session=True,
        )
        deadline = time.monotonic() + 5
        while not os.path.exists(descendant_file) and time.monotonic() < deadline:
            time.sleep(0.01)
        assert os.path.exists(descendant_file), path
        with open(descendant_file, encoding="utf-8") as descendant_handle:
            descendant_pid = int(descendant_handle.read())
        real_thread_start = threading.Thread.start
        start_calls = {"count": 0}

        def fail_second_start(thread):
            current = start_calls["count"]
            start_calls["count"] += 1
            if current == 1:
                raise RuntimeError("escaped descendant startup failure")
            return real_thread_start(thread)

        threading.Thread.start = fail_second_start
        escaped_error = ""
        try:
            try:
                starter(escaped_process, "escaped-descendant-secret")
            except capture_error_type as error:
                escaped_error = str(error)
            else:
                raise AssertionError((path, "escaped descendant startup unexpectedly succeeded"))
        finally:
            threading.Thread.start = real_thread_start
        direct_left_alive = escaped_process.poll() is None
        group_left_alive = group_alive(escaped_process.pid)
        if direct_left_alive or group_left_alive:
            try:
                os.killpg(escaped_process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            try:
                escaped_process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                pass
        try:
            os.kill(descendant_pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        deadline = time.monotonic() + 5
        while (
            any(
                thread.name.startswith("skillopt-") and thread.is_alive()
                for thread in threading.enumerate()
            )
            and time.monotonic() < deadline
        ):
            time.sleep(0.01)
        assert not direct_left_alive, path
        assert not group_left_alive, path
        assert escaped_error == "bounded subprocess I/O startup cleanup failed", (
            path,
            escaped_error,
        )
        assert "escaped-descendant-secret" not in escaped_error, path
        assert not any(
            thread.name.startswith("skillopt-") and thread.is_alive()
            for thread in threading.enumerate()
        ), path
        assert all(
            stream.closed
            for stream in (
                escaped_process.stdin,
                escaped_process.stdout,
                escaped_process.stderr,
            )
        ), path

    if isolated_runner is not None:
        runner_globals = isolated_runner.__globals__
        real_reap = runner_globals[reap_name]

        def fail_reaper(*_args, **_kwargs):
            raise OSError("reaper failure with private detail")

        runner_globals[reap_name] = fail_reaper
        reaper_error = ""
        try:
            with tempfile.TemporaryDirectory() as temp_dir:
                try:
                    isolated_runner(
                        [
                            sys.executable,
                            "-c",
                            "import sys; sys.stdin.buffer.read(); print('safe')",
                        ],
                        "reaper-secret",
                        temp_dir,
                        os.environ.copy(),
                        5,
                    )
                except capture_error_type as error:
                    reaper_error = str(error)
                else:
                    raise AssertionError((path, "injected reaper failure was ignored"))
        finally:
            runner_globals[reap_name] = real_reap
        assert reaper_error == "bounded subprocess cleanup failed", (
            path,
            reaper_error,
        )
        assert "private detail" not in reaper_error, path
        assert "reaper-secret" not in reaper_error, path
        assert not any(
            thread.name.startswith("skillopt-") and thread.is_alive()
            for thread in threading.enumerate()
        ), path
