// SPDX-License-Identifier: Apache-2.0
const snapshotNodes = (selector, root) => [...root.querySelectorAll(selector)];

// Snapshot serialization, not a second template engine: preserve owned markup,
// restore the full static view, and materialize only the supported editor fields.

const setValue = (input, value) => {
  input.value = String(value);
  input.setAttribute("value", String(value));
};

const setSelect = (input, value) => {
  for (const option of snapshotNodes("option", input)) {
    option.selected = option.value === value;
    option.toggleAttribute("selected", option.selected);
  }
};

const resetSection = {
  table(root, d) {
    setValue(root.querySelector("[data-search]"), "");
    root.querySelector("[data-result-count]").textContent = `${d.rows.length} / ${d.rows.length}`;

    for (const th of snapshotNodes("th", root)) {
      th.removeAttribute("aria-sort");
    }

    for (const button of snapshotNodes("[data-sort]", root)) {
      delete button.dataset.direction;
    }
  },

  board(root, d) {
    for (const card of snapshotNodes("[data-card-index]", root)) {
      const item = d.cards[Number(card.dataset.cardIndex)];
      snapshotNodes("[data-column]", root)
        .find((column) => column.dataset.column === item.column)
        .append(card);
      card.removeAttribute("draggable");
      setSelect(card.querySelector("select"), item.column);
      card.querySelector("[data-card-status]").textContent = item.column;
    }
  },

  flags(root, d) {
    for (const row of snapshotNodes("[data-flag-index]", root)) {
      const flag = d.flags[Number(row.dataset.flagIndex)];
      const input = row.querySelector("[data-enabled]");

      input.checked = flag.enabled;
      input.toggleAttribute("checked", flag.enabled);
      setValue(row.querySelector("[data-rollout]"), flag.rollout);
      row.querySelector("[data-flag-status]").textContent = flag.enabled ? "An" : "Aus";
      row.querySelector("[data-rollout-value]").textContent = `${flag.rollout}%`;
    }
  },

  prompt(root, d, json) {
    for (const input of snapshotNodes("[data-prompt-field]", root)) {
      const value = d[input.dataset.promptField];

      if (input.tagName === "TEXTAREA") {
        input.textContent = value;
      } else {
        setValue(input, value);
      }
    }

    root.querySelector("[data-prompt-preview]").textContent = json(d);
  },

  prototype(root, d) {
    root.querySelector("[data-prototype-state]").textContent = d.initial;

    for (const button of snapshotNodes("[data-transition]", root)) {
      button.disabled = d.transitions[Number(button.dataset.transition)].from !== d.initial;
    }
  },

  slides(root, d) {
    root.querySelector("[data-presentation]").setAttribute("aria-pressed", "false");
    root.querySelector("[data-presentation]").textContent = "Folienansicht";
    root.querySelector("[data-slide-count]").textContent = `1 / ${d.slides.length}`;
  },

  motion(root, d) {
    root.querySelector(".motion-dot").style.transform = `translateX(${d.distance}px)`;
    setValue(root.querySelector("[data-duration]"), d.duration);
    setSelect(root.querySelector("[data-easing]"), d.easing);
    root.querySelector("[data-play]").disabled = false;
    root.querySelector("[data-pause]").disabled = true;
    root.querySelector("[data-pause]").textContent = "Pause";
    root.querySelector("[data-motion-status]").textContent =
      "Statische Erklärung; Bewegung startet erst nach Klick.";
  },
};

export const normalizeSnapshotSections = (clone, current, json) => {
  setSelect(clone.querySelector("#style"), current.style ?? "current");

  for (const root of snapshotNodes("[data-section-index]", clone)) {
    const section = current.sections[Number(root.dataset.sectionIndex)];
    const { data: d } = section;

    for (const input of snapshotNodes("[data-option-toggle], [data-criterion-toggle]", root)) {
      input.checked = true;
      input.setAttribute("checked", "");
    }

    if (Object.hasOwn(resetSection, section.kind)) {
      resetSection[section.kind](root, d, json);
    }
  }
};

export const resetSnapshotControls = function resetSnapshotControls(clone) {
  const radios = snapshotNodes(".topic-radio", clone);

  for (const [index, input] of radios.entries()) {
    input.checked = index === 0;
    input.toggleAttribute("checked", index === 0);
  }

  const topicSlider = clone.querySelector(".topic-slider");

  if (topicSlider) {
    topicSlider.hidden = true;
    topicSlider.value = "1";
    topicSlider.setAttribute("value", "1");
  }

  const topicLive = clone.querySelector(".topic-live");

  if (topicLive) {
    topicLive.textContent = "";
  }

  for (const label of snapshotNodes("label.topic-arrow", clone)) {
    label.removeAttribute("tabindex");
    label.removeAttribute("role");
  }

  for (const node of snapshotNodes("[data-option], [data-criterion], tbody tr, .slide", clone)) {
    node.hidden = false;
  }

  for (const node of snapshotNodes(".presenting", clone)) {
    node.classList.remove("presenting");
  }
};
