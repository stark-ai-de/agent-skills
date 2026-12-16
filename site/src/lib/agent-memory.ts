export const memoryPath = "/collections/agent-memory/";

export const memoryTools = [
  {
    name: "GrepAI",
    slug: "grepai-repo-setup",
    purpose: "Semantic search",
    example:
      "Search for a behavior such as 'skip indexing private pages' even when the code uses different words. Confirm the result in the source.",
    icon: "grepai.svg",
  },
  {
    name: "CodeGraph",
    slug: "codegraph-ast-grep",
    purpose: "Code relationships",
    example:
      "Follow the function to its callers in CodeGraph. Use ast-grep to find similar syntax elsewhere in the checkout.",
    icon: "codegraph.svg",
  },
  {
    name: "Hindsight",
    slug: "hindsight-project-memory",
    purpose: "Project decisions",
    example:
      "Recall why the team chose a particular approach from an approved project bank. Memory capture is a separate choice, never a side effect of search.",
    icon: "hindsight.png",
  },
  {
    name: "Karakeep",
    slug: "karakeep-knowledge",
    purpose: "Original sources",
    example:
      "Reopen the saved article or documentation behind a decision. Check the original URL and compare it with the current source.",
    icon: "karakeep.svg",
  },
];

export const isMemorySkill = (name: string) => memoryTools.some((tool) => tool.slug === name);
