'use strict';

const fs = require('node:fs');
const path = require('node:path');

function isContainedPath(root, candidate) {
  const relative = path.relative(root, candidate);
  return Boolean(relative)
    && relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative);
}

function resolveSafeStaticPath(staticRoot, requestPath) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(String(requestPath || ''));
  } catch {
    return null;
  }
  if (!decodedPath || decodedPath.includes('\0')) return null;

  try {
    const realRoot = fs.realpathSync(staticRoot);
    const relativePath = decodedPath.replace(/^[/\\]+/, '');
    const candidate = path.resolve(realRoot, relativePath);
    if (!isContainedPath(realRoot, candidate)) return null;

    const realCandidate = fs.realpathSync(candidate);
    if (!isContainedPath(realRoot, realCandidate)) return null;
    return realCandidate;
  } catch {
    return null;
  }
}

module.exports = { resolveSafeStaticPath };
