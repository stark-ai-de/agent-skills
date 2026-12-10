import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { esc as escape } from "./report-html-primitives.mjs";

const validExtractArgs = (args) =>
  args.length === 2 || (args.length === 4 && args[2] === "--section");

const writeGallery = async function writeGallery(output, writeReport) {
  const { recipes, exampleReport } = await import("../../assets/report-recipes.mjs");
  const destination = path.resolve(output);
  await mkdir(destination, { recursive: false });

  let reportsReady = Promise.resolve();

  for (const recipe of recipes) {
    reportsReady = reportsReady.then(() =>
      writeReport(exampleReport(recipe.id), path.join(destination, recipe.id)),
    );
  }

  await reportsReady;

  await writeFile(
    path.join(destination, "index.html"),
    `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Visual Reports – 24 Beispiele</title><h1>24 fiktive Anwendungsbeispiele</h1><p>Alle Daten sind Demonstrationen, keine Produktfakten.</p><ol>${recipes.map((r) => `<li><a href="${r.id}/${r.id}.html">${escape(r.id)} — ${escape(r.title)}</a></li>`).join("")}</ol></html>`,
    { flag: "wx" },
  );
  console.log(`24 examples, HTML/Markdown/JSON and gallery index: ${destination}`);
};

export const runRendererCommand = async function runRendererCommand(
  args,
  { writeReport, extractReport, assert, json, renderReport, validateReport },
) {
  if (args[0] === "--gallery" && args.length === 2) {
    await writeGallery(args[1], writeReport);

    return;
  }

  if (args[0] === "--extract" && validExtractArgs(args)) {
    const report = extractReport(await readFile(path.resolve(args[1]), "utf-8"));
    const section = args.length === 4 ? report.sections.find((s) => s.id === args[3]) : report;
    assert(section, "Unknown section");
    process.stdout.write(json(section));

    return;
  }

  const { runCli } = await import("./cli.mjs");
  await runCli(args, { renderReport, validateReport, writeReport });
};
