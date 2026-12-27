export const COOLDOWN_HOURS = 4;
export const WINBACK_DAYS = 30;
export const BRANCH_NAME_AR = 'فرع حي الروضة — الرياض';

export const TIER_CONFIG = {
  member: {
    code: 'member',
    nameAr: 'ضيف متليك',
    badgeAr: 'MEMBER',
    order: 1,
    minVisits: 0,
    minSpend: 0,
    nextTier: 'silver',
    nextVisitsRequired: 3,
    nextSpendRequired: 600,
    perksSummaryAr: 'ضيافة ترحيبية بالزيارة الأولى + أم علي أو كنافة بالزيارة الثانية',
  },
  silver: {
    code: 'silver',
    nameAr: 'العضو الفضي',
    badgeAr: 'SILVER',
    order: 2,
    minVisits: 3,
    minSpend: 600,
    nextTier: 'gold',
    nextVisitsRequired: 6,
    nextSpendRequired: 1500,
    perksSummaryAr: 'مقبلات مجانية مختارة + خصم 15% مسقوف بحد 40 ر.س في الزيارة الرابعة',
  },
  gold: {
    code: 'gold',
    nameAr: 'العضو الذهبي',
    badgeAr: 'GOLD',
    order: 3,
    minVisits: 6,
    minSpend: 1500,
    nextTier: 'vip',
    nextVisitsRequired: 10,
    nextSpendRequired: 3000,
    perksSummaryAr: 'مكس موهيتو أو أم علي في كل زيارة (≥ 180 ر.س) + هدية ميلاد 45 ر.س',
  },
  vip: {
    code: 'vip',
    nameAr: 'نخبة متليك VIP',
    badgeAr: 'MATLEEK VIP',
    order: 4,
    minVisits: 10,
    minSpend: 3000,
    nextTier: null,
    nextVisitsRequired: null,
    nextSpendRequired: null,
    perksSummaryAr: 'أولوية حجز بارتشنات العوائل بالويكند + ضيافة عائلية في كل زيارة (≥ 220 ر.س)',
  },
};

export function computeTier(totalVisits, totalSpend) {
  const visits = Number(totalVisits) || 0;
  const spend = Number(totalSpend) || 0;
  if (visits >= 10 || spend >= 3000) return 'vip';
  if (visits >= 6 || spend >= 1500) return 'gold';
  if (visits >= 3 || spend >= 600) return 'silver';
  return 'member';
}

export function isWithinBirthdayWindow(birthDay, birthMonth, now = new Date()) {
  if (!birthDay || !birthMonth) return false;
  // Compare against Riyadh UTC+3 date
  const riyadhMs = now.getTime() + 3 * 60 * 60 * 1000;
  const riyadhNow = new Date(riyadhMs);
  const year = riyadhNow.getUTCFullYear();
  const candidates = [year - 1, year, year + 1].map((y) =>
    Date.UTC(y, Number(birthMonth) - 1, Number(birthDay))
  );
  const todayUtc = Date.UTC(
    riyadhNow.getUTCFullYear(),
    riyadhNow.getUTCMonth(),
    riyadhNow.getUTCDate()
  );
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  return candidates.some((ts) => Math.abs(todayUtc - ts) <= sevenDaysMs);
}

/**
 * Synchronizes tier and unlocks profit-safe rewards inside an active DB transaction.
 * Only high-margin active Matleek menu items + capped discounts are used.
 */
