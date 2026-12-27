(() => {
  const statusBanner = document.getElementById('staff-status');
  const loginSection = document.getElementById('login-section');
  const workspaceSection = document.getElementById('workspace-section');
  const staffRoleLabel = document.getElementById('staff-role-label');
  const btnLogout = document.getElementById('btn-staff-logout');

  const staffLoginForm = document.getElementById('staff-login-form');
  const staffPinInput = document.getElementById('staff-pin');
  const btnTogglePin = document.getElementById('btn-toggle-pin');

  const navCashier = document.getElementById('nav-cashier');
  const navAdmin = document.getElementById('nav-admin');
  const cashierView = document.getElementById('cashier-view');
  const adminView = document.getElementById('admin-view');

  const btnCameraToggle = document.getElementById('btn-camera-toggle');
  const cameraBox = document.getElementById('camera-box');
  const qrVideo = document.getElementById('qr-video');
  const qrCanvas = document.getElementById('qr-canvas');

  const scanForm = document.getElementById('scan-form');
  const scanInput = document.getElementById('scan-input');
  const candidatesList = document.getElementById('candidates-list');

  const guestCardPanel = document.getElementById('guest-card-panel');
  const guestTierPill = document.getElementById('guest-tier-pill');
  const guestName = document.getElementById('guest-name');
  const guestMeta = document.getElementById('guest-meta');
  const guestVisits = document.getElementById('guest-visits');
  const guestSpend = document.getElementById('guest-spend');
  const cooldownBanner = document.getElementById('cooldown-banner');

  const visitForm = document.getElementById('visit-form');
  const visitReceipt = document.getElementById('visit-receipt');
  const visitAmount = document.getElementById('visit-amount');
  const staffRewardsContainer = document.getElementById('staff-rewards-container');
  const managerOverrideWrap = document.getElementById('manager-override-wrap');
  const visitOverride = document.getElementById('visit-override');
  const btnRecordVisit = document.getElementById('btn-record-visit');
  const btnClearGuest = document.getElementById('btn-clear-guest');
  const visitReceiptResult = document.getElementById('visit-receipt-result');
  const visitResultText = document.getElementById('visit-result-text');
  const btnNotifyGuestWa = document.getElementById('btn-notify-guest-wa');
  const btnNextGuest = document.getElementById('btn-next-guest');

  // Admin elements
  const btnRefreshAdmin = document.getElementById('btn-refresh-admin');
  const adminKpiGrid = document.getElementById('admin-kpi-grid');
  const adminTierBars = document.getElementById('admin-tier-bars');
  const winbackTbody = document.getElementById('winback-tbody');
  const recentVisitsTbody = document.getElementById('recent-visits-tbody');
  const auditAlertsList = document.getElementById('audit-alerts-list');

  // Walk-in enroll modal
  const enrollDialog = document.getElementById('enroll-dialog');
  const btnOpenEnroll = document.getElementById('btn-open-enroll');
  const btnCloseEnroll = document.getElementById('btn-close-enroll');
  const enrollForm = document.getElementById('enroll-form');

  let currentRole = null;
  let activeGuest = null;
  let cameraStream = null;
  let scanLoopId = null;

  function showStatus(msg, type = 'success') {
    statusBanner.textContent = msg;
    statusBanner.className = `status-banner status-banner--${type}`;
    window.MatleekMotion?.animateReveal(statusBanner, { y: -4, duration: 180 });
  }

  function clearStatus() {
    statusBanner.className = 'status-banner is-hidden';
    statusBanner.textContent = '';
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = new Error(data.error || 'تعذر إتمام العملية.');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function setAuthenticatedUI(role) {
    currentRole = role;
    const isAuthed = Boolean(role);
    loginSection.classList.toggle('is-hidden', isAuthed);
    workspaceSection.classList.toggle('is-hidden', !isAuthed);
    btnLogout.classList.toggle('is-hidden', !isAuthed);

    if (role === 'manager') {
      staffRoleLabel.textContent = 'مدير الصالة — صلاحية كاملة وتقارير';
      navAdmin.classList.remove('is-hidden');
      managerOverrideWrap.classList.remove('is-hidden');
    } else if (role === 'cashier') {
      staffRoleLabel.textContent = 'كاشير الصالة — شاشة التسجيل السريعة';
      navAdmin.classList.add('is-hidden');
      managerOverrideWrap.classList.add('is-hidden');
    } else {
      staffRoleLabel.textContent = 'شاشة الكاشير السريعة (< 10 ثوانٍ)';
      stopCamera();
    }
  }

  // PIN show/hide toggle
  btnTogglePin?.addEventListener('click', () => {
    const showing = staffPinInput.type === 'text';
    staffPinInput.type = showing ? 'password' : 'text';
    btnTogglePin.setAttribute('aria-pressed', String(!showing));
    btnTogglePin.textContent = showing ? 'إظهار' : 'إخفاء';
  });

  staffLoginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearStatus();
    try {
      const data = await apiFetch('/api/vip/staff/login', {
        method: 'POST',
        body: JSON.stringify({ pin: staffPinInput.value.trim() }),
      });
      staffPinInput.value = '';
      setAuthenticatedUI(data.role);
      showStatus(`تم تسجيل الدخول بصلاحية: ${data.label}`, 'success');
      scanInput.focus();
    } catch (err) {
      showStatus(err.message, 'error');
    }
  });

  btnLogout?.addEventListener('click', async () => {
    await apiFetch('/api/vip/staff/logout', { method: 'POST' }).catch(() => {});
    setAuthenticatedUI(null);
    guestCardPanel.classList.add('is-hidden');
    activeGuest = null;
    clearStatus();
  });

  // View Switching
  function switchWorkspaceTab(tab) {
    const isAdmin = tab === 'admin';
    navCashier.classList.toggle('is-active', !isAdmin);
    navCashier.setAttribute('aria-pressed', String(!isAdmin));
    navAdmin.classList.toggle('is-active', isAdmin);
    navAdmin.setAttribute('aria-pressed', String(isAdmin));
    cashierView.classList.toggle('is-hidden', isAdmin);
    adminView.classList.toggle('is-hidden', !isAdmin);
    if (isAdmin) {
      stopCamera();
      loadAdminOverview();
    }
  }

  navCashier?.addEventListener('click', () => switchWorkspaceTab('cashier'));
  navAdmin?.addEventListener('click', () => switchWorkspaceTab('admin'));

  // Camera QR Scanner (Native BarcodeDetector + jsQR fallback for iOS/Safari)
  function stopCamera() {
    if (scanLoopId) {
      cancelAnimationFrame(scanLoopId);
      scanLoopId = null;
    }
    if (cameraStream) {
      for (const track of cameraStream.getTracks()) track.stop();
      cameraStream = null;
    }
    if (qrVideo) qrVideo.srcObject = null;
    cameraBox.classList.add('is-hidden');
    btnCameraToggle.setAttribute('aria-expanded', 'false');
    btnCameraToggle.textContent = 'فتح كاميرا مسح QR';
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      showStatus('الكاميرا غير مدعومة في هذا المتصفح — يمكنك كتابة الرقم أو استخدام قارئ الباركود.', 'warn');
      return;
    }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      qrVideo.srcObject = cameraStream;
      await qrVideo.play();
      cameraBox.classList.remove('is-hidden');
      btnCameraToggle.setAttribute('aria-expanded', 'true');
      btnCameraToggle.textContent = 'إغلاق الكاميرا';

      const hasNative = 'BarcodeDetector' in window;
      const detector = hasNative ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
      const ctx = qrCanvas.getContext('2d', { willReadFrequently: true });

      const tick = async () => {
        if (!cameraStream) return;
        if (qrVideo.readyState >= 2) {
          let detectedText = null;
          if (detector) {
            try {
              const codes = await detector.detect(qrVideo);
              if (codes.length > 0 && codes[0].rawValue) detectedText = codes[0].rawValue;
            } catch {
              // Fall back to jsQR if detector fails
            }
          }
          if (!detectedText && typeof window.jsQR === 'function' && ctx) {
            qrCanvas.width = qrVideo.videoWidth;
            qrCanvas.height = qrVideo.videoHeight;
            ctx.drawImage(qrVideo, 0, 0, qrCanvas.width, qrCanvas.height);
            const imgData = ctx.getImageData(0, 0, qrCanvas.width, qrCanvas.height);
            const code = window.jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (code?.data) detectedText = code.data;
          }
          if (detectedText) {
            stopCamera();
            scanInput.value = detectedText;
            runLookup(detectedText);
            return;
          }
        }
        scanLoopId = requestAnimationFrame(tick);
      };
      scanLoopId = requestAnimationFrame(tick);
    } catch {
      stopCamera();
      showStatus('تعذر فتح الكاميرا (تحقق من صلاحية الكاميرا في المتصفح).', 'error');
    }
  }

  btnCameraToggle?.addEventListener('click', () => {
    if (cameraStream) stopCamera();
    else startCamera();
  });

  function renderRewardChoices() {
    if (!activeGuest) return;
    const rawAmount = visitAmount.value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
    const currentAmount = Number(rawAmount) || 0;
    const avail = (activeGuest.rewards || []).filter((r) => r.status === 'available');

    staffRewardsContainer.innerHTML = '';

    // None option
    const noneLabel = document.createElement('label');
    noneLabel.className = 'staff-reward-option staff-reward-option--eligible';
    noneLabel.innerHTML = `<input type="radio" name="rewardId" value="" checked /><div><strong>تسجيل الزيارة فقط (بدون صرف مكافأة الآن)</strong></div>`;
    staffRewardsContainer.appendChild(noneLabel);

    for (const r of avail) {
      const min = Number(r.minSpendSar) || 0;
      const eligible = currentAmount >= min;
      const label = document.createElement('label');
      label.className = `staff-reward-option ${eligible ? 'staff-reward-option--eligible' : 'staff-reward-option--locked'}`;

      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'rewardId';
      radio.value = String(r.id);
      radio.disabled = !eligible;

      const body = document.createElement('div');
      const badgeClass = eligible ? 'eligibility-badge--ok' : 'eligibility-badge--min';
      const badgeText = eligible
        ? 'مؤهلة للفاتورة الحالية ✅'
        : `تتطلب فاتورة ≥ ${min} ر.س`;

      body.innerHTML = `<strong>${r.titleAr}</strong> <span class="eligibility-badge ${badgeClass}">${badgeText}</span><div class="muted-note">${r.descriptionAr}</div>`;
      label.append(radio, body);
      staffRewardsContainer.appendChild(label);
    }
  }

  visitAmount?.addEventListener('input', renderRewardChoices);

  function displayGuest(member) {
    activeGuest = member;
    candidatesList.classList.add('is-hidden');
    guestCardPanel.classList.remove('is-hidden');
    visitReceiptResult.classList.add('is-hidden');
    visitForm.classList.remove('is-hidden');
    window.MatleekMotion?.animateReveal(guestCardPanel, { y: 6, duration: 180 });

    guestTierPill.textContent = `${member.progress.tierNameAr} (${member.progress.tierBadgeAr})`;
    guestName.textContent = `حياك الله، ${member.fullName}!`;
    guestMeta.textContent = `${member.customerCode} • ${member.phoneLocal || member.phoneE164}`;
    guestVisits.textContent = String(member.totalVisits);
    guestSpend.textContent = `${Math.round(member.totalSpendSar)} ر.س`;

    if (member.cooldown?.active) {
      cooldownBanner.textContent = member.cooldown.messageAr;
      cooldownBanner.className = 'cooldown-banner cooldown-banner--warn';
    } else {
      cooldownBanner.textContent = member.cooldown?.messageAr || 'جاهز لتسجيل الزيارة';
      cooldownBanner.className = 'cooldown-banner cooldown-banner--ok';
    }

    visitReceipt.value = '';
    visitAmount.value = '';
    visitOverride.checked = false;
    renderRewardChoices();
    visitReceipt.focus();
  }

  async function runLookup(queryText) {
    clearStatus();
    candidatesList.innerHTML = '';
    candidatesList.classList.add('is-hidden');
    try {
      const data = await apiFetch(`/api/vip/staff/scan?q=${encodeURIComponent(queryText)}`);
      if (data.single) {
        displayGuest(data.single);
        if (data.qrVerified) {
          showStatus('تم التحقق الرقمي من توقيع QR بنجاح.', 'success');
        }
        return;
      }
      if (data.candidates?.length > 0) {
        candidatesList.classList.remove('is-hidden');
        for (const c of data.candidates) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'candidate-btn';
          btn.innerHTML = `<strong>${c.fullName}</strong><span dir="ltr">${c.customerCode} • ${c.phoneE164} (${c.totalVisits} زيارة)</span>`;
          btn.addEventListener('click', () => runLookup(c.customerCode));
          candidatesList.appendChild(btn);
        }
      }
    } catch (err) {
      if (err.status === 401) setAuthenticatedUI(null);
      showStatus(err.message, 'error');
    }
  }

  scanForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = scanInput.value.trim();
    if (!q) return;
    runLookup(q);
  });

  visitForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeGuest) return;
    clearStatus();

    const receiptNumber = visitReceipt.value.trim();
    const amountSar = visitAmount.value.trim();
    const channel = visitForm.querySelector('input[name="channel"]:checked')?.value || 'dine_in';
    const rewardId = visitForm.querySelector('input[name="rewardId"]:checked')?.value || null;
    const managerOverride = Boolean(visitOverride.checked);

    btnRecordVisit.disabled = true;
    btnRecordVisit.textContent = 'جاري التسجيل...';

    try {
      const data = await apiFetch('/api/vip/staff/visit', {
        method: 'POST',
        body: JSON.stringify({
          memberId: activeGuest.id,
          receiptNumber,
          amountSar,
          channel,
          rewardId: rewardId ? Number(rewardId) : null,
          managerOverride,
        }),
      });
      displayGuest(data.member);
      visitForm.classList.add('is-hidden');
      visitReceiptResult.classList.remove('is-hidden');
      visitResultText.textContent = data.redeemedRewardTitleAr
        ? `تم تسجيل الزيارة #${receiptNumber} وتطبيق (${data.redeemedRewardTitleAr}) بنجاح!`
        : `تم تسجيل الزيارة #${receiptNumber} لـ ${data.member.fullName} بنجاح!`;
      btnNotifyGuestWa.href = data.whatsappNotifyGuestUrl;
      showStatus('حُفظت الفاتورة في قاعدة البيانات وتم تحديث رصيد العضو.', 'success');
    } catch (err) {
      if (err.status === 401) setAuthenticatedUI(null);
      showStatus(err.message, 'error');
    } finally {
      btnRecordVisit.disabled = false;
      btnRecordVisit.textContent = 'تسجيل الزيارة وتطبيق المكافأة';
    }
  });

  function resetCashierScreen() {
    activeGuest = null;
    guestCardPanel.classList.add('is-hidden');
    scanInput.value = '';
    clearStatus();
    scanInput.focus();
  }

  btnClearGuest?.addEventListener('click', resetCashierScreen);
  btnNextGuest?.addEventListener('click', resetCashierScreen);

  // Walk-in Enroll Dialog
  window.MatleekMotion?.wireDialog(enrollDialog);

  btnOpenEnroll?.addEventListener('click', () => {
    enrollDialog.showModal();
  });
  btnCloseEnroll?.addEventListener('click', () => {
    if (window.MatleekMotion) {
      window.MatleekMotion.closeDialog(enrollDialog);
    } else {
      enrollDialog.close();
    }
  });

  enrollForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fullName = document.getElementById('enroll-name').value.trim();
    const phone = document.getElementById('enroll-phone').value.trim();
    try {
      const data = await apiFetch('/api/vip/staff/enroll', {
        method: 'POST',
        body: JSON.stringify({ fullName, phone }),
      });
      enrollDialog.close();
      enrollForm.reset();
      switchWorkspaceTab('cashier');
      displayGuest(data.member);
      showStatus(
        data.existing
          ? `العميل مسجل مسبقاً (${data.member.customerCode}) — تم فتح ملفه.`
          : `تم تسجيل ${data.member.fullName} برقم ${data.member.customerCode} وفتح ملفه.`,
        'success'
      );
    } catch (err) {
      showStatus(err.message, 'error');
    }
  });

  // Manager Overview
  async function loadAdminOverview() {
    try {
      const data = await apiFetch('/api/vip/admin/overview');
      const { kpis, tiers, winbackMembers, recentVisits, auditAlerts } = data;

      adminKpiGrid.innerHTML = `
        <div class="kpi-tile"><span>إجمالي الأعضاء</span><strong>${kpis.totalMembers}</strong></div>
        <div class="kpi-tile"><span>نسبة العودة</span><strong>${kpis.repeatRatePct}%</strong></div>
        <div class="kpi-tile"><span>إجمالي الزيارات</span><strong>${kpis.totalVisits}</strong></div>
        <div class="kpi-tile"><span>إيرادات الولاء</span><strong>${Math.round(kpis.totalRevenueSar)} ر.س</strong></div>
        <div class="kpi-tile"><span>متوسط الفاتورة</span><strong>${kpis.averageTicketSar} ر.س</strong></div>
        <div class="kpi-tile"><span>مكافآت مصروفة</span><strong>${kpis.redeemedRewards}</strong></div>
      `;
      window.MatleekMotion?.staggerChildren(adminKpiGrid, '.kpi-tile', {
        y: 6,
        stepMs: 28,
        maxBudgetMs: 160,
        duration: 200,
      });

      adminTierBars.innerHTML = tiers
        .map((t) => `<div class="tier-chip"><span>${t.nameAr}</span><span>${t.count}</span></div>`)
        .join('');

      winbackTbody.innerHTML =
        winbackMembers.length === 0
          ? '<tr><td colspan="4">لا يوجد أعضاء منقطعون عن الزيارة حالياً.</td></tr>'
          : winbackMembers
              .map(
                (m) => `
              <tr>
                <td><strong>${m.fullName}</strong><div class="muted-note" dir="ltr">${m.customerCode}</div></td>
                <td>${m.tierNameAr}</td>
                <td>${m.totalVisits}</td>
                <td><a href="${m.winbackWhatsAppUrl}" target="_blank" rel="noopener noreferrer" class="btn-gold-sm">إرسال دعوة واتساب</a> <button type="button" class="pill-btn pill-btn--danger btn-pdpl-del" data-code="${m.customerCode}">حذف</button></td>
              </tr>`
              )
              .join('');

      recentVisitsTbody.innerHTML =
        recentVisits.length === 0
          ? '<tr><td colspan="4">لا توجد زيارات مسجلة بعد.</td></tr>'
          : recentVisits
              .map(
                (v) => `
              <tr>
                <td dir="ltr">${v.receiptNumber}</td>
                <td>${v.fullName} (${v.customerCode})</td>
                <td>${v.amountSar} ر.س</td>
                <td>${v.channel === 'takeaway' ? 'سفري' : 'صالة'}</td>
              </tr>`
              )
              .join('');

      auditAlertsList.innerHTML = (auditAlerts || [])
        .map(
          (a) =>
            `<div class="audit-row audit-row--${a.action}"><strong>${a.action}</strong> (${a.actor_role}) — ${JSON.stringify(a.details)}</div>`
        )
        .join('');

      winbackTbody.querySelectorAll('.btn-pdpl-del').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const code = btn.dataset.code;
          if (!code || !window.confirm(`تأكيد حذف العضوية (${code}) نهائياً حسب طلب الخصوصية؟`)) return;
          try {
            await apiFetch('/api/vip/admin/delete', {
              method: 'POST',
              body: JSON.stringify({ customerCode: code }),
            });
            showStatus(`تم حذف العضوية ${code} بنجاح.`, 'success');
            loadAdminOverview();
          } catch (err) {
            showStatus(err.message, 'error');
          }
        });
      });
    } catch (err) {
      showStatus(err.message, 'error');
    }
  }

  btnRefreshAdmin?.addEventListener('click', loadAdminOverview);

  // Check active session on page load
  (async function checkSession() {
    try {
      const data = await apiFetch('/api/vip/staff/me');
      if (data.authenticated) {
        setAuthenticatedUI(data.role);
      }
    } catch {
      setAuthenticatedUI(null);
    }
  })();
})();
