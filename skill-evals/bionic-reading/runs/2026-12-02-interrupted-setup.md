# Interrupted Pi setup

A Linux subprocess test started the built CLI in an isolated personal Pi profile. The test executable forwarded the version probe to Pi 1.7.0. It held the native install command at a synchronization point before the package manager could modify its settings. The parent test then terminated the isolated installer process group. This exercised an abrupt stop after the options write, with the journal, recovery copy and lock still present.

| Probe after termination | Result                                                                                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Doctor                  | Exit 4. It identified the options file as written, the ownership record as still in its prior state and the native package as absent. It named the recovery copy and the profile lock. |
| Setup dry-run           | Exit 4 with a recovery conflict and no planned changes.                                                                                                                                |
| Repeat setup            | Exit 4 with a recovery conflict and no changed paths.                                                                                                                                  |
| Compare profile bytes   | All files present after termination were byte-identical after all three probes.                                                                                                        |

A separate regression test changed the instructions after an interruption. Doctor identified the file as differing from both recorded versions, preserved the later edit and kept its contents out of the receipt.
