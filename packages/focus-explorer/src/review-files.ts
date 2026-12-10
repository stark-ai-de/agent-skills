import type { Batch } from "./review";
import type { Grades } from "./review-quality";
import { trees } from "./trees";

interface Receipt {
  version: 2;
  batch: Batch;
  grades: { tree: string; checks: Grades }[];
  preferred: string | null;
}

export const download = (name: string, data: Batch | Receipt) => {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );

  const link = document.createElement("a");

  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
};

export const downloadTemplate = (caseId: string, prompt: string) => {
  download("focus-run-template.json", {
    version: 2,
    sample: 1,
    runs: trees.map(({ id, revision }) => ({
      tree: id,
      revision,
      answer: "",
      caseId,
      prompt,
      context: "",
      model: "",
      effort: "",
      tools: [],
    })),
  });
};
