const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

async function sendExpoPushMessages(tokens, message) {
  let accepted = 0;
  const errors = [];
  const accessToken = process.env.EXPO_ACCESS_TOKEN;

  for (let offset = 0; offset < tokens.length; offset += 100) {
    const batch = tokens.slice(offset, offset + 100);
    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(batch.map((token) => ({
        to: token,
        title: message.title,
        body: message.body,
        sound: 'default',
        priority: 'default',
        channelId: message.channelId || 'teko-notifications',
        data: message.data,
      }))),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Expo Push API returned HTTP ${response.status}.`);

    const tickets = Array.isArray(payload.data) ? payload.data : [];
    tickets.forEach((ticket, index) => {
      if (ticket?.status === 'ok') accepted += 1;
      else errors.push({
        token: batch[index],
        code: ticket?.details?.error || ticket?.message || 'PUSH_SEND_FAILED',
      });
    });
  }
  return { accepted, errors };
}

async function sendPushToUser(pool, userId, message) {
  const result = await pool.query(
    `SELECT token
       FROM teko_push_tokens
      WHERE user_id = $1 AND enabled = true
        AND COALESCE(
          (SELECT (settings->>'notifications')::boolean
             FROM teko_user_settings
            WHERE user_id = $1),
          true
        ) = true`,
    [userId],
  );
  const tokens = result.rows.map((row) => row.token);
  if (!tokens.length) return { accepted: 0, errors: [], reason: 'no_push_token' };

  const delivery = await sendExpoPushMessages(tokens, message);
  const invalidTokens = delivery.errors
    .filter((item) => item.code === 'DeviceNotRegistered')
    .map((item) => item.token);
  if (invalidTokens.length) {
    await pool.query(
      'UPDATE teko_push_tokens SET enabled = false, updated_at = now() WHERE token = ANY($1::text[])',
      [invalidTokens],
    );
  }
  return delivery;
}

module.exports = { sendExpoPushMessages, sendPushToUser };
