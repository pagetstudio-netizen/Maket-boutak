'use strict';

function applyApiSecurityHeaders(res) {
  if (typeof res.removeHeader === 'function') res.removeHeader('X-Powered-By');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

module.exports = { applyApiSecurityHeaders };
