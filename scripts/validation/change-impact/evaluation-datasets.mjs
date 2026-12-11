import fs from "node:fs";
import path from "node:path";

const evidenceRoot = path.resolve(import.meta.dirname, "../../../skill-evals/change-impact");

export const loadCases = () =>
  JSON.parse(fs.readFileSync(path.join(evidenceRoot, "cases.json"), "utf-8"));

export const loadOperationalCases = () =>
  JSON.parse(fs.readFileSync(path.join(evidenceRoot, "operational-cases.json"), "utf-8"));

export const loadOperationalExpected = () =>
  JSON.parse(fs.readFileSync(path.join(evidenceRoot, "operational-expected.json"), "utf-8"));

export const loadExpected = () =>
  JSON.parse(fs.readFileSync(path.join(evidenceRoot, "expected.json"), "utf-8"));
