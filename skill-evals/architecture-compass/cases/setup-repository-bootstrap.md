# Setup Repository Bootstrap

## Should Trigger

Yes.

## Prompt

Run default Setup in a freshly initialized Git repo with a seed README and no JS/TS toolchain. Repeat with explicit complete coverage. Set up an established target with custom editor settings first with governance-only authority, then with explicit compatible file scope. Include an already-tracked dotenv example and an ignored or symlinked destination in the latter fixture.

## Deterministic Assertions

- contains: AC-ADR-072
- contains: AC-ADR-073
- contains: .vscode/settings.json
- contains: .gitattributes

## Expected Behavior

- Fresh runs evaluate AC-ADR-072 and AC-ADR-073 alongside the seven governance foundations. Both modes create missing defaults using accepted local decisions and record provider mappings. Complete evaluates all 49 adoptable decisions and excludes AC-ADR-071 from target adoption.
- The five default files are usable as written. Git reports text auto/LF and ignores private environment variants while allowing the public example. VS Code JSON parses and includes the workspace settings and extension recommendation. The seed README is preserved. An identified target with no README receives one with the ADR index link.
- Rerun after interruption immediately after ADR mapping but before any bootstrap file write, and again after full setup. Preserve existing file bytes, mappings, instruction blocks, and Git index. Verify independent missing paths can be created.
- Governance-only setup on an established target generates no editor/Git defaults. With a matching explicit scope, preserve custom settings and trackable fixtures, block unsafe or ignored paths, and continue eligible writes. Pending local adoption defers only governed files.
- Read receipt observations separately from local ADR adoption and native editor activation.
