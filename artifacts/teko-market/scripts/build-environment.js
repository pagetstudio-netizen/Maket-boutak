'use strict';

const REPLIT_HOST = /(^|\.)replit\.(dev|app|com|run)$|(^|\.)repl\.(co|it)$/i;

function isReplitHost(hostname) {
  return REPLIT_HOST.test(String(hostname || '').toLowerCase());
}

function getDeploymentDomain(env = process.env) {
  const configuredDomain = String(env.TEKO_PUBLIC_DOMAIN || env.EXPO_PUBLIC_DOMAIN || '').trim();
  if (!configuredDomain) {
    throw new Error('Set TEKO_PUBLIC_DOMAIN to your own HTTPS domain before building.');
  }

  let url;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(configuredDomain)
      ? configuredDomain
      : `https://${configuredDomain}`);
  } catch {
    throw new Error('TEKO_PUBLIC_DOMAIN must be a valid HTTPS hostname.');
  }

  if (
    url.protocol !== 'https:'
    || url.username
    || url.password
    || url.pathname !== '/'
    || url.search
    || url.hash
  ) {
    throw new Error('TEKO_PUBLIC_DOMAIN must be an HTTPS origin without credentials or a path.');
  }
  if (isReplitHost(url.hostname)) {
    throw new Error('Choose a TEKO domain; static production builds cannot use a Replit host.');
  }

  return url.host;
}

function createProductionMetroEnv(sourceEnv, deploymentDomain) {
  const env = { ...sourceEnv };
  for (const name of Object.keys(env)) {
    if (
      /^REPLIT_/i.test(name)
      || name === 'REPL_ID'
      || name === 'EXPO_PUBLIC_REPL_ID'
      || name === 'EXPO_PUBLIC_TRACKING_API_URL'
    ) {
      delete env[name];
    }
  }
  env.EXPO_PUBLIC_DOMAIN = deploymentDomain;
  env.NODE_ENV = 'production';
  env.TEKO_PRODUCTION_BUILD = '1';
  return env;
}

module.exports = { createProductionMetroEnv, getDeploymentDomain, isReplitHost };
