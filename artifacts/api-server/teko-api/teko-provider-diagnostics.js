const PRIVATE_FIELD = /^(authorization|access[_-]?token|api[_-]?key|private[_-]?key|secret|signature|password|token|idempotency[_-]?key)$/i;
const PHONE_FIELD = /(phone|mobile|msisdn|telephone|account[_-]?number)/i;
const PERSONAL_FIELD = /^(email|customer[_-]?name|full[_-]?name|address|date[_-]?of[_-]?birth)$/i;
const MAX_DEPTH = 8;
const MAX_ITEMS = 100;
const MAX_STRING_LENGTH = 12_000;

function maskPhone(value) {
  const text = String(value);
  const digits = text.replace(/\D/g, '');
  if (digits.length < 5) return '[masqué]';
  const visible = `${digits.slice(0, 2)}${'*'.repeat(Math.max(2, digits.length - 4))}${digits.slice(-2)}`;
  return text.startsWith('+') ? `+${visible}` : visible;
}

function sanitizeProviderPayload(value, depth = 0) {
  if (value == null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') {
    const trimmed = value.length > MAX_STRING_LENGTH ? `${value.slice(0, MAX_STRING_LENGTH)}…[truncated]` : value;
    return trimmed;
  }
  if (depth >= MAX_DEPTH) return '[depth limit]';
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ITEMS).map((item) => sanitizeProviderPayload(item, depth + 1));
  }
  if (typeof value !== 'object') return String(value).slice(0, MAX_STRING_LENGTH);

  return Object.fromEntries(
    Object.entries(value).slice(0, MAX_ITEMS).map(([key, item]) => {
      if (PRIVATE_FIELD.test(key)) return [key, '[redacted]'];
      if (PHONE_FIELD.test(key) && item != null) return [key, maskPhone(item)];
      if (PERSONAL_FIELD.test(key) && item != null) return [key, '[masqué]'];
      return [key, sanitizeProviderPayload(item, depth + 1)];
    }),
  );
}

function buildProviderDiagnostics(existing, update = {}) {
  const prior = existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : {};
  const next = { ...prior };
  if (update.requestBody !== undefined) next.requestBody = sanitizeProviderPayload(update.requestBody);
  if (update.responseBody !== undefined) next.responseBody = sanitizeProviderPayload(update.responseBody);
  if (update.httpStatus !== undefined && update.httpStatus !== null) next.httpStatus = Number(update.httpStatus) || null;
  if (update.failureCode !== undefined) {
    next.failureCode = update.failureCode === null || update.failureCode === ''
      ? null
      : String(update.failureCode).slice(0, 100);
  }
  if (update.errorMessage !== undefined) {
    next.errorMessage = update.errorMessage === null || update.errorMessage === ''
      ? null
      : String(update.errorMessage).replace(/\s+/g, ' ').trim().slice(0, 500);
  }
  if (update.checkedAt !== undefined && update.checkedAt !== null) next.checkedAt = update.checkedAt;
  return next;
}

module.exports = { buildProviderDiagnostics, sanitizeProviderPayload };
