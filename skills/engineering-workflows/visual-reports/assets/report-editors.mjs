// SPDX-License-Identifier: Apache-2.0
export const wireBoard = (root, { id, data }, dirty) => {
  const columns = [...root.querySelectorAll("[data-column]")];

  const move = (index, column) => {
    if (!Number.isInteger(index) || !data.cards[index] || !data.columns.includes(column)) {
      return;
    }

    data.cards[index].column = column;
    const card = root.querySelector(`[data-card-index="${index}"]`);
    columns.find((node) => node.dataset.column === column).append(card);
    card.querySelector("select").value = column;
    card.querySelector("[data-card-status]").textContent = column;
    dirty();
  };

  for (const card of root.querySelectorAll("[data-card-index]")) {
    card.draggable = true;
    card.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData(
        "application/x-visual-report-card",
        `${id}:${card.dataset.cardIndex}`,
      );
    });
    card
      .querySelector("select")
      .addEventListener("change", (event) =>
        move(Number(card.dataset.cardIndex), event.target.value),
      );
  }

  for (const column of columns) {
    column.addEventListener("dragover", (event) => event.preventDefault());
    column.addEventListener("drop", (event) => {
      event.preventDefault();

      const [sourceId, raw] = event.dataTransfer
        .getData("application/x-visual-report-card")
        .split(":");

      if (sourceId === id && /^\d+$/u.test(raw ?? "")) {
        move(Number(raw), column.dataset.column);
      }
    });
  }
};

export const wireFlags = (root, data, dirty) => {
  for (const row of root.querySelectorAll("[data-flag-index]")) {
    const flag = data.flags[Number(row.dataset.flagIndex)];
    row.querySelector("[data-enabled]").addEventListener("change", (event) => {
      flag.enabled = event.target.checked;
      row.querySelector("[data-flag-status]").textContent = flag.enabled
        ? "An (Nutzerbearbeitung)"
        : "Aus (Nutzerbearbeitung)";
      dirty();
    });
    row.querySelector("[data-rollout]").addEventListener("input", (event) => {
      flag.rollout = Math.max(0, Math.min(100, Number(event.target.value)));
      row.querySelector("[data-rollout-value]").textContent = `${flag.rollout}%`;
      dirty();
    });
  }
};

export const wirePrompt = (root, data, { beforeEdit, dirty, json }) => {
  const update = () => {
    root.querySelector("[data-prompt-preview]").textContent = json(data);
  };

  for (const input of root.querySelectorAll("[data-prompt-field]")) {
    input.addEventListener("input", () => {
      if (!beforeEdit()) {
        return;
      }

      data[input.dataset.promptField] = input.type === "number" ? Number(input.value) : input.value;
      update();
      dirty();
    });
  }

  update();
};
