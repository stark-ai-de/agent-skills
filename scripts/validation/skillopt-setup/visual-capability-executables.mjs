import fs from "node:fs";
import path from "node:path";

export const writeUnsupportedExecutables = ({ fakeCodex, binDir, writeFile }) => {
  writeFile(fakeCodex, "#!/bin/sh\necho 'codex exec help without custom permissions'\n");
  writeFile(path.join(binDir, "drawio"), "#!/bin/sh\nexit 0\n");
  fs.chmodSync(fakeCodex, 0o755);
  fs.chmodSync(path.join(binDir, "drawio"), 0o755);
};

export const writeSupportedExecutable = ({ fakeCodex, binDir, writeFile }) => {
  writeFile(
    fakeCodex,
    `#!/bin/sh
schema=""
invalid=0
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--output-schema" ]; then
    shift
    schema="$1"
  elif [ "$1" = "permissions.skillopt_capability_probe.filesystem=7" ]; then
    invalid=1
  fi
  shift
done
if [ "$invalid" -eq 1 ]; then
  echo "Error loading config.toml: invalid type for permissions filesystem" >&2
  exit 1
fi
echo "Failed to read output schema file: $schema" >&2
exit 1
`,
  );
  fs.chmodSync(fakeCodex, 0o755);
  fs.rmSync(path.join(binDir, "drawio"));
};
