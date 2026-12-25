'use strict';

async function markNotificationRead(pool, userId, notificationId) {
  const result = await pool.query(
    'UPDATE teko_notifications SET read_at = now() WHERE id = $1 AND user_id = $2 RETURNING id',
    [notificationId, userId],
  );
  return result.rowCount > 0;
}

async function claimNextNotificationPopup(pool, userId, excludedIds = []) {
  const excluded = [...new Set((Array.isArray(excludedIds) ? excludedIds : [])
    .map((id) => String(id || '').trim())
    .filter((id) => /^[A-Za-z0-9_-]{1,100}$/.test(id)))]
    .slice(0, 50);
  const result = await pool.query(
    `WITH candidate AS (
       SELECT n.id
         FROM teko_notifications n
        WHERE n.user_id = $1
          AND n.category = 'announcement'
          AND n.data->'popup'->>'enabled' = 'true'
          AND CASE
                WHEN COALESCE(n.data->'popup'->>'viewCount', '0') ~ '^[0-9]{1,9}$'
                  THEN LEAST((n.data->'popup'->>'viewCount')::int, 2)
                ELSE 2
              END < 2
          AND NOT (n.id = ANY($2::text[]))
          AND COALESCE(
                (SELECT (settings->>'notifications')::boolean
                   FROM teko_user_settings
                  WHERE user_id = $1),
                true
              ) = true
          AND COALESCE(
                (SELECT (settings->>'promotions')::boolean
                   FROM teko_user_settings
                  WHERE user_id = $1),
                true
              ) = true
        ORDER BY n.created_at DESC, n.id
        LIMIT 1
        FOR UPDATE OF n SKIP LOCKED
     )
     UPDATE teko_notifications n
        SET data = jsonb_set(
              COALESCE(n.data, '{}'::jsonb),
              '{popup,viewCount}',
              to_jsonb(
                CASE
                  WHEN COALESCE(n.data->'popup'->>'viewCount', '0') ~ '^[0-9]{1,9}$'
                    THEN LEAST((n.data->'popup'->>'viewCount')::int, 2) + 1
                  ELSE 1
                END
              ),
              true
            ),
            read_at = COALESCE(n.read_at, now())
       FROM candidate
      WHERE n.id = candidate.id AND n.user_id = $1
      RETURNING n.id, n.title, n.body, n.data->'popup' AS popup, n.created_at`,
    [userId, excluded],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    popup: row.popup || {},
    createdAt: row.created_at,
  };
}

module.exports = { markNotificationRead, claimNextNotificationPopup };
