import { esc as escape } from "./report-html-primitives.mjs";
import { renderExtra } from "./report-html-extra.mjs";
import { table, comparison, graph } from "./report-html-data.mjs";

export const caveats = (items) =>
  items.map((s) => `<p class="caveat"><strong>Hinweis:</strong> ${escape(s)}</p>`).join("");

const notes = (items) => items.map((s) => `<p>${escape(s)}</p>`).join("");

const timeline = function timeline(d, date) {
  const start = Math.min(...d.tasks.map((t) => date(t.start)));
  const end = Math.max(...d.tasks.map((t) => date(t.end)));
  const span = end - start || 86_400_000;

  return (
    d.tasks
      .map(
        (t) =>
          `<div class="timeline-row"><div>${escape(t.label)}<small> · ${escape(t.owner)} · ${escape(t.start)} → ${escape(t.end)} · ${t.progress === null ? "Fortschritt unbekannt" : `${t.progress}%`}${date(t.start) === date(t.end) ? " · Meilenstein" : ""}</small></div><div class="timeline-track" aria-hidden="true"><span class="timeline-bar" style="left:${((date(t.start) - start) / span) * 100}%;width:${((date(t.end) - date(t.start)) / span) * 100}%;min-width:2px"></span></div></div>`,
      )
      .join("") +
    d.dependencies.map((e) => `<p>Abhängigkeit: ${escape(e.from)} → ${escape(e.to)}</p>`).join("")
  );
};

