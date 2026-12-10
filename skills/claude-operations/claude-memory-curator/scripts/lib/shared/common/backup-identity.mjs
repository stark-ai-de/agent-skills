import crypto from "node:crypto";

export const statIdentity = function statIdentity(stat) {
  const mode = stat.mode % 65_536n;
  const fileType = mode - (mode % 4096n);

  return `${stat.dev}:${stat.ino}:${fileType}`;
};

export const statVersion = function statVersion(stat) {
  return `${statIdentity(stat)}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`;
};

export const sameIdentity = function sameIdentity(left, right) {
  return statIdentity(left) === statIdentity(right);
};

export const sha256 = function sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
};
