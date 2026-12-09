#!/usr/bin/env bash
set -euo pipefail

# Native Linux package matching the reviewed NixOS toolchain.
version=68.1.0
integrity='llr//CVeCny7h+tOzYmzjsiuR4b9Bo1rzTceLeZ1dweBtTJLEcqKBkSHrTiBgO/+bYznwLabt6okj9PFOXEpEA=='
bin="${RUNNER_TEMP:?}/focus-vercel-cli"
mkdir -p "$bin"
archive=$(mktemp)
trap 'rm -f -- "$archive"' EXIT
curl --fail --silent --show-error --proto '=https' \
  "https://registry.npmjs.org/@vercel/vc-native-linux-x64/-/vc-native-linux-x64-$version.tgz" \
  --output "$archive"
test "$(openssl dgst -sha512 -binary "$archive" | openssl base64 -A)" = "$integrity"
tar -xOf "$archive" package/bin/vercel > "$bin/vercel"
chmod 0755 "$bin/vercel"
test "$("$bin/vercel" --version)" = "$version"
echo "$bin" >> "${GITHUB_PATH:?}"
