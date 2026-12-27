import { getPool } from './_lib/db.mjs';
import { json, readJsonBody } from './_lib/http.mjs';

let _tableReady = null;

async function ensureReviewsTable() {
  if (!_tableReady) {
    _tableReady = getPool()
      .query(
        `CREATE TABLE IF NOT EXISTS guest_reviews (
          id SERIAL PRIMARY KEY,
          guest_name TEXT NOT NULL,
          rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
          comment TEXT NOT NULL,
          dish_name TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`
      )
      .catch((err) => {
        _tableReady = null;
        throw err;
      });
  }
  return _tableReady;
}

export async function GET() {
  try {
    await ensureReviewsTable();
    const pool = getPool();
    const [statsRes, listRes] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS total_count,
                COALESCE(ROUND(AVG(rating)::numeric, 1), 0)::float8 AS average_rating
         FROM guest_reviews`
      ),
      pool.query(
        `SELECT id, guest_name, rating, comment, dish_name, created_at
         FROM guest_reviews
         ORDER BY created_at DESC, id DESC
         LIMIT 20`
      ),
    ]);

    return json({
      ok: true,
      totalCount: statsRes.rows[0]?.total_count ?? 0,
      averageRating: statsRes.rows[0]?.average_rating ?? 0,
      reviews: listRes.rows.map((r) => ({
        id: r.id,
        guestName: r.guest_name,
        rating: r.rating,
        comment: r.comment,
        dishName: r.dish_name || '',
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    console.error('GET /api/reviews failed:', err);
    return json({ ok: false, error: 'تعذر تحميل التقييمات حالياً.' }, 500);
  }
}

export async function POST(request) {
  try {
    const body = await readJsonBody(request, 16 * 1024);
    const rating = Number(body.rating);
    const guestName = String(body.guestName || 'ضيف متليك').trim().slice(0, 60) || 'ضيف متليك';
    const comment = String(body.comment || '').trim().slice(0, 400);
    const dishName = String(body.dishName || '').trim().slice(0, 80);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return json({ ok: false, error: 'اختر تقييماً من 1 إلى 5 نجوم.' }, 400);
    }
    if (comment.length < 3) {
      return json({ ok: false, error: 'اكتب تعليقاً قصيراً لا يقل عن 3 أحرف.' }, 400);
    }

    await ensureReviewsTable();
    const pool = getPool();
    const insertRes = await pool.query(
      `INSERT INTO guest_reviews (guest_name, rating, comment, dish_name)
       VALUES ($1, $2, $3, $4)
       RETURNING id, guest_name, rating, comment, dish_name, created_at`,
      [guestName, rating, comment, dishName || null]
    );

    const r = insertRes.rows[0];
    return json(
      {
        ok: true,
        review: {
          id: r.id,
          guestName: r.guest_name,
          rating: r.rating,
          comment: r.comment,
          dishName: r.dish_name || '',
          createdAt: r.created_at,
        },
      },
      201
    );
  } catch (err) {
    console.error('POST /api/reviews failed:', err);
    return json({ ok: false, error: 'تعذر حفظ التقييم، حاول مرة أخرى.' }, 500);
  }
}
