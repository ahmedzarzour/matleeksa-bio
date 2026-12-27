import crypto from 'node:crypto';

export const STAFF_COOKIE_NAME = 'matleek_staff_session';
const SESSION_TTL_SEC = 12 * 60 * 60;

function getSecret() {
  const secret = process.env.VIP_QR_SECRET;
  if (!secret) {
    throw new Error('VIP_QR_SECRET environment variable is missing.');
  }
  return secret;
}

/**
 * Converts Arabic-Indic digits (٠-٩ and ۰-۹) to ASCII 0-9.
 */
export function normalizeDigits(raw = '') {
  return String(raw)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/**
 * Normalizes Saudi mobile numbers to strict +9665XXXXXXXX format, or returns null if invalid.
 */
export function normalizeSaudiPhone(raw) {
  const digits = normalizeDigits(raw).replace(/\D/g, '');
  if (/^05\d{8}$/.test(digits)) return `+966${digits.slice(1)}`;
  if (/^5\d{8}$/.test(digits)) return `+966${digits}`;
  if (/^9665\d{8}$/.test(digits)) return `+${digits}`;
  if (/^009665\d{8}$/.test(digits)) return `+${digits.slice(2)}`;
  return null;
}

/**
 * Formats +9665XXXXXXXX nicely as 05X XXX XXXX for UI display.
 */
export function formatSaudiLocal(e164) {
  if (!e164 || !e164.startsWith('+966')) return e164 || '';
  const local = `0${e164.slice(4)}`;
  return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

/**
 * Creates a cryptographically signed QR payload: MTLVIP1:<customerCode>:<hmac16>
 */
export function signQrToken(customerCode) {
  const code = String(customerCode).trim().toUpperCase();
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(`qr:${code}`)
    .digest('base64url')
    .slice(0, 16);
  return `MTLVIP1:${code}:${sig}`;
}

/**
 * Verifies a scanned QR token or accepts legacy URL query parameters if signed.
 */
export function parseAndVerifyQrInput(rawInput) {
  const trimmed = normalizeDigits(String(rawInput || '')).trim();
  if (!trimmed) return { kind: 'empty' };

  // Support URL containing ?token=MTLVIP1:... or ?code=MTL-...
  let candidate = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      candidate = url.searchParams.get('token') || url.searchParams.get('code') || trimmed;
    } catch {
      // Keep raw input
    }
  }

  if (candidate.startsWith('MTLVIP1:')) {
    const parts = candidate.split(':');
    if (parts.length !== 3) {
      return { kind: 'invalid_qr', reason: 'صيغة رمز QR غير مكتملة أو غير صالحة.' };
    }
    const [, code, providedSig] = parts;
    const expectedFull = signQrToken(code);
    const expectedSig = expectedFull.split(':')[2];
    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { kind: 'forged_qr', code, reason: 'تنبيه: توقيع بطاقة الـ QR غير متطابق أو مزوّر.' };
    }
    return { kind: 'verified_qr', customerCode: code };
  }

  const normalizedPhone = normalizeSaudiPhone(candidate);
  if (normalizedPhone) {
    return { kind: 'phone_exact', phoneE164: normalizedPhone };
  }

  const cleanCode = candidate.toUpperCase();
  if (/^MTL-\d{4,}$/.test(cleanCode)) {
    return { kind: 'customer_code', customerCode: cleanCode };
  }

  const digitsOnly = candidate.replace(/\D/g, '');
  if (/^\d{4,9}$/.test(digitsOnly)) {
    return { kind: 'phone_suffix', suffix: digitsOnly };
  }

  return { kind: 'search_text', query: candidate };
}

function timingEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Cashier or Manager PIN against environment variables.
 */
export function verifyStaffPin(pinInput) {
  const cleanPin = normalizeDigits(String(pinInput || '')).trim();
  const managerPin = (process.env.VIP_MANAGER_PIN || '').trim();
  const cashierPin = (process.env.VIP_CASHIER_PIN || '').trim();

  if (managerPin && timingEqualStr(cleanPin, managerPin)) {
    return { role: 'manager', label: 'مدير الصالة' };
  }
  if (cashierPin && timingEqualStr(cleanPin, cashierPin)) {
    return { role: 'cashier', label: 'الكاشير' };
  }
  return null;
}

/**
 * Creates signed session token for HTTP-only cookie.
 */
export function createStaffSessionToken(role) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const payload = Buffer.from(JSON.stringify({ role, exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(`staff:${payload}`)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyStaffSessionToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  try {
    const expected = crypto
      .createHmac('sha256', getSecret())
      .update(`staff:${payload}`)
      .digest('base64url');
    if (!timingEqualStr(sig, expected)) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded.exp !== 'number' || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (decoded.role !== 'cashier' && decoded.role !== 'manager') return null;
    return { role: decoded.role, exp: decoded.exp };
  } catch {
    return null;
  }
}

export function buildStaffCookieHeader(token, maxAgeSec = SESSION_TTL_SEC) {
  return `${STAFF_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${maxAgeSec}`;
}
