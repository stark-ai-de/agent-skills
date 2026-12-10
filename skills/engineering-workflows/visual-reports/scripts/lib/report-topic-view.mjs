import { esc as escape } from "./report-html-primitives.mjs";

const topicNavigation = function topicNavigation(topics) {
  const inputs = topics
    .map(
      (topic, i) =>
        `<input class="topic-radio" type="radio" name="report-topic" id="topic-select-${topic.id}" data-topic-id="${topic.id}" data-topic-title="${escape(topic.title)}" aria-label="${escape(topic.title)} · ${i + 1} von ${topics.length}" aria-controls="topic-page-${topic.id}"${i === 0 ? " checked" : ""}>`,
    )
    .join("");

  const sidebar = topics.length > 5;
  const tabs = `<nav class="topic-tabs"${sidebar ? ' data-sidebar="true"' : ""} aria-label="Thema auswählen" style="--topic-count:${topics.length}">${topics.map((topic, i) => `<label for="topic-select-${topic.id}"><span>${escape(topic.shortTitle ?? topic.title)}</span><small class="topic-position">${i + 1} / ${topics.length}</small></label>`).join("")}</nav>`;

  return { inputs, sidebar, tabs };
};

const topicControls = function topicControls(topics) {
  const arrow = (i, delta) => {
    const target = i + delta;
    const symbol = delta < 0 ? "←" : "→";
    const direction = delta < 0 ? "Vorheriges" : "Nächstes";

    return target < 0 || target >= topics.length
      ? `<span class="topic-arrow" data-topic-step="${i}" aria-disabled="true" aria-label="${direction} Thema nicht verfügbar">${symbol}</span>`
      : `<label class="topic-arrow" data-topic-step="${i}" for="topic-select-${topics[target].id}" aria-label="${direction} Thema: ${escape(topics[target].title)}" title="${direction} Thema: ${escape(topics[target].title)}">${symbol}</label>`;
  };

  return `<div class="topic-controls"><div>${topics.map((_, i) => arrow(i, -1)).join("")}</div><input class="topic-slider" type="range" min="1" max="${topics.length}" step="1" value="1" aria-label="Report-Thema" aria-valuetext="1 von ${topics.length}: ${escape(topics[0].title)}" hidden><div>${topics.map((_, i) => arrow(i, 1)).join("")}</div><span class="topic-live" aria-live="polite"></span></div>`;
};

export const topicView = function topicView(report, sectionHtml) {
  const topics =
    report.topics ?? report.sections.map((s) => ({ id: s.id, title: s.title, sectionIds: [s.id] }));

  const sections = new Map(
    report.sections.map((section, index) => [section.id, { section, index }]),
  );

  const { inputs, sidebar, tabs } = topicNavigation(topics);
  const visualKinds = new Set(["diagram", "chart", "figure", "graph"]);

  const panels = topics
    .map((topic, i) => {
      const content = topic.sectionIds.map((id) => sections.get(id));

      const parts = content.map(({ section, index }) =>
        sectionHtml(section, index, report, {
          topicHeading: true,
          omitHeading: topic.title === section.title,
        }),
      );

      const takeaway = `<p class="takeaway topic-takeaway">${escape(report.takeaway)}</p>`;

      if (i === 0) {
        parts.splice(visualKinds.has(content[0].section.kind) ? 1 : 0, 0, takeaway);
      }

      return `<div class="topic-panel" id="topic-page-${topic.id}" data-topic-id="${topic.id}"><h2 class="topic-heading">${escape(topic.title)}</h2>${parts.join("")}</div>`;
    })
    .join("");

  const controls = topicControls(topics);

  const selectors = topics
    .map(
      (topic, i) => `
#topic-select-${topic.id}:checked ~ main #topic-page-${topic.id} { display:block; }
#topic-select-${topic.id}:checked ~ .topic-tabs label[for="topic-select-${topic.id}"] { background:var(--topic-surface); color:var(--fg); border-color:var(--topic-border); border-bottom-color:var(--topic-surface); font-weight:700; }
#topic-select-${topic.id}:checked ~ .topic-tabs label[for="topic-select-${topic.id}"] .topic-position { display:block; }
#topic-select-${topic.id}:checked ~ .topic-tabs[data-sidebar="true"] label[for="topic-select-${topic.id}"] { border-bottom-color:var(--topic-border); border-right-color:var(--topic-surface); }
#topic-select-${topic.id}:focus-visible ~ .topic-tabs label[for="topic-select-${topic.id}"] { outline:2px solid var(--accent); outline-offset:-4px; }
#topic-select-${topic.id}:checked ~ .topic-controls [data-topic-step="${i}"] { display:flex; }`,
    )
    .join("\n");

  return {
    html: `<div class="topic-guide"${sidebar ? ' data-sidebar="true"' : ""}>${inputs}${tabs}<main id="content">${panels}</main>${controls}</div>`,
    selectors,
  };
};
