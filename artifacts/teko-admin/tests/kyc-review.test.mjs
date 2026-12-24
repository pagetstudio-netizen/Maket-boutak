import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const adminApp = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('KYC review rows display submitted address and consent details', () => {
  const kycFields = adminApp.match(/'\/kyc': \[(.*?)\],\n  '\/certifications'/s)?.[1] || '';
  assert.match(kycFields, /key: 'phone', label: 'Téléphone'/);
  assert.match(kycFields, /key: 'address', label: 'Adresse déclarée'/);
  assert.match(kycFields, /key: 'consentAt', label: 'Consentement le'/);
});

test('KYC review links to GPS location only for admins with location and account permissions', () => {
  assert.match(adminApp, /const canViewKycLocation = route === '\/kyc'[\s\S]*?hasPermission\(adminRole, 'users\.read'\)[\s\S]*?hasPermission\(adminRole, 'security\.read'\)/);
  assert.match(adminApp, /onOpenUser\(\{ id: String\(item\.ownerId\) \}\)/);
  assert.match(adminApp, /canViewLocation=\{canReadPage\(adminRole, '\/security'\)\}/);
});
