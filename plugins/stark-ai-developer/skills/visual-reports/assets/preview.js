// SPDX-License-Identifier: Apache-2.0
((byId, canCapture) => {
  const frame = byId("report");
  const select = byId("versions");

  let initialRequested = false;
  let latest = null;
  let loaded = null;
  let pendingView = null;
  let requested = null;

  const view = () => frame.contentWindow?.visualReportView;

  const announce = (text) => {
    byId("notice").textContent = text;
  };

  const draftProtected = () => view()?.isDirty() && !byId("discard").checked;

  const loadRevision = (revision) => {
    pendingView ??= view()?.capture() ?? null;

    if (byId("discard").checked) {
      view()?.discardDraft();
    }

    requested = revision;
    byId("discard").checked = false;
    frame.src = `/revision/${revision}/report.html`;
    select.value = revision;
    announce("Revision wird geladen …");
  };

  const apply = function apply(revision) {
    if (!revision || revision === loaded) {
      return;
    }

    if (requested) {
      announce("Eine Revision wird noch geladen. Bitte warten, bevor Sie erneut übernehmen.");

      return;
    }

    if (draftProtected()) {
      announce(
        "Ungesicherter Entwurf geschützt. Erst exportieren oder ausdrücklich Verwerfen wählen.",
      );

      return;
    }

    loadRevision(revision);
  };

  frame.addEventListener("load", () => {
    if (!requested) {
      return;
    }

    const revision = requested;

    if (
      new URL(frame.contentWindow.location.href).pathname !== `/revision/${revision}/report.html`
    ) {
      return;
    }

    const reportView = view();

    if (!canCapture(reportView)) {
      requested = null;
      announce(
        "Revision konnte nicht geladen werden. Wählen Sie Übernehmen, um es erneut zu versuchen.",
      );

      return;
    }

    loaded = revision;
    requested = null;
    select.value = revision;

    for (const ext of ["html", "md", "json"]) {
      byId(ext).href = `/revision/${revision}/report.${ext}`;
    }

    if (pendingView) {
      reportView.restore(pendingView);
    }

    pendingView = null;
    announce(
      revision === latest
        ? "Aktueller Stand übernommen."
        : "Historischer Stand geöffnet. Ein neuerer Stand ist verfügbar.",
    );
  });
  byId("apply").addEventListener("click", () => apply(select.value));
  byId("draft").addEventListener("click", () => view()?.exportDraft());
  window.addEventListener("beforeunload", (e) => {
    if (view()?.isDirty()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  const applyPollUpdate = (previous) => {
    if (!loaded && !initialRequested && !requested) {
      initialRequested = true;
      apply(latest);
    } else if (loaded && previous !== latest && loaded !== latest) {
      select.value = latest;
      announce(
        "Neuer Stand verfügbar. Mit Übernehmen wechseln; der angezeigte Report bleibt erhalten.",
      );
    }
  };

  const poll = async function poll() {
    try {
      const response = await fetch("/current", { cache: "no-store" });

      if (!response.ok) {
        throw new Error("Unavailable");
      }

      const data = await response.json();
      const previous = latest;
      latest = data.revision;
      const selected = select.value;
      select.replaceChildren(
        ...data.history.map((revision, i) => {
          const option = document.createElement("option");
          option.value = revision.revision;
          option.textContent = `${revision.createdAt}${i === 0 ? " · aktuell" : ""}`;

          return option;
        }),
      );
      select.value = selected || latest;

      applyPollUpdate(previous);
    } catch {
      announce("Vorschau-Verbindung unterbrochen. Der geöffnete Report bleibt lesbar.");
    }

    setTimeout(poll, 1500);
  };

  poll();
})(
  (id) => document.querySelector(`#${id}`),
  (reportView) => {
    try {
      Function.prototype.toString.call(reportView?.capture);

      return true;
    } catch {
      return false;
    }
  },
);
