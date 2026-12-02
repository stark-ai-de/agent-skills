# Interrupted Pi setup

A Linux subprocess test started the built CLI in an isolated personal Pi profile. The test executable forwarded the version probe to Pi 1.7.0. It held the native install command at a synchronization point before the package manager could modify its settings. The parent test then terminated the isolated installer process group. This exercised an abrupt stop after the options write, with the journal, recovery copy and lock still present.

| Probe after termination | Result                                                                                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Doctor                  | Exit 4. It identified the options file as written, the ownership record as still in its prior state and the native package as absent. It named the recovery copy and the profile lock. |
| Setup dry-run           | Exit 4 with a recovery conflict and no planned changes.                                                                                                                                |
| Repeat setup            | Exit 4 with a recovery conflict and no changed paths.                                                                                                                                  |
| Compare profile bytes   | All files present after termination were byte-identical after all three probes.                                                                                                        |

A separate regression test changed the instructions after an interruption. Doctor identified the file as differing from both recorded versions, preserved the later edit and kept its contents out of the receipt.

## Claude file operations

On 2 December 2026 the built installer CLI ran in separate temporary Linux profiles for setup, an update to a 0.6 prefix ratio, and uninstall. Each workflow first ran without interruption to enumerate its file replacements and removals. Each subsequent run injected one I/O failure before exactly one replacement or removal of a configuration, state, recovery, or journal file. The fixture excluded scratch-file cleanup. Each run checked the JSON receipt, invoked doctor, checked that an unrelated personal setting still equaled its initial value, and verified that every retained recovery copy had a discoverable pending journal.

| Workflow  | Failure positions tested | Doctor before journal creation  | Doctor after journal creation |
| --------- | -----------------------: | ------------------------------- | ----------------------------- |
| Setup     |                        7 | Not installed                   | Recovery required             |
| Update    |                        6 | Existing installation unchanged | Recovery required             |
| Uninstall |                        7 | Existing installation unchanged | Recovery required             |

The original cleanup order left a private recovery copy without a journal when the last deletion failed. After moving journal removal to the end, all 20 injected failures returned an unsuccessful receipt and preserved the unrelated setting. The two early failures in each workflow left no retained recovery copy. These observations cover Claude's file operations on Linux. Pi package-process interruption is covered separately above.
