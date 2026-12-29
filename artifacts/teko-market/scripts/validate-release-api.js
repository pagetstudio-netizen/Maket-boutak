'use strict';

const { validateReleaseApiBaseUrl } = require('./build-environment');

try {
  validateReleaseApiBaseUrl();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
