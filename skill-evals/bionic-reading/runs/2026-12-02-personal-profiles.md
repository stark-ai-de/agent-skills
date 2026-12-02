# Prompt installation in fresh native CLI processes

The developer build of the Bionic CLI performed setup and removal in disposable personal profiles on NixOS WSL linux-x64. Each check used the host's own version probe and fresh host processes. This trial qualifies configuration loading and ownership for the exact versions below. Model response fidelity is a separate observation.

| Host                | Observed setup and removal                                                                                                                                                                                                                                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Codex CLI 0.172.0   | A nonempty personal AGENTS.override.md existed before setup. A fresh read-only codex exec sent the installed guidance in its request to a local Responses fixture. After removal the same probe omitted the guidance and the previous instruction remained.                                                                         |
| Claude Code 2.1.334 | A disposable CLAUDE_CONFIG_DIR received the owned output style. A fresh claude -p process using user settings sent the Bionic guidance to a local Messages fixture. After uninstall a new process omitted it. The fixture retained only whether the known instruction appeared.                                                     |
| OpenCode 2.4.2      | With a disposable XDG configuration tree, opencode debug config --standalone resolved the owned instruction after setup. A second fresh process after uninstall retained the preexisting original.md instruction and omitted the Bionic prompt. This exposed that the CLI originally failed to parse the host's v-prefixed version. |

The Codex and Claude loopback fixtures terminate the request after inspecting the known marker. Neither fixture generated a model response or received live user credentials.

## Codex personal and project instruction layers

Eight fresh Codex 0.172.0 processes targeted a loopback Responses fixture in a disposable Git project. The fixture recorded whether the request contained the installed personal guidance, a project marker and a custom model-instruction marker. It retained no request bodies.

| Project fixture           | Personal configuration                | Personal guidance | Project marker | Custom model instructions |
| ------------------------- | ------------------------------------- | ----------------- | -------------- | ------------------------- |
| Short                     | Default                               | Present           | Present        | Absent                    |
| Short                     | Project budget 0 or 1 byte (two runs) | Present           | Absent         | Absent                    |
| Short                     | Custom model instructions file        | Present           | Present        | Present                   |
| Marker after 32,769 bytes | Default                               | Present           | Absent         | Absent                    |
| Marker after 32,769 bytes | Project budget 0 bytes                | Present           | Absent         | Absent                    |
| Marker after 32,769 bytes | Project budget 65,536 bytes           | Present           | Present        | Absent                    |
| Marker after 32,769 bytes | Custom model instructions file        | Present           | Absent         | Present                   |

With the short fixture, doctor identified the project file in all four cases, warned when its size exceeded the configured budget, and identified the custom model instruction setting. It reported no changed paths and kept effective configuration unknown. These probes establish instruction delivery. A generated response is needed to assess how the model resolves competing instructions.

## OpenCode commented instruction arrays

An isolated OpenCode 2.4.2 profile used an existing JSONC instruction array with CRLF line endings, two inline comments and a trailing comma. After setup, OpenCode's effective configuration included the owned prompt. After uninstall, a fresh host process loaded the original instruction, and the complete configuration file matched its original bytes.
