(() => {
  const cfg = window.MATLEEK_CONFIG;
  if (!cfg) return;

  const setHref = (id, url) => {
    const el = document.getElementById(id);
    if (!el || !url) return;
    el.href = url;
    if (!/^https?:\/\//i.test(url)) {
      el.removeAttribute("target");
      el.removeAttribute("rel");
    }
  };

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el && text) el.textContent = text;
  };

  // 1. Core Brand Texts & Single-Line URLs
  setText("brand-tagline", cfg.brand.tagline);
  setText("footer-address", cfg.brand.addressFull);
  setText("phone-display-text", cfg.brand.phoneDisplay);

  setHref("link-menu", cfg.links.menuUrl);
  setHref("link-maps", cfg.links.mapsUrl);
  setHref("link-review-maps", cfg.links.googleReviewUrl);
  setHref("link-whatsapp-direct", cfg.links.whatsappUrl);
  setHref("dialog-wa-link", cfg.links.whatsappUrl);
  setHref("social-instagram", cfg.links.instagramUrl);
  setHref("social-facebook", cfg.links.facebookUrl);
  setHref("social-tiktok", cfg.links.tiktokUrl);
  setHref("social-snapchat", cfg.links.snapchatUrl);
  setHref("social-phone", `tel:+${cfg.brand.phoneIntl}`);

  const hsItem = document.getElementById("item-hungerstation");
  if (!cfg.links.hungerstationUrl && hsItem) {
    hsItem.classList.add("is-hidden");
  } else {
    setHref("link-hungerstation", cfg.links.hungerstationUrl);
  }

  const keetaItem = document.getElementById("item-keeta");
  if (!cfg.links.keetaUrl && keetaItem) {
    keetaItem.classList.add("is-hidden");
  } else {
    setHref("link-keeta", cfg.links.keetaUrl);
  }

  const emailEl = document.getElementById("social-email");
  const emailSep = document.querySelector(".email-sep");
  if (cfg.links.email && emailEl) {
    emailEl.href = `mailto:${cfg.links.email}`;
    emailEl.classList.remove("is-hidden");
    if (emailSep) emailSep.classList.remove("is-hidden");
  }

  // 2. Live Riyadh Hours Indicator (12:00 PM - 02:00 AM AST)
  try {
    const nowRiyadh = new Date(
      new Date().toLocaleString("en-US", { timeZone: "Asia/Riyadh" })
    );
    const hour = nowRiyadh.getHours();
    const isOpen = hour >= 12 || hour < 2;
    const dot = document.querySelector(".status-dot");
    setText(
      "open-status-text",
      isOpen ? "مفتوح الآن حتى 2:00 فجراً" : "يستقبل ضيوفه يومياً من 12:00 ظهراً"
    );
    if (dot) {
      dot.style.backgroundColor = isOpen ? "#3a9668" : "#b89552";
    }
  } catch {
    // Fallback text kept
  }

  // 3. Concierge WhatsApp Table Reservation Builder (with Date & Dynamic Time Slots)
  const TIME_SLOTS = {
    lunch: [
      { label: "1:00 م", value: "1:00 ظهراً" },
      { label: "2:30 م", value: "2:30 عصراً" },
      { label: "3:30 م", value: "3:30 عصراً" },
    ],
    dinner: [
      { label: "7:30 م", value: "7:30 مساءً" },
      { label: "8:30 م", value: "8:30 مساءً" },
      { label: "9:30 م", value: "9:30 مساءً" },
    ],
    late: [
      { label: "11:15 م", value: "11:15 مساءً" },
      { label: "12:15 ص", value: "12:15 بعد منتصف الليل" },
      { label: "1:00 ص", value: "1:00 فجراً" },
    ],
  };

  const bookingState = {
    day: "اليوم",
    seating: "عائلات",
    guests: "4 أشخاص",
    period: "عشاء (7م – 11م)",
    time: "8:30 مساءً",
  };

  const dynamicWaBtn = document.getElementById("dynamic-wa-btn");
  const summaryTextEl = document.getElementById("booking-summary-text");
  const summaryBoxEl = document.getElementById("booking-summary");
  const timeSlotsGroup = document.getElementById("time-slots-group");

  const updateWhatsAppHref = (animateSummary = false) => {
    if (summaryTextEl) {
      summaryTextEl.textContent = `${bookingState.day} • ${bookingState.seating} • ${bookingState.guests} • ${bookingState.time}`;
      if (animateSummary && summaryBoxEl && window.MatleekMotion) {
        window.MatleekMotion.animateReveal(summaryBoxEl, { y: 4, duration: 200 });
      }
    }
    if (!dynamicWaBtn) return;
    const msg = `مرحباً متليك، أرغب بحجز طاولة:\n• اليوم: ${bookingState.day}\n• الجلسة: ${bookingState.seating}\n• عدد الضيوف: ${bookingState.guests}\n• الفترة والوقت: ${bookingState.period} — ${bookingState.time}`;
    dynamicWaBtn.href = `https://wa.me/${cfg.brand.phoneIntl}?text=${encodeURIComponent(msg)}`;
  };

  const renderTimeSlots = (periodKey) => {
    if (!timeSlotsGroup) return;
    const slots = TIME_SLOTS[periodKey] || TIME_SLOTS.dinner;
    timeSlotsGroup.textContent = "";
    slots.forEach((slot, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      const isDefault = idx === 1;
      btn.className = `seg-pill${isDefault ? " is-selected" : ""}`;
      btn.dataset.value = slot.value;
      btn.setAttribute("aria-pressed", isDefault ? "true" : "false");
      btn.textContent = slot.label;
      if (isDefault) bookingState.time = slot.value;
      btn.addEventListener("click", () => {
        bookingState.time = slot.value;
        timeSlotsGroup.querySelectorAll(".seg-pill").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-selected", active);
          b.setAttribute("aria-pressed", active ? "true" : "false");
        });
        updateWhatsAppHref(true);
      });
      timeSlotsGroup.appendChild(btn);
    });
    if (window.MatleekMotion) {
      window.MatleekMotion.staggerChildren(timeSlotsGroup, ".seg-pill", { y: 4, stepMs: 28, duration: 180 });
    }
  };

  document.querySelectorAll(".seg-group").forEach((group) => {
    const key = group.dataset.group;
    if (!key) return;
    group.querySelectorAll(".seg-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        bookingState[key] = btn.dataset.value || btn.textContent.trim();
        group.querySelectorAll(".seg-pill").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-selected", active);
          b.setAttribute("aria-pressed", active ? "true" : "false");
        });
        if (key === "period" && btn.dataset.periodKey) {
          renderTimeSlots(btn.dataset.periodKey);
        }
        updateWhatsAppHref(true);
      });
    });
  });
  updateWhatsAppHref(false);

  if (dynamicWaBtn) {
    dynamicWaBtn.addEventListener("click", () => {
      showToast("تم تجهيز رسالة الحجز عبر واتساب ✓");
    });
  }

  // Interactive buttons, touch tap feedback, scroll spotlight, smooth scroll & scroll reveals
  if (window.MatleekMotion) {
    window.MatleekMotion.wireSmoothScroll();
    window.MatleekMotion.observeReveals("[data-reveal]");
    window.MatleekMotion.wireTouchFeedback();
    window.MatleekMotion.wireScrollSpotlight();
    window.MatleekMotion.wireMagnetic("#link-menu, #btn-earth-location, #dynamic-wa-btn");
    window.MatleekMotion.wireDesktopCursorHalo();
    const sheet = document.querySelector(".sanctuary-sheet");
    if (sheet && window.MatleekMotion.isFinePointer()) {
      sheet.addEventListener("pointermove", (e) => {
        const r = sheet.getBoundingClientRect();
        sheet.style.setProperty("--sheet-mx", `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
        sheet.style.setProperty("--sheet-my", `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
      }, { passive: true });
    }
  }

  // 4. Toast, Copy Phone & Share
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
    }, 2600);
  };

  const copyBtn = document.getElementById("copy-phone-btn");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const rawPhone = cfg.brand.phoneDisplay.replace(/\s+/g, "");
      try {
        await navigator.clipboard.writeText(rawPhone);
        showToast("تم نسخ رقم المطعم: " + cfg.brand.phoneDisplay);
      } catch {
        showToast("رقم المطعم: " + cfg.brand.phoneDisplay);
      }
    });
  }

  const shareBtn = document.getElementById("share-btn");
  if (shareBtn) {
    shareBtn.addEventListener("click", async () => {
      const shareUrl = window.location.href;
      if (navigator.share) {
        try {
          await navigator.share({
            title: "متليـك | MATLEEK Restaurant",
            text: "المنيو والموقع والحجوزات لمطعم متليك – الرياض حي الروضة",
            url: shareUrl,
          });
          return;
        } catch {
          // Fallback to clipboard
        }
      }
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast("تم نسخ رابط الصفحة");
      } catch {
        showToast("انسخ الرابط من شريط المتصفح");
      }
    });
  }

  // 5. Interactive 3D Earth Location Modal + VIP Modal
  const earthLocationBtn = document.getElementById("btn-earth-location");
  const locationDialog = document.getElementById("location-dialog");
  const copyLocationBtn = document.getElementById("copy-location-btn");
  const earthBtnCanvas = document.getElementById("earth-btn-canvas");
  const earthDialogCanvas = document.getElementById("earth-dialog-canvas");
  const recenterEarthBtn = document.getElementById("recenter-earth-btn");

  if (locationDialog && window.MatleekMotion) {
    window.MatleekMotion.wireDialog(locationDialog);
  }

  let dialogEarth = null;
  if (window.MatleekEarth) {
    window.MatleekEarth.createEarthGlobe(earthBtnCanvas, {
      size: 38,
      showAtmosphere: true,
      showClouds: true,
      showGrid: false,
      interactive: false,
      autoSpinSpeed: 0.24,
      lon: 46.76,
      lat: 20,
    });

    dialogEarth = window.MatleekEarth.createEarthGlobe(earthDialogCanvas, {
      size: 168,
      showAtmosphere: true,
      showClouds: true,
      showGrid: true,
      showLabel: true,
      interactive: true,
      autoSpinSpeed: 0.04,
      startPaused: true,
      onRotate: ({ lon, lat, nearRiyadh }) => {
        if (earthDialogCanvas) {
          earthDialogCanvas.dataset.lon = lon.toFixed(2);
          earthDialogCanvas.dataset.lat = lat.toFixed(2);
        }
        if (recenterEarthBtn) {
          recenterEarthBtn.classList.toggle("is-centered", nearRiyadh);
        }
      },
    });
  }

  if (earthLocationBtn && locationDialog && typeof locationDialog.showModal === "function") {
    earthLocationBtn.addEventListener("click", () => {
      locationDialog.showModal();
      if (dialogEarth) {
        if (window.MatleekMotion?.prefersReduced?.()) {
          dialogEarth.flyToRiyadh(true);
        } else {
          dialogEarth.setView(14, 15);
          dialogEarth.flyToRiyadh(false);
        }
      }
    });

    locationDialog.addEventListener("close", () => {
      dialogEarth?.stop();
    });
  }

  if (recenterEarthBtn && dialogEarth) {
    recenterEarthBtn.addEventListener("click", () => {
      dialogEarth.flyToRiyadh(false);
    });
  }

  if (copyLocationBtn) {
    copyLocationBtn.addEventListener("click", async () => {
      const copyText = `${cfg.brand.addressFull}\n${cfg.links.mapsUrl}`;
      try {
        await navigator.clipboard.writeText(copyText);
        showToast("تم نسخ عنوان وموقع المطعم");
      } catch {
        showToast(cfg.brand.addressFull);
      }
    });
  }

  // 6. Google Maps Reviews Dialog
  const reviewsBtn = document.getElementById("btn-reviews");
  const reviewsDialog = document.getElementById("reviews-dialog");
  if (reviewsDialog && window.MatleekMotion) {
    window.MatleekMotion.wireDialog(reviewsDialog);
  }
  if (reviewsBtn && reviewsDialog && typeof reviewsDialog.showModal === "function") {
    reviewsBtn.addEventListener("click", () => {
      reviewsDialog.showModal();
    });
  }

  const vipBtn = document.getElementById("btn-vip");
  const vipDialog = document.getElementById("vip-dialog");
  if (vipDialog && window.MatleekMotion) {
    window.MatleekMotion.wireDialog(vipDialog);
  }
  if (!cfg.links.vipClubEnabled && !cfg.links.vipClubUrl && vipBtn) {
    vipBtn.classList.add("is-hidden");
  } else if (vipBtn) {
    vipBtn.addEventListener("click", () => {
      if (cfg.links.vipClubUrl) {
        if (/^https?:\/\//i.test(cfg.links.vipClubUrl)) {
          window.open(cfg.links.vipClubUrl, "_blank", "noopener,noreferrer");
        } else {
          window.location.href = cfg.links.vipClubUrl;
        }
      } else if (vipDialog && typeof vipDialog.showModal === "function") {
        vipDialog.showModal();
      }
    });
  }

  // 7. Swipeable Why-Matleek Photo Gallery
  const gallery = document.getElementById("why-gallery");
  const dotsWrap = document.getElementById("why-gallery-dots");
  const prevArrow = document.getElementById("why-gallery-prev");
  const nextArrow = document.getElementById("why-gallery-next");

  if (gallery && dotsWrap) {
    const slides = [...gallery.querySelectorAll(".why-photo-card")];
    const dots = [...dotsWrap.querySelectorAll(".why-gallery-dot")];
    let activeIdx = 0;

    const setActiveDot = (idx) => {
      activeIdx = Math.max(0, Math.min(slides.length - 1, idx));
      dots.forEach((dot, i) => {
        const active = i === activeIdx;
        dot.classList.toggle("is-active", active);
        dot.setAttribute("aria-selected", active ? "true" : "false");
      });
    };

    const goToSlide = (idx) => {
      const targetIdx = (idx + slides.length) % slides.length;
      const slide = slides[targetIdx];
      if (!slide) return;
      const gRect = gallery.getBoundingClientRect();
      const sRect = slide.getBoundingClientRect();
      const isRtl = getComputedStyle(gallery).direction === "rtl";
      const delta = isRtl ? sRect.right - gRect.right : sRect.left - gRect.left;
      gallery.scrollTo({ left: gallery.scrollLeft + delta, behavior: "smooth" });
      setActiveDot(targetIdx);
    };

    let scrollTick = 0;
    gallery.addEventListener("scroll", () => {
      if (scrollTick) return;
      scrollTick = window.requestAnimationFrame(() => {
        scrollTick = 0;
        const gRect = gallery.getBoundingClientRect();
        let bestIdx = 0;
        let bestDist = Infinity;
        slides.forEach((slide, i) => {
          const dist = Math.abs(slide.getBoundingClientRect().right - gRect.right);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        });
        setActiveDot(bestIdx);
      });
    }, { passive: true });

    dots.forEach((dot) => {
      dot.addEventListener("click", () => {
        goToSlide(Number(dot.dataset.slide || 0));
      });
    });

    if (prevArrow) prevArrow.addEventListener("click", () => goToSlide(activeIdx - 1));
    if (nextArrow) nextArrow.addEventListener("click", () => goToSlide(activeIdx + 1));

    gallery.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToSlide(activeIdx + 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goToSlide(activeIdx - 1);
      }
    });

    // Pointer drag-to-scroll for desktop mouse users
    let isDown = false;
    let startX = 0;
    let startScroll = 0;
    let dragged = false;

    gallery.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      isDown = true;
      dragged = false;
      startX = e.clientX;
      startScroll = gallery.scrollLeft;
      gallery.classList.add("is-dragging");
    });

    window.addEventListener("pointermove", (e) => {
      if (!isDown) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6) dragged = true;
      gallery.scrollLeft = startScroll - dx;
    });

    const stopDrag = () => {
      if (!isDown) return;
      isDown = false;
      gallery.classList.remove("is-dragging");
    };

    window.addEventListener("pointerup", stopDrag);
    window.addEventListener("pointercancel", stopDrag);

    gallery.addEventListener("click", (e) => {
      if (dragged) {
        e.preventDefault();
        dragged = false;
      }
    }, true);
  }
})();
