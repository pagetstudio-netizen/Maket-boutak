const { randomUUID } = require('node:crypto');
const { adminListOptions, pagedResponse, writeAdminAudit } = require('./teko-admin-utils');

function createAdminRouteHandler({ pool, ensureAdmin, readJson, fail, sendJson, dispatchPushNotification }) {
  async function auditRows(limit, offset = 0) {
    const result = await pool.query(
      `SELECT a.id, u.full_name AS actor_name, u.email AS actor_email,
              a.event_type, a.entity_type, a.entity_id, a.data, a.created_at
         FROM teko_audit_events a LEFT JOIN teko_users u ON u.id = a.actor_user_id
        ORDER BY a.created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
    return result.rows;
  }

  async function listOrders(url, user, req, res, { refundsOnly = false } = {}) {
    ensureAdmin(user, refundsOnly ? 'finance.read' : 'orders.read');
    const options = adminListOptions(url);
    const params = [];
    let where = 'WHERE true';
    if (refundsOnly) {
      const refundStatus = options.status || 'manual_pending';
      if (!['all', 'manual_pending', 'completed', 'not_required'].includes(refundStatus)) {
        throw fail(400, 'INVALID_REFUND_STATUS', 'Choose a supported refund status.');
      }
      if (refundStatus !== 'all') {
        params.push(refundStatus);
        where += ` AND o.refund_status = $${params.length}`;
      }
    }
    if (options.search) {
      params.push(`%${options.search}%`);
      where += ` AND (o.id ILIKE $${params.length} OR o.order_reference ILIKE $${params.length} OR o.transaction_reference ILIKE $${params.length} OR o.payment_reference ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
    }
    if (!refundsOnly && options.status && options.status !== 'all') {
      params.push(options.status);
      where += ` AND o.status = $${params.length}`;
    }
    if (options.paymentStatus && options.paymentStatus !== 'all') {
      params.push(options.paymentStatus);
      where += ` AND o.payment_status = $${params.length}`;
    }
    const count = await pool.query(
      `SELECT count(*)::int AS total FROM teko_orders o JOIN teko_users u ON u.id = o.buyer_id ${where}`,
      params,
    );
    const rows = await pool.query(
      `SELECT o.id, o.order_reference, o.transaction_reference, o.payment_reference, o.refund_reference,
              u.full_name AS buyer_name, u.email AS buyer_email,
              COALESCE((SELECT string_agg(COALESCE(i.item_snapshot->>'name', i.product_id) || ' × ' || i.quantity, ', ')
                          FROM teko_order_items i WHERE i.order_id = o.id), '') AS item_summary,
              o.status, o.payment_status, o.refund_status, o.payment_method, o.total, o.created_at
         FROM teko_orders o JOIN teko_users u ON u.id = o.buyer_id ${where}
        ORDER BY o.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, options.pageSize, (options.page - 1) * options.pageSize],
    );
    const items = rows.rows.map((row) => ({
      id: row.id, orderReference: row.order_reference, transactionReference: row.transaction_reference,
      paymentReference: row.payment_reference, refundReference: row.refund_reference,
      buyerName: row.buyer_name, buyerEmail: row.buyer_email, itemSummary: row.item_summary,
      status: row.status, paymentStatus: row.payment_status, refundStatus: row.refund_status,
      paymentMethod: row.payment_method, totalXof: Number(row.total), createdAt: row.created_at,
    }));
    return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
  }

  return async function handleAdminRoute(req, res, url, route, user) {
    if (req.method === 'GET' && route === '/v1/admin/admins') {
      ensureAdmin(user, 'admins.manage');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_admin_accounts a JOIN teko_users u ON u.id = a.user_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT u.id, u.full_name, u.email, a.admin_role, a.active, a.created_at
           FROM teko_admin_accounts a JOIN teko_users u ON u.id = a.user_id ${where}
          ORDER BY a.created_at ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        userId: row.id, name: row.full_name, email: row.email, adminRole: row.admin_role,
        active: row.active, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    if (req.method === 'POST' && route === '/v1/admin/admins') {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const email = String(body.email || '').trim().toLowerCase();
      const adminRole = String(body.adminRole || '');
      const note = String(body.note || '').trim().slice(0, 500);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || !['super_admin', 'operations', 'finance', 'kyc_reviewer', 'auditor'].includes(adminRole)
        || note.length < 5) {
        throw fail(400, 'INVALID_ADMIN_ACCOUNT', 'Enter a valid account email, role and reason of at least five characters.');
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const account = await client.query(
          `SELECT id, full_name, disabled_at FROM teko_users WHERE lower(email) = $1 FOR UPDATE`,
          [email],
        );
        if (!account.rowCount || account.rows[0].disabled_at) throw fail(404, 'ADMIN_USER_NOT_FOUND', 'An active TEKO account with that email was not found.');
        const existing = await client.query('SELECT 1 FROM teko_admin_accounts WHERE user_id = $1', [account.rows[0].id]);
        if (existing.rowCount) throw fail(409, 'ADMIN_ALREADY_EXISTS', 'This account already has administrator access.');
        await client.query(
          `INSERT INTO teko_admin_accounts (user_id, admin_role, active) VALUES ($1, $2, true)`,
          [account.rows[0].id, adminRole],
        );
        await client.query(`UPDATE teko_users SET role = 'Admin', updated_at = now() WHERE id = $1`, [account.rows[0].id]);
        await writeAdminAudit(client, user.id, 'administrator_access_granted', 'admin_account', account.rows[0].id, { adminRole, note });
        await client.query('COMMIT');
        return sendJson(res, 200, { ok: true, id: account.rows[0].id, status: adminRole });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    const adminRoleMatch = route.match(/^\/v1\/admin\/admins\/([A-Za-z0-9_-]{1,100})\/role$/);
    if (req.method === 'POST' && adminRoleMatch) {
      ensureAdmin(user, 'admins.manage');
      const body = await readJson(req);
      const adminRole = String(body.adminRole || '');
      const active = body.active === true;
      const note = String(body.note || '').trim().slice(0, 500);
      const targetId = adminRoleMatch[1];
      if (!['super_admin', 'operations', 'finance', 'kyc_reviewer', 'auditor'].includes(adminRole) || note.length < 5) {
        throw fail(400, 'INVALID_ADMIN_ROLE', 'Choose a valid administrator role and provide a reason of at least five characters.');
      }
      if (targetId === user.id) throw fail(409, 'SELF_ADMIN_CHANGE', 'Use another Super Admin to change your own role or access.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const target = await client.query(
          `SELECT admin_role, active FROM teko_admin_accounts WHERE user_id = $1 FOR UPDATE`,
          [targetId],
        );
        if (!target.rowCount) throw fail(404, 'ADMIN_ACCOUNT_NOT_FOUND', 'Administrator account not found.');
        const removesActiveSuperAdmin = target.rows[0].admin_role === 'super_admin'
          && target.rows[0].active && (!active || adminRole !== 'super_admin');
        if (removesActiveSuperAdmin) {
          const count = await client.query(`SELECT count(*)::int AS total FROM teko_admin_accounts WHERE active = true AND admin_role = 'super_admin'`);
          if (Number(count.rows[0]?.total) <= 1) throw fail(409, 'LAST_SUPER_ADMIN', 'At least one active Super Admin must remain.');
        }
        await client.query(
          `UPDATE teko_admin_accounts SET admin_role = $2, active = $3, updated_at = now() WHERE user_id = $1`,
          [targetId, adminRole, active],
        );
        await client.query('DELETE FROM teko_admin_sessions WHERE user_id = $1', [targetId]);
        await writeAdminAudit(client, user.id, 'administrator_role_updated', 'admin_account', targetId, {
          previousRole: target.rows[0].admin_role,
          previousActive: target.rows[0].active,
          adminRole,
          active,
          note,
        });
        await client.query('COMMIT');
        return sendJson(res, 200, { ok: true, id: targetId, status: active ? adminRole : 'disabled' });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/dashboard') {
      ensureAdmin(user, 'dashboard.read');
      const period = String(url.searchParams.get('period') || '30d');
      if (!['7d', '30d', '90d'].includes(period)) throw fail(400, 'INVALID_PERIOD', 'Choose a supported reporting period.');
      const days = Number.parseInt(period, 10);
      const [totals, series, recent] = await Promise.all([
        pool.query(
          `SELECT (SELECT count(*)::int FROM teko_users WHERE disabled_at IS NULL) AS users,
                  (SELECT count(*)::int FROM teko_users WHERE role = 'Client' AND disabled_at IS NULL) AS buyers,
                  (SELECT count(*)::int FROM teko_users WHERE role = 'Vendeur' AND disabled_at IS NULL) AS sellers,
                  (SELECT count(*)::int FROM teko_shops) AS shops,
                  (SELECT count(*)::int FROM teko_products) AS products,
                  (SELECT count(*)::int FROM teko_orders) AS orders,
                  (SELECT count(*)::int FROM teko_orders WHERE status = 'Commande reçue') AS pending_orders,
                  (SELECT count(*)::int FROM teko_orders WHERE status = 'Livrée' AND received_confirmed_at IS NOT NULL) AS completed_orders,
                  (SELECT count(*)::int FROM teko_orders WHERE status = 'Annulée') AS cancelled_orders,
                  (SELECT COALESCE(sum(total), 0)::numeric FROM teko_orders WHERE payment_status = 'paid'
                    AND created_at >= now() - ($1::int * interval '1 day')) AS volume_xof,
                  (SELECT COALESCE(sum(protection_fee), 0)::numeric FROM teko_orders WHERE payment_status = 'paid'
                    AND created_at >= now() - ($1::int * interval '1 day')) AS commissions_xof,
                  (SELECT count(*)::int FROM teko_orders WHERE refund_status = 'manual_pending') AS pending_refunds,
                  (SELECT count(DISTINCT oi.seller_id)::int FROM teko_order_items oi JOIN teko_orders o ON o.id = oi.order_id
                    WHERE o.created_at >= now() - ($1::int * interval '1 day')) AS active_sellers,
                  (SELECT count(*)::int FROM teko_orders WHERE payment_status IN ('pending', 'pending_manual_review')) AS pending_payments,
                  (SELECT count(*)::int FROM teko_seller_kyc_submissions WHERE status = 'pending') AS pending_kyc,
                  (SELECT count(*)::int FROM teko_order_reports WHERE status = 'pending') AS pending_reports,
                  (SELECT count(*)::int FROM teko_withdrawals WHERE status IN ('requested', 'processing')) AS pending_withdrawals,
                    (SELECT count(*)::int FROM teko_seller_certification_subscriptions WHERE status = 'active' AND expires_at > now()) AS active_certifications`,
          [days],
        ),
        pool.query(
          `SELECT to_char(day, 'YYYY-MM-DD') AS date, count(o.id)::int AS orders,
                  COALESCE(sum(o.total), 0)::numeric AS gross_xof,
                  (SELECT count(*)::int FROM teko_users u WHERE u.created_at >= day AND u.created_at < day + interval '1 day') AS registrations,
                  COALESCE(sum(o.protection_fee) FILTER (WHERE o.payment_status = 'paid'), 0)::numeric AS commissions_xof,
                  (SELECT count(DISTINCT i.seller_id)::int FROM teko_orders seller_orders
                     JOIN teko_order_items i ON i.order_id = seller_orders.id
                    WHERE seller_orders.created_at >= day AND seller_orders.created_at < day + interval '1 day') AS active_sellers
             FROM generate_series(date_trunc('day', now() - ($1::int * interval '1 day')),
                                  date_trunc('day', now()), interval '1 day') AS series(day)
             LEFT JOIN teko_orders o ON o.created_at >= day AND o.created_at < day + interval '1 day'
            GROUP BY day ORDER BY day`,
          [days],
        ),
        auditRows(8),
      ]);
      const row = totals.rows[0] || {};
      return sendJson(res, 200, {
        period,
        totals: {
          users: Number(row.users) || 0, sellers: Number(row.sellers) || 0,
          shops: Number(row.shops) || 0, products: Number(row.products) || 0,
          orders: Number(row.orders) || 0, pendingPayments: Number(row.pending_payments) || 0,
          buyers: Number(row.buyers) || 0,
          pendingOrders: Number(row.pending_orders) || 0,
          completedOrders: Number(row.completed_orders) || 0,
          cancelledOrders: Number(row.cancelled_orders) || 0,
          volumeXof: Number(row.volume_xof) || 0,
          commissionsXof: Number(row.commissions_xof) || 0,
          pendingRefunds: Number(row.pending_refunds) || 0,
          activeSellers: Number(row.active_sellers) || 0,
          pendingKyc: Number(row.pending_kyc) || 0, pendingReports: Number(row.pending_reports) || 0,
          pendingWithdrawals: Number(row.pending_withdrawals) || 0,
          activeCertifications: Number(row.active_certifications) || 0,
        },
        series: series.rows.map((point) => ({
          date: point.date, orders: Number(point.orders) || 0, grossXof: Number(point.gross_xof) || 0,
          registrations: Number(point.registrations) || 0,
          commissionsXof: Number(point.commissions_xof) || 0,
          activeSellers: Number(point.active_sellers) || 0,
        })),
        recentActivity: recent.map((event) => ({
          id: event.id, actorName: event.actor_name, actorEmail: event.actor_email,
          eventType: event.event_type, entityType: event.entity_type, entityId: event.entity_id,
          data: event.data || {}, createdAt: event.created_at,
        })),
      });
    }

    if (req.method === 'GET' && route === '/v1/admin/notifications') {
      ensureAdmin(user, 'dashboard.read');
      const options = adminListOptions(url);
      if (options.readStatus && !['all', 'unread', 'read'].includes(options.readStatus)) {
        throw fail(400, 'INVALID_NOTIFICATION_FILTER', 'Choose unread, read or all notifications.');
      }
      const params = [];
      let where = 'WHERE true';
      if (options.readStatus === 'unread') where += ' AND n.read_at IS NULL';
      if (options.readStatus === 'read') where += ' AND n.read_at IS NOT NULL';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (n.title ILIKE $${params.length} OR n.body ILIKE $${params.length} OR n.category ILIKE $${params.length} OR COALESCE(n.entity_id, '') ILIKE $${params.length})`;
      }
      const count = await pool.query(`SELECT count(*)::int AS total FROM teko_admin_notifications n ${where}`, params);
      const rows = await pool.query(
        `SELECT n.id, n.category, n.title, n.body, n.entity_type, n.entity_id, n.data, n.read_at, n.created_at
           FROM teko_admin_notifications n ${where}
          ORDER BY n.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, category: row.category, title: row.title, body: row.body,
        entityType: row.entity_type, entityId: row.entity_id, data: row.data || {},
        readAt: row.read_at, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const notificationReadMatch = route.match(/^\/v1\/admin\/notifications\/([A-Za-z0-9_-]{1,100})\/read$/);
    if (req.method === 'POST' && notificationReadMatch) {
      ensureAdmin(user, 'dashboard.read');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await client.query(
          `UPDATE teko_admin_notifications SET read_at = COALESCE(read_at, now())
            WHERE id = $1 RETURNING id, read_at`,
          [notificationReadMatch[1]],
        );
        if (!result.rowCount) throw fail(404, 'ADMIN_NOTIFICATION_NOT_FOUND', 'Administrator notification not found.');
        await writeAdminAudit(client, user.id, 'admin_notification_read', 'admin_notification', result.rows[0].id, {});
        await client.query('COMMIT');
        return sendJson(res, 200, { ok: true });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/users') {
      ensureAdmin(user, 'users.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (u.id ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR COALESCE(u.phone, '') ILIKE $${params.length})`;
      }
      if (options.role && options.role !== 'all') {
        params.push(options.role);
        where += ` AND u.role = $${params.length}`;
      }
      if (options.status === 'active') where += ' AND u.disabled_at IS NULL';
      if (options.status === 'disabled') where += ' AND u.disabled_at IS NOT NULL';
      const count = await pool.query(`SELECT count(*)::int AS total FROM teko_users u ${where}`, params);
      const rows = await pool.query(
        `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.disabled_at, u.created_at,
                COALESCE((SELECT k.status FROM teko_seller_kyc_submissions k WHERE k.owner_id = u.id ORDER BY k.created_at DESC LIMIT 1),
                         u.profile->>'kycStatus', 'unverified') AS kyc_status,
                (SELECT count(*)::int FROM teko_shops s WHERE s.owner_id = u.id) AS shop_count,
                (SELECT count(*)::int FROM teko_orders o WHERE o.buyer_id = u.id) AS order_count
           FROM teko_users u ${where}
          ORDER BY u.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, name: row.full_name, email: row.email, phone: row.phone,
        role: row.role, status: row.disabled_at ? 'disabled' : 'active',
        kycStatus: row.kyc_status || 'unverified', createdAt: row.created_at,
        shopCount: Number(row.shop_count) || 0, orderCount: Number(row.order_count) || 0,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const userStatusMatch = route.match(/^\/v1\/admin\/users\/([A-Za-z0-9_-]{1,100})\/status$/);
    if (req.method === 'POST' && userStatusMatch) {
      ensureAdmin(user, 'users.manage');
      const body = await readJson(req);
      const status = String(body.status || '');
      const note = String(body.note || '').trim().slice(0, 500);
      if (!['active', 'disabled'].includes(status) || note.length < 5) throw fail(400, 'INVALID_USER_STATUS', 'Choose a status and provide a reason of at least five characters.');
      if (userStatusMatch[1] === user.id) throw fail(409, 'SELF_STATUS_CHANGE', 'You cannot disable your own administrator account here.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const current = await client.query('SELECT id, role FROM teko_users WHERE id = $1 FOR UPDATE', [userStatusMatch[1]]);
        if (!current.rowCount) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');
        if (current.rows[0].role === 'Admin') throw fail(403, 'ADMIN_ACCOUNT_PROTECTED', 'Administrator access is managed through server-side controls.');
        await client.query(
          `UPDATE teko_users SET disabled_at = CASE WHEN $2 = 'disabled' THEN now() ELSE NULL END, updated_at = now() WHERE id = $1`,
          [userStatusMatch[1], status],
        );
        if (status === 'disabled') await client.query('DELETE FROM teko_sessions WHERE user_id = $1', [userStatusMatch[1]]);
        await writeAdminAudit(client, user.id, 'user_status_updated', 'user', userStatusMatch[1], { status, note });
        await client.query('COMMIT');
        return sendJson(res, 200, { id: userStatusMatch[1], status, updatedAt: new Date().toISOString() });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/shops') {
      ensureAdmin(user, 'shops.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (s.id ILIKE $${params.length} OR s.name ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND s.status = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_shops s JOIN teko_users u ON u.id = s.owner_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT s.id, s.name, s.owner_id, u.full_name AS owner_name, u.email AS owner_email,
                s.status, s.visibility, COALESCE(s.city, '') AS city,
                COALESCE(s.data->>'kycStatus', (SELECT k.status FROM teko_seller_kyc_submissions k
                   WHERE k.owner_id = s.owner_id ORDER BY k.created_at DESC LIMIT 1), 'unverified') AS kyc_status,
                (SELECT count(*)::int FROM teko_products p WHERE p.shop_id = s.id) AS product_count,
                s.created_at
           FROM teko_shops s JOIN teko_users u ON u.id = s.owner_id ${where}
          ORDER BY s.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, name: row.name, ownerId: row.owner_id, ownerName: row.owner_name,
        ownerEmail: row.owner_email, status: row.status, visibility: row.visibility,
        city: row.city, kycStatus: row.kyc_status || 'unverified',
        productCount: Number(row.product_count) || 0, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const shopStatusMatch = route.match(/^\/v1\/admin\/shops\/([A-Za-z0-9_-]{1,100})\/status$/);
    if (req.method === 'POST' && shopStatusMatch) {
      ensureAdmin(user, 'shops.manage');
      const body = await readJson(req);
      const status = String(body.status || '');
      const note = String(body.note || '').trim().slice(0, 500);
      if (!['published', 'paused', 'rejected'].includes(status) || note.length < 5) throw fail(400, 'INVALID_SHOP_STATUS', 'Choose a status and provide a reason of at least five characters.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const shop = await client.query('SELECT id, owner_id, data FROM teko_shops WHERE id = $1 FOR UPDATE', [shopStatusMatch[1]]);
        if (!shop.rowCount) throw fail(404, 'SHOP_NOT_FOUND', 'Shop not found.');
        if (status === 'published' && shop.rows[0].data?.kycStatus !== 'approved') throw fail(409, 'KYC_REQUIRED', 'Approved seller verification is required before publishing this shop.');
        const result = await client.query(
          `UPDATE teko_shops SET status = $2,
             data = COALESCE(data, '{}'::jsonb) || jsonb_build_object('adminNote', $3, 'moderatedBy', $4),
             updated_at = now() WHERE id = $1 RETURNING id, status, updated_at`,
          [shopStatusMatch[1], status, note, user.id],
        );
        await writeAdminAudit(client, user.id, 'shop_status_updated', 'shop', result.rows[0].id, { status, note });
        await client.query('COMMIT');
        return sendJson(res, 200, { id: result.rows[0].id, status: result.rows[0].status, updatedAt: result.rows[0].updated_at });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/products') {
      ensureAdmin(user, 'products.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (p.id ILIKE $${params.length} OR p.name ILIKE $${params.length} OR s.name ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND p.status = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_products p JOIN teko_shops s ON s.id = p.shop_id JOIN teko_users u ON u.id = p.owner_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT p.id, p.name, p.category, p.price, p.stock, p.status, p.product_type, p.shop_id,
                s.name AS shop_name, u.full_name AS seller_name, p.created_at
           FROM teko_products p JOIN teko_shops s ON s.id = p.shop_id
           JOIN teko_users u ON u.id = p.owner_id ${where}
          ORDER BY p.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, name: row.name, category: row.category, priceXof: Number(row.price),
        stock: row.stock === null ? null : Number(row.stock), status: row.status,
        productType: row.product_type || 'physical', shopId: row.shop_id,
        shopName: row.shop_name, sellerName: row.seller_name, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const productStatusMatch = route.match(/^\/v1\/admin\/products\/([A-Za-z0-9_-]{1,100})\/status$/);
    if (req.method === 'POST' && productStatusMatch) {
      ensureAdmin(user, 'products.manage');
      const body = await readJson(req);
      const status = String(body.status || '');
      const note = String(body.note || '').trim().slice(0, 500);
      if (!['published', 'paused', 'rejected'].includes(status) || note.length < 5) throw fail(400, 'INVALID_PRODUCT_STATUS', 'Choose a status and provide a reason of at least five characters.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const current = await client.query(
          `SELECT p.id, s.status AS shop_status, s.data AS shop_data, u.profile AS owner_profile
             FROM teko_products p JOIN teko_shops s ON s.id = p.shop_id
             JOIN teko_users u ON u.id = p.owner_id
            WHERE p.id = $1 FOR UPDATE OF p`,
          [productStatusMatch[1]],
        );
        if (!current.rowCount) throw fail(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
        if (status === 'published' && (current.rows[0].shop_status !== 'published'
          || (current.rows[0].shop_data?.kycStatus || current.rows[0].owner_profile?.kycStatus) !== 'approved')) {
          throw fail(409, 'SHOP_NOT_READY', 'The shop must be published and seller verification approved first.');
        }
        const result = await client.query(
          `UPDATE teko_products SET status = $2,
             data = COALESCE(data, '{}'::jsonb) || jsonb_build_object('adminNote', $3, 'moderatedBy', $4),
             updated_at = now() WHERE id = $1 RETURNING id, status, updated_at`,
          [productStatusMatch[1], status, note, user.id],
        );
        await writeAdminAudit(client, user.id, 'product_status_updated', 'product', result.rows[0].id, { status, note });
        await client.query('COMMIT');
        return sendJson(res, 200, { id: result.rows[0].id, status: result.rows[0].status, updatedAt: result.rows[0].updated_at });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/orders') return listOrders(url, user, req, res);
    if (req.method === 'GET' && route === '/v1/admin/refunds') return listOrders(url, user, req, res, { refundsOnly: true });

    if (req.method === 'GET' && route === '/v1/admin/finance') {
      ensureAdmin(user, 'finance.read');
      const options = adminListOptions(url);
      const period = String(url.searchParams.get('period') || '30d');
      if (!['7d', '30d', '90d'].includes(period)) throw fail(400, 'INVALID_PERIOD', 'Choose a supported reporting period.');
      const days = Number.parseInt(period, 10);
      const search = options.search ? `%${options.search}%` : null;
      const [summary, payments, eventCount, payouts, available, referral] = await Promise.all([
        pool.query(
          `SELECT COALESCE(sum(total) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day')), 0)::numeric AS gross,
                  COALESCE(sum(protection_fee) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day') AND payment_status = 'paid'), 0)::numeric AS fees,
                  COALESCE(sum(total) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day') AND payment_status IN ('pending', 'pending_manual_review')), 0)::numeric AS pending,
                  COALESCE(sum(total) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day') AND payment_status = 'paid'), 0)::numeric AS verified,
                   COALESCE(sum(total) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day') AND refund_status = 'completed'), 0)::numeric AS refunds,
                   COALESCE(sum(total) FILTER (WHERE created_at >= now() - ($1::int * interval '1 day') AND refund_status = 'manual_pending'), 0)::numeric AS pending_refunds
             FROM teko_orders`,
          [days],
        ),
        pool.query(
          `SELECT o.id, o.order_reference, o.transaction_reference, o.payment_reference, o.refund_reference,
                  u.full_name AS buyer_name, o.payment_method, o.payment_status, o.refund_status,
                  o.total, o.protection_fee, o.created_at,
                  (SELECT e.event_type FROM teko_payment_events e WHERE e.order_id = o.id ORDER BY e.created_at DESC LIMIT 1) AS last_event
             FROM teko_orders o JOIN teko_users u ON u.id = o.buyer_id
            WHERE o.created_at >= now() - ($1::int * interval '1 day')
              AND ($2::text IS NULL OR o.order_reference ILIKE $2 OR o.transaction_reference ILIKE $2
                   OR o.payment_reference ILIKE $2 OR u.full_name ILIKE $2 OR u.email ILIKE $2)
            ORDER BY o.created_at DESC LIMIT 20`,
          [days, search],
        ),
        pool.query(
          `SELECT count(*)::int AS total
             FROM teko_payment_events e
             JOIN teko_orders o ON o.id = e.order_id
             LEFT JOIN teko_users u ON u.id = e.actor_user_id
            WHERE e.created_at >= now() - ($1::int * interval '1 day')
              AND ($2::text IS NULL OR o.order_reference ILIKE $2 OR o.transaction_reference ILIKE $2
                   OR e.event_type ILIKE $2 OR COALESCE(u.full_name, '') ILIKE $2)`,
          [days, search],
        ),
        pool.query(
          `SELECT COALESCE(sum(payout_amount) FILTER (WHERE status IN ('requested', 'processing')), 0)::numeric AS pending,
                  COALESCE(sum(payout_amount) FILTER (WHERE status = 'completed'), 0)::numeric AS completed
             FROM teko_withdrawals WHERE created_at >= now() - ($1::int * interval '1 day')`,
          [days],
        ),
        pool.query(
          `SELECT GREATEST(
             COALESCE((SELECT sum(i.unit_price * i.quantity) FROM teko_order_items i JOIN teko_orders o ON o.id = i.order_id
                        WHERE o.status = 'Livrée' AND o.payment_status = 'paid' AND o.received_confirmed_at IS NOT NULL), 0)
             - COALESCE((SELECT sum(w.amount) FROM teko_withdrawals w WHERE w.status NOT IN ('rejected', 'cancelled')), 0), 0
           )::numeric AS amount`,
        ),
        pool.query(
          `SELECT COALESCE(sum(amount_xof), 0)::numeric AS amount FROM teko_referral_transactions
            WHERE status NOT IN ('rejected', 'cancelled') AND created_at >= now() - ($1::int * interval '1 day')`,
          [days],
        ),
      ]);
      const pageSize = options.pageSize;
      const offset = (options.page - 1) * pageSize;
      const events = await pool.query(
        `SELECT e.id, o.order_reference, o.transaction_reference, e.event_type, e.previous_status,
                e.next_status, e.note, u.full_name AS actor_name, e.created_at
           FROM teko_payment_events e JOIN teko_orders o ON o.id = e.order_id
           LEFT JOIN teko_users u ON u.id = e.actor_user_id
          WHERE e.created_at >= now() - ($1::int * interval '1 day')
            AND ($4::text IS NULL OR o.order_reference ILIKE $4 OR o.transaction_reference ILIKE $4
                 OR e.event_type ILIKE $4 OR COALESCE(u.full_name, '') ILIKE $4)
          ORDER BY e.created_at DESC LIMIT $2 OFFSET $3`,
        [days, pageSize, offset, search],
      );
      const row = summary.rows[0] || {};
      return sendJson(res, 200, {
        totals: {
          grossOrdersXof: Number(row.gross) || 0, platformFeesXof: Number(row.fees) || 0,
          pendingPaymentXof: Number(row.pending) || 0, verifiedPaymentXof: Number(row.verified) || 0,
          refundsXof: Number(row.refunds) || 0,
           pendingRefundsXof: Number(row.pending_refunds) || 0,
          pendingPayoutXof: Number(payouts.rows[0]?.pending) || 0,
          completedPayoutXof: Number(payouts.rows[0]?.completed) || 0,
          sellerAvailableXof: Number(available.rows[0]?.amount) || 0,
          referralCommissionsXof: Number(referral.rows[0]?.amount) || 0,
        },
        payments: payments.rows.map((row) => ({
          orderId: row.id, orderReference: row.order_reference, transactionReference: row.transaction_reference,
          paymentReference: row.payment_reference, refundReference: row.refund_reference,
          buyerName: row.buyer_name, paymentMethod: row.payment_method, paymentStatus: row.payment_status,
          refundStatus: row.refund_status, totalXof: Number(row.total), platformFeesXof: Number(row.protection_fee),
          createdAt: row.created_at, lastEvent: row.last_event,
        })),
        events: events.rows.map((row) => ({
          id: row.id, orderReference: row.order_reference, transactionReference: row.transaction_reference,
          type: row.event_type, previousStatus: row.previous_status, nextStatus: row.next_status,
          note: row.note, actorName: row.actor_name, createdAt: row.created_at,
        })),
        page: { page: options.page, pageSize, total: Number(eventCount.rows[0]?.total) || 0 },
      });
    }

    if (req.method === 'GET' && route === '/v1/admin/withdrawals') {
      ensureAdmin(user, 'withdrawals.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (w.id ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR s.name ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND w.status = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_withdrawals w JOIN teko_users u ON u.id = w.owner_id JOIN teko_shops s ON s.id = w.shop_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT w.id, w.owner_id, u.full_name AS seller_name, u.email AS seller_email, s.name AS shop_name,
                w.amount, w.fee_amount, w.payout_amount, w.status, a.operator_id,
                CASE WHEN length(a.phone) >= 4 THEN left(a.phone, 2) || repeat('*', greatest(length(a.phone) - 4, 1)) || right(a.phone, 2)
                     ELSE '****' END AS masked_phone, w.created_at, w.data->>'adminNote' AS admin_note
           FROM teko_withdrawals w JOIN teko_users u ON u.id = w.owner_id
           JOIN teko_shops s ON s.id = w.shop_id LEFT JOIN teko_withdrawal_accounts a ON a.id = w.account_id
           ${where}
          ORDER BY w.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, ownerId: row.owner_id, sellerName: row.seller_name, sellerEmail: row.seller_email,
        shopName: row.shop_name, amountXof: Number(row.amount), feeXof: Number(row.fee_amount),
        payoutXof: Number(row.payout_amount), status: row.status, operator: row.operator_id || 'Unknown',
        maskedPhone: row.masked_phone, createdAt: row.created_at, adminNote: row.admin_note,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    if (req.method === 'GET' && route === '/v1/admin/reports') {
      ensureAdmin(user, 'reports.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (r.id ILIKE $${params.length} OR o.order_reference ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND r.status = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_order_reports r JOIN teko_orders o ON o.id = r.order_id JOIN teko_users u ON u.id = r.reporter_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT r.id, r.order_id, o.order_reference, u.full_name AS reporter_name,
                u.email AS reporter_email, r.issues, r.details, r.status, r.created_at
           FROM teko_order_reports r JOIN teko_orders o ON o.id = r.order_id
           JOIN teko_users u ON u.id = r.reporter_id ${where}
          ORDER BY r.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, orderId: row.order_id, orderReference: row.order_reference,
        reporterName: row.reporter_name, reporterEmail: row.reporter_email,
        issues: Array.isArray(row.issues) ? row.issues.map(String) : [],
        details: row.details || '', status: row.status, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    const reportMatch = route.match(/^\/v1\/admin\/reports\/([A-Za-z0-9_-]{1,100})\/status$/);
    if (req.method === 'POST' && reportMatch) {
      ensureAdmin(user, 'reports.manage');
      const body = await readJson(req);
      const status = String(body.status || '');
      const note = String(body.note || '').trim().slice(0, 500);
      if (!['investigating', 'resolved', 'dismissed'].includes(status) || note.length < 3) throw fail(400, 'INVALID_REPORT_STATUS', 'Choose a report status and provide an administrator note.');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const report = await client.query(
          `UPDATE teko_order_reports SET status = $2, updated_at = now() WHERE id = $1
           RETURNING id, order_id, reporter_id`,
          [reportMatch[1], status],
        );
        if (!report.rowCount) throw fail(404, 'REPORT_NOT_FOUND', 'Report not found.');
        await writeAdminAudit(client, user.id, 'order_report_status_updated', 'order_report', report.rows[0].id, { status, note });
        const message = `Votre signalement a été mis à jour : ${status}.`;
        const data = { type: 'order_report_updated', route: 'Notifications', reportId: report.rows[0].id, orderId: report.rows[0].order_id, status };
        await client.query(
          `INSERT INTO teko_notifications (id, user_id, category, title, body, data)
           VALUES ($1, $2, 'reports', 'Mise à jour du signalement', $3, $4::jsonb)`,
          [`notification-${randomUUID()}`, report.rows[0].reporter_id, message, JSON.stringify(data)],
        );
        await client.query('COMMIT');
        dispatchPushNotification(report.rows[0].reporter_id, { title: 'Mise à jour du signalement', body: message, data });
        return sendJson(res, 200, { id: report.rows[0].id, status, updatedAt: new Date().toISOString() });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    if (req.method === 'GET' && route === '/v1/admin/seller-kyc') {
      ensureAdmin(user, 'kyc.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (k.id ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR k.full_name ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND k.status = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_seller_kyc_submissions k JOIN teko_users u ON u.id = k.owner_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT k.id, k.owner_id, u.full_name AS account_name, u.email, k.document_type,
                k.full_name, k.phone, k.address, k.status, k.review_note, k.consent_at, k.created_at,
                k.reviewed_at, COALESCE(array_agg(f.file_kind) FILTER (WHERE f.file_kind IS NOT NULL), ARRAY[]::text[]) AS file_kinds
           FROM teko_seller_kyc_submissions k JOIN teko_users u ON u.id = k.owner_id
           LEFT JOIN teko_seller_kyc_files f ON f.submission_id = k.id ${where}
          GROUP BY k.id, u.id ORDER BY k.created_at DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, ownerId: row.owner_id, accountName: row.account_name, email: row.email,
        documentType: row.document_type, fullName: row.full_name, phone: row.phone || '',
        address: row.address || '', status: row.status, reviewNote: row.review_note,
        consentAt: row.consent_at, createdAt: row.created_at, reviewedAt: row.reviewed_at,
        fileKinds: row.file_kinds || [],
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    if (req.method === 'GET' && route === '/v1/admin/certifications') {
      ensureAdmin(user, 'certifications.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (c.id ILIKE $${params.length} OR c.payment_reference ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR s.name ILIKE $${params.length})`;
      }
      if (options.status && options.status !== 'all') {
        params.push(options.status);
        where += ` AND c.status = $${params.length}`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_seller_certification_subscriptions c
         JOIN teko_users u ON u.id = c.owner_id JOIN teko_shops s ON s.id = c.shop_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT c.id, c.owner_id, u.full_name AS seller_name, u.email AS seller_email,
                c.shop_id, s.name AS shop_name, c.amount_xof, c.status, c.payment_status,
                c.payment_method, c.payment_reference, c.provider_reference, c.starts_at, c.expires_at, c.created_at
           FROM teko_seller_certification_subscriptions c JOIN teko_users u ON u.id = c.owner_id
           JOIN teko_shops s ON s.id = c.shop_id ${where}
          ORDER BY c.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, ownerId: row.owner_id, sellerName: row.seller_name, sellerEmail: row.seller_email,
        shopId: row.shop_id, shopName: row.shop_name, amountXof: Number(row.amount_xof),
        status: row.status, paymentStatus: row.payment_status, paymentMethod: row.payment_method,
        paymentReference: row.payment_reference, providerReference: row.provider_reference,
        startsAt: row.starts_at, expiresAt: row.expires_at, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    if (req.method === 'GET' && route === '/v1/admin/audit') {
      ensureAdmin(user, 'audit.read');
      const options = adminListOptions(url);
      const params = [];
      let where = 'WHERE true';
      if (options.search) {
        params.push(`%${options.search}%`);
        where += ` AND (a.event_type ILIKE $${params.length} OR a.entity_type ILIKE $${params.length} OR a.entity_id ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
      }
      const count = await pool.query(
        `SELECT count(*)::int AS total FROM teko_audit_events a LEFT JOIN teko_users u ON u.id = a.actor_user_id ${where}`,
        params,
      );
      const rows = await pool.query(
        `SELECT a.id, u.full_name AS actor_name, u.email AS actor_email, a.event_type,
                a.entity_type, a.entity_id, a.data, a.created_at
           FROM teko_audit_events a LEFT JOIN teko_users u ON u.id = a.actor_user_id ${where}
          ORDER BY a.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, options.pageSize, (options.page - 1) * options.pageSize],
      );
      const items = rows.rows.map((row) => ({
        id: row.id, actorName: row.actor_name, actorEmail: row.actor_email,
        eventType: row.event_type, entityType: row.entity_type, entityId: row.entity_id,
        data: row.data || {}, createdAt: row.created_at,
      }));
      return sendJson(res, 200, pagedResponse(items, count.rows[0]?.total, options));
    }

    return false;
  };
}

module.exports = { createAdminRouteHandler };
