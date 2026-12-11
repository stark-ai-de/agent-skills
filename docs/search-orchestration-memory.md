# Search, orchestration and memory

| Need                                                                                          | Entry point                                                                                                                                                           |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Set up or diagnose code search in one repository, or onboard it to existing shared search     | [GrepAI Repository Setup](../skills/engineering-workflows/grepai-repo-setup/SKILL.md) configures the GrepAI search tool.                                              |
| Recall or preserve project decisions, corrections, handoffs and approved session outcomes     | [Hindsight Project Memory](../skills/engineering-workflows/hindsight-project-memory/SKILL.md) owns memory and separately enabled capture.                             |
| Coordinate discovery, shared search and optional reuse-record maintenance across repositories | [Greppy Workspace](../incubator/skills/engineering-workflows/greppy-workspace/SKILL.md) is the incubator integration guide for the optional installed Greppy runtime. |

GrepAI search and Hindsight memory each work without Greppy. A shared search
registration does not enable memory capture; each tool keeps its own configuration
and state. See the [workspace boundaries](../skills/engineering-workflows/hindsight-project-memory/references/setup.md#tool-roles-and-workspaces).
