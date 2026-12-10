# Focus Explorer

From the repository root, run `pnpm --filter @stark-ai/focus-explorer dev` and open the printed URL at `/explorer/`. The Focus MCP build also includes the full app at that path.

The landing page renders the active Focus Auto tree. Follow a branch by clicking a node, edge or branch label. Use the floating language menu for German or English. Pan or pinch on the diagram, use the four view controls to zoom, fit the entire tree or return to its entrance. Nodes and edges can also be selected with Enter or Space.

The complete comparison workbench is available at `/explorer/workbench.html`. Use **Inspect previous skill** there for the historical baseline or **Test variants** to compare paths and blind-review imported answers.

## Visualization

[Solid Flow](https://github.com/dsnchz/solid-flow) 1.x renders custom Solid 2 nodes, labeled edges, ports and the interactive viewport. [ELK.js](https://github.com/kieler/elkjs) lays out the real topology in either direction with fixed ports and spline routing during the Vite build. Locale changes and branch selection reuse those coordinates. Lucide icons come from the Solid 2 adapter `@lucide/solid`.

The active flow reads the bilingual [Focus Auto tree](../../scripts/focus-profiles/auto-tree.ts). Changes to the tree also change the generated Focus Mode instructions. Run `node scripts/focus-profiles/build.mjs` to regenerate the skill after editing the active routing rules.

## Edit and evaluate

- Edit rule order and destinations in `src/trees.ts`. Preserve stable rule IDs and change the draft revision whenever its rules change. Keep the historical baseline tied to its source revision. Run the package tests before comparing.
- `src/cases.ts` defines twelve bilingual pairs. Keep the four verification pairs aside when tuning a draft. The existing Focus measurement suite remains under `skill-evals/stark-ai-focus`.
- Export a run template from the selected case. Generate one answer per variant in fresh equivalent sessions. Keep prompt, context, model, effort and tools equal. Fill the shared metadata and answers. Run separate batches for repeated samples. Record the inputs in each run using the version 2 template. The browser checks that the declared conditions match across runs and that the case, prompt, and revisions match the review. The reviewer supplies the provenance.
- Score each candidate on task, format and evidence before choosing the most readable eligible answer. Reveal the variant names and export the review. Repeat with the reserved cases before promoting a variant through a change to the shared Auto tree.
