const http = require('node:http');
const { randomBytes } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const PORT = Number(process.env.TRACKING_API_PORT || 3001);
const SESSION_TTL = 12 * 60 * 60 * 1000;
const UPDATE_INTERVAL = 3000;
const sessions = new Map();

function sendJson(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(body));
}

function validPoint(point) {
  return point
    && Number.isFinite(point.latitude)
    && Number.isFinite(point.longitude)
    && point.latitude >= -90 && point.latitude <= 90
    && point.longitude >= -180 && point.longitude <= 180;
}

async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 10_000) throw new Error('Request too large');
  }
  return body ? JSON.parse(body) : {};
}

function sessionResponse(session) {
  return {
    orderId: session.orderId,
    address: session.address,
    destination: session.destination,
    courierLocation: session.courierLocation,
    updatedAt: session.updatedAt,
    courierOnline: !!session.updatedAt && Date.now() - session.updatedAt < 20_000,
    expiresAt: session.expiresAt,
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'GET' && url.pathname === '/map') {
    try {
      const html = await readFile(path.join(__dirname, 'map.html'), 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      return res.end(html);
    } catch {
      return sendJson(res, 500, { error: 'Map unavailable' });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/sessions') {
    try {
      const body = await readBody(req);
      if (typeof body.orderId !== 'string' || body.orderId.length > 64) {
        return sendJson(res, 400, { error: 'Invalid order' });
      }
      if (body.destination && !validPoint(body.destination)) {
        return sendJson(res, 400, { error: 'Invalid delivery location' });
      }

      const customerToken = randomBytes(24).toString('base64url');
      const courierToken = randomBytes(24).toString('base64url');
      const session = {
        orderId: body.orderId,
        address: typeof body.address === 'string' ? body.address.slice(0, 300) : '',
        destination: validPoint(body.destination) ? body.destination : null,
        courierLocation: null,
        updatedAt: null,
        expiresAt: Date.now() + SESSION_TTL,
        lastUpdateRequestAt: 0,
      };
      sessions.set(customerToken, { session, role: 'customer' });
      sessions.set(courierToken, { session, role: 'courier' });
      return sendJson(res, 201, { customerToken, courierToken, expiresAt: session.expiresAt });
    } catch {
      return sendJson(res, 400, { error: 'Invalid request' });
    }
  }

  const sessionMatch = url.pathname.match(/^\/api\/sessions\/([A-Za-z0-9_-]{32})$/);
  if (req.method === 'GET' && sessionMatch) {
    const record = sessions.get(sessionMatch[1]);
    if (!record || record.role !== 'customer' || record.session.expiresAt < Date.now()) {
      return sendJson(res, 404, { error: 'Tracking session unavailable' });
    }
    return sendJson(res, 200, sessionResponse(record.session));
  }

  const courierMatch = url.pathname.match(/^\/api\/courier\/([A-Za-z0-9_-]{32})\/(location|stop)$/);
  if (req.method === 'POST' && courierMatch) {
    const record = sessions.get(courierMatch[1]);
    if (!record || record.role !== 'courier' || record.session.expiresAt < Date.now()) {
      return sendJson(res, 404, { error: 'Tracking session unavailable' });
    }
    const { session } = record;
    if (Date.now() - session.lastUpdateRequestAt < UPDATE_INTERVAL) {
      return sendJson(res, 429, { error: 'Please wait before sending another update' });
    }
    session.lastUpdateRequestAt = Date.now();

    if (courierMatch[2] === 'stop') {
      session.updatedAt = null;
      session.courierLocation = null;
      return sendJson(res, 200, { ok: true });
    }
    try {
      const body = await readBody(req);
      if (!validPoint(body)) return sendJson(res, 400, { error: 'Invalid location' });
      session.courierLocation = {
        latitude: body.latitude,
        longitude: body.longitude,
        accuracy: Number.isFinite(body.accuracy) ? body.accuracy : null,
      };
      session.updatedAt = Date.now();
      return sendJson(res, 200, { ok: true, updatedAt: session.updatedAt });
    } catch {
      return sendJson(res, 400, { error: 'Invalid request' });
    }
  }

  return sendJson(res, 404, { error: 'Not found' });
});

setInterval(() => {
  const now = Date.now();
  for (const [token, record] of sessions) {
    if (record.session.expiresAt < now) {
      sessions.delete(token);
      continue;
    }
    if (record.session.updatedAt && now - record.session.updatedAt > 15 * 60 * 1000) {
      record.session.courierLocation = null;
      record.session.updatedAt = null;
    }
  }
}, 60_000).unref();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Tracking API listening on port ${PORT}`);
});
