# Personal Pi package upgrade

The native Pi 1.7.0 CLI installed and upgraded the Bionic package in an explicitly selected temporary profile. A loopback npm registry served two locally packed tarballs. The earlier 0.0.9 package was a synthetic fixture built from the candidate with a different package and installer version. The current package was 0.1.0.

| Action                                                | Observed result                                                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Set up the earlier package with a prefix ratio of 0.7 | The installer reported `configured`. Pi recorded the exact 0.0.9 npm source alongside the pre-existing unrelated package. |
| Update using the 0.1.0 CLI                            | Pi replaced the earlier pin. The installer reported `configured` and recorded version 0.1.0 with one owned package entry. |
| Repeat the update                                     | The installer reported `unchanged`. The stored prefix ratio was still 0.7.                                                |
| Uninstall                                             | The installer reported `removed`. The unrelated package remained and the separate ambient Pi profile was empty.           |

This run covers the Pi package lifecycle on Linux. It used the real Pi CLI and npm package manager with local test packages.

## Removal while the executable is unavailable

A separate run installed and upgraded the same two packages, then removed Pi from the test process's executable search path. The current CLI returned exit 5 and a partial removal receipt. The personal options file was gone. The ownership record retained only the exact Pi package declaration, and the unrelated package was still listed. Doctor identified the remaining native removal command and profile.

After restoring the actual Pi 1.7.0 executable, the test ran the reported native removal against the selected profile. Doctor then reported only the outstanding installer cleanup. A final uninstall returned removed, preserved the unrelated package, and left the separate ambient profile untouched.

## Older installer after an upgrade

With the native Pi profile upgraded to 0.1.0, the synthetic 0.0.9 installer attempted both setup and update, each with and without dry-run. All four calls exited 4 with a runtime-downgrade conflict. The reported installation version remained 0.1.0, and the settings, personal options and ownership record remained byte-identical across the four calls. The 0.1.0 installer subsequently reported unchanged on update and removed on uninstall.
