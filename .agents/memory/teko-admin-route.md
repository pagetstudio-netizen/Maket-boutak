---
name: TEKO admin access
description: Keep the TEKO administrator console behind its configured private panel URL.
---

Serve the administrator console only on the HTTPS host and private path configured in `RESPONSABLE_PANEL_URL`. Do not mount an administrator route in the Replit preview. Do not change or expose the production private path.

Restore a valid administrator session through the panel's scoped `Secure`, `HttpOnly`, `SameSite=Strict` cookie and verify it with the Plesk session endpoint. Keep the bearer token out of browser storage. Administrator sessions last at most 24 hours; expired or revoked sessions return to login.

**Why:** the user explicitly requested that the public `/admin` route never exist, that the administrator login remain behind the secret panel URL, and that reopening the panel check for a valid session before requesting login again.

**How to apply:** when changing admin routing or session handling, preserve the Plesk private login path, keep Replit preview routes disabled, and do not persist the bearer token in browser-accessible storage.
