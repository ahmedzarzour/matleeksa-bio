import { metric } from '@vercel/functions';
import { ensureSchema, getPool, withTransaction } from '../_lib/db.mjs';
import { getCookie, json, readJsonBody } from '../_lib/http.mjs';
import {
  BRANCH_NAME_AR,
  COOLDOWN_HOURS,
  syncMemberStateAndRewards,
} from '../_lib/loyalty.mjs';
import {
  buildStaffCookieHeader,
  createStaffSessionToken,
  normalizeDigits,
  normalizeSaudiPhone,
  parseAndVerifyQrInput,
  STAFF_COOKIE_NAME,
  verifyStaffPin,
  verifyStaffSessionToken,
} from '../_lib/auth.mjs';
import { loadFullMemberProfile } from '../_lib/presenter.mjs';

function getOp(request) {
  const url = new URL(request.url);
  return url.searchParams.get('op') || url.pathname.split('/').pop() || 'me';
}

function getAuthenticatedStaff(request) {
  const token = getCookie(request, STAFF_COOKIE_NAME);
  return verifyStaffSessionToken(token);
}

export async function GET(request) {
  const startedAt = performance.now();
  const op = getOp(request);

  try {
    const staff = getAuthenticatedStaff(request);
    if (op === 'me') {
      if (!staff) return json({ ok: true, authenticated: false });
      return json({ ok: true, authenticated: true, role: staff.role });
    }

    if (!staff) {
      return json({ ok: false, error: 'انتهت جلسة الموظف. يرجى إدخال رمز PIN للمتابعة.' }, 401);
    }

    if (op === 'scan') {
      const url = new URL(request.url);
      const q = url.searchParams.get('q') || '';
      const parsed = parseAndVerifyQrInput(q);

      if (parsed.kind === 'empty') {
        return json({ ok: false, error: 'امسح كود QR أو أدخل رقم الجوال أو رقم العضوية.' }, 400);
      }

      if (parsed.kind === 'forged_qr' || parsed.kind === 'invalid_qr') {
        await ensureSchema();
        await getPool().query(
          `INSERT INTO vip_audit_logs (actor_role, action, details)
           VALUES ($1, 'fraud_blocked', $2::jsonb)`,
          [staff.role, JSON.stringify({ type: parsed.kind, rawInput: q.slice(0, 64) })]
        );
        metric('vip.staff.scan', 1, { outcome: parsed.kind });
        return json({ ok: false, error: parsed.reason, fraudFlag: true }, 400);
      }

      const matches = await withTransaction(async (client) => {
        let rows = [];
        if (parsed.kind === 'verified_qr' || parsed.kind === 'customer_code') {
          const res = await client.query(
            `SELECT * FROM vip_members WHERE customer_code = $1`,
            [parsed.customerCode]
          );
          rows = res.rows;
        } else if (parsed.kind === 'phone_exact') {
          const res = await client.query(
            `SELECT * FROM vip_members WHERE phone_e164 = $1`,
            [parsed.phoneE164]
          );
          rows = res.rows;
        } else if (parsed.kind === 'phone_suffix') {
          const res = await client.query(
            `SELECT * FROM vip_members WHERE RIGHT(phone_e164, $1) = $2 ORDER BY id DESC LIMIT 6`,
            [parsed.suffix.length, parsed.suffix]
          );
          rows = res.rows;
        } else {
          const res = await client.query(
            `SELECT * FROM vip_members WHERE full_name ILIKE $1 ORDER BY id DESC LIMIT 6`,
            [`%${parsed.query}%`]
          );
          rows = res.rows;
        }

        if (rows.length === 1) {
          await syncMemberStateAndRewards(client, rows[0]);
          const profile = await loadFullMemberProfile(client, rows[0].id);
          return { single: profile, candidates: [] };
        }
        return {
          single: null,
          candidates: rows.map((r) => ({
            customerCode: r.customer_code,
            fullName: r.full_name,
            phoneE164: r.phone_e164,
            totalVisits: Number(r.total_visits) || 0,
            currentTier: r.current_tier,
          })),
        };
      });

      if (!matches.single && matches.candidates.length === 0) {
        metric('vip.staff.scan', 1, { outcome: 'not_found' });
        return json({ ok: false, error: 'لم يُعثر على عضو مطابق — تأكد من الرقم أو سجله الآن.' }, 404);
      }

      metric('vip.staff.scan', 1, { outcome: matches.single ? 'matched' : 'multiple' });
      return json({ ok: true, qrVerified: parsed.kind === 'verified_qr', ...matches });
    }

    return json({ ok: false, error: 'العملية غير مدعومة.' }, 404);
  } catch (err) {
    console.error('VIP staff GET error:', err);
    return json({ ok: false, error: 'حدث خطأ في خادم الموظفين.' }, 500);
  } finally {
    metric('vip.staff.duration_ms', performance.now() - startedAt, { op });
  }
}

