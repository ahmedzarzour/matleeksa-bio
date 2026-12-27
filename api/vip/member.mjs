import { metric } from '@vercel/functions';
import { ensureSchema, getPool, withTransaction } from '../_lib/db.mjs';
import { getClientIp, json, readJsonBody } from '../_lib/http.mjs';
import { normalizeDigits, normalizeSaudiPhone } from '../_lib/auth.mjs';
import { syncMemberStateAndRewards } from '../_lib/loyalty.mjs';
import { loadFullMemberProfile } from '../_lib/presenter.mjs';

function getOp(request) {
  const url = new URL(request.url);
  const op = url.searchParams.get('op');
  if (op) return op;
  if (url.pathname.endsWith('/health')) return 'health';
  if (url.pathname.endsWith('/register')) return 'register';
  if (url.pathname.endsWith('/lookup')) return 'lookup';
  return 'health';
}

export async function GET(request) {
  const startedAt = performance.now();
  const op = getOp(request);
  if (op !== 'health') {
    return json({ ok: false, error: 'طريقة الطلب غير مدعومة لهذا المسار.' }, 405);
  }
  try {
    await ensureSchema();
    const { rows } = await getPool().query('SELECT NOW() AS db_time');
    metric('vip.health.check', 1, { outcome: 'success' });
    return json({ ok: true, service: 'matleek-vip', dbTime: rows[0]?.db_time });
  } catch (err) {
    console.error('VIP health check failed:', err);
    metric('vip.health.check', 1, { outcome: 'error' });
    return json({ ok: false, error: 'تعذر الاتصال بقاعدة البيانات حالياً.' }, 500);
  } finally {
    metric('vip.member.duration_ms', performance.now() - startedAt, { op });
  }
}

