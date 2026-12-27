import { formatSaudiLocal, signQrToken } from './auth.mjs';
import { BRANCH_NAME_AR, buildProgressInfo, COOLDOWN_HOURS } from './loyalty.mjs';

export function buildCooldownStatus(lastVisitAt, now = new Date()) {
  if (!lastVisitAt) {
    return { active: false, remainingMinutes: 0, messageAr: 'جاهز لتسجيل الزيارة' };
  }
  const diffMs = now.getTime() - new Date(lastVisitAt).getTime();
  const cooldownMs = COOLDOWN_HOURS * 60 * 60 * 1000;
  if (diffMs >= cooldownMs) {
    return { active: false, remainingMinutes: 0, messageAr: 'جاهز لتسجيل الزيارة' };
  }
  const remainingMinutes = Math.max(1, Math.ceil((cooldownMs - diffMs) / 60000));
  const hours = Math.floor(remainingMinutes / 60);
  const mins = remainingMinutes % 60;
  const label = hours > 0 ? `${hours} س ${mins} د` : `${mins} دقيقة`;
  return {
    active: true,
    remainingMinutes,
    messageAr: `فترة الحماية نشطة (${label} متبقية بين زيارتين — لتقسيم الفواتير يلزم صلاحية المدير)`,
  };
}

export async function loadFullMemberProfile(client, memberId) {
  const { rows: members } = await client.query(
    `SELECT * FROM vip_members WHERE id = $1`,
    [memberId]
  );
  if (!members.length) return null;
  const m = members[0];

  const { rows: rewards } = await client.query(
    `SELECT id, reward_code, title_ar, description_ar, min_spend_sar, max_discount_sar, status, earned_at, expires_at, redeemed_at
     FROM vip_rewards
     WHERE member_id = $1
     ORDER BY
       CASE status WHEN 'available' THEN 0 WHEN 'redeemed' THEN 1 ELSE 2 END,
       id ASC`,
    [memberId]
  );

  const { rows: visits } = await client.query(
    `SELECT id, receipt_number, amount_sar, channel, staff_id, created_at
     FROM vip_visits
     WHERE member_id = $1
     ORDER BY created_at DESC
     LIMIT 10`,
    [memberId]
  );

  const qrToken = signQrToken(m.customer_code);
  const progress = buildProgressInfo(m);
  const availableRewards = rewards.filter((r) => r.status === 'available');
  const nextRewardText = availableRewards[0]
    ? availableRewards[0].title_ar
    : 'تستمر ضيافتك التراكمية عند وصولك للزيارة أو المستوى التالي';

  const waWelcomeMsg = [
    `يا هلا بك يا ${m.full_name} في نادي أصدقاء متليك VIP`,
    `رقم العضوية: ${m.customer_code}`,
    `المستوى: ${progress.tierNameAr}`,
    `المكافأة المتاحة: ${nextRewardText}`,
    `رابط بطاقتك: https://matleeksa.vercel.app/vip/?code=${encodeURIComponent(m.customer_code)}`,
  ].join('\n');

  return {
    id: m.id,
    customerCode: m.customer_code,
    fullName: m.full_name,
    phoneLocal: formatSaudiLocal(m.phone_e164),
    phoneE164: m.phone_e164,
    birthDay: m.birth_day,
    birthMonth: m.birth_month,
    totalVisits: Number(m.total_visits) || 0,
    totalSpendSar: Number(m.total_spend) || 0,
    lastVisitAt: m.last_visit_at,
    createdAt: m.created_at,
    branchAr: BRANCH_NAME_AR,
    qrToken,
    progress,
    cooldown: buildCooldownStatus(m.last_visit_at),
    rewards: rewards.map((r) => ({
      id: r.id,
      rewardCode: r.reward_code,
      titleAr: r.title_ar,
      descriptionAr: r.description_ar,
      minSpendSar: Number(r.min_spend_sar) || 0,
      maxDiscountSar: r.max_discount_sar != null ? Number(r.max_discount_sar) : null,
      status: r.status,
      earnedAt: r.earned_at,
      expiresAt: r.expires_at,
      redeemedAt: r.redeemed_at,
    })),
    recentVisits: visits.map((v) => ({
      id: v.id,
      receiptNumber: v.receipt_number,
      amountSar: Number(v.amount_sar),
      channel: v.channel,
      staffId: v.staff_id,
      createdAt: v.created_at,
    })),
    whatsappCardUrl: `https://wa.me/966534289723?text=${encodeURIComponent(waWelcomeMsg)}`,
  };
}