export async function POST(request) {
  const startedAt = performance.now();
  const op = getOp(request);

  if (op === 'logout') {
    return json(
      { ok: true },
      200,
      { 'Set-Cookie': buildStaffCookieHeader('', 0) }
    );
  }

  if (op === 'login') {
    let outcome = 'success';
    try {
      const body = await readJsonBody(request);
      const matched = verifyStaffPin(body.pin);
      if (!matched) {
        outcome = 'unauthorized';
        return json({ ok: false, error: 'رمز الدخول غير صحيح.' }, 401);
      }
      const token = createStaffSessionToken(matched.role);
      return json(
        { ok: true, role: matched.role, label: matched.label },
        200,
        { 'Set-Cookie': buildStaffCookieHeader(token) }
      );
    } catch (err) {
      outcome = 'error';
      console.error('Staff login error:', err);
      return json({ ok: false, error: 'تعذر التحقق من رمز الدخول.' }, 500);
    } finally {
      metric('vip.staff.login', 1, { outcome });
      metric('vip.staff.duration_ms', performance.now() - startedAt, { op });
    }
  }

  const staff = getAuthenticatedStaff(request);
  if (!staff) {
    return json({ ok: false, error: 'انتهت جلسة الموظف. يرجى تسجيل الدخول أولاً.' }, 401);
  }

  if (op === 'enroll') {
    let outcome = 'success';
    try {
      const body = await readJsonBody(request);
      const fullName = String(body.fullName || '').trim().replace(/\s+/g, ' ');
      const phoneE164 = normalizeSaudiPhone(body.phone || '');
      if (fullName.length < 2 || fullName.length > 60) {
        return json({ ok: false, error: 'يرجى كتابة اسم العميل (حرفان على الأقل).' }, 400);
      }
      if (!phoneE164) {
        return json({ ok: false, error: 'يرجى إدخال رقم جوال سعودي صحيح (05XXXXXXXX).' }, 400);
      }
      const res = await withTransaction(async (client) => {
        const existing = await client.query(
          'SELECT * FROM vip_members WHERE phone_e164 = $1 FOR UPDATE',
          [phoneE164]
        );
        if (existing.rows.length > 0) {
          await syncMemberStateAndRewards(client, existing.rows[0]);
          const profile = await loadFullMemberProfile(client, existing.rows[0].id);
          return { existing: true, member: profile };
        }
        const { rows: seqRows } = await client.query(`SELECT nextval('vip_member_code_seq') AS seq_val`);
        const customerCode = `MTL-${seqRows[0].seq_val}`;
        const { rows: inserted } = await client.query(
          `INSERT INTO vip_members (customer_code, full_name, phone_e164, referral_source, whatsapp_opt_in)
           VALUES ($1, $2, $3, 'cashier_desk', TRUE)
           RETURNING *`,
          [customerCode, fullName, phoneE164]
        );
        await syncMemberStateAndRewards(client, inserted[0]);
        await client.query(
          `INSERT INTO vip_audit_logs (actor_role, action, member_id, details)
           VALUES ($1, 'member_registered', $2, $3::jsonb)`,
          [staff.role, inserted[0].id, JSON.stringify({ customerCode, referralSource: 'cashier_desk' })]
        );
        const profile = await loadFullMemberProfile(client, inserted[0].id);
        return { existing: false, member: profile };
      });
      metric('vip.member.registered', 1, { outcome: res.existing ? 'existing' : 'staff_enroll' });
      return json({ ok: true, existing: res.existing, member: res.member }, res.existing ? 200 : 201);
    } catch (err) {
      outcome = 'error';
      console.error('Staff enroll error:', err);
      return json({ ok: false, error: 'تعذر تسجيل العميل.' }, 500);
    } finally {
      metric('vip.staff.duration_ms', performance.now() - startedAt, { op, outcome });
    }
  }

  if (op === 'visit') {
    let outcome = 'success';
    try {
      const body = await readJsonBody(request);
      const memberId = Number(body.memberId);
      const receiptNumber = normalizeDigits(String(body.receiptNumber || ''))
        .trim()
        .toUpperCase();
      const amountSar = Number(normalizeDigits(String(body.amountSar || '')));
      const channel = body.channel === 'takeaway' ? 'takeaway' : 'dine_in';
      const rewardId = body.rewardId ? Number(body.rewardId) : null;
      const allowCooldownOverride = Boolean(body.managerOverride && staff.role === 'manager');
      const staffLabel = String(body.staffLabel || staff.role).trim().slice(0, 32);

      if (!Number.isInteger(memberId) || memberId <= 0) {
        return json({ ok: false, error: 'معرف العضو غير صالح.' }, 400);
      }
      if (!receiptNumber || receiptNumber.length < 2 || receiptNumber.length > 40) {
        return json({ ok: false, error: 'يرجى إدخال رقم فاتورة الكاشير الصحيح لمنع التكرار.' }, 400);
      }
      if (!Number.isFinite(amountSar) || amountSar <= 0 || amountSar > 25000) {
        return json({ ok: false, error: 'يرجى إدخال مبلغ فاتورة صحيح بالريال السعودي.' }, 400);
      }

      const outcomeData = await withTransaction(async (client) => {
        const { rows: mRows } = await client.query(
          `SELECT * FROM vip_members WHERE id = $1 FOR UPDATE`,
          [memberId]
        );
        if (!mRows.length) {
          return { status: 404, error: 'العضو غير موجود.' };
        }
        const member = mRows[0];

        // Anti-fraud: Cooldown check (4 hours between visits unless manager overrides)
        if (member.last_visit_at && !allowCooldownOverride) {
          const diffMs = Date.now() - new Date(member.last_visit_at).getTime();
          if (diffMs < COOLDOWN_HOURS * 60 * 60 * 1000) {
            const minsLeft = Math.max(1, Math.ceil((COOLDOWN_HOURS * 3600000 - diffMs) / 60000));
            await client.query(
              `INSERT INTO vip_audit_logs (actor_role, action, member_id, details)
               VALUES ($1, 'fraud_blocked', $2, $3::jsonb)`,
              [staff.role, member.id, JSON.stringify({ reason: 'cooldown_4h', minsLeft, receiptNumber })]
            );
            return {
              status: 409,
              error: `لا يمكن تسجيل زيارتين متتاليتين خلال ${COOLDOWN_HOURS} ساعات (متبقي ${minsLeft} دقيقة) لمنع تقسيم الفاتورة.`,
            };
          }
        }

        // Anti-fraud: Ensure unique receipt number BEFORE mutating state
        const { rows: dupRows } = await client.query(
          `SELECT id FROM vip_visits WHERE receipt_number = $1`,
          [receiptNumber]
        );
        if (dupRows.length > 0) {
          await client.query(
            `INSERT INTO vip_audit_logs (actor_role, action, member_id, details)
             VALUES ($1, 'fraud_blocked', $2, $3::jsonb)`,
            [staff.role, member.id, JSON.stringify({ reason: 'duplicate_receipt', receiptNumber })]
          );
          return {
            status: 409,
            error: `رقم الفاتورة (${receiptNumber}) مسجل مسبقاً — لا يمكن استخدام الفاتورة أكثر من مرة.`,
          };
        }

        // Record visit
        const { rows: vRows } = await client.query(
          `INSERT INTO vip_visits (member_id, receipt_number, amount_sar, channel, staff_id)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING *`,
          [member.id, receiptNumber, amountSar.toFixed(2), channel, staffLabel]
        );
        const visitRow = vRows[0];

        // Optional atomic single-use reward redemption
        let redeemedReward = null;
        if (rewardId) {
          const { rows: rRows } = await client.query(
            `SELECT * FROM vip_rewards WHERE id = $1 AND member_id = $2 FOR UPDATE`,
            [rewardId, member.id]
          );
          if (!rRows.length || rRows[0].status !== 'available') {
            throw new Error('REWARD_NOT_AVAILABLE');
          }
          if (amountSar < Number(rRows[0].min_spend_sar)) {
            throw new Error(`REWARD_MIN_SPEND:${rRows[0].min_spend_sar}`);
          }
          const { rows: updatedR } = await client.query(
            `UPDATE vip_rewards
             SET status = 'redeemed', redeemed_at = NOW(), redeemed_visit_id = $2, redeemed_by = $3
             WHERE id = $1 AND status = 'available'
             RETURNING *`,
            [rewardId, visitRow.id, staffLabel]
          );
          redeemedReward = updatedR[0];

          await client.query(
            `INSERT INTO vip_audit_logs (actor_role, action, member_id, details)
             VALUES ($1, 'reward_redeemed', $2, $3::jsonb)`,
            [
              staff.role,
              member.id,
              JSON.stringify({ rewardCode: redeemedReward.reward_code, receiptNumber, visitId: visitRow.id }),
            ]
          );
        }

        // Update counters + refresh tier & newly earned rewards
        const { rows: updatedMemberRows } = await client.query(
          `UPDATE vip_members
           SET total_visits = total_visits + 1,
               total_spend = total_spend + $2,
               last_visit_at = NOW(),
               updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [member.id, amountSar.toFixed(2)]
        );

        await syncMemberStateAndRewards(client, updatedMemberRows[0]);
        await client.query(
          `INSERT INTO vip_audit_logs (actor_role, action, member_id, details)
           VALUES ($1, 'visit_recorded', $2, $3::jsonb)`,
          [
            staff.role,
            member.id,
            JSON.stringify({
              receiptNumber,
              amountSar,
              channel,
              redeemedRewardCode: redeemedReward?.reward_code || null,
            }),
          ]
        );

        const profile = await loadFullMemberProfile(client, member.id);
        return { status: 200, profile, visitRow, redeemedReward };
      });

      if (outcomeData.error) {
        outcome = 'rejected';
        return json({ ok: false, error: outcomeData.error }, outcomeData.status);
      }

      const { profile, redeemedReward } = outcomeData;
      const nextAvailable = profile.rewards.find((r) => r.status === 'available');
      const waConfirmLines = [
        `حياك الله يا ${profile.fullName} في مطعم متليك (${BRANCH_NAME_AR})`,
        `تم تسجيل زيارتك بنجاح — فاتورة #${receiptNumber} بقيمة ${amountSar.toFixed(0)} ر.س.`,
        redeemedReward ? `تم تطبيق مكافأتك: ${redeemedReward.title_ar}` : null,
        `رصيد زياراتك الحالي: ${profile.totalVisits} | مستواك: ${profile.progress.tierNameAr}`,
        nextAvailable ? `مكافأتك القادمة المتاحة: ${nextAvailable.titleAr}` : null,
        `بطاقتك: https://matleeksa.vercel.app/vip/?code=${encodeURIComponent(profile.customerCode)}`,
      ].filter(Boolean);

      const cleanGuestDigits = profile.phoneE164.replace(/\D/g, '');
      const whatsappNotifyGuestUrl = `https://wa.me/${cleanGuestDigits}?text=${encodeURIComponent(waConfirmLines.join('\n'))}`;

      metric('vip.visit.recorded', 1, { outcome: 'success', tier: profile.progress.tierCode });
      return json({
        ok: true,
        member: profile,
        redeemedRewardTitleAr: redeemedReward?.title_ar || null,
        whatsappNotifyGuestUrl,
      });
    } catch (err) {
      outcome = 'error';
      if (err?.message === 'REWARD_NOT_AVAILABLE') {
        return json({ ok: false, error: 'هذه المكافأة مستخدمة مسبقاً أو منتهية الصلاحية.' }, 409);
      }
      if (err?.message?.startsWith('REWARD_MIN_SPEND:')) {
        const minSpend = err.message.split(':')[1];
        return json({ ok: false, error: `هذه المكافأة تتطلب فاتورة لا تقل عن ${minSpend} ر.س.` }, 400);
      }
      if (err?.code === '23505') {
        return json({ ok: false, error: 'رقم الفاتورة مسجل مسبقاً — يرجى التحقق.' }, 409);
      }
      console.error('VIP visit POST error:', err);
      return json({ ok: false, error: 'حدث خطأ أثناء تسجيل الزيارة.' }, 500);
    } finally {
      metric('vip.staff.duration_ms', performance.now() - startedAt, { op, outcome });
    }
  }

  return json({ ok: false, error: 'طلب غير مدعوم.' }, 404);
}
