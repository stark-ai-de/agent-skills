// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { runBrowserCases } from "./browser-cdp.mjs";

const sortedNames = [
  ["Alpha", "Bravo", "Charlie"],
  ["Bravo", "Alpha", "Charlie"],
  ["Bravo", "Charlie", "Alpha"],
];

const assertSort = async function assertSort(evaluate, column, direction, width) {
  const actual = await evaluate(
    `(()=>({names:[...document.querySelectorAll('#block-tokens tbody tr')].map(row=>row.cells[0].textContent),direction:document.querySelector('#block-tokens [data-sort="${column}"]').closest('th').getAttribute('aria-sort')}))()`,
  );

  assert.deepEqual(
    actual,
    {
      names: direction === "ascending" ? sortedNames[column] : sortedNames[column].toReversed(),
      direction,
    },
    `column ${column}, ${direction}, width ${width}`,
  );
};

export const checkResponsiveTopics = async ({
  page,
  click,
  press,
  evaluate,
  assertOptionCondition,
}) => {
  const checkKeyboardSort = async (width) => {
    await runBrowserCases(sortedNames.keys(), async (column) => {
      const selector = `#block-tokens [data-sort="${column}"]`;
      await click(selector);
      await assertSort(evaluate, column, "ascending", width);
      await press("Enter", 13);
      await assertSort(evaluate, column, "descending", width);
      await press(" ", 32, "Space");
      await assertSort(evaluate, column, "ascending", width);
      await press(" ", 32, "Space");
      await assertSort(evaluate, column, "descending", width);

      if (column < sortedNames.length - 1) {
        await press("Tab", 9);
        assert.equal(
          await evaluate("document.activeElement.dataset.sort"),
          String(column + 1),
          "keyboard focus reaches the next visible sort control",
        );
      }
    });
  };

  await runBrowserCases([700, 650, 390, 320], async (width) => {
    await page("Emulation.setDeviceMetricsOverride", {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await click('.topic-tabs label[for="topic-select-review"]');

    await checkKeyboardSort(width);

    await assertOptionCondition();

    const layout = await evaluate(
      `(()=>{const nav=document.querySelector('.topic-tabs'),tables=[...document.querySelectorAll('#topic-page-review .scroll')];return {page:document.documentElement.scrollWidth>innerWidth+1,nav:nav.scrollWidth>nav.clientWidth+1,table:tables.some(region=>region.scrollWidth>region.clientWidth+1),labels:[...nav.querySelectorAll('label')].every(x=>x.scrollWidth<=x.clientWidth+1),visible:[...document.querySelectorAll('.topic-panel')].filter(x=>getComputedStyle(x).display!=='none').length}})()`,
    );

    assert.deepEqual(
      layout,
      { page: false, nav: false, table: false, labels: true, visible: 1 },
      `width ${width}`,
    );
  });
};
