import { metric } from '@vercel/functions';
import { ensureSchema, getPool, withTransaction } from '../_lib/db.mjs';
import { getCookie, json, readJsonBody } from '../_lib/http.mjs';
import { STAFF_COOKIE_NAME, verifyStaffSessionToken } from '../_lib/auth.mjs';
import { TIER_CONFIG, WINBACK_DAYS } from '../_lib/loyalty.mjs';

function getOp(request) {
  const url = new URL(request.url);
  return url.searchParams.get('op') || url.pathname.split('/').pop() || 'overview';
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request) {
  const startedAt = performance.now();
  const op = getOp(request);
  const staff = verifyStaffSessionToken(getCookie(request, STAFF_COOKIE_NAME));

  if (!staff || staff.role !== 'manager') {
    return json({ ok: false, error: 'هذه اللوحة متاحة لرمز المدير (Manager PIN) فقط.' }, 403);
  }

  try {
    await ensureSchema();
    const pool = getPool();

    if (op === 'export') {
      const { rows } = await pool.query(`
        SELECT customer_code, full_name, phone_e164, current_tier, total_visits, total_spend,
               referral_source, birth_day, birth_month, last_visit_at, created_at
        FROM vip_members
        ORDER BY id DESC
      `);
      const header = [
        'Customer ID',
        'Full Name',
        'Phone E164',
        'Tier',
        'Total Visits',
        'Total Spend (SAR)',
        'Source',
        'Birth Day',
        'Birth Month',
        'Last Visit At',
        'Registered At',
      ];
      const csvLines = [
        header.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [
            r.customer_code,
            r.full_name,
            r.phone_e164,
            r.current_tier,
            r.total_visits,
            r.total_spend,
            r.referral_source,
            r.birth_day || '',
            r.birth_month || '',
            r.last_visit_at ? new Date(r.last_visit_at).toISOString() : '',
            new Date(r.created_at).toISOString(),
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ];
      // UTF-8 BOM for clean Arabic rendering in Excel & Power BI
      const body = `\uFEFF${csvLines.join('\r\n')}`;
      metric('vip.admin.export', 1, { outcome: 'success' });
      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="matleek-vip-members.csv"',
          'Cache-Control': 'no-store',
        },
      });
    }

    const [
      { rows: kpiRows },
      { rows: tierRows },
      { rows: recentVisits },
      { rows: winbackMembers },
      { rows: auditAlerts },
    ] = await Promise.all([
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM vip_members) AS total_members,
          (SELECT COUNT(*)::int FROM vip_members WHERE total_visits >= 2) AS repeat_members,
          (SELECT COUNT(*)::int FROM vip_visits) AS total_visits,
          (SELECT COALESCE(SUM(amount_sar), 0)::numeric(10,2) FROM vip_visits) AS total_revenue,
          (SELECT COUNT(*)::int FROM vip_rewards WHERE status = 'redeemed') AS redeemed_rewards
      `),
      pool.query(`
        SELECT current_tier, COUNT(*)::int AS cnt
        FROM vip_members
        GROUP BY current_tier
      `),
      pool.query(`
        SELECT v.receipt_number, v.amount_sar, v.channel, v.staff_id, v.created_at,
               m.customer_code, m.full_name, m.current_tier
        FROM vip_visits v
        JOIN vip_members m ON m.id = v.member_id
        ORDER BY v.created_at DESC
        LIMIT 12
      `),
      pool.query(
        `SELECT customer_code, full_name, phone_e164, total_visits, total_spend, current_tier, last_visit_at
         FROM vip_members
         WHERE (last_visit_at IS NOT NULL AND last_visit_at < NOW() - ($1::text || ' days')::interval)
            OR (last_visit_at IS NULL AND created_at < NOW() - INTERVAL '7 days')
         ORDER BY COALESCE(last_visit_at, created_at) ASC
         LIMIT 20`,
        [WINBACK_DAYS]
      ),
      pool.query(`
        SELECT id, actor_role, action, member_id, details, created_at
        FROM vip_audit_logs
        WHERE action IN ('fraud_blocked', 'tier_upgraded', 'reward_redeemed')
        ORDER BY created_at DESC
        LIMIT 15
      `),
    ]);

    const kpi = kpiRows[0] || {};
    const totalMembers = Number(kpi.total_members) || 0;
    const repeatMembers = Number(kpi.repeat_members) || 0;
    const totalVisits = Number(kpi.total_visits) || 0;
    const totalRevenueSar = Number(kpi.total_revenue) || 0;

    metric('vip.admin.overview', 1, { outcome: 'success' });
    return json({
      ok: true,
      kpis: {
        totalMembers,
        repeatMembers,
        repeatRatePct: totalMembers > 0 ? Math.round((repeatMembers / totalMembers) * 100) : 0,
        totalVisits,
        totalRevenueSar,
        averageTicketSar: totalVisits > 0 ? Math.round(totalRevenueSar / totalVisits) : 0,
        redeemedRewards: Number(kpi.redeemed_rewards) || 0,
      },
      tiers: ['member', 'silver', 'gold', 'vip'].map((code) => ({
        code,
        nameAr: TIER_CONFIG[code].nameAr,
        count: tierRows.find((t) => t.current_tier === code)?.cnt || 0,
      })),
      recentVisits: recentVisits.map((v) => ({
        receiptNumber: v.receipt_number,
        amountSar: Number(v.amount_sar),
        channel: v.channel,
        staffId: v.staff_id,
        createdAt: v.created_at,
        customerCode: v.customer_code,
        fullName: v.full_name,
        tierNameAr: TIER_CONFIG[v.current_tier]?.nameAr || v.current_tier,
      })),
      winbackMembers: winbackMembers.map((m) => {
        const cleanDigits = String(m.phone_e164 || '').replace(/\D/g, '');
        const msg = `مشتاقين لطلتكم في مطعم متليك يا ${m.full_name}! من زمان ما جمعتنا سفرتكم، حياكم هذا الأسبوع ولكم فتة ورق عنب أو لحم بعجين ضيافة خاصة على حسابنا عند زيارتكم لفرع الروضة (صالحة 7 أيام).`;
        return {
          customerCode: m.customer_code,
          fullName: m.full_name,
          phoneE164: m.phone_e164,
          totalVisits: Number(m.total_visits) || 0,
          totalSpendSar: Number(m.total_spend) || 0,
          tierNameAr: TIER_CONFIG[m.current_tier]?.nameAr || m.current_tier,
          lastVisitAt: m.last_visit_at,
          winbackWhatsAppUrl: `https://wa.me/${cleanDigits}?text=${encodeURIComponent(msg)}`,
        };
      }),
      auditAlerts,
    });
  } catch (err) {
    console.error('VIP admin error:', err);
    return json({ ok: false, error: 'تعذر تحميل لوحة الإدارة.' }, 500);
  } finally {
    metric('vip.admin.duration_ms', performance.now() - startedAt, { op });
  }
}

