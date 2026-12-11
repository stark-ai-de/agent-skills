// SPDX-License-Identifier: Apache-2.0
export const wirePrototype = function wirePrototype(root, data) {
  const state = { current: data.initial };

  const update = () => {
    root.querySelector("[data-prototype-state]").textContent = state.current;

    for (const button of root.querySelectorAll("[data-transition]")) {
      button.disabled = data.transitions[Number(button.dataset.transition)].from !== state.current;
    }
  };

  for (const button of root.querySelectorAll("[data-transition]")) {
    button.addEventListener("click", () => {
      state.current = data.transitions[Number(button.dataset.transition)].to;
      update();
    });
  }

  root.querySelector("[data-reset-prototype]").addEventListener("click", () => {
    state.current = data.initial;
    update();
  });
  update();
};

const createMotionAnimation = (root, distance) =>
  root
    .querySelector(".motion-dot")
    .animate([{ transform: "translateX(0)" }, { transform: `translateX(${distance}px)` }], {
      duration: Number(root.querySelector("[data-duration]").value),
      easing: root.querySelector("[data-easing]").value,
      fill: "forwards",
    });

const toggleMotionPause = (animation, pause, status) => {
  if (animation.playState === "paused") {
    animation.play();
    pause.textContent = "Pause";
    status.textContent = "Animation läuft.";
  } else {
    animation.pause();
    pause.textContent = "Fortsetzen";
    status.textContent = "Animation pausiert.";
  }
};

export const wireMotion = (root, data) => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  const play = root.querySelector("[data-play]");
  const pause = root.querySelector("[data-pause]");

  const status = root.querySelector("[data-motion-status]");
  let animation;

  const reset = () => {
    animation?.cancel();
    animation = undefined;
    pause.disabled = true;
    pause.textContent = "Pause";
    root.querySelector(".motion-dot").style.transform = `translateX(${data.distance}px)`;
  };

  const respectPreference = () => {
    reset();
    play.disabled = reduced.matches;
    status.textContent = reduced.matches
      ? "Reduzierte Bewegung: statischer Endzustand; Animation deaktiviert."
      : "Animation startet nur auf Wunsch; kein Autoplay.";
  };

  respectPreference();
  reduced.addEventListener("change", respectPreference);
  play.addEventListener("click", () => {
    if (reduced.matches || !root.querySelector("[data-duration]").reportValidity()) {
      return;
    }

    reset();
    animation = createMotionAnimation(root, data.distance);
    pause.disabled = false;
    status.textContent = "Animation läuft; statische Erklärung bleibt verfügbar.";
    animation.onfinish = () => {
      pause.disabled = true;
      status.textContent = "Endzustand erreicht.";
    };
  });
  pause.addEventListener("click", () => {
    if (!animation || reduced.matches) {
      return;
    }

    toggleMotionPause(animation, pause, status);
  });
  root.querySelector("[data-stop]").addEventListener("click", respectPreference);
};

export const wireSlides = (root, initiallyPresenting) => {
  let presenting = initiallyPresenting;
  let index = 0;

  const slides = [...root.querySelectorAll(".slide")];
  root.tabIndex = 0;

  const update = () => {
    for (const [slideIndex, slide] of slides.entries()) {
      slide.hidden = presenting && slideIndex !== index;
    }

    root.classList.toggle("presenting", presenting);
    root.querySelector("[data-slide-count]").textContent = `${index + 1} / ${slides.length}`;
    const toggle = root.querySelector("[data-presentation]");
    toggle.setAttribute("aria-pressed", String(presenting));
    toggle.textContent = presenting ? "Leseansicht" : "Folienansicht";
    root.querySelector("[data-prev]").disabled = !presenting || index === 0;
    root.querySelector("[data-next]").disabled = !presenting || index === slides.length - 1;
  };

  const move = (delta) => {
    index = Math.max(0, Math.min(slides.length - 1, index + delta));
    update();
  };

  root.querySelector("[data-presentation]").addEventListener("click", () => {
    presenting = !presenting;
    update();
  });
  root.querySelector("[data-prev]").addEventListener("click", () => move(-1));
  root.querySelector("[data-next]").addEventListener("click", () => move(1));
  root.addEventListener("keydown", (event) => {
    if (!presenting || /INPUT|TEXTAREA|SELECT/u.test(event.target.tagName)) {
      return;
    }

    if (event.key === "Escape") {
      presenting = false;
      update();
    }

    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
    }
  });
  update();
};
