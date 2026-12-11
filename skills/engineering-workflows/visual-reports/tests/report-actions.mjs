// SPDX-License-Identifier: Apache-2.0
import { parseMarkdown as parseInput } from "../scripts/lib/markdown-input.mjs";
import { publishRevision as publishReport } from "../scripts/lib/report-store.mjs";
import { renderReport, validateReport } from "../scripts/render-report.mjs";

export const parseMarkdown = (input) => parseInput(input, validateReport);

export const publishRevision = (report, directory, options) =>
  publishReport(report, directory, { ...options, renderReport, validateReport });
