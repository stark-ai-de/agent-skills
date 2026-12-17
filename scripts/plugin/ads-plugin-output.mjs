import path from "node:path";
import { assertInside } from "../lib/projection-paths.mjs";

const selectOutput = (canonical, output, clientMode) => {
  const isDcr = clientMode === "dcr";
  const preview = canonical.replace(/\.zip$/u, "-dcr-preview.zip");
  const destination = path.resolve(output ?? (isDcr ? preview : canonical));

  // Protect the production filename on case-insensitive output filesystems too.
  if (isDcr && destination.toLowerCase() === canonical.toLowerCase()) {
    throw new Error("DCR preview cannot overwrite the canonical Ads plugin archive");
  }

  return destination;
};

export const adsPluginOutputPath = ({ root, sourceOutput, output, clientMode }) => {
  const destination = selectOutput(path.resolve(root, sourceOutput), output, clientMode);

  if (path.extname(destination) !== ".zip") {
    throw new Error("Ads plugin output must be a .zip file");
  }

  const relative = path.relative(root, destination);

  if (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)) {
    assertInside(path.join(root, "dist/openai"), destination);
  }

  assertInside(path.parse(destination).root, destination);

  return destination;
};
