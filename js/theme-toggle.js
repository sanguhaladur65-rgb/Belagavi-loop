(() => {
  const STORAGE_KEY = "site-theme";
  const RESTING_CORD_PX = 28;
  const DAMPING_START_PX = 40;
  const DAMPING_FACTOR = 0.35;
  const MAX_STRETCH_PX = 95;
  const TRIGGER_THRESHOLD_PX = 55;
  const TAP_SLOP_PX = 5;
  const TAP_DIP_PX = 35;

  function getSystemTheme() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function getSavedTheme() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === "light" || saved === "dark" ? saved : null;
    } catch {
      return null;
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }

  function applyTheme(theme, persist = false) {
    const resolved = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);

    const pill = document.getElementById("themePill");
    if (pill) {
      pill.setAttribute("aria-checked", String(resolved === "dark"));
    }

    if (persist) {
      saveTheme(resolved);
    }
    return resolved;
  }

  function initThemePullSwitch() {
    const container = document.getElementById("themePullSwitch");
    const cord = document.getElementById("themeCord");
    const pill = document.getElementById("themePill");

    if (!container || !cord || !pill) return null;

    // Sync initial aria-checked with zero-flash head script result
    const current = document.documentElement.getAttribute("data-theme") || getSavedTheme() || getSystemTheme();
    applyTheme(current, false);

    let isDragging = false;
    let activePointerId = null;
    let startY = 0;
    let latestDeltaY = 0;
    let ignoreNextClick = false;
    let dipTimerId = null;

    function setCordHeight(stretchPx) {
      cord.style.height = `${RESTING_CORD_PX + stretchPx}px`;
    }

    function computeEffectivePull(deltaY) {
      if (deltaY <= 0) return 0;
      const damped =
        deltaY <= DAMPING_START_PX
          ? deltaY
          : DAMPING_START_PX + (deltaY - DAMPING_START_PX) * DAMPING_FACTOR;
      return Math.min(MAX_STRETCH_PX, damped);
    }

    function toggleTheme() {
      const active = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      const next = active === "dark" ? "light" : "dark";
      applyTheme(next, true);
    }

    function triggerTapDip() {
      if (dipTimerId !== null) {
        clearTimeout(dipTimerId);
        dipTimerId = null;
      }
      container.classList.remove("is-dragging", "is-threshold-crossed");
      setCordHeight(TAP_DIP_PX);
      toggleTheme();

      dipTimerId = setTimeout(() => {
        setCordHeight(0);
        dipTimerId = null;
      }, 130);
    }

    function resetDragVisuals() {
      isDragging = false;
      activePointerId = null;
      latestDeltaY = 0;
      container.classList.remove("is-dragging", "is-threshold-crossed");
      setCordHeight(0);
    }

    function onPointerDown(e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
      if (dipTimerId !== null) {
        clearTimeout(dipTimerId);
        dipTimerId = null;
      }

      isDragging = true;
      activePointerId = e.pointerId;
      startY = e.clientY;
      latestDeltaY = 0;

      container.classList.add("is-dragging");
      container.classList.remove("is-threshold-crossed");
      setCordHeight(0);

      try {
        pill.setPointerCapture(e.pointerId);
      } catch {
        // Fallback if synthetic event lacks active pointerId
      }
    }

    function onPointerMove(e) {
      if (!isDragging || e.pointerId !== activePointerId) return;

      const deltaY = Math.max(0, e.clientY - startY);
      latestDeltaY = deltaY;

      const effectivePull = computeEffectivePull(deltaY);
      setCordHeight(effectivePull);

      container.classList.toggle("is-threshold-crossed", deltaY >= TRIGGER_THRESHOLD_PX);
    }

    function finishDrag(e, wasCancelled = false) {
      if (!isDragging || e.pointerId !== activePointerId) return;

      try {
        if (pill.hasPointerCapture && pill.hasPointerCapture(e.pointerId)) {
          pill.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if capture already released
      }

      const finalDeltaY = wasCancelled ? 0 : Math.max(latestDeltaY, Math.max(0, e.clientY - startY));
      resetDragVisuals();

      if (wasCancelled) return;

      // Suppress the trailing synthetic click event on pointer devices
      ignoreNextClick = true;
      setTimeout(() => {
        ignoreNextClick = false;
      }, 0);

      if (finalDeltaY < TAP_SLOP_PX) {
        triggerTapDip();
      } else if (finalDeltaY >= TRIGGER_THRESHOLD_PX) {
        toggleTheme();
      }
    }

    function onPointerUp(e) {
      finishDrag(e, false);
    }

    function onPointerCancel(e) {
      finishDrag(e, true);
    }

    function onClick(e) {
      if (ignoreNextClick) {
        ignoreNextClick = false;
        return;
      }
      // Keyboard activation (Enter / Space) or assistive click
      e.preventDefault();
      triggerTapDip();
    }

    function onKeyDown(e) {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        triggerTapDip();
      }
    }

    const mediaQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    function onSystemThemeChange(e) {
      if (!getSavedTheme()) {
        applyTheme(e.matches ? "dark" : "light", false);
      }
    }

    function onStorageThemeChange(e) {
      if (e.key === STORAGE_KEY && (e.newValue === "light" || e.newValue === "dark")) {
        applyTheme(e.newValue, false);
      }
    }

    pill.addEventListener("pointerdown", onPointerDown);
    pill.addEventListener("pointermove", onPointerMove);
    pill.addEventListener("pointerup", onPointerUp);
    pill.addEventListener("pointercancel", onPointerCancel);
    pill.addEventListener("click", onClick);
    pill.addEventListener("keydown", onKeyDown);
    window.addEventListener("storage", onStorageThemeChange);

    if (mediaQuery && mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", onSystemThemeChange);
    }

    return {
      destroy() {
        if (dipTimerId !== null) clearTimeout(dipTimerId);
        pill.removeEventListener("pointerdown", onPointerDown);
        pill.removeEventListener("pointermove", onPointerMove);
        pill.removeEventListener("pointerup", onPointerUp);
        pill.removeEventListener("pointercancel", onPointerCancel);
        pill.removeEventListener("click", onClick);
        pill.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("storage", onStorageThemeChange);
        if (mediaQuery && mediaQuery.removeEventListener) {
          mediaQuery.removeEventListener("change", onSystemThemeChange);
        }
      },
      toggle: triggerTapDip
    };
  }

  window.ThemePullSwitch = initThemePullSwitch();
})();
