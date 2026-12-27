/* ==========================================================================
 * MATLEEK MOTION UTILITIES
 * Shared compositor-safe animation helpers, top-layer dialog exit fallback,
 * reduced-motion guards, and section reveal observers.
 * ========================================================================== */
(() => {
  const reducedMql =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  function prefersReduced() {
    return Boolean(reducedMql && reducedMql.matches);
  }

  let cachedDisplaySupport;
  function canTransitionDisplay() {
    if (cachedDisplaySupport !== undefined) return cachedDisplaySupport;
    if (!window.CSS || typeof window.CSS.supports !== "function" || !document.body) {
      return false;
    }
    if (!window.CSS.supports("transition-behavior", "allow-discrete")) {
      cachedDisplaySupport = false;
      return false;
    }
    const probe = document.createElement("div");
    probe.style.cssText =
      "transition: display 1s allow-discrete !important; display: block; position: absolute; pointer-events: none;";
    document.body.appendChild(probe);
    window.getComputedStyle(probe).display;
    probe.style.display = "none";
    cachedDisplaySupport = window.getComputedStyle(probe).display === "block";
    probe.remove();
    return cachedDisplaySupport;
  }

  function supportsTopLayerExit() {
    return (
      Boolean(window.CSS && typeof window.CSS.supports === "function" && window.CSS.supports("overlay", "auto")) &&
      canTransitionDisplay()
    );
  }

  async function closeDialog(dialog) {
    if (!dialog || !dialog.open) return;
    if (!prefersReduced() && !supportsTopLayerExit()) {
      dialog.setAttribute("data-closing", "");
      const animations = typeof dialog.getAnimations === "function"
        ? dialog.getAnimations({ subtree: true })
        : [];
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => window.setTimeout(r, 420)),
        ]);
      }
      if (!dialog.hasAttribute("data-closing")) return;
      dialog.removeAttribute("data-closing");
    }
    if (dialog.open) dialog.close();
  }

  function wireDialog(dialog) {
    if (!dialog || dialog.dataset.motionWired) return;
    dialog.dataset.motionWired = "1";

    // Intercept Esc / light dismiss to animate cleanly when native overlay transition isn't supported
    dialog.addEventListener("cancel", (event) => {
      if (prefersReduced() || supportsTopLayerExit()) return;
      event.preventDefault();
      closeDialog(dialog);
    });

    // Intercept method="dialog" submit buttons for cross-browser animated exit
    const form = dialog.querySelector('form[method="dialog"]');
    if (form) {
      form.addEventListener("submit", (event) => {
        if (prefersReduced() || supportsTopLayerExit()) return;
        event.preventDefault();
        closeDialog(dialog);
      });
    }

    // Fallback backdrop outside-click light dismiss where closedby="any" isn't implemented
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let downOut = false;
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dialog.addEventListener("pointerdown", (e) => {
        downOut = isOutside(e);
      });
      dialog.addEventListener("pointerup", (e) => {
        if (downOut && isOutside(e)) closeDialog(dialog);
      });
    }
  }

  function animateReveal(el, { y = 10, duration = 320, delay = 0, scale = 1 } = {}) {
    if (!el || prefersReduced() || typeof el.animate !== "function") return;
    el.animate(
      [
        { opacity: 0, transform: `translate3d(0, ${y}px, 0) scale(${scale})` },
        { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
      ],
      {
        duration,
        delay,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      }
    );
  }

  function staggerChildren(container, selector, { y = 8, stepMs = 36, maxBudgetMs = 340, duration = 280 } = {}) {
    if (!container || prefersReduced()) return;
    const nodes = [...container.querySelectorAll(selector)];
    if (!nodes.length) return;
    const capStep = nodes.length > 1 ? Math.min(stepMs, Math.floor(maxBudgetMs / (nodes.length - 1))) : 0;
    nodes.forEach((node, idx) => {
      if (idx > 10) return;
      animateReveal(node, { y, duration, delay: idx * capStep });
    });
  }

  function animateProgress(progressEl, targetVal, { duration = 520 } = {}) {
    if (!progressEl) return;
    const goal = Math.max(0, Math.min(100, Number(targetVal) || 0));
    if (prefersReduced()) {
      progressEl.value = goal;
      return;
    }
    const startVal = Number(progressEl.value) || 0;
    if (startVal === goal) return;
    const startedAt = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      progressEl.value = Math.round(startVal + (goal - startVal) * eased);
      if (t < 1) window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  }

  function animateToast(toastEl, visible) {
    if (!toastEl) return;
    if (visible) {
      toastEl.hidden = false;
      if (!prefersReduced() && typeof toastEl.animate === "function") {
        toastEl.animate(
          [
            { opacity: 0, transform: "translate3d(-50%, 10px, 0)" },
            { opacity: 1, transform: "translate3d(-50%, 0, 0)" },
          ],
          { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
        );
      }
      return;
    }
    if (prefersReduced() || typeof toastEl.animate !== "function") {
      toastEl.hidden = true;
      return;
    }
    const anim = toastEl.animate(
      [
        { opacity: 1, transform: "translate3d(-50%, 0, 0)" },
        { opacity: 0, transform: "translate3d(-50%, 6px, 0)" },
      ],
      { duration: 150, easing: "cubic-bezier(0.32, 0, 0.67, 0)" }
    );
    anim.finished
      .then(() => {
        toastEl.hidden = true;
      })
      .catch(() => {
        toastEl.hidden = true;
      });
  }

  function transitionTheme(applyFn) {
    if (!prefersReduced() && typeof document.startViewTransition === "function") {
      document.startViewTransition(() => applyFn());
    } else {
      applyFn();
    }
  }

  function observeSectionHeaders(selector = ".menu-section") {
    const sections = document.querySelectorAll(selector);
    if (!sections.length) return;
    if (prefersReduced() || !("IntersectionObserver" in window)) {
      sections.forEach((sec) => sec.classList.add("is-inview"));
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-inview");
            obs.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.02 }
    );
    sections.forEach((sec) => obs.observe(sec));
  }

  function isFinePointer() {
    return (
      !prefersReduced() &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches
    );
  }

  function animateCounter(el, targetVal, { duration = 420, suffix = "", prefix = "" } = {}) {
    if (!el) return;
    const goal = Number(targetVal);
    if (!Number.isFinite(goal)) return;
    if (prefersReduced()) {
      el.textContent = `${prefix}${Math.round(goal)}${suffix}`;
      return;
    }
    const startVal = 0;
    const startedAt = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(startVal + (goal - startVal) * eased);
      el.textContent = `${prefix}${val}${suffix}`;
      if (t < 1) window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  }

  function wireMagnetic(selector, { strength = 0.18, maxPx = 7 } = {}) {
    if (!isFinePointer()) return;
    document.querySelectorAll(selector).forEach((el) => {
      if (el.dataset.magneticWired) return;
      el.dataset.magneticWired = "1";
      el.addEventListener("pointermove", (e) => {
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * maxPx * (strength / 0.18);
        const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * maxPx * (strength / 0.18);
        el.style.transform = `translate3d(${dx.toFixed(1)}px, ${(dy - 1).toFixed(1)}px, 0)`;
      });
      el.addEventListener("pointerleave", () => {
        el.style.transform = "";
      });
    });
  }

  function wireTiltCard(el, { maxDeg = 4.5 } = {}) {
    if (!el || !isFinePointer() || el.dataset.tiltWired) return;
    el.dataset.tiltWired = "1";
    el.addEventListener("pointermove", (e) => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const rx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ry = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      const rotY = (rx * maxDeg).toFixed(2);
      const rotX = (-ry * maxDeg).toFixed(2);
      el.style.setProperty("--mx", `${((rx + 1) * 50).toFixed(1)}%`);
      el.style.setProperty("--my", `${((ry + 1) * 50).toFixed(1)}%`);
      el.style.transform = `perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
    });
    el.addEventListener("pointerleave", () => {
      el.style.transform = "";
    });
  }

  function wireDesktopCursorHalo() {
    if (!isFinePointer() || document.querySelector(".matleek-cursor-halo")) return;
    const halo = document.createElement("div");
    halo.className = "matleek-cursor-halo";
    halo.setAttribute("aria-hidden", "true");
    document.body.appendChild(halo);

    let x = -100;
    let y = -100;
    let tx = -100;
    let ty = -100;
    let raf = 0;

    const render = () => {
      x += (tx - x) * 0.24;
      y += (ty - y) * 0.24;
      halo.style.setProperty("--cx", `${x.toFixed(1)}px`);
      halo.style.setProperty("--cy", `${y.toFixed(1)}px`);
      if (!halo.classList.contains("is-interactive")) {
        halo.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(1)`;
      } else {
        halo.style.transform = "";
      }
      if (Math.abs(tx - x) > 0.3 || Math.abs(ty - y) > 0.3) {
        raf = window.requestAnimationFrame(render);
      } else {
        raf = 0;
      }
    };

    window.addEventListener("pointermove", (e) => {
      tx = e.clientX;
      ty = e.clientY;
      const target = e.target;
      const hideOnCanvasOrInput = Boolean(target?.closest?.("canvas, input, textarea, select"));
      halo.classList.toggle("is-visible", !hideOnCanvasOrInput);
      const isInteractive = Boolean(target?.closest?.("a, button, .dish-card, .sig-card, .reward-card"));
      halo.classList.toggle("is-interactive", isInteractive);
      if (!raf) raf = window.requestAnimationFrame(render);
    }, { passive: true });

    document.addEventListener("pointerleave", () => {
      halo.classList.remove("is-visible");
    });
  }

  function observeReveals(selector = "[data-reveal]") {
    const nodes = [...document.querySelectorAll(selector)];
    if (!nodes.length) return;
    if (prefersReduced() || !("IntersectionObserver" in window)) {
      nodes.forEach((n) => n.classList.add("is-revealed"));
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const delay = entry.target.getAttribute("data-reveal-delay");
            if (delay) {
              entry.target.style.setProperty("--reveal-delay", `${delay}ms`);
            }
            entry.target.classList.add("is-revealed");
            obs.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -5% 0px", threshold: 0.02 }
    );
    nodes.forEach((n) => obs.observe(n));
  }

  function wireSmoothScroll() {
    if (document.documentElement.dataset.smoothScrollWired) return;
    document.documentElement.dataset.smoothScrollWired = "1";
    document.addEventListener("click", (e) => {
      const link = e.target?.closest?.('a[href^="#"]');
      if (!link) return;
      const hash = link.getAttribute("href");
      if (!hash || hash === "#") return;
      const target = document.getElementById(hash.slice(1));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({
        behavior: prefersReduced() ? "auto" : "smooth",
        block: "start",
      });
    });
  }

  function wireTouchFeedback() {
    if (prefersReduced() || document.documentElement.dataset.touchFeedbackWired) return;
    document.documentElement.dataset.touchFeedbackWired = "1";

    const selector =
      ".btn-solid, .btn-soft, .btn-earth, .booking-cta, .clean-row, .vip-whisper, .why-pillar, .why-photo-card, .seg-pill, .quiet-btn, .footer-social a";
    const timers = new WeakMap();

    document.addEventListener("pointerdown", (e) => {
      const el = e.target?.closest?.(selector);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width && rect.height) {
        const x = (((e.clientX - rect.left) / rect.width) * 100).toFixed(1);
        const y = (((e.clientY - rect.top) / rect.height) * 100).toFixed(1);
        el.style.setProperty("--tap-x", `${x}%`);
        el.style.setProperty("--tap-y", `${y}%`);
      }
      const prev = timers.get(el);
      if (prev) clearTimeout(prev);
      el.classList.remove("is-pressed");
      void el.offsetWidth;
      el.classList.add("is-pressed");
      timers.set(
        el,
        window.setTimeout(() => {
          el.classList.remove("is-pressed");
        }, 420)
      );
    }, { passive: true });
  }

  function wireScrollSpotlight() {
    if (prefersReduced() || isFinePointer() || document.documentElement.dataset.scrollSpotlightWired) return;
    document.documentElement.dataset.scrollSpotlightWired = "1";

    const sheet = document.querySelector(".sanctuary-sheet");
    const cards = [...document.querySelectorAll(".why-pillar, .why-photo-card")];
    let raf = 0;

    const update = () => {
      raf = 0;
      const vh = window.innerHeight || 800;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll));

      if (sheet) {
        const mx = (50 + Math.sin(progress * Math.PI * 2) * 22).toFixed(1);
        const my = (12 + progress * 72).toFixed(1);
        sheet.style.setProperty("--sheet-mx", `${mx}%`);
        sheet.style.setProperty("--sheet-my", `${my}%`);
      }

      if (cards.length) {
        const centerY = vh * 0.52;
        cards.forEach((card) => {
          const r = card.getBoundingClientRect();
          const cardCenter = r.top + r.height / 2;
          const dist = Math.abs(cardCenter - centerY);
          card.classList.toggle("is-scroll-focused", r.bottom > 40 && r.top < vh - 40 && dist < vh * 0.28);
        });
      }
    };

    const scheduleUpdate = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    update();
  }

  window.MatleekMotion = {
    prefersReduced,
    isFinePointer,
    wireDialog,
    closeDialog,
    animateReveal,
    staggerChildren,
    animateProgress,
    animateCounter,
    animateToast,
    transitionTheme,
    observeSectionHeaders,
    observeReveals,
    wireSmoothScroll,
    wireMagnetic,
    wireTiltCard,
    wireDesktopCursorHalo,
    wireTouchFeedback,
    wireScrollSpotlight,
  };
})();