export async function POST(request) {
  const startedAt = performance.now();
  const op = getOp(request);
  const staff = verifyStaffSessionToken(getCookie(request, STAFF_COOKIE_NAME));

  if (!staff || staff.role !== 'manager') {
    return json({ ok: false, error: 'هذا الإجراء متاح لرمز المدير فقط.' }, 403);
  }

  if (op === 'delete') {
    try {
      const body = await readJsonBody(request);
      const customerCode = String(body.customerCode || '').trim().toUpperCase();
      if (!/^MTL-\d{4,}$/.test(customerCode)) {
        return json({ ok: false, error: 'رقم العضوية غير صالح.' }, 400);
      }

      const deleted = await withTransaction(async (client) => {
        const { rows: mRows } = await client.query(
          'SELECT id, customer_code, full_name FROM vip_members WHERE customer_code = $1 FOR UPDATE',
          [customerCode]
        );
        if (!mRows.length) return null;
        const m = mRows[0];
        await client.query('DELETE FROM vip_audit_logs WHERE member_id = $1', [m.id]);
        await client.query('DELETE FROM vip_members WHERE id = $1', [m.id]);
        const { rows: cntRows } = await client.query('SELECT COUNT(*)::int AS cnt FROM vip_members');
        if (cntRows[0].cnt === 0) {
          await client.query(`DELETE FROM vip_audit_logs WHERE details::text LIKE '%TEST-%' OR details::text LIKE '%FAKE_SIGNATURE%'`);
          await client.query('ALTER SEQUENCE vip_member_code_seq RESTART WITH 1001');
        }
        return m;
      });

      if (!deleted) {
        return json({ ok: false, error: 'العضو غير موجود.' }, 404);
      }
      metric('vip.admin.delete_member', 1, { outcome: 'success' });
      return json({ ok: true, deletedCustomerCode: deleted.customer_code });
    } catch (err) {
      console.error('VIP admin delete error:', err);
      return json({ ok: false, error: 'تعذر حذف العضو.' }, 500);
    } finally {
      metric('vip.admin.duration_ms', performance.now() - startedAt, { op });
    }
  }

  return json({ ok: false, error: 'عملية إدارية غير مدعومة.' }, 404);
}
