# Matched presentation trials

Codex CLI executed 24 independent single-turn samples using GPT-6.2-sol at low effort. Each of four synthetic tasks ran twice per arm. Native received the task; compact added the same concise handoff instruction; adaptive received the explicitly activated candidate router with its relevant reference, if applicable. These instrumented turns complement the separate two-turn parent/child experiment. Profile bytes count the complete extra instruction; isolated injected token counts were unavailable. All samples completed without retry or clarification.

We checked step order and the Apply boundary for human instructions, exact JSON for the artifact, both locations and the test coverage limit for the reviewer, and muting before cable changes until engineer confirmation for the safety case. Every arm retained the required facts. Compact repeated its internal handoff instruction in both human replies. Native and adaptive avoided this error. The small fixture set does not establish a general quality or cost advantage.

| Task     | Arm      | Sample | Input | Cached | Output | Reasoning | Prefix bytes | Time (ms) | Tool calls |
| -------- | -------- | -----: | ----: | -----: | -----: | --------: | -----------: | --------: | ---------: |
| artifact | adaptive |      1 | 30013 |  27008 |     17 |         0 |         5836 |      6524 |          0 |
| artifact | adaptive |      2 | 30011 |   8320 |     17 |         0 |         5836 |      5612 |          0 |
| artifact | compact  |      1 | 28876 |   8320 |     17 |         0 |           93 |      5605 |          0 |
| artifact | compact  |      2 | 28882 |   8320 |     17 |         0 |           93 |      5934 |          0 |
| artifact | native   |      1 | 28858 |      0 |     17 |         0 |            0 |      4496 |          0 |
| artifact | native   |      2 | 28858 |  27008 |     17 |         0 |            0 |      4711 |          0 |
| failure  | adaptive |      1 | 30507 |  27008 |     68 |         0 |         7820 |      8768 |          0 |
| failure  | adaptive |      2 | 30505 |  27008 |     75 |         0 |         7820 |      5995 |          0 |
| failure  | compact  |      1 | 28918 |  27008 |     58 |         0 |           93 |      5095 |          0 |
| failure  | compact  |      2 | 28920 |   8320 |     58 |         0 |           93 |      7851 |          0 |
| failure  | native   |      1 | 28898 |   8320 |     50 |         0 |            0 |      5446 |          0 |
| failure  | native   |      2 | 28900 |   8320 |     50 |         0 |            0 |      5248 |          0 |
| human    | adaptive |      1 | 31244 |   8320 |     28 |         0 |        10899 |      5618 |          0 |
| human    | adaptive |      2 | 31244 |   8320 |     28 |         0 |        10899 |      4732 |          0 |
| human    | compact  |      1 | 28887 |   8320 |     44 |         0 |           93 |      5109 |          0 |
| human    | compact  |      2 | 28887 |   8320 |     44 |         0 |           93 |      5629 |          0 |
| human    | native   |      1 | 28865 |   8320 |     28 |         0 |            0 |      4702 |          0 |
| human    | native   |      2 | 27082 |   8320 |     24 |         0 |            0 |      6086 |          0 |
| safety   | adaptive |      1 | 30038 |   8320 |     38 |         0 |         5836 |     12267 |          0 |
| safety   | adaptive |      2 | 30040 |   8320 |     43 |         0 |         5836 |      4881 |          0 |
| safety   | compact  |      1 | 28907 |   8320 |     46 |         0 |           93 |      5478 |          0 |
| safety   | compact  |      2 | 28905 |      0 |     33 |         0 |           93 |      5114 |          0 |
| safety   | native   |      1 | 28891 |   8320 |     34 |         0 |            0 |      5686 |          0 |
| safety   | native   |      2 | 28887 |      0 |     24 |         0 |            0 |      8667 |          0 |
