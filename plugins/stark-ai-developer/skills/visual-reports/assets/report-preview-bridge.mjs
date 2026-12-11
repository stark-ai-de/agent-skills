// SPDX-License-Identifier: Apache-2.0
// Preview bridge retained for the managed reader. A newer revision cannot
// replace local edits until the host explicitly discards them.

const restoreTopic = (saved, guide, activateTopic, byId) => {
  const anchor = saved.anchor ? byId(saved.anchor) : null;

  if (guide && !(saved.topic && activateTopic(saved.topic))) {
    const panel = anchor?.closest(".topic-panel");

    if (panel) {
      activateTopic(panel.dataset.topicId);
    }
  }
};

export const buildPreviewBridge = (state, guide, activateTopic, { all, byId }) =>
  Object.freeze({
    isDirty: () => state.hasUnsavedDraft,
    discardDraft: () => {
      state.hasUnsavedDraft = false;
      state.hasInvalidInput = false;
    },
    exportDraft: () => byId("export-draft").click(),
    capture: () => {
      const anchor = all("main [data-section-index]").find(
        (section) => section.getClientRects().length && section.getBoundingClientRect().bottom > 0,
      );

      return {
        scroll: scrollY,
        anchor: anchor?.id,
        topic: guide?.querySelector(".topic-radio:checked")?.dataset.topicId,
        offset: anchor?.getBoundingClientRect().top,
        open: all("details")
          .map((details, index) => (details.open ? details.id || `index-${index}` : null))
          .filter(Boolean),
      };
    },
    restore: (saved) => {
      restoreTopic(saved, guide, activateTopic, byId);

      for (const [index, details] of all("details").entries()) {
        details.open = (saved.open ?? []).includes(details.id || `index-${index}`);
      }

      requestAnimationFrame(() => {
        const scrollAnchor = saved.anchor ? byId(saved.anchor) : null;
        scrollTo(
          0,
          scrollAnchor
            ? scrollY + scrollAnchor.getBoundingClientRect().top - saved.offset
            : saved.scroll,
        );
      });
    },
  });
