let authRedirectHandler = null;

export function registerAuthRedirectHandler(handler) {
  authRedirectHandler = typeof handler === 'function' ? handler : null;
  return () => {
    if (authRedirectHandler === handler) authRedirectHandler = null;
  };
}

export function redirectToLogin({ returnTo = null, returnParams = null } = {}) {
  if (!authRedirectHandler) return false;
  authRedirectHandler({ returnTo, returnParams });
  return true;
}