const blockRenderers = new Map([
  ["text", (d) => notes(d.paragraphs)],
  ["table", (d) => table(d)],
  ["comparison", (d, { sources }) => comparison(d, sources)],
  [
    "code",
    (d) =>
      `<div class="grid">${d.blocks.map((b) => `<div><h3>${escape(b.label)}</h3><pre class="code"><code>${escape(b.code)}</code></pre>${notes(b.notes)}</div>`).join("")}</div>`,
  ],
  [
    "diff",
    (d) =>
      `<div class="grid"><div><h3>Vorher / entfernt</h3><pre class="code diff-del">${escape(d.before)}</pre></div><div><h3>Nachher / ergänzt</h3><pre class="code diff-add">${escape(d.after)}</pre></div></div>${notes(d.notes)}`,
  ],
  ["graph", (d, { section: s }) => graph(d, s.id)],
  ["timeline", (d, { date }) => timeline(d, date)],
  [
    "steps",
    (d) =>
      d.items
        .map(
          (v, i) =>
            `<div class="step"><h3>${i + 1}. ${escape(v.label)}</h3><p>${escape(v.action)}</p><p><strong>Erfolg:</strong> ${escape(v.success)}</p><p><strong>Fehlerbehandlung:</strong> ${escape(v.recovery)}</p></div>`,
        )
        .join(""),
  ],
  [
    "metrics",
    (d) =>
      d.items
        .map(
          (m) =>
            `<div class="metric"><span>${escape(m.label)}</span><strong>${m.value === null ? "Unbekannt" : m.value} ${escape(m.unit)}</strong><small>${escape(m.state)} · ${escape(m.context)}</small></div>`,
        )
        .join(""),
  ],
  [
    "figure",
    (d) =>
      `<figure><img src="${escape(d.src)}" alt="${escape(d.alt)}"><figcaption>${escape(d.caption)}</figcaption></figure>`,
  ],
  [
    "variants",
    (d) =>
      `<div class="grid">${d.items.map((v) => `<div class="tone-${v.tone}"><h3><span class="swatch" aria-hidden="true"></span>${escape(v.label)}</h3><p>${escape(v.text)}</p><p>Status: ${escape(v.status)}</p><div class="metric"><span>Fortschritt</span><span>${v.progress}%</span></div><div class="track" aria-hidden="true"><span class="bar" style="width:${v.progress}%"></span></div></div>`).join("")}</div>`,
  ],
  [
    "motion",
    (d) =>
      `<p>Bewegung: 0 → ${d.distance}px · ${d.duration}ms · ${escape(d.easing)}. Statischer Endzustand ohne JavaScript.</p><div class="motion-lane"><span class="motion-dot" style="transform:translateX(${d.distance}px)" aria-hidden="true"></span></div><div class="toolbar js-only"><label>Dauer <input data-duration type="number" min="100" max="5000" value="${d.duration}"> ms</label><label>Easing <select data-easing>${["linear", "ease", "ease-in", "ease-out", "ease-in-out"].map((v) => `<option${v === d.easing ? " selected" : ""}>${v}</option>`).join("")}</select></label><button data-play>Abspielen</button><button data-pause disabled>Pause</button><button data-stop>Zurücksetzen</button><output data-motion-status></output></div>`,
  ],
  [
    "prototype",
    (d) =>
      `<p>Simulation, keine externe Aktion. Zustand: <strong data-prototype-state aria-live="polite">${escape(d.initial)}</strong></p><p>Zustände: ${d.states.map(escape).join(" → ")}</p>${d.transitions.map((t) => `<p>${escape(t.from)} → ${escape(t.to)}: ${escape(t.label)}</p>`).join("")}<div class="toolbar js-only">${d.transitions.map((t, i) => `<button data-transition="${i}">${escape(t.label)}</button>`).join("")}<button data-reset-prototype>Zurücksetzen</button></div>`,
  ],
  [
    "slides",
    (d, { section: s }) =>
      `<div class="toolbar js-only"><button data-presentation aria-pressed="false">Präsentationsmodus</button><button data-prev>Zurück</button><button data-next>Weiter</button><output data-slide-count aria-live="polite"></output></div>${d.slides.map((v) => `<article class="slide" id="slide-${s.id}-${v.id}"><h3>${escape(v.title)}</h3><p>${escape(v.text)}</p>${caveats(v.caveats)}</article>`).join("")}`,
  ],
  [
    "board",
    (d) =>
      `<p>Lokaler Entwurf: Änderungen werden nicht an einen Dienst übertragen.</p><div class="board-columns">${d.columns.map((column) => `<div class="board-column" data-column="${escape(column)}"><h3>${escape(column)}</h3>${d.cards.map((card, i) => (card.column === column ? `<article class="ticket" data-card-index="${i}"><h3>${escape(card.label)}</h3><p>${escape(card.description)}</p><small>${escape(card.priority)} · <span data-card-status>${escape(card.column)}</span></small><label class="js-only">Verschieben <select aria-label="${escape(card.label)} verschieben">${d.columns.map((c) => `<option${c === column ? " selected" : ""}>${escape(c)}</option>`).join("")}</select></label></article>` : "")).join("")}</div>`).join("")}</div>`,
  ],
  [
    "flags",
    (d) =>
      `<p>Nur lokale Simulation; kein Zugriff auf produktive Feature Flags.</p>${d.flags.map((f, i) => `<div class="step" data-flag-index="${i}"><h3>${escape(f.label)}</h3><p>${escape(f.scope)} · <span data-flag-status>${f.enabled ? "An" : "Aus"}</span> · <span data-rollout-value>${f.rollout}%</span></p><label class="js-only"><input type="checkbox" data-enabled${f.enabled ? " checked" : ""}>Lokal aktivieren</label><label class="js-only">Rollout <input data-rollout type="range" min="0" max="100" value="${f.rollout}"></label></div>`).join("")}`,
  ],
  [
    "prompt",
    (d, { json }) =>
      `<p>Lokale Prompt-Vorschau. Kein Modellaufruf, keine erzeugte Modellantwort.</p><div class="grid"><div><label class="editor-label">System<textarea data-prompt-field="system">${escape(d.system)}</textarea></label><label class="editor-label">User<textarea data-prompt-field="user">${escape(d.user)}</textarea></label><label>Temperatur <input data-prompt-field="temperature" type="number" min="0" max="2" step="0.1" required value="${d.temperature}"></label><label>Tokenlimit <input data-prompt-field="maxTokens" type="number" min="1" max="100000" required value="${d.maxTokens}"></label></div><pre data-prompt-preview aria-label="Lokaler Prompt-Entwurf">${escape(json(d))}</pre></div>`,
  ],
  [
    "fileTree",
    (d) =>
      `<pre class="file-tree" tabindex="0">${d.entries
        .map((e) => `[${e.status}] ${e.path}${e.from ? ` ← ${e.from}` : ""} — ${e.role}`)
        .map(escape)
        .join("\n")}</pre>`,
  ],
]);

export const renderBlock = function renderBlock(section, sources, { date, json }) {
  const renderer = blockRenderers.get(section.kind);

  return renderer
    ? renderer(section.data, { section, sources, date, json })
    : renderExtra(section, sources);
};
