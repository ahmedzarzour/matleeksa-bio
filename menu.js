(() => {
  const cfg = window.MATLEEK_CONFIG;
  const menuCategories = Array.isArray(window.MATLEEK_MENU) ? window.MATLEEK_MENU : [];
  const LOGO_FALLBACK = "../assets/matleek-logo.png";

  const sectionsContainer = document.getElementById("menu-sections");
  const railList = document.getElementById("cat-rail-list");
  const sigTrack = document.getElementById("signatures-track");
  const summaryFactEl = document.getElementById("menu-summary-fact");
  const stickyNavShell = document.querySelector(".sticky-nav-shell");
  const stickyNavBar = document.getElementById("sticky-nav-bar");
  const backToTopBtn = document.getElementById("back-to-top-btn");

  const themeToggleBtn = document.getElementById("theme-toggle-btn");
  const themeIconEl = document.getElementById("theme-icon");
  const themeLabelEl = document.getElementById("theme-label");
  const metaThemeColor = document.getElementById("meta-theme-color");
  const langToggleBtn = document.getElementById("lang-toggle-btn");
  const langLabelEl = document.getElementById("lang-label");
  const LANG_STORAGE_KEY = "matleek_menu_lang";

  const allCatsBtn = document.getElementById("all-cats-btn");
  const catsDialog = document.getElementById("cats-dialog");
  const catsDialogGrid = document.getElementById("cats-dialog-grid");

  const dishDialog = document.getElementById("dish-dialog");
  const dialogImgEl = document.getElementById("dish-dialog-img");
  const dialogMediaWrap = dishDialog ? dishDialog.querySelector(".dish-modal-media") : null;
  const dialogCatEl = document.getElementById("dish-dialog-category");
  const dialogTitleEl = document.getElementById("dish-dialog-title");
  const dialogBadgesEl = document.getElementById("dish-dialog-badges");
  const dialogNoteEl = document.getElementById("dish-dialog-note");
  const dialogPriceEl = document.getElementById("dish-dialog-price");
  const dialogCalBoxEl = document.getElementById("dish-dialog-cal-box");
  const dialogCalEl = document.getElementById("dish-dialog-cal");
  const dialogWaEl = document.getElementById("dish-dialog-wa");
  const dishPrevBtn = document.getElementById("dish-prev-btn");
  const dishNextBtn = document.getElementById("dish-next-btn");
  const dishNavPos = document.getElementById("dish-nav-pos");

  const searchInput = document.getElementById("menu-search-input");
  const searchClearBtn = document.getElementById("menu-search-clear");
  const filterPillsWrap = document.getElementById("menu-filter-pills");
  const filterStatusEl = document.getElementById("menu-filter-status");
  const signaturesShowcase = document.getElementById("signatures-showcase");
  const emptyStateEl = document.getElementById("menu-empty-state");
  const resetFilterBtn = document.getElementById("menu-reset-filter-btn");
  const sigPrevBtn = document.getElementById("sig-prev-btn");
  const sigNextBtn = document.getElementById("sig-next-btn");

  let activeCategoryId = "";
  let currentFilter = "all";
  let currentQuery = "";
  let currentLang = document.documentElement.lang === "en" ? "en" : "ar";
  let activeModalCategory = null;
  let activeModalIdx = 0;
  let scrollSpyLockedUntil = 0;
  let pillSyncTimer = 0;
  const prefersReducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const isEn = () => currentLang === "en";
  const tCatTitle = (cat) => (isEn() && cat?.titleEn ? cat.titleEn : cat?.title || "");
  const tCatSub = (cat) => (isEn() && cat?.subtitleEn ? cat.subtitleEn : cat?.subtitle || "");
  const tItemName = (item) => (isEn() && item?.nameEn ? item.nameEn : item?.name || "");
  const tItemNote = (item) => (isEn() && item?.noteEn ? item.noteEn : item?.note || "");
  const tSubgroup = (item) => (isEn() && item?.subgroupEn ? item.subgroupEn : item?.subgroup || "");
  const formatPrice = (price) => (isEn() ? `${price} SAR` : `${price} ر.س`);

  const formatCalories = (cal) => {
    if (cal === undefined || cal === null || cal === "") return "";
    return isEn() ? `${cal} kcal` : `${cal} سعرة`;
  };

  const formatItemCount = (count) => {
    if (isEn()) return `${count} ${count === 1 ? "item" : "items"}`;
    if (count === 2) return "صنفان";
    if (count >= 3 && count <= 10) return `${count} أصناف`;
    if (count >= 11 && count <= 99) return `${count} صنفاً`;
    return `${count} صنف`;
  };

  // 1. Theme Toggle (Light / Dark Mode)
  const applyTheme = (theme, persist = false) => {
    const resolved = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = resolved;
    if (metaThemeColor) {
      metaThemeColor.setAttribute("content", resolved === "dark" ? "#061813" : "#F6F2E9");
    }
    if (themeToggleBtn) {
      themeToggleBtn.setAttribute("aria-pressed", resolved === "dark" ? "true" : "false");
      themeToggleBtn.setAttribute(
        "aria-label",
        isEn() ? "Toggle light and dark theme" : "تبديل المظهر بين النهاري والليلي"
      );
    }
    if (themeIconEl) {
      themeIconEl.textContent = resolved === "dark" ? "☀" : "☾";
    }
    if (themeLabelEl) {
      themeLabelEl.textContent = isEn()
        ? resolved === "dark"
          ? "Light"
          : "Dark"
        : resolved === "dark"
          ? "النهاري"
          : "الليلي";
    }
    if (persist) {
      try {
        localStorage.setItem("matleek_menu_theme", resolved);
      } catch {
        // Ignore storage restrictions
      }
    }
  };

  applyTheme(document.documentElement.dataset.theme || "light", false);
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      if (window.MatleekMotion) {
        window.MatleekMotion.transitionTheme(() => applyTheme(next, true));
      } else {
        applyTheme(next, true);
      }
    });
  }

  const updateOpenStatusText = () => {
    try {
      const nowRiyadh = new Date(
        new Date().toLocaleString("en-US", { timeZone: "Asia/Riyadh" })
      );
      const hour = nowRiyadh.getHours();
      const isOpen = hour >= 12 || hour < 2;
      const statusText = document.getElementById("open-status-text");
      const dot = document.querySelector(".status-dot");
      if (statusText) {
        if (isEn()) {
          statusText.textContent = isOpen
            ? "Open now • Until 2:00 AM"
            : "Daily 12:00 PM – 2:00 AM";
        } else {
          statusText.textContent = isOpen
            ? "مفتوح الآن • حتى 2:00 فجراً"
            : "يومياً 12:00 ظهراً – 2:00 فجراً";
        }
      }
      if (dot) dot.style.backgroundColor = isOpen ? "#3a9668" : "#d7b46a";
    } catch {
      // Keep default text
    }
  };

  // 2. Apply Brand Config & Live Riyadh Status
  if (cfg) {
    const phoneDisplay = document.getElementById("phone-display-text");
    if (phoneDisplay) phoneDisplay.textContent = cfg.brand.phoneDisplay;

    const socialIg = document.getElementById("social-instagram");
    if (socialIg && cfg.links.instagramUrl) socialIg.href = cfg.links.instagramUrl;

    const socialPhone = document.getElementById("social-phone");
    if (socialPhone) socialPhone.href = `tel:+${cfg.brand.phoneIntl}`;

    const menuWaReserve = document.getElementById("menu-wa-reserve");
    if (menuWaReserve && cfg.links.whatsappUrl) menuWaReserve.href = cfg.links.whatsappUrl;

    updateOpenStatusText();
  }

  // 3. Toast & Copy Phone
  let toastTimer = null;
  const showToast = (msg) => {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    if (window.MatleekMotion) {
      window.MatleekMotion.animateToast(toast, true);
    } else {
      toast.hidden = false;
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (window.MatleekMotion) {
        window.MatleekMotion.animateToast(toast, false);
      } else {
        toast.hidden = true;
      }
    }, 2400);
  };

  const copyPhoneBtn = document.getElementById("copy-phone-btn");
  if (copyPhoneBtn && cfg) {
    copyPhoneBtn.addEventListener("click", async () => {
      const rawPhone = cfg.brand.phoneDisplay.replace(/\s+/g, "");
      try {
        await navigator.clipboard.writeText(rawPhone);
        showToast(
          isEn()
            ? "Phone number copied: " + cfg.brand.phoneDisplay
            : "تم نسخ رقم المطعم: " + cfg.brand.phoneDisplay
        );
      } catch {
        showToast(
          isEn()
            ? "Phone: " + cfg.brand.phoneDisplay
            : "رقم المطعم: " + cfg.brand.phoneDisplay
        );
      }
    });
  }

  // 4. Image Helper with Skeleton Shimmer & Brand Logo Fallback
  const attachSkeletonReveal = (wrap, img) => {
    const done = () => {
      wrap.classList.remove("is-loading");
      wrap.classList.add("is-loaded");
    };
    wrap.classList.add("is-loading");
    if (img.complete && img.naturalWidth > 0) {
      done();
    } else {
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    }
  };

  const createDishImage = (item, eager = false, sizePx = 94) => {
    const wrap = document.createElement("div");
    wrap.className = `dish-thumb-wrap${item.image ? "" : " is-fallback"}`;
    const dishName = tItemName(item);

    const img = document.createElement("img");
    img.src = item.image || LOGO_FALLBACK;
    img.alt = item.image ? dishName : (isEn() ? `Matleek logo — ${dishName}` : `شعار متليك — ${dishName}`);
    img.width = sizePx;
    img.height = sizePx;
    img.decoding = "async";
    if (eager) {
      img.fetchPriority = "high";
    } else {
      img.loading = "lazy";
    }

    img.addEventListener("error", () => {
      if (img.dataset.fallbackApplied) return;
      img.dataset.fallbackApplied = "1";
      img.src = LOGO_FALLBACK;
      wrap.classList.add("is-fallback");
    });

    attachSkeletonReveal(wrap, img);
    wrap.appendChild(img);
    return wrap;
  };

  // 5. Open View-Only Photo Dish Lightbox (with Prev/Next & Swipe Navigation)
  const renderDishModalContent = (category, item) => {
    const catTitle = tCatTitle(category);
    const itemName = tItemName(item);
    const itemNote = tItemNote(item);

    if (dialogCatEl) dialogCatEl.textContent = catTitle;
    if (dialogTitleEl) dialogTitleEl.textContent = itemName;

    if (dialogImgEl && dialogMediaWrap) {
      dialogImgEl.dataset.fallbackApplied = "";
      dialogMediaWrap.classList.toggle("is-fallback", !item.image);
      dialogImgEl.src = item.image || LOGO_FALLBACK;
      dialogImgEl.alt = itemName;
      dialogImgEl.onerror = () => {
        if (dialogImgEl.dataset.fallbackApplied) return;
        dialogImgEl.dataset.fallbackApplied = "1";
        dialogImgEl.src = LOGO_FALLBACK;
        dialogMediaWrap.classList.add("is-fallback");
      };
    }

    if (dialogBadgesEl) {
      dialogBadgesEl.textContent = "";
      if (item.signature) {
        const b = document.createElement("span");
        b.className = "dish-badge dish-badge-sig";
        b.textContent = isEn() ? "Chef's Pick" : "اختيار متليك";
        dialogBadgesEl.appendChild(b);
      }
      if (item.isKilo) {
        const k = document.createElement("span");
        k.className = "dish-badge dish-badge-kilo";
        k.textContent = isEn() ? "Family 1 KG" : "صنف عائلي بالكيلو";
        dialogBadgesEl.appendChild(k);
      }
    }

    if (dialogNoteEl) {
      dialogNoteEl.textContent =
        itemNote ||
        (isEn()
          ? "Prepared fresh daily at Matleek Restaurant in Al Rawdah, Riyadh."
          : "يُحضّر طازجاً يومياً في مطعم متليك بحي الروضة، الرياض.");
    }

    if (dialogPriceEl) {
      const priceSuffix = isEn() ? " SAR" : " ر.س";
      if (window.MatleekMotion && Number.isFinite(Number(item.price))) {
        window.MatleekMotion.animateCounter(dialogPriceEl, Number(item.price), { duration: 280, suffix: priceSuffix });
      } else {
        dialogPriceEl.textContent = formatPrice(item.price);
      }
    }

    if (dialogCalBoxEl && dialogCalEl) {
      if (item.calories !== undefined && item.calories !== null && item.calories !== "") {
        const calSuffix = isEn() ? " kcal" : " سعرة حرارية";
        if (window.MatleekMotion && Number.isFinite(Number(item.calories))) {
          window.MatleekMotion.animateCounter(dialogCalEl, Number(item.calories), { duration: 320, suffix: calSuffix });
        } else {
          dialogCalEl.textContent = `${item.calories}${calSuffix}`;
        }
        dialogCalBoxEl.hidden = false;
      } else {
        dialogCalEl.textContent = "";
        dialogCalBoxEl.hidden = true;
      }
    }

    if (dialogWaEl && cfg) {
      const msg = isEn()
        ? `Hello Matleek, I'd like to reserve a table to try (${itemName}) from the menu.`
        : `مرحباً متليك، أرغب بحجز طاولة لتجربة (${item.name}) من المنيو.`;
      dialogWaEl.href = `https://wa.me/${cfg.brand.phoneIntl}?text=${encodeURIComponent(msg)}`;
    }

    if (dishNavPos && activeModalCategory) {
      dishNavPos.textContent = `${activeModalIdx + 1} / ${activeModalCategory.items.length}`;
    }
    if (dishPrevBtn && activeModalCategory) {
      dishPrevBtn.disabled = activeModalIdx <= 0;
    }
    if (dishNextBtn && activeModalCategory) {
      dishNextBtn.disabled = activeModalIdx >= activeModalCategory.items.length - 1;
    }
  };

  const openDishDialog = (category, item) => {
    if (!dishDialog || typeof dishDialog.showModal !== "function") return;
    activeModalCategory = category;
    activeModalIdx = Math.max(0, category.items.indexOf(item));
    renderDishModalContent(category, item);
    dishDialog.showModal();
  };

  const stepDishModal = (delta) => {
    if (!activeModalCategory) return;
    const nextIdx = activeModalIdx + delta;
    if (nextIdx < 0 || nextIdx >= activeModalCategory.items.length) return;
    activeModalIdx = nextIdx;
    renderDishModalContent(activeModalCategory, activeModalCategory.items[activeModalIdx]);
    if (dialogMediaWrap && window.MatleekMotion) {
      window.MatleekMotion.animateReveal(dialogMediaWrap, { y: 0, duration: 220, scale: 0.985 });
    }
  };

  dishPrevBtn?.addEventListener("click", () => stepDishModal(-1));
  dishNextBtn?.addEventListener("click", () => stepDishModal(1));

  if (dialogMediaWrap) {
    let swipeX = 0;
    dialogMediaWrap.addEventListener("pointerdown", (e) => { swipeX = e.clientX; });
    dialogMediaWrap.addEventListener("pointerup", (e) => {
      const dx = e.clientX - swipeX;
      if (Math.abs(dx) > 45) stepDishModal(dx > 0 ? -1 : 1);
    });
  }

  dishDialog?.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") stepDishModal(1);
    if (e.key === "ArrowRight") stepDishModal(-1);
  });

  // 6. Active Pill Sync & Mobile-Safe Horizontal Rail Scroll (Never touches window.scrollY)
  const centerPillHorizontally = (pillEl, immediate = false) => {
    if (!railList || !pillEl) return;
    window.clearTimeout(pillSyncTimer);
    const delay = immediate ? 0 : 160;
    pillSyncTimer = window.setTimeout(() => {
      const railRect = railList.getBoundingClientRect();
      const pillRect = pillEl.getBoundingClientRect();
      if (!railRect.width || !pillRect.width) return;
      const delta =
        pillRect.left + pillRect.width / 2 - (railRect.left + railRect.width / 2);
      if (Math.abs(delta) < 6) return;
      railList.scrollTo({
        left: railList.scrollLeft + delta,
        behavior: prefersReducedMotion ? "auto" : "smooth"
      });
    }, delay);
  };

  const setActiveCategory = (catId, options = {}) => {
    const { centerPill = false, immediate = false } =
      typeof options === "boolean" ? { centerPill: options, immediate: false } : options;
    if (!railList || !catId) return;
    const changed = activeCategoryId !== catId;
    activeCategoryId = catId;
    const links = railList.querySelectorAll(".cat-pill");
    let activeLink = null;
    links.forEach((link) => {
      const match = link.dataset.catId === catId;
      if (match) {
        activeLink = link;
        if (link.getAttribute("aria-current") !== "true") {
          link.setAttribute("aria-current", "true");
        }
      } else if (link.hasAttribute("aria-current")) {
        link.removeAttribute("aria-current");
      }
    });
    if (centerPill && activeLink && (changed || immediate)) {
      centerPillHorizontally(activeLink, immediate);
    }
  };

  const jumpToCategory = (catId) => {
    const target = document.getElementById(`cat-${catId}`);
    if (!target) return;
    if (catsDialog && catsDialog.open) {
      if (window.MatleekMotion) {
        window.MatleekMotion.closeDialog(catsDialog);
      } else {
        catsDialog.close();
      }
    }
    const stickyH = stickyNavBar ? Math.ceil(stickyNavBar.getBoundingClientRect().height) : 58;
    const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - stickyH - 12);
    scrollSpyLockedUntil = Date.now() + 950;
    setActiveCategory(catId, { centerPill: true, immediate: true });
    window.scrollTo({
      top,
      behavior: (window.MatleekMotion?.prefersReduced?.() ?? prefersReducedMotion) ? "auto" : "smooth"
    });
  };

  // 7. Render Signature Showcase + Full 15 Categories with Real Photos
  const renderMenu = () => {
    const totalAll = menuCategories.reduce((sum, c) => sum + c.items.length, 0);
    if (summaryFactEl) {
      summaryFactEl.textContent = isEn()
        ? `${menuCategories.length} categories • ${formatItemCount(totalAll)}`
        : `${menuCategories.length} قسماً • ${formatItemCount(totalAll)}`;
    }

    // Populate Signature Culinary Gallery
    if (sigTrack) {
      sigTrack.textContent = "";
      menuCategories.forEach((cat) => {
        const catTitle = tCatTitle(cat);
        cat.items
          .filter((item) => item.signature)
          .forEach((item) => {
            const dishName = tItemName(item);
            const card = document.createElement("button");
            card.type = "button";
            card.className = "sig-card";
            const calLabel = formatCalories(item.calories);
            card.setAttribute(
              "aria-label",
              isEn()
                ? calLabel
                  ? `${dishName} — ${item.price} SAR, ${calLabel}`
                  : `${dishName} — ${item.price} SAR`
                : calLabel
                  ? `${dishName} — ${item.price} ريال سعودي، ${calLabel}`
                  : `${dishName} — ${item.price} ريال سعودي`
            );

            const media = document.createElement("div");
            media.className = "sig-media";
            const img = document.createElement("img");
            img.src = item.image || LOGO_FALLBACK;
            img.alt = dishName;
            img.width = 184;
            img.height = 184;
            img.loading = "eager";
            img.fetchPriority = "high";
            img.decoding = "async";
            media.appendChild(img);

            const tag = document.createElement("span");
            tag.className = "sig-tag";
            tag.textContent = catTitle;
            media.appendChild(tag);

            const body = document.createElement("div");
            body.className = "sig-body";

            const name = document.createElement("p");
            name.className = "sig-name";
            name.textContent = dishName;

            const metaRow = document.createElement("div");
            metaRow.className = "sig-meta-row";

            const price = document.createElement("span");
            price.className = "sig-price";
            price.textContent = formatPrice(item.price);
            metaRow.appendChild(price);

            if (calLabel) {
              const cal = document.createElement("span");
              cal.className = "cal-pill";
              cal.textContent = calLabel;
              metaRow.appendChild(cal);
            }

            body.appendChild(name);
            body.appendChild(metaRow);
            card.appendChild(media);
            card.appendChild(body);
            card.addEventListener("click", () => openDishDialog(cat, item));
            sigTrack.appendChild(card);
          });
      });
    }

    // Populate Sticky Rail + All-Categories Modal Grid
    if (railList) railList.textContent = "";
    if (catsDialogGrid) catsDialogGrid.textContent = "";
    if (sectionsContainer) sectionsContainer.textContent = "";

    let globalDishIdx = 0;

    menuCategories.forEach((cat, idx) => {
      const catTitle = tCatTitle(cat);
      const catSub = tCatSub(cat);

      // Sticky Rail Link
      if (railList) {
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.className = "cat-pill";
        link.href = `#cat-${cat.id}`;
        link.dataset.catId = cat.id;
        if (idx === 0) link.setAttribute("aria-current", "true");

        const t = document.createElement("span");
        t.textContent = catTitle;
        const c = document.createElement("span");
        c.className = "cat-pill-count";
        c.textContent = `(${cat.items.length})`;

        link.appendChild(t);
        link.appendChild(c);
        link.addEventListener("click", (e) => {
          e.preventDefault();
          jumpToCategory(cat.id);
        });
        li.appendChild(link);
        railList.appendChild(li);
      }

      // All Categories Quick Jump Modal Item
      if (catsDialogGrid) {
        const modalLink = document.createElement("a");
        modalLink.className = "cat-modal-item";
        modalLink.href = `#cat-${cat.id}`;

        const label = document.createElement("span");
        label.textContent = catTitle;
        const count = document.createElement("span");
        count.className = "cat-modal-count";
        count.textContent = `${cat.items.length}`;

        modalLink.appendChild(label);
        modalLink.appendChild(count);
        modalLink.addEventListener("click", (e) => {
          e.preventDefault();
          jumpToCategory(cat.id);
        });
        catsDialogGrid.appendChild(modalLink);
      }

      // Main Category Section
      if (sectionsContainer) {
        const section = document.createElement("section");
        section.className = "menu-section";
        section.id = `cat-${cat.id}`;
        section.dataset.catId = cat.id;
        section.setAttribute("aria-labelledby", `heading-${cat.id}`);

        const header = document.createElement("header");
        header.className = "section-header";

        const copyWrap = document.createElement("div");
        const h2 = document.createElement("h2");
        h2.id = `heading-${cat.id}`;
        h2.className = "section-title";
        h2.textContent = catTitle;
        copyWrap.appendChild(h2);

        if (catSub) {
          const sub = document.createElement("p");
          sub.className = "section-sub";
          sub.textContent = catSub;
          copyWrap.appendChild(sub);
        }

        const pill = document.createElement("span");
        pill.className = "section-count-pill";
        pill.textContent = formatItemCount(cat.items.length);

        header.appendChild(copyWrap);
        header.appendChild(pill);
        section.appendChild(header);

        const buildDishCard = (item) => {
          const eager = globalDishIdx < 6;
          globalDishIdx++;
          const dishName = tItemName(item);
          const dishNote = tItemNote(item);

          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `dish-card${item.signature ? " is-signature" : ""}`;
          const calLabel = formatCalories(item.calories);
          btn.setAttribute(
            "aria-label",
            isEn()
              ? calLabel
                ? `${dishName} — ${item.price} SAR, ${calLabel}, view photo and details`
                : `${dishName} — ${item.price} SAR, view photo and details`
              : calLabel
                ? `${dishName} — ${item.price} ريال سعودي، ${calLabel}، عرض الصورة والتفاصيل`
                : `${dishName} — ${item.price} ريال سعودي، عرض الصورة والتفاصيل`
          );

          btn.appendChild(createDishImage(item, eager, 94));

          const info = document.createElement("div");
          info.className = "dish-info";

          const titleWrap = document.createElement("div");
          titleWrap.className = "dish-title-wrap";

          const headerRow = document.createElement("div");
          headerRow.className = "dish-header-row";

          const name = document.createElement("h3");
          name.className = "dish-name";
          name.textContent = dishName;
          headerRow.appendChild(name);

          if (item.signature || item.isKilo) {
            const badges = document.createElement("div");
            badges.className = "dish-badges";
            if (item.signature) {
              const s = document.createElement("span");
              s.className = "dish-badge dish-badge-sig";
              s.textContent = isEn() ? "Chef's Pick" : "اختيار متليك";
              badges.appendChild(s);
            }
            if (item.isKilo) {
              const k = document.createElement("span");
              k.className = "dish-badge dish-badge-kilo";
              k.textContent = isEn() ? "1 KG" : "بالكيلو";
              badges.appendChild(k);
            }
            headerRow.appendChild(badges);
          }

          titleWrap.appendChild(headerRow);

          if (dishNote) {
            const note = document.createElement("p");
            note.className = "dish-note";
            note.textContent = dishNote;
            titleWrap.appendChild(note);
          }

          const footerRow = document.createElement("div");
          footerRow.className = "dish-footer-row";

          const priceGroup = document.createElement("div");
          priceGroup.className = "dish-price-group";

          const price = document.createElement("span");
          price.className = "dish-price";
          price.textContent = formatPrice(item.price);
          priceGroup.appendChild(price);

          const calText = formatCalories(item.calories);
          if (calText) {
            const cal = document.createElement("span");
            cal.className = "cal-pill";
            cal.textContent = calText;
            priceGroup.appendChild(cal);
          }

          const hint = document.createElement("span");
          hint.className = "dish-inspect-hint";
          hint.textContent = isEn() ? "Details" : "التفاصيل";

          footerRow.appendChild(priceGroup);
          footerRow.appendChild(hint);

          info.appendChild(titleWrap);
          info.appendChild(footerRow);

          btn.appendChild(info);
          btn.addEventListener("click", () => openDishDialog(cat, item));
          return btn;
        };

        const hasSubgroups = cat.items.some((item) => item.subgroup);
        if (hasSubgroups) {
          const grouped = new Map();
          cat.items.forEach((item) => {
            const key = tSubgroup(item) || (isEn() ? "Items" : "الأصناف");
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key).push(item);
          });
          grouped.forEach((groupItems, groupTitle) => {
            const subHeading = document.createElement("h3");
            subHeading.className = "subgroup-heading";
            subHeading.textContent = groupTitle;
            section.appendChild(subHeading);

            const grid = document.createElement("div");
            grid.className = "dish-grid";
            groupItems.forEach((item) => grid.appendChild(buildDishCard(item)));
            section.appendChild(grid);
          });
        } else {
          const grid = document.createElement("div");
          grid.className = "dish-grid";
          cat.items.forEach((item) => grid.appendChild(buildDishCard(item)));
          section.appendChild(grid);
        }

        sectionsContainer.appendChild(section);
      }
    });

    if (menuCategories.length > 0) {
      setActiveCategory(menuCategories[0].id, false);
    }
  };

  // 8. Wire All-Categories Modal Button & Top-Layer Dialog Transitions
  if (catsDialog && window.MatleekMotion) window.MatleekMotion.wireDialog(catsDialog);
  if (dishDialog && window.MatleekMotion) window.MatleekMotion.wireDialog(dishDialog);

  if (allCatsBtn && catsDialog && typeof catsDialog.showModal === "function") {
    allCatsBtn.addEventListener("click", () => catsDialog.showModal());
  }

  // 9. Clean Scroll Spy + Sticky State + Back to Top
  const updateStickyOffset = () => {
    if (!stickyNavBar) return;
    const h = Math.ceil(stickyNavBar.getBoundingClientRect().height) + 12;
    document.documentElement.style.setProperty("--sticky-offset", `${h}px`);
  };

  const applyStaticTranslations = () => {
    const en = isEn();
    const setText = (id, arText, enText) => {
      const el = document.getElementById(id);
      if (el) el.textContent = en ? enText : arText;
    };

    document.title = en
      ? "Menu | MATLEEK Restaurant"
      : "قائمة الطعام | مطعم متليـك — MATLEEK";

    const skipLink = document.querySelector(".skip-link");
    if (skipLink) skipLink.textContent = en ? "Skip to menu" : "تخطّي إلى قائمة الطعام";

    setText("header-back-label", "الرئيسية والحجز", "Home & Booking");
    setText("menu-heading", "قائمة متليـك", "MATLEEK Menu");

    const heroLead = document.getElementById("menu-hero-lead");
    if (heroLead && summaryFactEl) {
      heroLead.textContent = "";
      heroLead.appendChild(
        document.createTextNode(
          en
            ? "Authentic Levantine dishes prepared fresh daily — "
            : "تشكيلة شاميّة أصيلة محضّرة يومياً — "
        )
      );
      heroLead.appendChild(summaryFactEl);
      heroLead.appendChild(
        document.createTextNode(
          en
            ? " with official VAT-inclusive prices."
            : " بالأسعار الرسمية الشاملة لضريبة القيمة المضافة."
        )
      );
    }

    setText("phone-label", "الهاتف:", "Phone:");
    if (copyPhoneBtn) {
      copyPhoneBtn.setAttribute(
        "aria-label",
        en ? "Copy restaurant phone number" : "نسخ رقم هاتف المطعم"
      );
    }

    setText("all-cats-label", "الأقسام", "Categories");
    if (allCatsBtn) {
      allCatsBtn.setAttribute("aria-label", en ? "View all categories" : "عرض جميع الأقسام");
    }

    setText("signatures-heading", "مختارات متليـك المميزة", "Matleek Signature Picks");
    setText("signatures-sub", "أشهر الأطباق التي يوصي بها ضيوفنا", "Guest-favorite dishes recommended by our kitchen");
    if (sigPrevBtn) {
      sigPrevBtn.textContent = en ? "←" : "→";
      sigPrevBtn.setAttribute("aria-label", en ? "Previous" : "السابق");
    }
    if (sigNextBtn) {
      sigNextBtn.textContent = en ? "→" : "←";
      sigNextBtn.setAttribute("aria-label", en ? "Next" : "التالي");
    }

    setText("hospitality-title", "تفضل بزيارتنا في حي الروضة", "Visit Us in Al Rawdah");
    setText(
      "hospitality-desc",
      "جلسات عائلية خاصة ببارتشنات كاملة، وضيافة متجددة يومياً حتى الثانية فجراً.",
      "Private family seating and daily Levantine hospitality until 2:00 AM."
    );
    setText("menu-wa-reserve", "حجز طاولة عبر واتساب", "Book a Table via WhatsApp");
    setText("hospitality-home-link", "الروابط والموقع", "Links & Location");

    const footerAddr = document.getElementById("footer-address");
    if (footerAddr) {
      footerAddr.textContent = en
        ? "3233 Abdulrahman Al Ghafiqi St, Al Rawdah, Riyadh • All prices in SAR (VAT inclusive) • Calories per official restaurant data"
        : `${cfg ? cfg.brand.addressFull : "3233 شارع عبدالرحمن الغافقي، حي الروضة، الرياض"} • جميع الأسعار بالريال السعودي شاملة الضريبة • السعرات الحرارية الموضحة وفق بيانات المطعم المعتمدة`;
    }
    setText("social-instagram", "إنستغرام", "Instagram");
    setText("social-phone", "اتصال", "Call");
    setText("footer-home-link", "الرئيسية", "Home");

    setText("back-to-top-label", "الأعلى", "Top");
    if (backToTopBtn) {
      backToTopBtn.setAttribute("aria-label", en ? "Back to top" : "العودة إلى أعلى القائمة");
    }

    setText(
      "cats-dialog-title",
      `أقسام القائمة (${menuCategories.length})`,
      `Menu Categories (${menuCategories.length})`
    );
    setText("dish-modal-price-label", "السعر المعتمد (شامل الضريبة)", "Official Price (VAT Inclusive)");
    setText("dish-modal-cal-label", "السعرات الحرارية التقريبية", "Approximate Calories");
    setText("dish-prev-btn", "→ السابق", "← Previous");
    setText("dish-next-btn", "التالي ←", "Next →");
    setText("dish-dialog-wa", "استفسار أو حجز طاولة عبر واتساب", "Inquire or Book via WhatsApp");
    setText("dish-dialog-close-btn", "إغلاق", "Close");

    if (langToggleBtn) {
      langToggleBtn.setAttribute("aria-pressed", en ? "true" : "false");
      langToggleBtn.setAttribute(
        "aria-label",
        en ? "التبديل إلى اللغة العربية" : "Switch menu language to English"
      );
    }
    if (langLabelEl) {
      langLabelEl.textContent = en ? "عربي" : "EN";
    }
  };

  const applyLanguage = (lang, persist = false) => {
    currentLang = lang === "en" ? "en" : "ar";
    document.documentElement.lang = currentLang;
    document.documentElement.dir = isEn() ? "ltr" : "rtl";

    applyStaticTranslations();
    applyTheme(document.documentElement.dataset.theme || "light", false);
    updateOpenStatusText();
    renderMenu();
    updateStickyOffset();

    if (dishDialog && dishDialog.open && activeModalCategory) {
      renderDishModalContent(activeModalCategory, activeModalCategory.items[activeModalIdx]);
    }

    if (persist) {
      try {
        localStorage.setItem(LANG_STORAGE_KEY, currentLang);
      } catch {
        // Ignore storage restrictions
      }
    }
  };

  if (langToggleBtn) {
    langToggleBtn.addEventListener("click", () => {
      applyLanguage(isEn() ? "ar" : "en", true);
    });
  }

  applyLanguage(currentLang, false);
  if (window.MatleekMotion) {
    window.MatleekMotion.wireSmoothScroll();
    window.MatleekMotion.observeSectionHeaders(".menu-section");
    window.MatleekMotion.observeReveals("[data-reveal]");
    window.MatleekMotion.wireMagnetic("#all-cats-btn, #lang-toggle-btn, #theme-toggle-btn, #back-to-top-btn, #dish-dialog-wa");
    window.MatleekMotion.wireDesktopCursorHalo();
  }

  // Live Menu Search & Filter Engine
  const normalizeAr = (str) =>
    String(str || "")
      .toLowerCase()
      .replace(/[\u064B-\u065F]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي");

  const applyMenuFilters = () => {
    const q = normalizeAr(currentQuery.trim());
    const hasFilter = Boolean(q) || currentFilter !== "all";
    let matchedCount = 0;

    if (signaturesShowcase) {
      signaturesShowcase.hidden = hasFilter;
    }

    document.querySelectorAll(".menu-section").forEach((sec) => {
      let secMatches = 0;
      const catId = sec.dataset.catId;
      const catObj = menuCategories.find((c) => c.id === catId);
      const cards = sec.querySelectorAll(".dish-card");

      cards.forEach((card, i) => {
        const item = catObj?.items?.[i];
        if (!item) return;
        const textBlob = normalizeAr(
          `${item.name} ${item.nameEn || ""} ${item.note || ""} ${item.noteEn || ""} ${catObj.title} ${catObj.titleEn || ""}`
        );
        const matchesQuery = !q || textBlob.includes(q);
        const matchesPill =
          currentFilter === "all" ||
          (currentFilter === "signature" && Boolean(item.signature)) ||
          (currentFilter === "kilo" && Boolean(item.isKilo)) ||
          (currentFilter === "light" && Number(item.calories) > 0 && Number(item.calories) <= 400);

        const visible = matchesQuery && matchesPill;
        card.hidden = !visible;
        if (visible) {
          secMatches += 1;
          matchedCount += 1;
        }
      });

      sec.hidden = secMatches === 0;
      sec.querySelectorAll(".subgroup-heading").forEach((subH) => {
        const nextGrid = subH.nextElementSibling;
        const anyVis = nextGrid ? [...nextGrid.querySelectorAll(".dish-card")].some((c) => !c.hidden) : true;
        subH.hidden = !anyVis;
        if (nextGrid) nextGrid.hidden = !anyVis;
      });
    });

    if (filterStatusEl) {
      filterStatusEl.hidden = !hasFilter;
      if (hasFilter) {
        filterStatusEl.textContent = `عرض ${formatItemCount(matchedCount)} مطابقة`;
      }
    }
    if (emptyStateEl) {
      emptyStateEl.hidden = matchedCount > 0;
    }
    if (searchClearBtn) {
      searchClearBtn.hidden = !currentQuery;
    }
  };

  searchInput?.addEventListener("input", (e) => {
    currentQuery = e.target.value;
    applyMenuFilters();
  });

  searchClearBtn?.addEventListener("click", () => {
    currentQuery = "";
    if (searchInput) {
      searchInput.value = "";
      searchInput.focus();
    }
    applyMenuFilters();
  });

  filterPillsWrap?.querySelectorAll(".filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      currentFilter = pill.dataset.filter || "all";
      filterPillsWrap.querySelectorAll(".filter-pill").forEach((p) => {
        const active = p === pill;
        p.classList.toggle("is-active", active);
        p.setAttribute("aria-pressed", String(active));
      });
      applyMenuFilters();
    });
  });

  resetFilterBtn?.addEventListener("click", () => {
    currentQuery = "";
    currentFilter = "all";
    if (searchInput) searchInput.value = "";
    filterPillsWrap?.querySelectorAll(".filter-pill").forEach((p) => {
      const isAll = p.dataset.filter === "all";
      p.classList.toggle("is-active", isAll);
      p.setAttribute("aria-pressed", String(isAll));
    });
    applyMenuFilters();
  });

  // Signature Track Arrow Controls
  sigPrevBtn?.addEventListener("click", () => {
    sigTrack?.scrollBy({ left: 260, behavior: prefersReducedMotion ? "auto" : "smooth" });
  });
  sigNextBtn?.addEventListener("click", () => {
    sigTrack?.scrollBy({ left: -260, behavior: prefersReducedMotion ? "auto" : "smooth" });
  });

  if (stickyNavBar && "ResizeObserver" in window) {
    new ResizeObserver(updateStickyOffset).observe(stickyNavBar);
  }

  if (stickyNavShell && "IntersectionObserver" in window) {
    const updateScrollProgress = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      document.documentElement.style.setProperty("--scroll-progress", ratio.toFixed(4));
    };

    const syncScrollSpy = () => {
      updateScrollProgress();
      const sections = sectionsContainer
        ? [...sectionsContainer.querySelectorAll(".menu-section:not([hidden])")]
        : [];
      if (Date.now() < scrollSpyLockedUntil || !sections.length) return;
      if (window.scrollY < 180) {
        setActiveCategory(sections[0].dataset.catId, { centerPill: false });
        return;
      }
      const stickyBottom = stickyNavBar
        ? Math.max(stickyNavBar.getBoundingClientRect().bottom, stickyNavBar.getBoundingClientRect().height)
        : 60;
      const offset = stickyBottom + 120;
      let current = sections[0];
      for (const sec of sections) {
        if (sec.getBoundingClientRect().top <= offset) {
          current = sec;
        } else {
          break;
        }
      }
      if (current) {
        setActiveCategory(current.dataset.catId, { centerPill: true, immediate: false });
      }
    };

    updateScrollProgress();
    let rafId = 0;
    window.addEventListener(
      "scroll",
      () => {
        if (stickyNavShell) {
          stickyNavShell.classList.toggle("is-stuck", stickyNavShell.getBoundingClientRect().top <= 1);
        }
        if (rafId) return;
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          syncScrollSpy();
        });
      },
      { passive: true }
    );

    if ("onscrollend" in window) {
      window.addEventListener(
        "scrollend",
        () => {
          scrollSpyLockedUntil = 0;
          syncScrollSpy();
        },
        { passive: true }
      );
    }
  }

  const topSentinel = document.getElementById("top-sentinel");
  if (topSentinel && backToTopBtn && "IntersectionObserver" in window) {
    const topObserver = new IntersectionObserver(([entry]) => {
      const show = !entry.isIntersecting;
      if (show) {
        backToTopBtn.hidden = false;
        window.requestAnimationFrame(() => backToTopBtn.classList.add("is-visible"));
      } else {
        backToTopBtn.classList.remove("is-visible");
        backToTopBtn.hidden = true;
      }
    });
    topObserver.observe(topSentinel);

    backToTopBtn.addEventListener("click", () => {
      window.scrollTo({
        top: 0,
        behavior: (window.MatleekMotion?.prefersReduced?.() ?? prefersReducedMotion) ? "auto" : "smooth"
      });
    });
  }
})();
