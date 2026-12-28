const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildProviderDiagnostics,
  sanitizeProviderPayload,
} = require('../teko-provider-diagnostics');

test('provider diagnostics redact credentials and personal phone values recursively', () => {
  const result = sanitizeProviderPayload({
    request: {
      phoneNumber: '+22890001122',
      authorization: 'Bearer private',
      nested: [{ mobile: '22890112233', amount: 5000 }],
    },
    response: { code: 'PAYMENT_REJECTED', message: 'Operator refused the request.' },
  });

  assert.equal(result.request.phoneNumber, '+22*******22');
  assert.equal(result.request.authorization, '[redacted]');
  assert.equal(result.request.nested[0].mobile, '22*******33');
  assert.equal(result.request.nested[0].amount, 5000);
  assert.equal(result.response.code, 'PAYMENT_REJECTED');
});

test('provider diagnostics merge a redacted latest request and provider response', () => {
  const result = buildProviderDiagnostics(
    { requestBody: { prior: true }, httpStatus: 202 },
    {
      requestBody: { phone_number: '22890001122', amount: 9000 },
      responseBody: { status: 'failed', failure_code: 'LIMIT_EXCEEDED' },
      httpStatus: 422,
      failureCode: 'LIMIT_EXCEEDED',
      errorMessage: '  Daily   limit reached ',
      checkedAt: '2026-12-28T11:30:00.000Z',
    },
  );

  assert.equal(result.requestBody.phone_number, '22*******22');
  assert.equal(result.requestBody.amount, 9000);
  assert.equal(result.responseBody.status, 'failed');
  assert.equal(result.httpStatus, 422);
  assert.equal(result.failureCode, 'LIMIT_EXCEEDED');
  assert.equal(result.errorMessage, 'Daily limit reached');
  assert.equal(result.checkedAt, '2026-12-28T11:30:00.000Z');
  const cleared = buildProviderDiagnostics(result, { failureCode: null, errorMessage: null });
  assert.equal(cleared.failureCode, null);
  assert.equal(cleared.errorMessage, null);
});