export async function syncMemberStateAndRewards(client, memberRow) {
  // 1. Expire past-due available rewards
  await client.query(
    `UPDATE vip_rewards
     SET status = 'expired'
     WHERE member_id = $1 AND status = 'available' AND expires_at IS NOT NULL AND expires_at < NOW()`,
    [memberRow.id]
  );

  // 2. Recompute tier
  const visits = Number(memberRow.total_visits) || 0;
  const spend = Number(memberRow.total_spend) || 0;
  const newTier = computeTier(visits, spend);
  const tierChanged = newTier !== memberRow.current_tier;

  if (tierChanged) {
    await client.query(
      `UPDATE vip_members SET current_tier = $2, updated_at = NOW() WHERE id = $1`,
      [memberRow.id, newTier]
    );
    await client.query(
      `INSERT INTO vip_audit_logs (actor_role, action, member_id, details)
       VALUES ('system', 'tier_upgraded', $1, $2::jsonb)`,
      [memberRow.id, JSON.stringify({ from: memberRow.current_tier, to: newTier })]
    );
  }

  // 3. Issue eligible rewards idempotently
  const rewardQueue = [];

  if (visits === 0) {
    rewardQueue.push({
      code: 'welcome_mojito',
      titleAr: 'ضيافة الزيارة الأولى: مكس متليك موهيتو أو عصير طازج مجاناً',
      descriptionAr: 'مكس متليك موهيتو أو شاي أحمر/أخضر فاخر مجاناً عند أول زيارة لك بالصالة.',
      minSpendSar: 100,
      maxDiscountSar: null,
      validDays: 60,
    });
  }

  if (visits >= 1) {
    rewardQueue.push({
      code: 'visit2_omali',
      titleAr: 'مكافأة الزيارة الثانية: أم علي أو كنافة بالقشطة مجاناً',
      descriptionAr: 'حلى أم علي الساخنة أو كنافة بالقشطة مجاناً من المنيو المعتمد عند الفاتورة المؤهلة.',
      minSpendSar: 140,
      maxDiscountSar: null,
      validDays: 60,
    });
  }

  if (visits >= 2 || newTier === 'silver' || newTier === 'gold' || newTier === 'vip') {
    rewardQueue.push({
      code: 'visit3_appetizer',
      titleAr: 'مكافأة الفضي: فتة ورق عنب أو لحم بعجين دبس الرمان مجاناً',
      descriptionAr: 'مقبل مختار مجاناً (فتة ورق عنب أو لحم بعجين دبس الرمان) لإتمام الزيارة الثالثة.',
      minSpendSar: 160,
      maxDiscountSar: null,
      validDays: 60,
    });
  }

  if (visits >= 3 || spend >= 600) {
    rewardQueue.push({
      code: 'visit4_cap15',
      titleAr: 'مكافأة الزيارة الرابعة: خصم 15% (بحد أقصى 40 ر.س)',
      descriptionAr: 'خصم 15% على الفاتورة مسقوف عند 40 ر.س لحماية جودة اللحوم الطازجة (غير شامل عروض التوصيل).',
      minSpendSar: 220,
      maxDiscountSar: 40,
      validDays: 60,
    });
  }

  if (newTier === 'gold') {
    rewardQueue.push({
      code: 'gold_recurring',
      titleAr: 'ميزة الذهبي الدورية: مكس متليك موهيتو أو أم علي مجاناً',
      descriptionAr: 'ضيافة متجددة في كل زيارة بالصالة عند تحقق الحد الأدنى للفاتورة.',
      minSpendSar: 180,
      maxDiscountSar: null,
      validDays: 60,
    });
  }

  if (newTier === 'vip') {
    rewardQueue.push({
      code: 'vip_family_host',
      titleAr: 'ضيافة نخبة متليك العائلية: إبريق شاي + أم علي مجاناً',
      descriptionAr: 'تُضاف لأولوية حجز بارتشنات العوائل بالويكند عند كل فاتورة عائلية مؤهلة.',
      minSpendSar: 220,
      maxDiscountSar: null,
      validDays: 60,
    });
  }

  if (
    (newTier === 'gold' || newTier === 'vip' || visits >= 2) &&
    isWithinBirthdayWindow(memberRow.birth_day, memberRow.birth_month)
  ) {
    rewardQueue.push({
      code: 'birthday_gift',
      titleAr: 'هدية يوم الميلاد: رصيد ضيافة 45 ر.س',
      descriptionAr: 'دعوة خاصة لاحتفالك في متليك برصيد ضيافة 45 ر.س (صالح لمدة 14 يوماً).',
      minSpendSar: 200,
      maxDiscountSar: 45,
      validDays: 14,
    });
  }

  for (const r of rewardQueue) {
    await client.query(
      `INSERT INTO vip_rewards (
        member_id, reward_code, title_ar, description_ar, min_spend_sar, max_discount_sar, status, expires_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, 'available', NOW() + ($7::text || ' days')::interval)
      ON CONFLICT DO NOTHING`,
      [memberRow.id, r.code, r.titleAr, r.descriptionAr, r.minSpendSar, r.maxDiscountSar, r.validDays]
    );
  }

  return newTier;
}

export function buildProgressInfo(memberRow) {
  const tier = TIER_CONFIG[memberRow.current_tier] || TIER_CONFIG.member;
  const visits = Number(memberRow.total_visits) || 0;
  const spend = Number(memberRow.total_spend) || 0;

  let progressPercent = 100;
  let remainingTextAr = 'أنت في أعلى مستوى: نخبة متليك VIP — تستمتع بأولوية البارتشنات والضيافة العائلية.';

  if (tier.nextTier) {
    const nextCfg = TIER_CONFIG[tier.nextTier];
    const baseVisits = tier.minVisits;
    const spanVisits = Math.max(1, tier.nextVisitsRequired - baseVisits);
    const visitPct = Math.min(100, Math.max(0, Math.round(((visits - baseVisits) / spanVisits) * 100)));
    const spendPct = Math.min(100, Math.round((spend / tier.nextSpendRequired) * 100));
    progressPercent = Math.max(visitPct, spendPct);
    const visitsLeft = Math.max(1, tier.nextVisitsRequired - visits);
    const spendLeft = Math.max(0, Math.ceil(tier.nextSpendRequired - spend));
    remainingTextAr = `تبقّت ${visitsLeft} زيارة أو إنفاق ${spendLeft} ر.س للترقية إلى ${nextCfg.nameAr}.`;
  }

  return {
    tierCode: tier.code,
    tierNameAr: tier.nameAr,
    tierBadgeAr: tier.badgeAr,
    nextTierNameAr: tier.nextTier ? TIER_CONFIG[tier.nextTier].nameAr : null,
    progressPercent,
    remainingTextAr,
    perksSummaryAr: tier.perksSummaryAr,
  };
}
