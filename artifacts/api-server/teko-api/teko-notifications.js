'use strict';

async function markNotificationRead(pool, userId, notificationId) {
  const result = await pool.query(
    'UPDATE teko_notifications SET read_at = now() WHERE id = $1 AND user_id = $2 RETURNING id',
    [notificationId, userId],
  );
  return result.rowCount > 0;
}

module.exports = { markNotificationRead };
