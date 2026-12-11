import path from "node:path";
import { seedGitRemote } from "./helper-fixture-data.mjs";

export const seedProjectRepository = async (fixture, exec, files) => {
  const repo = path.join(fixture.root, "repo");
  const remote = path.join(fixture.root, "remote.git");
  const g = await seedGitRemote(exec, remote, repo, files);
  fixture.p.scope = "project";
  fixture.p.repo = {
    id: "example/repo",
    remote,
    branch: "main",
    include: ["README.md"],
    exclude: [],
  };

  return { repo, remote, g };
};