export async function POST(request) {
  const startedAt = performance.now();
  const op = getOp(request);

  if (op === 'lookup') {
    let outcome = 'success';
    try {
      const body = await readJsonBody(request);
      const rawPhone = body.phone ? normalizeSaudiPhone(body.phone) : null;
      const rawCode = body.customerCode
        ? normalizeDigits(String(body.customerCode)).trim().toUpperCase()
        : null;

      if (!rawPhone && (!rawCode || !/^MTL-\d{4,}$/.test(rawCode))) {
        outcome = 'invalid';
        return json(
          { ok: false, error: 'يرجى إدخال رقم جوال سعودي صحيح (05XXXXXXXX) أو رقم العضوية (MTL-XXXX).' },
          400
        );
      }

      const profile = await withTransaction(async (client) => {
        const { rows } = rawPhone
          ? await client.query('SELECT * FROM vip_members WHERE phone_e164 = $1 FOR UPDATE', [rawPhone])
          : await client.query('SELECT * FROM vip_members WHERE customer_code = $1 FOR UPDATE', [rawCode]);
        if (!rows.length) return null;
        await syncMemberStateAndRewards(client, rows[0]);
        return loadFullMemberProfile(client, rows[0].id);
      });

      if (!profile) {
        outcome = 'not_found';
        return json(
          { ok: false, error: 'لم نجد عضوية مسجلة بهذه البيانات. يمكنك التسجيل مجاناً في ثوانٍ.' },
          404
        );
      }
      return json({ ok: true, existing: true, member: profile });
    } catch (err) {
      outcome = 'error';
      console.error('VIP lookup error:', err);
      return json({ ok: false, error: 'حدث خطأ أثناء البحث عن البطاقة.' }, 500);
    } finally {
      metric('vip.member.lookup', 1, { outcome });
      metric('vip.member.duration_ms', performance.now() - startedAt, { op });
    }
  }

  if (op === 'register') {
    let outcome = 'success';
    try {
      const body = await readJsonBody(request);
      const fullName = String(body.fullName || '').trim().replace(/\s+/g, ' ');
      const phoneE164 = normalizeSaudiPhone(body.phone || '');
      const whatsappOptIn = body.whatsappOptIn !== false;
      const referralSource = String(body.referralSource || 'table_qr').slice(0, 40);
      const favoriteCategory = String(body.favoriteCategory || 'dine_in').slice(0, 40);

      let birthDay = body.birthDay ? Number(normalizeDigits(String(body.birthDay))) : null;
      let birthMonth = body.birthMonth ? Number(normalizeDigits(String(body.birthMonth))) : null;
      if (birthDay && (!Number.isInteger(birthDay) || birthDay < 1 || birthDay > 31)) birthDay = null;
      if (birthMonth && (!Number.isInteger(birthMonth) || birthMonth < 1 || birthMonth > 12)) birthMonth = null;
      if (!birthDay || !birthMonth) {
        birthDay = null;
        birthMonth = null;
      }

      if (fullName.length < 2 || fullName.length > 60) {
        outcome = 'invalid';
        return json({ ok: false, error: 'يرجى كتابة الاسم بشكل صحيح (حرفان على الأقل).' }, 400);
      }
      if (!phoneE164) {
        outcome = 'invalid';
        return json({ ok: false, error: 'يرجى إدخال رقم جوال سعودي صحيح يبدأ بـ 05.' }, 400);
      }
      if (!whatsappOptIn) {
        outcome = 'invalid';
        return json({ ok: false, error: 'يلزم الموافقة على استقبال بطاقة العضوية وإشعارات الضيافة عبر واتساب.' }, 400);
      }

      const clientIp = getClientIp(request);

      const result = await withTransaction(async (client) => {
        const existing = await client.query(
          'SELECT * FROM vip_members WHERE phone_e164 = $1 FOR UPDATE',
          [phoneE164]
        );
        if (existing.rows.length > 0) {
          await syncMemberStateAndRewards(client, existing.rows[0]);
          const profile = await loadFullMemberProfile(client, existing.rows[0].id);
          return { existing: true, member: profile };
        }

        // Anti-fraud rate cap per IP/24h (allows family table sharing, blocks abuse)
        if (clientIp !== 'unknown') {
          const { rows: ipRows } = await client.query(
            `SELECT COUNT(*)::int AS cnt
             FROM vip_audit_logs
             WHERE action = 'member_registered'
               AND details->>'ip' = $1
               AND created_at > NOW() - INTERVAL '24 hours'`,
            [clientIp]
          );
          if ((ipRows[0]?.cnt || 0) >= 6) {
            return { rateLimited: true };
          }
        }

        const { rows: seqRows } = await client.query(`SELECT nextval('vip_member_code_seq') AS seq_val`);
        const customerCode = `MTL-${seqRows[0].seq_val}`;

        const { rows: inserted } = await client.query(
          `INSERT INTO vip_members (
            customer_code, full_name, phone_e164, birth_day, birth_month, favorite_category, referral_source, whatsapp_opt_in
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING *`,
          [customerCode, fullName, phoneE164, birthDay, birthMonth, favoriteCategory, referralSource, true]
        );

        const memberRow = inserted[0];
        await syncMemberStateAndRewards(client, memberRow);
        await client.query(
          `INSERT INTO vip_audit_logs (actor_role, action, member_id, details)
           VALUES ('customer', 'member_registered', $1, $2::jsonb)`,
          [memberRow.id, JSON.stringify({ customerCode, referralSource, ip: clientIp })]
        );

        const profile = await loadFullMemberProfile(client, memberRow.id);
        return { existing: false, member: profile };
      });

      if (result.rateLimited) {
        outcome = 'rate_limited';
        return json(
          { ok: false, error: 'تم بلوغ الحد اليومي للتسجيل من هذا الاتصال، يرجى التسجيل عبر الكاشير.' },
          429
        );
      }

      return json({ ok: true, existing: result.existing, member: result.member }, result.existing ? 200 : 201);
    } catch (err) {
      outcome = 'error';
      console.error('VIP register error:', err);
      return json({ ok: false, error: 'تعذر إتمام التسجيل حالياً، حاول مرة أخرى.' }, 500);
    } finally {
      metric('vip.member.registered', 1, { outcome });
      metric('vip.member.duration_ms', performance.now() - startedAt, { op });
    }
  }

  return json({ ok: false, error: 'العملية غير معروفة.' }, 404);
}
