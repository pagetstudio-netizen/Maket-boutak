'use strict';

const { createDatabasePool } = require('./teko-api-db');

const DEVICE_EVENT_RETENTION_DAYS = 90;
const RISK_RETENTION_DAYS = 180;
const INACTIVE_DEVICE_RETENTION_DAYS = 365;

async function cleanupDeviceSecurityData() {
  const pool = createDatabasePool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const deviceEvents = await client.query(
      `DELETE FROM teko_device_events
        WHERE occurred_at < now() - ($1::int * interval '1 day')`,
      [DEVICE_EVENT_RETENTION_DAYS],
    );
    const securityEvents = await client.query(
      `DELETE FROM teko_security_events
        WHERE (event_type LIKE 'device.%'
            OR event_type LIKE 'fraud.%'
            OR event_type IN ('user.login.success', 'user.login.failed', 'auth.rate_limited'))
          AND occurred_at < now() - ($1::int * interval '1 day')`,
      [DEVICE_EVENT_RETENTION_DAYS],
    );
    const riskAssessments = await client.query(
      `DELETE FROM teko_risk_assessments
        WHERE updated_at < now() - ($1::int * interval '1 day')`,
      [RISK_RETENTION_DAYS],
    );
    const inactiveLinks = await client.query(
      `DELETE FROM teko_device_user_links
        WHERE last_seen_at < now() - ($1::int * interval '1 day')`,
      [INACTIVE_DEVICE_RETENTION_DAYS],
    );
    const orphanedDevices = await client.query(
      `DELETE FROM teko_device_installations device
        WHERE device.last_seen_at < now() - ($1::int * interval '1 day')
          AND NOT EXISTS (
            SELECT 1 FROM teko_device_user_links link WHERE link.device_id = device.id
          )`,
      [INACTIVE_DEVICE_RETENTION_DAYS],
    );
    await client.query('COMMIT');
    return {
      deviceEvents: deviceEvents.rowCount || 0,
      securityEvents: securityEvents.rowCount || 0,
      riskAssessments: riskAssessments.rowCount || 0,
      inactiveDeviceLinks: inactiveLinks.rowCount || 0,
      orphanedDevices: orphanedDevices.rowCount || 0,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

cleanupDeviceSecurityData()
  .then((result) => process.stdout.write(`${JSON.stringify({ ok: true, retentionDays: {
    deviceEvents: DEVICE_EVENT_RETENTION_DAYS,
    riskAssessments: RISK_RETENTION_DAYS,
    inactiveDeviceLinks: INACTIVE_DEVICE_RETENTION_DAYS,
  }, deleted: result })}\n`))
  .catch((error) => {
    process.stderr.write(`${JSON.stringify({
      ok: false,
      code: error.code || 'DEVICE_RETENTION_FAILED',
      message: error.message || 'Device-security retention cleanup failed.',
    })}\n`);
    process.exitCode = 1;
  });
