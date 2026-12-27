(() => {
  const STORAGE_KEY = 'matleek_vip_customer_code_v1';

  const statusBanner = document.getElementById('status-banner');
  const gatewaySection = document.getElementById('gateway-section');
  const passSection = document.getElementById('pass-section');

  const tabRegister = document.getElementById('tab-register');
  const tabLookup = document.getElementById('tab-lookup');
  const panelRegister = document.getElementById('panel-register');
  const panelLookup = document.getElementById('panel-lookup');

  const registerForm = document.getElementById('register-form');
  const lookupForm = document.getElementById('lookup-form');
  const btnSubmitRegister = document.getElementById('btn-submit-register');
  const btnSubmitLookup = document.getElementById('btn-submit-lookup');

  const cardTierBadge = document.getElementById('card-tier-badge');
  const cardMemberName = document.getElementById('card-member-name');
  const cardCode = document.getElementById('card-code');
  const cardPhone = document.getElementById('card-phone');
  const qrRenderBox = document.getElementById('qr-render-box');
  const btnWaSave = document.getElementById('btn-wa-save');
  const btnCopyCode = document.getElementById('btn-copy-code');
  const btnRefreshCard = document.getElementById('btn-refresh-card');
  const btnSwitchCard = document.getElementById('btn-switch-card');
  const btnEnlargeQr = document.getElementById('btn-enlarge-qr');
  const rewardsList = document.getElementById('rewards-list');
  const visitsList = document.getElementById('visits-list');

  const qrModal = document.getElementById('qr-modal');
  const qrModalBox = document.getElementById('qr-modal-box');
  const qrModalCode = document.getElementById('qr-modal-code');

  let activeMember = null;

  // Populate birthday days 1-31
  const bdaySelect = document.getElementById('reg-bday');
  if (bdaySelect) {
    for (let d = 1; d <= 31; d += 1) {
      const opt = document.createElement('option');
      opt.value = String(d);
      opt.textContent = String(d);
      bdaySelect.appendChild(opt);
    }
  }

  function showStatus(message, type = 'success') {
    if (!statusBanner) return;
    statusBanner.textContent = message;
    statusBanner.className = `status-banner status-banner--${type}`;
    window.MatleekMotion?.animateReveal(statusBanner, { y: -6, duration: 220 });
  }

  function clearStatus() {
    if (!statusBanner) return;
    statusBanner.className = 'status-banner is-hidden';
    statusBanner.textContent = '';
  }

  function switchTab(mode) {
    const isReg = mode === 'register';
    tabRegister.setAttribute('aria-selected', String(isReg));
    tabLookup.setAttribute('aria-selected', String(!isReg));
    tabRegister.classList.toggle('is-active', isReg);
    tabLookup.classList.toggle('is-active', !isReg);
    panelRegister.hidden = !isReg;
    panelLookup.hidden = isReg;
    window.MatleekMotion?.animateReveal(isReg ? panelRegister : panelLookup, { y: 6, duration: 200 });
    clearStatus();
  }

  tabRegister?.addEventListener('click', () => switchTab('register'));
  tabLookup?.addEventListener('click', () => switchTab('lookup'));

  function renderQrInto(container, payload, sizePx = 132) {
    if (!container || typeof window.qrcode !== 'function') return;
    const qr = window.qrcode(0, 'M');
    qr.addData(payload);
    qr.make();
    const svgMarkup = qr.createSvgTag({ scalable: true, margin: 2 });
    container.innerHTML = svgMarkup;
    const svg = container.querySelector('svg');
    if (svg) {
      svg.setAttribute('width', String(sizePx));
      svg.setAttribute('height', String(sizePx));
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', `رمز QR للعضوية ${activeMember?.customerCode || ''}`);
    }
  }

  function formatDateAr(iso) {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('ar-SA', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return String(iso).slice(0, 10);
    }
  }

  function renderMember(member) {
    activeMember = member;
    try {
      localStorage.setItem(STORAGE_KEY, member.customerCode);
    } catch {
      // Ignore storage quota errors
    }

    gatewaySection.classList.add('is-hidden');
    passSection.classList.remove('is-hidden');
    const passCard = passSection.querySelector('.vip-pass-card');
    if (window.MatleekMotion) {
      window.MatleekMotion.animateReveal(passCard, { y: 10, duration: 340, scale: 0.985 });
      window.MatleekMotion.wireTiltCard(passCard, { maxDeg: 3.5 });
    }

    cardTierBadge.textContent = `${member.progress.tierNameAr} (${member.progress.tierBadgeAr})`;
    cardMemberName.textContent = member.fullName;
    cardCode.textContent = member.customerCode;
    cardPhone.textContent = member.phoneLocal || member.phoneE164;

    btnWaSave.href = member.whatsappCardUrl;

    renderQrInto(qrRenderBox, member.qrToken, 132);
    renderQrInto(qrModalBox, member.qrToken, 220);
    qrModalCode.textContent = member.customerCode;

    // Render rewards
    rewardsList.innerHTML = '';
    if (!member.rewards || member.rewards.length === 0) {
      const p = document.createElement('p');
      p.className = 'section-sub';
      p.textContent = 'ستظهر مكافآتك هنا فور تسجيل الزيارات.';
      rewardsList.appendChild(p);
    } else {
      for (const r of member.rewards) {
        const card = document.createElement('article');
        card.className = `reward-card reward-card--${r.status}`;

        const head = document.createElement('div');
        head.className = 'reward-head';

        const statusPill = document.createElement('span');
        statusPill.className = `reward-status reward-status--${r.status}`;
        statusPill.textContent =
          r.status === 'available'
            ? 'متاحة الآن'
            : r.status === 'redeemed'
            ? 'تم استخدامها'
            : 'منتهية';

        const minMeta = document.createElement('span');
        minMeta.className = 'reward-meta';
        minMeta.textContent = r.minSpendSar > 0 ? `الحد الأدنى للفاتورة: ${r.minSpendSar} ر.س` : 'بدون حد أدنى';

        head.append(statusPill, minMeta);

        const title = document.createElement('h3');
        title.textContent = r.titleAr;

        const desc = document.createElement('p');
        desc.textContent = r.descriptionAr;

        card.append(head, title, desc);
        if (r.status === 'available') {
          card.addEventListener('click', () => {
            rewardsList.querySelectorAll('.reward-card').forEach((c) => c.classList.remove('is-selected'));
            card.classList.add('is-selected');
            showStatus('أبرز كود QR للكاشير قبل الدفع لتطبيق هذه الضيافة فوراً.', 'success');
          });
        }
        if (r.status === 'redeemed' && r.redeemedAt) {
          const usedNote = document.createElement('span');
          usedNote.className = 'field-hint';
          usedNote.textContent = `تاريخ الصرف: ${formatDateAr(r.redeemedAt)}`;
          card.appendChild(usedNote);
        }
        rewardsList.appendChild(card);
      }
      window.MatleekMotion?.staggerChildren(rewardsList, '.reward-card', {
        y: 8,
        stepMs: 42,
        maxBudgetMs: 260,
        duration: 240,
      });
    }

    // Render visits
    visitsList.innerHTML = '';
    if (!member.recentVisits || member.recentVisits.length === 0) {
      const p = document.createElement('p');
      p.className = 'section-sub';
      p.textContent = 'لم تُسجل زيارات بعد — أظهر كود QR للكاشير عند أول طلب لتحصل على موهيتو أو شاي مجاني!';
      visitsList.appendChild(p);
    } else {
      for (const v of member.recentVisits) {
        const row = document.createElement('div');
        row.className = 'visit-row';

        const left = document.createElement('div');
        const ch = v.channel === 'takeaway' ? 'سفري مباشر' : 'داخل الصالة';
        left.innerHTML = `<strong>فاتورة #${v.receiptNumber}</strong> <span class="field-hint">(${ch})</span><div class="field-hint">${formatDateAr(v.createdAt)}</div>`;

        const right = document.createElement('strong');
        right.textContent = `${v.amountSar} ر.س`;

        row.append(left, right);
        visitsList.appendChild(row);
      }
    }
  }

  async function apiJson(url, options) {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'تعذر تنفيذ الطلب حالياً.');
    }
    return data;
  }

  registerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearStatus();

    const fullName = document.getElementById('reg-name').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    const birthDay = document.getElementById('reg-bday').value;
    const birthMonth = document.getElementById('reg-bmonth').value;
    const whatsappOptIn = document.getElementById('reg-optin').checked;

    if (fullName.length < 2) {
      showStatus('يرجى إدخال الاسم الكامل أو اللقب (حرفان على الأقل).', 'error');
      document.getElementById('reg-name').focus();
      return;
    }
    if (!phone) {
      showStatus('يرجى إدخال رقم الجوال السعودي (05XXXXXXXX).', 'error');
      document.getElementById('reg-phone').focus();
      return;
    }

    btnSubmitRegister.disabled = true;
    btnSubmitRegister.textContent = 'جاري إصدار البطاقة...';

    try {
      const refParam = new URLSearchParams(window.location.search).get('src') || 'table_qr';
      const data = await apiJson('/api/vip/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          phone,
          birthDay: birthDay || null,
          birthMonth: birthMonth || null,
          whatsappOptIn,
          referralSource: refParam,
        }),
      });
      renderMember(data.member);
      showStatus(
        data.existing
          ? `أهلاً بعودتك يا ${data.member.fullName}! تم فتح بطاقتك الحالية (${data.member.customerCode}).`
          : `أهلاً بك يا ${data.member.fullName}! صدرت بطاقتك (${data.member.customerCode}) وضيافتك الترحيبية جاهزة.`,
        'success'
      );
    } catch (err) {
      showStatus(err.message, 'error');
    } finally {
      btnSubmitRegister.disabled = false;
      btnSubmitRegister.textContent = 'إصدار بطاقة VIP الآن';
    }
  });

  lookupForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearStatus();
    const raw = document.getElementById('lookup-query').value.trim();
    if (!raw) {
      showStatus('يرجى إدخال رقم الجوال أو رقم العضوية.', 'error');
      document.getElementById('lookup-query').focus();
      return;
    }

    const isCode = /^mtl-/i.test(raw);
    btnSubmitLookup.disabled = true;
    btnSubmitLookup.textContent = 'جاري البحث...';

    try {
      const data = await apiJson('/api/vip/lookup', {
        method: 'POST',
        body: JSON.stringify(isCode ? { customerCode: raw } : { phone: raw }),
      });
      renderMember(data.member);
      showStatus(`تم تحديث وعرض بطاقة ${data.member.fullName}.`, 'success');
    } catch (err) {
      showStatus(err.message, 'error');
    } finally {
      btnSubmitLookup.disabled = false;
      btnSubmitLookup.textContent = 'فتح بطاقتي الرقمية';
    }
  });

  btnCopyCode?.addEventListener('click', async () => {
    if (!activeMember) return;
    try {
      await navigator.clipboard.writeText(activeMember.customerCode);
      showStatus(`تم نسخ رقم العضوية: ${activeMember.customerCode}`, 'success');
    } catch {
      showStatus(`رقم عضويتك: ${activeMember.customerCode}`, 'warn');
    }
  });

  btnRefreshCard?.addEventListener('click', async () => {
    if (!activeMember) return;
    clearStatus();
    try {
      const data = await apiJson('/api/vip/lookup', {
        method: 'POST',
        body: JSON.stringify({ customerCode: activeMember.customerCode }),
      });
      renderMember(data.member);
      showStatus('تم تحديث رصيد الزيارات والمكافآت.', 'success');
    } catch (err) {
      showStatus(err.message, 'error');
    }
  });

  btnSwitchCard?.addEventListener('click', () => {
    activeMember = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    passSection.classList.add('is-hidden');
    gatewaySection.classList.remove('is-hidden');
    switchTab('lookup');
  });

  window.MatleekMotion?.wireDialog(qrModal);
  window.MatleekMotion?.wireMagnetic('#btn-submit-register, #btn-submit-lookup, #btn-wa-save, #btn-enlarge-qr');
  window.MatleekMotion?.wireDesktopCursorHalo();

  btnEnlargeQr?.addEventListener('click', () => {
    if (qrModal && typeof qrModal.showModal === 'function') {
      qrModal.showModal();
    }
  });

  // Auto-load card from ?code=MTL-... or saved localStorage
  (async function bootstrapCard() {
    const urlCode = new URLSearchParams(window.location.search).get('code');
    let savedCode = null;
    try {
      savedCode = localStorage.getItem(STORAGE_KEY);
    } catch {
      savedCode = null;
    }
    const targetCode = urlCode || savedCode;
    if (!targetCode) return;

    try {
      const data = await apiJson('/api/vip/lookup', {
        method: 'POST',
        body: JSON.stringify({ customerCode: targetCode }),
      });
      renderMember(data.member);
    } catch {
      if (savedCode && !urlCode) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // Ignore
        }
      }
    }
  })();
})();
