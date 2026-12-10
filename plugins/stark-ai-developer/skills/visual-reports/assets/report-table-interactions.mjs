// SPDX-License-Identifier: Apache-2.0
const wireToggles = (root, key) => {
  for (const input of root.querySelectorAll(`[data-${key}-toggle]`)) {
    input.addEventListener("change", () => {
      for (const item of root.querySelectorAll(`[data-${key}]`)) {
        if (item.dataset[key] === input.value) {
          item.hidden = !input.checked;
        }
      }
    });
  }
};

export const wireComparison = (root) => {
  wireToggles(root, "option");
  wireToggles(root, "criterion");
};

const filterTable = (root, tbody, query, total) => {
  let visible = 0;

  for (const row of tbody.querySelectorAll("tr")) {
    row.hidden = !row.textContent.toLocaleLowerCase().includes(query);

    if (!row.hidden) {
      visible += 1;
    }
  }

  root.querySelector("[data-result-count]").textContent = `${visible} / ${total}`;
};

const compareCells = (a, b) => {
  const numeric = a !== "" && b !== "" && Number.isFinite(Number(a)) && Number.isFinite(Number(b));

  return numeric ? Number(a) - Number(b) : a.localeCompare(b);
};

const sortTable = (root, tbody, button) => {
  const index = Number(button.dataset.sort);
  const direction = button.dataset.direction === "asc" ? "desc" : "asc";

  for (const heading of root.querySelectorAll("th")) {
    heading.removeAttribute("aria-sort");
  }

  button.closest("th").setAttribute("aria-sort", direction === "asc" ? "ascending" : "descending");
  button.dataset.direction = direction;

  const multiplier = direction === "asc" ? 1 : -1;

  const rows = [...tbody.querySelectorAll("tr")].toSorted(
    (a, b) => multiplier * compareCells(a.cells[index].dataset.value, b.cells[index].dataset.value),
  );

  for (const row of rows) {
    tbody.append(row);
  }
};

export const wireTable = (root, data) => {
  const tbody = root.querySelector("tbody");

  root.querySelector("[data-search]").addEventListener("input", (event) => {
    filterTable(root, tbody, event.target.value.toLocaleLowerCase(), data.rows.length);
  });

  for (const button of root.querySelectorAll("[data-sort]")) {
    button.addEventListener("click", () => sortTable(root, tbody, button));
  }
};
