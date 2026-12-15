const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

function readSupabaseCa() {
  if (process.env.SUPABASE_DB_CA_CERT) {
    return process.env.SUPABASE_DB_CA_CERT.replace(/\\n/g, '\n');
  }
  const certPath = process.env.SUPABASE_DB_CA_FILE
    ? path.resolve(process.env.SUPABASE_DB_CA_FILE)
    : path.join(__dirname, 'certs', 'supabase-root-ca-2021.crt');
  return fs.readFileSync(certPath, 'utf8');
}

function createDatabasePool() {
  const connectionString = process.env.SUPABASE_DATABASE_URL;
  if (!connectionString) {
    throw new Error('SUPABASE_DATABASE_URL is required.');
  }

  const ca = readSupabaseCa();
  if (!ca.includes('-----BEGIN CERTIFICATE-----')) {
    throw new Error('SUPABASE_DB_CA_CERT must contain a PEM certificate.');
  }

  return new Pool({
    connectionString,
    ssl: { ca, rejectUnauthorized: true },
    max: Number(process.env.SUPABASE_DB_POOL_SIZE || 3),
    connectionTimeoutMillis: 12_000,
    idleTimeoutMillis: 30_000,
    application_name: 'teko-api',
  });
}

module.exports = { createDatabasePool };
