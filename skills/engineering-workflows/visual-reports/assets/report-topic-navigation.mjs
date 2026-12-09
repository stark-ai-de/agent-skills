// SPDX-License-Identifier: Apache-2.0
const wireTopicArrows = (guide) => {
  for (const label of guide.querySelectorAll("label.topic-arrow")) {
    label.tabIndex = 0;
    label.setAttribute("role", "button");
    label.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        label.click();
      }
    });
    // An explicit previous/next action starts the newly selected topic at
    // its heading; ordinary rendering and automatic updates never scroll.
    label.addEventListener("click", () =>
      guide.scrollIntoView({ block: "start", behavior: "auto" }),
    );
  }
};

const selectTopic = ({ radios, slider, live }, index, writeLink) => {
  if (index < 0 || index >= radios.length) {
    return false;
  }

  const radio = radios[index];
  radio.checked = true;
  slider.value = String(index + 1);
  slider.setAttribute(
    "aria-valuetext",
    `${index + 1} von ${radios.length}: ${radio.dataset.topicTitle}`,
  );
  live.textContent = `Thema ${index + 1} von ${radios.length}: ${radio.dataset.topicTitle}`;

  if (writeLink) {
    try {
      history.replaceState(null, "", `#topic-page-${radio.dataset.topicId}`);
    } catch {
      /* file URLs may restrict history */
    }
  }

  return true;
};

// Native radio controls keep topics reachable when JavaScript is unavailable.
export const setupTopicNavigation = (guide) => {
  if (!guide) {
    return () => false;
  }

  const radios = [...guide.querySelectorAll(".topic-radio")];
  const slider = guide.querySelector(".topic-slider");
  const live = guide.querySelector(".topic-live");

  const select = (index, writeLink = false) =>
    selectTopic({ radios, slider, live }, index, writeLink);

  const activateTopic = (topicId, writeLink = false) =>
    select(
      radios.findIndex((radio) => radio.dataset.topicId === topicId),
      writeLink,
    );

  const fromHash = function fromHash() {
    let element;

    try {
      element = document.querySelector(
        `#${CSS.escape(decodeURIComponent(location.hash.slice(1)))}`,
      );
    } catch {
      return;
    }

    const panel = element?.closest(".topic-panel");

    if (panel) {
      activateTopic(panel.dataset.topicId);
    }
  };

  for (const [index, radio] of radios.entries()) {
    radio.addEventListener("change", () => select(index, true));
  }

  slider.hidden = false;
  slider.addEventListener("input", () => select(Number(slider.value) - 1, true));
  wireTopicArrows(guide);
  window.addEventListener("hashchange", fromHash);
  fromHash();
  select(
    Math.max(
      0,
      radios.findIndex((radio) => radio.checked),
    ),
  );

  return activateTopic;
};
